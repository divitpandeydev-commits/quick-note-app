import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyncClient, toServerNote, mergeNotes, SERVER_NOTE_FIELDS } from './sync.js';

const BASE = 'https://api.example.test';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

// handler(url, { method, headers, body }) -> { status?, json } or throws.
function fakeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    const call = {
      url, method: opts.method || 'GET', headers: opts.headers || {},
      body: opts.body ? JSON.parse(opts.body) : undefined,
    };
    calls.push(call);
    const { status = 200, json = {} } = await handler(call);
    return { ok: status >= 200 && status < 300, status, json: async () => json };
  };
  return { fetchImpl, calls };
}

const TOKENS = {
  user: { id: 'u1', name: 'Divit', email: 'd@example.com', createdAt: 1 },
  accessToken: 'access-123', refreshToken: 'refresh-456',
  tokenType: 'Bearer', expiresIn: 900,
};
const localNote = (over = {}) => ({
  id: 'n-1', title: 'Local', body: 'hello', tags: ['x'], color: 'mint',
  theme: 'ninja', pinned: false, archived: false, trashed: false,
  createdAt: 1000, updatedAt: 2000, ...over,
});
const serverNote = (over = {}) => ({
  id: 'n-1', title: 'Server', body: 'from server', tags: [], color: 'sky',
  theme: null, pinned: true, archived: false, trashed: false,
  createdAt: 1000, updatedAt: 3000, version: 2, wordCount: 2, ...over,
});

test('login posts to /api/auth/login and stores tokens via injected storage', async () => {
  const storage = fakeStorage();
  const { fetchImpl, calls } = fakeFetch(() => ({ json: TOKENS }));
  const client = createSyncClient({ baseUrl: `${BASE}/`, fetchImpl, storage });
  assert.equal(client.status.state, 'unauthenticated');

  const { user } = await client.login('d@example.com', 'password-123');
  assert.equal(calls[0].url, `${BASE}/api/auth/login`);
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body, { email: 'd@example.com', password: 'password-123' });
  assert.equal(user.email, 'd@example.com');
  assert.equal(client.isAuthenticated(), true);
  assert.equal(client.status.state, 'idle');
  assert.ok([...storage.map.values()].includes('access-123'));
  // Tokens never surface in status or the login result.
  assert.ok(!JSON.stringify(client.status).includes('access-123'));
  assert.ok(!JSON.stringify(user).includes('refresh-456'));
});

test('register and health hit their exact endpoints', async () => {
  const { fetchImpl, calls } = fakeFetch((c) => (c.url.endsWith('/api/health')
    ? { json: { status: 'ok', service: 'quick-note-app-server', serverTime: 5 } }
    : { status: 201, json: TOKENS }));
  const client = createSyncClient({ baseUrl: BASE, fetchImpl, storage: fakeStorage() });
  assert.equal((await client.health()).status, 'ok');
  await client.register('d@example.com', 'password-123', 'Divit');
  assert.equal(calls[0].url, `${BASE}/api/health`);
  assert.equal(calls[1].url, `${BASE}/api/auth/register`);
  assert.deepEqual(calls[1].body, { email: 'd@example.com', password: 'password-123', name: 'Divit' });
  assert.equal(client.isAuthenticated(), true);
});

test('push payload strips photos, lock hashes, custom bg and other local-only fields', async () => {
  const storage = fakeStorage({ 'quick-note-app:sync:access-token': 'access-123' });
  const { fetchImpl, calls } = fakeFetch(() => ({
    json: { results: [{ id: 'n-1', status: 'created', note: serverNote() }], tombstoneResults: [], serverTime: 9 },
  }));
  const client = createSyncClient({ baseUrl: BASE, fetchImpl, storage });
  const note = localNote({
    photos: [{ src: 'data:image/png;base64,SECRET', caption: 'mine' }],
    locked: true, lockHash: 'hash-1', pinHash: 'hash-2',
    bgCustom: true, bgOverlay: 0.5, bgSettings: { zoom: 2 },
    bgPhotoId: 'photo-1', bgArtId: 'art-1',
    category: 'Work', channel: 'Ideas', reminderAt: 9999, reminderDone: false,
  });
  const { results } = await client.pushNotes([note]);
  assert.equal(results[0].status, 'created');
  assert.equal(calls[0].url, `${BASE}/api/notes/sync`);
  assert.equal(calls[0].headers.authorization, 'Bearer access-123');
  const sent = calls[0].body.notes[0];
  assert.deepEqual(Object.keys(sent).sort(), [...SERVER_NOTE_FIELDS].sort());
  assert.ok(!JSON.stringify(calls[0].body).includes('SECRET'));
  assert.ok(!JSON.stringify(calls[0].body).includes('hash-1'));
  assert.equal(sent.theme, 'ninja');
  assert.equal(client.status.state, 'ok');
  // Invalid server-side enum values fall back instead of failing the item.
  assert.equal(toServerNote(localNote({ color: 'neon', theme: 'nope' })).color, 'sakura');
  assert.equal(toServerNote(localNote({ color: 'neon', theme: 'nope' })).theme, null);
});

