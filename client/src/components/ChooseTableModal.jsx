import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const QUICK_TABLES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/**
 * Lets guests pick a table number before opening /menu?table=N
 */
export default function ChooseTableModal({ isOpen, onClose }) {
  const navigate = useNavigate();
  const [tableInput, setTableInput] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setTableInput("");
    setError("");
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function goToMenu(tableNum) {
    const n = Number(tableNum);
    if (!Number.isFinite(n) || n < 1 || n > 999) {
      setError("Enter a table number between 1 and 999.");
      return;
    }
    setError("");
    navigate(`/menu?table=${n}`);
    onClose();
  }

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = String(tableInput).trim();
    if (!trimmed) {
      setError("Enter your table number.");
      return;
    }
    const n = Number.parseInt(trimmed, 10);
    goToMenu(n);
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="choose-table-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-stone-600/80 bg-stone-900/95 shadow-2xl shadow-black/50 p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="choose-table-title" className="font-display text-2xl font-bold text-stone-50 mb-1">
          Which table are you at?
        </h2>
        <p className="text-sm text-stone-400 mb-6">
          Same number as on your table QR or tabletop card — we&apos;ll attach your order to that table.
        </p>

        <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">Quick pick</p>
        <div className="flex flex-wrap gap-2 mb-6">
          {QUICK_TABLES.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => goToMenu(n)}
              className="min-w-[2.5rem] rounded-xl border border-stone-600 bg-stone-800/80 px-3 py-2 text-sm font-semibold text-stone-100 hover:bg-primary hover:border-primary hover:text-white transition-colors"
            >
              {n}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="table-number" className="block text-sm font-medium text-stone-300 mb-1.5">
              Or type your table number
            </label>
            <input
              id="table-number"
              type="number"
              min={1}
              max={999}
              inputMode="numeric"
              placeholder="e.g. 7"
              value={tableInput}
              onChange={(e) => {
                setTableInput(e.target.value);
                setError("");
              }}
              className="w-full rounded-xl border border-stone-600 bg-stone-950/80 px-4 py-3 text-lg font-semibold text-stone-100 placeholder-stone-600 focus:outline-none focus:ring-2 focus:ring-primary/60 focus:border-primary"
            />
            {error ? <p className="mt-2 text-sm text-red-400">{error}</p> : null}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-stone-600 py-3 font-semibold text-stone-300 hover:bg-stone-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 rounded-xl bg-gradient-to-r from-primary to-orange-600 py-3 font-semibold text-white shadow-lg shadow-orange-900/30 hover:brightness-110 transition-all"
            >
              Continue to menu
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
