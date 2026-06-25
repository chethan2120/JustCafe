import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchPublicMenu,
  fetchOrdersForTable,
  insertTableRequest,
  rpcCheckoutTable,
  insertReview,
  startTableSessionRpc,
  joinTableSessionRpc
} from "../lib/supabase/cafeData.js";
import { submitPlaceOrderWithOfflineFallback } from "../utils/placeOrderClient.js";
import OfflineOrdersBadge from "../components/OfflineOrdersBadge.jsx";
import { useSearchParams } from "react-router-dom";
import {
  subscribeToOrdersForTable,
  subscribeToTableMarkPaid
} from "../lib/supabase/ordersRealtime.js";
import CartDrawer from "../components/CartDrawer.jsx";
import MenuItemDetailModal from "../components/MenuItemDetailModal.jsx";
import { toast, toastApiError, USER_FACING_API_ERROR } from "../lib/toastBus.js";
import { dataAwareImgProps } from "../utils/dataAwareImgProps.js";
import { sessionRpcErrorMessage } from "../utils/sessionRpcError.js";

function tableSessionStorageKey(t) {
  return `JustCafesCafe_tableSession_v1_${t}`;
}

/** Indian mobile: 10 digits, starts with 6–9 */
const START_SESSION_PHONE_OK = /^[6-9][0-9]{9}$/;

