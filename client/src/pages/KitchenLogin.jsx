import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getSupabaseBrowserClient } from "../lib/supabase/browserClient.js";

export default function KitchenLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    const trimmedEmail = email.trim();
    try {
      setLoading(true);
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setError("Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
        return;
      }
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password
      });
      if (signInErr) {
        setError("Invalid email or password.");
        return;
      }
      sessionStorage.setItem("kitchenUnlocked", "1");
      const from = location.state?.from?.pathname || "/kitchen";
      navigate(from, { replace: true });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-card p-6 sm:p-8 border border-slate-100">
        <h1 className="text-2xl font-bold mb-1 text-slate-900">Kitchen access</h1>
        <p className="text-slate-500 text-sm mb-6">JustCafe&apos;s  Cafe</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Staff email</label>
            <input
              type="email"
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 bg-slate-50/50 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              placeholder="admin@yourcafe.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
            <input
              type="password"
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 bg-slate-50/50 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <p className="text-xs text-slate-500">
            Use the same Supabase Auth account as the admin panel. Your user must be listed in{" "}
            <span className="font-mono">admin_users</span> for order updates to succeed.
          </p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:bg-slate-300 transition-colors shadow-md"
          >
            {loading ? "Checking…" : "Unlock kitchen"}
          </button>
        </form>
      </div>
    </div>
  );
}
