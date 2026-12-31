# Quick Note App — System Design

**Date:** 31 December 2026 · **Status:** cross-check design document, based on
reading the actual code in `src/`, `server/` and `README.md` on this date.
Backend and design/animation work may still be landing in parallel, so every
claim below is labelled **Implemented**, **Implemented but not wired**, or
**Designed (not yet built)**. Re-check this document against the code before
treating any "designed" item as shipped. The older Flask files in the GitHub
repository are legacy and untouched by this design.

**One-sentence summary:** a local-first React notes app (all notes in
`localStorage` today) plus a complete-but-unwired Express notes API in
`server/` that mirrors the frontend note model exactly, so Week 3 cloud sync
is a mapping exercise, not a remodel.

---

## 1. Architecture overview

### 1.1 What exists today (Implemented)

**Frontend** — React 18 + Vite 5, no router, no state library, no image
assets (all artwork is inline SVG/CSS). Production bundle at time of writing:
~163 kB JS + ~13 kB CSS before gzip (`dist/assets/`).

| File | Role |
|---|---|
| `src/main.jsx` | Entry point; mounts `<App/>` in `StrictMode` |
| `src/App.jsx` (~250 lines) | The whole UI: hero/quick-capture, theme picker, toolbar (views/search/sort), tag bar, note grid, editor modal, toasts, keyboard shortcuts. Owns all React state |
| `src/store.js` | Framework-free note logic: `createNote`, `updateNote`, `toggleFlag`, `permanentlyDelete`, `searchNotes`, `sortNotes`, `filterNotes`, `allTags`, `exportJSON`, `validateImport`, `seedNotes`, tag normalisation, id generation |
| `src/markdown.js` | Markdown-lite renderer (bold/italic/code/headings/lists/tasks) with HTML escaping before any markup is generated |
| `src/mascots.jsx` | Six themes (`THEMES`), six original SVG mascots, burst effect |
| `src/expression.js` | Pure mascot-expression logic: `error > success > empty > idle`, bound to real app state |
| `src/styles.css` | Theme variables, particle systems, card/modal/toast animation, `prefers-reduced-motion` handling |

**State** — a single `notes` array in `useState`, plus small UI state
(`themeId`, `view`, `query`, `tag`, `sort`, `editing` draft, `toast`,
`burst`, `transforming`). Derived data (`visible`, `tags`, `counts`) is
computed with `useMemo` from `filterNotes` / `allTags`. There is no global
store; `App.jsx` is the store.

**Persistence** — two `localStorage` keys, written by `useEffect` on every
change:

- `quick-note-app:notes:v1` — the entire notes array as one JSON string
- `quick-note-app:theme:v1` — the selected theme id

On load, `loadNotes()` parses the notes key and re-normalises each entry
through `createNote()`; on any parse failure it falls back to `seedNotes()`
(3 welcome notes). Export/import is JSON file download/upload
(`exportJSON` / `validateImport`, max 5,000 notes per import).

**Server** — **Implemented but not wired.** `server/` is an Express 4 API
(Node ≥ 18, ESM) with auth, notes CRUD, tags, search, pagination and a delta
sync protocol. The frontend makes **zero** API calls today (verified: no
`fetch`/XHR/`/api` reference anywhere in `src/`), and `server/` is not yet on
the GitHub `main` branch at time of writing. Layers:

```
server/src/
  index.js          bootstrap: config → repository → app → listen
  app.js            Express wiring: helmet, CORS allowlist, rate limits, routes
  config.js         env parsing; refuses production start without a ≥32-char JWT_SECRET
  validation.js     boundary validation; unknown fields rejected everywhere
  errors.js         ApiError + the one structured error shape
  domain/note.js    note model mirrored from src/store.js (colours, tag rules, limits)
  controllers/      thin HTTP layer
  services/         authService (bcrypt/JWT/refresh rotation), notesService (LWW, sync)
  repositories/     memory.js (default, zero setup) and mongo.js (Mongoose) — same interface
  middleware/http.js  X-Request-Id + JSON request log, fixed-window rate limiter, error handler
  openapi.yaml      OpenAPI 3 spec (see server/README.md for the human summary)
```

The repository interface is the key seam: `createRepository()` picks the
in-memory store when `MONGODB_URI` is empty and MongoDB when it is set, with
no service-layer changes. Tests inject the memory repository.

### 1.2 Data flow

```mermaid
flowchart TB
    subgraph Browser["Browser (today — Implemented)"]
        UI["App.jsx<br/>hero · toolbar · grid · editor modal"]
        Store["store.js<br/>pure note logic"]
        MD["markdown.js<br/>escape-first renderer"]
        LS[("localStorage<br/>notes:v1 + theme:v1")]
        UI -->|"createNote / updateNote / toggleFlag"| Store
        Store -->|"new notes array"| UI
        UI -->|"useEffect: JSON.stringify(notes)"| LS
        LS -->|"loadNotes() on start"| UI
        UI -->|"renderMarkdownLite(body)"| MD
        MD -->|"safe HTML string"| UI
    end

    subgraph Planned["Week 3 wiring (Designed — client side not built)"]
        Queue["Offline queue +<br/>lastSyncAt watermark"]
        APIClient["API client<br/>refresh-on-401, retry"]
    end

    subgraph Server["server/ (Implemented, not wired)"]
        Express["Express: helmet · CORS · rate limit"]
        Auth["authService<br/>bcrypt + JWT + refresh rotation"]
        NotesSvc["notesService<br/>LWW · delta · bulk sync"]
        Repo{"Repository<br/>interface"}
        Mem[("In-memory<br/>(dev default)")]
        Mongo[("MongoDB / Mongoose<br/>(MONGODB_URI set)")]
        Express --> Auth
        Express --> NotesSvc
        Auth --> Repo
        NotesSvc --> Repo
        Repo --> Mem
        Repo --> Mongo
    end

    UI -.->|"local-first: UI never waits on network"| Queue
    Queue -.-> APIClient
    APIClient -.->|"HTTPS + Bearer access token"| Express
```

