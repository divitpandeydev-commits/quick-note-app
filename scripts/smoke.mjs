// End-to-end smoke test (Squad B, QA). Boots the real notes API with the
// in-memory repository on an ephemeral port, exercises auth / notes CRUD /
// delta sync / theme validation over HTTP, cleans up, exits non-zero on
// any failure. Run: node scripts/smoke.mjs
process.env.NODE_ENV = 'test';
const { createApp } = await import('../server/src/app.js');
const { createMemoryRepository } = await import('../server/src/repositories/memory.js');
const { loadConfig } = await import('../server/src/config.js');
const { THEMES, isThemeId, themeById } = await import('../src/themes.js');

let passed = 0, failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`); }
}

const config = loadConfig({
  jwtSecret: 'smoke-secret-smoke-secret-smoke-secret-12',
  bcryptRounds: 4, // smoke speed only; production default is 12
  rateLimit: { windowMs: 60_000, max: 10000 },
  authRateLimit: { windowMs: 60_000, max: 10000 },
});
const server = createApp({ repo: createMemoryRepository(), config }).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const api = async (method, path, { token, body, headers = {} } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null), headers: res.headers };
};

try {
  const health = await api('GET', '/api/health');
  check('health ok', health.status === 200, `status=${health.status}`);
  check('security headers present, x-powered-by absent',
    Boolean(health.headers.get('x-content-type-options')) && !health.headers.get('x-powered-by'));
  const badOrigin = await api('GET', '/api/health', { headers: { Origin: 'https://evil.example' } });
  check('CORS does not allow unlisted origin',
    badOrigin.headers.get('access-control-allow-origin') !== 'https://evil.example');

  const email = `smoke-${Date.now()}@example.com`;
  const reg = await api('POST', '/api/auth/register', { body: { name: 'Smoke User', email, password: 'correct horse battery' } });
  check('register issues access+refresh tokens',
    reg.status === 201 && typeof reg.json.accessToken === 'string' && typeof reg.json.refreshToken === 'string', `status=${reg.status}`);
  const token = reg.json.accessToken;
  const badLogin = await api('POST', '/api/auth/login', { body: { email, password: 'wrong password here' } });
  const ghostLogin = await api('POST', '/api/auth/login', { body: { email: 'ghost@example.com', password: 'wrong password here' } });
  check('login failure does not enumerate accounts',
    badLogin.status === 401 && ghostLogin.status === 401 &&
    badLogin.json.error?.message === ghostLogin.json.error?.message);
  check('notes require auth', (await api('GET', '/api/notes')).status === 401);

  const created = await api('POST', '/api/notes', { token, body: { title: 'Smoke note', body: 'hello world', theme: 'devil-pact' } });
  check('note create with valid theme', created.status === 201 && created.json.note.theme === 'devil-pact', `status=${created.status}`);
  const id = created.json.note.id;
  const badTheme = await api('POST', '/api/notes', { token, body: { title: 'Bad', body: 'x', theme: 'not-a-theme' } });
  check('unknown theme rejected', badTheme.status === 400, `status=${badTheme.status}`);
  const nullTheme = await api('PATCH', `/api/notes/${id}`, { token, body: { theme: null, title: 'Smoke note v2' } });
  check('note update + null theme accepted', nullTheme.status === 200 && nullTheme.json.note.theme === null && nullTheme.json.note.version === 2);

  const checkpoint = Date.now();
  await new Promise((r) => setTimeout(r, 5));
  const second = await api('POST', '/api/notes', { token, body: { title: 'Delta note', body: 'new' } });
  const delta = await api('GET', `/api/notes?since=${checkpoint}`, { token });
  check('delta sync returns only new changes',
    delta.status === 200 && delta.json.data.some((n) => n.id === second.json.note.id) &&
    !delta.json.data.some((n) => n.id === id), JSON.stringify(delta.json?.data?.map((n) => n.id)));
  const bulk = await api('POST', '/api/notes/sync', {
    token,
    body: { notes: [{ id: 'n-smoke-offline', title: 'Offline', body: 'a', createdAt: Date.now() - 5000, updatedAt: Date.now() - 4000 }] },
  });
  check('bulk sync creates offline note', bulk.status === 200 && bulk.json.results?.[0]?.status === 'created', JSON.stringify(bulk.json).slice(0, 200));

  const trashed = await api('DELETE', `/api/notes/${id}`, { token });
  check('trash soft-deletes', trashed.status === 200 && trashed.json.note.trashed === true);
  const gone = await api('DELETE', `/api/notes/${id}/permanent`, { token });
  check('permanent delete after trash', gone.status === 200 && gone.json.permanentlyDeleted === true);
  check('deleted note is 404', (await api('GET', `/api/notes/${id}`, { token })).status === 404);

  // Client-side theme contract (pure module, no DOM needed).
  check('client themes: ids unique + resolvable',
    new Set(THEMES.map((t) => t.id)).size === THEMES.length &&
    THEMES.every((t) => isThemeId(t.id) && themeById(t.id).id === t.id));
  check('client themes: unknown id falls back, never throws',
    themeById('not-a-theme').id === 'sakura' && !isThemeId('not-a-theme'));

  const refreshed = await api('POST', '/api/auth/refresh', { body: { refreshToken: reg.json.refreshToken } });
  check('refresh rotates', refreshed.status === 200 && refreshed.json.refreshToken !== reg.json.refreshToken);
  const reuse = await api('POST', '/api/auth/refresh', { body: { refreshToken: reg.json.refreshToken } });
  check('refresh reuse rejected', reuse.status === 401, `status=${reuse.status}`);
} catch (err) {
  failed++;
  console.log(`FAIL smoke crashed — ${err.stack || err}`);
} finally {
  await new Promise((r) => server.close(r));
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
