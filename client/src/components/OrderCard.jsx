import React from "react";
import {
  orderCardToneClasses,
  orderStatusBadgeClasses,
  effectiveOrderStatusForUi,
  orderStatusDisplayLabel
} from "../utils/orderStatusUi.js";

/**
 * Kitchen / admin order ticket card — fixed height, scrollable line items.
 * Interaction handlers are passed from the parent (KitchenOrderBoard).
 */
export default function OrderCard({
  order,
  orderNumberShort,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  onDoubleClick,
  onKeyDown,
  /** Smaller card for grouped / dense boards (e.g. admin live board by table). */
  compact = false,
  /** When false, table is omitted from the card (parent shows table header). */
  showTableInHeader = true
}) {
  const items = Array.isArray(order.items) ? order.items : [];
  const firstChunk = items.slice(0, 5);
  const restChunk = items.slice(5);
  const itemsInnerScrollClass = compact
    ? "max-h-[180px] overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgb(209_213_219)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300"
    : "max-h-[180px] overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgb(209_213_219)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300";

  const eff = effectiveOrderStatusForUi(order.status);

  const itemTextMain = compact ? "text-sm font-semibold" : "text-base sm:text-lg font-bold";
  const itemTextQty = compact ? "text-sm font-semibold" : "text-base sm:text-lg font-bold";

  return (
    <div
      role="button"
      tabIndex={0}
      title="Double-click to mark served, or long-press for actions"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerLeave}
      onPointerCancel={onPointerCancel}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
      style={{ WebkitTouchCallout: "none" }}
      className={`flex flex-col shadow-card transition-shadow cursor-pointer select-none touch-manipulation ${orderCardToneClasses(order.status)} ${
        compact
          ? "h-[260px] max-h-[260px] rounded-xl p-3"
          : "h-[320px] rounded-2xl p-4"
      } ${
        eff === "served"
          ? "opacity-50 hover:opacity-60 hover:shadow-card"
          : "hover:shadow-card-hover active:scale-[0.99]"
      }`}
    >
      {/* HEADER */}
      <div className={`shrink-0 flex items-start justify-between gap-2 ${compact ? "mb-1.5" : "mb-2"}`}>
        <div className="min-w-0">
          {showTableInHeader && (
            <>
              <p className="text-xs text-slate-500 uppercase tracking-wider">Table</p>
              <p className={`font-bold text-primary leading-tight ${compact ? "text-lg" : "text-2xl"}`}>
                #{order.table}
              </p>
              <p className={`text-xs text-slate-500 uppercase tracking-wider ${compact ? "mt-1" : "mt-2"}`}>
                Order no.
              </p>
            </>
          )}
          {!showTableInHeader && (
            <p className="text-[10px] text-slate-500 uppercase tracking-wider">Order</p>
          )}
          <p
            className={`font-bold text-slate-900 tabular-nums ${compact ? "text-base" : "text-xl"} ${showTableInHeader ? "" : "leading-tight"}`}
          >
            #{orderNumberShort}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full font-semibold capitalize ${orderStatusBadgeClasses(order.status)} ${
            compact ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-xs"
          }`}
        >
          {orderStatusDisplayLabel(order.status)}
        </span>
      </div>
      <p className={`shrink-0 text-slate-500 ${compact ? "text-[10px] mb-1" : "text-xs mb-2"}`}>
        {new Date(order.createdAt).toLocaleTimeString()}
      </p>

      {/* ITEMS (scrollable) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-hidden pr-0.5">
          <div className={itemsInnerScrollClass}>
            <ul className={`text-slate-900 pb-1 ${compact ? "space-y-1" : "space-y-2"}`}>
              {firstChunk.map((item, idx) => (
                <li
                  key={idx}
                  className={`flex justify-between gap-2 items-baseline border-b border-slate-900/10 last:border-0 ${compact ? "pb-1 last:pb-0" : "pb-2 last:pb-0"}`}
                >
                  <span className={`${itemTextMain} leading-snug min-w-0 flex-1`}>{item.name}</span>
                  <span className={`${itemTextQty} text-slate-600 tabular-nums shrink-0`}>×{item.quantity}</span>
                </li>
              ))}
              {restChunk.length > 0 && (
                <li className="list-none text-center text-xs font-semibold text-slate-600 py-1.5 border-t border-slate-900/15">
                  +{restChunk.length} more items
                </li>
              )}
              {restChunk.map((item, idx) => (
                <li
                  key={`more-${idx}`}
                  className={`flex justify-between gap-2 items-baseline border-b border-slate-900/10 last:border-0 ${compact ? "pb-1 last:pb-0" : "pb-2 last:pb-0"}`}
                >
                  <span className={`${itemTextMain} leading-snug min-w-0 flex-1`}>{item.name}</span>
                  <span className={`${itemTextQty} text-slate-600 tabular-nums shrink-0`}>×{item.quantity}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* FOOTER */}
      <div className={`shrink-0 mt-auto border-t border-slate-900/15 ${compact ? "pt-1.5" : "pt-2"}`}>
        <p className={`font-bold text-primary ${compact ? "text-sm mb-0" : "mb-1"}`}>
          Total: ₹{typeof order.total === "number" ? order.total.toFixed(2) : order.total}
        </p>
        {eff !== "served" ? (
          <p className={`text-slate-500 font-medium ${compact ? "text-[10px] leading-tight" : "text-xs"}`}>
            {compact ? (
              <>
                <span className="text-primary font-semibold">Double-click</span> served
                <span className="text-slate-400"> · Long-press</span>
              </>
            ) : (
              <>
                <span className="text-primary font-semibold">Double-click</span> to mark as served
                <span className="text-slate-400"> · Long-press for actions</span>
              </>
            )}
          </p>
        ) : (
          <p className={`text-slate-400 font-medium ${compact ? "text-[10px]" : "text-xs"}`}>Completed</p>
        )}
      </div>
    </div>
  );
}
