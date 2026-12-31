# Quick Note App ✦ Anime Edition

A fast, joyful notes app with an original anime-inspired look: twelve
hand-drawn SVG mascots, twelve animated worlds (six bright, six dark),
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
- Persistence in `localStorage`; export/import notes as JSON (validated)
- Empty states and toast notifications with mascot reactions
- Power-up burst animation on save/pin; transformation flash on theme switch
- Animated particle backgrounds per theme; card entrance/hover animations;
  mascot idle bobbing and blinking
- Respects `prefers-reduced-motion` (still pose, opacity only); responsive
  layout; keyboard accessible with visible focus, labelled icon buttons,
  `aria-live` toasts and >=24px touch targets
- Mascot expression states bound to real state — idle (breathing/blinking),
  empty, success (save/pin/import celebration) and error — for all twelve mascots
- Per-theme celebration variants: ember sparks, ink wisps, orbiting twin
  orbs, lantern glow, blue lightning bolts and falling maple leaves
- Quick capture: type one line in the hero and press Enter to save a note;
  `Ctrl+K` jumps to search from anywhere
- **Per-note themes:** every new note can pick its own theme — the editor
  (New note / `Ctrl+N`) shows a picker with all twelve themes (mascot +
  palette preview), and quick capture has a theme button beside Capture
  (Enter still captures instantly with the current choice). The note's card
  wears its theme's background and mascot badge, and opening the note
  applies that theme's background, mascot and particles in the editor.
  "App theme" makes a note follow the global theme instead; older notes
  without a theme keep following the global theme. The choice persists in
  localStorage, round-trips through JSON export/import, and is stored by
  the backend API (`theme`, validated against the twelve theme ids)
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

## Tech stack

React 18 + Vite 5. No image assets — all artwork is inline SVG/CSS in code.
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