export default function CustomerMenuPage() {
  const [searchParams] = useSearchParams();
  const table = searchParams.get("table");
  const tableName = String(searchParams.get("tname") || "").trim();
  const [tableToken, setTableToken] = useState("");

  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [showCheckoutConfirm, setShowCheckoutConfirm] = useState(false);
  const [showUnplacedCartConfirm, setShowUnplacedCartConfirm] = useState(false);
  const [runningOrders, setRunningOrders] = useState([]);
  const [tableRequestMessage, setTableRequestMessage] = useState(null);
  const [billPaidNotice, setBillPaidNotice] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewFeedback, setReviewFeedback] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewThanks, setReviewThanks] = useState(false);
  const [guestProfile, setGuestProfile] = useState(null);
  const [guestFormName, setGuestFormName] = useState("");
  const [guestFormPhone, setGuestFormPhone] = useState("");
  const [guestFormError, setGuestFormError] = useState("");
  const [tableSession, setTableSession] = useState(null);
  const [entryTab, setEntryTab] = useState("solo");
  const [sessionBusy, setSessionBusy] = useState(false);
  const [sessionErr, setSessionErr] = useState("");
  const [hostPinBanner, setHostPinBanner] = useState(null);
  const [startSessionName, setStartSessionName] = useState("");
  const [startSessionPhone, setStartSessionPhone] = useState("");
  const [startSessionNameError, setStartSessionNameError] = useState("");
  const [startSessionPhoneError, setStartSessionPhoneError] = useState("");
  const [joinPin, setJoinPin] = useState("");
  const [joinName, setJoinName] = useState("");
  const [joinPhone, setJoinPhone] = useState("");
  const [vegFilter, setVegFilter] = useState("all"); // "all" | "veg" | "non-veg"
  const [openCategories, setOpenCategories] = useState([]);
  const [isMobile, setIsMobile] = useState(typeof window !== "undefined" && window.innerWidth < 768);
  const [lastOrderRev, setLastOrderRev] = useState(0);
  const [menuDetailItem, setMenuDetailItem] = useState(null);

  const categoryRefs = useRef({});

  useEffect(() => {
    const urlToken = searchParams.get("token") || searchParams.get("tt");
    const tableId = searchParams.get("table");

    // Production QR: explicit ?token= / ?tt= wins. Otherwise ?table=N drives fallback token
    // so we do not reuse a stale table-* token from localStorage after changing table in the URL.
    let resolvedToken = urlToken;
    if (!resolvedToken && tableId) {
      resolvedToken = `table-${tableId}`;
    }
    if (!resolvedToken) {
      try {
        resolvedToken = localStorage.getItem("tableToken");
      } catch (_) {
        resolvedToken = "";
      }
    }

    if (!resolvedToken) {
      // Allow public browse mode for /menu without ?table=...
      if (!tableId) {
        setError("");
        setTableToken("public-browse");
        return;
      }
      setError("Invalid table access");
      setTableToken("");
      return;
    }

    try {
      if (localStorage.getItem("tableToken") !== resolvedToken) {
        localStorage.setItem("tableToken", resolvedToken);
      }
    } catch (_) {
      /* ignore storage write failures */
    }
    if (import.meta.env.DEV) {
      console.log("Resolved Token:", resolvedToken);
    }
    setTableToken(resolvedToken);
  }, [searchParams]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const loadRunningOrders = useCallback(async () => {
    if (!table) return;
    if (!tableToken) {
      setError("Invalid table access");
      return;
    }
    try {
      const raw = await fetchOrdersForTable(Number(table));
      setRunningOrders((raw || []).filter((o) => o.status !== "served" && o.paid !== true));
    } catch (_) {
      setRunningOrders([]);
    }
  }, [table, tableToken]);

  useEffect(() => {
    if (cartOpen && table) loadRunningOrders();
  }, [cartOpen, table, tableToken]);

  useEffect(() => {
    if (!table) {
      setGuestProfile(null);
      setTableSession(null);
      setHostPinBanner(null);
      return;
    }
    try {
      const tsRaw = localStorage.getItem(tableSessionStorageKey(table));
      if (tsRaw) {
        const ts = JSON.parse(tsRaw);
        if (ts?.sessionId && String(ts.table) === String(table)) {
          setTableSession(ts);
          setGuestProfile({
            name: String(ts.name || "").trim(),
            phone: String(ts.phone || "").trim()
          });
          return;
        }
      }
    } catch (_) {}
    setTableSession(null);
    try {
      const raw = sessionStorage.getItem(`JustCafesCafe_guest_v1_${table}`);
      if (raw) {
        const p = JSON.parse(raw);
        const name = String(p.name || "").trim();
        const phoneDigits = String(p.phone || "").replace(/\D/g, "");
        if (name.length >= 2 && phoneDigits.length >= 10) {
          setGuestProfile({ name, phone: String(p.phone || "").trim() });
          return;
        }
      }
    } catch (_) {}
    setGuestProfile(null);
    setGuestFormName("");
    setGuestFormPhone("");
    setGuestFormError("");
  }, [table]);

  useEffect(() => {
    if (!table) return;
    const tableNum = Number(table);
    if (!Number.isFinite(tableNum)) return;

    function onTablePaidNotice() {
      try {
        sessionStorage.removeItem(`JustCafesCafe_guest_v1_${table}`);
        localStorage.removeItem(tableSessionStorageKey(table));
      } catch (_) {}
      setTableSession(null);
      setHostPinBanner(null);
      setGuestProfile(null);
      setGuestFormName("");
      setGuestFormPhone("");
      setCart([]);
      setRunningOrders([]);
      setShowCheckoutConfirm(false);
      setShowUnplacedCartConfirm(false);
      setCartOpen(false);
      setBillPaidNotice(true);
      setTimeout(() => setBillPaidNotice(false), 6000);
    }

    const offPaid = subscribeToTableMarkPaid(tableNum, onTablePaidNotice);
    const offOrders = subscribeToOrdersForTable(tableNum, () => void loadRunningOrders());
    return () => {
      offPaid();
      offOrders();
    };
  }, [table, tableToken, loadRunningOrders]);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const items = await fetchPublicMenu();
        setMenu(items);
      } catch (e) {
        setError("Failed to load menu. Please try again.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const CATEGORY_ORDER = [
    "Rise & Shine (Breakfast)", "Sips & Chills", "Warm-Up Soups", "Snack Attack (Veg)",
    "Meat Lovers", "Momos Mania", "Street Burgers & Wraps", "Pizza Party",
    "Indo-Chinese Bowls", "Pasta Bar", "Biryani Nation", "Curry Corner",
    "Rice Bowls", "Sweet Endings"
  ];

  const categoryEntries = useMemo(() => {
    const filtered = vegFilter === "all"
      ? menu
      : menu.filter((item) => (item.type || "veg") === vegFilter);
    const map = {};
    filtered.forEach((item) => {
      if (!map[item.category]) map[item.category] = [];
      map[item.category].push(item);
    });
    const ordered = Object.entries(map).sort(([a], [b]) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.localeCompare(b);
    });
    return ordered;
  }, [menu, vegFilter]);

  const categories = useMemo(() => Object.fromEntries(categoryEntries), [categoryEntries]);

  useEffect(() => {
    if (categoryEntries.length > 0 && openCategories.length === 0) {
      setOpenCategories([categoryEntries[0][0]]);
    }
  }, [categoryEntries]);

  function toggleCategory(cat) {
    setOpenCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  }

  function addToCart(item) {
    setCart((prev) => {
      const existing = prev.find((i) => i._id === item._id);
      if (existing) {
        return prev.map((i) =>
          i._id === item._id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { ...item, quantity: 1 }];
    });
  }

  function orderNowItem(item) {
    const tableNumber = Number(table);
    if (!table || !Number.isFinite(tableNumber) || tableNumber <= 0) {
      toast.info("Please scan your table QR to start ordering.");
      return;
    }
    addToCart(item);
    setCartOpen(true);
  }

  function handleRepeatLastOrder() {
    try {
      const raw = localStorage.getItem("lastOrder");
      if (!raw) return;
      const lines = JSON.parse(raw);
      if (!Array.isArray(lines) || lines.length === 0) return;
      setCart((prev) => {
        const next = [...prev];
        for (const line of lines) {
          const id = line._id;
          const byId = id && menu.find((m) => m._id === id);
          const byName = menu.find(
            (m) => String(m.name).toLowerCase() === String(line.name || "").toLowerCase()
          );
          const menuItem = byId || byName;
          if (!menuItem || menuItem.isAvailable === false) continue;
          const qty = Math.max(1, Number(line.quantity) || 1);
          const idx = next.findIndex((i) => i._id === menuItem._id);
          if (idx >= 0) {
            next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
          } else {
            next.push({ ...menuItem, quantity: qty });
          }
        }
        return next;
      });
    } catch (_) {
      /* ignore */
    }
  }

  async function sendStaffTableRequest(type) {
    const tableNumber = Number(table);
    if (!table || !Number.isFinite(tableNumber) || tableNumber <= 0) {
      toast.info("Table number missing.");
      return;
    }
    try {
      await insertTableRequest(tableNumber, type);
      setTableRequestMessage(
        type === "waiter"
          ? "Waiter notified. Someone will be with you shortly."
          : "Bill request sent to staff."
      );
      setTimeout(() => setTableRequestMessage(null), 4000);
    } catch (e) {
      toastApiError(e);
    }
  }

  function changeQuantity(id, delta) {
    setCart((prev) =>
      prev
        .map((i) =>
          i._id === id ? { ...i, quantity: Math.max(0, i.quantity + delta) } : i
        )
        .filter((i) => i.quantity > 0)
    );
  }

  async function handlePlaceOrder() {
    const tableNumber = Number(table);
    if (!table || !Number.isFinite(tableNumber) || tableNumber <= 0) {
      toast.info("Table number missing. Please scan the table QR again.");
      return;
    }
    if (placing) return;
    try {
      setPlacing(true);
      const payload = {
        table: tableNumber,
        customerName: guestProfile?.name || "",
        customerPhone: guestProfile?.phone || "",
        items: cart.map((c) => ({
          name: c.name,
          quantity: c.quantity,
          price: c.price
        })),
        ...(tableSession?.sessionId ? { sessionId: tableSession.sessionId } : {}),
        ...(tableToken ? { tableToken } : {})
      };
      // Don’t hang forever if the server/DB is slow; order may still land — use kitchen/admin to verify.
      const { queuedOffline } = await submitPlaceOrderWithOfflineFallback(payload, {}, tableToken);
      if (queuedOffline) {
        toast.info("Order saved. Sending shortly...");
      }
      try {
        localStorage.setItem(
          "lastOrder",
          JSON.stringify(
            cart.map((c) => ({
              _id: c._id,
              name: c.name,
              quantity: c.quantity,
              price: c.price
            }))
          )
        );
        setLastOrderRev((x) => x + 1);
      } catch (_) {
        /* ignore */
      }
      setCart([]);
      setOrderSuccess(true);
      setTimeout(() => setOrderSuccess(false), 4000);
      // Refresh bill in background — never block “place order” UI on a slow GET /api/orders (was leaving users stuck on “Placing…”).
      void loadRunningOrders();
    } catch (e) {
      if (e?.rateLimitHandled) {
        /* toast already shown */
      } else if (e?.code === "ECONNABORTED" || e?.message?.includes("timeout")) {
        toast.error(USER_FACING_API_ERROR);
      } else {
        toastApiError(e);
      }
    } finally {
      setPlacing(false);
    }
  }

  async function handleCheckout() {
    const tableNumber = Number(table);
    if (!table || !Number.isFinite(tableNumber) || tableNumber <= 0) {
      toast.info("Table number missing. Please scan the table QR again.");
      return;
    }
    if (checkingOut) return;
    try {
      setCheckingOut(true);
      setShowCheckoutConfirm(false);
      setShowUnplacedCartConfirm(false);
      await rpcCheckoutTable(tableNumber);
      setCart([]);
      setRunningOrders([]);
      setCartOpen(false);
      setReviewRating(0);
      setReviewFeedback("");
      setShowReviewModal(true);
    } catch (e) {
      toastApiError(e);
    } finally {
      setCheckingOut(false);
    }
  }

  /** Called when user clicks "Get bill" in checkout confirm: if cart has unplaced items, show unplaced popup instead. */
  function onGetBillClick() {
    if (cart.length > 0) {
      setShowCheckoutConfirm(false);
      setShowUnplacedCartConfirm(true);
      return;
    }
    handleCheckout();
  }

  async function handlePlaceOrderThenClosePopups() {
    setShowUnplacedCartConfirm(false);
    await handlePlaceOrder();
  }

  function handleClearCartAndGetBill() {
    setCart([]);
    setShowUnplacedCartConfirm(false);
    handleCheckout();
  }

  async function submitReview() {
    if (reviewRating < 1) {
      toast.info("Please choose a star rating.");
      return;
    }
    if (!table) {
      setShowReviewModal(false);
      return;
    }
    try {
      setReviewSubmitting(true);
      await insertReview({
        table: Number(table),
        rating: reviewRating,
        feedback: reviewFeedback.trim(),
        customerName: guestProfile?.name || "",
        customerPhone: guestProfile?.phone || ""
      });
      setShowReviewModal(false);
      setReviewThanks(true);
      setTimeout(() => setReviewThanks(false), 5000);
    } catch (_) {
      toast.success("Thanks — we couldn't save your review, but we appreciate you visiting!");
      setShowReviewModal(false);
    } finally {
      setReviewSubmitting(false);
    }
  }

  function submitGuestInfo(e) {
    e.preventDefault();
    const name = guestFormName.trim();
    const phoneDigits = guestFormPhone.replace(/\D/g, "");
    if (name.length < 2) {
      setGuestFormError("Please enter your name (at least 2 characters).");
      return;
    }
    if (phoneDigits.length < 10) {
      setGuestFormError("Please enter a valid phone number (at least 10 digits).");
      return;
    }
    setGuestFormError("");
    const profile = { name, phone: guestFormPhone.trim() };
    try {
      sessionStorage.setItem(`JustCafesCafe_guest_v1_${table}`, JSON.stringify(profile));
      localStorage.removeItem(tableSessionStorageKey(table));
    } catch (_) {}
    setTableSession(null);
    setGuestProfile(profile);
  }

  function leaveTableSession() {
    if (!table) return;
    try {
      localStorage.removeItem(tableSessionStorageKey(table));
    } catch (_) {}
    setTableSession(null);
    setHostPinBanner(null);
    setGuestProfile(null);
    setGuestFormName("");
    setGuestFormPhone("");
    try {
      sessionStorage.removeItem(`JustCafesCafe_guest_v1_${table}`);
    } catch (_) {}
  }

  async function handleStartTableSession(e) {
    e?.preventDefault?.();
    setSessionErr("");
    setStartSessionNameError("");
    setStartSessionPhoneError("");
    const name = startSessionName.trim();
    const phoneDigits = startSessionPhone.replace(/\D/g, "");
    if (!name) {
      setStartSessionNameError("Please enter your name");
      return;
    }
    if (name.length < 2) {
      setStartSessionNameError("Please enter your name");
      return;
    }
    if (!START_SESSION_PHONE_OK.test(phoneDigits)) {
      setStartSessionPhoneError("Enter a valid 10-digit mobile number");
      return;
    }
    const tableNumber = Number(table);
    if (!Number.isFinite(tableNumber) || tableNumber <= 0) {
      setSessionErr("Invalid table.");
      return;
    }
    setSessionBusy(true);
    try {
      const data = await startTableSessionRpc(tableNumber, name, phoneDigits);
      const sessionId = data.sessionId;
      const pin = data.pin;
      if (!sessionId || !pin) {
        throw new Error("Invalid response from server");
      }
      const stored = { table: String(table), sessionId, name, phone: phoneDigits };
      try {
        localStorage.setItem(tableSessionStorageKey(table), JSON.stringify(stored));
      } catch (_) {}
      setTableSession(stored);
      setGuestProfile({ name, phone: phoneDigits });
      setHostPinBanner(pin);
      setStartSessionName("");
      setStartSessionPhone("");
    } catch (err) {
      if (import.meta.env.DEV) console.error("startTableSessionRpc failed:", err);
      setSessionErr(sessionRpcErrorMessage(err, "start"));
    } finally {
      setSessionBusy(false);
    }
  }

  async function handleJoinTableSession(e) {
    e?.preventDefault?.();
    setSessionErr("");
    const name = joinName.trim();
    const phone = joinPhone.trim();
    const pin = joinPin.replace(/\D/g, "").slice(0, 4);
    if (!/^\d{4}$/.test(pin)) {
      setSessionErr("Enter the 4-digit PIN from your host.");
      return;
    }
    if (name.length < 2) {
      setSessionErr("Enter your name.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 8) {
      setSessionErr("Enter a valid phone number.");
      return;
    }
    const tableNumber = Number(table);
    if (!Number.isFinite(tableNumber) || tableNumber <= 0) {
      setSessionErr("Invalid table.");
      return;
    }
    setSessionBusy(true);
    try {
      const joined = await joinTableSessionRpc(tableNumber, pin);
      const sessionId = joined?.sessionId;
      if (!sessionId) throw new Error("Invalid response");
      const stored = { table: String(table), sessionId, name, phone };
      try {
        localStorage.setItem(tableSessionStorageKey(table), JSON.stringify(stored));
        sessionStorage.setItem(
          `JustCafesCafe_guest_v1_${table}`,
          JSON.stringify({ name, phone })
        );
      } catch (_) {}
      setTableSession(stored);
      setGuestProfile({ name, phone });
      setJoinPin("");
      setJoinName("");
      setJoinPhone("");
    } catch (err) {
      if (import.meta.env.DEV) console.error("joinTableSessionRpc failed:", err);
      setSessionErr(sessionRpcErrorMessage(err, "join"));
    } finally {
      setSessionBusy(false);
    }
  }

  const showGuestGate = Boolean(table) && !guestProfile;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {showGuestGate && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 sm:p-8 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 text-center mb-1">
              Welcome to JustCafe&apos;s  Cafe
            </h2>
            <p className="text-sm text-slate-500 text-center mb-4">
              Table <span className="font-bold text-primary">#{table}</span> — enter your details to start ordering.
            </p>
            <form onSubmit={submitGuestInfo} className="space-y-4">
              <div>
                <label htmlFor="guest-name" className="block text-sm font-medium text-slate-700 mb-1">
                  Full name
                </label>
                <input
                  id="guest-name"
                  type="text"
                  autoComplete="name"
                  value={guestFormName}
                  onChange={(e) => setGuestFormName(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-slate-900 focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  placeholder="Your name"
                  required
                />
              </div>
              <div>
                <label htmlFor="guest-phone" className="block text-sm font-medium text-slate-700 mb-1">
                  Phone number
                </label>
                <input
                  id="guest-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="numeric"
                  value={guestFormPhone}
                  onChange={(e) => setGuestFormPhone(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-slate-900 focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  placeholder="e.g. 9876543210"
                  required
                />
              </div>
              {guestFormError && <p className="text-sm text-red-600">{guestFormError}</p>}
              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-primary text-white font-semibold text-lg hover:bg-primary-dark shadow-md transition-colors"
              >
                Continue to menu
              </button>
            </form>

            <p className="text-xs text-slate-400 text-center mt-4">
              Used for order tracking &amp; support. Not shared.
            </p>
          </div>
        </div>
      )}

      {showReviewModal && table && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 sm:p-8 border border-slate-200">
            <h2 className="text-xl font-bold text-slate-900 text-center mb-1">Bill closed</h2>
            <p className="text-sm text-slate-600 text-center mb-6">
              How was your visit? Your feedback helps us improve.
            </p>
            <p className="text-sm font-medium text-slate-700 mb-2 text-center">Rate your experience</p>
            <div className="flex justify-center gap-2 mb-6">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setReviewRating(n)}
                  className="text-4xl leading-none transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary rounded"
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                >
                  <span className={n <= reviewRating ? "text-amber-400" : "text-slate-200"}>★</span>
                </button>
              ))}
            </div>
            <label htmlFor="review-feedback" className="block text-sm font-medium text-slate-700 mb-1">
              Feedback (optional)
            </label>
            <textarea
              id="review-feedback"
              rows={4}
              value={reviewFeedback}
              onChange={(e) => setReviewFeedback(e.target.value)}
              placeholder="Tell us what you loved or what we can do better…"
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-slate-900 mb-4 resize-y min-h-[100px] focus:ring-2 focus:ring-primary/30 focus:border-primary"
              maxLength={2000}
            />
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                disabled={reviewSubmitting}
                className="flex-1 py-3 rounded-xl border-2 border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={submitReview}
                disabled={reviewSubmitting}
                className="flex-1 py-3 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:opacity-50"
              >
                {reviewSubmitting ? "Sending…" : "Submit review"}
              </button>
            </div>
          </div>
        </div>
      )}

      {orderSuccess && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-xl bg-emerald-600 text-white font-semibold shadow-lg animate-pulse">
          Order placed! Thank you.
        </div>
      )}
      {reviewThanks && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-xl bg-primary text-white font-semibold shadow-lg max-w-[90vw] text-center">
          Thank you for your review!
        </div>
      )}
      {billPaidNotice && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-xl bg-slate-800 text-white font-semibold shadow-lg max-w-[90vw] text-center">
          Bill paid at the counter. Your session is cleared — you can order again anytime. Thank you!
        </div>
      )}
      {cartOpen && (
        <button
          type="button"
          aria-label="Close cart"
          onClick={() => setCartOpen(false)}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-30"
        />
      )}
      {/* Category menu overlay */}
      {menuOpen && Object.keys(categories).length > 0 && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 bg-black/40 z-40"
          />
          <div className="fixed bottom-20 right-4 left-4 sm:left-auto sm:w-80 max-h-[70vh] overflow-y-auto bg-slate-800 text-white rounded-2xl shadow-2xl z-50 p-4 border border-slate-700">
            <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-600">
              <h3 className="font-bold text-lg">Categories</h3>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-slate-300 hover:bg-slate-600"
              >
                ×
              </button>
            </div>
            <ul className="space-y-1">
              {Object.entries(categories).map(([category, items]) => (
                <li key={category}>
                  <button
                    type="button"
                    className="w-full flex justify-between items-center py-3 px-2 rounded-xl text-left hover:bg-slate-700/80 transition-colors"
                    onClick={() => {
                      setMenuOpen(false);
                      setOpenCategories((prev) => (prev.includes(category) ? prev : [...prev, category]));
                      setTimeout(() => {
                        const el = categoryRefs.current[category];
                        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                      }, 50);
                    }}
                  >
                    <span className="font-medium">{category}</span>
                    <span className="text-slate-400 text-sm">{items.length} items</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
      {hostPinBanner && table && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-amber-950 font-medium">
              Share this PIN with your table:{" "}
              <span className="font-mono text-lg font-bold tracking-widest">{hostPinBanner}</span>
            </p>
            <button
              type="button"
              onClick={() => setHostPinBanner(null)}
              className="text-xs font-semibold text-amber-900 underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      <header className="header-light px-4 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          {/* Brand only — no “Demo” / “Live Menu” badges (keeps production menu looking like a real restaurant) */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="shrink-0 w-12 h-12 rounded-full bg-primary text-white flex items-center justify-center text-xl font-bold shadow-md shadow-primary/25"
              aria-hidden
            >
              M
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 truncate">
                JustCafe&apos;s  Cafe
              </h1>
              <p className="text-sm text-slate-500">Scan. Order. Served Fresh.</p>
            </div>
          </div>
          <div className="text-right space-y-1.5">
            <p className="font-semibold inline-flex items-center px-4 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-800">
              Table&nbsp;<span className="text-primary font-bold text-lg">#{table || "?"}</span>
            </p>
            {tableName && (
              <p className="text-xs text-slate-500 font-medium">{tableName}</p>
            )}
            {tableSession?.sessionId && (
              <div>
                <button
                  type="button"
                  onClick={leaveTableSession}
                  className="text-xs font-semibold text-rose-700 hover:underline"
                >
                  Leave session
                </button>
              </div>
            )}
            <div className="flex flex-col items-end gap-1">
              <OfflineOrdersBadge />
              <p className="text-[11px] text-slate-500">Scan QR on your table</p>
            </div>
          </div>
        </div>
      </header>

      {/* Call waiter / Request bill */}
      {table && (
        <div className="max-w-5xl mx-auto px-4 py-3 bg-white border-b border-slate-100 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void sendStaffTableRequest("waiter")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 hover:border-primary/40 transition-colors"
          >
            <span aria-hidden>🔔</span>
            Call waiter
          </button>
          <button
            type="button"
            onClick={() => void sendStaffTableRequest("bill")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 hover:border-primary/40 transition-colors"
          >
            <span aria-hidden>💰</span>
            Request bill
          </button>
        </div>
      )}
      {tableRequestMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl bg-slate-800 text-white text-sm font-medium shadow-lg animate-pulse max-w-[90vw] text-center">
          {tableRequestMessage}
        </div>
      )}

      <main className={`flex-1 max-w-5xl mx-auto bg-slate-50 ${isMobile ? "px-3 py-4 pb-24" : "px-4 py-8"}`}>
        {loading && <p className="text-center text-slate-500">Loading menu...</p>}
        {error && <p className="text-center text-red-600">{error}</p>}

        {!loading && !error && menu.length > 0 && (
          <div className={`flex flex-wrap items-center justify-center gap-2 ${isMobile ? "mb-4 gap-1.5" : "mb-6"}`}>
            <button
              type="button"
              onClick={() => setVegFilter("all")}
              className={`px-4 py-2 rounded-xl font-semibold text-sm transition-colors ${
                vegFilter === "all"
                  ? "bg-slate-800 text-white shadow-md"
                  : "bg-white border-2 border-slate-200 text-slate-600 hover:border-slate-300"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setVegFilter("veg")}
              className={`px-4 py-2 rounded-xl font-semibold text-sm transition-colors ${
                vegFilter === "veg"
                  ? "bg-emerald-600 text-white shadow-md"
                  : "bg-white border-2 border-slate-200 text-slate-600 hover:border-emerald-300"
              }`}
            >
              Veg
            </button>
            <button
              type="button"
              onClick={() => setVegFilter("non-veg")}
              className={`px-4 py-2 rounded-xl font-semibold text-sm transition-colors ${
                vegFilter === "non-veg"
                  ? "bg-rose-600 text-white shadow-md"
                  : "bg-white border-2 border-slate-200 text-slate-600 hover:border-rose-300"
              }`}
            >
              Non-Veg
            </button>
          </div>
        )}

        {!loading && !error && (
          <>
            {Object.keys(categories).length === 0 && (
              <p className="text-center text-slate-500 py-12">
                Menu is empty. Please contact staff.
              </p>
            )}
            {Object.keys(categories).length > 0 && (
              <p className={`text-center text-slate-600 mb-6 ${isMobile ? "text-xs mb-4" : "text-sm mb-8"}`}>
                Order from your table — quick & easy.
              </p>
            )}
            <div className={isMobile ? "space-y-0" : "space-y-8"}>
              {categoryEntries.map(([category, items]) => {
                const isOpen = openCategories.includes(category);
                return (
                  <section
                    key={category}
                    ref={(el) => {
                      categoryRefs.current[category] = el;
                    }}
                    className={isMobile ? "border-b border-slate-200 last:border-b-0" : ""}
                  >
                    <button
                      type="button"
                      onClick={() => toggleCategory(category)}
                      className={`w-full flex justify-between items-center cursor-pointer text-left transition-colors ${
                        isMobile ? "py-3 px-2" : "mb-4"
                      } ${isOpen && isMobile ? "bg-slate-100/80" : "hover:bg-slate-50"}`}
                    >
                      <div className="flex items-center gap-2">
                        <h2 className={`font-bold text-slate-900 border-b-2 ${isOpen ? "border-primary" : "border-transparent"} ${isMobile ? "text-base pb-0.5 pr-2" : "text-xl pb-1 pr-4"}`}>
                          {category}
                        </h2>
                        {!isMobile && (
                          <span className="text-xs uppercase tracking-wider text-slate-500">
                            {items.length} items
                          </span>
                        )}
                      </div>
                      <span className={`shrink-0 text-slate-500 font-mono ${isMobile ? "text-lg w-6 text-center" : "text-xl"}`}>
                        {isOpen ? "−" : "+"}
                      </span>
                    </button>
                    {isOpen && (
                      <div className={`overflow-hidden transition-all duration-300 ${isMobile ? "pb-2" : ""}`}>
                        {isMobile ? (
                          <div className="divide-y divide-slate-100">
                            {items.map((item) => {
                              return (
                                <div
                                  key={item._id}
                                  role="button"
                                  tabIndex={0}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      setMenuDetailItem(item);
                                    }
                                  }}
                                  onClick={() => setMenuDetailItem(item)}
                                  className="flex cursor-pointer items-center gap-3 px-2 py-3 active:bg-slate-50/50"
                                >
                                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-200">
                                    {item.image ? (
                                      <img
                                        src={item.image}
                                        alt={item.name}
                                        className="w-full h-full object-cover"
                                        {...dataAwareImgProps(item.image)}
                                        onError={(e) => {
                                          e.target.style.display = "none";
                                        }}
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-xl text-slate-400">☕</div>
                                    )}
                                    {(item.type === "veg" || item.type === "non-veg") && (
                                      <span
                                        className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border border-white ${
                                          item.type === "veg" ? "bg-emerald-500" : "bg-rose-500"
                                        }`}
                                        title={item.type === "veg" ? "Veg" : "Non-Veg"}
                                      />
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <h3 className="text-sm font-semibold text-slate-900 truncate">{item.name}</h3>
                                    <p className="text-primary font-bold text-sm">₹{item.price.toFixed(0)}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      orderNowItem(item);
                                    }}
                                    className="shrink-0 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-primary-dark"
                                  >
                                    Order now
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                            {items.map((item) => {
                              return (
                                <div
                                  key={item._id}
                                  role="button"
                                  tabIndex={0}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      setMenuDetailItem(item);
                                    }
                                  }}
                                  onClick={() => setMenuDetailItem(item)}
                                  className="menu-card flex flex-col cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                                >
                                  <div className="relative h-44 w-full overflow-hidden bg-slate-100 rounded-t-2xl">
                                    {(item.type === "veg" || item.type === "non-veg") && (
                                      <span
                                        className={`absolute top-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide z-10 ${
                                          item.type === "veg"
                                            ? "bg-emerald-500/95 text-white"
                                            : "bg-rose-600/95 text-white"
                                        }`}
                                        title={item.type === "veg" ? "Vegetarian" : "Non-vegetarian"}
                                      >
                                        {item.type === "veg" ? "Veg" : "Non-Veg"}
                                      </span>
                                    )}
                                    {item.image ? (
                                      <img
                                        src={item.image}
                                        alt={item.name}
                                        className="menu-card-image"
                                        {...dataAwareImgProps(item.image)}
                                        onError={(e) => {
                                          e.target.onerror = null;
                                          e.target.style.display = "none";
                                          const wrap = e.target.parentElement;
                                          const fallback = document.createElement("div");
                                          fallback.className = "menu-card-image img-fallback";
                                          fallback.textContent = "☕";
                                          wrap.appendChild(fallback);
                                        }}
                                      />
                                    ) : (
                                      <div className="menu-card-image img-fallback rounded-t-2xl">☕</div>
                                    )}
                                  </div>
                                  <div className="p-4 flex-1 flex flex-col">
                                    <h3 className="font-semibold text-lg mb-1 text-slate-900">
                                      {item.name}
                                    </h3>
                                    <p className="text-primary font-bold text-lg mb-3">
                                      ₹{item.price.toFixed(2)}
                                    </p>
                                    <div
                                      className="mt-auto flex items-center justify-between"
                                      onClick={(e) => e.stopPropagation()}
                                      onKeyDown={(e) => e.stopPropagation()}
                                    >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        orderNowItem(item);
                                      }}
                                      className="pill-button-primary w-full justify-center py-2.5"
                                    >
                                      Order now
                                    </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </>
        )}
      </main>

      <div className={`fixed bottom-0 left-0 right-0 sm:bottom-4 sm:right-4 sm:left-auto flex flex-col sm:flex-col-reverse items-stretch sm:items-end gap-0 sm:gap-2 z-20 ${isMobile ? "p-3 pt-2 bg-white/95 backdrop-blur-sm border-t border-slate-200 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]" : ""}`}>
        {isMobile && (
          <button
            onClick={() => setCartOpen(true)}
            className="w-full py-3.5 rounded-xl bg-primary text-white font-semibold flex items-center justify-center gap-2 hover:bg-primary-dark transition-colors shadow-lg"
          >
            <span>View Cart</span>
            {cart.length > 0 && (
              <span className="inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded-full bg-white/25 text-sm font-bold">
                {cart.length}
              </span>
            )}
          </button>
        )}
        {!isMobile && (
          <>
            {Object.keys(categories).length > 0 && (
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="flex flex-col items-center justify-center w-14 h-14 rounded-full bg-slate-900 text-white shadow-lg hover:bg-slate-800 transition-colors"
                aria-label="Open categories menu"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                <span className="text-[10px] font-semibold uppercase leading-tight mt-0.5">Menu</span>
              </button>
            )}
            <button
              onClick={() => setCartOpen(true)}
              className="px-5 py-2.5 rounded-xl shadow-card-hover bg-primary text-white font-semibold flex items-center gap-2 hover:bg-primary-dark transition-colors"
            >
              <span>View Cart</span>
              {cart.length > 0 && (
                <span className="inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded-full bg-white/25 text-sm font-bold">
                  {cart.length}
                </span>
              )}
            </button>
          </>
        )}
        {isMobile && Object.keys(categories).length > 0 && (
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="flex items-center justify-center gap-2 py-2 text-slate-600 text-sm font-medium"
            aria-label="Open categories menu"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            Categories
          </button>
        )}
      </div>

      <MenuItemDetailModal
        item={menuDetailItem}
        onClose={() => setMenuDetailItem(null)}
        onAddToCart={(picked) => {
          orderNowItem(picked);
          setMenuDetailItem(null);
        }}
      />

      <CartDrawer
        items={cart}
        menu={menu}
        runningOrders={runningOrders}
        table={table}
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        onPlaceOrder={handlePlaceOrder}
        isPlacing={placing}
        onCheckout={handleCheckout}
        onCheckoutClick={() => setShowCheckoutConfirm(true)}
        isCheckingOut={checkingOut}
        onRefreshOrders={loadRunningOrders}
        onChangeQuantity={changeQuantity}
        onAddSuggestedItem={addToCart}
        onRepeatLastOrder={handleRepeatLastOrder}
        lastOrderRev={lastOrderRev}
      />

      {showCheckoutConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40" onClick={() => !checkingOut && setShowCheckoutConfirm(false)}>
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 border border-slate-200" onClick={(e) => e.stopPropagation()}>
            <p className="text-slate-800 font-medium mb-4">Close bill and get your bill?</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowCheckoutConfirm(false)}
                disabled={checkingOut}
                className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onGetBillClick}
                disabled={checkingOut}
                className="flex-1 py-2.5 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:opacity-60 transition-colors"
              >
                {checkingOut ? "Closing..." : "Get bill"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showUnplacedCartConfirm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/40" onClick={() => !checkingOut && !placing && setShowUnplacedCartConfirm(false)}>
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 border border-slate-200" onClick={(e) => e.stopPropagation()}>
            <p className="text-slate-800 font-medium mb-4">
              You have items in your cart that haven&apos;t been ordered. Place this order first, or clear the cart and get the bill?
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handlePlaceOrderThenClosePopups}
                disabled={placing || checkingOut}
                className="w-full py-2.5 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:opacity-60 transition-colors"
              >
                {placing ? "Placing..." : "Place order first"}
              </button>
              <button
                type="button"
                onClick={handleClearCartAndGetBill}
                disabled={placing || checkingOut}
                className="w-full py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                {checkingOut ? "Closing..." : "Clear cart & get bill"}
              </button>
              <button
                type="button"
                onClick={() => setShowUnplacedCartConfirm(false)}
                disabled={placing || checkingOut}
                className="w-full py-2 rounded-xl text-slate-500 font-medium hover:bg-slate-100 disabled:opacity-60 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

