# Quick Note App — Server (notes API)

Backend for Quick Note App, built for Week 3 cloud sync. The frontend stays
localStorage-first; this API mirrors its note model exactly so sync is a clean
mapping, with no field renaming.

**Note shape** (identical to `../src/store.js`, plus two server fields):

```json
{
  "id": "n-m3x8k2-1-ab12cd", "title": "Hello", "body": "markdown-lite text",
  "tags": ["anime", "ideas"], "color": "sakura",
  "pinned": false, "archived": false, "trashed": false,
  "createdAt": 1735689600000, "updatedAt": 1735689600000,
  "version": 1, "wordCount": 2
}
```

`color` is one of `sakura, sky, mint, lemon, grape, peach, ink`. Tags are
normalised exactly like the frontend (lowercase, `#` stripped, spaces →
hyphens, max 12, 32 chars each). Timestamps are epoch milliseconds.
`version` is a server revision counter (starts at 1, +1 per write).

## Run it

```bash
cd server
npm install
npm start            # http://localhost:4000, in-memory store (zero setup)
npm test             # node:test suite (same style as the frontend tests)
```

With no configuration the API uses an **in-memory repository** — data is lost
on restart. Set `MONGODB_URI` to persist in MongoDB (Mongoose, index-ready
schemas). `GET /api/health` and `GET /api/ready` report the active mode.

## Environment variables

See [`.env.example`](.env.example). The important ones:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | Listen port |
| `JWT_SECRET` | dev-only fallback | **Required in production** (≥32 chars; server refuses to start without it) |
| `ACCESS_TOKEN_TTL_SEC` | `900` | Access-token lifetime (15 min) |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Refresh-token lifetime |
| `BCRYPT_ROUNDS` | `12` | bcrypt cost |
| `MONGODB_URI` | _(empty)_ | Empty = in-memory; set for MongoDB persistence |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed browser origins |
| `BODY_LIMIT` | `1mb` | Max JSON body size |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | `300` / `60000` | General per-IP limit |
| `AUTH_RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_WINDOW_MS` | `20` / `900000` | Stricter limit on register/login/refresh |

## API summary

Full spec: [`openapi.yaml`](openapi.yaml). All errors are structured:
`{ "error": { "code": "...", "message": "...", "details": { } } }`.
Every response carries `X-Request-Id`. Another user's note always returns
**404, never 403** — existence is not leaked.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health`, `/api/ready` | Public; report data mode |
| POST | `/api/auth/register` | `{name?, email, password}` → user + token pair (201) |
| POST | `/api/auth/login` | → user + token pair |
| POST | `/api/auth/refresh` | Rotates the refresh token (see below) |
| POST | `/api/auth/logout` | Revokes access token (+ refresh token if sent) |
| GET | `/api/auth/me` | Current user |
| POST | `/api/notes` | Create; client `id` optional and preserved |
| GET | `/api/notes` | List/search/filter/paginate, or delta sync with `?since=` |
| GET | `/api/notes/tags` | Tags with counts (trashed excluded) |
| POST | `/api/notes/sync` | Bulk upsert + tombstones, per-item results |
| GET | `/api/notes/:id` | One note |
| PATCH | `/api/notes/:id` | Update (LWW, see below) |
| DELETE | `/api/notes/:id` | Soft delete → trash |
| POST | `/api/notes/:id/restore` | Restore from trash |
| POST | `/api/notes/:id/pin` · `/archive` | Toggle, or set with `{ "value": true }` |
| DELETE | `/api/notes/:id/permanent` | Delete forever (trashed notes only; creates a tombstone) |

List query: `q` (search title/body/tags), `tag`, `color`, `pinned`,
`archived`, `trashed` (default `false`), `sort` (one of `pinned-updated`
default, `updated`, `created`, `title`, `words` — the frontend's sort names),
`page`, `limit` (≤100). Response: `{ data, meta: { page, limit, total,
totalPages, hasNext, hasPrev, sort, serverTime } }`.

Auth: bcrypt password hashing; short-lived JWT access tokens
(`Authorization: Bearer …`); opaque refresh tokens stored **hashed**,
**rotated on every use** — presenting an already-rotated token revokes all of
the user's refresh tokens (theft detection). Logout denylists the access
token's `jti` until it expires.

## Sync protocol (Week 3)

### Delta pull

```
GET /api/notes?since=<epoch-ms or ISO timestamp>&limit=500
→ { data: [changed notes, oldest first, including trashed ones],
    tombstones: [{ id, deletedAt }],
    meta: { since, serverTime, count, tombstoneCount, hasMore, nextCursor, nextSince } }