test('pullSince follows nextCursor paging and maps server notes to local shape', async () => {
  const storage = fakeStorage({ 'quick-note-app:sync:access-token': 'access-123' });
  const { fetchImpl, calls } = fakeFetch((c) => (c.url.includes('cursor=')
    ? { json: { data: [serverNote({ id: 'n-2', title: 'Two' })], tombstones: [], meta: { hasMore: false, nextCursor: null, nextSince: 4000, serverTime: 10 } } }
    : { json: { data: [serverNote()], tombstones: [{ id: 'n-9', deletedAt: 3500 }], meta: { hasMore: true, nextCursor: 'cur-1', nextSince: null, serverTime: 10 } } }));
  const client = createSyncClient({ baseUrl: BASE, fetchImpl, storage });
  const pulled = await client.pullSince(0);
  assert.equal(calls[0].url, `${BASE}/api/notes?since=0`);
  assert.equal(calls[1].url, `${BASE}/api/notes?cursor=cur-1`);
  assert.deepEqual(pulled.notes.map((n) => n.id), ['n-1', 'n-2']);
  assert.deepEqual(pulled.tombstones, [{ id: 'n-9', deletedAt: 3500 }]);
  assert.equal(pulled.nextSince, 4000);
  // Mapped notes carry local defaults, never server-only version/wordCount.
  assert.deepEqual(pulled.notes[0].photos, []);
  assert.equal(pulled.notes[0].locked, false);
  assert.equal('version' in pulled.notes[0], false);
});

test('merge: newer wins per id, tombstones respected, local-only fields preserved', () => {
  const local = [
    localNote({ photos: [{ src: 'data:image/png;base64,x', caption: '' }], bgCustom: true, locked: true }),
    localNote({ id: 'n-2', title: 'Local newer', updatedAt: 5000 }),
    localNote({ id: 'n-3', title: 'Deleted elsewhere', updatedAt: 2000 }),
    localNote({ id: 'n-4', title: 'Edited after delete', updatedAt: 9000 }),
  ];
  const remote = [
    serverNote(), // n-1 updatedAt 3000 > local 2000: server wins
    serverNote({ id: 'n-2', title: 'Server older', updatedAt: 4000 }),
    serverNote({ id: 'n-5', title: 'Only on server', updatedAt: 1000 }),
  ];
  const merged = mergeNotes(local, remote, [
    { id: 'n-3', deletedAt: 6000 },
    { id: 'n-4', deletedAt: 6000 }, // older than local edit: note survives
  ]);
  const byId = Object.fromEntries(merged.map((n) => [n.id, n]));
  assert.equal(byId['n-1'].title, 'Server');
  assert.equal(byId['n-1'].photos.length, 1); // local-only fields survive a server win
  assert.equal(byId['n-1'].bgCustom, true);
  assert.equal(byId['n-1'].locked, true);
  assert.equal(byId['n-2'].title, 'Local newer');
  assert.equal(byId['n-3'], undefined);
  assert.equal(byId['n-4'].title, 'Edited after delete');
  assert.equal(byId['n-5'].title, 'Only on server');
});

test('syncNow pushes, pulls and returns merged notes with a stored watermark', async () => {
  const storage = fakeStorage({ 'quick-note-app:sync:access-token': 'access-123' });
  const { fetchImpl, calls } = fakeFetch((c) => {
    if (c.url.endsWith('/api/notes/sync')) {
      return { json: { results: [{ id: 'n-1', status: 'conflict', note: serverNote() }], tombstoneResults: [], serverTime: 10 } };
    }
    return { json: { data: [serverNote({ id: 'n-2', title: 'Pulled', updatedAt: 3200 })], tombstones: [], meta: { hasMore: false, nextCursor: null, nextSince: 3200, serverTime: 10 } } };
  });
  const client = createSyncClient({ baseUrl: BASE, fetchImpl, storage });
  const out = await client.syncNow([localNote()]);
  assert.deepEqual(calls.map((c) => `${c.method} ${c.url}`), [
    `POST ${BASE}/api/notes/sync`,
    `GET ${BASE}/api/notes?since=0`,
  ]);
  const byId = Object.fromEntries(out.notes.map((n) => [n.id, n]));
  assert.equal(byId['n-1'].title, 'Server'); // conflict copy applied
  assert.equal(byId['n-2'].title, 'Pulled');
  assert.equal(out.nextSince, 3200);
  assert.equal(storage.map.get('quick-note-app:sync:cursor'), '3199'); // watermark-1 guard
  assert.equal(client.status.state, 'ok');
  assert.ok(client.status.lastSyncAt > 0);
});

