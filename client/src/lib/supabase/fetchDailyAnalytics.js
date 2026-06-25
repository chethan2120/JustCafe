import { getSupabaseBrowserClient } from "./browserClient.js";

/**
 * Fetch daily rollup directly from Supabase RPC (no server).
 * @param {string} dateKey YYYY-MM-DD
 */
export async function fetchSupabaseDayAnalyticsFromApi(dateKey) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase is not configured in the browser");
  const { data, error } = await supabase.rpc("get_daily_analytics", { p_day: dateKey });
  if (error) throw error;
  return data;
}
