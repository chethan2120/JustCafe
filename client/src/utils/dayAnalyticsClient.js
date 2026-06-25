/** Pure day analytics (browser) — mirrors server dayAnalytics for Supabase-backed orders. */

const ANALYTICS_TZ = "Asia/Kolkata";

/**
 * @param {string|Date} dateInput
 * @param {string} timeZone
 */
function hourInTimeZone(dateInput, timeZone) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return -1;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "numeric",
    hour12: false
  }).formatToParts(d);
  const hp = parts.find((p) => p.type === "hour");
  const h = hp ? parseInt(hp.value, 10) : NaN;
  if (!Number.isFinite(h)) return -1;
  return h % 24;
}

/**
 * @param {string | undefined} dateKey YYYY-MM-DD
 */
function boundsForDateKey(dateKey) {
  let key = dateKey;
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    key = new Intl.DateTimeFormat("en-CA", {
      timeZone: ANALYTICS_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());
  }
  const start = new Date(`${key}T12:00:00`);
  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: ANALYTICS_TZ
  }).format(start);
  return { dateKey: key, dateLabel, start };
}

/**
 * @param {Array<{ _id?: string, table?: number, total?: number, items?: Array<{ name: string, quantity: number, price: number }>, status?: string, paid?: boolean, createdAt: string|Date }>} orders
 */
export function computeDayAnalytics(orders, dateKey) {
  const { dateKey: key, dateLabel } = boundsForDateKey(dateKey);
  const TZ = ANALYTICS_TZ;

  const itemMap = {};
  const byHour = Array(24).fill(0);
  const byStatus = {};
  let totalRevenue = 0;
  let totalItems = 0;
  let paidRevenue = 0;
  let paidOrderCount = 0;

  for (const o of orders) {
    const total = Number(o.total) || 0;
    totalRevenue += total;
    if (o.paid === true) {
      paidRevenue += total;
      paidOrderCount += 1;
    }
    const h = hourInTimeZone(o.createdAt, TZ);
    if (h >= 0 && h < 24) byHour[h] += 1;
    const st = o.status || "unknown";
    byStatus[st] = (byStatus[st] || 0) + 1;
    for (const it of o.items || []) {
      const name = it.name || "Unknown";
      if (!itemMap[name]) itemMap[name] = { name, quantity: 0, revenue: 0 };
      const q = Number(it.quantity) || 0;
      const p = Number(it.price) || 0;
      itemMap[name].quantity += q;
      itemMap[name].revenue += p * q;
      totalItems += q;
    }
  }

  const topItems = Object.values(itemMap).sort((a, b) => b.quantity - a.quantity);

  const byTableMap = {};
  for (const o of orders) {
    const tb = Number(o.table);
    if (!Number.isFinite(tb)) continue;
    if (!byTableMap[tb]) {
      byTableMap[tb] = { table: tb, totalOrders: 0, totalRevenue: 0 };
    }
    byTableMap[tb].totalOrders += 1;
    byTableMap[tb].totalRevenue += Number(o.total) || 0;
  }
  const tablePerformance = Object.values(byTableMap)
    .map((x) => ({
      table: x.table,
      totalOrders: x.totalOrders,
      totalRevenue: Math.round(x.totalRevenue * 100) / 100
    }))
    .sort((a, b) => b.totalRevenue - a.totalRevenue);

  const uniqueTables = new Set(orders.map((o) => o.table).filter((t) => t != null)).size;
  const orderCount = orders.length;
  const avg = orderCount ? totalRevenue / orderCount : 0;

  const recentOrders = [...orders]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 20)
    .map((o) => ({
      _id: o._id,
      table: o.table,
      total: o.total,
      status: o.status,
      paid: !!o.paid,
      createdAt: o.createdAt,
      itemCount: (o.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0)
    }));

  const peakHour = byHour.reduce(
    (best, n, h) => (n > best.count ? { hour: h, count: n } : best),
    { hour: 0, count: -1 }
  );

  return {
    dateKey: key,
    dateLabel,
    analyticsTimezone: TZ,
    orderCount,
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    paidRevenue: Math.round(paidRevenue * 100) / 100,
    paidOrderCount,
    unpaidOrderCount: orderCount - paidOrderCount,
    averageOrderValue: Math.round(avg * 100) / 100,
    totalItemsSold: totalItems,
    uniqueTables,
    tablePerformance,
    topItems: topItems.slice(0, 20),
    byStatus,
    byHour,
    peakHour: peakHour.count > 0 ? peakHour : null,
    recentOrders
  };
}
