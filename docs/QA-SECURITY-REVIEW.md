# QA + Security Review — quick-note-app (Squad B, 31 Dec 2026)

## Smoke test
`node scripts/smoke.mjs` — boots the real notes API + in-memory repo on an
ephemeral port, 18 checks (health, headers, CORS, register, login
enumeration, auth required, note create/update, theme valid/null/unknown,
delta sync, bulk sync, trash → permanent delete → 404, client theme
contract, refresh rotation + reuse rejection).
**Result: 18 passed, 0 failed, exit 0.**

## Test suites / flakiness
Client suite 3×: **68/68 every run.** Server suite 3×: **34/34 every run.**
No flakiness observed. (One coverage attempt failed to *report* due to
`/tmp` being 100% full from parallel squads — ENOSPC writing coverage
files; tests themselves passed. Re-ran with a workspace TMPDIR.)

## Coverage (node --experimental-test-coverage)
- Server: **95.05% lines / 83.61% branches / 97.24% functions.**
  Weakest: `middleware/http.js` 80%, `controllers.js` 89%.
- Client modules under test: **90.82% lines / 90.28% branches / 92.98%
  functions.** Weakest: `src/customBg.js` 63.5% lines (DOM/canvas paths).
  (`App.jsx`/`scenes.jsx`/`mascots.jsx` are not covered by the node suite.)

## npm audit
**Could not run**: the environment's package-registry policy returns
`403 policy_denied` for the audit endpoint in both packages. No audit fix
applied. Re-run `npm audit` (root + `server/`) from an unrestricted network
before release. Versions to check: server bcryptjs ^2.4.3 (NexStore is on
^3 — consider aligning), express ^4.21.2, helmet ^8, jsonwebtoken ^9.0.2;
client vite ^5.4.0.

## Security review
Good: helmet defaults, `x-powered-by` disabled, CORS allowlist (unlisted
origin gets no `Access-Control-Allow-Origin`, verified in smoke), auth rate
limit 20/15 min, global 300/min, access JWT 15 min with jti denylist on
logout, refresh rotation + reuse revokes all sessions, only SHA-256 token
hashes stored, bcrypt cost 12, login compares against a dummy hash for
unknown emails (no timing enumeration), production requires ≥32-char
`JWT_SECRET`, ownership returns 404 (never 403) for other users' notes.
No cookies set (Bearer tokens), cookie flags N/A.

Findings (not fixed here — Squad B scope was scripts/tests/docs only):
- **Medium** — `app.set('trust proxy', 1)` is unconditional
  (`server/src/app.js`): if the API is ever exposed without a proxy in
  front, clients can spoof `X-Forwarded-For` and bypass IP rate limits.
  Gate it on an env flag like NexStore's `TRUST_PROXY`.
- **Low** — CORS accepts `*` if `CORS_ORIGINS` is configured that way
  (safe default is localhost only; no credentials mode, so impact is
  limited). Consider rejecting `*` in production config validation.
- **Low** — Helmet is used with defaults; the API could adopt NexStore's
  stricter CSP (`default-src 'none'`) since it serves JSON only.
- **Low** — Body limit 1 MB (NexStore: 100 kb) — fine for note sync
  batches, noted for awareness.
- **Low** — Register reveals existing emails (409 `EMAIL_TAKEN`) —
  standard UX tradeoff.
