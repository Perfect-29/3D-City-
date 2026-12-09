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
