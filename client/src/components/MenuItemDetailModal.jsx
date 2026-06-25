import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { dataAwareImgProps } from "../utils/dataAwareImgProps.js";

function imageUrlsForItem(item) {
  if (!item) return [];
  const list = Array.isArray(item.images) ? item.images.map((s) => String(s || "").trim()).filter(Boolean) : [];
  const cover = String(item.image || "").trim();
  if (list.length) {
    const out = [...list];
    if (cover && !out.includes(cover)) out.unshift(cover);
    return [...new Set(out)];
  }
  return cover ? [cover] : [];
}

export default function MenuItemDetailModal({ item, onClose, onAddToCart }) {
  const urls = useMemo(() => imageUrlsForItem(item), [item]);
  const [idx, setIdx] = useState(0);
  const touchStartXRef = useRef(0);

  useEffect(() => {
    setIdx(0);
  }, [item?._id]);

  const go = useCallback(
    (delta) => {
      if (urls.length === 0) return;
      setIdx((i) => (i + delta + urls.length) % urls.length);
    },
    [urls.length]
  );

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (urls.length > 1 && e.key === "ArrowLeft") {
        e.preventDefault();
        go(-1);
      } else if (urls.length > 1 && e.key === "ArrowRight") {
        e.preventDefault();
        go(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose, urls.length, go]);

  if (!item) return null;

  const type = item.type === "non-veg" ? "non-veg" : "veg";
  const canSlide = urls.length > 1;

  function onTouchStart(e) {
    touchStartXRef.current = e.touches?.[0]?.clientX || 0;
  }

  function onTouchEnd(e) {
    if (!canSlide) return;
    const endX = e.changedTouches?.[0]?.clientX || 0;
    const dx = endX - touchStartXRef.current;
    if (Math.abs(dx) < 35) return;
    if (dx < 0) go(1);
    else go(-1);
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/55 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-detail-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[min(92vh,900px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative shrink-0 bg-slate-100">
          {canSlide && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-slate-800 shadow-md backdrop-blur hover:bg-white"
                onClick={() => go(-1)}
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next photo"
                className="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-slate-800 shadow-md backdrop-blur hover:bg-white"
                onClick={() => go(1)}
              >
                ›
              </button>
            </>
          )}
          <div
            className="aspect-[4/3] max-h-[52vh] overflow-hidden sm:max-h-[min(48vh,420px)]"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {urls.length > 0 ? (
              <div
                className="flex h-full transition-transform duration-500 ease-out"
                style={{ transform: `translateX(-${idx * 100}%)` }}
              >
                {urls.map((u, i) => (
                  <div key={`${i}-${u.slice(0, 40)}`} className="flex h-full w-full shrink-0 items-center justify-center">
                    <img src={u} alt="" className="max-h-full max-w-full object-contain" {...dataAwareImgProps(u)} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex h-full w-full items-center justify-center text-5xl text-slate-300">☕</div>
            )}
          </div>
          {canSlide && (
            <div className="absolute bottom-3 left-0 right-0 flex items-center justify-center gap-2">
              {urls.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Photo ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${i === idx ? "w-6 bg-primary" : "w-1.5 bg-white/80"}`}
                  onClick={() => setIdx(i)}
                />
              ))}
              <span className="ml-1 rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-white">
                {idx + 1}/{urls.length}
              </span>
            </div>
          )}
          <button
            type="button"
            aria-label="Close"
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-lg font-light text-slate-700 shadow-md hover:bg-white"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {urls.length > 1 && (
          <div className="flex gap-2 overflow-x-auto border-t border-slate-100 bg-white px-3 py-2">
            {urls.map((u, i) => (
              <button
                key={`${i}-${u.slice(0, 32)}`}
                type="button"
                onClick={() => setIdx(i)}
                className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${
                  i === idx ? "border-primary" : "border-transparent opacity-80 hover:opacity-100"
                }`}
              >
                <img src={u} alt="" className="h-full w-full object-cover" {...dataAwareImgProps(u)} />
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 pb-5 pt-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 id="menu-detail-title" className="text-xl font-bold text-slate-900">
              {item.name}
            </h2>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                type === "non-veg" ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {type === "non-veg" ? "Non-veg" : "Veg"}
            </span>
          </div>
          {item.category ? <p className="text-sm text-slate-500">{item.category}</p> : null}
          <p className="text-2xl font-bold text-primary">₹{Number(item.price).toFixed(0)}</p>
          {typeof onAddToCart === "function" && (
            <button
              type="button"
              className="mt-1 w-full rounded-xl bg-primary py-3 text-center text-sm font-bold text-white shadow-md hover:bg-primary-dark"
              onClick={() => onAddToCart(item)}
            >
              Order now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
