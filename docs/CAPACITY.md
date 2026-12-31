# Capacity — quick-note-app (31 Dec 2026)

Full cross-project estimates, bottleneck order and upgrade triggers:
`docs/CAPACITY.md` in the NexStore-AI repo. This file is the notes slice.

- Frontend (Vercel Hobby): 100 GB/mo, 1M CDN requests/mo, non-commercial;
  dist ≈500 KB on disk. Local-first mode capacity = browser storage:
  localStorage ~5 MB typical ⇒ roughly 2,000–2,500 text notes of 2 KB
  before quota errors (custom backgrounds live in IndexedDB, excluded
  from JSON export). Quota/corruption must surface plainly, never lose
  notes silently (see SYSTEM-DESIGN gaps).
- API (Render free): shares the 750 instance-hour/workspace pool with the
  NexStore API — both cannot stay awake 24/7 (~1,460 h needed); sleeps
  after 15 min idle (~1 min wake); 512 MB RAM; 5 GB bandwidth/mo
  (≈1M small note-list responses). No keep-alive pingers on both APIs.
- Atlas M0: 512 MB, ~100 ops/sec, no backups, pauses after 30 days with
  zero connections. At ~2 KB/note ⇒ ~150k notes usable (1,000 users ×
  150 notes); storage binds long after Render hours/bandwidth.
- App caps in code: 300 req/min/IP, auth 20/15 min, body 1 MB, note list
  default 20/page.
- Upgrade triggers: sync actually wired + real users ⇒ paid Render
  (cold start on a notes app feels broken), Atlas >350 MB or any data
  you can't afford to lose ⇒ paid Atlas with backups + manual exports
  until then; commercial use ⇒ Vercel Pro.
