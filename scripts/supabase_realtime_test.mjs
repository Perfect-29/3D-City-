import { createClient } from "@supabase/supabase-js";

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.");
  process.exit(2);
}

const supabase = createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const tables = [
  "profiles",
  "projects",
  "skills",
  "education",
  "experience",
  "achievements",
  "certifications",
  "publications",
  "social_links",
  "website_settings",
];

const channel = supabase.channel(`portfolio-healthcheck-${crypto.randomUUID()}`);
for (const table of tables) {
  channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {});
}

try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Realtime subscription timed out.")), 15000);
    channel.subscribe((status, error) => {
      if (status === "SUBSCRIBED") {
        clearTimeout(timeout);
        resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        clearTimeout(timeout);
        reject(error || new Error(`Realtime subscription status: ${status}`));
      }
    });
  });
  console.log(`Realtime subscription handshake for ${tables.length} portfolio tables: PASS`);
} catch (error) {
  console.error(`Realtime subscription test failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await supabase.removeChannel(channel);
  supabase.realtime.disconnect();
}
