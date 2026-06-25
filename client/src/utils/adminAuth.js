import { getSupabaseBrowserClient } from "../lib/supabase/browserClient.js";

/** @deprecated Legacy JWT helpers removed — use Supabase session via getSupabaseBrowserClient(). */
export function authHeaders() {
  return {};
}

export async function signOutAndRedirect(loginPath = "/admin/login") {
  const supabase = getSupabaseBrowserClient();
  if (supabase) await supabase.auth.signOut();
  window.location.href = loginPath;
}
