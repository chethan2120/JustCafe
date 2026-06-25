const STORAGE_KEY = "pending_orders";

function dispatchChanged() {
  try {
    window.dispatchEvent(new CustomEvent("pending_orders_changed"));
  } catch {
    /* ignore */
  }
}

function readRawList() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRawList(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  dispatchChanged();
}

/**
 * @param {{
 *   id: string,
 *   payload: object,
 *   table: number,
 *   createdAt: number,
 *   retryCount: number,
 *   bearerToken?: string | null
 * }} order
 */
export function saveOrder(order) {
  if (!order || typeof order.id !== "string" || !order.payload || typeof order.table !== "number") {
    throw new Error("Invalid pending order shape");
  }
  const list = readRawList().filter((o) => o.id !== order.id);
  list.push({
    id: order.id,
    payload: order.payload,
    table: order.table,
    createdAt: order.createdAt,
    retryCount: order.retryCount ?? 0,
    ...(order.bearerToken != null ? { bearerToken: order.bearerToken } : {})
  });
  writeRawList(list);
}

export function getPendingOrders() {
  return readRawList();
}

export function removeOrder(orderId) {
  const list = readRawList().filter((o) => o.id !== orderId);
  writeRawList(list);
}

export function bumpRetryCount(orderId) {
  const list = readRawList();
  const idx = list.findIndex((o) => o.id === orderId);
  if (idx < 0) return;
  const row = list[idx];
  list[idx] = {
    ...row,
    retryCount: (row.retryCount || 0) + 1
  };
  writeRawList(list);
}

/** Stop background sync for this entry (e.g. 401 / bad payload). */
export function markRetriesExceeded(orderId) {
  const list = readRawList();
  const idx = list.findIndex((o) => o.id === orderId);
  if (idx < 0) return;
  list[idx] = { ...list[idx], retryCount: 6 };
  writeRawList(list);
}

export function clearAll() {
  localStorage.removeItem(STORAGE_KEY);
  dispatchChanged();
}

/** Orders still eligible for background sync (per retry cap). */
export function countSyncablePending() {
  return readRawList().filter((o) => (o.retryCount || 0) <= 5).length;
}
