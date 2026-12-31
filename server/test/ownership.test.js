import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, registerUser, makeNote } from './helpers.js';

let s, alice, bob, noteId;
before(async () => {
  s = await startServer();
  alice = await registerUser(s.base); bob = await registerUser(s.base);
  noteId = (await makeNote(s.base, alice.token, { title: 'Alice private', tags: ['secret-tag'] })).json.note.id;
});
after(() => s.close());

test("another user gets 404 (never 403) for read/update/pin/archive/trash/restore/permanent", async () => {
  const attempts = [
    ['GET', `/api/notes/${noteId}`],
    ['PATCH', `/api/notes/${noteId}`, { title: 'hacked' }],
    ['POST', `/api/notes/${noteId}/pin`, {}],
    ['POST', `/api/notes/${noteId}/archive`, {}],
    ['POST', `/api/notes/${noteId}/restore`, {}],
    ['DELETE', `/api/notes/${noteId}`],
    ['DELETE', `/api/notes/${noteId}/permanent`],
  ];
  for (const [method, path, body] of attempts) {
    const r = await api(s.base, method, path, { token: bob.token, body });
    assert.equal(r.status, 404, `${method} ${path}`);
    assert.equal(JSON.stringify(r.json).includes('Alice private'), false);
  }
  // Alice's note is untouched.
  const mine = await api(s.base, 'GET', `/api/notes/${noteId}`, { token: alice.token });
  assert.equal(mine.json.note.title, 'Alice private'); assert.equal(mine.json.note.trashed, false);
});

test("lists, search, tags and delta sync never include another user's notes", async () => {
  for (const path of ['/api/notes', '/api/notes?q=Alice', '/api/notes?since=0', '/api/notes/tags']) {
    const r = await api(s.base, 'GET', path, { token: bob.token });
    assert.equal(JSON.stringify(r.json).includes('Alice private'), false, path);
    assert.equal(JSON.stringify(r.json).includes('secret-tag'), false, path);
  }
});

test('same client id can exist independently for two users', async () => {
  const body = { id: 'n-shared-id', title: 'Bob copy', body: 'b' };
  assert.equal((await api(s.base, 'POST', '/api/notes', { token: bob.token, body })).status, 201);
  assert.equal((await api(s.base, 'POST', '/api/notes', { token: alice.token, body: { ...body, title: 'Alice copy' } })).status, 201);
  assert.equal((await api(s.base, 'GET', '/api/notes/n-shared-id', { token: bob.token })).json.note.title, 'Bob copy');
  assert.equal((await api(s.base, 'GET', '/api/notes/n-shared-id', { token: alice.token })).json.note.title, 'Alice copy');
});
