import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchPublicMenu, createAdminWalkInOrder } from "../lib/supabase/cafeData.js";
import { toast, toastApiError, USER_FACING_API_ERROR } from "../lib/toastBus.js";

export default function AdminGenerateBillPage() {
  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [openCats, setOpenCats] = useState(new Set());
  const [cart, setCart] = useState([]);
  const [table, setTable] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastOrder, setLastOrder] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const data = await fetchPublicMenu();
        setMenu(Array.isArray(data) ? data : []);
        setError("");
      } catch (e) {
        setError(USER_FACING_API_ERROR);
        setMenu([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return menu;
    return menu.filter(
      (m) =>
        m.name?.toLowerCase().includes(q) ||
        m.category?.toLowerCase().includes(q)
    );
  }, [menu, search]);

  const byCategory = useMemo(() => {
    const m = {};
    for (const item of filtered) {
      const c = item.category || "Other";
      if (!m[c]) m[c] = [];
      m[c].push(item);
    }
    return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  useEffect(() => {
    if (byCategory.length > 0 && openCats.size === 0) {
      setOpenCats(new Set([byCategory[0][0]]));
    }
  }, [byCategory]);

  const cartTotal = useMemo(
    () => cart.reduce((s, x) => s + x.price * x.quantity, 0),
    [cart]
  );

  function toggleCat(cat) {
    setOpenCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  }

  function addFromMenu(item) {
    setCart((prev) => {
      const key = `m-${item._id}`;
      const found = prev.find((x) => x.key === key);
      if (found) {
        return prev.map((x) =>
          x.key === key ? { ...x, quantity: x.quantity + 1 } : x
        );
      }
      return [
        ...prev,
        {
          key,
          name: item.name,
          price: Number(item.price) || 0,
          quantity: 1
        }
      ];
    });
  }

  function addCustomLine() {
    const name = customName.trim();
    const price = parseFloat(String(customPrice).replace(",", ""));
    if (!name) {
      toast.info("Enter a name for the custom item.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      toast.info("Enter a valid price.");
      return;
    }
    setCart((prev) => [
      ...prev,
      {
        key: `c-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name,
        price,
        quantity: 1
      }
    ]);
    setCustomName("");
    setCustomPrice("");
  }

  function setLineQty(key, qty) {
    const n = Math.max(0, parseInt(qty, 10) || 0);
    setCart((prev) =>
      n === 0
        ? prev.filter((x) => x.key !== key)
        : prev.map((x) => (x.key === key ? { ...x, quantity: n } : x))
    );
  }

  function removeLine(key) {
    setCart((prev) => prev.filter((x) => x.key !== key));
  }

  async function createOrderAndBill() {
    const t = parseInt(String(table).trim(), 10);
    if (!Number.isFinite(t) || t <= 0) {
      toast.info("Enter a valid table number.");
      return;
    }
    if (cart.length === 0) {
      toast.info("Add at least one item.");
      return;
    }
    if (submitting) return;
    try {
      setSubmitting(true);
      const items = cart.map(({ name, quantity, price }) => ({
        name,
        quantity,
        price: Number(price)
      }));
      const payload = {
        table: t,
        items,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim()
      };
      const data = await createAdminWalkInOrder(payload);
      setLastOrder(data);
      setCart([]);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      if (import.meta.env.DEV) {
        console.error("Generate bill / create order:", e.response?.status, e.response?.data || e);
      }
      toastApiError(e);
    } finally {
      setSubmitting(false);
    }
  }

  function printBill() {
    window.print();
  }

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      <style>{`
        @media print {
          @page {
            size: 80mm auto;
            margin: 3mm;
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
          #admin-bill-print, #admin-bill-print * { visibility: visible; }
          #admin-bill-print {
            position: static !important;
            left: auto !important;
            top: auto !important;
            width: 100% !important;
            padding: 2mm 0 !important;
            margin: 0 !important;
            background: white !important;
            color: #000 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            font-size: 10pt !important;
            line-height: 1.35 !important;
          }
          #admin-bill-print table { width: 100% !important; }
          .no-print { display: none !important; }
        }
      `}</style>

      <header className="no-print border-b border-slate-200 bg-white px-4 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Generate bill</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Add items (no photos), create the order, then print the bill.
            </p>
          </div>
          <Link
            to="/admin"
            className="px-4 py-2 rounded-xl border-2 border-slate-200 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50"
          >
            ← Admin home
          </Link>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6 grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 space-y-4 no-print">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <label className="text-sm font-medium text-slate-700 block mb-2">
              Search menu
            </label>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Item or category…"
              className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900"
            />
          </div>

          {loading && (
            <p className="text-slate-500 text-center py-8">Loading menu…</p>
          )}
          {error && (
            <p className="text-red-600 text-center py-4">{error}</p>
          )}

          {!loading && !error && (
            <div className="space-y-2">
              {byCategory.map(([cat, items]) => {
                const open = openCats.has(cat);
                return (
                  <div
                    key={cat}
                    className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCat(cat)}
                      className="w-full flex items-center justify-between px-4 py-3 text-left font-semibold text-slate-900 hover:bg-slate-50"
                    >
                      <span>{cat}</span>
                      <span className="text-slate-500">{open ? "−" : "+"}</span>
                    </button>
                    {open && (
                      <ul className="divide-y divide-slate-100 border-t border-slate-100">
                        {items.map((item) => (
                          <li
                            key={item._id}
                            className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-slate-900 truncate">
                                {item.name}
                              </p>
                              <p className="text-primary font-semibold">
                                ₹{Number(item.price).toFixed(2)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => addFromMenu(item)}
                              className="shrink-0 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-dark"
                            >
                              Add
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm no-print">
            <h2 className="font-bold text-slate-900 mb-3">Custom line</h2>
            <p className="text-xs text-slate-500 mb-3">
              For items not on the menu (e.g. special charge).
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Description"
                className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={customPrice}
                onChange={(e) => {
                  let v = e.target.value.replace(/,/g, ".").replace(/[^\d.]/g, "");
                  const dot = v.indexOf(".");
                  if (dot !== -1) {
                    v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, "");
                  }
                  setCustomPrice(v);
                }}
                placeholder="₹"
                className="w-full sm:w-28 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
              <button
                type="button"
                onClick={addCustomLine}
                className="px-4 py-2 rounded-xl border-2 border-slate-200 font-semibold text-slate-800 hover:bg-slate-50"
              >
                Add line
              </button>
            </div>
          </div>
        </div>

        <aside className="lg:col-span-2 no-print">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm sticky top-4 space-y-4">
            <h2 className="font-bold text-slate-900">Bill draft</h2>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                Table #
              </label>
              <input
                type="number"
                min="1"
                value={table}
                onChange={(e) => setTable(e.target.value)}
                className="input-no-spinner w-full border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                placeholder="e.g. 5"
              />
            </div>
            <div className="grid grid-cols-1 gap-2">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer name (optional)"
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-slate-900 text-sm"
              />
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-slate-900 text-sm"
              />
            </div>

            {cart.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No items yet.</p>
            ) : (
              <ul className="space-y-2 max-h-60 overflow-y-auto">
                {cart.map((line) => (
                  <li
                    key={line.key}
                    className="flex items-center gap-2 border border-slate-100 rounded-lg p-2 text-sm"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {line.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        ₹{line.price.toFixed(2)} × {line.quantity}
                      </p>
                    </div>
                    <input
                      type="number"
                      min="1"
                      className="input-no-spinner w-14 border border-slate-200 rounded-lg px-1 py-1 text-center text-slate-900"
                      value={line.quantity}
                      onChange={(e) =>
                        setLineQty(line.key, e.target.value)
                      }
                    />
                    <button
                      type="button"
                      onClick={() => removeLine(line.key)}
                      className="text-red-600 px-2 text-lg leading-none"
                      aria-label="Remove"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex justify-between items-center pt-2 border-t border-slate-200">
              <span className="font-semibold text-slate-800">Total</span>
              <span className="text-lg font-bold text-primary">
                ₹{cartTotal.toFixed(2)}
              </span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={createOrderAndBill}
              className="w-full py-3 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:opacity-60"
            >
              {submitting ? "Creating order…" : "Create order & show bill"}
            </button>
          </div>
        </aside>
      </div>

      {lastOrder && (
        <div className="max-w-lg mx-auto px-4 pb-12">
          <div
            id="admin-bill-print"
            className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm print:border-0 print:shadow-none"
          >
            <div className="text-center border-b border-slate-200 pb-4 mb-4">
              <h2 className="text-xl font-bold text-slate-900">JustCafe&apos;s  Cafe</h2>
              <p className="text-sm text-slate-600 mt-1">Bill / Order receipt</p>
            </div>
            <dl className="text-sm space-y-1 text-slate-700">
              <div className="flex justify-between">
                <dt>Order ID</dt>
                <dd className="font-mono">{String(lastOrder._id)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Table</dt>
                <dd>{lastOrder.table}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Date</dt>
                <dd>
                  {lastOrder.createdAt
                    ? new Date(lastOrder.createdAt).toLocaleString()
                    : new Date().toLocaleString()}
                </dd>
              </div>
              {(lastOrder.customerName || lastOrder.customerPhone) && (
                <>
                  {lastOrder.customerName && (
                    <div className="flex justify-between">
                      <dt>Name</dt>
                      <dd>{lastOrder.customerName}</dd>
                    </div>
                  )}
                  {lastOrder.customerPhone && (
                    <div className="flex justify-between">
                      <dt>Phone</dt>
                      <dd>{lastOrder.customerPhone}</dd>
                    </div>
                  )}
                </>
              )}
            </dl>
            <table className="w-full text-sm mt-6">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600">
                  <th className="py-2 pr-2 font-semibold">Item</th>
                  <th className="py-2 px-1 font-semibold text-center">Qty</th>
                  <th className="py-2 pl-2 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(lastOrder.items || []).map((it, i) => (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="py-2 pr-2 text-slate-900">{it.name}</td>
                    <td className="py-2 px-1 text-center">{it.quantity}</td>
                    <td className="py-2 pl-2 text-right">
                      ₹{(it.price * it.quantity).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between items-center mt-4 pt-4 border-t-2 border-slate-200 text-lg font-bold text-slate-900">
              <span>Total</span>
              <span className="text-primary">
                ₹{Number(lastOrder.total || 0).toFixed(2)}
              </span>
            </div>
            <p className="text-xs text-slate-500 text-center mt-6">
              Thank you for visiting.
            </p>
          </div>
          <div className="no-print flex gap-3 justify-center mt-4">
            <button
              type="button"
              onClick={printBill}
              className="px-5 py-2.5 rounded-xl border-2 border-slate-200 bg-white font-semibold text-slate-800 hover:bg-slate-50"
            >
              Print bill
            </button>
            <button
              type="button"
              onClick={() => setLastOrder(null)}
              className="px-5 py-2.5 rounded-xl bg-slate-200 font-semibold text-slate-800 hover:bg-slate-300"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
