import { createClient } from "@supabase/supabase-js";

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
const email = process.env.SUPABASE_TEST_ADMIN_EMAIL;
const password = process.env.SUPABASE_TEST_ADMIN_PASSWORD;

if (!url || !anonKey) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.");
  process.exit(2);
}

if (!email || !password) {
  console.log("Admin sign-in test: SKIP (set SUPABASE_TEST_ADMIN_EMAIL and SUPABASE_TEST_ADMIN_PASSWORD to enable).");
  process.exit(0);
}

const supabase = createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data, error } = await supabase.auth.signInWithPassword({ email, password });
if (error || !data.user) {
  console.error(`Admin sign-in test failed: ${error?.message || "no authenticated user returned"}`);
  process.exit(1);
}

const { data: admin, error: authorizationError } = await supabase
  .from("admin_users")
  .select("user_id")
  .eq("user_id", data.user.id)
  .eq("active", true)
  .maybeSingle();

if (authorizationError || !admin) {
  console.error(`Admin authorization test failed: ${authorizationError?.message || "active admin row not visible"}`);
  await supabase.auth.signOut();
  process.exit(1);
}

console.log("Admin password sign-in, session identity, and active admin RLS lookup: PASS");
const { error: signOutError } = await supabase.auth.signOut();
if (signOutError) {
  console.error(`Admin sign-out test failed: ${signOutError.message}`);
  process.exit(1);
}
