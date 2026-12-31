# Quick Note App ✦ Anime Edition

A fast, joyful notes app with an original anime-inspired look: seventeen
hand-drawn SVG mascots, seventeen animated worlds (six bright, six dark,
five devotional),
sakura petals, speed lines, aura bursts and transformation-style theme
switches — wrapped around a complete notes app.

> **Original artwork note:** every mascot, scene and effect in this project was
> created from scratch in code (inline SVG + CSS) for this app, inspired by
> general anime aesthetics and tropes (chibi proportions, speed lines, sakura,
> power-up auras, starry skies). The dark collection takes only a general
> aesthetic direction (dark, black-and-white, powerful) from reference mood
> images — every mascot silhouette, costume and prop was invented for this
> app. No copyrighted characters, artwork, screenshots, or video clips are
> used or embedded anywhere.

## Features

- Create, edit and delete notes; pin/favourite; archive; trash with restore
  and delete-forever
- Markdown-lite rendering: `**bold**`, `*italic*`, `` `code` ``, `#` headings,
  `-` lists and `- [ ]` task items (HTML in notes is escaped, never injected)
- Tags with one-click tag filtering, live search across title/body/tags
- Note colours (7), word count, sort options (pinned/newest/title/length…)
- Persistence in `localStorage`; export/import notes as JSON (validated,
  5 MB / 5,000-note caps, per-note title/body caps mirroring the server,
  duplicate imports skipped with a report). Damaged saved data is
  quarantined under a `…:corrupt:<timestamp>` key before anything is
  overwritten, recoverable notes are kept, and a full/unavailable storage
  shows an error toast instead of failing silently
- Empty states (with one-tap starter prompts) and toast notifications with
  mascot reactions; trashing/archiving offers **Undo** in the toast
  (delete-forever keeps its explicit confirm)
- **Pause particles** toggle (persisted) stops the ambient background and
  idle motion; particles also stop while the tab is hidden
- Power-up burst animation on save/pin; transformation flash on theme switch
- Animated particle backgrounds per theme; card entrance/hover animations;
  mascot idle bobbing and blinking
- Respects `prefers-reduced-motion` (still pose, opacity only); responsive
  layout; keyboard accessible with visible focus, labelled icon buttons,
  `aria-live` toasts and >=24px touch targets
- Mascot expression states bound to real state — idle (breathing/blinking),
  empty, success (save/pin/import celebration) and error — for all seventeen mascots
- Per-theme celebration variants: ember sparks, ink wisps, orbiting twin
  orbs, lantern glow, blue lightning bolts and falling maple leaves
- Quick capture: type one line in the hero and press Enter to save a note;
  `Ctrl+K` jumps to search from anywhere
- **Per-note themes:** every new note can pick its own theme — the editor
  (New note / `Ctrl+N`) shows a picker with all seventeen themes (mascot +
  palette preview), and quick capture has a theme button beside Capture
  (Enter still captures instantly with the current choice). The note's card
  wears its theme's background and mascot badge, and opening the note
  applies that theme's background, mascot and particles in the editor.
  "App theme" makes a note follow the global theme instead; older notes
  without a theme keep following the global theme. The choice persists in
  localStorage, round-trips through JSON export/import, and is stored by
  the backend API (`theme`, validated against the seventeen theme ids)
- Each theme is a full token set (palette, type, radius, motion personality)
  with text contrast checked at 4.5:1 or better

## Themes & mascots (all original)

| Theme | Mascot | Mood |
|---|---|---|
| Sakura Library | Hana, cat-eared librarian | Falling petals, warm paper |
| Shadow Scroll | Kage, chibi ninja note-keeper | Speed lines, midnight ink |
| Starlight Scribe | Mimi, magical-girl scribe | Sparkles, transformation glow |
| Mecha Hangar | Rex, mecha pilot | Rising aura, steel sky |
| Bamboo Verse | Ren, samurai poet | Drifting leaves, calm ink |
| Star Cadet | Nova, space cadet | Shonen starfield, comet glow |
| Devil Pact | Vex, horned imp archivist | Black, bone-white & ember red |
| Twin Shadow | Yoru, shadow wolf pup | Ink shadows, moonlit white |
| Yin-Yang Dragon | Ryu, twin-dragon sprite | Balance of black & white scales |
| Gothic Hunter | Silas, lantern keeper | Fog, stone & lantern gold |
| Monarch's Domain | Kuro, hooded shadow sovereign | Void black, blue lightning |
| Crimson Samurai | Akari, crimson maple ronin | Black armour, falling red maple |
| Deepak Light | Deep, diya flame keeper | Warm gold, maroon, steady flame |
| Lotus Dawn | Kamal, lotus sprite | Pink petals, saffron, cream |
| Temple Morning | Ghanti, temple bell sprite | Sandstone, saffron, morning sky |
| Peacock Feather | Moru, peacock chick | Deep teal, blue, gold feather-eyes |
| Ganga Sunrise | Kalash, sunrise vessel sprite | Dawn orange over soft blue water |

