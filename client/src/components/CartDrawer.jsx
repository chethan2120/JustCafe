import React, { useMemo, useState, useEffect } from "react";
import SlideToPlaceOrder from "./SlideToPlaceOrder.jsx";
import { effectiveOrderStatusForUi } from "../utils/orderStatusUi.js";

const STATUS_STYLE = {
  pending: "bg-amber-100 text-amber-950 border-orange-300",
  served: "bg-slate-200/50 text-slate-500 border-slate-300/60 opacity-70"
};

/** Static upsell map — keyword in cart line name → suggest menu items containing these words. */
const UPSELL_RULES = [
  { match: ["dosa"], suggest: ["coffee", "vada"] },
  { match: ["pizza"], suggest: ["coke", "fries"] },
  { match: ["sandwich"], suggest: ["juice"] }
];

function suggestedMenuItems(cart, menu) {
  if (!Array.isArray(menu) || menu.length === 0 || !Array.isArray(cart) || cart.length === 0) {
    return [];
  }
  const wanted = new Set();
  for (const line of cart) {
    const n = String(line.name || "").toLowerCase();
    for (const rule of UPSELL_RULES) {
      if (rule.match.some((k) => n.includes(k))) {
        rule.suggest.forEach((w) => wanted.add(w));
      }
    }
  }
  const cartIds = new Set(cart.map((c) => c._id));
  const seen = new Set();
  const out = [];
  for (const w of wanted) {
    const mi = menu.find(
      (m) =>
        String(m.name || "")
          .toLowerCase()
          .includes(w) && m.isAvailable !== false
    );
    if (mi && !cartIds.has(mi._id) && !seen.has(mi._id)) {
      seen.add(mi._id);
      out.push(mi);
    }
  }
  return out.slice(0, 8);
}

