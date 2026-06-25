import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getSupabaseBrowserClient } from "../lib/supabase/browserClient.js";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // No server health check in Supabase-only mode.
  }, []);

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
        const msg = (signInErr.message || "").toLowerCase();
        const code = signInErr.code || "";
        if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
          setError(
            "This email is not confirmed yet. Open the link Supabase sent you, or in Dashboard go to Authentication → Providers → Email and turn off “Confirm email” for testing."
          );
          return;
        }
        if (
          import.meta.env.DEV &&
          (code === "invalid_credentials" || msg.includes("invalid login"))
        ) {
          setError(
            `Sign-in failed (${code || "credentials"}). Use the password set in Supabase Authentication → Users for this email, and ensure the user exists under Auth (not only in admin_users).`
          );
          return;
        }
        setError("Invalid email or password.");
        return;
      }
      const from = location.state?.from?.pathname || "/admin";
      navigate(from, { replace: true });
    } catch (e) {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-card p-6 sm:p-8 border border-slate-100">
        <h1 className="text-2xl font-bold mb-1 text-slate-900">JustCafe&apos;s  Cafe</h1>
        <p className="text-slate-500 text-sm mb-6">Admin Panel</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
            <input
              type="email"
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 bg-slate-50/50 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              placeholder="admin@JustCafes.demo"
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
            Sign in with a Supabase Auth admin account. Access is controlled by RLS + your{" "}
            <span className="font-mono">admin_users</span> allowlist table.
          </p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:bg-slate-300 transition-colors shadow-md"
          >
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>
      </div>
    </div>
  );
}
