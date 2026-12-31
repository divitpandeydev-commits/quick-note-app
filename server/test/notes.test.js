import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, registerUser, makeNote } from './helpers.js';

let s, u;
before(async () => { s = await startServer(); u = await registerUser(s.base); });
after(() => s.close());

test('create mirrors the frontend model with server version/wordCount', async () => {
  const r = await makeNote(s.base, u.token, { tags: ['#Anime', 'My Tag', 'anime'], color: 'grape', pinned: true });
  assert.equal(r.status, 201);
  const n = r.json.note;
  assert.match(n.id, /^n-/);
  assert.deepEqual(n.tags, ['anime', 'my-tag']); // frontend normalisation
  assert.equal(n.color, 'grape'); assert.equal(n.pinned, true);
  assert.equal(n.archived, false); assert.equal(n.trashed, false);
  assert.equal(typeof n.createdAt, 'number'); assert.equal(n.version, 1); assert.equal(n.wordCount, 2);
  const got = await api(s.base, 'GET', `/api/notes/${n.id}`, { token: u.token });
  assert.deepEqual(got.json.note, n);
});

test('client-supplied id is preserved (sync mapping); duplicate id is 409 with server copy', async () => {
  const body = { id: 'n-client-abc', title: 'From device', body: 'x' };
  assert.equal((await api(s.base, 'POST', '/api/notes', { token: u.token, body })).status, 201);
  const dup = await api(s.base, 'POST', '/api/notes', { token: u.token, body });
  assert.equal(dup.status, 409); assert.equal(dup.json.error.code, 'NOTE_EXISTS');
  assert.equal(dup.json.error.details.serverNote.id, 'n-client-abc');
});

test('update bumps version and updatedAt, keeps createdAt', async () => {
  const { json } = await makeNote(s.base, u.token);
  const r = await api(s.base, 'PATCH', `/api/notes/${json.note.id}`, { token: u.token, body: { title: 'Edited' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.note.title, 'Edited'); assert.equal(r.json.note.version, 2);
  assert.ok(r.json.note.updatedAt > json.note.updatedAt);
  assert.equal(r.json.note.createdAt, json.note.createdAt);
});

test('pin/archive toggles and explicit values', async () => {
  const { json } = await makeNote(s.base, u.token);
  const id = json.note.id;
  assert.equal((await api(s.base, 'POST', `/api/notes/${id}/pin`, { token: u.token, body: {} })).json.note.pinned, true);
  assert.equal((await api(s.base, 'POST', `/api/notes/${id}/pin`, { token: u.token, body: {} })).json.note.pinned, false);
  assert.equal((await api(s.base, 'POST', `/api/notes/${id}/archive`, { token: u.token, body: { value: true } })).json.note.archived, true);
});

test('trash -> excluded from default list -> restore -> trash -> permanent delete + tombstone', async () => {
  const { json } = await makeNote(s.base, u.token, { title: 'Disposable' });
  const id = json.note.id;
  const early = await api(s.base, 'DELETE', `/api/notes/${id}/permanent`, { token: u.token });
  assert.equal(early.status, 409); assert.equal(early.json.error.code, 'NOT_TRASHED');
  assert.equal((await api(s.base, 'DELETE', `/api/notes/${id}`, { token: u.token })).json.note.trashed, true);
  const list = await api(s.base, 'GET', '/api/notes?q=Disposable', { token: u.token });
  assert.equal(list.json.data.length, 0);
  const trashList = await api(s.base, 'GET', '/api/notes?trashed=true&q=Disposable', { token: u.token });
  assert.equal(trashList.json.data.length, 1);
  assert.equal((await api(s.base, 'POST', `/api/notes/${id}/restore`, { token: u.token, body: {} })).json.note.trashed, false);
  await api(s.base, 'DELETE', `/api/notes/${id}`, { token: u.token });
  const gone = await api(s.base, 'DELETE', `/api/notes/${id}/permanent`, { token: u.token });
  assert.equal(gone.status, 200); assert.equal(gone.json.permanentlyDeleted, true);
  assert.equal((await api(s.base, 'GET', `/api/notes/${id}`, { token: u.token })).status, 404);
  const delta = await api(s.base, 'GET', '/api/notes?since=0', { token: u.token });
  assert.ok(delta.json.tombstones.some((t) => t.id === id && typeof t.deletedAt === 'number'));
});

test('search covers title, body and tags; filters and tag counts work', async () => {
  const a = await registerUser(s.base);
  await makeNote(s.base, a.token, { title: 'Sakura plan', body: 'visit Kyoto', tags: ['travel'], color: 'sky' });
  await makeNote(s.base, a.token, { title: 'Groceries', body: 'sakura mochi', tags: ['food', 'travel'], color: 'mint', pinned: true });
  await makeNote(s.base, a.token, { title: 'Code', body: 'express api', tags: ['dev'] });
  const q = async (qs) => (await api(s.base, 'GET', `/api/notes?${qs}`, { token: a.token })).json;
  assert.equal((await q('q=sakura')).data.length, 2);          // title + body
  assert.equal((await q('q=travel')).data.length, 2);          // tags
  assert.equal((await q('tag=travel')).data.length, 2);
  assert.equal((await q('color=sky')).data.length, 1);
  assert.equal((await q('pinned=true')).data.length, 1);
  assert.equal((await q('archived=true')).data.length, 0);
  const tags = await api(s.base, 'GET', '/api/notes/tags', { token: a.token });
  assert.deepEqual(tags.json.data[0], { tag: 'travel', count: 2 });
});

test('pagination metadata and sort whitelist', async () => {
  const a = await registerUser(s.base);
  for (let i = 0; i < 5; i++) await makeNote(s.base, a.token, { title: `N${i}`, body: 'x '.repeat(i + 1) });
  const p1 = (await api(s.base, 'GET', '/api/notes?page=1&limit=2&sort=title', { token: a.token })).json;
  assert.equal(p1.data.length, 2); assert.equal(p1.meta.total, 5);
  assert.equal(p1.meta.totalPages, 3); assert.equal(p1.meta.hasNext, true); assert.equal(p1.meta.hasPrev, false);
  assert.equal(p1.data[0].title, 'N0');
  const words = (await api(s.base, 'GET', '/api/notes?sort=words', { token: a.token })).json;
  assert.equal(words.data[0].title, 'N4');
  const bad = await api(s.base, 'GET', '/api/notes?sort=random', { token: a.token });
  assert.equal(bad.status, 400); assert.deepEqual(bad.json.error.details.allowed,
    ['pinned-updated', 'updated', 'created', 'title', 'words']);
});
