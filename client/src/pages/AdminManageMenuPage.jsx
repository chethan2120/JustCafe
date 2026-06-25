import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchPublicMenu, upsertMenuItem, deleteMenuItem } from "../lib/supabase/cafeData.js";
import { signOutAndRedirect } from "../utils/adminAuth.js";
import { toast } from "../lib/toastBus.js";

const MENU_CATEGORIES = [
  "Rise & Shine (Breakfast)",
  "Sips & Chills",
  "Warm-Up Soups",
  "Snack Attack (Veg)",
  "Meat Lovers",
  "Momos Mania",
  "Street Burgers & Wraps",
  "Pizza Party",
  "Indo-Chinese Bowls",
  "Pasta Bar",
  "Biryani Nation",
  "Curry Corner",
  "Rice Bowls",
  "Sweet Endings"
];

/** Max size per uploaded file (read as data URL in the browser; very large files may slow the admin UI). */
const MAX_MENU_IMAGE_UPLOAD_MB = 8;
const MAX_MENU_IMAGE_UPLOAD_BYTES = MAX_MENU_IMAGE_UPLOAD_MB * 1024 * 1024;

const IMAGE_URL_MAX_HINT = `Add several URLs or photos (each file up to ${MAX_MENU_IMAGE_UPLOAD_MB}MB). First image is the card cover.`;

/** Windows / some browsers leave `file.type` empty; still allow common image extensions. */
function isLikelyImageFile(file) {
  const t = (file && file.type) || "";
  if (t.startsWith("image/")) return true;
  const name = (file && file.name ? file.name : "").toLowerCase();
  return /\.(jpe?g|png|gif|webp|bmp|svg|avif|ico|heic|heif)$/i.test(name);
}

function isUnsupportedBrowserImage(file) {
  const t = ((file && file.type) || "").toLowerCase();
  const name = ((file && file.name) || "").toLowerCase();
  return t.includes("heic") || t.includes("heif") || /\.heic$|\.heif$/i.test(name);
}

