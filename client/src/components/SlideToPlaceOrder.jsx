import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

const THUMB_W = 52;
const TRACK_PAD = 6;
const THRESHOLD = 0.88;

/**
 * "Slide to unlock" style control — slide the knob to the right to place order.
 */
export default function SlideToPlaceOrder({ disabled, loading, onConfirm }) {
  const trackRef = useRef(null);
  const [maxX, setMaxX] = useState(0);
  const [dragX, setDragX] = useState(0);
  const dragXRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const activePointer = useRef(null);
  const dragOrigin = useRef({ clientX: 0, thumbX: 0 });
  const firedRef = useRef(false);

  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      setMaxX(Math.max(0, w - THUMB_W - TRACK_PAD * 2));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    dragXRef.current = dragX;
  }, [dragX]);

  useEffect(() => {
    if (!loading) {
      firedRef.current = false;
      dragXRef.current = 0;
      setDragX(0);
    }
  }, [loading]);

  const onPointerDown = (e) => {
    if (disabled || loading) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointer.current = e.pointerId;
    setIsDragging(true);
    dragOrigin.current = { clientX: e.clientX, thumbX: dragXRef.current };
  };

  const onPointerMove = (e) => {
    if (activePointer.current !== e.pointerId || disabled || loading) return;
    const delta = e.clientX - dragOrigin.current.clientX;
    const next = Math.max(
      0,
      Math.min(maxX, dragOrigin.current.thumbX + delta)
    );
    dragXRef.current = next;
    setDragX(next);
  };

  const onPointerUp = (e) => {
    if (activePointer.current !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (_) {
      /* ignore */
    }
    activePointer.current = null;
    setIsDragging(false);

    const x = dragXRef.current;
    if (disabled || loading || firedRef.current) {
      dragXRef.current = 0;
      setDragX(0);
      return;
    }
    if (maxX > 0 && x >= maxX * THRESHOLD) {
      firedRef.current = true;
      onConfirm?.();
    }
    dragXRef.current = 0;
    setDragX(0);
  };

  const onPointerCancel = (e) => {
    if (activePointer.current === e.pointerId) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch (_) {}
      activePointer.current = null;
      setIsDragging(false);
      dragXRef.current = 0;
      setDragX(0);
    }
  };

  const pct = maxX > 0 ? Math.min(1, dragX / maxX) : 0;
  const label =
    loading || firedRef.current
      ? "Placing your order…"
      : disabled
        ? "Add items to place order"
        : pct > 0.35
          ? "Release to confirm"
          : "Slide to place order";

  return (
    <div
      className={`relative select-none rounded-xl overflow-hidden border-2 ${
        disabled || loading
          ? "border-slate-200 bg-slate-100"
          : "border-primary/30 bg-slate-200/90"
      }`}
      style={{ touchAction: "none" }}
    >
      <div
        ref={trackRef}
        className="relative h-14 w-full flex items-center"
        aria-label="Slide to place order"
      >
        <div
          className={`absolute inset-0 flex items-center justify-center pointer-events-none px-4 ${
            disabled || loading ? "text-slate-400" : "text-slate-600"
          }`}
        >
          <span className="text-sm font-semibold text-center flex items-center gap-2">
            {loading ? (
              <span className="inline-block w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin shrink-0" />
            ) : null}
            {label}
            {!disabled && !loading ? (
              <span className="text-primary text-lg" aria-hidden>
                →
              </span>
            ) : null}
          </span>
        </div>

        {!disabled && !loading && maxX > 0 && (
          <div
            className="absolute left-0 top-0 bottom-0 bg-primary/15 pointer-events-none transition-[width] duration-75"
            style={{ width: `${TRACK_PAD + dragX + THUMB_W / 2}px`, maxWidth: "100%" }}
          />
        )}

        <button
          type="button"
          disabled={disabled || loading}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          className={`absolute top-1/2 -translate-y-1/2 z-10 flex items-center justify-center rounded-xl shadow-lg border-2 font-bold text-white touch-none ${
            disabled || loading
              ? "bg-slate-300 border-slate-300 cursor-not-allowed"
              : "bg-primary border-primary-dark cursor-grab active:cursor-grabbing hover:bg-primary-dark"
          } ${!isDragging && !loading ? "transition-[left] duration-200 ease-out" : ""}`}
          style={{
            width: THUMB_W,
            height: THUMB_W - 4,
            left: TRACK_PAD + dragX,
            WebkitTapHighlightColor: "transparent"
          }}
          aria-label={loading ? "Placing order" : "Slide right to place order"}
        >
          {loading ? "…" : "→"}
        </button>
      </div>
    </div>
  );
}