**Design rule that follows from this shape:** the UI is local-first. Every
user action completes against local state immediately; sync (when wired) is a
background reconciliation between the local array and the API, never a
blocking request in the edit path. That keeps quick-capture instant and makes
"API down" a non-event for note-taking (see §6).

---

## 2. Data model

### 2.1 Note (Implemented — identical on both sides)

The server deliberately mirrors `src/store.js` field-for-field; sync needs no
renaming layer.

```jsonc
{
  "id": "n-m3x8k2-1-ab12cd",   // client-generated, preserved by the server
  "title": "Hello",            // trimmed; server cap 200 chars (frontend: uncapped — see §10)
  "body": "markdown-lite…",    // server cap 100,000 chars (frontend: uncapped)
  "tags": ["anime", "ideas"],  // normalised: lowercase, # stripped, spaces→hyphens, ≤12, ≤32 chars each
  "color": "sakura",           // one of sakura|sky|mint|lemon|grape|peach|ink
  "pinned": false,
  "archived": false,
  "trashed": false,            // soft delete; permanent delete is a separate step
  "createdAt": 1735689600000,  // epoch ms (number, not ISO string)
  "updatedAt": 1735689600000,  // epoch ms; the LWW ordering key
  // Server-only additions (stripped/ignored if a client sends them back):
  "version": 1,                // revision counter, +1 per server write
  "wordCount": 2               // derived from body on every write
}
```

Notes on the shape:

- **Client-generated ids** (`n-<base36 time>-<counter>-<random>`, server
  fallback `n-<time>-<uuid slice>`) are what make offline creation and
  idempotent re-upload possible: the same note keeps one identity everywhere.
  Server-side uniqueness is **per user** (Mongo compound unique index
  `{userId, id}`), so two users can hold the same client id safely.
- **Tags are embedded strings, not an entity.** There is no tag table;
  `allTags()` (frontend) and `GET /api/notes/tags` (server) both derive
  counts by scanning non-trashed notes. Correct choice at this scale — a tag
  entity only pays off with tag metadata (colour, rename-everywhere,
  hierarchy), none of which exists. Rename is therefore "edit every note",
  acceptable until measured otherwise.
- **Three booleans, not a status enum** (`pinned`/`archived`/`trashed`).
  Views are derived: trash = `trashed`; archive = `archived && !trashed`;
  pinned = `pinned && !archived && !trashed`; notes = neither. The
  combinations are mostly orthogonal (a note can be pinned *and* archived),
  so booleans model reality better than a single status. The cost: invalid
  combinations are representable, and every consumer must apply the same
  precedence (`trashed` wins) — currently duplicated in `filterNotes` and in
  server list filters. Keep that precedence written down (here) and tested.
- **Timestamps are epoch-ms numbers** on both sides. No timezone parsing, no
  ISO round-trip drift; the API additionally *accepts* ISO strings for
  `since`/`clientUpdatedAt` and converts at the boundary.

### 2.2 User (Implemented, server only)

```jsonc
{ "id": "<uuid>", "name": "Divit", "email": "divit@example.com", "createdAt": 1735689600000 }
```

Stored with a bcrypt `passwordHash` (cost 12 by default) that is never
serialised. Email is lowercased/trimmed, unique-indexed, max 254 chars;
password 8–128 chars; name optional, ≤80 chars. There is no frontend user
concept yet — no login UI exists (**Designed**, §4.3).

Supporting server records (Implemented): refresh tokens stored as SHA-256
hashes with expiry/revocation; an access-token denylist keyed by JWT `jti`
until expiry (logout); tombstones `{userId, id, deletedAt}` for permanent
deletions, kept 90 days in Mongo mode (TTL index).

### 2.3 Sync-ready fields and conflict design (Implemented server-side)

- `updatedAt` is the **last-write-wins (LWW) ordering key**. Clients send
  `clientUpdatedAt` (their local `updatedAt` for that edit). If it is older
  than the server copy, the write is rejected `409 VERSION_CONFLICT` with the
  winning server note in `error.details.serverNote`. If it is newer-or-equal,
  it wins and the stored `updatedAt` becomes
  `max(serverNow, clientUpdatedAt, previousUpdatedAt + 1)` — strictly
  increasing per note, so a delta pull can never skip a change because two
  writes shared a millisecond. `clientUpdatedAt` is clamped to
  `serverNow + 5 min` so a fast client clock cannot poison ordering forever.
- `baseVersion` is optional stricter optimistic concurrency: send the
  `version` the edit was based on; any mismatch is also a `409` with the
  server copy. This catches the case LWW timestamps cannot: two edits with
  plausible timestamps where the *base* diverged.
- Writes are **race-safe**: `replaceNote` is conditional on the expected
  version in both repositories (Mongo conditional update / memory version
  check), so losing a concurrent-update race returns `409`, never a silent
  overwrite.
- **Tombstones** make permanent deletion syncable: delta pulls return
  `{id, deletedAt}` for deletions since the watermark; bulk sync accepts
  client tombstones and applies the same LWW rule (a deletion older than the
  server copy loses and reports `conflict`).