```

- Notes + tombstones are one stream ordered by (stamp, kind, id); `limit`
  applies to the merged stream. If `hasMore` is true, pull the next page
  with `?cursor=<meta.nextCursor>` (opaque; do not parse it, and do not
  send `since` with it). After a complete pull, store `meta.serverTime`
  and send it as the next `since`. (`meta.nextSince` is a legacy final
  watermark hint, null while `hasMore` — never page with it.)
- `since=0` is a full pull. Trashed notes are included (so trash/restore
  propagates); permanent deletions arrive as tombstones — delete those ids
  locally. Tombstones are kept 90 days in Mongo mode; a client offline
  longer than that should do a full resync (`since=0` + reconcile).

### Push / last-write-wins (LWW) — the precise rule

Every write bumps `version` and sets `updatedAt` to a server timestamp that
**strictly increases per note**, so a delta pull can never miss a change.

When a client edits a note it sends `clientUpdatedAt` = the local
`updatedAt` of that edit (epoch ms or ISO). The server then decides:

1. If `clientUpdatedAt < note.updatedAt` on the server → the server copy is
   newer. The write is **rejected with `409 VERSION_CONFLICT`** and
   `error.details.serverNote` contains the winning server copy. The client
   should adopt it (or re-apply its edit on top with a fresh timestamp).
2. If `clientUpdatedAt >= note.updatedAt` → the edit wins and is applied.
   The stored `updatedAt` becomes `max(serverNow, clientUpdatedAt,
   previousUpdatedAt + 1)`, with `clientUpdatedAt` clamped to at most
   `serverNow + 5 minutes` so a fast client clock cannot poison ordering.
3. Without `clientUpdatedAt`, the write is unconditional (plain REST use).
4. Optionally send `baseVersion` (the `version` the edit was based on); any
   mismatch is also a `409` with the server copy — stricter optimistic
   concurrency for clients that track versions.

The same rule applies per item in bulk sync and to tombstones (a deletion
older than the server copy loses and returns `status: "conflict"`).

### Initial sync (bulk upsert)

```
POST /api/notes/sync
{ "notes": [ ...full local notes with id + updatedAt... ],
  "tombstones": [ { "id": "...", "deletedAt": 1735689600000 } ] }
→ { "results": [ { "id", "status": "created|updated|conflict|error", "note"? } ],
    "tombstoneResults": [ { "id", "status": "deleted|already-deleted|conflict|error" } ],
    "serverTime": ... }
```

Max 500 notes + 500 tombstones per call; nothing is all-or-nothing — each
item reports its own result, and `conflict` items carry the server copy.
Client `id`, `createdAt` and `updatedAt` are preserved on first upload, so
existing localStorage notes keep their identity.

### Suggested client flow

1. Register/login → store the token pair; refresh on 401 (once, then retry).
2. First sync: `POST /api/notes/sync` with all local notes, then
   `GET /api/notes?since=0`; merge by id (server copy wins on conflict).
3. After that: push edits with `clientUpdatedAt`, pull deltas with `since`,
   apply tombstones. On a 409, adopt `details.serverNote`.

## curl examples

```bash
BASE=http://localhost:4000
# register
curl -s -X POST $BASE/api/auth/register -H 'content-type: application/json' \
  -d '{"name":"Divit","email":"divit@example.com","password":"a-long-password"}'
TOKEN=...   # accessToken from the response
# create + list + search
curl -s -X POST $BASE/api/notes -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"title":"Sakura plan","body":"visit **Kyoto**","tags":["travel"],"color":"sky"}'
curl -s "$BASE/api/notes?q=sakura&sort=pinned-updated" -H "authorization: Bearer $TOKEN"
# delta sync
curl -s "$BASE/api/notes?since=0" -H "authorization: Bearer $TOKEN"
```

## Layout

```
src/
  index.js            bootstrap (config -> repository -> app)
  app.js              Express wiring: helmet, CORS, rate limits, routes
  config.js           env parsing (production JWT_SECRET enforced)
  errors.js           ApiError + structured error shape
  validation.js       input/query validation, unknown-field rejection
  domain/note.js      frontend-mirrored model: colours, tag normalisation
  middleware/http.js  request-id + JSON logging, rate limiter, error handler
  controllers/        thin HTTP layer
  services/           auth (bcrypt/JWT/rotation) + notes (LWW, sync)
  repositories/       memory.js (default) and mongo.js — same interface
test/                 node:test suites (auth, notes, ownership, sync, validation)
openapi.yaml          OpenAPI 3 spec
```

Security notes: helmet headers, CORS allowlist from env, JSON body size
limit, per-IP rate limiting (stricter on auth), request logs contain no
bodies/tokens/query strings, passwords and refresh tokens are only ever
stored hashed, and validation rejects unknown fields everywhere.

Known limits: the in-memory mode and the rate limiter are single-process
(fine for local dev and a single small instance; use Mongo mode + a shared
rate-limit store before scaling out). Search is substring matching, exactly
like the frontend; a Mongo text index is defined for a future
relevance-ranked search.
