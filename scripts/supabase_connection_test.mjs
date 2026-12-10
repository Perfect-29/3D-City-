import { createClient } from "@supabase/supabase-js";

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.");
  process.exit(2);
}

if (!/^https:\/\/.+\.supabase\.co\/?$/.test(url)) {
  console.error("VITE_SUPABASE_URL is not a valid Supabase project URL.");
  process.exit(2);
}

const supabase = createClient(url, anonKey);

const { data, error } = await supabase.rpc("get_public_portfolio_data");
if (error) {
  console.error(`Supabase public portfolio RPC failed: ${error.message}`);
  process.exit(1);
}

if (!data || typeof data !== "object" || Array.isArray(data)) {
  console.error("The public portfolio RPC returned an invalid response.");
  process.exit(1);
}

const exposesProfilePhone = data.profile
  && Object.prototype.hasOwnProperty.call(data.profile, "phone");

const expectedKeys = [
  "profile", "projects", "skills", "education", "experience",
  "achievements", "workshops", "certifications", "publications",
  "social_links", "coding_profiles", "settings",
];
const missingKeys = expectedKeys.filter((key) => !(key in data));
if (missingKeys.length) {
  console.error(`The public portfolio RPC is missing expected fields: ${missingKeys.join(", ")}.`);
  process.exit(1);
}

for (const key of [
  "projects", "skills", "education", "experience", "achievements",
  "workshops", "certifications", "publications", "social_links", "coding_profiles",
]) {
  if (!Array.isArray(data[key])) {
    console.error(`The public portfolio RPC field "${key}" must be an array.`);
    process.exit(1);
  }
}

const { data: drafts, error: draftError } = await supabase
  .from("projects")
  .select("id")
  .eq("status", "draft");
if (draftError || drafts.length > 0) {
  console.error(`Anonymous draft-project RLS check failed: ${draftError?.message || "draft rows were visible"}`);
  process.exit(1);
}

const { data: privateSettings, error: settingsError } = await supabase
  .from("website_settings")
  .select("setting_key")
  .eq("public_visible", false);
if (settingsError || privateSettings.length > 0) {
  console.error(`Anonymous private-settings RLS check failed: ${settingsError?.message || "private settings were visible"}`);
  process.exit(1);
}

const { error: contactReadError } = await supabase.from("contact_messages").select("id").limit(1);
if (!contactReadError) {
  console.error("Anonymous users can directly query contact messages.");
  process.exit(1);
}

if (exposesProfilePhone) {
  console.error("The public portfolio RPC exposed the private profile phone field.");
  process.exit(1);
}

console.log("Supabase connection, public RPC shape, and anonymous RLS: PASS");
