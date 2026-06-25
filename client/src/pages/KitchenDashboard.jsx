import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import KitchenOrderBoard, { KITCHEN_LONG_PRESS_MS } from "../components/KitchenOrderBoard.jsx";
import { fetchAdminOrders } from "../lib/supabase/cafeData.js";
import { subscribeToAllOrderChanges } from "../lib/supabase/ordersRealtime.js";

export default function KitchenDashboard() {
  const [orders, setOrders] = useState([]);

  const load = useCallback(async () => {
    try {
      const list = await fetchAdminOrders(5000);
      setOrders(Array.isArray(list) ? list : []);
    } catch {
      setOrders([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return subscribeToAllOrderChanges(() => {
      void load();
    });
  }, [load]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="header-light px-4 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Kitchen – JustCafe&apos;s  Cafe</h1>
            <p className="text-sm text-slate-500">
              <span className="font-medium text-slate-700">Double-click</span> to mark served, or{" "}
              <span className="font-medium text-slate-700">long-press</span> (~
              {Math.round(KITCHEN_LONG_PRESS_MS / 100) / 10}s) for actions.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/admin" className="text-sm font-medium text-slate-600 hover:text-primary">
              Admin
            </Link>
            <button
              type="button"
              className="text-sm font-medium text-slate-600 hover:text-primary"
              onClick={() => {
                sessionStorage.removeItem("kitchenUnlocked");
                window.location.href = "/kitchen/login";
              }}
            >
              Lock screen
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-8">
        <KitchenOrderBoard
          orders={orders}
          showClearScreen
          onClearScreen={() => setOrders([])}
        />
      </main>
    </div>
  );
}
