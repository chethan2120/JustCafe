import { useEffect } from "react";
import { subscribeToOrderInserts } from "../lib/supabase/ordersRealtime.js";

/**
 * React hook: run callback when a new order row is inserted in Supabase.
 * No-op if VITE_SUPABASE_* env is missing.
 *
 * @param {(row: Record<string, unknown>) => void} onInsert — wrap with useCallback for stable ref
 */
export function useSupabaseOrderInserts(onInsert) {
  useEffect(() => {
    if (typeof onInsert !== "function") return undefined;
    return subscribeToOrderInserts(onInsert);
  }, [onInsert]);
}
