import { supabase, isSupabaseConfigured } from "../lib/supabaseClient.js";

let subscriptionSequence = 0;

export async function getPublicPortfolio() {
  if (!isSupabaseConfigured || !supabase) return { data: null, error: null };
  return supabase.rpc("get_public_portfolio_data");
}

export function subscribeToPortfolio(callback, onError) {
  if (!isSupabaseConfigured || !supabase) return null;
  const tables = ["profiles", "projects", "skills", "education", "experience", "achievements", "certifications", "publications", "social_links", "website_settings"];
  const subscriptionId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${subscriptionSequence++}`;
  const channel = supabase.channel(`portfolio-live-${subscriptionId}`);
  tables.forEach((table) => {
    channel.on("postgres_changes", { event: "*", schema: "public", table }, callback);
  });
  channel.subscribe((status, error) => {
    if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
      onError?.(error || new Error(`Portfolio Realtime subscription ${status.toLowerCase()}.`));
    }
  });
  return channel;
}

export function unsubscribeFromPortfolio(channel) {
  if (channel && supabase) supabase.removeChannel(channel);
}
