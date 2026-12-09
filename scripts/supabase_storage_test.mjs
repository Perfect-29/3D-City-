import { createClient } from "@supabase/supabase-js";

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.");
  process.exit(2);
}

const buckets = [
  "profile-media",
  "project-media",
  "achievement-media",
  "certification-media",
  "portfolio-documents",
];
const anonymous = createClient(url, anonKey);
let failed = false;

for (const bucket of buckets) {
  const { data, error } = await anonymous.storage.from(bucket).list("", { limit: 1 });
  if (error) {
    console.error(`Public Storage read failed for ${bucket}: ${error.message}`);
    failed = true;
  } else {
    console.log(`Public Storage list for ${bucket}: PASS`);
    const first = data[0];
    if (first?.id) {
      const { error: downloadError } = await anonymous.storage
        .from(bucket)
        .download(first.name);
      if (downloadError) {
        console.error(`Public Storage download failed for ${bucket}: ${downloadError.message}`);
        failed = true;
      } else {
        console.log(`Public Storage download for ${bucket}: PASS`);
      }
    } else {
      const { data: nested, error: nestedError } = first
        ? await anonymous.storage.from(bucket).list(first.name, { limit: 1 })
        : { data: [], error: null };
      if (nestedError) {
        console.error(`Public Storage folder read failed for ${bucket}: ${nestedError.message}`);
        failed = true;
      } else if (nested?.[0]?.id) {
        const { error: downloadError } = await anonymous.storage
          .from(bucket)
          .download(`${first.name}/${nested[0].name}`);
        if (downloadError) {
          console.error(`Public Storage download failed for ${bucket}: ${downloadError.message}`);
          failed = true;
        } else {
          console.log(`Public Storage download for ${bucket}: PASS`);
        }
      } else {
        console.log(`Public Storage download for ${bucket}: SKIP (bucket has no public file yet)`);
      }
    }
  }
}

const email = process.env.SUPABASE_TEST_ADMIN_EMAIL;
const password = process.env.SUPABASE_TEST_ADMIN_PASSWORD;
if (!email || !password) {
  console.log("Storage upload/update/delete tests: SKIP (admin test credentials are not set).");
} else {
  const admin = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await admin.auth.signInWithPassword({ email, password });
  if (authError || !authData.user) {
    console.error(`Storage admin sign-in failed: ${authError?.message || "no authenticated user returned"}`);
    failed = true;
  } else {
    const imageBytes = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x00,
    ]);
    const files = [
      ["profile-media", "image/png", imageBytes, "png"],
      ["project-media", "image/png", imageBytes, "png"],
      ["achievement-media", "image/png", imageBytes, "png"],
      ["certification-media", "image/png", imageBytes, "png"],
      ["portfolio-documents", "application/pdf", new TextEncoder().encode("%PDF-1.4\n%%EOF"), "pdf"],
    ];

    for (const [bucket, contentType, body, extension] of files) {
      const path = `__healthcheck/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await admin.storage.from(bucket).upload(path, body, {
        contentType,
        upsert: false,
      });
      if (uploadError) {
        console.error(`Admin Storage upload failed for ${bucket}: ${uploadError.message}`);
        failed = true;
        continue;
      }

      const { error: downloadError } = await anonymous.storage.from(bucket).download(path);
      if (downloadError) {
        console.error(`Anonymous Storage download failed for ${bucket}: ${downloadError.message}`);
        failed = true;
      } else {
        console.log(`Admin upload and anonymous download for ${bucket}: PASS`);
      }

      const { error: deleteError } = await admin.storage.from(bucket).remove([path]);
      if (deleteError) {
        console.error(`Admin Storage cleanup failed for ${bucket}: ${deleteError.message}`);
        failed = true;
      }
    }

    const { error: signOutError } = await admin.auth.signOut();
    if (signOutError) {
      console.error(`Storage test sign-out failed: ${signOutError.message}`);
      failed = true;
    }
  }
}

if (failed) process.exit(1);
console.log("Supabase Storage checks completed.");