function VegBadge({ type }) {
  const non = type === "non-veg";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
        non ? "bg-rose-100 text-rose-800 border border-rose-200" : "bg-emerald-100 text-emerald-800 border border-emerald-200"
      }`}
    >
      {non ? "Non-veg" : "Veg"}
    </span>
  );
}

function DishImageFixed({ src, alt, className = "" }) {
  const [ok, setOk] = useState(!!src);
  const isDataUrl = typeof src === "string" && src.startsWith("data:");
  useEffect(() => {
    setOk(!!src);
  }, [src]);
  if (!src || !ok) {
    return (
      <div
        className={`flex min-h-[140px] flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200/80 text-slate-400 ${className}`}
      >
        <svg className="w-10 h-10 mb-1 opacity-55" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
        <span className="text-[10px] font-medium uppercase tracking-wider">No image</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt || ""}
      className={className}
      loading={isDataUrl ? "eager" : "lazy"}
      decoding="async"
      {...(!isDataUrl ? { referrerPolicy: "no-referrer" } : {})}
      onError={() => setOk(false)}
    />
  );
}

/** Stable-enough key for data URLs (avoid duplicate short prefixes in React lists). */
function galleryImageKey(src, i) {
  const s = String(src || "");
  const tail = s.length > 40 ? s.slice(-24) : s;
  return `${i}-${s.length}-${tail}`;
}

export default function AdminManageMenuPage() {
  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [listCategory, setListCategory] = useState("");
  const [groupByCategory, setGroupByCategory] = useState(true);

  const [form, setForm] = useState({
    name: "",
    price: "",
    images: [],
    category: "",
    type: "veg"
  });
  const [newImageUrl, setNewImageUrl] = useState("");
  const [previewIdx, setPreviewIdx] = useState(0);
  const [pickedFilesLabel, setPickedFilesLabel] = useState("");
  const [editingId, setEditingId] = useState(null);

  async function load() {
    try {
      setLoading(true);
      const rows = await fetchPublicMenu();
      setMenu(rows);
    } catch {
      toast.error("Could not load menu. Check your connection and try again.");
      setMenu([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menu.filter((item) => {
      if (listCategory && item.category !== listCategory) return false;
      if (!q) return true;
      return (
        String(item.name || "")
          .toLowerCase()
          .includes(q) || String(item.category || "").toLowerCase().includes(q)
      );
    });
  }, [menu, search, listCategory]);

  const grouped = useMemo(() => {
    if (!groupByCategory) return null;
    const m = {};
    for (const item of filtered) {
      const c = item.category || "Other";
      if (!m[c]) m[c] = [];
      m[c].push(item);
    }
    return Object.entries(m).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered, groupByCategory]);

  function onImageFilesChange(e) {
    const files = e.target.files;
    const inputEl = e.currentTarget;
    if (!files?.length) return;
    const selected = [...files];
    setPickedFilesLabel(
      selected.length === 1 ? selected[0].name : `${selected.length} files selected`
    );
    const max = MAX_MENU_IMAGE_UPLOAD_BYTES;
    const todo = selected.filter(isLikelyImageFile).filter((f) => {
      if (isUnsupportedBrowserImage(f)) {
        toast.error(`Skipped “${f.name}”: HEIC/HEIF is not supported here. Convert to JPG/PNG.`);
        return false;
      }
      return true;
    });
    if (!todo.length) {
      toast.info("Please choose image files (PNG, JPG, WebP, etc.).");
      inputEl.value = "";
      return;
    }
    const reads = todo.map(
      (file) =>
        new Promise((resolve) => {
          if (file.size > max) {
            toast.error(
              `Skipped “${file.name}”: each file must be ${MAX_MENU_IMAGE_UPLOAD_MB}MB or smaller.`
            );
            resolve(null);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
          reader.onerror = () => {
            console.error("FileReader failed:", file.name);
            resolve(null);
          };
          reader.readAsDataURL(file);
        })
    );
    void Promise.all(reads).then((dataUrls) => {
      const next = dataUrls.filter(Boolean);
      if (!next.length) {
        if (todo.length) {
          toast.error(
            "Could not load those files as images. Try JPG or PNG, or paste a hosted image URL instead."
          );
        }
        inputEl.value = "";
        return;
      }
      setForm((prev) => ({ ...prev, images: [...prev.images, ...next] }));
      toast.success(`${next.length} photo(s) added. Save the dish to keep them.`);
      inputEl.value = "";
    });
  }

  function addImageUrlFromField() {
    const u = newImageUrl.trim();
    if (!u) {
      toast.info("Paste an image URL first.");
      return;
    }
    setForm((prev) =>
      prev.images.includes(u) ? prev : { ...prev, images: [...prev.images, u] }
    );
    setNewImageUrl("");
  }

  function removeImageAt(i) {
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, j) => j !== i)
    }));
  }

  useEffect(() => {
    setPreviewIdx((p) => Math.min(p, Math.max(0, form.images.length - 1)));
  }, [form.images.length]);

  function setCoverAt(i) {
    if (i <= 0) return;
    setForm((prev) => {
      const copy = [...prev.images];
      const [pick] = copy.splice(i, 1);
      return { ...prev, images: [pick, ...copy] };
    });
    setPreviewIdx(0);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      const images = form.images.map((s) => String(s || "").trim()).filter(Boolean);
      const payload = {
        name: form.name.trim(),
        price: Number(form.price),
        images,
        category: form.category,
        type: form.type || "veg"
      };
      if (!payload.category) {
        toast.info("Choose a category from the dropdown.");
        return;
      }
      await upsertMenuItem(payload, editingId || null);
      toast.success(editingId ? "Dish updated." : "Dish added to menu.");
      setForm({ name: "", price: "", images: [], category: "", type: "veg" });
      setPickedFilesLabel("");
      setEditingId(null);
      await load();
    } catch (err) {
      console.error(err);
      const raw =
        (err && err.message) ||
        (err && err.details) ||
        (err && err.hint) ||
        (typeof err === "string" ? err : "");
      const msg = raw
        ? String(raw)
        : "Could not save this dish. If photos were uploaded, confirm the Supabase migration that adds menu_items.images has been applied.";
      toast.error(msg);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm("Remove this dish from the menu?")) return;
    try {
      await deleteMenuItem(id);
      toast.success("Dish removed.");
      if (editingId === id) {
        setEditingId(null);
        setForm({ name: "", price: "", images: [], category: "", type: "veg" });
        setPickedFilesLabel("");
      }
      await load();
    } catch {
      toast.error("Could not delete. Try again.");
    }
  }

  function startEdit(item) {
    setEditingId(item._id);
    const imgs =
      Array.isArray(item.images) && item.images.length
        ? [...item.images]
        : item.image
          ? [item.image]
          : [];
    setForm({
      name: item.name,
      price: String(item.price),
      images: imgs,
      category: item.category,
      type: item.type || "veg"
    });
    setPickedFilesLabel("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId(null);
    setForm({ name: "", price: "", images: [], category: "", type: "veg" });
    setPickedFilesLabel("");
  }

  function renderCard(item) {
    return (
      <div
        key={item._id}
        className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-all duration-200 hover:border-primary/25 hover:shadow-md"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
          <DishImageFixed
            src={item.image}
            alt={item.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
          {Array.isArray(item.images) && item.images.length > 1 && (
            <span className="absolute bottom-2 right-2 rounded-full bg-slate-900/75 px-2 py-0.5 text-[10px] font-semibold text-white">
              {item.images.length} photos
            </span>
          )}
          <div className="absolute left-2 top-2 flex flex-wrap gap-1">
            <VegBadge type={item.type} />
            {!item.isAvailable && (
              <span className="rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                Unavailable
              </span>
            )}
          </div>
        </div>
        <div className="p-3.5">
          <p className="line-clamp-2 min-h-[2.5rem] font-semibold leading-snug text-slate-900">{item.name}</p>
          <p className="mt-1 text-xs text-slate-500 line-clamp-1">{item.category}</p>
          {Array.isArray(item.images) && item.images.length > 1 && (
            <div className="mt-2 flex items-center gap-1.5">
              {item.images.slice(0, 3).map((u, i) => (
                <img
                  key={`${item._id}-thumb-${i}`}
                  src={u}
                  alt=""
                  className="h-8 w-8 rounded-md border border-slate-200 object-cover"
                  loading={String(u).startsWith("data:") ? "eager" : "lazy"}
                  {...(!String(u).startsWith("data:") ? { referrerPolicy: "no-referrer" } : {})}
                />
              ))}
              {item.images.length > 3 && (
                <span className="text-[10px] font-semibold text-slate-500">+{item.images.length - 3}</span>
              )}
            </div>
          )}
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-lg font-bold text-primary">₹{Number(item.price).toFixed(0)}</p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => startEdit(item)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary/40 hover:bg-primary/5"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(item._id)}
                className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="header-light px-4 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <Link to="/admin" className="text-sm font-medium text-slate-600 hover:text-primary">
              ← Dashboard
            </Link>
            <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Manage menu</h1>
            <span className="hidden rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary sm:inline-flex">
              Catalog
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/admin/qr"
              className="hidden rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex"
            >
              QR codes
            </Link>
            <button
              type="button"
              onClick={() => void signOutAndRedirect("/admin/login")}
              className="text-sm font-medium text-slate-600 hover:text-primary"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
        <p className="mb-6 max-w-2xl text-sm text-slate-600">
          Build your guest-facing menu here. Use clear photos and the category list below so items appear in the right
          section on customer phones.
        </p>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Catalog */}
          <section className="lg:col-span-7 xl:col-span-8 space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
              <div className="flex flex-1 flex-col gap-2 sm:max-w-md">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Search dishes</label>
                <input
                  type="search"
                  placeholder="Name or category…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Filter category</label>
                  <select
                    value={listCategory}
                    onChange={(e) => setListCategory(e.target.value)}
                    className="mt-1 block w-full min-w-[200px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 sm:w-auto"
                  >
                    <option value="">All categories</option>
                    {MENU_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 pb-2 text-sm text-slate-600">
                  <input
                    type="checkbox"
                    checked={groupByCategory}
                    onChange={(e) => setGroupByCategory(e.target.checked)}
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  Group by category
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>
                Showing <strong className="text-slate-800">{filtered.length}</strong> of {menu.length} dishes
              </span>
              {loading && <span className="text-primary">Loading…</span>}
            </div>

            {loading && menu.length === 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="animate-pulse overflow-hidden rounded-2xl border border-slate-100 bg-white">
                    <div className="aspect-[4/3] bg-slate-200" />
                    <div className="space-y-2 p-4">
                      <div className="h-4 w-[72%] rounded bg-slate-200" />
                      <div className="h-3 w-1/2 rounded bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : grouped && grouped.length > 0 ? (
              <div className="space-y-8">
                {grouped.map(([cat, items]) => (
                  <div key={cat}>
                    <h2 className="mb-3 flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold text-slate-800">
                      <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-primary">{items.length}</span>
                      {cat}
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2">{items.map((item) => renderCard(item))}</div>
                  </div>
                ))}
              </div>
            ) : filtered.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">{filtered.map((item) => renderCard(item))}</div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center text-slate-500">
                <p className="font-medium text-slate-700">No dishes match your filters</p>
                <p className="mt-1 text-sm">Try clearing search or add your first dish on the right.</p>
              </div>
            )}
          </section>

          {/* Form panel */}
          <aside className="lg:col-span-5 xl:col-span-4">
            <form
              onSubmit={handleSubmit}
              className="sticky top-6 space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card"
            >
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{editingId ? "Edit dish" : "Add new dish"}</h2>
                  <p className="mt-0.5 text-xs text-slate-500">{IMAGE_URL_MAX_HINT}</p>
                </div>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <DishImageFixed
                    src={form.images[Math.min(previewIdx, Math.max(0, form.images.length - 1))] || ""}
                    alt="Preview"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
                {form.images.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {form.images.map((src, i) => (
                      <div key={galleryImageKey(src, i)} className="group/thumb relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200">
                        <button
                          type="button"
                          className={`h-full w-full ${i === Math.min(previewIdx, form.images.length - 1) ? "ring-2 ring-primary ring-offset-1" : ""}`}
                          onClick={() => setPreviewIdx(i)}
                          aria-label={`Preview image ${i + 1}`}
                        >
                          <img
                            src={src}
                            alt=""
                            className="h-full w-full object-cover"
                            loading={String(src).startsWith("data:") ? "eager" : "lazy"}
                            {...(!String(src).startsWith("data:") ? { referrerPolicy: "no-referrer" } : {})}
                          />
                        </button>
                        {i > 0 && (
                          <button
                            type="button"
                            title="Set as cover"
                            className="absolute left-0.5 top-0.5 rounded bg-white/90 px-1 text-[9px] font-bold text-slate-700 opacity-0 shadow group-hover/thumb:opacity-100"
                            onClick={() => setCoverAt(i)}
                          >
                            Cover
                          </button>
                        )}
                        <button
                          type="button"
                          title="Remove"
                          className="absolute bottom-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white opacity-0 shadow group-hover/thumb:opacity-100"
                          onClick={() => removeImageAt(i)}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Dish name</label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Masala Dosa"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Price (₹)</label>
                  <input
                    type="number"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    required
                    min="0"
                    step="0.01"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Veg / Non-veg</label>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                  >
                    <option value="veg">Veg</option>
                    <option value="non-veg">Non-Veg</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Category</label>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    required
                  >
                    <option value="">Select category</option>
                    {MENU_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Image URLs</label>
                  <div className="flex gap-2">
                    <input
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addImageUrlFromField();
                        }
                      }}
                      placeholder="https://…"
                    />
                    <button
                      type="button"
                      onClick={addImageUrlFromField}
                      className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Add
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">{`Upload photos (multi-select, each ≤${MAX_MENU_IMAGE_UPLOAD_MB}MB)`}</label>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={onImageFilesChange}
                    className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary hover:file:bg-primary/15"
                  />
                  {pickedFilesLabel ? (
                    <p className="mt-1 text-xs text-slate-500">Selected: {pickedFilesLabel}</p>
                  ) : null}
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-white shadow-md transition hover:bg-primary-dark"
              >
                {editingId ? "Save changes" : "Add to menu"}
              </button>
            </form>
          </aside>
        </div>
      </main>
    </div>
  );
}
