// Cloud-sync client for the Quick Note API (server/src). Framework-free and
// dependency-free so it unit-tests under node:test with a fake fetch/storage.
//
// Server endpoints used (verified against server/src/routes + controllers):
//   GET  /api/health
//   POST /api/auth/register   { name?, email, password } -> 201 { user, accessToken, refreshToken, ... }
//   POST /api/auth/login      { email, password }        -> { user, accessToken, refreshToken, ... }
//   POST /api/auth/refresh    { refreshToken }           -> rotated token pair
//   POST /api/auth/logout     Bearer + { refreshToken }  -> { loggedOut: true }
//   POST /api/notes/sync      Bearer + { notes, tombstones? }  (bulk upsert, max 500 each)
//   GET  /api/notes?since=<epochMs>  then ?cursor=<opaque> while meta.hasMore
//        -> { data: [serverNote], tombstones: [{ id, deletedAt }], meta }
//
// `baseUrl` is the API origin (e.g. "https://quick-note-api.example.com"),
// not including "/api". Empty string = same origin.
//
// Honest field mapping: the server accepts ONLY the fields in
// SERVER_NOTE_FIELDS for a synced note (server/src/validation.js
// validateNoteInput with allowSyncFields; anything else is rejected as an
// unknown field). Local-only fields therefore never leave the device:
// inline photos, the lock flag / any lock hash, custom-gallery background
// (bgCustom/bgOverlay/bgSettings), chosen photo/art background ids,
// category/channel and reminders. When a newer server copy wins a merge,
// those local-only fields of the existing local note are preserved.

export const SERVER_NOTE_FIELDS = [
  'id', 'title', 'body', 'tags', 'color', 'theme',
  'pinned', 'archived', 'trashed', 'createdAt', 'updatedAt',
];
export const LOCAL_ONLY_FIELDS = [
  'photos', 'locked', 'lockHash', 'pinHash', 'passwordHash',
  'bgCustom', 'bgOverlay', 'bgSettings', 'bgPhotoId', 'bgArtId',
  'category', 'channel', 'reminderAt', 'reminderDone',
];
// Mirrors server/src/domain/note.js — keep in step if the server lists grow.
const NOTE_COLORS = ['sakura', 'sky', 'mint', 'lemon', 'grape', 'peach', 'ink'];
const NOTE_THEMES = ['sakura', 'ninja', 'magic', 'mecha', 'samurai', 'space',
  'devil-pact', 'twin-shadow', 'yin-yang-dragon', 'gothic-hunter',
  'monarch-domain', 'crimson-samurai',
  'deepak-light', 'lotus-dawn', 'temple-morning', 'peacock-feather', 'ganga-sunrise'];
const BULK_LIMIT = 500; // server cap per POST /api/notes/sync

const KEYS = {
  accessToken: 'quick-note-app:sync:access-token',
  refreshToken: 'quick-note-app:sync:refresh-token',
  cursor: 'quick-note-app:sync:cursor',
};

export class SyncError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'SyncError';
    this.code = code;
    if (status !== undefined) this.status = status;
  }
}

const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);

// Local note -> the exact payload the bulk-sync endpoint accepts.
// Unknown/invalid color or theme fall back (sakura / null) instead of
// failing the whole item server-side; everything local-only is dropped.
export function toServerNote(note) {
  const updatedAt = isFiniteNumber(note?.updatedAt) ? Math.trunc(note.updatedAt)
    : isFiniteNumber(note?.createdAt) ? Math.trunc(note.createdAt) : Date.now();
  return {
    id: String(note?.id ?? ''),
    title: String(note?.title ?? ''),
    body: String(note?.body ?? ''),
    tags: Array.isArray(note?.tags) ? note.tags.map((t) => String(t)) : [],
    color: NOTE_COLORS.includes(note?.color) ? note.color : 'sakura',
    theme: NOTE_THEMES.includes(note?.theme) ? note.theme : null,
    pinned: Boolean(note?.pinned),
    archived: Boolean(note?.archived),
    trashed: Boolean(note?.trashed),
    createdAt: isFiniteNumber(note?.createdAt) ? Math.trunc(note.createdAt) : updatedAt,
    updatedAt,
  };
}

