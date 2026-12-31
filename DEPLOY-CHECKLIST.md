# Quick Note App — Deploy Checklist (Vercel frontend + Render API + Atlas)

Status as of 31 Dec 2026: **not deployed.** Everything in this repo is ready
for a one-click-ish deploy once the blocked account steps below are done.
Nothing here requires a purchase: Vercel Hobby, Render free web service, and
MongoDB Atlas M0 are the intended free tiers (verify current free-tier terms
at signup; free Render services sleep when idle, so the first API request
after a pause is slow — expected, not a bug).

## Blocked on Divit (accounts/access — cannot be done by the team)

- [ ] Grant Vercel team/project access (or import the repo into Vercel himself).
- [ ] Create a Render account and connect the GitHub repo.
- [ ] Create a MongoDB Atlas account + free M0 cluster + database user, and
      allow network access from Render (Atlas IP access list).
- [ ] Choose a strong `JWT_SECRET` (≥32 random characters) and enter secret
      values in the Render dashboard only — never in git, chat, or screenshots.

## Honest current state — read before deploying

- The **frontend does not call the API yet** (no auth UI, no sync engine —
  `docs/SYSTEM-DESIGN.md` §10 gap G1, re-verified 31 Dec 2026). Deploying
  the frontend gives the full local-first notes app (localStorage);
  deploying the API gives a standalone, testable notes/sync backend.
  Cloud sync becomes real only when the client wiring lands. Do not claim
  synced notes until then.
- There are no seeded demo/admin accounts in this app; users register via
  the API. The password warning that applies here is the `JWT_SECRET` and
  the Atlas database-user password: both strong, unique, dashboard-only.

## 1. Database (Atlas)

- [ ] Create M0 cluster + database user; copy the connection string.
- [ ] After the API is up, run `npm run db:indexes` in `server/` against
      Atlas once (see `server/DATABASE.md`).

## 2. API on Render (blueprint: `render.yaml` at repo root)

- [ ] Render dashboard → New → Blueprint → pick this repo. It creates the
      `quick-note-app-api` free Node web service from `server/`
      (`npm ci` build, `npm start`, health check `/api/health`).
- [ ] Fill every `sync: false` env var in the dashboard (names only here):
      `JWT_SECRET` (≥32 random chars — production refuses weaker),
      `MONGODB_URI`, `CORS_ORIGINS` (the exact Vercel frontend origin,
      comma-separated if more than one; never `*` in production).
- [ ] ⚠️ **Do not skip `MONGODB_URI`:** without it the API runs in-memory
      and **loses all data on every restart/redeploy**, while still looking
      healthy (gap G8). The `/api/health` response reports the data mode —
      check it says Mongo, not memory (step 4).
- [ ] `PORT` is injected by Render; do not set it. `NODE_ENV=production`
      and token/bcrypt tuning defaults are preset in the blueprint.

## 3. Frontend on Vercel (`vercel.json` at repo root)

- [ ] Import the repo into Vercel with Root Directory = repo root
      (Vite preset; build `npm run build`, output `dist` — declared in
      `vercel.json`, which also carries the SPA fallback rewrite to
      `index.html`).
- [ ] No frontend env vars exist today (the client makes no API calls).
      When sync wiring lands, the API base URL must be added as a build-time
      `VITE_*` variable in Vercel settings — and never a secret, since
      `VITE_*` values ship to the browser.
- [ ] After the first deploy, set Render's `CORS_ORIGINS` to the exact
      Vercel production origin and redeploy the API.

## 4. Verify (health + smoke, in order)

- [ ] `GET https://<render-host>/api/health` → 200, and the reported data
      mode is Mongo (not memory). Retry after ~a minute if the free
      service was asleep.
- [ ] `GET https://<render-host>/api/ready` → 200 `ready`.
- [ ] Register a throwaway user via the API, create/list/search a note,
      trash + restore it, then delete the throwaway data if possible.
- [ ] Open the Vercel URL: notes grid, editor, themes/mascots, search and
      keyboard shortcuts work; create a note, refresh, confirm it persists
      (localStorage). Footer honesty text (notes live in the browser) is
      visible — it stays until sync is wired and verified.

## 5. Rollback

- Vercel: promote the previous deployment from the dashboard.
- Render: redeploy the previous commit from the service's deploy history.
- Data: Atlas M0 has no automated backups on the free tier — export before
  risky schema changes (`server/DATABASE.md`). Frontend notes are in each
  visitor's localStorage and are unaffected by deploys (export/import in
  the app is the user's backup path).
