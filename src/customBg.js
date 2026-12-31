// User gallery backgrounds — the user's OWN image, on-device only.
// The image never leaves the browser: it is resized/compressed on a canvas,
// stored in IndexedDB (localStorage fallback), and excluded from JSON export
// and from the sync API. Pure helpers are unit-tested in customBg.test.js.

export const CUSTOM_BG_LIMITS = {
  maxInputBytes: 25 * 1024 * 1024, // gallery photos can be big; we shrink them
  maxDimension: 1600,
  quality: 0.8,
  minOverlay: 0.45,
  maxOverlay: 0.95,
  defaultOverlay: 0.82,
};
export const noteBgKey = (noteId) => `note:${noteId}`;
export const themeBgKey = (themeId) => `theme:${themeId}`;

export function validateImageFile(file) {
  if (!file) return { ok: false, error: 'No image chosen.' };
  if (!String(file.type || '').startsWith('image/')) {
    return { ok: false, error: 'That file is not an image. Pick a photo from your gallery.' };
  }
  if (file.size > CUSTOM_BG_LIMITS.maxInputBytes) {
    return { ok: false, error: 'That image is too large (over 25 MB). Pick a smaller photo.' };
  }
  return { ok: true };
}

// Fit w×h inside maxDimension on the long side, never upscale.
export function computeResize(width, height, maxDimension = CUSTOM_BG_LIMITS.maxDimension) {
  const w = Math.max(1, Math.round(width || 1));
  const h = Math.max(1, Math.round(height || 1));
  const scale = Math.min(1, maxDimension / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scaled: scale < 1 };
}

export function clampOverlay(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return CUSTOM_BG_LIMITS.defaultOverlay;
  return Math.min(CUSTOM_BG_LIMITS.maxOverlay, Math.max(CUSTOM_BG_LIMITS.minOverlay, n));
}

// Overlay colour follows the theme ground so text keeps its contrast:
// dark themes darken the photo, light themes lighten it.
export function overlayRgba(bgHex, alpha) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(bgHex || ''));
  const [r, g, b] = m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : [10, 10, 16];
  return `rgba(${r},${g},${b},${clampOverlay(alpha).toFixed(2)})`;
}

export function dataUrlBytes(dataUrl) {
  const comma = String(dataUrl || '').indexOf(',');
  if (comma < 0) return 0;
  const b64 = dataUrl.slice(comma + 1);
  return Math.floor((b64.length * 3) / 4);
}
export const isDataImageUrl = (s) => /^data:image\/(jpeg|png|webp);base64,/.test(String(s || ''));

// ---- storage: IndexedDB first, localStorage fallback, quota-safe ----
const DB_NAME = 'quick-note-app-bg';
const STORE = 'backgrounds';
const LS_PREFIX = 'quick-note-app:custom-bg:';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-indexeddb'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idb(op, key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, op === 'get' || op === 'all' ? 'readonly' : 'readwrite');
    const store = tx.objectStore(STORE);
    const req = op === 'get' ? store.get(key)
      : op === 'put' ? store.put(value, key)
        : op === 'delete' ? store.delete(key)
          : store.getAllKeys();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

export async function loadAllCustomBgs() {
  const out = {};
  try {
    const keys = await idb('all');
    for (const k of keys) { const v = await idb('get', k); if (isDataImageUrl(v)) out[k] = v; }
  } catch { /* fall through to localStorage */ }
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LS_PREFIX)) {
        const v = localStorage.getItem(k);
        if (isDataImageUrl(v)) out[k.slice(LS_PREFIX.length)] = v;
      }
    }
  } catch { /* storage unavailable */ }
  return out;
}

export async function saveCustomBg(key, dataUrl) {
  try {
    await idb('put', key, dataUrl);
    return { ok: true, where: 'IndexedDB' };
  } catch {
    try {
      localStorage.setItem(LS_PREFIX + key, dataUrl);
      return { ok: true, where: 'browser storage' };
    } catch {
      return { ok: false, error: 'Storage is full — this photo could not be saved on the device. Try a smaller image or remove an old background.' };
    }
  }
}

