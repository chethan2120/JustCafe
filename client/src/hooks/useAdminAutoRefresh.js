import { useEffect, useRef } from "react";

/** How often the admin UI re-fetches orders/reviews while the tab is visible. */
export const DEFAULT_ADMIN_REFRESH_MS = 2500;

/**
 * Keeps admin screens up to date without manual refresh:
 * - Polls on an interval while the document tab is visible
 * - Refreshes once when the user returns to the tab (visibility API)
 * Works alongside Supabase Realtime when enabled; also covers delayed events.
 *
 * @param {() => void | Promise<void>} refresh — e.g. your `load()` function
 * @param {number} [intervalMs]
 */
export function useAdminAutoRefresh(refresh, intervalMs = DEFAULT_ADMIN_REFRESH_MS) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    const tick = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const fn = refreshRef.current;
      if (typeof fn === "function") void fn();
    };

    const id = window.setInterval(tick, intervalMs);

    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs]);
}
