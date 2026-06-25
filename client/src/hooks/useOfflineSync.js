import { createContext, useContext, useEffect, useRef } from "react";
import { insertCustomerOrder } from "../lib/supabase/cafeData.js";
import {
  bumpRetryCount,
  countSyncablePending,
  getPendingOrders,
  markRetriesExceeded,
  removeOrder
} from "../utils/offlineOrders.js";
import { isPlaceOrderQueueableError } from "../utils/placeOrderClient.js";
import { toast } from "../lib/toastBus.js";

export const OfflineSyncContext = createContext({ pendingCount: 0 });

export function useOfflinePending() {
  return useContext(OfflineSyncContext);
}

const SYNC_INTERVAL_MS = 8000;

/**
 * Background sync: runs on mount, on `online`, and every ~8s while the app is open.
 */
export function useOfflineSync(refreshCount) {
  const syncingRef = useRef(false);
  const wasOfflineRef = useRef(typeof navigator !== "undefined" ? !navigator.onLine : false);

  useEffect(() => {
    async function syncOnce() {
      if (syncingRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;

      const orders = getPendingOrders().filter((o) => (o.retryCount || 0) <= 5);
      if (orders.length === 0) return;

      syncingRef.current = true;
      try {
        for (const order of orders) {
          if (typeof navigator !== "undefined" && !navigator.onLine) break;
          try {
            await insertCustomerOrder({ ...order.payload, clientOrderId: order.id });
            removeOrder(order.id);
            refreshCount();
          } catch (e) {
            if (isPlaceOrderQueueableError(e)) {
              bumpRetryCount(order.id);
            } else {
              markRetriesExceeded(order.id);
            }
            refreshCount();
          }
        }
      } finally {
        syncingRef.current = false;
      }
    }

    void syncOnce();
    const id = window.setInterval(() => void syncOnce(), SYNC_INTERVAL_MS);

    function onOnline() {
      if (wasOfflineRef.current && countSyncablePending() > 0) {
        toast.info("Reconnected. Sending orders...");
      }
      wasOfflineRef.current = false;
      void syncOnce();
    }

    function onOffline() {
      wasOfflineRef.current = true;
    }

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      window.clearInterval(id);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [refreshCount]);
}
