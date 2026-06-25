/**
 * Lightweight toast bus (works from api interceptors outside React).
 * UI is rendered by <ToastHost />.
 */

const listeners = new Set();
let idSeq = 0;

export function subscribeToasts(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(action) {
  listeners.forEach((fn) => {
    try {
      fn(action);
    } catch {
      /* ignore */
    }
  });
}

/**
 * @param {string} message
 * @param {{ variant?: 'info'|'success'|'error', duration?: number }} [opts]
 */
export function pushToast(message, opts = {}) {
  const variant = opts.variant || "info";
  const duration = opts.duration ?? (variant === "error" ? 6000 : 4500);
  const id = ++idSeq;
  emit({ type: "add", toast: { id, message: String(message || ""), variant, duration } });
  return id;
}

export const toast = Object.assign(
  (message, variant = "info") => pushToast(message, { variant }),
  {
    info: (message, duration) => pushToast(message, { variant: "info", duration }),
    success: (message, duration) => pushToast(message, { variant: "success", duration }),
    error: (message, duration) => pushToast(message, { variant: "error", duration })
  }
);

/** Safe copy for inline form errors / banners — never use backend strings. */
export const USER_FACING_API_ERROR = "Something went wrong. Please try again.";
const RATE_LIMIT_USER = "Server is busy. Please try again.";

/**
 * User-facing API errors only — never exposes backend/JWT/DB messages.
 * Skips when 429 was already handled by the api interceptor.
 */
export function toastApiError(err) {
  if (err?.rateLimitHandled) return;

  if (err?.response?.status === 429) {
    toast.error(RATE_LIMIT_USER);
    return;
  }

  toast.error(USER_FACING_API_ERROR);
}
