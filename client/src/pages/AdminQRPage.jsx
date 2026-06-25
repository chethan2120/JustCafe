import React, { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Link } from "react-router-dom";
import { USER_FACING_API_ERROR } from "../lib/toastBus.js";
import { signOutAndRedirect } from "../utils/adminAuth.js";
import {
  clearQrPreset,
  defaultTableLabel,
  loadQrPreset,
  normalizeTableLabels,
  saveQrPreset
} from "../utils/tableLabels.js";

function normalizedBaseUrl(raw) {
  return String(raw || "").trim().replace(/\/$/, "");
}

export default function AdminQRPage() {
  const defaultBase = normalizedBaseUrl(import.meta.env.VITE_PUBLIC_SITE_URL || window.location.origin || "");
  const [tableCount, setTableCount] = useState(10);
  const [baseUrl, setBaseUrl] = useState(defaultBase);
  const [tableLabels, setTableLabels] = useState(() => normalizeTableLabels(10, {}));
  const [qrCodes, setQrCodes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState("");

  const isLocalhostBase = useMemo(() => /localhost|127\.0\.0\.1/i.test(baseUrl), [baseUrl]);

  useEffect(() => {
    const saved = loadQrPreset();
    if (!saved) {
      void generateQRCodes({ count: 10, base: defaultBase, labels: normalizeTableLabels(10, {}), persist: true });
      return;
    }
    const count = Math.max(1, Math.min(100, Number(saved.tableCount) || 10));
    const base = normalizedBaseUrl(saved.baseUrl || defaultBase);
    const labels = normalizeTableLabels(count, saved.tableLabels);
    setTableCount(count);
    setBaseUrl(base);
    setTableLabels(labels);
    if (saved.savedAt) setSavedAt(String(saved.savedAt));
    void generateQRCodes({ count, base, labels, persist: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function generateQRCodes(opts = {}) {
    setLoading(true);
    setError("");
    try {
      const count = Math.max(1, Math.min(100, Number(opts.count ?? tableCount) || 10));
      const base = normalizedBaseUrl(opts.base ?? baseUrl);
      const labels = normalizeTableLabels(count, opts.labels ?? tableLabels);
      if (!base) {
        setError("Please set a valid site URL.");
        setQrCodes([]);
        return;
      }
      const results = [];
      for (let i = 1; i <= count; i++) {
        const tableLabel = String(labels[i] || defaultTableLabel(i)).trim();
        const url = `${base}/menu?table=${i}&tname=${encodeURIComponent(tableLabel)}`;
        const qr = await QRCode.toDataURL(url, { margin: 1, width: 320 });
        results.push({ table: i, tableLabel, qr, url });
      }
      setQrCodes(results);
      setTableCount(count);
      setBaseUrl(base);
      setTableLabels(labels);
      const shouldPersist = opts.persist !== false;
      if (shouldPersist) {
        const stamp = new Date().toISOString();
        saveQrPreset({ tableCount: count, baseUrl: base, tableLabels: labels, savedAt: stamp });
        setSavedAt(stamp);
      }
    } catch (e) {
      setError(USER_FACING_API_ERROR);
      setQrCodes([]);
    } finally {
      setLoading(false);
    }
  }

  function downloadQR(qrDataUrl, tableNum) {
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `table-${tableNum}-qr.png`;
    link.click();
  }

  function downloadAll() {
    qrCodes.forEach(({ qr, table }) => {
      setTimeout(() => downloadQR(qr, table), 100 * table);
    });
  }

  function updateLabel(tableNum, value) {
    setTableLabels((prev) => ({ ...prev, [tableNum]: value }));
  }

  function applyCount(nextRaw) {
    const count = Math.max(1, Math.min(100, Number(nextRaw) || 10));
    setTableCount(count);
    setTableLabels((prev) => normalizeTableLabels(count, prev));
  }

  function resetToDefault() {
    const labels = normalizeTableLabels(10, {});
    setTableCount(10);
    setBaseUrl(defaultBase);
    setTableLabels(labels);
    clearQrPreset();
    void generateQRCodes({ count: 10, base: defaultBase, labels, persist: true });
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="header-light px-4 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-4">
            <Link
              to="/admin"
              className="text-sm font-medium text-slate-600 hover:text-primary"
            >
              ← Dashboard
            </Link>
            <h1 className="text-2xl font-semibold text-slate-900">QR Codes</h1>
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

      <main className="max-w-6xl mx-auto px-4 py-8 text-slate-900">
        <p className="text-slate-600 text-sm mb-6">
          Generate QR codes for each table. Customers scan to open the menu and order.
        </p>
        <p className="text-xs text-slate-500 mb-4">
          URLs use <span className="font-mono">VITE_PUBLIC_SITE_URL</span> when set (e.g. your production domain);
          otherwise the current browser origin.
        </p>
        {isLocalhostBase && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
            You are generating localhost QR URLs. For hotel use, set a public HTTPS domain in base URL before printing.
          </p>
        )}

        <div className="card border border-slate-100 mb-8">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="min-w-[140px]">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Number of tables
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={tableCount}
                onChange={(e) => applyCount(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-slate-900 bg-slate-50/50 focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Public site URL (used inside QR)
              </label>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(normalizedBaseUrl(e.target.value))}
                placeholder="https://your-domain.com"
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-slate-900 bg-slate-50/50 focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-sm font-medium text-slate-700 mb-2">Table names</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: Number(tableCount) || 0 }, (_, idx) => {
                const tableNum = idx + 1;
                return (
                  <div key={tableNum} className="flex items-center gap-2">
                    <span className="w-16 shrink-0 text-xs font-semibold text-slate-500">#{tableNum}</span>
                    <input
                      type="text"
                      value={tableLabels[tableNum] || defaultTableLabel(tableNum)}
                      onChange={(e) => updateLabel(tableNum, e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm text-slate-900 bg-white"
                    />
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void generateQRCodes({ persist: true })}
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:opacity-50"
            >
              {loading ? "Generating…" : "Generate & Save"}
            </button>
            <button
              type="button"
              onClick={resetToDefault}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
            >
              Reset default
            </button>
            {savedAt && (
              <p className="text-xs text-slate-500">Saved preset: {new Date(savedAt).toLocaleString()}</p>
            )}
          </div>
          {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
        </div>

        {qrCodes.length > 0 && (
          <div className="space-y-6">
            <button
              type="button"
              onClick={downloadAll}
              className="text-sm font-medium text-primary hover:underline"
            >
              Download all
            </button>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              {qrCodes.map(({ table, tableLabel, qr, url }) => (
                <div key={table} className="card border border-slate-200 rounded-xl p-4 bg-white text-center">
                  <p className="font-semibold text-slate-900 mb-1">Table {table}</p>
                  <p className="text-xs text-slate-500 mb-2">{tableLabel}</p>
                  <img src={qr} alt={`QR table ${table}`} className="mx-auto w-40 h-40" />
                  <p className="text-xs text-slate-500 break-all mt-2">{url}</p>
                  <button
                    type="button"
                    onClick={() => downloadQR(qr, table)}
                    className="mt-3 text-sm text-primary font-medium hover:underline"
                  >
                    Download PNG
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