test('offline failure sets status offline and leaves local notes untouched', async () => {
  const storage = fakeStorage({ 'quick-note-app:sync:access-token': 'access-123' });
  const { fetchImpl } = fakeFetch(() => { throw new TypeError('fetch failed'); });
  const client = createSyncClient({ baseUrl: BASE, fetchImpl, storage });
  const local = [localNote()];
  await assert.rejects(() => client.syncNow(local), (err) => err.code === 'OFFLINE');
  assert.equal(client.status.state, 'offline');
  assert.equal(client.status.lastError.code, 'OFFLINE');
  assert.deepEqual(local, [localNote()]);
  await assert.rejects(() => client.health(), (err) => err.code === 'OFFLINE');
  assert.equal(client.status.state, 'offline');
});

test('401 triggers one refresh-and-retry; bad login maps the server error', async () => {
  const storage = fakeStorage({
    'quick-note-app:sync:access-token': 'stale',
    'quick-note-app:sync:refresh-token': 'refresh-456',
  });
  let syncAttempts = 0;
  const { fetchImpl, calls } = fakeFetch((c) => {
    if (c.url.endsWith('/api/auth/refresh')) {
      assert.deepEqual(c.body, { refreshToken: 'refresh-456' });
      return { json: { ...TOKENS, accessToken: 'fresh', refreshToken: 'refresh-789' } };
    }
    syncAttempts += 1;
    if (syncAttempts === 1) return { status: 401, json: { error: { code: 'UNAUTHORIZED', message: 'Invalid or expired access token.' } } };
    assert.equal(c.headers.authorization, 'Bearer fresh');
    return { json: { results: [], tombstoneResults: [], serverTime: 1 } };
  });
  const client = createSyncClient({ baseUrl: BASE, fetchImpl, storage });
  await client.pushNotes([localNote()]);
  assert.equal(syncAttempts, 2);
  assert.equal(storage.map.get('quick-note-app:sync:access-token'), 'fresh');
  assert.equal(calls.filter((c) => c.url.endsWith('/api/auth/refresh')).length, 1);

  const bad = fakeFetch(() => ({ status: 401, json: { error: { code: 'UNAUTHORIZED', message: 'Invalid email or password.' } } }));
  const client2 = createSyncClient({ baseUrl: BASE, fetchImpl: bad.fetchImpl, storage: fakeStorage() });
  await assert.rejects(() => client2.login('d@example.com', 'wrong-password'),
    (err) => err.code === 'UNAUTHORIZED' && err.status === 401);
  assert.equal(client2.status.state, 'unauthenticated');
  assert.equal(client2.isAuthenticated(), false);
});

test('logout revokes server-side when possible and always clears local tokens', async () => {
  const storage = fakeStorage({
    'quick-note-app:sync:access-token': 'access-123',
    'quick-note-app:sync:refresh-token': 'refresh-456',
    'quick-note-app:sync:cursor': '3199',
  });
  const { fetchImpl, calls } = fakeFetch(() => ({ json: { loggedOut: true } }));
  const client = createSyncClient({ baseUrl: BASE, fetchImpl, storage });
  assert.deepEqual(await client.logout(), { loggedOut: true, serverAcknowledged: true });
  assert.equal(calls[0].url, `${BASE}/api/auth/logout`);
  assert.deepEqual(calls[0].body, { refreshToken: 'refresh-456' });
  assert.equal(storage.map.size, 0);
  assert.equal(client.status.state, 'unauthenticated');

  // Offline logout still clears everything locally.
  const storage2 = fakeStorage({ 'quick-note-app:sync:access-token': 'access-123' });
  const offline = fakeFetch(() => { throw new TypeError('fetch failed'); });
  const client2 = createSyncClient({ baseUrl: BASE, fetchImpl: offline.fetchImpl, storage: storage2 });
  assert.deepEqual(await client2.logout(), { loggedOut: true, serverAcknowledged: false });
  assert.equal(storage2.map.size, 0);
});
