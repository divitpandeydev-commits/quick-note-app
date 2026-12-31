# Quick Note App — Database Runbook

How the notes API stores data, how to run it on MongoDB Atlas safely, and
what to do when something goes wrong. Companion to the sync protocol in
`README.md` (this folder).

> **Honest status:** the Mongoose path has **not** been exercised against a
> live MongoDB in this workspace (no `mongod`, no Atlas URI available here).
> The test suite runs against the in-memory repository, which implements the
> same interface and mirrors the same uniqueness/version contracts. Before
> calling a Mongo deployment done, run the checklist in
> [First live-Mongo verification](#first-live-mongo-verification) against a
> throwaway Atlas cluster or a local replica set.

## Two data modes

| Mode | When | Behaviour |
|---|---|---|
| In-memory (default) | `MONGODB_URI` unset | Users/notes/tombstones/tokens in process memory; **data lost on restart**. Single process only. |
| MongoDB | `MONGODB_URI` set | Mongoose repository (`src/repositories/mongo.js`); schemas and indexes live in that file. |

`GET /api/health` and `GET /api/ready` report the active mode. Unlike a
demo catalogue, notes are user data: **any deployment real users sync
against must run in Mongo mode**, and a production process that cannot
reach MongoDB should fail its readiness check rather than accept writes it
will lose.

## Schema and indexes

Note ids are **client-generated** and unique **per user**, not globally —
two users can both have a note `n-abc`. Every note query is therefore scoped
by `userId` first; that scoping is also the ownership boundary (another
user's note returns 404, never 403). Timestamps on notes/tombstones are
epoch milliseconds (Numbers), mirroring the frontend model; TTL fields are
real Dates because MongoDB TTL indexes require them.

| Collection | Key fields | Unique / TTL | Other indexes |
|---|---|---|---|
| `qnusers` | `_id` (uuid string), name, email (lowercased), passwordHash (bcrypt), createdAt (epoch ms) | `email` unique | — |
| `qnnotes` | userId, id (client id), title, body (≤100k chars), tags (≤12), color (enum), pinned/archived/trashed, createdAt, updatedAt (epoch ms), version, wordCount | `{userId,id}` unique | `{userId,updatedAt,id}` (delta sync sort), `{userId,trashed,archived,pinned:-1,updatedAt:-1}` (list views), `{userId,trashed,tags}` (tag filter + counts), text index on title/body/tags |
| `qntombstones` | userId, id, deletedAt (epoch ms), expiresAt (Date) | `{userId,id}` unique; TTL on `expiresAt` (**90 days**) | `{userId,deletedAt,id}` (delta sync sort) |
| `qnrefreshtokens` | tokenHash (SHA-256 only), userId, expiresAt/revokedAt/createdAt (epoch ms), purgeAt (Date) | `tokenHash` unique; TTL on `purgeAt` | `{userId}` (revoke-all) |
| `qndeniedtokens` | jti, expiresAt (Date) | `jti` unique; TTL on `expiresAt` | — |

Run `npm run db:indexes` for the authoritative list straight from the
schemas (dry run, connects to nothing).

Notes on specific indexes:

- The **text index is not used by today's search**: `?q=` is substring
  regex matching, deliberately identical to the frontend's `searchNotes()`
  semantics. The text index is declared for a future relevance-ranked
  search and taxes every note write until then. If search stays
  substring-based, drop it (schema change + `db:indexes -- --apply`).
- `purgeAt` exists because refresh-token `expiresAt` is an epoch-ms Number
  (API-facing) and TTL needs a Date. Revoked refresh tokens are kept until
  expiry so reuse detection keeps working, then MongoDB purges them.
- Tombstones expire after 90 days. A client offline longer than that can
  miss a permanent deletion and must do a full resync (`since=0` +
  reconcile), as documented in the README sync protocol.

### Validation at the DB layer

Mongoose schemas mirror the API validators: title/body/tag length caps,
color enum, note-id charset, email pattern, integer `version`/`wordCount`,
non-negative epoch timestamps. Duplicate-key errors (`11000`) and Mongoose
`ValidationError`s are mapped to `409`/`400` by the central error handler.
The unique indexes — not service-layer pre-checks — are what make
registration and note creation race-safe; repository methods translate a
lost insert race into the same `null`/conflict result the service expects.

### Referential integrity (no foreign keys in MongoDB)

- **notes → users:** every note carries `userId` from the authenticated
  token, never from the request body; all reads/writes filter by it.
- **tombstones → notes:** a tombstone and a live note with the same
  `{userId,id}` should not coexist. Inserting a note deletes any tombstone
  for that id; permanently deleting a note writes the tombstone. (See the
  atomicity caveat below.) A bulk-sync tombstone for a note that never
  reached the server is still recorded, and a create/bulk-sync copy whose
  timestamp is at or before a tombstone is rejected (`409 NOTE_DELETED` /
  per-item `conflict`) instead of resurrecting the note; a genuinely newer
  create with the same id still wins.
- There is no user-deletion endpoint. If one is added, it must remove (or
  anonymise) that user's notes, tombstones and refresh tokens in the same
  change — orphaned notes would otherwise keep syncing to nobody and hold
  personal data indefinitely.
- `wordCount` and `version` are server-maintained derived fields; clients
  cannot set them (unknown-field rejection), so they cannot drift from the
  body except through a server bug.

## Sync integrity: what is atomic today, and the transaction upgrade

- **Note update:** the service applies the last-write-wins check, then the
  repository writes with a **conditional replace**
  (`findOneAndUpdate({userId, id, version: incoming.version - 1}, …)`), so
  two concurrent updates that both passed the LWW check cannot silently
  overwrite each other — the loser gets `409 VERSION_CONFLICT` with the
  server copy. `updatedAt` strictly increases per note, so delta sync
  (`?since=`) never misses a change to that note.
- **Bulk sync** (`POST /api/notes/sync`, ≤500 notes + ≤500 tombstones) is
  deliberately **per-item, not all-or-nothing**: each item reports
  `created|updated|conflict|error`, so one bad note never blocks the rest
  and a retry of the whole batch is safe (already-applied items come back
  as updates/conflicts, not duplicates — the `{userId,id}` unique index
  prevents duplicate notes).
- **Permanent delete** is two writes: delete the note, then upsert the
  tombstone (refreshing its 90-day TTL on every re-delete). These are not
  one transaction today. If the process dies between them, the note is gone
  but no tombstone propagates, so other devices keep their copy and may
  re-upload it later. The reverse order (tombstone first) would instead
  risk a tombstone for a note that still exists.
- **Refresh-token rotation:** revocation is conditional
  (`{tokenHash, revokedAt: null}`); presenting an already-revoked token
  revokes all of the user's sessions (theft detection).

### Adding multi-document transactions at Atlas deploy

Atlas clusters are replica sets, so multi-document transactions are
available there (they are **not** available on a standalone local `mongod` —
use a single-node replica set locally to test them:
`mongod --replSet rs0` then `rs.initiate()`).

Worth wrapping, in order:

1. **Permanent delete:** note delete + tombstone upsert in one
   `session.withTransaction(...)`.
2. **Note insert:** note insert + tombstone delete.
3. Optionally a whole bulk-sync batch — but only if the per-item result
   contract is preserved; per-item semantics are a feature for sync
   clients, so do not make the batch all-or-nothing by accident.

Keep a non-transaction fallback for standalone/in-memory mode, and test the
transaction path against a real replica set before enabling it — it cannot
be verified against the in-memory repository.

### Delta pagination — composite cursor (fixed 31 Dec 2026, gap G5)

Delta pull is ONE merged stream ordered by `(stamp, kind, id)` — kind
`n` (note) before `t` (tombstone) at equal stamps — and the page `limit`
applies to the merged stream. First pull: `?since=<epoch-ms|ISO>`. While
`meta.hasMore`, page with `?cursor=<meta.nextCursor>` (opaque base64url
`{v,t,k,i}` of the last delivered entry; sending both `since` and
`cursor` is a 400). This replaced two separately-limited streams paged by
a bare `nextSince` timestamp, which skipped same-timestamp entries and
entries hidden behind the other stream's newer stamp. `meta.nextSince`
is now only a final watermark hint (null while `hasMore`). Both
repositories implement the same contract; the Mongo queries ride the
`{userId, updatedAt, id}` / `{userId, deletedAt, id}` indexes below.
Regression tests: `server/test/sync.test.js` (same-timestamp paging,
merged notes+tombstones, cursor validation). The Mongo path is
code-reviewed against the memory contract but not integration-tested
against a live MongoDB in this increment.

### Index keep/drop verdicts (31 Dec 2026)

| Index | Verdict | Why |
|---|---|---|
| `qnusers {email}` unique | **Keep** | Registration race-safety + login lookup |
| `qnnotes {userId,id}` unique | **Keep** | Per-user client-id uniqueness; every note read |
| `qnnotes {userId,updatedAt,id}` | **Keep** | Delta-sync merged-stream sort/cursor |
| `qnnotes {userId,trashed,archived,pinned:-1,updatedAt:-1}` | **Keep** | Default list views (pinned-updated) |
| `qnnotes {userId,trashed,tags}` | **Keep** | Tag filter + tagCounts aggregation |
| `qnnotes` text `{title,body,tags}` | **Drop candidate** | Unused by today's substring `?q=`; taxes every write. Drop via schema change + `db:indexes -- --apply` unless relevance-ranked search is scheduled — decision for the senior lead, not done silently here |
| `qntombstones {userId,id}` unique + `{userId,deletedAt,id}` + TTL `expiresAt` | **Keep** | Resurrection guard, delta sort, 90-day cleanup |
| `qnrefreshtokens {tokenHash}` unique, `{userId}`, TTL `purgeAt` | **Keep** | Rotation claim, revoke-all, self-cleanup |
| `qndeniedtokens {jti}` unique + TTL `expiresAt` | **Keep** | Access-token denylist, self-cleanup |

No index was added or dropped in this increment; the composite cursor
needed none beyond the existing delta indexes.

## Seeding

There is **no seed data and no demo user** — accounts are created through
`POST /api/auth/register`, and notes through the API/sync. The only
bootstrap step for a fresh Mongo database is index creation:

```bash
npm run db:indexes              # dry run: list schema-declared indexes
MONGODB_URI=... npm run db:indexes -- --apply
```

Production runs with Mongoose `autoIndex` **off**
(`mongoConnectOptions` in `src/repositories/mongo.js`), so index
builds/drops are a deliberate deploy step, not a boot-time race.
`--apply` runs `syncIndexes()` per model: creates missing indexes and
**drops indexes no longer in the schemas** — read the dry-run output first.
Building a unique index fails if duplicate data exists; clean duplicates
before applying (see integrity checks).

## Migrations

There is no migration framework wired in yet, and none is needed until the
first schema change that existing notes must survive. The approach, when it
is (same convention as NexStore AI; see `migrations/README.md`):

- One file per migration in `migrations/`, named `NNNN-short-name.js`,
  exporting `up(db)` and, where practical, `down(db)`; applied migrations
  recorded in a `_migrations` collection (`{name, appliedAt}`), applied in
  order, refusing to run if a recorded file has disappeared.
- **Expand → migrate → contract:** add the new field, backfill idempotently
  in batches, switch reads, remove the old field in a later migration.
  Remember the frontend mirrors the note shape — a server field change is
  also a sync-protocol change and must stay backward-compatible with
  already-deployed clients (additive optional fields only, per the API
  design rule).
- Backfills that touch `updatedAt`/`version` are dangerous: bumping
  `updatedAt` makes every migrated note look newly edited to delta sync
  (a full re-download for every client) and can flip LWW outcomes. Prefer
  backfills that leave both untouched, and say so in the migration file.
- Take a backup/snapshot before any migration that drops or rewrites data;
  rehearse on a restored staging copy first.
- Index changes go through `db:indexes -- --apply`, not migrations, unless
  they depend on backfilled data.

## MongoDB Atlas setup checklist

1. **Cluster:** M0 (free) is fine for development; move to M10+ (dedicated)
   before real users — automated backups, point-in-time restore and
   Performance Advisor are dedicated-tier features. Pick the region closest
   to the app server (e.g. Mumbai `ap-south-1` for an India-hosted API);
   keep app and database in the same region.
2. **Database user (least privilege):** dedicated app user with `readWrite`
   on the application database **only** (never `readWriteAnyDatabase` or
   `atlasAdmin`). Separate user for migrations/backups if they run from
   elsewhere; rotate by creating the new user, deploying, deleting the old.
3. **Network access:** allowlist only the app server's egress IPs. Never
   leave `0.0.0.0/0` on a cluster holding real notes; use static egress or
   Private Endpoint/VPC peering (dedicated tiers) if IPs are dynamic.
4. **Connection string:**
   `mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority`
   in `MONGODB_URI` (backend env only, never committed, never in frontend
   code). URL-encode special characters in the password. `w=majority` makes
   a synced note survive a primary failover; the driver already sets
   `retryWrites: true`.
5. **Pooling:** one pool per process, `maxPoolSize` default **10**
   (`MONGODB_MAX_POOL_SIZE`), not Mongoose's 100. Instances × (pool size +
   2 monitoring connections) × replica members touched must stay under the
   cluster's connection limit (check the tier in the Atlas console; each
   open connection costs the server roughly 1 MB). `minPoolSize` is 0,
   idle connections are pruned after 60 s, pool waits are bounded
   (`MONGODB_WAIT_QUEUE_TIMEOUT_MS`, default 5 s), and server-selection
   timeout defaults to 5 s
   (`MONGODB_SERVER_SELECTION_TIMEOUT_MS`) so a dead cluster fails fast.