The five devotional themes use original sacred motifs drawn in code (diya
flame, lotus, temple bell and shikhara silhouette, peacock feather, kalash
and conch). No deity is depicted; mascots are respectful symbolic companions.

**Theme default images — designer's own artwork:** every one of the 17
themes has an original layered SVG scene drawn in code by the design team
(`src/scenes.jsx`), and that artwork is the theme's DEFAULT image — shown in
the theme picker tiles, on note cards, in the editor and as the app
background, fully offline. Bright: cherry branch over library shelves,
moonlit bamboo rooftops with a hanging scroll, crescent moon over storybook
towers with a star wand, mecha hangar with an original robot silhouette,
bamboo forest with a verse scroll, ringed planet with a little rocket.
Dark: ember horns, moonlit shadow wolf, twin dragons orbiting a balance
orb, foggy lantern lane, lightning throne, maple + katana. Devotional
(sacred motifs only, no deity depicted): diya row under a temple arch,
lotus on a dawn pond, temple shikhara with bell and marigold garlands,
peacock feather fan, sunrise over ghat steps with boats and floating
diyas. Text contrast stays ≥4.5:1 over theme grounds and overlays
(test-enforced).

**Approved designer images (Devil Pact / Monarch's Domain / Crimson
Samurai):** Divit reviewed the 5-designer choice set on 31 Dec 2026 and
approved 8 dark-cinematic images — Devil Pact options 1–4 (default:
option 4, the handshake), Monarch's Domain options 3–4 (default: option
4, the gate), Crimson Samurai options 3–4 (default: option 4, kneeling
at the gate — calmer centre behind text than option 3's bright moon).
In designer mode these are the themes' backgrounds (app, cards, editor);
pick another approved image — or the drawn SVG scene — from the
thumbnail strip in the editor, per note or per theme. The Twin Shadow
wolf images were rejected by Divit and are not used. Hosting note: the
images are WebP binaries, the GitHub connector pushes UTF-8 text only,
and no static-hosting deploy exists yet, so they are embedded as base64
data URLs in lazy per-theme modules (`src/designerArt/`), resized to
864px wide / WebP q62 — 473 KB total for 8 images (originals 3.9 MB),
loaded only when that theme is shown, so the initial bundle does not
carry them. The SVG scene remains the loading/failure fallback; move
the images to static files (same ids) once a deploy exists.

**Optional photo library:** every theme carries a library of 4–6
free-licence photographs (84 total, Pexels + Unsplash; Peacock Feather
has 3 loadable options — a fourth candidate's image URL 404'd and was
dropped). Photos are NOT the default — tap “🎨 Designer art / 📷 Photo
bg” in the header to switch, then pick from the thumbnail strip in the
editor (choice persists per note or per theme). Photographers, source
pages and licences are credited in [CREDITS.md](CREDITS.md). A user's
own gallery photo still overrides both. No copyrighted characters or
artwork are reproduced anywhere.

**Your own gallery background:** in the editor, "📷 Gallery se photo
chuno" lets you set your own photo as the background of just that note or
of the whole theme, with a darkness slider for readability and a remove
option. The photo is resized/compressed on-device (max 1600px) and stored
only in this browser's IndexedDB — it never leaves the device, is excluded
from JSON export, and is not sent to the sync API (a synced note simply
falls back to its theme background on other devices).

## Tech stack

React 18 + Vite 5. Mascots and scenes are original inline SVG/CSS in code;
designer theme artwork is inline SVG (offline); optional photo library loads from the Pexels/Unsplash CDNs (see CREDITS.md).
Fonts load from Google Fonts with system-font fallbacks, so the app still
works offline. Note logic lives in framework-free modules (`src/store.js`,
`src/markdown.js`) so it can be unit-tested directly.

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
npm run preview  # preview the production build
```

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+K` | Focus search |
| `Ctrl+N` | New note |
| `Ctrl+S` | Save note (in editor) |
| `Esc` | Close editor / clear search & tag filter |

## Testing

```bash
npm test
```

Unit tests (Node's built-in test runner, no extra dependency) cover the note
store — CRUD, pin/archive/trash, search, tags, sorting, import/export
validation — and the markdown-lite parser, including HTML-escaping safety.

## Backend (Week 3 cloud sync)

A notes API lives in [`server/`](server/README.md): auth (bcrypt + JWT with
refresh-token rotation), notes CRUD with trash/restore, tags, search,
pagination, and a delta-sync protocol with last-write-wins conflict handling.
It mirrors the frontend note model exactly, runs with zero setup (in-memory
store), and persists to MongoDB when `MONGODB_URI` is set. See
[`server/README.md`](server/README.md) for how to run it and the sync
protocol; the OpenAPI spec is at `server/openapi.yaml`. The frontend does not
call it yet — wiring localStorage sync to the API is the Week 3 step.

## Deployment

See [`DEPLOY-CHECKLIST.md`](DEPLOY-CHECKLIST.md) — Vercel frontend
(`vercel.json` SPA fallback) and Render API blueprint (`render.yaml`,
free tier, `/api/health`). Not deployed yet; account/access steps blocked
on Divit are listed plainly in the checklist. Until sync is wired, notes
live in the browser's localStorage.

## Screenshots / GIF plan (not yet captured)

No screenshots are included yet — none have been generated, and placeholder
or fake images will not be added. Capture these from the real running app
(desktop 1440×900 and mobile 390×844, sample notes only — no personal
notes) and save under `docs/screenshots/`:

1. `01-notes-grid.png` — notes grid with pinned/tagged notes.
2. `02-editor-markdown.png` — editor with markdown formatting visible.
3. `03-search-tags.png` — search + tag filter applied.
4. `04-themes.png` — theme picker / a second theme applied.
5. `05-mascot-expressions.png` — mascot expressions (original art).
6. `06-trash-archive.png` — archive/trash view with restore.
7. `07-import-export.png` — import/export controls.
8. `08-mobile-grid.png` + `09-mobile-editor.png` — mobile layouts.
9. `demo.gif` (≤15s, ≤5 MB) — Ctrl+N quick capture → markdown note → pin →
   search finds it. Record from the real app only.

## Note-app feature set (31 Dec 2026)

Inspired by features Divit saw in other note apps, implemented in this
app's own design (no third-party branding or assets):

- Colourful cards with left colour bar, category tabs
  (All/Personal/Work/Other), pinned indicator, interactive checklist
  preview, lock icon + masked content, bottom navigation
  (Notes/Calendar/Chat/Journal/Themes/Export/Channels) and a floating
  new-note button; sticky-note masonry home layout toggle.
- Note lock: 3×3 pattern (at least 4 dots) with PIN fallback; the
  pattern/PIN verifier is stored hashed (SHA-256) on-device only, never
  in exports or sync. Locked notes are masked in cards, chat, journal,
  calendar and every export, and never sync.
- Calendar month view with notes/reminders on dates and a today list
  with times and checklist checkboxes.
- Reminders per note (date/time) with browser Notification API when
  permitted and an in-app toast fallback.
- Chat-style quick capture (message input + send button, colour-bar
  bubbles) and a journal view grouped by date.
- Channels/topics (Notes, To Do, Journal, Groceries, …) in a drawer;
  users can add their own channel.
- Checklists with strikethrough done items, toggleable from cards and
  the calendar.
- Add photos fast from the gallery or clipboard paste into a note, with
  editable captions (compressed on-device).
- Export: JSON backup, plain text, CSV spreadsheet, note images, and
  themes; JSON import (validated) plus text import helper.
- Sync on all devices: login/register + delta sync client wired to the
  existing backend (`src/sync.js`, auth + bulk/delta endpoints). It goes
  live when the backend is deployed and its URL is entered in
  Export & sync; until then notes stay safely on-device. Server-accepted
  fields only are sent — photos, lock state, category/channel/reminders
  and custom backgrounds stay local.
- Custom themes: 17-theme preview grid (Themes tab) on top of the
  existing per-note themes, designer artwork and photo library.
