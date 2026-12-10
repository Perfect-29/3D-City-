import { supabase } from "../lib/supabaseClient.js";

export async function listRows(table) {
  return supabase.from(table).select("*").order("created_at", { ascending: false });
}

export async function saveRow(table, row) {
  if (row.id) return supabase.from(table).update(row).eq("id", row.id);
  return supabase.from(table).insert(row);
}

export async function deleteRow(table, id) {
  return supabase.from(table).delete().eq("id", id);
}

export async function uploadMedia(bucket, folder, file, allowedTypes, maxBytes) {
  if (!allowedTypes.includes(file.type)) throw new Error("This file type is not allowed.");
  if (file.size > maxBytes) throw new Error("The selected file is too large.");
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const uniqueId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const path = `${folder}/${uniqueId}-${safeName}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  let url;
  try {
    const publicUrl = new URL(data?.publicUrl);
    if (publicUrl.protocol !== "https:" && publicUrl.protocol !== "http:") throw new Error();
    url = publicUrl.toString();
  } catch {
    const { error: cleanupError } = await supabase.storage.from(bucket).remove([path]);
    throw new Error(
      `Supabase did not return a valid public media URL.${cleanupError ? ` Uploaded file cleanup failed: ${cleanupError.message}` : ""}`,
    );
  }
  return { url, path };
}

export async function deleteMedia(bucket, path) {
  return supabase.storage.from(bucket).remove([path]);
}

const mediaReferences = {
  "profile-media": [
    ["profiles", "profile_image", false],
    ["profiles", "profile_background_image", false],
    ["profiles", "resume_url", false],
  ],
  "project-media": [
    ["projects", "image_url", false],
    ["projects", "wireframe_urls", true],
    ["projects", "screenshot_urls", true],
  ],
  "achievement-media": [["achievements", "image_url", false]],
  "certification-media": [["certifications", "certificate_url", false]],
  "portfolio-documents": [["profiles", "resume_url", false]],
};

export async function deleteUnreferencedMedia(bucket, url) {
  if (!supabase || !url) return { deleted: false, reason: "No configured media URL was available." };

  let objectPath;
  try {
    const parsedUrl = new URL(url);
    const configuredOrigin = new URL(import.meta.env.VITE_SUPABASE_URL).origin;
    const prefix = `/storage/v1/object/public/${bucket}/`;
    if (parsedUrl.origin !== configuredOrigin || !parsedUrl.pathname.includes(prefix)) {
      return { deleted: false, reason: "The file is not in this portfolio's public media bucket." };
    }
    objectPath = decodeURIComponent(parsedUrl.pathname.split(prefix)[1]);
    if (!objectPath) return { deleted: false, reason: "The stored media path is empty." };
  } catch {
    return { deleted: false, reason: "The stored media URL could not be verified." };
  }

  for (const [table, column, isArray] of mediaReferences[bucket] || []) {
    let result;
    try {
      const query = supabase.from(table).select("id");
      result = await (isArray
        ? query.contains(column, [url]).limit(1)
        : query.eq(column, url).limit(1));
    } catch (error) {
      return { deleted: false, reason: `The file was retained because references in ${table} could not be checked: ${error.message}` };
    }
    if (result.error) {
      return { deleted: false, reason: `The file was retained because references in ${table} could not be checked: ${result.error.message}` };
    }
    if (result.data?.length) {
      return { deleted: false, reason: `The file was retained because it is still referenced by ${table}.` };
    }
  }

  if (bucket === "profile-media") {
    try {
      const { data, error } = await supabase.from("website_settings")
        .select("setting_value")
        .eq("setting_key", "hero_image_studio")
        .limit(1);
      if (error) return { deleted: false, reason: `The file was retained because hero media references could not be checked: ${error.message}` };
      if (data?.some(({ setting_value }) => JSON.stringify(setting_value || {}).includes(url))) {
        return { deleted: false, reason: "The file was retained because it is still referenced by Hero Image Studio." };
      }
    } catch (error) {
      return { deleted: false, reason: `The file was retained because hero media references could not be checked: ${error.message}` };
    }
  }

  let removal;
  try {
    removal = await deleteMedia(bucket, objectPath);
  } catch (error) {
    return { deleted: false, reason: `The record was deleted, but its unused file could not be removed: ${error.message}` };
  }
  if (removal.error) return { deleted: false, reason: `The record was deleted, but its unused file could not be removed: ${removal.error.message}` };
  return { deleted: true, reason: "" };
}
