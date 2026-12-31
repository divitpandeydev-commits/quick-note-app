// Data-integrity guards (DB review): tombstone recording for notes that
// never reached the server, resurrection guard on bulk sync + create, and
// the refresh-rotation claim. In-memory repository, like the rest of the
// suite; the Mongo repository mirrors the same contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, registerUser } from './helpers.js';

test('bulk-sync tombstone for an unknown note is recorded and blocks resurrection', async () => {
  const { base, close } = await startServer();
  try {
    const user = await registerUser(base);
    const deletedAt = Date.now() - 1000;
    const sync = await api(base, 'POST', '/api/notes/sync', {
      token: user.token,
      body: { notes: [], tombstones: [{ id: 'n-ghost', deletedAt }] },
    });
    assert.equal(sync.status, 200);
    assert.equal(sync.json.tombstoneResults[0].status, 'already-deleted');

    // Delta pull now propagates the deletion to other devices.
    const delta = await api(base, 'GET', '/api/notes?since=0', { token: user.token });
    assert.ok(delta.json.tombstones.some((t) => t.id === 'n-ghost'));

    // A stale copy edited before the deletion must not resurrect the note.
    const stale = await api(base, 'POST', '/api/notes/sync', {
      token: user.token,
      body: {
        notes: [{
          id: 'n-ghost', title: 'stale', body: 'old copy',
          createdAt: deletedAt - 5000, updatedAt: deletedAt - 5000,
        }],
      },
    });
    assert.equal(stale.json.results[0].status, 'conflict');
    const list = await api(base, 'GET', '/api/notes', { token: user.token });
    assert.equal(list.json.data.length, 0);
  } finally { await close(); }
});

test('create with an id deleted after the client copy returns NOTE_DELETED', async () => {
  const { base, close } = await startServer();
  try {
    const user = await registerUser(base);
    const created = await api(base, 'POST', '/api/notes', {
      token: user.token, body: { id: 'n-del', title: 'bye', body: 'x' },
    });
    assert.equal(created.status, 201);
    await api(base, 'DELETE', '/api/notes/n-del', { token: user.token });
    const gone = await api(base, 'DELETE', '/api/notes/n-del/permanent', { token: user.token });
    assert.equal(gone.status, 200);

    const staleCreate = await api(base, 'POST', '/api/notes', {
      token: user.token,
      body: { id: 'n-del', title: 'stale', body: 'x', clientUpdatedAt: Date.now() - 60_000 },
    });
    assert.equal(staleCreate.status, 409);
    assert.equal(staleCreate.json.error.code, 'NOTE_DELETED');

    // A genuinely fresh create with the same id (newer than the tombstone)
    // is still allowed.
    const fresh = await api(base, 'POST', '/api/notes', {
      token: user.token, body: { id: 'n-del', title: 'new note', body: 'y' },
    });
    assert.equal(fresh.status, 201);
  } finally { await close(); }
});

test('concurrent refresh rotation: exactly one succeeds', async () => {
  const { base, close } = await startServer();
  try {
    const user = await registerUser(base);
    const rotate = () => api(base, 'POST', '/api/auth/refresh', {
      body: { refreshToken: user.refreshToken },
    });
    const [a, b] = await Promise.all([rotate(), rotate()]);
    assert.deepEqual([a.status, b.status].sort(), [200, 401]);
  } finally { await close(); }
});