export default function CartDrawer({
  items,
  menu = [],
  runningOrders = [],
  table,
  isOpen,
  onClose,
  onPlaceOrder,
  isPlacing,
  onCheckout,
  onCheckoutClick,
  isCheckingOut,
  onRefreshOrders,
  onChangeQuantity,
  onRepeatLastOrder,
  lastOrderRev = 0,
  onAddSuggestedItem
}) {
  const cartTotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const billTotal = runningOrders.reduce((sum, o) => sum + (o.total || 0), 0);
  const totalBill = billTotal + cartTotal;

  const suggestions = useMemo(() => suggestedMenuItems(items, menu), [items, menu]);

  const [hasLastOrder, setHasLastOrder] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("lastOrder");
      if (!raw) {
        setHasLastOrder(false);
        return;
      }
      const parsed = JSON.parse(raw);
      setHasLastOrder(Array.isArray(parsed) && parsed.length > 0);
    } catch {
      setHasLastOrder(false);
    }
  }, [isOpen, lastOrderRev, items.length]);

  useEffect(() => {
    if (isOpen && table && onRefreshOrders) {
      const id = setInterval(onRefreshOrders, 8000);
      return () => clearInterval(id);
    }
  }, [isOpen, table, onRefreshOrders]);

  const addSuggested =
    onAddSuggestedItem ||
    (() => {
      /* no-op if parent omitted */
    });

  return (
    <div
      className={`fixed inset-y-0 right-0 w-full sm:w-[28rem] bg-white shadow-2xl transform transition-transform duration-300 z-40 flex flex-col ${
        isOpen ? "translate-x-0" : "translate-x-full"
      }`}
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
        <h2 className="text-lg font-bold text-slate-900">My Cart</h2>
        <button
          onClick={onClose}
          className="w-9 h-9 rounded-full border border-slate-200 text-slate-500 hover:bg-slate-100 flex items-center justify-center"
        >
          ✕
        </button>
      </div>
      <div className="p-4 overflow-y-auto flex-1 space-y-6">
        {/* Placed orders (running bill) */}
        {runningOrders.length > 0 && (
          <section>
            <h3 className="text-sm font-bold text-slate-700 mb-2 flex items-center justify-between">
              <span>Placed orders</span>
              <span className="text-primary font-semibold">Bill: ₹{billTotal.toFixed(2)}</span>
            </h3>
            <ul className="space-y-3">
              {runningOrders.map((order) => (
                <li
                  key={order._id}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 p-3"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-slate-500">
                      {order.createdAt ? new Date(order.createdAt).toLocaleTimeString() : ""}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${
                        STATUS_STYLE[effectiveOrderStatusForUi(order.status)] || STATUS_STYLE.pending
                      }`}
                    >
                      {effectiveOrderStatusForUi(order.status) === "served" ? "Served" : "Ordered"}
                    </span>
                  </div>
                  <ul className="space-y-1 text-sm text-slate-700">
                    {order.items?.map((it, idx) => (
                      <li key={idx} className="flex justify-between">
                        <span>
                          {it.name} × {it.quantity}
                        </span>
                        <span className="text-slate-600">₹{(it.price * it.quantity).toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-right text-sm font-bold text-primary mt-2">
                    Order total: ₹{(order.total || 0).toFixed(2)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Current order (cart) */}
        <section>
          <h3 className="text-sm font-bold text-slate-700 mb-2">Current order</h3>
          {items.length === 0 && runningOrders.length === 0 && (
            <p className="text-slate-500 text-sm py-4 text-center">Your cart is empty. Add something tasty!</p>
          )}
          {items.length === 0 && runningOrders.length > 0 && (
            <p className="text-slate-500 text-sm py-2">No new items. Add more or checkout.</p>
          )}
          {items.length > 0 && (
            <ul className="space-y-2">
              {items.map((item) => (
                <div
                  key={item._id}
                  className="flex items-center justify-between gap-2 border border-slate-100 rounded-xl p-3 bg-white"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 truncate">{item.name}</p>
                    <p className="text-xs text-slate-500">₹{item.price.toFixed(2)} each</p>
                  </div>
                  {onChangeQuantity ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onChangeQuantity(item._id, -1)}
                        className="w-9 h-9 rounded-full border-2 border-slate-200 text-slate-700 font-bold hover:bg-slate-100 flex items-center justify-center"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="w-8 text-center font-bold text-slate-900 tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeQuantity(item._id, 1)}
                        className="w-9 h-9 rounded-full bg-primary text-white font-bold hover:bg-primary-dark flex items-center justify-center shadow-sm"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                  ) : null}
                  <div className="font-bold text-primary text-right min-w-[4rem] shrink-0">
                    ₹{(item.price * item.quantity).toFixed(2)}
                  </div>
                </div>
              ))}
            </ul>
          )}
        </section>

        {hasLastOrder && typeof onRepeatLastOrder === "function" && (
          <section>
            <button
              type="button"
              onClick={onRepeatLastOrder}
              className="w-full py-2.5 rounded-xl border-2 border-primary/40 bg-primary/5 text-primary-dark font-semibold text-sm hover:bg-primary/10"
            >
              Repeat last order
            </button>
          </section>
        )}

        {suggestions.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <h3 className="text-sm font-bold text-slate-800 mb-2">You may also like</h3>
            <ul className="space-y-2">
              {suggestions.map((mi) => (
                <li key={mi._id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-slate-800 font-medium truncate min-w-0">{mi.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-slate-600 tabular-nums">₹{Number(mi.price).toFixed(0)}</span>
                    <button
                      type="button"
                      onClick={() => addSuggested(mi)}
                      className="px-3 py-1 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary-dark"
                    >
                      Add
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="border-t border-slate-200 px-5 py-4 bg-slate-50 space-y-3">
        <div className="space-y-1 text-sm">
          {runningOrders.length > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Bill total (placed orders)</span>
              <span className="font-semibold">₹{billTotal.toFixed(2)}</span>
            </div>
          )}
          {items.length > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Cart total</span>
              <span className="font-semibold">₹{cartTotal.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between pt-1 border-t border-slate-200">
            <span className="font-bold text-slate-900">Current total bill</span>
            <span className="text-lg font-bold text-primary">₹{totalBill.toFixed(2)}</span>
          </div>
        </div>
        <div className="space-y-2">
          <SlideToPlaceOrder
            disabled={items.length === 0}
            loading={isPlacing}
            onConfirm={onPlaceOrder}
          />
          {onCheckout && (
            <button
              type="button"
              onClick={onCheckoutClick || onCheckout}
              disabled={isCheckingOut}
              className="w-full py-2.5 rounded-xl border-2 border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-60 transition-colors text-sm flex items-center justify-center gap-2"
            >
              {isCheckingOut ? "Closing bill..." : "Checkout / Close bill"}
              <span className="font-bold text-primary">₹{totalBill.toFixed(2)}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
