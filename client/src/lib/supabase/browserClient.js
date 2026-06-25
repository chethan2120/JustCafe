import { createClient } from "@supabase/supabase-js";

let browserClient = null;

/**
 * Browser Supabase client (anon key only). Safe for Realtime SELECT + RLS policies.
 */
export function getSupabaseBrowserClient() {
  if (browserClient) return browserClient;

  const url = String(import.meta.env.VITE_SUPABASE_URL || "").trim();
  const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();
  if (!url || !anonKey) {
    return null;
  }

  browserClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false
    }
  });
  return browserClient;
}

export function isSupabaseBrowserConfigured() {
  const url = String(import.meta.env.VITE_SUPABASE_URL || "").trim();
  const key = String(import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();
  return !!(url && key);
}