- **Bulk sync** (`POST /api/notes/sync`, ≤500 notes + ≤500 tombstones per
  call) is per-item, never all-or-nothing: each item reports
  `created | updated | conflict | error` (conflicts carry the server copy).
  Client `id`/`createdAt`/`updatedAt` are preserved on first upload, so
  existing `localStorage` notes keep their identity on first sync.

### 2.4 Offline queue (Designed — client side not built)

The server protocol above is complete; the missing piece is the client sync
engine. Design:

1. **Local state stays the source of truth for the UI.** Add three persisted
   sync fields alongside the notes (new `localStorage`/IndexedDB keys, or
   fields on each note): `dirty` (changed since last push), a tombstone list
   for permanent deletions, and `lastSyncAt` (the `serverTime` watermark
   from the last successful delta pull).
2. **Push:** on reconnect / interval / after edit (debounced), send dirty
   notes via bulk sync (initial) or `PATCH` with `clientUpdatedAt` +
   `baseVersion` (steady state). `conflict` results replace the local copy
   with the server copy and surface a toast ("a newer version from another
   device was kept") — never silently discard without telling the user.
3. **Pull:** `GET /api/notes?since=<lastSyncAt>` (page with `nextSince`
   while `hasMore`), merge by id (server wins on conflict), apply tombstones
   by deleting those ids locally, then store the new `serverTime`.
4. **Retry:** exponential backoff with jitter on network/5xx; stop and
   re-login on refresh-token failure; `429` honours `Retry-After`. The queue
   is the dirty-flag set itself — there is no separate operation log to keep
   consistent, which is exactly the simplification LWW buys.
5. **Clock discipline:** trust server `serverTime` for the watermark, never
   the device clock.

Known protocol sharp edges the client must be written against are listed as
gaps G5/G6 in §10 (delta paging across two streams; first-upload timestamps).

---

## 3. API surface (Implemented in `server/`)

Base: `/api`. All note routes require `Authorization: Bearer <accessToken>`.
Full machine-readable spec: `server/openapi.yaml`; human summary:
`server/README.md`. This section records the design decisions, not every
field.

### 3.1 Endpoints

| Method | Path | Purpose / design note |
|---|---|---|
| GET | `/api/health` | Public. Status, data mode (`memory`/`mongo`), uptime, `serverTime` |
| GET | `/api/ready` | Public. 200/503 by repository readiness — use for platform health checks |
| POST | `/api/auth/register` | `{name?, email, password}` → 201 user + token pair |
| POST | `/api/auth/login` | → user + token pair; identical error for unknown email / wrong password |
| POST | `/api/auth/refresh` | Rotates the refresh token (see §3.2) |
| POST | `/api/auth/logout` | Denylists the access token `jti`; revokes refresh token if sent |
| GET | `/api/auth/me` | Current user |
| POST | `/api/notes` | Create; client `id` optional and preserved; duplicate id → `409 NOTE_EXISTS` with server copy |
| GET | `/api/notes` | List/search/filter/paginate — **or delta sync when `?since=` is present** |
| GET | `/api/notes/tags` | Tag counts, trashed excluded (mirrors frontend `allTags`) |
| POST | `/api/notes/sync` | Bulk upsert + tombstones, per-item results (≤500 + ≤500) |
| GET | `/api/notes/:id` | One note; another user's note is **404, never 403** |
| PATCH | `/api/notes/:id` | Partial update through the LWW path |
| DELETE | `/api/notes/:id` | Soft delete → trash (not permanent) |
| POST | `/api/notes/:id/restore` | Restore from trash |
| POST | `/api/notes/:id/pin` · `/archive` | Toggle, or set explicitly with `{"value": true}` |
| DELETE | `/api/notes/:id/permanent` | Delete forever; **trashed notes only** (else `409 NOT_TRASHED`); creates a tombstone |

Conventions worth keeping: plural nouns, no verbs in resource paths (the
`/pin`, `/restore` action sub-resources are the deliberate exception for
flag flips that mirror UI buttons); camelCase fields and query params;
sort names identical to the frontend (`pinned-updated` default, `updated`,
`created`, `title`, `words`); unknown fields rejected in bodies *and* query
strings, so typos fail loudly instead of being silently ignored (Hyrum's Law
in reverse: nothing observable is accidental).

### 3.2 Auth design (Implemented server-side; client storage Designed)

- **Access token:** JWT, 15 min default (`ACCESS_TOKEN_TTL_SEC=900`),
  `type: "access"` claim checked on verify, unique `jti` per token.
- **Refresh token:** opaque 48-byte random value, 7-day default life, stored
  only as a SHA-256 hash, **rotated on every use**. Presenting an
  already-rotated token is treated as theft: all of the user's refresh
  tokens are revoked and re-login is forced.
- **Logout** denylists the access token's `jti` until its natural expiry, so
  logout is immediate despite JWT statelessness (cost: one denylist lookup
  per authenticated request — see §5).
- **Passwords:** bcrypt (cost 12), dummy-hash comparison for unknown emails
  so login timing does not enumerate accounts.
- **Rate limits:** general 300/min/IP; auth endpoints 20/15 min/IP
  (`429` + `Retry-After` + `X-RateLimit-*` headers).
- **Client token storage (Designed, decide before wiring):** access token in
  memory only (a JS variable, re-minted via refresh on reload); refresh token
  ideally in an `httpOnly; Secure; SameSite` cookie set by the API — but the
  current API returns it in the JSON body, which pushes the client toward
  `localStorage`, where any XSS would exfiltrate a 7-day credential. Given
  the markdown renderer is escape-first (§7), `localStorage` is a tolerable
  Week 3 choice, but the cookie design is the correct end state and needs a
  small server change (set-cookie on login/refresh, CSRF defence via
  `SameSite=Lax` + custom header check). Recorded as gap G4.

### 3.3 Error shape (Implemented)

One shape everywhere, produced in exactly one place (`errorHandler`):

```jsonc
{ "error": { "code": "VERSION_CONFLICT",          // machine-readable, stable
             "message": "The server copy…",        // human-readable, may change
             "details": { "serverNote": { … } } } } // optional, structured
```

Status mapping: `400 VALIDATION_ERROR` / `INVALID_JSON`, `401 UNAUTHORIZED`,
`404 NOT_FOUND` (including other users' notes), `409` conflicts
(`VERSION_CONFLICT`, `NOTE_EXISTS`, `NOT_TRASHED`, `EMAIL_TAKEN`),
`413 PAYLOAD_TOO_LARGE` (JSON body limit 1 MB default), `429 RATE_LIMITED` /
`AUTH_RATE_LIMITED`, `500 INTERNAL_ERROR` (no internals leaked; stack goes to
the server log with the request id). Every response carries `X-Request-Id`
(client-supplied ids are accepted, truncated to 64 chars).

### 3.4 Pagination (Implemented)

Offset pagination on list: `?page=1&limit=20` (limit ≤100), response
`{ data, meta: { page, limit, total, totalPages, hasNext, hasPrev, sort, serverTime } }`.
Delta sync is cursor-by-timestamp instead: `?since=<epoch-ms|ISO>&limit=500`
(limit ≤1000), response `{ data, tombstones, meta: { since, serverTime,
count, tombstoneCount, hasMore, nextSince } }`.

Offset pagination is fine here: lists are per-user, sorted views of a
personal notebook, and the client mostly uses delta sync after first load.
Its known weakness — items shifting between pages while edits land — matters
for shared feeds, not a single-user notebook. If a future "browse 10,000
notes" view appears, switch that view to keyset pagination on
`(updatedAt, id)`, which the existing Mongo index already supports.

---

## 4. Scaling path — measure first

Rule (from the team's performance skill): no optimisation without a baseline
number, one change at a time, keep only what beats run-to-run noise, log
reverted attempts. The table below is therefore ordered by *what breaks
first*, with the measurement that proves it and the fix that measurement
would justify. Sizes assume a typical note of ~0.5–2 kB of JSON.

| Scale | What breaks first | How to measure | Fix (only when measured) |
|---|---|---|---|
| ~500–2,000 notes (10× a heavy personal notebook) | **Rendering:** `App.jsx` renders *every* visible card, each running `renderMarkdownLite` on the full body on every render; search/sort are O(n·body) scans per keystroke | React Profiler + INP on a seeded 1,000-note dataset; time `filterNotes` per keystroke | Memoise card components + rendered HTML by `(id, updatedAt)`; debounce search input; render excerpts (`plainExcerpt` exists but is unused in the grid) instead of full bodies on cards |
| ~2,500–10,000 notes | **`localStorage` quota** (commonly ~5–10 MB per origin, browser-dependent): the whole array is one JSON string rewritten on *every* change — write amplification and a hard ceiling; a quota throw currently has no handler (gap G2) | `JSON.stringify(notes).length` in a dev build; seed until `QuotaExceededError` | Move persistence to **IndexedDB** (hundreds of MB, async, per-record writes — only the changed note is written); keep `localStorage` only for theme/settings. This is also the prerequisite for attachments, ever |
| ~10,000+ notes | **List DOM size:** thousands of animated cards (entrance animation is already capped at 8 staggered delays — good) | Long-task trace while scrolling/filtering 5,000 cards | **Virtualise** the grid (render only the viewport window); cap entrance animation to first paint |
| Any scale, low-end phone | **Animation/particle budget:** 14–18 fixed particles per theme (bounded — good), plus infinite bob/blink/background-shift animations and `backdrop-filter: blur` on the modal | FPS + long tasks on a mid-range Android; `prefers-reduced-motion` already disables particles/animations (Implemented) | Pause particles when tab hidden (`visibilitychange`); reduce particle count by `devicePixelRatio`/hardware concurrency; keep animations on `transform`/`opacity` only (mostly true today) |
| 100× users on the API | **Single-process assumptions:** in-memory repository (data lost on restart) and in-memory per-IP rate limiter; bcrypt cost 12 is deliberately CPU-heavy on login bursts | p95 latency + event-loop lag under load test; count `429`s | Set `MONGODB_URI` (already supported); shared rate-limit store (e.g. Redis) before running >1 instance; only then consider horizontal scaling — the API is stateless apart from those two stores |
| 100× notes per user on the API | **Search:** substring scan (`includes` / regex) over title/body/tags — mirrors frontend semantics, ignores the Mongo text index that already exists | Query timing vs note count; Mongo `explain()` | Switch server search to the existing text index with relevance ranking, accepting the semantic change (word matching vs substring) as a product decision; frontend keeps instant local substring search over the synced subset |
| Bulk sync at scale | **Sequential per-item processing** in `bulkSync` (one round-trip per note in Mongo mode) | Time a 500-note sync against Mongo | Batch reads (`$in` query) + `bulkWrite`; keep per-item result semantics |

What does **not** need fixing at any plausible scale: the static frontend
(~176 kB total assets, no images — a CDN serves it trivially), tag derivation
(linear scan is fine to tens of thousands of notes), and the note document
size in Mongo (well under the 16 MB document limit given the 100 kB body
cap).

**Budgets to adopt when the first measurement pass happens:** JS < 200 kB
gzipped initial load (currently comfortably inside), INP ≤ 200 ms with 1,000
notes seeded, API p95 < 200 ms for list/sync-delta on the deployed tier,
Lighthouse performance ≥ 90. Guard with a CI bundle-size check and a seeded
1,000-note smoke test rather than vibes.

---

## 5. Failure modes and graceful degradation

| Failure | Behaviour today | Designed behaviour |
|---|---|---|
| **Storage full** (`localStorage` quota) | **Gap:** the `useEffect` write has no `try/catch`; a `QuotaExceededError` surfaces as an uncaught error and the change is silently unpersisted (gap G2) | Catch, toast with mascot `error` expression ("storage is full — export or delete some notes"), keep in-memory state working, offer one-click export. IndexedDB migration (§4) removes the ceiling |
| **Corrupted stored notes** | `loadNotes()` falls back to seed notes — and the next effect write **overwrites the corrupted blob**, destroying any recoverable data (gap G3) | Quarantine the raw blob under a `…:corrupt:<timestamp>` key before seeding; toast that recovery data was preserved; offer export of the raw blob |
| **API down / offline** (once wired) | N/A — no API calls today; app is fully functional offline except Google Fonts (system-font fallback, by design) | Local-first: editing never blocks; dirty flags accumulate; sync retries with backoff; a quiet "offline — changes saved on this device" indicator, not an error modal |
| **Sync conflict** | Server returns `409` + server copy / per-item `conflict` (Implemented) | Client adopts server copy, toasts what happened; if the local edit was substantial, keep it as a recovered copy note ("… (recovered)") rather than destroying user text — LWW decides the winner, but data loss should never be silent |
| **Corrupted / hostile import file** | `validateImport` rejects non-JSON, wrong shape, >5,000 notes, notes without title/body string; import **prepends** with fresh ids, so re-importing duplicates (gap G7) | Add per-note size caps mirroring server limits (title 200 / body 100,000), a total-file-size cap before `file.text()`, and a merge report ("imported X, skipped Y duplicates") keyed on `(title, createdAt)` or preserved ids |
| **Token expiry mid-sync** | Server: 401 with structured error (Implemented) | Client refreshes once, retries the batch once, then queues for re-login; never loops refresh |
| **Refresh-token theft / reuse** | All refresh tokens revoked, forced re-login (Implemented) | Client shows "signed out for security — please log in again", local notes untouched |
| **Server restart in memory mode** | All server data lost (documented dev default) | Production must set `MONGODB_URI`; `/api/health` reports `mode` so a misconfigured deploy is visible. Consider refusing production start in memory mode, like the JWT-secret guard (gap G8) |
| **Clock skew** | `clientUpdatedAt` clamped to `serverNow + 5 min`; watermark from `serverTime` (Implemented) | Client never uses device time for sync decisions |
| **Permanent delete while offline** | Frontend deletes locally with **no tombstone**, so a later sync would resurrect the note from the server (gap G6) | Client tombstone list (§2.4) pushed via bulk sync |

---

## 6. Security design

**XSS in markdown rendering (Implemented, strong).** `renderMarkdownLite`
HTML-escapes the entire input *first* (`& < > " '`), then applies its own
regex substitutions to the escaped text. Note text can therefore never
inject markup, attributes or URLs — there is no link/image syntax at all, so
no `javascript:` URL surface. The two `dangerouslySetInnerHTML` call sites
(card body, editor preview) only ever receive this function's output. This is
covered by unit tests including HTML-escaping cases. Residual risk is a
future feature (links/images/raw HTML) — any such addition must go through a
real sanitiser (e.g. DOMPurify) with an allowlist, and the escape-first
property must be re-proven by tests before it ships.

**Import validation (Implemented, partial).** Shape-checked, count-capped,
re-normalised through `createNote` (tags/colours/flags coerced to safe
values, fresh ids). Missing: per-field size caps and a file-size cap (gap
G7) — a 5,000-note import of huge bodies can blow the `localStorage` quota
in one action. Imported content is still only ever rendered through the
escape-first renderer, so import is a storage-DoS risk, not an XSS vector.

**Auth and tokens (Implemented server-side).** See §3.2. Highlights: bcrypt
hashes only, refresh tokens hashed at rest and rotated with theft detection,
logout denylist, no account enumeration via login errors/timing, other
users' notes return 404. Client token storage is the open decision (gap G4).

**API hardening (Implemented).** Helmet headers, `x-powered-by` disabled,
CORS allowlist from env (default `http://localhost:5173` only), 1 MB JSON
body limit, per-IP rate limits (stricter on auth), unknown-field rejection,
`trust proxy: 1` for correct client IPs behind one proxy hop. Request logs
contain method/path/status/duration/request-id/user-id only — never bodies,
tokens or query strings (search terms stay private).

**Secrets (Implemented).** `JWT_SECRET` required ≥32 chars in production or
the server refuses to start; dev fallback is clearly labelled and warned at
boot. `.env.example` documents every variable with placeholders; real
secrets belong in the host's env panel, never in the repo. The frontend
holds no secrets at all today; when wired, it must only ever hold the user's
own tokens — no API keys in client code, ever.

**Not yet present (Designed / future):** email verification, password reset,
account deletion + data export endpoint, audit log, CSP header for the
frontend host (worth adding at deploy time: the app needs no inline scripts,
so a strict CSP is cheap), and dependency-update automation.

---

## 7. Cost-aware deployment topology

**Now (free tier, ₹0):**

```
Vercel or Netlify (static frontend, CDN, HTTPS)
        │  HTTPS, CORS allowlist = the frontend origin
Render free web service (server/, single instance)
        │
MongoDB Atlas free tier (M0)  ← MONGODB_URI set; memory mode is dev-only
```

- Frontend is a static Vite build — any static host's free tier is
  effectively unlimited for this size; the CDN also solves global latency.
- The API is one small Node process. Free-tier cold starts (instance sleep)
  are acceptable *because* the client is local-first: a 30-second wake-up
  delays sync, never note-taking. This is the local-first dividend — spend
  it consciously.
- Atlas M0 (512 MB) holds roughly hundreds of thousands of typical notes;
  the 90-day tombstone TTL keeps sync metadata bounded.

**Upgrade triggers (pay only when a measured limit bites):**

| Trigger (measured) | Upgrade | Why |
|---|---|---|
| Cold-start sync delays annoy real users / uptime matters | Render paid instance (always-on) | Removes sleep; first paid rupee goes here |
| Atlas storage > ~70% of M0, or connection limits hit | Atlas M2+ / dedicated | Storage + connections, in that order |
| >1 API instance needed (CPU saturation measured) | Shared rate-limit store first, then scale out | In-memory limiter would otherwise multiply limits per instance |
| Attachments/images feature ships | Object storage (S3/R2) + CDN, signed URLs | Never store blobs in Mongo documents or `localStorage` |
| Search relevance complaints with data | Atlas Search / text index (§4) | Only after substring search measurably fails users |

**Explicitly not needed:** Kubernetes, queues, microservices, a separate
cache layer, or a second database. One stateless API process + one Mongo
database is the correct topology until measurements say otherwise.

---

## 8. Key trade-offs

**Local-first vs cloud-first.** Chosen: local-first (Implemented frontend,
sync Designed). Cloud-first would make every keystroke-save a network
request, break offline use, and put free-tier cold starts in the user's face.
Local-first costs a sync engine and conflict policy — which the server
protocol already pays for. For a personal notebook, local-first is correct.

**Last-write-wins vs CRDT.** Chosen: LWW with `baseVersion` optimistic
concurrency (Implemented). CRDTs (e.g. Yjs/Automerge) give character-level
merge for simultaneous multi-user editing, at the cost of a large dependency,
opaque document state, and a much heavier storage/sync model. This app is
single-user, note-granular, and conflicts are "same person, two devices" —
LWW plus a recovered-copy safety net (§5) matches the actual risk. Revisit
only if real-time collaboration becomes a feature; that is a product change,
not an optimisation.

**`localStorage` vs IndexedDB.** Chosen for now: `localStorage` (simple,
synchronous, zero dependencies, works everywhere). Its costs are the ~5–10 MB
ceiling, whole-array rewrite on every change, and main-thread JSON
serialisation. IndexedDB fixes all three and is the planned migration when
note counts or quota errors say so (§4) — behind the same `store.js` pure
logic, so the change is a persistence adapter, not a rewrite. A thin wrapper
(e.g. `idb`) or hand-rolled promise layer; no ORM.

**Embedded tags vs tag entity.** Embedded (see §2.1). Simpler sync (tags
travel with the note), no join, no orphan tags. Cost: rename is a fan-out
edit. Correct until tag metadata exists.

**Offset vs keyset pagination.** Offset (Implemented), keyset available via
existing indexes if a large-list view ever needs it (§3.4).

**In-memory default vs requiring Mongo.** Zero-setup memory mode makes the
API runnable and testable with no accounts — right for development and
review. The risk is a production deploy silently running in memory mode
(gap G8); the mitigation is a production guard, not removing the mode.

**JWT + rotating refresh vs server sessions.** Stateless access tokens keep
the API horizontally scalable; the denylist + hashed rotating refresh tokens
buy back immediate logout and theft detection. Cost: one denylist lookup per
request and more moving parts than a session cookie. Acceptable; the cookie
question is about *where the client stores* the refresh token (gap G4), not
the token design itself.

**Substring search vs ranked full-text.** Substring everywhere today,
identical semantics on client and server — a user finds the same notes
offline and online. Ranked search would diverge the two. Keep parity until
scale forces the server-side change (§4), then treat it as a product
decision with a UI note.

---

## 9. Observability plan

**Implemented (server):** `X-Request-Id` on every response; one structured
JSON log line per request (timestamp, request id, method, path, status,
duration ms, user id when authenticated); error log lines with stack +
request id; `/api/health` (mode, uptime, server time) and `/api/ready`
(repository readiness) for platform checks and uptime monitors.

**Designed (in priority order):**

1. **Uptime check** on `/api/ready` from a free monitor; alert on failure.
   Also assert `mode: "mongo"` in production so a memory-mode deploy pages
   immediately (gap G8).
2. **Client error reporting** — a tiny `window.onerror` / unhandled-rejection
   beacon (no note content, ever: error name, message, app version, theme)
   or a free-tier error tracker. The storage-quota failure (gap G2) is
   invisible today; this makes it countable.
3. **Sync health metrics** (once wired): pushes/pulls per session, conflict
   rate, queue depth, time-to-sync after reconnect. A rising conflict rate
   is the earliest signal that LWW is hurting real usage.
4. **Web Vitals** (LCP/INP/CLS) via the `web-vitals` library to a simple
   endpoint or analytics-free beacon; guard INP with the seeded-1,000-notes
   test in CI (§4).
5. **Server metrics:** p50/p95 latency per route from the existing JSON logs
   (host log drain → free dashboard) before adopting any APM. Alert on 5xx
   rate and `429` spikes (possible abuse or a retry storm).
6. **Perf ledger:** record every optimisation attempt — kept or reverted —
   with before/after numbers, in the PR description or a `PERF.md`, so
   discarded ideas stay discarded.

Privacy rule throughout: logs and beacons never contain note titles, bodies,
search terms, tokens or passwords. The server already honours this; the
client must too.

---

## 10. Gap audit (vs this design, 31 Dec 2026)

Severity: **High** = data loss / security / sync correctness; **Medium** =
user-visible failure or scaling wall; **Low** = polish / future-proofing.
No application code was changed for this audit.

| # | Gap | Severity | Evidence |
|---|---|---|---|
| G1 | **Frontend never calls the API** — no auth UI, no sync engine, no offline queue; `server/` also not yet on GitHub `main`. The whole Week 3 value is unwired | High (product) | No `fetch`/XHR/`/api` in `src/`; README: "The frontend does not call it yet" |
| G2 | **FIXED 31 Dec 2026 (double increment)** — `src/storage.js` `safeSet`/`saveNotesTo`; quota toast, in-tab state kept.  ~~**`localStorage` write has no error handling** — quota exhaustion throws uncaught; the edit appears saved but is not persisted | High (data loss) | `src/App.jsx`: `useEffect(() => { localStorage.setItem(…) }, [notes])` with no `try/catch` |
| G3 | **FIXED 31 Dec 2026 (double increment)** — raw blob quarantined to `…:corrupt:<ts>` before seeding; junk entries recovered, download offered if quarantine fails.  ~~**Corrupted storage is overwritten by seed notes** — recoverable data destroyed on first load after corruption | High (data loss) | `loadNotes()` falls through to `seedNotes()`; the persist effect then writes over the original blob |
| G4 | **Refresh-token storage undecided** — API returns it in JSON body; naive wiring puts a 7-day credential in `localStorage` (XSS-exfiltratable) | Medium (security) | `authService.issueTokens` returns body tokens; no cookie path exists |
| G5 | **FIXED 31 Dec 2026 (double increment)** — merged `(stamp, kind, id)` stream + opaque `nextCursor` in both repositories; same-timestamp paging regression-tested.  ~~**Delta-sync paging can skip changes** — notes and tombstones are each sliced to `limit` independently, then `nextSince` is the max stamp across *both* returned streams; items in the truncated stream older than that max are skipped forever. Same-timestamp items beyond the limit are likewise skipped by the strict `>` comparison | High (sync correctness) | `repositories/memory.js` `listChangedSince`; `notesService.delta` `nextSince` computation. Fix direction: single merged stream ordered by `(stamp, id)` with a compound cursor, or per-stream cursors |
| G6 | **No client tombstones** — permanent delete in the frontend leaves no trace, so first sync resurrects server copies; conversely a bulk-sync *create* preserves an old client `updatedAt`, so other devices whose watermark is past it never receive that note via delta | High (sync correctness) | `permanentlyDelete` in `src/store.js`; `bulkSync` create path sets `updatedAt: clampClientTime(clientUpdatedAt, now)` with no floor |
| G7 | **FIXED 31 Dec 2026 (double increment)** — 5 MB file cap (checked pre-read), title 200/body 100k mirroring server, dedupe on (title, createdAt, body) with skipped-count report.  ~~**Import lacks size caps and de-duplication** — 5,000 notes of unbounded body size can exhaust storage in one action; re-importing the same file duplicates everything (fresh ids) | Medium | `validateImport` in `src/store.js` (count cap only) |
| G8 | **Production can silently run in memory mode** — forgetting `MONGODB_URI` loses all data on restart; only `/api/health` reveals it. JWT secret has a production guard; data mode does not | Medium (ops) | `repositories/index.js`; `config.js` guards `JWT_SECRET` only |
| G9 | **Frontend note limits diverge from server limits** — title/body uncapped locally vs 200 / 100,000 on the server; a locally-valid note can be rejected at sync time | Medium | `createNote` (no caps) vs `LIMITS` in `server/src/domain/note.js` |
| G10 | **Whole-list rendering + full-body markdown per card, every render** — first scaling wall (§4); `plainExcerpt` exists but the grid does not use it | Medium (perf) | `visible.map(…)` in `src/App.jsx`; no memoised card component |
| G11 | **Search/sort/tag derivation are full scans per keystroke/render** — fine today, unmeasured at 1,000+ notes; no debounce on search input | Low (perf) | `filterNotes`/`allTags` in `src/store.js`; search `onChange` sets state directly |
| G12 | **Keyboard-shortcut effect re-registers on every render** (no dependency array) — correct behaviour, needless churn; also captures stale `editing` by design of re-registering | Low | `useEffect(() => { … })` with no deps in `src/App.jsx` |
| G13 | **`expression.test.js` is not in the frontend test script** — `npm test` runs only `store.test.js` + `markdown.test.js`, so expression regressions pass silently | Low | `package.json` scripts vs files in `src/` |
| G14 | **Toggle endpoints are not idempotent without `value`** — `POST /pin` with no body flips state; a retried request flips it back. Clients must always send explicit `value` (and ideally `clientUpdatedAt`/`baseVersion`) | Low | `notesService.setFlag` toggle path |
| G15 | **No account lifecycle** — no password reset, email verification, account deletion, or server-side export; a forgotten password is a dead account | Medium (product) | `server/src/routes/auth.js` surface |
| G16 | **Rate limiter + memory repo are single-process** — documented, but nothing stops a multi-instance deploy from silently multiplying limits | Low (ops) | `middleware/http.js` in-memory `Map`; server README known-limits note |
| G17 | **Google Fonts is a runtime third-party dependency** — offline fallback exists, but first paint depends on an external origin; self-hosting the two fonts removes it and tightens CSP | Low | `index.html` font links |

Things checked and found **sound** (no gap): escape-first markdown rendering
with tests; structured single-shape errors; unknown-field rejection;
404-not-403 ownership; refresh rotation + theft detection; bcrypt dummy-hash
login; per-note strictly-increasing `updatedAt`; version-conditional writes;
tag normalisation identical on both sides; `prefers-reduced-motion` support;
bounded particle counts; capped card-entrance stagger.

---

## 11. Roadmap — Weeks 2–3, prioritised by impact

**Week 2 (harden what exists; no new surface):**

1. Fix G2 + G3 (storage write `try/catch` with error toast; quarantine
   corrupted blob before seeding). Small diff, prevents the only current
   data-loss paths. *(High)*
2. Fix G13 (add `expression.test.js` to `npm test`) and G12 (effect deps).
   Minutes of work. *(Low, do while touching the files)*
3. Import caps + de-duplication report (G7); align frontend title/body caps
   with server `LIMITS` (G9) so local validity implies sync validity.
4. Seeded 1,000-note performance baseline (INP, search keystroke, render
   time) + bundle-size CI check. Measure before any §4 fix; memoised cards /
   excerpt rendering only if the numbers demand it (G10/G11).
5. Deploy the static frontend (Vercel/Netlify free tier) with a strict CSP;
   self-host fonts (G17) in the same pass.

**Week 3 (wire sync — the product step):**

6. Fix the delta-paging cursor (G5) and bulk-create timestamp floor (G6,
   server half) *before* any client depends on the protocol — contract
   changes are free now, breaking later.
7. Client sync engine per §2.4: dirty flags, client tombstones (G6 client
   half), `lastSyncAt` watermark, push/pull with backoff, conflict toast +
   recovered copy. Auth UI (register/login/logout) with the token-storage
   decision from G4 made explicitly.
8. Deploy API on Render free tier + Atlas M0; production guards: `JWT_SECRET`
   (exists), memory-mode refusal or loud health assertion (G8),
   `CORS_ORIGINS` set to the real frontend origin; uptime check on
   `/api/ready` (§9).
9. End-to-end sync tests: two simulated clients, offline edits on both,
   conflict, tombstone propagation, quota-full and API-down degradation
   (§5 table as test cases).
10. Account lifecycle basics (G15): password reset via emailed token,
    account deletion, server-side export — or an explicit decision to defer
    with the limitation stated in the UI.

**Later (only on measured triggers, §4/§7):** IndexedDB persistence,
grid virtualisation, server ranked search, shared rate-limit store,
attachments via object storage, collaboration (reopens the CRDT question).

---

## Appendix — verification notes

- Frontend and server code read in full for this document (`src/*`,
  `server/src/*`, both READMEs, `server/openapi.yaml` referenced for the API
  surface). Test counts at time of writing: frontend 21 test cases across
  `store`/`markdown`/`expression` (17 wired into `npm test` — see G13);
  server 27 test cases across auth/notes/ownership/sync/validation.
- "Frontend makes no API calls" and "`server/` not on GitHub `main`" were
  verified directly on 31 Dec 2026; both will change as parallel work lands.
- Performance figures in §4 are budgets and estimates from code inspection,
  **not** measurements — the Week 2 baseline (roadmap item 4) is what turns
  them into facts.

---

## 12. Gap audit update — 31 Dec 2026 (evening re-verification)

Re-checked against the code in this workspace on 31 Dec 2026 (no git
history available in the build folders, so evidence is file/code state,
not commits). Only items with direct evidence are marked changed; all
other §10 gaps remain open as written.

| # | Status change | Evidence |
|---|---|---|
| G13 (`expression.test.js` not in test script) | **Closed** | Frontend `npm test` now runs `store`, `markdown`, `expression`, `smart`, and `themes` test files (`package.json`). |
| CI (roadmap support) | Added | `.github/workflows/ci.yml` runs frontend tests + build and server tests on push to `main` and PRs. |
| G1 (frontend never calls API) | Still open (re-verified) | No `fetch`/`/api`/`VITE_` reference in frontend `src/` (excluding tests); README still states the frontend does not call the API yet. |
| G2/G3 (storage write/corruption) | Still open (re-verified) | `src/App.jsx` persist effect still calls `localStorage.setItem` with no `try/catch`; `loadNotes()` still falls through to seed notes on corruption. |
| Deploy readiness (new, not a §10 gap) | Config added, deploy blocked | Root `vercel.json` (SPA fallback), root `render.yaml` (free Node API service, `/api/health`, env names only), `DEPLOY-CHECKLIST.md` added 31 Dec 2026. Blocked on Divit: Vercel access, Render + Atlas accounts, strong `JWT_SECRET`. Not deployed; G8 warning (memory mode if `MONGODB_URI` unset) is called out in the checklist. |
