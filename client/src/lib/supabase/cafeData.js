import { getSupabaseBrowserClient } from "./browserClient.js";
import { rowToAppOrder } from "./orderShape.js";
import { computeDayAnalytics } from "../../utils/dayAnalyticsClient.js";

function sb() {
  const client = getSupabaseBrowserClient();
  if (!client) {
    const err = new Error("Supabase is not configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).");
    err.code = "NO_SUPABASE";
    throw err;
  }
  return client;
}

function mergeMenuImageUrls(row) {
  let fromJson = [];
  const raw = row.images;
  if (Array.isArray(raw)) {
    fromJson = raw.map((x) => String(x || "").trim()).filter(Boolean);
  } else if (raw && typeof raw === "string") {
    try {
      const p = JSON.parse(raw);
      if (Array.isArray(p)) fromJson = p.map((x) => String(x || "").trim()).filter(Boolean);
    } catch (_) {
      /* ignore */
    }
  }
  const legacy = String(row.image || "").trim();
  const out = [];
  if (legacy) out.push(legacy);
  for (const u of fromJson) {
    if (!out.includes(u)) out.push(u);
  }
  if (!out.length && fromJson.length) return fromJson;
  return out;
}

export function mapMenuRow(row) {
  const images = mergeMenuImageUrls(row);
  return {
    _id: row.id,
    name: row.name,
    price: Number(row.price),
    image: images[0] || "",
    images,
    category: row.category,
    type: row.item_type || "veg",
    isAvailable: row.is_available !== false
  };
}

function normalizeOrderItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("items must be a non-empty array");
  }
  return items.map((item) => ({
    name: String(item.name || "").trim() || "Item",
    quantity: Math.max(1, Number(item.quantity) || 1),
    price: Math.max(0, Number(item.price) || 0)
  }));
}

function orderTotalFromItems(normalized) {
  return Math.round(normalized.reduce((s, it) => s + it.price * it.quantity, 0) * 100) / 100;
}

export async function fetchPublicMenu() {
  const { data, error } = await sb()
    .from("menu_items")
    .select("*")
    .order("category", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return (data || []).map(mapMenuRow);
}

export async function fetchOrdersForTable(tableNum) {
  const { data, error } = await sb()
    .from("orders")
    .select("*")
    .eq("table_number", tableNum)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(rowToAppOrder);
}

/**
 * @param {object} payload — same shape as legacy POST /api/order body
 */
export async function insertCustomerOrder(payload) {
  const table_number = Number(payload.table ?? payload.table_number);
  if (!Number.isFinite(table_number) || table_number <= 0) {
    throw new Error("Invalid table");
  }
  const normalized = normalizeOrderItems(payload.items);
  const total_amount = orderTotalFromItems(normalized);
  const row = {
    table_number,
    items: normalized,
    total_amount,
    status: "pending",
    payment_status: "unpaid",
    customer_name: String(payload.customerName || "").trim(),
    customer_phone: String(payload.customerPhone || payload.phone || "").trim(),
    session_id: String(payload.sessionId || "").trim()
  };
  const { error } = await sb().from("orders").insert(row);
  if (error) throw error;
}

export async function rpcCheckoutTable(tableNum) {
  const { error } = await sb().rpc("rpc_checkout_table", { p_table_number: tableNum });
  if (error) throw error;
}

export async function insertReview({ table, rating, feedback, customerName, customerPhone }) {
  const { error } = await sb().from("reviews").insert({
    table_number: Number(table),
    rating: Number(rating),
    feedback: String(feedback || "").trim(),
    customer_name: String(customerName || "").trim(),
    customer_phone: String(customerPhone || "").trim()
  });
  if (error) throw error;
}

export async function insertTableRequest(tableNum, requestType) {
  const { error } = await sb().from("table_requests").insert({
    table_number: Number(tableNum),
    request_type: requestType
  });
  if (error) throw error;
}

function normalizeRpcJsonPayload(data) {
  // Expected: { sessionId, pin? }
  if (data && typeof data === "object" && !Array.isArray(data)) return data;

  // Some PostgREST/RPC setups can return a one-row array.
  if (Array.isArray(data) && data.length > 0) {
    const first = data[0];
    if (first && typeof first === "object") return first;
    if (typeof first === "string") {
      try {
        const parsed = JSON.parse(first);
        if (parsed && typeof parsed === "object") return parsed;
      } catch (_) {
        /* ignore */
      }
    }
  }

  // Rare case: JSONB comes through as text.
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === "object") return parsed;
    } catch (_) {
      /* ignore */
    }
  }
  return {};
}

