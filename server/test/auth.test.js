import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, registerUser } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(() => s.close());

test('health and ready report in-memory mode', async () => {
  const h = await api(s.base, 'GET', '/api/health');
  assert.equal(h.status, 200); assert.equal(h.json.status, 'ok'); assert.equal(h.json.mode, 'memory');
  const r = await api(s.base, 'GET', '/api/ready');
  assert.equal(r.status, 200); assert.equal(r.json.database, 'memory'); assert.equal(r.json.connected, true);
  assert.ok(h.headers.get('x-request-id'));
});

test('register -> me -> login round trip; password never returned', async () => {
  const u = await registerUser(s.base);
  assert.ok(u.token && u.refreshToken);
  assert.equal(u.user.email, u.email);
  assert.equal(JSON.stringify(u.user).includes('password'), false);
  const me = await api(s.base, 'GET', '/api/auth/me', { token: u.token });
  assert.equal(me.status, 200); assert.equal(me.json.user.id, u.user.id);
  const login = await api(s.base, 'POST', '/api/auth/login', { body: { email: u.email.toUpperCase(), password: u.password } });
  assert.equal(login.status, 200); assert.ok(login.json.accessToken);
});

test('duplicate email is a 409; wrong password and unknown email are the same 401', async () => {
  const u = await registerUser(s.base);
  const dup = await api(s.base, 'POST', '/api/auth/register', { body: { email: u.email, password: 'another password' } });
  assert.equal(dup.status, 409); assert.equal(dup.json.error.code, 'EMAIL_TAKEN');
  const wrong = await api(s.base, 'POST', '/api/auth/login', { body: { email: u.email, password: 'wrong password' } });
  const ghost = await api(s.base, 'POST', '/api/auth/login', { body: { email: 'nobody@example.com', password: 'wrong password' } });
  assert.equal(wrong.status, 401); assert.equal(ghost.status, 401);
  assert.equal(wrong.json.error.message, ghost.json.error.message);
});

test('validation: bad email, short password, unknown field', async () => {
  for (const body of [
    { email: 'not-an-email', password: 'long enough password' },
    { email: 'a@b.co', password: 'short' },
    { email: 'a@b.co', password: 'long enough password', admin: true },
  ]) {
    const r = await api(s.base, 'POST', '/api/auth/register', { body });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.json.error.code, 'VALIDATION_ERROR');
  }
});

test('protected routes reject missing/garbage tokens', async () => {
  assert.equal((await api(s.base, 'GET', '/api/notes')).status, 401);
  assert.equal((await api(s.base, 'GET', '/api/notes', { token: 'garbage' })).status, 401);
  assert.equal((await api(s.base, 'GET', '/api/auth/me')).status, 401);
});

test('refresh rotation: old token dies, reuse revokes the whole family', async () => {
  const u = await registerUser(s.base);
  const rotated = await api(s.base, 'POST', '/api/auth/refresh', { body: { refreshToken: u.refreshToken } });
  assert.equal(rotated.status, 200);
  assert.notEqual(rotated.json.refreshToken, u.refreshToken);
  const reuse = await api(s.base, 'POST', '/api/auth/refresh', { body: { refreshToken: u.refreshToken } });
  assert.equal(reuse.status, 401);
  // family revoked: even the fresh token no longer works
  const after = await api(s.base, 'POST', '/api/auth/refresh', { body: { refreshToken: rotated.json.refreshToken } });
  assert.equal(after.status, 401);
});

test('logout revokes access token and refresh token', async () => {
  const u = await registerUser(s.base);
  const out = await api(s.base, 'POST', '/api/auth/logout', { token: u.token, body: { refreshToken: u.refreshToken } });
  assert.equal(out.status, 200);
  assert.equal((await api(s.base, 'GET', '/api/auth/me', { token: u.token })).status, 401);
  assert.equal((await api(s.base, 'POST', '/api/auth/refresh', { body: { refreshToken: u.refreshToken } })).status, 401);
});
