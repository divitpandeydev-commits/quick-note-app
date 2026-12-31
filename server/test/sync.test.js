import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, registerUser, makeNote } from './helpers.js';

let s, u;
before(async () => { s = await startServer(); u = await registerUser(s.base); });
after(() => s.close());

test('delta sync returns only changes after `since`, incl. trashed notes and tombstones', async () => {
  const a = await registerUser(s.base);
  const n1 = (await makeNote(s.base, a.token, { title: 'One' })).json.note;
  const checkpoint = Date.now();
  await new Promise((r) => setTimeout(r, 5));
  const n2 = (await makeNote(s.base, a.token, { title: 'Two' })).json.note;
  await api(s.base, 'DELETE', `/api/notes/${n1.id}`, { token: a.token }); // trash = changed note
  const delta = (await api(s.base, 'GET', `/api/notes?since=${new Date(checkpoint).toISOString()}`, { token: a.token })).json;
  const ids = delta.data.map((n) => n.id).sort();
  assert.deepEqual(ids, [n1.id, n2.id].sort());
  assert.equal(delta.data.find((n) => n.id === n1.id).trashed, true);
  assert.equal(delta.meta.hasMore, false);
  // Nothing new after serverTime.
  const empty = (await api(s.base, 'GET', `/api/notes?since=${delta.meta.serverTime + 1000}`, { token: a.token })).json;
  assert.equal(empty.data.length, 0); assert.equal(empty.tombstones.length, 0);
});