export async function startTableSessionRpc(tableNum, customerName, _phone) {
  const { data, error } = await sb().rpc("rpc_start_table_session", {
    p_table_number: tableNum,
    p_started_by_name: String(customerName || "").trim(),
    p_phone: String(_phone || "").trim()
  });
  if (error) throw error;
  return normalizeRpcJsonPayload(data);
}

export async function joinTableSessionRpc(tableNum, pin) {
  const { data, error } = await sb().rpc("rpc_join_table_session", {
    p_table_number: tableNum,
    p_pin: String(pin || "")
  });
  if (error) throw error;
  return normalizeRpcJsonPayload(data);
}

// ——— Admin / kitchen (authenticated + RLS) ———

export async function fetchAdminOrders(limit = 5000) {
  const { data, error } = await sb()
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []).map(rowToAppOrder);
}

export async function fetchAdminOrdersPaged(pageSize = 200) {
  const out = [];
  let from = 0;
  for (;;) {
    const to = from + pageSize - 1;
    const { data, error } = await sb()
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .range(from, to);
    if (error) throw error;
    const batch = data || [];
    out.push(...batch.map(rowToAppOrder));
    if (batch.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

export async function updateOrderStatusById(orderId, status) {
  const { error } = await sb().from("orders").update({ status }).eq("id", orderId);
  if (error) throw error;
}

function isMissingImagesColumnError(error) {
  const msg = String(error?.message || "").toLowerCase();
  return msg.includes("could not find the 'images' column") || (msg.includes("column") && msg.includes("images"));
}

export async function upsertMenuItem(payload, id) {
  const fromList = Array.isArray(payload.images)
    ? payload.images.map((s) => String(s || "").trim()).filter(Boolean)
    : [];
  const single = String(payload.image || "").trim();
  let finalImages = fromList.length ? [...new Set(fromList)] : single ? [single] : [];
  if (single && finalImages.length && !finalImages.includes(single)) finalImages.unshift(single);
  const rowWithImages = {
    name: payload.name,
    price: Number(payload.price),
    image: finalImages[0] || "",
    images: finalImages,
    category: payload.category,
    item_type: payload.type || "veg"
  };
  const rowLegacy = {
    name: payload.name,
    price: Number(payload.price),
    image: finalImages[0] || "",
    category: payload.category,
    item_type: payload.type || "veg"
  };
  if (id) {
    const { error } = await sb().from("menu_items").update(rowWithImages).eq("id", id);
    if (error && isMissingImagesColumnError(error)) {
      const { error: fallbackError } = await sb().from("menu_items").update(rowLegacy).eq("id", id);
      if (fallbackError) throw fallbackError;
      return;
    }
    if (error) throw error;
  } else {
    const { error } = await sb().from("menu_items").insert({ ...rowWithImages, is_available: true });
    if (error && isMissingImagesColumnError(error)) {
      const { error: fallbackError } = await sb().from("menu_items").insert({ ...rowLegacy, is_available: true });
      if (fallbackError) throw fallbackError;
      return;
    }
    if (error) throw error;
  }
}

export async function deleteMenuItem(id) {
  const { error } = await sb().from("menu_items").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchAdminReviews() {
  const { data, error } = await sb()
    .from("reviews")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map((r) => ({
    _id: r.id,
    table: r.table_number,
    rating: r.rating,
    feedback: r.feedback,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    adminNote: r.admin_note || ""
  }));
}

export async function patchReviewAdminNote(id, adminNote) {
  const { error } = await sb().from("reviews").update({ admin_note: adminNote || "" }).eq("id", id);
  if (error) throw error;
}

export async function deactivateTableSessions(tableNum) {
  const { error } = await sb()
    .from("table_sessions")
    .update({ active: false })
    .eq("table_number", tableNum)
    .eq("active", true);
  if (error) throw error;
}

export async function markTableOrdersPaid(tableNum) {
  const { error } = await sb()
    .from("orders")
    .update({ payment_status: "paid" })
    .eq("table_number", tableNum)
    .eq("payment_status", "unpaid");
  if (error) throw error;
}

export async function markTableRequestDone(requestId) {
  const { error } = await sb().from("table_requests").update({ status: "done" }).eq("id", requestId);
  if (error) throw error;
}

export async function fetchPendingStaffRequests() {
  const { data, error } = await sb()
    .from("table_requests")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map((r) => ({
    _id: r.id,
    table: r.table_number,
    type: r.request_type
  }));
}

export async function fetchTablesNeedingCleaningRows() {
  const { data, error } = await sb()
    .from("table_cleaning_status")
    .select("table_number")
    .eq("status", "needs_cleaning")
    .order("table_number", { ascending: true });
  if (error) throw error;
  return (data || []).map((r) => ({ table: r.table_number }));
}

export async function markTableCleanedDb(tableNum) {
  const { error } = await sb().from("table_cleaning_status").upsert(
    {
      table_number: tableNum,
      status: "ready"
    },
    { onConflict: "table_number" }
  );
  if (error) throw error;
}

export async function replaceOpenBillForTable(tableNum, { items, customerName, customerPhone }) {
  const normalized = normalizeOrderItems(items);
  const total_amount = orderTotalFromItems(normalized);
  const s = sb();
  const { error: delErr } = await s
    .from("orders")
    .delete()
    .eq("table_number", tableNum)
    .neq("payment_status", "paid");
  if (delErr) throw delErr;
  const { error: insErr } = await s.from("orders").insert({
    table_number: tableNum,
    items: normalized,
    total_amount,
    status: "pending",
    payment_status: "unpaid",
    customer_name: String(customerName || "").trim(),
    customer_phone: String(customerPhone || "").trim()
  });
  if (insErr) throw insErr;
}

export async function createAdminWalkInOrder({ table, items, customerName, customerPhone }) {
  const tableNum = Number(table);
  const normalized = normalizeOrderItems(items);
  const total_amount = orderTotalFromItems(normalized);
  const { data, error } = await sb()
    .from("orders")
    .insert({
      table_number: tableNum,
      items: normalized,
      total_amount,
      status: "pending",
      payment_status: "unpaid",
      customer_name: String(customerName || "").trim(),
      customer_phone: String(customerPhone || "").trim()
    })
    .select("*")
    .single();
  if (error) throw error;
  return rowToAppOrder(data);
}

const IST_DAY_START_SUFFIX = "T00:00:00.000+05:30";
const IST_DAY_END_SUFFIX = "T23:59:59.999+05:30";

export async function fetchOrdersForAnalyticsDay(dateKey) {
  const { data, error } = await sb()
    .from("orders")
    .select("*")
    .gte("created_at", `${dateKey}${IST_DAY_START_SUFFIX}`)
    .lte("created_at", `${dateKey}${IST_DAY_END_SUFFIX}`);
  if (error) throw error;
  return (data || []).map(rowToAppOrder);
}

export async function fetchDayCloseRow(dateKey) {
  const { data, error } = await sb().from("day_close_reports").select("*").eq("date_key", dateKey).maybeSingle();
  if (error) throw error;
  return data;
}

export async function buildAdminAnalyticsResponse(dateKey) {
  const [orders, dcr] = await Promise.all([fetchOrdersForAnalyticsDay(dateKey), fetchDayCloseRow(dateKey)]);
  const computed = computeDayAnalytics(orders, dateKey);
  let dayClosed = false;
  let dayCloseReport = null;
  if (dcr) {
    dayClosed = true;
    dayCloseReport = {
      date: dcr.date_key,
      totalSales: Number(dcr.total_sales),
      totalOrders: Number(dcr.total_orders),
      itemsSold: Number(dcr.items_sold),
      closedAt: dcr.closed_at
    };
  }

  let persistedAt = null;
  try {
    const { data: snap } = await sb().from("analytics_snapshots").select("updated_at").eq("date_key", dateKey).maybeSingle();
    if (snap?.updated_at) persistedAt = snap.updated_at;
  } catch {
    /* optional */
  }

  return {
    ...computed,
    dayClosed,
    dayCloseReport,
    persistedAt,
    persistSource: persistedAt ? "supabase" : null
  };
}

export async function closeDayReportSave(dateKey) {
  const orders = await fetchOrdersForAnalyticsDay(dateKey);
  const summary = computeDayAnalytics(orders, dateKey);
  const closedAt = new Date().toISOString();
  const { error } = await sb()
    .from("day_close_reports")
    .upsert(
      {
        date_key: dateKey,
        total_sales: summary.totalRevenue,
        total_orders: summary.orderCount,
        items_sold: Math.round(summary.totalItemsSold),
        closed_at: closedAt
      },
      { onConflict: "date_key" }
    );
  if (error) throw error;
  await sb().from("analytics_snapshots").upsert({ date_key: dateKey, data: summary }, { onConflict: "date_key" });
  return {
    date: dateKey,
    totalSales: summary.totalRevenue,
    totalOrders: summary.orderCount,
    itemsSold: Math.round(summary.totalItemsSold),
    closedAt
  };
}
