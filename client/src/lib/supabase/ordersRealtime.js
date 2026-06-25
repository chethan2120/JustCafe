import { getSupabaseBrowserClient } from "./browserClient.js";

/**
 * Subscribe to new rows on public.orders (requires Realtime enabled + RLS SELECT for anon).
 * @param {(row: Record<string, unknown>) => void} onInsert
 * @returns {() => void} unsubscribe
 */
export function subscribeToOrderInserts(onInsert) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return () => {};
  }

  const channelName = `orders-inserts-${Math.random().toString(36).slice(2, 9)}`;
  let active = true;
  let channel = null;
  let retryTimer = null;

  const scheduleReconnect = () => {
    if (!active || retryTimer) return;
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      if (!active) return;
      subscribeNow();
    }, 1200);
  };

  const subscribeNow = () => {
    channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => {
          if (payload.new && typeof onInsert === "function") onInsert(payload.new);
        }
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          if (channel) void supabase.removeChannel(channel);
          channel = null;
          scheduleReconnect();
        }
      });
  };

  subscribeNow();

  return () => {
    active = false;
    if (retryTimer) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (channel) {
      void supabase.removeChannel(channel);
      channel = null;
    }
  };
}

/**
 * INSERT/UPDATE on orders for one table (guest cart / running orders).
 * @param {number} tableNumber
 * @param {() => void} onChange
 */
export function subscribeToOrdersForTable(tableNumber, onChange) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !Number.isFinite(Number(tableNumber))) {
    return () => {};
  }
  const tn = Number(tableNumber);
  const channelName = `orders-table-${tn}-${Math.random().toString(36).slice(2, 9)}`;
  let channel = supabase
    .channel(channelName)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "orders",
        filter: `table_number=eq.${tn}`
      },
      () => {
        if (typeof onChange === "function") onChange();
      }
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

/**
 * When staff marks the table paid (payment_status → paid).
 */
export function subscribeToTableMarkPaid(tableNumber, onPaid) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !Number.isFinite(Number(tableNumber))) {
    return () => {};
  }
  const tn = Number(tableNumber);
  const channelName = `orders-paid-${tn}-${Math.random().toString(36).slice(2, 9)}`;
  let channel = supabase
    .channel(channelName)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "orders",
        filter: `table_number=eq.${tn}`
      },
      (payload) => {
        const next = payload.new?.payment_status;
        const prev = payload.old?.payment_status;
        if (next === "paid" && prev !== "paid" && typeof onPaid === "function") {
          onPaid();
        }
      }
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

/** Kitchen/admin: any order row change. */
export function subscribeToAllOrderChanges(onChange) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return () => {};
  const channelName = `orders-global-${Math.random().toString(36).slice(2, 9)}`;
  let channel = supabase
    .channel(channelName)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "orders" },
      () => {
        if (typeof onChange === "function") onChange();
      }
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

/** Staff: new waiter/bill request from guests. */
export function subscribeToTableRequestInserts(onInsert) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return () => {};
  const channelName = `table-req-${Math.random().toString(36).slice(2, 9)}`;
  let channel = supabase
    .channel(channelName)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "table_requests" },
      (payload) => {
        if (payload.new && typeof onInsert === "function") onInsert(payload.new);
      }
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}
