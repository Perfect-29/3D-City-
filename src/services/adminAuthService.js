import { supabase } from "../lib/supabase.js";

export async function isActiveAdmin(userId) {
  if (!supabase) throw new Error("Supabase is not configured.");
  if (!userId) throw new Error("The authenticated user ID is unavailable.");

  const { data, error } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", userId)
    .eq("active", true)
    .maybeSingle();

  if (error) throw error;
  return Boolean(data);
}