6. **Before first traffic:** run `db:indexes -- --apply`, set a ≥32-char
   `JWT_SECRET` (production refuses to start without it), confirm
   `GET /api/health` shows Mongo mode, and register a test account and sync
   a note end to end.

## Backup and restore

Notes are irreplaceable user data — backup is not optional once real users
sync.

### Atlas automated backup (dedicated tiers, M10+)

- Enable Cloud Backup; set snapshot schedule/retention to match how much
  note history you can afford to lose (e.g. daily snapshots kept 7–30 days,
  point-in-time restore window if enabled).
- M0/shared tiers do **not** include automated backup — there, the
  `mongodump` routine below is the only backup. Treat M0 data as disposable.

### Manual backup with mongodump (any tier)

```bash
# Compressed single archive. The URI contains credentials — read it from
# the environment, keep it out of shell history and shared logs.
mongodump --uri="$MONGODB_URI" --archive="quicknote-$(date +%F).archive" --gzip
```

Store archives away from the app server (object storage with versioning),
encrypted at rest — an archive contains every user's notes and password
hashes. Automate it (cron/CI) and alert if a dump fails or is suspiciously
small. Note the frontend is localStorage-first, so users' devices hold
copies too — but do not treat that as your backup; a lost phone plus a lost
database is still data loss.

