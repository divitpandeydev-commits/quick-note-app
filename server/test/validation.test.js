import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, registerUser, makeNote } from './helpers.js';

let s, u;
before(async () => { s = await startServer(); u = await registerUser(s.base); });
after(() => s.close());

test('note validation errors are structured 400s', async () => {
  const cases = [
    [{}, 'at least'],
    [{ title: 'x', color: 'neon' }, 'color'],
    [{ title: 'x', pinned: 'yes' }, 'pinned'],
    [{ title: 'x'.repeat(201) }, 'title'],
    [{ title: 'x', tags: [42] }, 'tags'],
    [{ title: 'x', hacker: true }, 'Unknown field'],
    [{ id: 'bad id!', title: 'x' }, 'id'],
    [{ title: 'x', clientUpdatedAt: 'not-a-date' }, 'clientUpdatedAt'],
  ];
  for (const [body, needle] of cases) {
    const r = await api(s.base, 'POST', '/api/notes', { token: u.token, body });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.json.error.code, 'VALIDATION_ERROR');
    assert.ok(r.json.error.message.includes(needle), r.json.error.message);
  }
});

test('query validation: bad boolean, page, limit, since, unknown param', async () => {
  for (const qs of ['pinned=maybe', 'page=0', 'limit=101', 'since=yesterday-ish', 'admin=true', 'color=neon']) {
    const r = await api(s.base, 'GET', `/api/notes?${qs}`, { token: u.token });
    assert.equal(r.status, 400, qs);
  }
});

test('unknown route and malformed JSON get structured errors', async () => {
  const r = await api(s.base, 'GET', '/api/nope', { token: u.token });
  assert.equal(r.status, 404); assert.equal(r.json.error.code, 'NOT_FOUND');
  const res = await fetch(`${s.base}/api/notes`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${u.token}` }, body: '{broken',
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'INVALID_JSON');
});

test('oversized body is 413', async () => {
  const small = await startServer({ bodyLimit: '1kb' });
  try {
    const a = await registerUser(small.base);
    const r = await makeNote(small.base, a.token, { body: 'x'.repeat(5000) });
    assert.equal(r.status, 413); assert.equal(r.json.error.code, 'PAYLOAD_TOO_LARGE');
  } finally { await small.close(); }
});

test('auth endpoints are rate limited more strictly (429)', async () => {
  const limited = await startServer({ authRateLimit: { windowMs: 60_000, max: 3 } });
  try {
    const body = { email: 'rl@example.com', password: 'long enough password' };
    let last;
    for (let i = 0; i < 4; i++) last = await api(limited.base, 'POST', '/api/auth/login', { body });
    assert.equal(last.status, 429);
    assert.equal(last.json.error.code, 'AUTH_RATE_LIMITED');
    assert.ok(last.headers.get('retry-after'));
  } finally { await limited.close(); }
});

test('security headers present; CORS only allows configured origins', async () => {
  const r = await api(s.base, 'GET', '/api/health', { headers: { origin: 'http://localhost:5173' } });
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  const evil = await api(s.base, 'GET', '/api/health', { headers: { origin: 'https://evil.example' } });
  assert.notEqual(evil.headers.get('access-control-allow-origin'), 'https://evil.example');
});

test('per-note theme: valid id and null accepted, unknown rejected, filter works', async () => {
  const bad = await api(s.base, 'POST', '/api/notes', { token: u.token, body: { title: 'x', theme: 'not-a-theme' } });
  assert.equal(bad.status, 400); assert.ok(bad.json.error.message.includes('theme'));
  const made = await makeNote(s.base, u.token, { title: 'Dark note', theme: 'devil-pact' });
  assert.equal(made.status, 201); assert.equal(made.json.note.theme, 'devil-pact');
  const plain = await makeNote(s.base, u.token, { title: 'Plain note' });
  assert.equal(plain.json.note.theme, null);
  const id = made.json.note.id;
  const patched = await api(s.base, 'PATCH', `/api/notes/${id}`, { token: u.token, body: { theme: null } });
  assert.equal(patched.status, 200); assert.equal(patched.json.note.theme, null);
  const rethemed = await api(s.base, 'PATCH', `/api/notes/${id}`, { token: u.token, body: { theme: 'yin-yang-dragon' } });
  assert.equal(rethemed.json.note.theme, 'yin-yang-dragon');
  const filtered = await api(s.base, 'GET', '/api/notes?theme=yin-yang-dragon', { token: u.token });
  assert.equal(filtered.status, 200);
  assert.ok(filtered.json.data.some((n) => n.id === id));
  assert.ok(filtered.json.data.every((n) => n.theme === 'yin-yang-dragon'));
  const badQuery = await api(s.base, 'GET', '/api/notes?theme=nope', { token: u.token });
  assert.equal(badQuery.status, 400);
});