export async function deleteCustomBg(key) {
  try { await idb('delete', key); } catch { /* ignore */ }
  try { localStorage.removeItem(LS_PREFIX + key); } catch { /* ignore */ }
}

// Resize/compress a gallery file on a canvas. Returns a data URL.
export async function processImageFile(file) {
  const check = validateImageFile(file);
  if (!check.ok) return check;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode'));
      el.src = url;
    });
    const { width, height } = computeResize(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, width, height);
    let dataUrl = canvas.toDataURL('image/webp', CUSTOM_BG_LIMITS.quality);
    if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', CUSTOM_BG_LIMITS.quality);
    return { ok: true, dataUrl, width, height, bytes: dataUrlBytes(dataUrl) };
  } catch {
    return { ok: false, error: 'That image could not be read. Try another photo (JPG or PNG works best).' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---- crop / zoom / position settings (pure math, unit-tested) ----
// Smart default: cover-fit, centred on the image (focal 50/50), zoom 1.
// The user can then drag the focal point, zoom, and switch fit mode.
// Rendering is transform-based (object-fit + object-position + scale with
// transform-origin at the focal point) — no re-cropping of the stored file.
export const BG_FITS = ['cover', 'contain', 'fill'];
export const ZOOM_LIMITS = { min: 0.5, max: 3 };

export function clampZoom(z) {
  const n = Number(z);
  if (!Number.isFinite(n)) return 1;
  return Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, n));
}
export const clampPos = (p) => {
  const n = Number(p);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 50;
};
export function defaultBgSettings(width, height) {
  const aspect = width > 0 && height > 0 ? width / height : 4 / 3;
  return { fit: 'cover', zoom: 1, posX: 50, posY: 50, aspect: Math.round(aspect * 1000) / 1000 };
}
export function normalizeBgSettings(s, fallbackAspect = 4 / 3) {
  if (!s || typeof s !== 'object') return defaultBgSettings(fallbackAspect, 1);
  return {
    fit: BG_FITS.includes(s.fit) ? s.fit : 'cover',
    zoom: clampZoom(s.zoom),
    posX: clampPos(s.posX),
    posY: clampPos(s.posY),
    aspect: Number(s.aspect) > 0 ? Number(s.aspect) : fallbackAspect,
  };
}
// Dragging the preview by (dx,dy) px inside a w×h box moves the focal
// point opposite the drag, scaled by zoom (zoomed-in = finer control).
export function dragToPos(settings, dx, dy, boxW, boxH) {
  const s = normalizeBgSettings(settings);
  const zx = Math.max(1, s.zoom); const zy = Math.max(1, s.zoom);
  return {
    ...s,
    posX: clampPos(s.posX - (dx / Math.max(1, boxW)) * 100 / zx),
    posY: clampPos(s.posY - (dy / Math.max(1, boxH)) * 100 / zy),
  };
}
export function pinchZoom(settings, startDistance, currentDistance) {
  const s = normalizeBgSettings(settings);
  if (!(startDistance > 0) || !(currentDistance > 0)) return s;
  return { ...s, zoom: clampZoom(s.zoom * (currentDistance / startDistance)) };
}
// Preview/note box aspect: follow the image aspect, clamped to a sensible
// range so very tall/wide photos still make a usable note.
export function previewAspect(settings) {
  const a = normalizeBgSettings(settings).aspect;
  return Math.min(16 / 9, Math.max(4 / 5, a));
}
export function bgImgStyle(settings) {
  const s = normalizeBgSettings(settings);
  return {
    objectFit: s.fit === 'fill' ? 'fill' : s.fit,
    objectPosition: `${s.posX}% ${s.posY}%`,
    transform: `scale(${s.zoom})`,
    transformOrigin: `${s.posX}% ${s.posY}%`,
  };
}
