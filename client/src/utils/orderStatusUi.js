/**
 * Shared Tailwind classes for order status UI (Admin “All Orders” + Kitchen cards).
 * Keeps full-card and badge colours in sync.
 *
 * Workflow is pending ↔ served only. Legacy DB values `preparing` / `ready` are
 * shown with pending styling until updated.
 */

/** Effective status for UI and kitchen actions (only `pending` or `served`). */
export function effectiveOrderStatusForUi(status) {
  const s = String(status || "").toLowerCase();
  if (s === "served") return "served";
  return "pending";
}

export function orderStatusDisplayLabel(status) {
  return effectiveOrderStatusForUi(status) === "served" ? "Served" : "Pending";
}

/** Status pill / badge (compact). */
export function orderStatusBadgeClasses(status) {
  const eff = effectiveOrderStatusForUi(status);
  if (eff === "pending") {
    return "bg-amber-100 text-amber-950 border border-orange-300";
  }
  if (eff === "served") {
    return "bg-slate-200/50 text-slate-500 border border-slate-300/60 opacity-70";
  }
  return "bg-slate-100 text-slate-800 border border-slate-200";
}

/** Full card surface (background + border) — whole card matches status colour. */
export function orderCardToneClasses(status) {
  const eff = effectiveOrderStatusForUi(status);
  if (eff === "pending") {
    return "bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-orange-300";
  }
  if (eff === "served") {
    return "bg-slate-100/60 border-2 border-slate-300/50";
  }
  return "bg-white border-2 border-slate-100";
}
