process.env.NODE_ENV = 'test';
import { createApp } from '../src/app.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { loadConfig } from '../src/config.js';

export async function startServer(configOverrides = {}) {
  const config = loadConfig({
    jwtSecret: 'test-secret-test-secret-test-secret-1234',
    bcryptRounds: 4, // fast in tests; production default is 12
    rateLimit: { windowMs: 60_000, max: 10000 },
    authRateLimit: { windowMs: 60_000, max: 10000 },
    ...configOverrides,
  });
  const repo = createMemoryRepository();
  const server = createApp({ repo, config }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, repo, config, close: () => new Promise((r) => server.close(r)) };
}

export async function api(base, method, path, { token, body, headers = {} } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* keep null */ }
  return { status: res.status, json, headers: res.headers };
}

let seq = 0;
export async function registerUser(base, overrides = {}) {
  seq += 1;
  const creds = { name: 'Test User', email: `user${seq}-${Date.now()}@example.com`, password: 'correct horse battery', ...overrides };
  const res = await api(base, 'POST', '/api/auth/register', { body: creds });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.json)}`);
  return { ...creds, token: res.json.accessToken, refreshToken: res.json.refreshToken, user: res.json.user };
}
export const makeNote = (base, token, body = {}) =>
  api(base, 'POST', '/api/notes', { token, body: { title: 'Hello', body: 'world body', ...body } });
