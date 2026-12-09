import { supabase, isSupabaseConfigured } from "../lib/supabaseClient.js";

export async function submitContactMessage({ name, email, subject, message }) {
  if (!isSupabaseConfigured || !supabase) {
    return { data: null, error: new Error("Supabase is not configured.") };
  }
  return supabase.rpc("submit_contact_message", {
    p_sender_name: name,
    p_sender_email: email,
    p_subject: subject,
    p_message: message,
  });
}
