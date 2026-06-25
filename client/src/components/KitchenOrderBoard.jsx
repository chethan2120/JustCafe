import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { updateOrderStatusById } from "../lib/supabase/cafeData.js";
import { toastApiError } from "../lib/toastBus.js";
import { effectiveOrderStatusForUi } from "../utils/orderStatusUi.js";
import OrderCard from "./OrderCard.jsx";

/** Human-friendly order number for tickets (demo: order12 → 12; Mongo: last 6 of id). */
export function kitchenOrderNumber(order) {
  const id = String(order?._id ?? "");
  const demo = id.match(/^order(\d+)$/i);
  if (demo) return demo[1];
  if (/^[a-f0-9-]{36}$/i.test(id)) return id.replace(/-/g, "").slice(-6).toUpperCase();
  if (/^[a-f\d]{24}$/i.test(id)) return id.slice(-6).toUpperCase();
  return id.replace(/^order/i, "") || "—";
}

export const KITCHEN_LONG_PRESS_MS = 550;

/**
 * Kitchen-style order grid: pending vs served, double-click to mark served, long-press for action sheet.
 * Data (orders, socket) is owned by the parent; this component only renders and calls PUT.
 */
function groupOrdersByTable(ordersList) {
  const acc = {};
  for (const order of ordersList) {
    const k = String(order.table ?? "");
    if (!acc[k]) acc[k] = [];
    acc[k].push(order);
  }
  for (const key of Object.keys(acc)) {
    acc[key].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
  return acc;
}

function tableKeysByRecentFirst(grouped) {
  return Object.keys(grouped).sort((ka, kb) => {
    const a = grouped[ka][0];
    const b = grouped[kb][0];
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

function tableOrdersTotalAmount(list) {
  return list.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
}

export default function KitchenOrderBoard({
  orders,
  showClearScreen = false,
  onClearScreen,
  emptyMessage = "No orders yet. Orders will appear here in real time.",
  /** Optional wrapper class for the outer container (grid + footer). */
  className = "",
  /** Admin live board: group by table, compact cards, collapsible sections. */
  groupByTable = false,
  /**
   * When set (e.g. 20), only that many orders render until "View All" expands.
   * Full `orders` prop is unchanged; sorting stays as provided by the parent.
   */
  initialDisplayLimit = null,
  /** Optional map: { [tableNumber]: "Window-1" } */
  tableLabelMap = {}
}) {
  const [statusPickerOrder, setStatusPickerOrder] = useState(null);
  const [collapsedTableKeys, setCollapsedTableKeys] = useState(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const longPressTimerRef = useRef(null);
  const longPressOrderIdRef = useRef(null);
  const skipNextDoubleClickRef = useRef(false);
  const statusInFlightRef = useRef(new Set());

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current != null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOrderIdRef.current = null;
  }, []);

  useEffect(() => {
    if (!statusPickerOrder) return;
    function onKey(e) {
      if (e.key === "Escape") setStatusPickerOrder(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [statusPickerOrder]);

  async function updateStatus(id, status) {
    await updateOrderStatusById(id, status);
  }

  async function markOrderServed(order) {
    if (skipNextDoubleClickRef.current) {
      skipNextDoubleClickRef.current = false;
      return;
    }
    if (effectiveOrderStatusForUi(order.status) === "served") return;
    const sid = String(order._id);
    if (statusInFlightRef.current.has(sid)) return;
    statusInFlightRef.current.add(sid);
    try {
      await updateStatus(order._id, "served");
    } catch (e) {
      toastApiError(e);
    } finally {
      statusInFlightRef.current.delete(sid);
    }
  }

  function handleCardPointerDown(order, e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    clearLongPressTimer();
    longPressOrderIdRef.current = order._id;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      if (longPressOrderIdRef.current !== order._id) return;
      longPressOrderIdRef.current = null;
      skipNextDoubleClickRef.current = true;
      window.setTimeout(() => {
        skipNextDoubleClickRef.current = false;
      }, 400);
      try {
        if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(35);
      } catch (_) {}
      setStatusPickerOrder(order);
    }, KITCHEN_LONG_PRESS_MS);
  }

  async function setOrderStatusFromPicker(order, status) {
    if (!order || order.status === status) {
      setStatusPickerOrder(null);
      return;
    }
    const sid = String(order._id);
    if (statusInFlightRef.current.has(sid)) return;
    statusInFlightRef.current.add(sid);
    try {
      await updateStatus(order._id, status);
      setStatusPickerOrder(null);
    } catch (e) {
      toastApiError(e);
    } finally {
      statusInFlightRef.current.delete(sid);
    }
  }

  const statusPickerResolved = useMemo(() => {
    if (!statusPickerOrder) return null;
    return orders.find((o) => String(o._id) === String(statusPickerOrder._id)) ?? statusPickerOrder;
  }, [statusPickerOrder, orders]);

  const pickerEffective = statusPickerResolved
    ? effectiveOrderStatusForUi(statusPickerResolved.status)
    : null;

  const visibleOrders = useMemo(() => {
    if (initialDisplayLimit == null) return orders;
    if (showAll) return orders;
    return orders.slice(0, initialDisplayLimit);
  }, [orders, showAll, initialDisplayLimit]);

  const groupedByTable = useMemo(() => groupOrdersByTable(visibleOrders), [visibleOrders]);
  const tableKeysSorted = useMemo(
    () => tableKeysByRecentFirst(groupedByTable),
    [groupedByTable]
  );

  function toggleTableSection(tableKey) {
    setCollapsedTableKeys((prev) => {
      const next = new Set(prev);
      if (next.has(tableKey)) next.delete(tableKey);
      else next.add(tableKey);
      return next;
    });
  }

  function renderOrderCard(order) {
    return (
      <OrderCard
        key={order._id}
        order={order}
        orderNumberShort={kitchenOrderNumber(order)}
        compact={groupByTable}
        showTableInHeader={!groupByTable}
        onPointerDown={(e) => handleCardPointerDown(order, e)}
        onPointerUp={clearLongPressTimer}
        onPointerLeave={clearLongPressTimer}
        onPointerCancel={clearLongPressTimer}
        onDoubleClick={() => markOrderServed(order)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.shiftKey) {
            e.preventDefault();
            setStatusPickerOrder(order);
            return;
          }
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            markOrderServed(order);
          }
        }}
      />
    );
  }

  return (
    <div className={className}>
      {groupByTable ? (
        <div className="space-y-5">
          {orders.length === 0 ? (
            <p className="text-slate-500 text-center py-12">{emptyMessage}</p>
          ) : (
            tableKeysSorted.map((tableKey) => {
              const tableOrders = groupedByTable[tableKey];
              const n = tableOrders.length;
              const totalAmt = tableOrdersTotalAmount(tableOrders);
              const collapsed = collapsedTableKeys.has(tableKey);
              const tableDisplay = tableKey === "" ? "?" : tableKey;
              const tableLabel = String(tableLabelMap[tableDisplay] || "").trim();
              return (
                <section
                  key={tableKey || "unknown"}
                  className="rounded-xl border border-slate-200 bg-slate-50/95 p-4 shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => toggleTableSection(tableKey)}
                    className="w-full flex flex-wrap items-center justify-between gap-2 text-left rounded-lg px-1 py-1 -mx-1 hover:bg-slate-100/80 transition-colors"
                    aria-expanded={!collapsed}
                    aria-label={
                      collapsed
                        ? `Expand orders for table ${tableDisplay}`
                        : `Collapse orders for table ${tableDisplay}`
                    }
                  >
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
                      <span className="text-lg font-bold text-slate-900">
                        Table #{tableDisplay}
                      </span>
                      {tableLabel && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {tableLabel}
                        </span>
                      )}
                      <span className="text-sm text-slate-600">
                        {n} order{n === 1 ? "" : "s"}
                      </span>
                      <span className="text-sm font-semibold text-primary tabular-nums">
                        ₹{totalAmt.toFixed(2)}
                      </span>
                    </div>
                    <span
                      className="shrink-0 text-slate-500 text-sm font-medium tabular-nums"
                      aria-hidden
                    >
                      {collapsed ? "▸" : "▾"}
                    </span>
                  </button>
                  {!collapsed && (
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 min-w-0">
                      {tableOrders.map((order) => renderOrderCard(order))}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {visibleOrders.map((order) => renderOrderCard(order))}
          {orders.length === 0 && (
            <p className="text-slate-500 col-span-full text-center py-12">{emptyMessage}</p>
          )}
        </div>
      )}

      {initialDisplayLimit != null && orders.length > initialDisplayLimit && (
        <div className="text-center mt-4">
          <button
            type="button"
            onClick={() => {
              setShowAll((prev) => {
                const next = !prev;
                if (!prev && next) {
                  requestAnimationFrame(() => {
                    window.scrollTo({
                      top: document.documentElement.scrollHeight,
                      behavior: "smooth"
                    });
                  });
                }
                return next;
              });
            }}
            className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors shadow-sm"
          >
            {showAll ? "Show Less" : "View All Orders"}
          </button>
        </div>
      )}

      {statusPickerResolved && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-status-picker-title"
          onClick={() => setStatusPickerOrder(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="order-status-picker-title" className="text-lg font-bold text-slate-900 mb-1">
              Order
            </h2>
            <p className="text-sm text-slate-500 mb-4">
              Table <span className="font-semibold text-primary">#{statusPickerResolved.table}</span>
              {" · "}
              Order <span className="font-mono font-semibold">#{kitchenOrderNumber(statusPickerResolved)}</span>
            </p>

            {pickerEffective === "pending" ? (
              <button
                type="button"
                onClick={() => setOrderStatusFromPicker(statusPickerResolved, "served")}
                className="w-full py-3 rounded-xl border-2 border-emerald-500 bg-emerald-50 text-emerald-950 font-bold hover:bg-emerald-100 transition-colors"
              >
                Mark as served
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="w-full py-3 rounded-xl border-2 border-slate-200 bg-slate-50 text-slate-400 font-semibold cursor-not-allowed"
              >
                Completed
              </button>
            )}

            <button
              type="button"
              onClick={() => setStatusPickerOrder(null)}
              className="mt-4 w-full py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {showClearScreen && orders.length > 0 && (
        <div className="mt-10 pt-6 border-t border-slate-200 flex justify-center">
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  "Clear screen? All orders will be removed from this view. New orders will still appear when placed."
                )
              ) {
                onClearScreen?.();
              }
            }}
            className="px-6 py-3 rounded-xl border-2 border-slate-300 text-slate-600 font-semibold hover:bg-slate-100 transition-colors"
          >
            Clear screen
          </button>
        </div>
      )}
    </div>
  );
}