### Restore drill (rehearse before you need it)

Never restore straight over production. Restore to staging first:

```bash
# 1. Restore into a staging database/cluster.
mongorestore --uri="$STAGING_MONGODB_URI" --archive="quicknote-YYYY-MM-DD.archive" --gzip \
  --nsInclude='quicknote.*' --nsFrom='quicknote.*' --nsTo='quicknote_staging.*'

# 2. Verify: counts per collection, spot-check a user's notes and
#    tombstones, run the integrity checks below, point a staging API at it
#    and smoke-test register/login, note CRUD, delta pull and bulk sync.
# 3. Only then plan production: announce downtime, stop writes, restore,
#    re-run db:indexes -- --apply, restart, verify /api/health + /api/ready,
#    and have a test client full-resync (since=0) to confirm convergence.
```

`mongorestore --drop` deletes target collections before restoring — only
when replacing the target wholesale, and double-check the URI first. For
Atlas point-in-time restore, restore to a **new cluster** at the chosen
timestamp, verify, then cut `MONGODB_URI` over. After any restore, clients
whose `since` cursor is newer than the restored data will not re-download
notes that changed after the backup point — a forced full resync
(`since=0` + reconcile) is the safe client behaviour after a restore
incident. Drill on a schedule (e.g. monthly) and record how long it took.