// Server note -> local note shape. `existing` (the local copy, if any)
// contributes its local-only fields so a server win never wipes photos,
// lock state or background choices that only exist on this device.
export function fromServerNote(serverNote, existing) {
  const base = existing && typeof existing === 'object' ? existing : {
    bgCustom: false, bgOverlay: undefined, bgSettings: null,
    bgPhotoId: null, bgArtId: null,
    category: 'Personal', channel: 'Notes',
    reminderAt: null, reminderDone: false, locked: false, photos: [],
  };
  return {
    ...base,
    id: String(serverNote?.id ?? ''),
    title: String(serverNote?.title ?? ''),
    body: String(serverNote?.body ?? ''),
    tags: Array.isArray(serverNote?.tags) ? [...serverNote.tags] : [],
    color: NOTE_COLORS.includes(serverNote?.color) ? serverNote.color : 'sakura',
    theme: NOTE_THEMES.includes(serverNote?.theme) ? serverNote.theme : null,
    pinned: Boolean(serverNote?.pinned),
    archived: Boolean(serverNote?.archived),
    trashed: Boolean(serverNote?.trashed),
    createdAt: isFiniteNumber(serverNote?.createdAt) ? serverNote.createdAt : 0,
    updatedAt: isFiniteNumber(serverNote?.updatedAt) ? serverNote.updatedAt : 0,
  };
}

// Merge remote (server) notes + tombstones into local notes by id.
// Newer updatedAt wins; ties keep the local copy (identical stamp = same
// edit already applied). A tombstone removes the local note only when the
// deletion is at least as new as the local edit, so a genuinely newer
// offline edit is not silently destroyed.
export function mergeNotes(localNotes, remoteNotes, tombstones = []) {
  const byId = new Map();
  for (const n of localNotes || []) if (n && n.id) byId.set(n.id, n);
  for (const remote of remoteNotes || []) {
    if (!remote || !remote.id) continue;
    const local = byId.get(remote.id);
    if (!local || (remote.updatedAt ?? 0) > (local.updatedAt ?? 0)) {
      byId.set(remote.id, fromServerNote(remote, local));
    }
  }
  for (const t of tombstones || []) {
    if (!t || !t.id) continue;
    const local = byId.get(t.id);
    if (local && isFiniteNumber(t.deletedAt) && t.deletedAt >= (local.updatedAt ?? 0)) {
      byId.delete(t.id);
    }
  }
  return [...byId.values()];
}

function defaultStorage() {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
  } catch { /* access can throw in some browser contexts */ }
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