test('LWW: stale clientUpdatedAt gets 409 + server copy; fresh edit wins', async () => {
  const n = (await makeNote(s.base, u.token, { title: 'v1' })).json.note;
  const edited = await api(s.base, 'PATCH', `/api/notes/${n.id}`, {
    token: u.token, body: { title: 'v2 (device A)', clientUpdatedAt: n.updatedAt + 1000 },
  });
  assert.equal(edited.status, 200);
  const stale = await api(s.base, 'PATCH', `/api/notes/${n.id}`, {
    token: u.token, body: { title: 'v2 (device B, older)', clientUpdatedAt: n.updatedAt + 500 },
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.json.error.code, 'VERSION_CONFLICT');
  assert.equal(stale.json.error.details.serverNote.title, 'v2 (device A)');
  const fresh = await api(s.base, 'PATCH', `/api/notes/${n.id}`, {
    token: u.token, body: { title: 'v3', clientUpdatedAt: Date.now() + 60_000 },
  });
  assert.equal(fresh.status, 200); assert.equal(fresh.json.note.title, 'v3');
  // baseVersion optimistic check
  const wrongBase = await api(s.base, 'PATCH', `/api/notes/${n.id}`, {
    token: u.token, body: { title: 'v4', baseVersion: 1 },
  });
  assert.equal(wrongBase.status, 409);
});

test('bulk sync: create + update + conflict + invalid item reported per-item', async () => {
  const a = await registerUser(s.base);
  const now = Date.now();
  const local = [
    { id: 'n-local-1', title: 'Offline one', body: 'a', tags: ['x'], color: 'mint', pinned: false, archived: false, trashed: false, createdAt: now - 5000, updatedAt: now - 4000 },
    { id: 'n-local-2', title: 'Offline two', body: 'b', tags: [], color: 'sky', pinned: true, archived: false, trashed: false, createdAt: now - 3000, updatedAt: now - 2000 },
    { id: 'n-bad', title: 'Bad colour', body: '', color: 'neon', createdAt: now, updatedAt: now },
  ];
  const first = await api(s.base, 'POST', '/api/notes/sync', { token: a.token, body: { notes: local } });
  assert.equal(first.status, 200);
  assert.deepEqual(first.json.results.map((r) => r.status), ['created', 'created', 'error']);
  assert.equal(first.json.results[0].note.createdAt, now - 5000); // client timestamps preserved
  // Server-side edit, then re-sync the stale local copy -> conflict with server copy.
  await api(s.base, 'PATCH', '/api/notes/n-local-1', { token: a.token, body: { title: 'Edited on server' } });
  const second = await api(s.base, 'POST', '/api/notes/sync', { token: a.token, body: { notes: local } });
  assert.equal(second.json.results[0].status, 'conflict');
  assert.equal(second.json.results[0].note.title, 'Edited on server');
  // Newer local edit wins.
  const newer = [{ ...local[0], title: 'Edited offline later', updatedAt: Date.now() + 1000 }];
  const third = await api(s.base, 'POST', '/api/notes/sync', { token: a.token, body: { notes: newer } });
  assert.equal(third.json.results[0].status, 'updated');
  assert.equal(third.json.results[0].note.title, 'Edited offline later');
});

test('bulk sync tombstones delete, and lose to a newer server edit', async () => {
  const a = await registerUser(s.base);
  const n = (await makeNote(s.base, a.token, { title: 'To delete' })).json.note;
  const stale = await api(s.base, 'POST', '/api/notes/sync', {
    token: a.token, body: { notes: [], tombstones: [{ id: n.id, deletedAt: n.updatedAt - 1000 }] },
  });
  assert.equal(stale.json.tombstoneResults[0].status, 'conflict');
  const ok = await api(s.base, 'POST', '/api/notes/sync', {
    token: a.token, body: { notes: [], tombstones: [{ id: n.id, deletedAt: Date.now() + 1000 }] },
  });
  assert.equal(ok.json.tombstoneResults[0].status, 'deleted');
  assert.equal((await api(s.base, 'GET', `/api/notes/${n.id}`, { token: a.token })).status, 404);
  const again = await api(s.base, 'POST', '/api/notes/sync', {
    token: a.token, body: { tombstones: [{ id: n.id, deletedAt: Date.now() }] },
  });
  assert.equal(again.json.tombstoneResults[0].status, 'already-deleted');
});

test('delta paging: same-timestamp notes are never skipped (composite cursor, G5)', async () => {
  const a = await registerUser(s.base);
  const T = Date.now() - 100_000;
  const local = [1, 2, 3, 4, 5].map((i) => ({
    id: `c-same-${i}`, title: `Same ${i}`, body: '', createdAt: T, updatedAt: T,
  }));
  const pushed = await api(s.base, 'POST', '/api/notes/sync', { token: a.token, body: { notes: local } });
  assert.deepEqual(pushed.json.results.map((r) => r.status), Array(5).fill('created'));
  // Page through with limit=2 following nextCursor: all 5, exactly once.
  const seen = []; let page = (await api(s.base, 'GET', `/api/notes?since=${T - 1}&limit=2`, { token: a.token })).json;
  for (let guard = 0; guard < 10; guard += 1) {
    seen.push(...page.data.map((n) => n.id));
    if (!page.meta.hasMore) break;
    assert.ok(page.meta.nextCursor, 'hasMore implies a nextCursor');
    assert.equal(page.meta.nextSince, null, 'no bare-timestamp paging while hasMore');
    page = (await api(s.base, 'GET', `/api/notes?cursor=${encodeURIComponent(page.meta.nextCursor)}&limit=2`, { token: a.token })).json;
  }
  assert.deepEqual(seen.sort(), local.map((n) => n.id).sort());
  assert.equal(page.meta.hasMore, false); assert.equal(page.meta.nextCursor, null);
});

test('delta paging: notes and tombstones page as one merged stream', async () => {
  const a = await registerUser(s.base);
  const T = Date.now() - 100_000;
  await api(s.base, 'POST', '/api/notes/sync', {
    token: a.token,
    body: { notes: [1, 2].map((i) => ({ id: `c-mix-${i}`, title: `Mix ${i}`, body: '', createdAt: T, updatedAt: T })) },
  });
  const gone = (await makeNote(s.base, a.token, { title: 'Gone' })).json.note;
  await api(s.base, 'DELETE', `/api/notes/${gone.id}`, { token: a.token });
  await api(s.base, 'DELETE', `/api/notes/${gone.id}/permanent`, { token: a.token });
  const seenNotes = []; const seenTombs = [];
  let page = (await api(s.base, 'GET', `/api/notes?since=${T - 1}&limit=1`, { token: a.token })).json;
  for (let guard = 0; guard < 10; guard += 1) {
    seenNotes.push(...page.data.map((n) => n.id));
    seenTombs.push(...page.tombstones.map((t) => t.id));
    assert.ok(page.data.length + page.tombstones.length <= 1, 'limit applies to the merged stream');
    if (!page.meta.hasMore) break;
    page = (await api(s.base, 'GET', `/api/notes?cursor=${encodeURIComponent(page.meta.nextCursor)}&limit=1`, { token: a.token })).json;
  }
  assert.deepEqual(seenNotes.sort(), ['c-mix-1', 'c-mix-2']);
  assert.deepEqual(seenTombs, [gone.id]);
});

test('delta cursor validation: garbage cursor and since+cursor are 400s', async () => {
  const a = await registerUser(s.base);
  const bad = await api(s.base, 'GET', '/api/notes?cursor=not-a-cursor', { token: a.token });
  assert.equal(bad.status, 400); assert.equal(bad.json.error.details.field, 'cursor');
  const forged = Buffer.from(JSON.stringify({ v: 1, t: -5, k: 'x', i: 'a' })).toString('base64url');
  assert.equal((await api(s.base, 'GET', `/api/notes?cursor=${forged}`, { token: a.token })).status, 400);
  const both = await api(s.base, 'GET', `/api/notes?since=0&cursor=${forged}`, { token: a.token });
  assert.equal(both.status, 400);
});
