import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchAdminOrders,
  fetchAdminOrdersPaged,
  fetchAdminReviews,
  fetchPendingStaffRequests,
  fetchTablesNeedingCleaningRows,
  patchReviewAdminNote,
  deactivateTableSessions,
  markTableOrdersPaid,
  markTableRequestDone,
  markTableCleanedDb,
  replaceOpenBillForTable,
  buildAdminAnalyticsResponse,
  closeDayReportSave
} from "../lib/supabase/cafeData.js";
import { subscribeToAllOrderChanges, subscribeToTableRequestInserts } from "../lib/supabase/ordersRealtime.js";
import { signOutAndRedirect } from "../utils/adminAuth.js";
import KitchenOrderBoard, { KITCHEN_LONG_PRESS_MS } from "../components/KitchenOrderBoard.jsx";
import { useAdminAutoRefresh } from "../hooks/useAdminAutoRefresh.js";
import { orderStatusBadgeClasses, orderStatusDisplayLabel } from "../utils/orderStatusUi.js";
import { toast, toastApiError } from "../lib/toastBus.js";
import { getTableLabelMap } from "../utils/tableLabels.js";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

/** Convert YYYY-MM-DD → DD-MM-YYYY for export filenames. */
function analyticsDateKeyToDisplayFilePart(dateKey) {
  if (!dateKey || typeof dateKey !== "string") return "export";
  const m = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateKey.replace(/[^\d-]/g, "_");
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Calendar date YYYY-MM-DD for an instant in the analytics timezone (matches server dayAnalytics). */
function orderCreatedDateKey(isoDate, timeZone) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(isoDate));
}

function orderHourInAnalyticsTz(isoDate, timeZone) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timeZone || "Asia/Kolkata",
    hour: "numeric",
    hour12: false
  }).formatToParts(new Date(isoDate));
  const hp = parts.find((p) => p.type === "hour");
  const h = hp ? parseInt(hp.value, 10) : 0;
  return Number.isFinite(h) ? h % 24 : 0;
}

function filterOrdersToAnalyticsDay(orders, analytics) {
  const tz = analytics?.analyticsTimezone || "Asia/Kolkata";
  const key = analytics?.dateKey;
  if (!key) return orders;
  return orders.filter((o) => orderCreatedDateKey(o.createdAt, tz) === key);
}

async function fetchAllAdminOrdersForExport() {
  return fetchAdminOrdersPaged(200);
}

/**
 * Multi-sheet report: Summary, Top Items, Orders (customer fields), Hourly Sales.
 * `dayOrders` = admin orders filtered to the same calendar day as `analytics`.
 */
function buildAndSaveDayAnalyticsExcel(data, dayOrders) {
  if (!data) return;

  const tz = data.analyticsTimezone || "Asia/Kolkata";
  const busiest =
    data.peakHour != null
      ? `${data.peakHour.hour}:00 (${data.peakHour.count} orders)`
      : "—";

  const summary = [
    ["JustCafe - Daily Report"],
    [],
    ["Date", data.dateLabel || data.dateKey || ""],
    [],
    ["Metric", "Value"],
    ["Orders Placed", data.orderCount],
    ["Total Sales (day)", `₹${Number(data.totalRevenue).toFixed(2)}`],
    [
      "Paid (marked paid)",
      `₹${Number(data.paidRevenue).toFixed(2)} (${data.paidOrderCount} orders)`
    ],
    ["Avg Order Value", `₹${Number(data.averageOrderValue).toFixed(2)}`],
    ["Items Sold", data.totalItemsSold],
    ["Tables Served", data.uniqueTables],
    ["Busiest Hour", busiest]
  ];

  const top = data.topItems || [];
  const itemsSheetData = [
    ["Rank", "Item Name", "Quantity Sold", "Revenue"],
    ...top.map((it, index) => [
      index + 1,
      it.name,
      it.quantity,
      `₹${Number(it.revenue).toFixed(2)}`
    ])
  ];

  const ordersSheet = [
    [
      "Order ID",
      "Table",
      "Customer Name",
      "Phone",
      "Items",
      "Total",
      "Status",
      "Time"
    ]
  ];

  const sortedDay = [...dayOrders].sort(
    (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
  );

  for (const order of sortedDay) {
    const items = order.items || [];
    const itemList = items
      .map((i) => `${String(i.name || "").trim() || "Item"} ×${Number(i.quantity) || 0}`)
      .join(", ");
    const name = String(order.customerName || "").trim() || "Walk-in";
    const phone = String(order.customerPhone || order.phone || "").trim() || "-";

    ordersSheet.push([
      String(order._id ?? order.orderId ?? ""),
      order.table,
      name,
      phone,
      itemList,
      `₹${Number(order.total || 0).toFixed(2)}`,
      order.status || "",
      new Date(order.createdAt).toLocaleString("en-IN", { timeZone: tz })
    ]);
  }

  const hourlyMap = {};
  for (const order of dayOrders) {
    const hour = orderHourInAnalyticsTz(order.createdAt, tz);
    hourlyMap[hour] = (hourlyMap[hour] || 0) + (Number(order.total) || 0);
  }

  const hourlySheet = [["Hour", "Revenue"]];
  const hoursSorted = Object.keys(hourlyMap)
    .map((h) => Number(h))
    .filter((h) => Number.isFinite(h))
    .sort((a, b) => a - b);
  for (const hour of hoursSorted) {
    hourlySheet.push([`${hour}:00`, `₹${hourlyMap[hour].toFixed(2)}`]);
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), "Summary");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(itemsSheetData), "Top Items");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ordersSheet), "Orders");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(hourlySheet), "Hourly Sales");

  const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const file = new Blob([excelBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });

  const part = analyticsDateKeyToDisplayFilePart(data.dateKey);
  saveAs(file, `JustCafes_Report_${part}.xlsx`);
}

/** ~4s pattern (half length of original): double-chirps + faster triples + short finale. */
function playWaiterAlertSound() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);

    function tone(startSec, freq, durationSec, type = "sine") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(g);
      g.connect(master);
      const t0 = ctx.currentTime + startSec;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(1, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.008, t0 + durationSec);
      osc.start(t0);
      osc.stop(t0 + durationSec + 0.02);
    }

    let t = 0;
    // Phase 1: double-chirp (~2s)
    for (let i = 0; i < 5; i++) {
      tone(t, 880, 0.11);
      tone(t + 0.14, 660, 0.11);
      t += 0.425;
    }
    // Phase 2: triple beeps (~2s)
    for (let i = 0; i < 10; i++) {
      tone(t, 1040, 0.06);
      tone(t + 0.075, 520, 0.06);
      tone(t + 0.15, 780, 0.06);
      t += 0.21;
    }
    tone(t, 880, 0.28, "triangle");
    tone(t + 0.31, 660, 0.28, "triangle");

    const closeMs = Math.ceil((t + 0.75) * 1000);
    setTimeout(() => {
      master.disconnect();
      ctx.close().catch(() => {});
    }, closeMs);
  } catch (_) {
    const audio = new Audio("/notification.mp3");
    audio.play().catch(() => {});
  }
}

function localTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Merge all line items from multiple orders into one bill (same name + same unit price → one row). */
function mergeBillLines(orders) {
  const map = new Map();
  for (const o of orders) {
    for (const it of o.items || []) {
      const price = Number(it.price) || 0;
      const name = String(it.name || "Item").trim();
      const key = `${name.toLowerCase()}|${price}`;
      const cur = map.get(key) || { name, price, quantity: 0 };
      cur.quantity += Math.max(1, Number(it.quantity) || 0);
      map.set(key, cur);
    }
  }
  return Array.from(map.values());
}

function pickGuestInfo(orders) {
  const sorted = [...orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  for (const o of sorted) {
    const n = String(o.customerName || "").trim();
    const p = String(o.customerPhone || "").trim();
    if (n || p) return { customerName: n, customerPhone: p };
  }
  return { customerName: "", customerPhone: "" };
}

function newBillLineId() {
  return `ln-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Tertile heat for table revenue (high / medium / low). */
function tablePerformanceHeat(sortedByRevenueDesc, row) {
  const n = sortedByRevenueDesc.length;
  if (n === 0) return { label: "low", emoji: "⚪", chip: "bg-slate-200 text-slate-700" };
  const idx = sortedByRevenueDesc.findIndex((r) => r.table === row.table);
  const third = Math.max(1, Math.ceil(n / 3));
  if (idx < third) return { label: "high", emoji: "🟢", chip: "bg-emerald-100 text-emerald-900 border-emerald-300" };
  if (idx < 2 * third) return { label: "medium", emoji: "🟡", chip: "bg-amber-100 text-amber-950 border-amber-300" };
  return { label: "low", emoji: "🔴", chip: "bg-rose-100 text-rose-900 border-rose-300" };
}

/** Group unpaid orders for bill view: table → session → customer → line items. */
function nestOrdersBySessionAndCustomer(orders) {
  const sessMap = new Map();
  for (const o of orders) {
    const sid = String(o.sessionId || "").trim();
    const sk = sid || "__direct";
    if (!sessMap.has(sk)) sessMap.set(sk, new Map());
    const custMap = sessMap.get(sk);
    const name = String(o.customerName || "").trim() || "Walk-in";
    const phone = String(o.customerPhone || o.phone || "").trim();
    const ck = `${name}|${phone}`;
    if (!custMap.has(ck)) {
      custMap.set(ck, { name, phone, orders: [] });
    }
    custMap.get(ck).orders.push(o);
  }
  const blocks = [];
  for (const [sk, custMap] of sessMap) {
    const customers = [];
    for (const [, bucket] of custMap) {
      const lines = [];
      for (const ord of bucket.orders) {
        for (const it of ord.items || []) {
          lines.push({
            name: String(it.name || "").trim() || "Item",
            quantity: Math.max(1, Number(it.quantity) || 1)
          });
        }
      }
      customers.push({ name: bucket.name, phone: bucket.phone, lines });
    }
    blocks.push({
      sessionKey: sk,
      sessionLabel:
        sk === "__direct"
          ? "No PIN session (solo / legacy)"
          : `Shared session · ${sk.slice(0, 8)}…`,
      customers
    });
  }
  return blocks;
}

export default function AdminPanel() {
  const [orders, setOrders] = useState([]);
  const [markingPaidTable, setMarkingPaidTable] = useState(null);
  const markPaidInFlightRef = useRef(false);
  const [tableRequests, setTableRequests] = useState([]);
  const dismissTimeoutsRef = useRef([]);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [analyticsDate, setAnalyticsDate] = useState(localTodayKey);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const [reviews, setReviews] = useState([]);
  const [reviewNotes, setReviewNotes] = useState({});
  const [savingReviewId, setSavingReviewId] = useState(null);
  const [openBillTableKey, setOpenBillTableKey] = useState(null);
  const [billEdit, setBillEdit] = useState(null);
  const [billSavingTableKey, setBillSavingTableKey] = useState(null);
  const [closingSessionTable, setClosingSessionTable] = useState(null);
  const [analyticsExporting, setAnalyticsExporting] = useState(false);
  const [pendingStaffRequests, setPendingStaffRequests] = useState([]);
  const [tablesNeedingCleaning, setTablesNeedingCleaning] = useState([]);
  const [tableLabelMap, setTableLabelMap] = useState({});
  const [closeDayBusy, setCloseDayBusy] = useState(false);
  const [closeDayToast, setCloseDayToast] = useState("");

  const openBillGroups = useMemo(() => {
    const unpaid = orders.filter((o) => o.paid !== true);
    const m = {};
    for (const o of unpaid) {
      const k = String(o.table);
      if (!m[k]) m[k] = [];
      m[k].push(o);
    }
    return Object.entries(m)
      .map(([key, list]) => {
        const tableNum = Number(key);
        const total = list.reduce((s, o) => s + (Number(o.total) || 0), 0);
        const latestTs = list.reduce(
          (max, o) => Math.max(max, new Date(o.createdAt).getTime()),
          0
        );
        return {
          key,
          tableNum,
          orders: list,
          total,
          latestAt: new Date(latestTs),
          count: list.length
        };
      })
      .sort((a, b) => b.latestAt - a.latestAt);
  }, [orders]);

  const dirtyTableSet = useMemo(() => {
    const s = new Set();
    for (const row of tablesNeedingCleaning) {
      const t = Number(row.table);
      if (Number.isFinite(t)) s.add(t);
    }
    return s;
  }, [tablesNeedingCleaning]);

  useEffect(() => {
    setTableLabelMap(getTableLabelMap());
    function onStorage(e) {
      if (e && e.key && e.key !== "JustCafes_qr_preset_v1") return;
      setTableLabelMap(getTableLabelMap());
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function toggleSeeBill(tableKey) {
    setOpenBillTableKey((prev) => {
      if (prev === tableKey) {
        setBillEdit((ed) => (ed?.tableKey === tableKey ? null : ed));
        return null;
      }
      setBillEdit((ed) => (ed && ed.tableKey !== tableKey ? null : ed));
      return tableKey;
    });
  }

  function startBillEdit(group) {
    setOpenBillTableKey(group.key);
    const merged = mergeBillLines(group.orders);
    const guest = pickGuestInfo(group.orders);
    setBillEdit({
      tableKey: group.key,
      tableNum: group.tableNum,
      lines: merged.map((l) => ({
        id: newBillLineId(),
        name: l.name,
        quantity: l.quantity,
        price:
          l.price != null && l.price !== ""
            ? String(l.price).replace(/,/g, ".")
            : "0"
      })),
      customerName: guest.customerName,
      customerPhone: guest.customerPhone
    });
  }

  function cancelBillEdit() {
    setBillEdit(null);
  }

  const appendPresetBillLine = useCallback((presetName) => {
    setBillEdit((b) =>
      !b
        ? b
        : {
            ...b,
            lines: [
              ...b.lines,
              {
                id: newBillLineId(),
                name: presetName,
                quantity: 1,
                price: ""
              }
            ]
          }
    );
  }, []);

  useEffect(() => {
    if (!billEdit) return;
    function onKeyDown(e) {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key !== "p" && e.key !== "P") return;
      e.preventDefault();
      appendPresetBillLine("Parcel charge");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [billEdit, appendPresetBillLine]);

  async function saveOpenBill() {
    if (!billEdit) return;
    if (billSavingTableKey) return;
    const items = billEdit.lines
      .filter((l) => String(l.name || "").trim())
      .map((l) => ({
        name: String(l.name || "").trim(),
        quantity: Math.max(1, Number(l.quantity) || 1),
        price: Math.max(0, parseFloat(String(l.price).replace(/,/g, "")) || 0)
      }));
    if (items.length === 0) {
      toast.info("Add at least one line with a name (remove empty rows).");
      return;
    }
    try {
      setBillSavingTableKey(billEdit.tableKey);
      const payload = {
        items,
        customerName: billEdit.customerName,
        customerPhone: billEdit.customerPhone
      };
      await replaceOpenBillForTable(billEdit.tableNum, payload);
      setBillEdit(null);
      await load();
    } catch (e) {
      if (e?.rateLimitHandled) return;
      toastApiError(e);
    } finally {
      setBillSavingTableKey(null);
    }
  }

  function printOpenBill(group, guestView, mergedView) {
    function esc(v) {
      return String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }
    const rows = Array.isArray(mergedView) ? mergedView : [];
    const total = Number(group?.total || 0);
    const rowsHtml = rows
      .map(
        (it) => `
        <tr class="row">
          <td class="item">${esc(it.name)}</td>
          <td class="qty">${Number(it.quantity) || 0}</td>
          <td class="amt">₹${((Number(it.price) || 0) * (Number(it.quantity) || 0)).toFixed(2)}</td>
        </tr>
      `
      )
      .join("");
    const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Bill print</title>
    <style>
      @page { size: 80mm auto; margin: 3mm; }
      html, body {
        width: 80mm !important;
        max-width: 80mm !important;
        margin: 0 auto !important;
        padding: 0 !important;
        background: #fff !important;
        color: #000 !important;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
        font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
      }
      #admin-bill-print {
        width: 100%;
        border: 0;
        box-shadow: none;
        margin: 0;
        padding: 2mm 0;
        font-size: 10pt;
        line-height: 1.35;
      }
      .head { text-align: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 4mm; margin-bottom: 4mm; }
      .title { font-size: 18px; font-weight: 700; margin: 0; }
      .sub { font-size: 12px; color: #64748b; margin: 4px 0 0; }
      .meta { font-size: 14px; color: #334155; margin: 0 0 4mm; }
      .meta-row { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; }
      table { width: 100%; border-collapse: collapse; margin-top: 4mm; }
      thead tr { border-bottom: 1px solid #e2e8f0; color: #64748b; }
      th { text-align: left; font-weight: 600; padding: 2.5mm 2mm 2.5mm 0; }
      th.qty, td.qty { text-align: center; width: 12mm; }
      th.amt, td.amt { text-align: right; }
      tbody tr.row { border-bottom: 1px solid #f1f5f9; }
      td { padding: 2.5mm 2mm 2.5mm 0; vertical-align: top; }
      .total {
        display: flex; justify-content: space-between; align-items: center;
        margin-top: 4mm; padding-top: 4mm; border-top: 2px solid #e2e8f0;
        font-size: 21px; font-weight: 700;
      }
      .total-amt { color: #f97316; }
      .foot { text-align: center; color: #94a3b8; font-size: 12px; margin-top: 6mm; }
    </style>
  </head>
  <body>
    <div id="admin-bill-print">
      <div class="head">
        <p class="title">JustCafe</p>
        <p class="sub">Bill / Order receipt</p>
      </div>
      <div class="meta">
        <div class="meta-row"><span>Table</span><span>${esc(group?.tableNum)}</span></div>
        <div class="meta-row"><span>Date</span><span>${esc(group?.latestAt?.toLocaleString?.() || "")}</span></div>
        ${guestView?.customerName ? `<div class="meta-row"><span>Name</span><span>${esc(guestView.customerName)}</span></div>` : ""}
        ${guestView?.customerPhone ? `<div class="meta-row"><span>Phone</span><span>${esc(guestView.customerPhone)}</span></div>` : ""}
      </div>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th class="qty">Qty</th>
            <th class="amt">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      <div class="total"><span>Total</span><span class="total-amt">₹${total.toFixed(2)}</span></div>
      <p class="foot">Thank you for visiting.</p>
    </div>
  </body>
</html>`;
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    document.body.appendChild(frame);
    const fw = frame.contentWindow;
    if (!fw) {
      frame.remove();
      toast.info("Could not open print view. Please try again.");
      return;
    }
    fw.document.open();
    fw.document.write(html);
    fw.document.close();
    frame.onload = () => {
      try {
        fw.focus();
        fw.print();
      } finally {
        window.setTimeout(() => frame.remove(), 800);
      }
    };
  }

  async function loadStaffOps() {
    try {
      const [reqs, clean] = await Promise.all([
        fetchPendingStaffRequests().catch(() => []),
        fetchTablesNeedingCleaningRows().catch(() => [])
      ]);
      setPendingStaffRequests(Array.isArray(reqs) ? reqs : []);
      setTablesNeedingCleaning(Array.isArray(clean) ? clean : []);
    } catch {
      /* keep UI stable */
    }
  }

  async function load() {
    try {
      const [ordersList, rev] = await Promise.all([
        fetchAdminOrders(5000),
        fetchAdminReviews().catch(() => [])
      ]);
      void loadStaffOps();
      setOrders(Array.isArray(ordersList) ? ordersList : []);
      const revSafe = Array.isArray(rev) ? rev : [];
      setReviews(revSafe);
      const m = {};
      revSafe.forEach((r) => {
        m[r._id] = r.adminNote || "";
      });
      setReviewNotes(m);
    } catch {
      /* keep UI stable */
    }
  }

  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    function onStaffRequestRow(row) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const type = row.request_type || "waiter";
      if (type === "waiter" || type === "bill" || type === "cleanup") {
        playWaiterAlertSound();
      }
      const entry = { id, table: row.table_number, type, at: new Date() };
      setTableRequests((prev) => [...prev, entry]);
      void loadStaffOps();
      const t = setTimeout(() => {
        setTableRequests((prev) => prev.filter((e) => e.id !== id));
        dismissTimeoutsRef.current = dismissTimeoutsRef.current.filter((x) => x.id !== id);
      }, 12000);
      dismissTimeoutsRef.current.push({ id, t });
    }

    const offOrders = subscribeToAllOrderChanges(() => void loadRef.current());
    const offInserts = subscribeToTableRequestInserts(onStaffRequestRow);
    return () => {
      dismissTimeoutsRef.current.forEach(({ t }) => clearTimeout(t));
      dismissTimeoutsRef.current = [];
      offOrders();
      offInserts();
    };
  }, []);

  useAdminAutoRefresh(load);

  function dismissTableRequest(id) {
    const obj = dismissTimeoutsRef.current.find((x) => x.id === id);
    if (obj) clearTimeout(obj.t);
    dismissTimeoutsRef.current = dismissTimeoutsRef.current.filter((x) => x.id !== id);
    setTableRequests((prev) => prev.filter((e) => e.id !== id));
  }

  async function saveReviewNote(id) {
    if (savingReviewId) return;
    try {
      setSavingReviewId(id);
      await patchReviewAdminNote(id, reviewNotes[id] || "");
      await load();
    } catch (e) {
      toastApiError(e);
    } finally {
      setSavingReviewId(null);
    }
  }

  async function handleCloseTableSession(tableNum) {
    if (
      !window.confirm(
        "Close PIN session for this table? Guests will need to start or join again with a new PIN."
      )
    ) {
      return;
    }
    setClosingSessionTable(tableNum);
    try {
      await deactivateTableSessions(tableNum);
      await load();
    } catch (e) {
      toastApiError(e);
    } finally {
      setClosingSessionTable(null);
    }
  }

  async function handleMarkTablePaid(table) {
    if (markPaidInFlightRef.current) return;
    markPaidInFlightRef.current = true;
    setMarkingPaidTable(table);
    try {
      await markTableOrdersPaid(table);
      await load();
    } catch (e) {
      toastApiError(e);
    } finally {
      markPaidInFlightRef.current = false;
      setMarkingPaidTable(null);
    }
  }

  async function markStaffRequestDoneApi(requestId) {
    try {
      await markTableRequestDone(requestId);
      await loadStaffOps();
    } catch (e) {
      toastApiError(e);
    }
  }

  async function markTableCleanedApi(tableNum) {
    try {
      await markTableCleanedDb(tableNum);
      await loadStaffOps();
    } catch (e) {
      toastApiError(e);
    }
  }

  async function handleCloseDay() {
    setCloseDayBusy(true);
    setCloseDayToast("");
    try {
      await closeDayReportSave(analyticsDate);
      setCloseDayToast("Day closed — snapshot saved.");
      setTimeout(() => setCloseDayToast(""), 5000);
      await fetchAnalytics();
    } catch (e) {
      toastApiError(e);
    } finally {
      setCloseDayBusy(false);
    }
  }

  async function fetchAnalytics() {
    setAnalyticsLoading(true);
    setAnalyticsError("");
    try {
      const data = await buildAdminAnalyticsResponse(analyticsDate);
      setAnalytics(data);
    } catch (e) {
      setAnalyticsError("Something went wrong. Please try again.");
      setAnalytics(null);
    } finally {
      setAnalyticsLoading(false);
    }
  }

  useEffect(() => {
    if (analyticsOpen) fetchAnalytics();
  }, [analyticsOpen, analyticsDate]);

  async function handleExportAnalyticsExcel() {
    if (!analytics) return;
    setAnalyticsExporting(true);
    try {
      const all = await fetchAllAdminOrdersForExport();
      const dayOrders = filterOrdersToAnalyticsDay(all, analytics);
      buildAndSaveDayAnalyticsExcel(analytics, dayOrders);
    } catch (e) {
      toastApiError(e);
    } finally {
      setAnalyticsExporting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <style>{`
        @media print {
          /* Receipt-sized sheet (~80mm thermal / narrow bill), not full A4 */
          @page {
            size: 80mm auto;
            margin: 2.5mm;
          }
          html, body {
            width: 80mm !important;
            max-width: 80mm !important;
            margin: 0 auto !important;
            padding: 0 !important;
            height: auto !important;
            min-height: 0 !important;
            background: white !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body * { visibility: hidden; }
          .open-bill-print-root, .open-bill-print-root * { visibility: visible; }
          .open-bill-print-root {
            /* fixed print anchor avoids hidden dashboard content reserving page flow */
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 74mm !important;
            max-width: 74mm !important;
            padding: 1.5mm 0 !important;
            margin: 0 !important;
            background: white !important;
            color: #000 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            font-size: 9.5pt !important;
            line-height: 1.25 !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .open-bill-print-root table { width: 100% !important; }
          .admin-no-print { display: none !important; }
          .open-bill-print-root .admin-print-hide { display: none !important; }
        }
      `}</style>
      {/* Table request popups – right corner */}
      <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full sm:w-80">
        {tableRequests.map((req) => (
          <div
            key={req.id}
            className="bg-white rounded-xl shadow-lg border-l-4 border-primary p-4 flex items-start justify-between gap-3"
          >
            <div>
              <p className="font-semibold text-slate-900">
                {req.type === "waiter"
                  ? "🔔 Call waiter"
                  : req.type === "bill"
                    ? "💰 Request bill"
                    : "🧹 Cleanup table"}
              </p>
              <p className="text-sm text-slate-600 mt-0.5">Table #{req.table}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissTableRequest(req.id)}
              className="shrink-0 w-8 h-8 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 flex items-center justify-center text-lg leading-none"
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <header className="header-light px-4 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between flex-wrap gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">JustCafe – Admin Panel</h1>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setAnalyticsDate(localTodayKey());
                setAnalyticsOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-dark shadow-md"
            >
              Analytics
            </button>
            <Link
              to="/admin/menu"
              className="px-4 py-2 rounded-xl border-2 border-slate-200 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 hover:border-primary/30 shadow-sm inline-block text-center"
            >
              Manage menu
            </Link>
            <Link
              to="/admin/qr"
              className="px-4 py-2 rounded-xl border-2 border-slate-200 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 hover:border-primary/30 shadow-sm inline-block text-center"
            >
              QR codes
            </Link>
            <Link
              to="/admin/bill"
              className="px-4 py-2 rounded-xl border-2 border-primary/40 bg-primary/10 text-slate-900 text-sm font-semibold hover:bg-primary/20 inline-block text-center"
            >
              Generate bill
            </Link>
            <button
              type="button"
              onClick={() => void signOutAndRedirect("/admin/login")}
              className="text-sm font-medium text-slate-600 hover:text-primary"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {analyticsOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
          onClick={() => setAnalyticsOpen(false)}
        >
          <div
            className="bg-slate-50 w-full sm:max-w-4xl sm:max-h-[90vh] h-[92vh] sm:h-auto sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-white shrink-0">
              <h2 className="text-lg font-bold text-slate-900">Day analytics</h2>
              <button
                type="button"
                onClick={() => setAnalyticsOpen(false)}
                className="w-10 h-10 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xl leading-none"
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center gap-3 shrink-0">
              <label className="text-sm text-slate-600 flex items-center gap-2">
                Date
                <input
                  type="date"
                  value={analyticsDate}
                  onChange={(e) => setAnalyticsDate(e.target.value)}
                  className="border border-slate-200 rounded-lg px-2 py-1.5 text-slate-900"
                />
              </label>
              <button
                type="button"
                onClick={fetchAnalytics}
                disabled={analyticsLoading}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={() => void handleCloseDay()}
                disabled={analyticsLoading || closeDayBusy}
                className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 text-sm font-semibold hover:bg-amber-100 disabled:opacity-50"
              >
                {closeDayBusy ? "Closing…" : "Close day"}
              </button>
              <button
                type="button"
                onClick={handleExportAnalyticsExcel}
                disabled={!analytics || analyticsLoading || analyticsExporting}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                {analyticsExporting ? "Exporting…" : "Export Excel Report"}
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              {closeDayToast && (
                <p className="text-center text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg py-2 px-3">
                  {closeDayToast}
                </p>
              )}
              {analyticsLoading && <p className="text-slate-500 text-center py-8">Loading…</p>}
              {analyticsError && <p className="text-red-600 text-center py-4">{analyticsError}</p>}
              {analytics && !analyticsLoading && (
                <>
                  <p className="text-center text-slate-600 font-medium">{analytics.dateLabel}</p>
                  {analytics.dayClosed && analytics.dayCloseReport && (
                    <p className="text-center text-xs font-medium text-violet-900 bg-violet-50 border border-violet-200 rounded-lg py-2 px-3 max-w-xl mx-auto">
                      Day closed {analytics.dayCloseReport.closedAt ? new Date(analytics.dayCloseReport.closedAt).toLocaleString() : ""}{" "}
                      · Orders {analytics.dayCloseReport.totalOrders} · Sales ₹
                      {Number(analytics.dayCloseReport.totalSales).toFixed(2)} · Items sold{" "}
                      {analytics.dayCloseReport.itemsSold}
                    </p>
                  )}
                  {analytics.persistedAt && (
                    <p className="text-center text-xs text-emerald-800 bg-emerald-50 border border-emerald-200/80 rounded-lg py-2 px-3 max-w-xl mx-auto">
                      <strong>Saved</strong> {new Date(analytics.persistedAt).toLocaleString()}
                      {analytics.persistSource === "supabase" && " · Supabase (analytics_snapshots)"}
                      {analytics.persistSource === "database" && " · Database snapshot"}
                      {analytics.persistSource === "file" && " · File snapshot (demo)"}
                    </p>
                  )}
                  {"persistedAt" in analytics && !analytics.persistedAt && (
                    <p className="text-center text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg py-2 px-3 max-w-xl mx-auto">
                      Report could not be persisted (check server logs). Numbers below are still live for this day.
                    </p>
                  )}
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                      <p className="text-xs uppercase text-slate-500 font-semibold">Orders placed</p>
                      <p className="text-2xl font-bold text-slate-900 mt-1">{analytics.orderCount}</p>
                    </div>
                    <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                      <p className="text-xs uppercase text-slate-500 font-semibold">Total sales (day)</p>
                      <p className="text-2xl font-bold text-primary mt-1">₹{analytics.totalRevenue.toFixed(2)}</p>
                    </div>
                    <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                      <p className="text-xs uppercase text-slate-500 font-semibold">Paid (marked paid)</p>
                      <p className="text-2xl font-bold text-emerald-700 mt-1">₹{analytics.paidRevenue.toFixed(2)}</p>
                      <p className="text-xs text-slate-500 mt-1">{analytics.paidOrderCount} orders</p>
                    </div>
                    <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                      <p className="text-xs uppercase text-slate-500 font-semibold">Avg order value</p>
                      <p className="text-2xl font-bold text-slate-900 mt-1">₹{analytics.averageOrderValue.toFixed(2)}</p>
                    </div>
                    <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                      <p className="text-xs uppercase text-slate-500 font-semibold">Items sold</p>
                      <p className="text-2xl font-bold text-slate-900 mt-1">{analytics.totalItemsSold}</p>
                    </div>
                    <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                      <p className="text-xs uppercase text-slate-500 font-semibold">Tables served</p>
                      <p className="text-2xl font-bold text-slate-900 mt-1">{analytics.uniqueTables}</p>
                    </div>
                  </div>

                  {analytics.peakHour && (
                    <p className="text-sm text-slate-600 text-center">
                      Busiest hour: <strong>{analytics.peakHour.hour}:00</strong> ({analytics.peakHour.count} orders)
                    </p>
                  )}

                  {Array.isArray(analytics.tablePerformance) && analytics.tablePerformance.length > 0 && (
                    <section className="bg-white rounded-xl p-4 border border-slate-100">
                      <h3 className="font-bold text-slate-900 mb-1">Table performance</h3>
                      <p className="text-xs text-slate-500 mb-3">
                        Revenue by table for this day (high / medium / low by tertiles).
                      </p>
                      <div className="flex flex-wrap gap-2 mb-4">
                        {(() => {
                          const sorted = [...analytics.tablePerformance].sort(
                            (a, b) => (b.totalRevenue || 0) - (a.totalRevenue || 0)
                          );
                          return sorted.map((row) => {
                            const h = tablePerformanceHeat(sorted, row);
                            return (
                              <div
                                key={row.table}
                                title={`#${row.table} · ${h.label} revenue`}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-sm font-semibold ${h.chip}`}
                              >
                                <span>[#{row.table}]</span>
                                <span aria-hidden>{h.emoji}</span>
                              </div>
                            );
                          });
                        })()}
                      </div>
                      <ul className="space-y-2">
                        {[...analytics.tablePerformance]
                          .sort((a, b) => (b.totalRevenue || 0) - (a.totalRevenue || 0))
                          .map((row) => {
                            const sorted = [...analytics.tablePerformance].sort(
                              (a, b) => (b.totalRevenue || 0) - (a.totalRevenue || 0)
                            );
                            const h = tablePerformanceHeat(sorted, row);
                            return (
                              <li
                                key={row.table}
                                className="flex flex-wrap items-center justify-between gap-2 text-sm border-b border-slate-100 pb-2 last:border-0"
                              >
                                <span className="font-medium text-slate-800">
                                  Table #{row.table}{" "}
                                  <span className="text-slate-400 font-normal">
                                    ({row.totalOrders} orders) {h.emoji}
                                  </span>
                                </span>
                                <span className="font-bold text-primary tabular-nums">
                                  ₹{Number(row.totalRevenue).toFixed(2)}
                                </span>
                              </li>
                            );
                          })}
                      </ul>
                    </section>
                  )}

                  <section className="bg-white rounded-xl p-4 border border-slate-100">
                    <h3 className="font-bold text-slate-900 mb-3">Most ordered items</h3>
                    {analytics.topItems.length === 0 ? (
                      <p className="text-sm text-slate-500">No items for this day.</p>
                    ) : (
                      <div className="space-y-2">
                        {analytics.topItems.map((it, i) => (
                          <div key={it.name} className="flex items-center gap-3">
                            <span className="text-xs font-bold text-slate-400 w-5">{i + 1}</span>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between text-sm">
                                <span className="font-medium text-slate-800 truncate pr-2">{it.name}</span>
                                <span className="text-slate-600 shrink-0">×{it.quantity}</span>
                              </div>
                              <div className="h-2 bg-slate-100 rounded-full mt-1 overflow-hidden">
                                <div
                                  className="h-full bg-primary rounded-full"
                                  style={{
                                    width: `${Math.min(100, (it.quantity / analytics.topItems[0].quantity) * 100)}%`
                                  }}
                                />
                              </div>
                            </div>
                            <span className="text-sm font-semibold text-primary w-20 text-right shrink-0">
                              ₹{it.revenue.toFixed(0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="bg-white rounded-xl p-4 border border-slate-100">
                    <h3 className="font-bold text-slate-900 mb-1">Orders by hour</h3>
                    <p className="text-[11px] text-slate-500 mb-3">
                      Local hour ({analytics.analyticsTimezone || "Asia/Kolkata"})
                    </p>
                    {(() => {
                      const raw = analytics.byHour;
                      const hours =
                        Array.isArray(raw) && raw.length === 24
                          ? raw.map((c) => Number(c) || 0)
                          : Array.from({ length: 24 }, (_, i) => Number(raw?.[i]) || 0);
                      const max = Math.max(1, ...hours);
                      const maxBarPx = 88;
                      return (
                        <div className="flex items-end gap-1">
                          {hours.map((count, h) => {
                            const barPx =
                              count > 0 ? Math.max(6, (count / max) * maxBarPx) : 3;
                            return (
                              <div key={h} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                                <div
                                  className="w-full flex items-end justify-center"
                                  style={{ height: `${maxBarPx}px` }}
                                >
                                  <div
                                    className={`w-full max-w-[14px] rounded-t shrink-0 ${
                                      count ? "bg-primary" : "bg-slate-200"
                                    }`}
                                    style={{ height: `${barPx}px` }}
                                    title={`${h}:00 — ${count} orders`}
                                  />
                                </div>
                                <span className="text-[9px] text-slate-500 leading-none">{h}</span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </section>

                  <section className="bg-white rounded-xl p-4 border border-slate-100">
                    <h3 className="font-bold text-slate-900 mb-3">Status breakdown</h3>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(analytics.byStatus).map(([st, n]) => (
                        <span
                          key={st}
                          className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-sm capitalize"
                        >
                          {st}: <strong>{n}</strong>
                        </span>
                      ))}
                    </div>
                  </section>

                  <section className="bg-white rounded-xl p-4 border border-slate-100">
                    <h3 className="font-bold text-slate-900 mb-3">Today&apos;s orders (latest)</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-slate-500 border-b border-slate-100">
                            <th className="pb-2 pr-2">Time</th>
                            <th className="pb-2 pr-2">Table</th>
                            <th className="pb-2 pr-2">Items</th>
                            <th className="pb-2 pr-2">Total</th>
                            <th className="pb-2 pr-2">Status</th>
                            <th className="pb-2">Paid</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analytics.recentOrders.map((o) => (
                            <tr key={o._id} className="border-b border-slate-50">
                              <td className="py-2 pr-2 whitespace-nowrap">
                                {new Date(o.createdAt).toLocaleTimeString()}
                              </td>
                              <td className="py-2 pr-2">#{o.table}</td>
                              <td className="py-2 pr-2">{o.itemCount}</td>
                              <td className="py-2 pr-2 font-medium text-primary">₹{Number(o.total).toFixed(2)}</td>
                              <td className="py-2 pr-2">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${orderStatusBadgeClasses(o.status)}`}
                                >
                                  {orderStatusDisplayLabel(o.status)}
                                </span>
                              </td>
                              <td className="py-2">{o.paid ? "Yes" : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {analytics.recentOrders.length === 0 && (
                        <p className="text-slate-500 py-4 text-center">No orders this day.</p>
                      )}
                    </div>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-8 text-slate-900">
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card border border-slate-200 bg-white rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-semibold text-slate-900">Guest requests</h2>
              <button
                type="button"
                onClick={() => void loadStaffOps()}
                className="text-xs px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>
            {pendingStaffRequests.length === 0 ? (
              <p className="text-sm text-slate-500">No pending waiter or bill requests.</p>
            ) : (
              <ul className="space-y-2">
                {pendingStaffRequests.map((r) => (
                  <li
                    key={r._id}
                    className="flex items-center justify-between gap-2 text-sm border border-slate-100 rounded-lg p-3 bg-slate-50/80"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {r.type === "waiter" ? "🔔 Call waiter" : "💰 Request bill"}
                      </p>
                      <p className="text-slate-600">Table #{r.table}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void markStaffRequestDoneApi(r._id)}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900"
                    >
                      Mark done
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="card border border-slate-200 bg-white rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-semibold text-slate-900">Table cleaning</h2>
              <button
                type="button"
                onClick={() => void loadStaffOps()}
                className="text-xs px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>
            {tablesNeedingCleaning.length === 0 ? (
              <p className="text-sm text-slate-500">No tables waiting to be cleaned.</p>
            ) : (
              <ul className="space-y-2">
                {tablesNeedingCleaning.map((row) => (
                  <li
                    key={row.table}
                    className="flex items-center justify-between gap-2 text-sm border border-rose-200 rounded-lg p-3 bg-rose-50/80"
                  >
                    <p className="font-semibold text-rose-950">
                      🧹 Table #{row.table} → Needs cleaning
                    </p>
                    <button
                      type="button"
                      onClick={() => void markTableCleanedApi(row.table)}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                    >
                      Mark cleaned
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Open bills: per table — See bill expands a bill view; optional edit replaces unpaid orders with one order */}
        <section>
          <h2 className="text-lg font-semibold mb-3 text-slate-900">Open Bills</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {openBillGroups.map((group) => {
              const expanded = openBillTableKey === group.key;
              const mergedView = mergeBillLines(group.orders);
              const guestView = pickGuestInfo(group.orders);
              const nestBlocks = nestOrdersBySessionAndCustomer(group.orders);
              const isEditing = billEdit?.tableKey === group.key;
              const draftTotal =
                isEditing && billEdit
                  ? billEdit.lines.reduce(
                      (s, l) =>
                        s +
                        (parseFloat(String(l.price).replace(/,/g, "")) || 0) *
                          Math.max(1, Number(l.quantity) || 0),
                      0
                    )
                  : group.total;

              const needsClean = dirtyTableSet.has(group.tableNum);

              return (
                <div
                  key={group.key}
                  className={`card text-sm flex flex-col border bg-white shadow-sm rounded-xl ${
                    needsClean ? "border-rose-400 ring-2 ring-rose-200" : "border-slate-200"
                  }`}
                >
                  <div className="p-4 border-b border-slate-100">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="font-semibold text-base text-slate-900">
                        Table #{group.tableNum}
                      </p>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary/10 text-primary-dark border border-primary/20 whitespace-nowrap">
                        {group.count} order{group.count > 1 ? "s" : ""}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Last activity: {group.latestAt.toLocaleString()}
                    </p>
                    <p className="text-sm font-bold text-primary mt-2">
                      Bill total: ₹{draftTotal.toFixed(2)}
                    </p>
                    <div className="flex flex-col gap-2 mt-3 admin-no-print">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => toggleSeeBill(group.key)}
                          className="flex-1 min-w-[92px] py-2 rounded-xl border-2 border-slate-200 bg-white text-slate-800 font-semibold hover:bg-slate-50 text-sm"
                        >
                          {expanded ? "Hide bill" : "See bill"}
                        </button>
                        <button
                          type="button"
                          onClick={() => startBillEdit(group)}
                          className="flex-1 min-w-[92px] py-2 rounded-xl border-2 border-amber-200 bg-amber-50 text-amber-950 font-semibold hover:bg-amber-100 text-sm"
                        >
                          Edit bill
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMarkTablePaid(group.tableNum)}
                          disabled={markingPaidTable === group.tableNum}
                          className="flex-1 min-w-[92px] py-2 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:opacity-60 text-sm"
                        >
                          {markingPaidTable === group.tableNum ? "Marking..." : "Paid"}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCloseTableSession(group.tableNum)}
                        disabled={closingSessionTable === group.tableNum}
                        className="w-full py-2 rounded-xl border-2 border-rose-200 bg-rose-50 text-rose-900 font-semibold text-sm hover:bg-rose-100 disabled:opacity-60"
                      >
                        {closingSessionTable === group.tableNum
                          ? "Closing session…"
                          : "Close PIN session"}
                      </button>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        <strong>Edit bill</strong> opens the full item list for this table (combined orders). Save replaces the open bill with one order.
                      </p>
                    </div>
                  </div>

                  {expanded && (
                    <div className="p-4 bg-slate-50/80">
                      {isEditing && billEdit ? (
                        <div className="space-y-3 admin-no-print">
                          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                            Edit bill (saves as one order for this table)
                          </p>
                          <div className="grid grid-cols-1 gap-2">
                            <input
                              type="text"
                              className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm text-slate-900"
                              placeholder="Customer name"
                              value={billEdit.customerName}
                              onChange={(e) =>
                                setBillEdit((b) =>
                                  b ? { ...b, customerName: e.target.value } : b
                                )
                              }
                            />
                            <input
                              type="tel"
                              className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm text-slate-900"
                              placeholder="Phone"
                              value={billEdit.customerPhone}
                              onChange={(e) =>
                                setBillEdit((b) =>
                                  b ? { ...b, customerPhone: e.target.value } : b
                                )
                              }
                            />
                          </div>
                          <div className="space-y-2 max-h-64 overflow-y-auto">
                            {billEdit.lines.map((line) => (
                              <div
                                key={line.id}
                                className="flex flex-wrap items-end gap-2 bg-white p-2 rounded-lg border border-slate-200"
                              >
                                <input
                                  type="text"
                                  className="flex-1 min-w-[140px] border border-slate-200 rounded px-2 py-1 text-sm"
                                  placeholder="Item"
                                  value={line.name}
                                  onChange={(e) =>
                                    setBillEdit((b) =>
                                      !b
                                        ? b
                                        : {
                                            ...b,
                                            lines: b.lines.map((ln) =>
                                              ln.id === line.id
                                                ? { ...ln, name: e.target.value }
                                                : ln
                                            )
                                          }
                                    )
                                  }
                                />
                                <input
                                  type="number"
                                  min="1"
                                  className="input-no-spinner w-16 border border-slate-200 rounded px-2 py-1 text-sm tabular-nums"
                                  value={line.quantity}
                                  onChange={(e) =>
                                    setBillEdit((b) =>
                                      !b
                                        ? b
                                        : {
                                            ...b,
                                            lines: b.lines.map((ln) =>
                                              ln.id === line.id
                                                ? {
                                                    ...ln,
                                                    quantity: Math.max(
                                                      1,
                                                      parseInt(e.target.value, 10) || 1
                                                    )
                                                  }
                                                : ln
                                            )
                                          }
                                    )
                                  }
                                />
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  autoComplete="off"
                                  className="w-28 min-w-[5.5rem] border border-slate-200 rounded px-2 py-1 text-sm tabular-nums"
                                  placeholder="Price ₹"
                                  value={line.price}
                                  onChange={(e) => {
                                    let v = e.target.value.replace(/,/g, ".").replace(/[^\d.]/g, "");
                                    const dot = v.indexOf(".");
                                    if (dot !== -1) {
                                      v =
                                        v.slice(0, dot + 1) +
                                        v.slice(dot + 1).replace(/\./g, "");
                                    }
                                    setBillEdit((b) =>
                                      !b
                                        ? b
                                        : {
                                            ...b,
                                            lines: b.lines.map((ln) =>
                                              ln.id === line.id ? { ...ln, price: v } : ln
                                            )
                                          }
                                    );
                                  }}
                                />
                                <button
                                  type="button"
                                  className="text-red-600 px-2 text-lg leading-none"
                                  onClick={() =>
                                    setBillEdit((b) =>
                                      !b
                                        ? b
                                        : {
                                            ...b,
                                            lines: b.lines.filter((ln) => ln.id !== line.id)
                                          }
                                    )
                                  }
                                  aria-label="Remove line"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <button
                              type="button"
                              className="flex-1 py-2 rounded-lg border border-dashed border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-100"
                              onClick={() =>
                                setBillEdit((b) =>
                                  !b
                                    ? b
                                    : {
                                        ...b,
                                        lines: [
                                          ...b.lines,
                                          {
                                            id: newBillLineId(),
                                            name: "",
                                            quantity: 1,
                                            price: ""
                                          }
                                        ]
                                      }
                                )
                              }
                            >
                              + Add line
                            </button>
                            <button
                              type="button"
                              className="flex-1 py-2 rounded-lg border-2 border-amber-200 bg-amber-50 text-amber-950 text-sm font-semibold hover:bg-amber-100"
                              onClick={() => appendPresetBillLine("Parcel charge")}
                              title="Keyboard: Alt+P"
                            >
                              + Parcel charge
                              <span className="block text-[10px] font-normal text-amber-800/90 mt-0.5">
                                Alt+P
                              </span>
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-500">
                            Shortcut while editing: <kbd className="px-1 py-0.5 rounded border border-slate-200 bg-white">Alt</kbd>{" "}
                            + <kbd className="px-1 py-0.5 rounded border border-slate-200 bg-white">P</kbd> adds a parcel line.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={saveOpenBill}
                              disabled={billSavingTableKey === group.key}
                              className="flex-1 py-2 rounded-xl bg-primary text-white font-semibold disabled:opacity-60 text-sm"
                            >
                              {billSavingTableKey === group.key ? "Saving…" : "Save changes"}
                            </button>
                            <button
                              type="button"
                              onClick={cancelBillEdit}
                              className="flex-1 py-2 rounded-xl border-2 border-slate-200 bg-white font-semibold text-sm"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="open-bill-print-root bg-white rounded-xl border border-slate-200 p-4 text-slate-900">
                            <div className="text-center border-b border-slate-200 pb-3 mb-3">
                              <p className="font-bold text-lg">JustCafe&apos;s  Cafe</p>
                              <p className="text-xs text-slate-600 mt-1">Open bill — Table #{group.tableNum}</p>
                              <p className="text-xs text-slate-500 mt-1">
                                {group.latestAt.toLocaleString()}
                              </p>
                            </div>
                            {(guestView.customerName || guestView.customerPhone) && (
                              <div className="text-xs text-slate-600 mb-3 space-y-0.5">
                                {guestView.customerName && (
                                  <p>Guest: {guestView.customerName}</p>
                                )}
                                {guestView.customerPhone && (
                                  <p>Phone: {guestView.customerPhone}</p>
                                )}
                              </div>
                            )}
                            {nestBlocks.length > 0 && (
                              <div className="text-left border border-slate-200 rounded-lg p-3 bg-slate-50/90 mb-3 admin-print-hide">
                                <p className="text-xs font-semibold text-slate-600 uppercase mb-2">
                                  By session &amp; guest
                                </p>
                                {nestBlocks.map((block) => (
                                  <div key={block.sessionKey} className="mb-3 last:mb-0">
                                    <p className="text-[11px] font-bold text-primary mb-1.5">
                                      {block.sessionLabel}
                                    </p>
                                    {block.customers.map((c, i) => (
                                      <div key={`${c.name}-${i}`} className="ml-2 mb-2 last:mb-0">
                                        <p className="text-sm font-semibold text-slate-800">{c.name}</p>
                                        {c.phone ? (
                                          <p className="text-[11px] text-slate-500">{c.phone}</p>
                                        ) : null}
                                        <ul className="list-disc list-inside text-xs text-slate-700 mt-1 space-y-0.5">
                                          {c.lines.map((ln, j) => (
                                            <li key={j}>
                                              {ln.name} ×{ln.quantity}
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    ))}
                                  </div>
                                ))}
                              </div>
                            )}
                            <table className="w-full text-xs sm:text-sm">
                              <thead>
                                <tr className="text-left text-slate-500 border-b border-slate-200">
                                  <th className="py-1.5 pr-2 font-semibold">Item</th>
                                  <th className="py-1.5 px-1 font-semibold text-center w-12">Qty</th>
                                  <th className="py-1.5 px-1 font-semibold text-right">Rate</th>
                                  <th className="py-1.5 pl-2 font-semibold text-right">Amount</th>
                                </tr>
                              </thead>
                              <tbody>
                                {mergedView.map((it, idx) => (
                                  <tr key={`${it.name}-${it.price}-${idx}`} className="border-b border-slate-100">
                                    <td className="py-1.5 pr-2">{it.name}</td>
                                    <td className="py-1.5 px-1 text-center">{it.quantity}</td>
                                    <td className="py-1.5 px-1 text-right">₹{it.price.toFixed(2)}</td>
                                    <td className="py-1.5 pl-2 text-right font-medium">
                                      ₹{(it.price * it.quantity).toFixed(2)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            <div className="flex justify-between items-center mt-3 pt-3 border-t-2 border-slate-200 font-bold text-base">
                              <span>Total</span>
                              <span className="text-primary">₹{group.total.toFixed(2)}</span>
                            </div>
                            {group.count > 1 && (
                              <p className="text-[10px] text-slate-500 mt-2">
                                Combined from {group.count} orders on this table.
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2 mt-3 admin-no-print">
                            <button
                              type="button"
                              onClick={() => printOpenBill(group, guestView, mergedView)}
                              className="flex-1 py-2 rounded-xl border-2 border-slate-200 bg-white font-semibold text-sm hover:bg-slate-50"
                            >
                              Print bill
                            </button>
                            <button
                              type="button"
                              onClick={() => startBillEdit(group)}
                              className="flex-1 py-2 rounded-xl border-2 border-primary/30 bg-primary/10 font-semibold text-sm text-slate-900 hover:bg-primary/20"
                            >
                              Edit bill
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {openBillGroups.length === 0 && (
              <p className="text-sm text-slate-500 md:col-span-2 xl:col-span-3">
                No open bills. All tables are settled.
              </p>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2 text-slate-900">Live order board</h2>
          <p className="text-sm text-slate-600 mb-4">
            Orders are grouped by table (newest activity first). The board shows the latest 20 orders until you use{" "}
            <span className="font-medium text-slate-800">View All Orders</span>. Click a table header to expand or collapse.
            Same as Kitchen:{" "}
            <span className="font-medium text-slate-800">double-click</span> a card to mark served, or{" "}
            <span className="font-medium text-slate-800">long-press</span> (~
            {Math.round(KITCHEN_LONG_PRESS_MS / 100) / 10}s) for actions. For a full-page list, use{" "}
            <Link to="/admin/orders" className="text-primary font-semibold hover:underline">
              All orders
            </Link>
            .
          </p>
          <KitchenOrderBoard
            orders={orders}
            showClearScreen={false}
            emptyMessage="No orders yet."
            groupByTable
            initialDisplayLimit={20}
            tableLabelMap={tableLabelMap}
          />
        </section>

        <section>
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="text-lg font-semibold text-slate-900">Customer reviews</h2>
            <button
              type="button"
              onClick={load}
              className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
            >
              Refresh reviews
            </button>
          </div>
          <div className="space-y-4">
            {reviews.map((r) => (
              <div
                key={r._id}
                className="card border border-slate-100 p-4 flex flex-col sm:flex-row sm:items-start gap-4"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="text-2xl tracking-tight" aria-hidden>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span key={n} className={n <= r.rating ? "text-amber-400" : "text-slate-200"}>
                          ★
                        </span>
                      ))}
                    </span>
                    <span className="text-sm font-semibold text-slate-800">{r.rating}/5</span>
                    <span className="text-sm text-slate-500">Table #{r.table}</span>
                  </div>
                  {(r.customerName || r.customerPhone) && (
                    <p className="text-sm text-slate-600 mb-2">
                      {r.customerName}
                      {r.customerName && r.customerPhone ? " · " : ""}
                      {r.customerPhone}
                    </p>
                  )}
                  {r.feedback ? (
                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{r.feedback}</p>
                  ) : (
                    <p className="text-sm text-slate-400 italic">No written feedback</p>
                  )}
                  <p className="text-xs text-slate-400 mt-2">
                    {new Date(r.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="w-full sm:w-72 shrink-0">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Admin note</label>
                  <textarea
                    rows={3}
                    value={reviewNotes[r._id] ?? ""}
                    onChange={(e) =>
                      setReviewNotes((prev) => ({ ...prev, [r._id]: e.target.value }))
                    }
                    placeholder="Internal notes, follow-up…"
                    className="w-full text-sm border border-slate-200 rounded-lg px-2 py-1.5 text-slate-900 mb-2"
                  />
                  <button
                    type="button"
                    onClick={() => saveReviewNote(r._id)}
                    disabled={savingReviewId === r._id}
                    className="w-full py-2 rounded-lg bg-slate-800 text-white text-sm font-medium hover:bg-slate-900 disabled:opacity-50"
                  >
                    {savingReviewId === r._id ? "Saving…" : "Save note"}
                  </button>
                </div>
              </div>
            ))}
            {reviews.length === 0 && (
              <p className="text-sm text-slate-500">No reviews yet. They appear after guests submit feedback following checkout.</p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