export function createSyncClient({ baseUrl = '', fetchImpl, storage } = {}) {
  const origin = String(baseUrl || '').replace(/\/+$/, '').replace(/\/api$/, '');
  const doFetch = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  const store = storage || defaultStorage();

  // state: idle | syncing | ok | offline | error | unauthenticated
  const status = {
    state: store.getItem(KEYS.accessToken) ? 'idle' : 'unauthenticated',
    authenticated: Boolean(store.getItem(KEYS.accessToken)),
    user: null,
    lastSyncAt: null,
    lastError: null,
  };

  const setError = (err) => {
    status.state = err.code === 'OFFLINE' ? 'offline'
      : err.status === 401 ? 'unauthenticated' : 'error';
    status.lastError = { code: err.code, message: err.message, ...(err.status ? { status: err.status } : {}) };
  };

  function saveTokens(data) {
    if (data?.accessToken) store.setItem(KEYS.accessToken, data.accessToken);
    if (data?.refreshToken) store.setItem(KEYS.refreshToken, data.refreshToken);
    if (data?.user) status.user = data.user;
    status.authenticated = Boolean(store.getItem(KEYS.accessToken));
  }
  function clearTokens() {
    store.removeItem(KEYS.accessToken);
    store.removeItem(KEYS.refreshToken);
    status.authenticated = false;
    status.user = null;
  }

  async function rawRequest(path, { method = 'GET', body, auth = true } = {}) {
    if (!doFetch) throw new SyncError('OFFLINE', 'No fetch implementation available.');
    const headers = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const token = auth ? store.getItem(KEYS.accessToken) : null;
    if (token) headers.authorization = `Bearer ${token}`;
    let res;
    try {
      res = await doFetch(`${origin}${path}`, {
        method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      // Network failure / offline. Never include the token or payload here.
      throw new SyncError('OFFLINE', 'Could not reach the sync server. Check your connection.');
    }
    let data = null;
    try { data = await res.json(); } catch { /* empty/non-JSON body */ }
    if (!res.ok) {
      const e = data?.error || {};
      throw new SyncError(e.code || 'HTTP_ERROR', e.message || `Request failed (${res.status}).`, res.status);
    }
    return data;
  }

  // Authenticated request with one refresh-and-retry on 401 (the server
  // rotates refresh tokens; a failed refresh means log in again).
  async function request(path, opts = {}) {
    try {
      return await rawRequest(path, opts);
    } catch (err) {
      const refreshToken = store.getItem(KEYS.refreshToken);
      if (err.status !== 401 || opts.auth === false || !refreshToken || path === '/api/auth/refresh') {
        if (err.status === 401 && opts.auth !== false) clearTokens();
        throw err;
      }
      try {
        saveTokens(await rawRequest('/api/auth/refresh', {
          method: 'POST', auth: false, body: { refreshToken },
        }));
      } catch (refreshErr) {
        clearTokens();
        throw refreshErr;
      }
      return rawRequest(path, opts);
    }
  }

  async function authCall(path, body) {
    try {
      const data = await rawRequest(path, { method: 'POST', auth: false, body });
      saveTokens(data);
      status.state = 'idle';
      status.lastError = null;
      return { user: data?.user ?? null };
    } catch (err) { setError(err); throw err; }
  }

  const client = {
    get status() { return { ...status }; },
    getStatus() { return { ...status }; },
    isAuthenticated() { return Boolean(store.getItem(KEYS.accessToken)); },

    async health() {
      try {
        const data = await rawRequest('/api/health', { auth: false });
        if (status.state === 'offline' || status.state === 'error') status.state = 'idle';
        status.lastError = null;
        return data;
      } catch (err) { setError(err); throw err; }
    },

    // register(email, password, name?) — name is optional on the server.
    register(email, password, name) {
      const body = { email, password };
      if (name) body.name = name;
      return authCall('/api/auth/register', body);
    },
    login(email, password) {
      return authCall('/api/auth/login', { email, password });
    },

    // Local tokens are always cleared, even if the server is unreachable;
    // `serverAcknowledged` says whether the server confirmed revocation.
    async logout() {
      const refreshToken = store.getItem(KEYS.refreshToken);
      let serverAcknowledged = false;
      try {
        if (store.getItem(KEYS.accessToken)) {
          await rawRequest('/api/auth/logout', {
            method: 'POST', body: refreshToken ? { refreshToken } : {},
          });
          serverAcknowledged = true;
        }
      } catch { /* offline/expired: local logout still stands */ }
      clearTokens();
      store.removeItem(KEYS.cursor);
      status.state = 'unauthenticated';
      status.lastError = null;
      return { loggedOut: true, serverAcknowledged };
    },

    // Bulk upsert via POST /api/notes/sync (chunked at the server's 500 cap).
    // Optional tombstones: [{ id, deletedAt }] for permanent deletions.
    // Returns the server's per-item results verbatim (created/updated/
    // conflict+server note/error) — conflicts are data, not exceptions.
    async pushNotes(notes, tombstones = []) {
      const items = (notes || []).map(toServerNote);
      const tombs = (tombstones || [])
        .filter((t) => t && t.id && isFiniteNumber(t.deletedAt))
        .map((t) => ({ id: String(t.id), deletedAt: Math.trunc(t.deletedAt) }));
      status.state = 'syncing';
      try {
        const results = []; const tombstoneResults = []; let serverTime = null;
        const chunks = Math.max(1, Math.ceil(Math.max(items.length, tombs.length) / BULK_LIMIT));
        for (let i = 0; i < chunks; i += 1) {
          const data = await request('/api/notes/sync', {
            method: 'POST',
            body: {
              notes: items.slice(i * BULK_LIMIT, (i + 1) * BULK_LIMIT),
              ...(tombs.length ? { tombstones: tombs.slice(i * BULK_LIMIT, (i + 1) * BULK_LIMIT) } : {}),
            },
          });
          results.push(...(data?.results || []));
          tombstoneResults.push(...(data?.tombstoneResults || []));
          serverTime = data?.serverTime ?? serverTime;
        }
        status.state = 'ok';
        status.lastError = null;
        return { results, tombstoneResults, serverTime };
      } catch (err) { setError(err); throw err; }
    },

    // Delta pull, following meta.nextCursor while meta.hasMore.
    // `cursor`: null/undefined -> since=0 (full pull); a number -> since=<ms>;
    // a string -> an opaque server cursor from a previous page.
    // Returns notes mapped to the local shape plus raw tombstones and the
    // watermark to pass next time (`nextSince`, epoch ms or null).
    async pullSince(cursor) {
      status.state = 'syncing';
      try {
        const pulled = await pullRaw(cursor);
        status.state = 'ok';
        status.lastError = null;
        return {
          notes: pulled.notes.map((n) => fromServerNote(n)),
          tombstones: pulled.tombstones,
          nextSince: pulled.nextSince,
          serverTime: pulled.serverTime,
        };
      } catch (err) { setError(err); throw err; }
    },

    // Push local notes, then pull everything changed since the stored
    // watermark, and merge (newer updatedAt wins, tombstones respected).
    // Returns the merged notes for the caller to persist — this client
    // never writes the notebook itself. On failure it throws and
    // status.state is 'offline'/'error'/'unauthenticated'; local notes
    // are untouched, so the caller simply keeps working offline.
    async syncNow(localNotes, { tombstones = [], since } = {}) {
      status.state = 'syncing';
      try {
        const pushed = await client.pushNotes(localNotes || [], tombstones);
        // Server copies from push results (created/updated/conflict) are
        // authoritative stamps even if the delta pull below would not
        // re-return them (e.g. an old offline note created server-side
        // with its original updatedAt, below the watermark).
        const pushNotesBack = [];
        const pushTombstones = [];
        for (const r of pushed.results) {
          if (r?.note) pushNotesBack.push(r.note);
          else if (r?.status === 'conflict' && isFiniteNumber(r.deletedAt)) {
            pushTombstones.push({ id: r.id, deletedAt: r.deletedAt });
          }
        }
        let merged = mergeNotes(localNotes || [], pushNotesBack, pushTombstones);

        const stored = store.getItem(KEYS.cursor);
        const start = since !== undefined ? since
          : stored !== null && stored !== '' ? Number(stored) : 0;
        const pulled = await pullRaw(Number.isFinite(start) ? start : 0);
        merged = mergeNotes(merged, pulled.notes, pulled.tombstones);

        if (isFiniteNumber(pulled.nextSince)) {
          // Watermark guard: `since` is strict (>), so store one ms early
          // and let the idempotent merge re-apply the last stamp's entries
          // rather than risk skipping a same-millisecond change.
          store.setItem(KEYS.cursor, String(Math.max(0, pulled.nextSince - 1)));
        }
        status.state = 'ok';
        status.lastError = null;
        status.lastSyncAt = Date.now();
        return {
          notes: merged,
          pushed: pushed.results,
          tombstoneResults: pushed.tombstoneResults,
          pulledCount: pulled.notes.length,
          tombstones: pulled.tombstones,
          nextSince: pulled.nextSince,
          serverTime: pulled.serverTime ?? pushed.serverTime,
        };
      } catch (err) { setError(err); throw err; }
    },
  };

  async function pullRaw(cursor) {
    const notes = []; const tombstones = [];
    let serverTime = null; let nextSince = null;
    let query = typeof cursor === 'string' && cursor
      ? `cursor=${encodeURIComponent(cursor)}`
      : `since=${isFiniteNumber(cursor) ? Math.trunc(cursor) : 0}`;
    for (;;) {
      const data = await request(`/api/notes?${query}`);
      notes.push(...(data?.data || []));
      tombstones.push(...(data?.tombstones || []));
      serverTime = data?.meta?.serverTime ?? serverTime;
      if (data?.meta?.hasMore && data.meta.nextCursor) {
        query = `cursor=${encodeURIComponent(data.meta.nextCursor)}`;
        continue;
      }
      nextSince = data?.meta?.nextSince ?? null;
      break;
    }
    return { notes, tombstones, nextSince, serverTime };
  }

  return client;
}
