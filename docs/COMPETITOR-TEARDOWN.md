# Competitor teardown — Capacities (notes) — 31 Dec 2026

Not previously covered in this repo (prior research: retention/undo notes).
Claims cited to Capacities' own pages read 31 Dec 2026.

## What Capacities does

- Notes as **typed objects**, not files: people/books/projects/ideas, each
  with structure, properties (dates, ratings, tags, links, numbers,
  checkboxes), templates for how new objects start, and list/gallery/
  table/card views [1][2].
- **Bi-directional links**: mentioning a person/project creates a two-way
  link; backlinks panel + graph view show the network [1][2].
- **Daily note as inbox**: one note per day, quick capture (incl. via
  WhatsApp/Telegram/email) lands there, every object is timestamped and
  linked to its day [1][2].
- Export promise: content exportable to Markdown/CSV/Word/HTML/LaTeX "at
  any time" [2]; AI assistant, tasks, calendar are Pro features, core
  objects/daily notes/search are in the free tier (secondary summary) [3].

## Do / Don't for quick-note-app

Do: daily-note capture inbox, lightweight templates, link/backlink between
notes, export-anytime guarantee. Don't: force an object-type schema on a
quick note (capture friction kills the funnel — see RETENTION-NOTES),
folder hierarchy as the only organisation, or AI features that send
private notes anywhere by default.

## Current state (verified 31 Dec 2026)

Local-first notes with tags/pin/archive/trash, search, markdown-lite,
starter prompts in the empty state, JSON export (custom backgrounds
excluded from export — `src/customBg.js`). No daily note, no note-to-note
links/backlinks, no templates beyond empty-state starters.

## 3 fixes

1. **APPLIED (docs): starter template pack + export guarantee** —
   `docs/NOTE-TEMPLATES.md` (new): copy-paste templates (daily log,
   meeting, study/recall, project) usable today in quick capture, plus
   the export-anytime rule any future format change must keep.
2. **SPEC-ONLY (code, client owner): daily note.** Exact change: a
   "Today" action (keyboard shortcut + button) opens/creates one note
   titled `YYYY-MM-DD` tagged `daily`, idempotent per local date;
   quick-capture appends a timestamped line when invoked from Today.
   Acceptance: pressing Today twice same day opens same note; date
   rollover creates a new one; works fully offline/localStorage.
3. **SPEC-ONLY (code, client owner): `[[note title]]` links + backlinks.**
   Exact change: markdown-lite renders `[[Title]]` as a link to the note
   with that exact title (plain text if none); note view lists
   "Linked from" by scanning titles at render (no schema change, no
   stored graph to corrupt). Acceptance: link navigates; renaming target
   degrades to plain text, never data loss; export keeps `[[Title]]`
   verbatim so Markdown export stays portable [2].

## Sources

[1] Capacities, product overview — https://capacities.io/product
[2] Capacities, facts about Capacities (updated 5 Oct 2026) — https://capacities.io/about/facts
[3] The Rundown, Capacities review (free vs Pro split) — https://www.therundown.ai/tools/capacities
