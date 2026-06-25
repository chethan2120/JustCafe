import React, { useCallback, useEffect, useState } from "react";
import { OfflineSyncContext, useOfflineSync } from "../hooks/useOfflineSync.js";
import { countSyncablePending } from "../utils/offlineOrders.js";

export default function OfflineSyncProvider({ children }) {
  const [pendingCount, setPendingCount] = useState(0);

  const refreshCount = useCallback(() => {
    setPendingCount(countSyncablePending());
  }, []);

  useEffect(() => {
    refreshCount();
    const onPendingChanged = () => refreshCount();
    window.addEventListener("pending_orders_changed", onPendingChanged);
    window.addEventListener("storage", onPendingChanged);
    return () => {
      window.removeEventListener("pending_orders_changed", onPendingChanged);
      window.removeEventListener("storage", onPendingChanged);
    };
  }, [refreshCount]);

  useOfflineSync(refreshCount);

  return (
    <OfflineSyncContext.Provider value={{ pendingCount }}>{children}</OfflineSyncContext.Provider>
  );
}