## Monitoring

- **Atlas console metrics:** connections (vs tier limit), disk usage/growth,
  CPU, cache pressure, replication lag, opcounters. Alerts: disk > 80%,
  connections > 80% of limit, replication lag > 10 s, failover events,
  backup failures.
- **Slow queries:** profiler (`db.setProfilingLevel(1, { slowms: 100 })`,
  inspect `db.system.profile`) or Atlas Performance Advisor (dedicated
  tiers). Watch the substring-regex search (`?q=`) in particular: it cannot
  use the text index and scans the user's notes — fine per-user at small
  scale, the first thing to revisit if a user accumulates thousands of
  notes.
- **Index usage:** `db.qnnotes.aggregate([{ $indexStats: {} }])` per
  collection to find unused indexes (the text index will show ~zero use
  until relevance search ships). Hide an index and monitor a full workload
  cycle before dropping it; drop via schema change +
  `db:indexes -- --apply`, never ad hoc in production. There is no
  `schemaVersion` field or `$jsonSchema` collection validator yet; add both
  with the first real migration, validator as `moderate`/`warn` first.
- **App-side:** `/api/ready` for load-balancer health; structured request
  logs (request id, path, status, duration — no bodies/query strings, so
  search terms stay private); 5xx rate; a rising `409 VERSION_CONFLICT`
  rate means clients are editing the same notes concurrently or a client
  sync bug, not a database fault.
