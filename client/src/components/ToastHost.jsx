import React, { useCallback, useEffect, useState } from "react";
import { subscribeToasts } from "../lib/toastBus.js";

const VARIANT_STYLES = {
  info: "bg-slate-800 text-white border-slate-700",
  success: "bg-emerald-800 text-white border-emerald-700",
  error: "bg-rose-900 text-white border-rose-800"
};

export default function ToastHost() {
  const [items, setItems] = useState([]);

  const remove = useCallback((id) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    return subscribeToasts((action) => {
      if (action.type !== "add" || !action.toast) return;
      const t = action.toast;
      setItems((prev) => [...prev, t]);
      const ms = t.duration ?? 4500;
      window.setTimeout(() => remove(t.id), ms);
    });
  }, [remove]);

  return (
    <>
      <div
        className="fixed top-16 right-4 z-[240] flex flex-col gap-2 items-end max-w-sm w-[calc(100%-2rem)] pointer-events-none sm:max-w-md"
        aria-live="polite"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto rounded-xl border px-4 py-3 text-sm font-medium shadow-xl w-full ${VARIANT_STYLES[t.variant] || VARIANT_STYLES.info}`}
          >
            <p className="whitespace-pre-wrap break-words leading-snug">{t.message}</p>
            <button
              type="button"
              onClick={() => remove(t.id)}
              className="mt-2 text-xs opacity-80 hover:opacity-100 underline"
            >
              Dismiss
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
