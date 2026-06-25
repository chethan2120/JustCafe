import { insertCustomerOrder } from "../lib/supabase/cafeData.js";
import { saveOrder } from "./offlineOrders.js";

function makeClientOrderId() {
  return `co_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Errors where queuing offline is safe (transient / transport).
 * Does not include 4xx business/auth failures (envelope or HTTP).
 */
export function isPlaceOrderQueueableError(err) {
  if (!err) return false;
  if (err.code === "NO_SUPABASE") return false;
  if (err.rateLimitHandled) return true;
  if (err.code === "ECONNABORTED") return true;
  if (!err.response) return true;
  const st = err.response.status;
  if (st === 429) return true;
  if (st >= 500 && st < 600) return true;
  return false;
}

/**
 * Insert order via Supabase; on queueable failure persists to local queue.
 * @returns {Promise<{ ok: true, queuedOffline: boolean }>}
 */
export async function submitPlaceOrderWithOfflineFallback(payload, _requestConfig = {}, tableToken = null) {
  const clientOrderId = makeClientOrderId();
  try {
    await insertCustomerOrder({ ...payload, clientOrderId });
    return { ok: true, queuedOffline: false };
  } catch (err) {
    if (!isPlaceOrderQueueableError(err)) {
      throw err;
    }
    const table = Number(payload.table);
    try {
      saveOrder({
        id: clientOrderId,
        payload: { ...payload },
        table: Number.isFinite(table) ? table : 0,
        createdAt: Date.now(),
        retryCount: 0,
        bearerToken: tableToken || null
      });
    } catch {
      throw err;
    }
    return { ok: true, queuedOffline: true };
  }
}