- **TTL collections:** tombstones (90 days), refresh tokens and denied
  tokens self-clean; unbounded growth means a TTL index went missing —
  check `db.qntombstones.getIndexes()`.

## Integrity checks

Read-only `mongosh` checks after a restore/migration or when sync misbehaves:

```js
// Duplicate (userId, id) notes — impossible with the unique index;
// run before building it on existing data
db.qnnotes.aggregate([
  { $group: { _id: { userId: "$userId", id: "$id" }, n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } }
])

// Notes whose user no longer exists (orphans)
db.qnnotes.aggregate([
  { $lookup: { from: "qnusers", localField: "userId",
               foreignField: "_id", as: "u" } },
  { $match: { u: { $size: 0 } } }, { $count: "orphanNotes" }
])

// Live note + tombstone for the same id (should not coexist)
db.qntombstones.aggregate([
  { $lookup: { from: "qnnotes",
               let: { uid: "$userId", nid: "$id" },
               pipeline: [ { $match: { $expr: { $and: [
                 { $eq: [ "$userId", "$$uid" ] },
                 { $eq: [ "$id", "$$nid" ] } ] } } } ],
               as: "n" } },
  { $match: { n: { $size: { $gt: 0 } } } }, { $count: "noteAndTombstone" }
])

// Version/timestamp sanity
db.qnnotes.countDocuments({ $or: [ { version: { $lt: 1 } },
  { $expr: { $lt: [ "$updatedAt", "$createdAt" ] } } ] })

// Tombstones past their 90-day TTL that were not purged
db.qntombstones.countDocuments({ expiresAt: { $lt: new Date() } })
```

## Incidents

- **Disk full / approaching limit:** find what grew (`db.stats()`,
  per-collection `collStats` — note bodies up to 100k chars make `qnnotes`
  the usual suspect; check for a client syncing in a loop creating
  duplicates under fresh ids). Scale tier/storage up before deleting
  anything; deleting user notes to free space during an incident turns a
  recoverable event into data loss.
- **Connection storm:** timeouts + Atlas connections at the limit. Check
  instance count × `MONGODB_MAX_POOL_SIZE` and look for a script opening
  connections in a loop; reduce pool/instances before raising the tier.
  `db.currentOp()` shows what connections are doing.
- **Accidental delete:** stop writes, note the exact time, restore to a new
  cluster/database just before the event (PITR) or from the latest archive,
  verify with the integrity checks, cut over, then have clients full-resync.
  Deleted notes may also still exist in users' localStorage — a bulk sync
  from an intact client can re-upload them, which is a recovery path, not a
  substitute for backups.
- **Primary failover:** Atlas elects a new primary automatically; with
  `retryWrites=true&w=majority` most writes retry transparently. Expect a
  brief `/api/ready` 503 window; investigate if it does not settle in a few
  minutes.
- **Suspected credential leak:** rotate the database user (new user →
  deploy → delete old), tighten the IP allowlist, review Atlas access logs.
  Rotating `JWT_SECRET` logs everyone out; refresh-token hashes in the DB
  are not usable as tokens.

## First live-Mongo verification

The Mongo path is code-reviewed but not yet run against live MongoDB here.
Against a throwaway cluster (or local replica set), verify in order:

1. `npm run db:indexes` vs `-- --apply`; confirm unique/TTL indexes exist.
2. Start the server with `MONGODB_URI`; health shows Mongo mode;
   register/login/refresh/logout; duplicate email returns 409.
3. Create/patch/trash/restore/permanent-delete a note; confirm the
   tombstone appears in delta pull and expires ~90 days out.
4. Bulk-sync the same batch twice — second run creates no duplicates.
5. Two concurrent patches to one note: one wins, the other gets
   `409 VERSION_CONFLICT` with the server copy.
6. `mongodump`, restore into staging, run the integrity checks, and
   smoke-test CRUD + delta + bulk sync against the restored copy.
