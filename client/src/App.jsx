import React from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import CustomerMenuPage from "./pages/CustomerMenuPage.jsx";
import MiasReloadedAlternateMenuPage from "./pages/MiasReloadedAlternateMenuPage.jsx";
import KitchenDashboard from "./pages/KitchenDashboard.jsx";
import KitchenLogin from "./pages/KitchenLogin.jsx";
import AdminLogin from "./pages/AdminLogin.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";
import AdminManageMenuPage from "./pages/AdminManageMenuPage.jsx";
import AdminQRPage from "./pages/AdminQRPage.jsx";
import AdminGenerateBillPage from "./pages/AdminGenerateBillPage.jsx";
import AdminAllOrdersPage from "./pages/AdminAllOrdersPage.jsx";
import HomePage from "./pages/HomePage.jsx";
import LandingPage from "./pages/LandingPage.jsx";
import AboutPage from "./pages/AboutPage.jsx";
import ContactPage from "./pages/ContactPage.jsx";
import { getSupabaseBrowserClient } from "./lib/supabase/browserClient.js";

function RequireAdmin({ children }) {
  const location = useLocation();
  const [ready, setReady] = React.useState(false);
  const [ok, setOk] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    async function run() {
      try {
        const supabase = getSupabaseBrowserClient();
        if (!supabase) {
          if (!alive) return;
          setOk(false);
          setReady(true);
          return;
        }
        const { data } = await supabase.auth.getSession();
        if (!alive) return;
        setOk(!!data?.session);
        setReady(true);
      } catch {
        if (!alive) return;
        setOk(false);
        setReady(true);
      }
    }
    run();
    return () => {
      alive = false;
    };
  }, []);

  if (!ready) return null;
  if (!ok) return <Navigate to="/admin/login" state={{ from: location }} replace />;
  return children;
}

function RequireKitchen({ children }) {
  const location = useLocation();
  const [ready, setReady] = React.useState(false);
  const [ok, setOk] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    async function run() {
      try {
        const supabase = getSupabaseBrowserClient();
        if (!supabase) {
          if (!alive) return;
          setOk(false);
          setReady(true);
          return;
        }
        const { data } = await supabase.auth.getSession();
        if (!alive) return;
        const authed = !!data?.session;
        const unlocked = typeof sessionStorage !== "undefined" && sessionStorage.getItem("kitchenUnlocked") === "1";
        setOk(authed && unlocked);
        setReady(true);
      } catch {
        if (!alive) return;
        setOk(false);
        setReady(true);
      }
    }
    run();
    return () => {
      alive = false;
    };
  }, []);

  if (!ready) return null;
  if (!ok) return <Navigate to="/kitchen/login" state={{ from: location }} replace />;
  return children;
}

export default function App() {
  return (
    <div className="min-h-screen min-w-0 bg-slate-50">
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/menu" element={<CustomerMenuPage />} />
        <Route path="/JustCafes--cafe" element={<MiasReloadedAlternateMenuPage />} />
        <Route path="/f16" element={<MiasReloadedAlternateMenuPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/kitchen/login" element={<KitchenLogin />} />
        <Route
          path="/kitchen"
          element={
            <RequireKitchen>
              <KitchenDashboard />
            </RequireKitchen>
          }
        />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminPanel />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/menu"
          element={
            <RequireAdmin>
              <AdminManageMenuPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/qr"
          element={
            <RequireAdmin>
              <AdminQRPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/bill"
          element={
            <RequireAdmin>
              <AdminGenerateBillPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <RequireAdmin>
              <AdminAllOrdersPage />
            </RequireAdmin>
          }
        />
      </Routes>
    </div>
  );
}

