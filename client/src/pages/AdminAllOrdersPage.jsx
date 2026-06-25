import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import KitchenOrderBoard, { KITCHEN_LONG_PRESS_MS } from "../components/KitchenOrderBoard.jsx";
import { useAdminAutoRefresh } from "../hooks/useAdminAutoRefresh.js";
import { fetchAdminOrders } from "../lib/supabase/cafeData.js";
import { subscribeToAllOrderChanges } from "../lib/supabase/ordersRealtime.js";
import { signOutAndRedirect } from "../utils/adminAuth.js";

export default function AdminAllOrdersPage() {
  const [orders, setOrders] = useState([]);
  const loadRef = useRef(async () => {});

  async function load() {
    try {
      const list = await fetchAdminOrders(5000);
      setOrders(Array.isArray(list) ? list : []);
    } catch {
      setOrders([]);
    }
  }

  loadRef.current = load;

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    return subscribeToAllOrderChanges(() => void loadRef.current());
  }, []);

  useAdminAutoRefresh(load);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="header-light px-4 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-4">
            <Link to="/admin" className="text-sm font-medium text-slate-600 hover:text-primary">
              ← Dashboard
            </Link>
            <h1 className="text-2xl font-semibold text-slate-900">All orders</h1>
          </div>
          <button
            type="button"
            onClick={() => void signOutAndRedirect("/admin/login")}
            className="text-sm font-medium text-slate-600 hover:text-primary"
          >
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        <p className="text-sm text-slate-600 mb-6">
          Same board as the kitchen: coloured cards,{" "}
          <span className="font-medium text-slate-800">double-click</span> to mark served,{" "}
          <span className="font-medium text-slate-800">long-press</span> (~
          {Math.round(KITCHEN_LONG_PRESS_MS / 100) / 10}s) for actions.
        </p>
        <KitchenOrderBoard
          orders={orders}
          showClearScreen
          onClearScreen={() => setOrders([])}
          emptyMessage="No orders yet. They will show here when guests place them."
        />
      </main>
    </div>
  );
}
