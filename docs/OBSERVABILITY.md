# Observability plan + structured log schema — quick-note-app (31 Dec 2026)

Same schema across NexStore-AI, NextStore-AI, quick-note-app (each repo's
copy lists its own gaps). Goal: answer "what broke, for whom, since when"
from logs alone, without logging anything private.

## Log schema (one JSON object per line, stdout)

Required: `ts` (ISO-8601 UTC), `level` (`debug|info|warn|error`),
`service` (`quick-note-api|quick-note-web|nexstore-api|nextstore-web`),
`env` (`production|development|test`), `event` (stable name, e.g.
`http.request`, `http.error`, `db.connect`, `app.boot`), `requestId`
(when in a request). HTTP events add: `method`, `path` (pathname only —
**never query string**: search terms are private), `status`, `durationMs`.
Errors add: `errorCode`, `error` (message; stack only for 5xx).
Optional: `userId` (opaque id only), `dataMode` (`mongo|memory`),
`version` (git SHA when available).

Levels: `error` = 5xx / failed dependency / boot failure; `warn` = 429,
auth failures, memory-mode fallback, slow request >1000 ms; `info` =
normal requests/boot; `debug` = local only.

## Request-id propagation

Client sends `X-Request-Id` (UUID) → API validates
(`^[A-Za-z0-9-]{1,64}$`, else replaces) → echoes in response header and
error body → every log line for the request carries it → support greps by
the id the user sees on the error screen.

## PII / secret rules (hard)

Never log: note titles/bodies, search terms, tags, passwords, tokens,
JWT secret, DB URI, emails, bodies, query strings. Allowed: opaque ids,
counts, durations, status, route pattern, outcome enums. This app holds
people's private notes — content in logs is a breach, not a debug aid.

## Metrics + alerts (free-tier realistic)

Derive from logs + NexStore's `scripts/uptime-check.mjs`. Watch: 5xx rate,
p95 `durationMs`, 429 count, boot `dataMode` (must be `mongo` in
production — memory mode silently loses data on restart). Triggers:
health non-200 twice; `dataMode: memory` in production; 5xx >2%/hour.
Free-tier log retention is short — export before investigating old issues.

## Current state vs schema (verified 31 Dec 2026)

Good: `server/src/middleware/http.js` — JSON line per request, path only
(no query), bodies/headers/tokens never logged, `X-Request-Id` echoed,
opaque `userId` only.
Gaps (ready-to-apply, server/client owners):
1. No `level`/`service`/`env`/`event` fields anywhere; 5xx error log lacks
   `method`/`path`/`status`. Add per schema; 429/auth/slow = `warn`.
2. Incoming `X-Request-Id` is only truncated (`slice(0,64)`), not
   validated — adopt NexStore's regex replace-if-invalid rule (a header
   with control characters must never reach `res.set` or logs).
3. Error responses don't include `requestId` in the body — add
   `error.requestId` to match the cross-project contract.
4. Boot log is plain text and memory-mode is not a `warn` event — convert
   to `app.boot` with `dataMode`; production + memory = `error`-level
   alert condition.
5. No `LOG_REQUESTS=false` kill switch (only test-mode suppression);
   client has no error reporting / request-id sending yet (client does
   not call the API yet — wire both together with sync).
