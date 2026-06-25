import React from "react";
import { useOfflinePending } from "../hooks/useOfflineSync.js";

export default function OfflineOrdersBadge() {
  const { pendingCount } = useOfflinePending();
  if (pendingCount <= 0) return null;
  return (
    <p
      className="text-[11px] text-slate-600 bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 inline-block"
      role="status"
      aria-live="polite"
    >
      Syncing orders…
    </p>
  );
}
