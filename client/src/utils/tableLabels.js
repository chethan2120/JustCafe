const QR_PRESET_STORAGE_KEY = "JustCafes_qr_preset_v1";

export function defaultTableLabel(tableNum) {
  return `Table ${tableNum}`;
}

function safeWindow() {
  try {
    return typeof window !== "undefined" ? window : null;
  } catch (_) {
    return null;
  }
}

export function loadQrPreset() {
  const w = safeWindow();
  if (!w) return null;
  try {
    const raw = w.localStorage.getItem(QR_PRESET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

export function saveQrPreset(preset) {
  const w = safeWindow();
  if (!w) return;
  try {
    w.localStorage.setItem(QR_PRESET_STORAGE_KEY, JSON.stringify(preset));
  } catch (_) {
    /* ignore storage failure */
  }
}

export function clearQrPreset() {
  const w = safeWindow();
  if (!w) return;
  try {
    w.localStorage.removeItem(QR_PRESET_STORAGE_KEY);
  } catch (_) {
    /* ignore storage failure */
  }
}

export function normalizeTableLabels(count, source) {
  const c = Math.max(1, Math.min(100, Number(count) || 10));
  const out = {};
  for (let i = 1; i <= c; i++) {
    const raw = source && typeof source === "object" ? source[String(i)] ?? source[i] : "";
    const next = String(raw || "").trim();
    out[i] = next || defaultTableLabel(i);
  }
  return out;
}

export function getTableLabelMap() {
  const preset = loadQrPreset();
  if (!preset) return {};
  return normalizeTableLabels(preset.tableCount, preset.tableLabels);
}
