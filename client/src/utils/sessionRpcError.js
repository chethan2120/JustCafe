import { USER_FACING_API_ERROR } from "../lib/toastBus.js";

export function sessionRpcErrorMessage(err, mode = "generic") {
  const msg = String(err?.message || err?.details || err?.hint || "").toLowerCase();

  if (!msg) return USER_FACING_API_ERROR;

  if (msg.includes("invalid pin")) {
    return "Invalid PIN. Please check the 4-digit PIN and try again.";
  }
  if (msg.includes("invalid or expired session")) {
    return "This PIN is expired or invalid. Start a new session and share the new PIN.";
  }
  if (msg.includes("invalid table")) {
    return "Invalid table. Please scan the table QR again.";
  }
  if (
    msg.includes("could not find the function") ||
    msg.includes("function public.rpc_start_table_session") ||
    msg.includes("function public.rpc_join_table_session") ||
    msg.includes("does not exist")
  ) {
    return "Session features are not enabled in Supabase yet. Run migration: 20260327120000_browser_client_rpcs.sql";
  }
  if (msg.includes("permission denied")) {
    return "Session feature is blocked by database permissions. Please check Supabase RLS/RPC grants.";
  }

  if (mode === "start") return "Could not start session right now. Please try again.";
  if (mode === "join") return "Could not join session right now. Please try again.";
  return USER_FACING_API_ERROR;
}
