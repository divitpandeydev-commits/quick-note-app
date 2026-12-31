import React, { useEffect, useMemo, useRef, useState } from 'react';
import { THEMES, themeById, resolveNoteTheme, isThemeId, themeFamily } from './themes.js';
import { Burst } from './burst.jsx';
import { createNote, updateNote, toggleFlag, permanentlyDelete, filterNotes, allTags, wordCount, exportJSON, validateImport, normalizeTags, NOTE_COLORS, IMPORT_LIMITS } from './store.js';
import { loadNotesFrom, saveNotesTo, safeGet, safeSet } from './storage.js';
import { suggestTags, relatedNotes, smartSearch } from './smart.js';
import { renderMarkdownLite } from './markdown.js';
import { ThemeScene } from './scenes.jsx';
import { photosForTheme, resolvePhoto, loadPhotoThumbs } from './photoLibrary.js';
import { artForTheme, hasDesignerArt, resolveArtId, loadDesignerArt, SCENE_ART_ID } from './designerArt.js';
import { CATEGORIES, DEFAULT_CHANNELS, addChannel, parseChecklist, toggleChecklist, hashSecret, isValidPattern, exportText, exportCSV, exportThemesJSON, collectExportImages, dueReminders } from './features.js';
import { PatternLock, PinPad, CalendarView, ChatCapture, JournalView, ChannelsDrawer, ExportScreen, ThemePreviewGrid } from './screens.jsx';
import { createSyncClient } from './sync.js';
import { loadAllCustomBgs, saveCustomBg, deleteCustomBg, processImageFile, noteBgKey, themeBgKey, overlayRgba, clampOverlay, defaultBgSettings, normalizeBgSettings, dragToPos, pinchZoom, previewAspect, bgImgStyle, clampZoom } from './customBg.js';

const LS_NOTES = 'quick-note-app:notes:v1';
const LS_THEME = 'quick-note-app:theme:v1';
const LS_PARTICLES = 'quick-note-app:particles:v1';
const LS_BG_MODE = 'quick-note-app:bg-mode:v1'; // 'designer' (default) | 'photo'
const LS_PHOTO_CHOICE = 'quick-note-app:photo-choice:v1'; // themeId -> library photo id
const LS_ART_CHOICE = 'quick-note-app:art-choice:v1'; // themeId -> approved designer art id (or 'scene')
const VIEWS = [['notes', 'Notes', 'note'], ['pinned', 'Pinned', 'pin'], ['archive', 'Archive', 'archive'], ['trash', 'Trash', 'trash']];
const FONT_STYLES = [['mix', 'Mix'], ['typewriter', 'Typewriter'], ['italic', 'Italic'], ['smallcaps', 'Small caps'], ['normal', 'Normal']];
// Clean minimal line icons (own drawings, stroke = currentColor).
const ICON_PATHS = {
  note: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6',
  pin: 'M9 4h6l-1 7 3 3H7l3-3z M12 14v7',
  archive: 'M4 5h16v4H4z M6 9v10h12V9 M10 13h4',
  trash: 'M5 7h14 M10 7V4h4v3 M7 7l1 13h8l1-13 M10 11v5 M14 11v5',
  calendar: 'M5 6h14v14H5z M5 10h14 M8 3v4 M16 3v4',
  chat: 'M5 5h14v10H9l-4 4z M9 10h.01 M12.5 10h.01 M16 10h.01',
  journal: 'M7 3h12v18H7z M7 3v18 M10 8h6 M10 12h6',
  themes: 'M12 4a8 8 0 1 0 0 16c1.5 0 2-1 2-2s-.8-1.6-.8-2.6S14 13 15.5 13H18a2.5 2.5 0 0 0 2.5-2.5C20.5 6.5 16.7 4 12 4z M8 10h.01 M12 8h.01 M16 10h.01',
  download: 'M12 4v11 M7 11l5 5 5-5 M5 20h14',
  upload: 'M12 15V4 M7 8l5-5 5 5 M5 20h14',
  search: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M15.5 15.5L20 20',
  grid: 'M5 5h6v6H5z M13 5h6v6h-6z M5 13h6v6H5z M13 13h6v6h-6z',
  sticky: 'M6 4h12v12l-4 4H6z M14 20v-4h4',
  menu: 'M5 7h14 M5 12h14 M5 17h14',
  pencil: 'M5 19l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18z M14.5 6.5l3 3',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3 M6 11h12v9H6z M12 15v2',
  clock: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M12 9v3l2.5 2',
  camera: 'M5 8h3l2-2h4l2 2h3v11H5z M12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  eye: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  image: 'M5 5h14v14H5z M5 16l5-5 3 3 3-3 3 3 M9 9h.01',
  cloud: 'M7 18a4 4 0 1 1 .6-7.95A5.5 5.5 0 0 1 18 12a3.5 3.5 0 0 1-1 6z',
  pause: 'M9 5v14 M15 5v14',
  play: 'M8 5l11 7-11 7z',
};
function Icon({ name }) {
  return (<svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d={ICON_PATHS[name] || ICON_PATHS.note} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>);
}
const SORT_LABELS = { 'pinned-updated': 'Pinned, then newest', updated: 'Recently edited', created: 'Newest first', title: 'Title A–Z', words: 'Longest first' };

// Corrupted storage is quarantined before seeding (src/storage.js, G2/G3);
// the recovery result is kept so the UI can tell the user what happened.
let initialLoad = null;
function loadNotes() {
  if (!initialLoad) initialLoad = loadNotesFrom(localStorage, LS_NOTES);
  return initialLoad.notes;
}
// WAI-ARIA radio-group keyboard pattern: arrows move focus AND selection,
// Home/End jump; only the checked radio is in the Tab order (roving).
function radioKeyNav(e, values, current, onPick) {
  const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
  if (!keys.includes(e.key)) return;
  e.preventDefault();
  const i = Math.max(0, values.indexOf(current));
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? values.length - 1
    : (i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + values.length) % values.length;
  onPick(values[next]);
  e.currentTarget.closest('[role="radiogroup"]')
    ?.querySelectorAll('[role="radio"]')[next]?.focus();
}
const fmtDate = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function Particles({ type, scoped = false }) {
  const items = useMemo(() => Array.from({ length: type === 'speed' ? 14 : 18 }, (_, i) => ({
    left: (i * 37.7) % 100, delay: -((i * 1.37) % 14), dur: 7 + ((i * 53) % 9), size: 5 + ((i * 29) % 11), drift: ((i * 41) % 70) - 35,
  })), [type]);
  return <div className={`particles particles-${type}${scoped ? ' particles-scoped' : ''}`} aria-hidden="true">
    {items.map((p, i) => <span key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, width: p.size, height: type === 'speed' ? 2 : p.size, '--drift': `${p.drift}px` }} />)}
  </div>;
}


// Image with a designer-artwork fallback: if a remote photo fails to
// load (offline, CDN hiccup, hotlink block) the theme's drawn scene
// shows instead — a broken-image icon must never appear.
function SafeThumb({ src, themeId, className = '' }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`safe-thumb ${className}`} aria-hidden="true">
      <span className="safe-thumb-scene"><ThemeScene themeId={themeId} /></span>
      {src && !failed && (
        <img src={src} alt="" loading="eager" referrerPolicy="no-referrer"
          onError={() => setFailed(true)} />
      )}
    </span>
  );
}

// Grid of all 17 themes (artwork thumbnail + name + palette preview) plus a
// "follow app theme" choice (value null). Native buttons: Tab + Enter/Space
// work, and the current choice is announced via aria-checked.
function ThemePicker({ value, onPick, label = 'Choose a theme for this note', compact = false, bgMode = 'designer', themePhotoChoice = {}, designerArt = {} }) {
  const values = [null, ...THEMES.map((t) => t.id)];
  return (
    <div className={`note-theme-picker${compact ? ' compact' : ''}`} role="radiogroup" aria-label={label}
      onKeyDown={(e) => radioKeyNav(e, values, value, onPick)}>
      <button type="button" role="radio" aria-checked={value === null} tabIndex={value === null ? 0 : -1}
        className={`note-theme-option follow${value === null ? ' active' : ''}`}
        onClick={() => onPick(null)} title="Use the app theme and follow it when it changes">
        <span className="note-theme-follow-icon" aria-hidden="true">✦</span>
        <span className="note-theme-name">App theme</span>
      </button>
      {THEMES.map((t) => { return (
        <button key={t.id} type="button" role="radio" aria-checked={value === t.id} tabIndex={value === t.id ? 0 : -1}
          className={`note-theme-option${value === t.id ? ' active' : ''} has-art`}
          style={{ ...t.vars, background: `linear-gradient(150deg, ${t.vars['--bg2']}, ${t.vars['--bg3']})`, color: t.vars['--ink'] }}
          onClick={() => onPick(t.id)} title={`${t.name} — ${t.desc}`}
          aria-label={`${t.name} theme`}>
          <SafeThumb className="note-theme-thumb" themeId={t.id}
            src={designerArt[t.id]?.[resolveArtId(t.id, null)]} />
          <span className="note-theme-name">{t.name}</span>
        </button>
      ); })}
    </div>
  );
}

// User gallery background layer: transform-based render (object-fit +
// focal object-position + scale), so crop/zoom settings apply exactly.
function BgLayer({ src, settings, overlay }) {
  return (
    <div className="custom-bg-layer" aria-hidden="true">
      <img src={src} alt="" draggable={false} style={bgImgStyle(settings)} />
      <div className="custom-bg-shade" style={{ background: overlay }} />
    </div>
  );
}

// Drag to reposition, pinch or slider/buttons to zoom, fit-mode choice.
// Pointer Events cover touch (Android) and mouse (laptop) alike.
function BgAdjust({ src, settings, overlay, onChange }) {
  const s = normalizeBgSettings(settings);
  const boxRef = useRef(null);
  const pointers = useRef(new Map());
  const pinchStart = useRef(null);
  function onPointerDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchStart.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), settings: s };
    }
  }
  function onPointerMove(e) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return;
    if (pointers.current.size === 2 && pinchStart.current) {
      const [a, b] = [...pointers.current.values()];
      onChange(pinchZoom(pinchStart.current.settings, pinchStart.current.dist, Math.hypot(a.x - b.x, a.y - b.y)));
    } else if (pointers.current.size === 1) {
      onChange(dragToPos(s, e.clientX - prev.x, e.clientY - prev.y, box.width, box.height));
    }
  }
  const endPointer = (e) => { pointers.current.delete(e.pointerId); if (pointers.current.size < 2) pinchStart.current = null; };
  return (
    <div className="bg-adjust">
      <div ref={boxRef} className="bg-adjust-preview" role="application"
        aria-label="Background preview. Drag to choose which part of the photo shows; pinch or use the zoom slider."
        style={{ aspectRatio: String(previewAspect(s)) }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={endPointer} onPointerCancel={endPointer}>
        <BgLayer src={src} settings={s} overlay={overlay} />
        <span className="bg-adjust-hint">Drag · pinch to zoom</span>
      </div>
      <div className="bg-adjust-controls">
        <div className="custom-bg-scope" role="radiogroup" aria-label="Background fit">
          {[['cover', 'Cover'], ['contain', 'Contain'], ['fill', 'Fill']].map(([fit, label]) => (
            <button key={fit} type="button" role="radio" aria-checked={s.fit === fit}
              className={`chip${s.fit === fit ? ' active' : ''}`} onClick={() => onChange({ ...s, fit })}>{label}</button>
          ))}
        </div>
        <div className="bg-zoom-row">
          <button type="button" className="btn small" aria-label="Zoom out" onClick={() => onChange({ ...s, zoom: clampZoom(s.zoom - 0.2) })}>−</button>
          <input type="range" min="0.5" max="3" step="0.05" value={s.zoom} aria-label="Background zoom"
            onChange={(e) => onChange({ ...s, zoom: clampZoom(e.target.value) })} />
          <button type="button" className="btn small" aria-label="Zoom in" onClick={() => onChange({ ...s, zoom: clampZoom(s.zoom + 0.2) })}>＋</button>
          <span className="bg-zoom-val">{Math.round(s.zoom * 100)}%</span>
          <button type="button" className="btn small ghost" onClick={() => onChange(defaultBgSettings(s.aspect, 1))}>Reset</button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [notes, setNotes] = useState(loadNotes);
  const [themeId, setThemeId] = useState(() => {
    const saved = safeGet(localStorage, LS_THEME).value;
    return isThemeId(saved) ? saved : 'sakura';
  });
  // Ambient-motion pause (WCAG 2.2.2): user toggle, persisted; particles
  // also stop while the tab is hidden. prefers-reduced-motion still wins.
  const [particlesPaused, setParticlesPaused] = useState(
    () => safeGet(localStorage, LS_PARTICLES).value === 'paused');
  // Default theme image = designer's own artwork (scenes.jsx). The
  // free-licence photo is an optional alternate the user can switch to.
  const [fontStyle, setFontStyle] = useState(() => {
    const saved = safeGet(localStorage, 'quick-note-app:font-style:v1').value;
    return FONT_STYLES.some(([id]) => id === saved) ? saved : 'mix';
  });
  useEffect(() => { safeSet(localStorage, 'quick-note-app:font-style:v1', fontStyle); }, [fontStyle]);
  const [bgMode, setBgMode] = useState(
    () => (safeGet(localStorage, LS_BG_MODE).value === 'photo' ? 'photo' : 'designer'));
  // Per-theme chosen library photo (photo mode only); per-note choice
  // lives on the note as bgPhotoId and wins over the theme choice.
  const [themePhotoChoice, setThemePhotoChoice] = useState(() => {
    try { return JSON.parse(safeGet(localStorage, LS_PHOTO_CHOICE).value || '{}'); } catch { return {}; }
  });
  useEffect(() => { safeSet(localStorage, LS_PHOTO_CHOICE, JSON.stringify(themePhotoChoice)); }, [themePhotoChoice]);
  // Per-theme chosen approved designer image (designer mode); per-note
  // choice lives on the note as bgArtId and wins over the theme choice.
  // Loaded art data URLs, keyed themeId -> { artId: dataUrl }; themes
  // without approved art (or before load / on failure) show the SVG scene.
  const [themeArtChoice, setThemeArtChoice] = useState(() => {
    try { return JSON.parse(safeGet(localStorage, LS_ART_CHOICE).value || '{}'); } catch { return {}; }
  });
  useEffect(() => { safeSet(localStorage, LS_ART_CHOICE, JSON.stringify(themeArtChoice)); }, [themeArtChoice]);
  const [designerArt, setDesignerArt] = useState({});
  const [photoThumbs, setPhotoThumbs] = useState({});
  const thumbsRequested = useRef(new Set());
  function ensurePhotoThumbs(themeId) {
    if (thumbsRequested.current.has(themeId)) return;
    thumbsRequested.current.add(themeId);
    loadPhotoThumbs(themeId).then((map) => {
      if (Object.keys(map).length) setPhotoThumbs((prev) => ({ ...prev, [themeId]: map }));
      else thumbsRequested.current.delete(themeId);
    });
  }
  const artRequested = useRef(new Set());
  function ensureDesignerArt(themeId) {
    if (!hasDesignerArt(themeId) || artRequested.current.has(themeId)) return;
    artRequested.current.add(themeId);
    loadDesignerArt(themeId).then((map) => {
      if (Object.keys(map).length) setDesignerArt((prev) => ({ ...prev, [themeId]: map }));
      else artRequested.current.delete(themeId); // failed: scene stays, retry allowed
    });
  }
  const [tabHidden, setTabHidden] = useState(false);
  const [recovery] = useState(() => initialLoad);
  const [view, setView] = useState('notes');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState('pinned-updated');
  const [editing, setEditing] = useState(null); // draft object or null
  const [preview, setPreview] = useState(false);
  const [toast, setToast] = useState(null);
  const [burst, setBurst] = useState(0);
  const [transforming, setTransforming] = useState(null); // target theme id while flash plays
  const [editorClosing, setEditorClosing] = useState(false);
  const [quick, setQuick] = useState('');
  const [quickTheme, setQuickTheme] = useState(null); // null = follow app theme
  const [pickingQuickTheme, setPickingQuickTheme] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  // User's own gallery backgrounds (on-device only, IndexedDB): map of
  // 'note:<id>' / 'theme:<id>' -> data URL. Never uploaded or exported.
  const [customBgs, setCustomBgs] = useState({});
  const [bgScope, setBgScope] = useState('note'); // 'note' | 'theme'
  const bgFileRef = useRef(null);
  useEffect(() => { loadAllCustomBgs().then(setCustomBgs).catch(() => {}); }, []);
  // Crop/zoom settings for theme-scope gallery backgrounds (note-scope
  // settings live on the note itself as bgSettings).
  const [themeBgSettings, setThemeBgSettings] = useState(() => {
    try { return JSON.parse(safeGet(localStorage, 'quick-note-app:bg-settings:v1').value || '{}'); } catch { return {}; }
  });
  useEffect(() => { safeSet(localStorage, 'quick-note-app:bg-settings:v1', JSON.stringify(themeBgSettings)); }, [themeBgSettings]);
  const [editorError, setEditorError] = useState('');
  const [screen, setScreen] = useState('notes');
  const [category, setCategory] = useState('All');
  const [channel, setChannel] = useState('Notes');
  const [channels, setChannels] = useState(() => { try { return JSON.parse(safeGet(localStorage, 'quick-note-app:channels:v1').value || 'null') || [...DEFAULT_CHANNELS]; } catch { return [...DEFAULT_CHANNELS]; } });
  useEffect(() => { safeSet(localStorage, 'quick-note-app:channels:v1', JSON.stringify(channels)); }, [channels]);
  const [layout, setLayout] = useState(() => safeGet(localStorage, 'quick-note-app:layout:v1').value === 'sticky' ? 'sticky' : 'grid');
  useEffect(() => { safeSet(localStorage, 'quick-note-app:layout:v1', layout); }, [layout]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(() => new Set());
  const [lockPrompt, setLockPrompt] = useState(null);
  const [lockMode, setLockMode] = useState('pattern');
  const [monthCursor, setMonthCursor] = useState(() => new Date());
  const [syncBase, setSyncBase] = useState(() => safeGet(localStorage, 'quick-note-app:sync-base:v1').value || import.meta.env.VITE_API_URL || '');
  const [syncEmail, setSyncEmail] = useState(''); const [syncPassword, setSyncPassword] = useState('');
  const [syncStatus, setSyncStatus] = useState(syncBase ? 'Sync server set — sign in to sync across devices.' : 'Local only — deploy the backend and enter its URL to sync across devices.');
  const photoFileRef = useRef(null);
  const searchRef = useRef(null); const fileRef = useRef(null); const toastTimer = useRef(null);
  const quickRef = useRef(null); const bodyRef = useRef(null); const openerRef = useRef(null);

  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
  const ambientOn = !particlesPaused && !tabHidden;
  const saveFailedRef = useRef(false);
  useEffect(() => {
    const res = saveNotesTo(localStorage, LS_NOTES, notes);
    if (!res.ok && !saveFailedRef.current) {
      saveFailedRef.current = true;
      showToast('Browser storage is full or unavailable — notes are kept in this tab only. Export JSON to keep a copy.', 'error');
    } else if (res.ok) saveFailedRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes]);
  useEffect(() => { safeSet(localStorage, LS_THEME, themeId); }, [themeId]);
  // PWA/browser chrome follows the selected theme (theme-color meta).
  useEffect(() => {
    const bg = themeById(themeId).vars['--bg1'];
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
    document.body.style.background = bg;
  }, [themeId]);
  useEffect(() => { safeSet(localStorage, LS_PARTICLES, particlesPaused ? 'paused' : 'on'); }, [particlesPaused]);
  useEffect(() => { safeSet(localStorage, LS_BG_MODE, bgMode); }, [bgMode]);
  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  // One honest message if saved data was damaged (never silent data loss).
  useEffect(() => {
    if (!recovery || recovery.status === 'ok' || recovery.status === 'fresh') return;
    if (recovery.status === 'recovered') {
      showToast(`Recovered your notes — ${recovery.dropped} damaged entr${recovery.dropped === 1 ? 'y was' : 'ies were'} set aside${recovery.backupKey ? ' and the original was preserved in browser storage' : ''}.`, 'error');
    } else {
      showToast(recovery.backupKey
        ? 'Saved notes were damaged, so a fresh notebook was started. The original data was preserved in browser storage.'
        : 'Saved notes were damaged and could not be backed up — download the recovery copy below before closing this tab.', 'error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (window.matchMedia('(pointer: fine)').matches) quickRef.current?.focus(); }, []);

  // Search uses on-device smart ranking (title/tags weighted, typo-tolerant);
  // with no query the chosen sort order applies as before.
  const visible = useMemo(() => {
    const base = filterNotes(notes, { view, query: '', tag, sort });
    const scoped = base.filter((n) => (category === 'All' || n.category === category) && (channel === 'All channels' || n.channel === channel));
    return query.trim() ? smartSearch(scoped, query).map((r) => r.note) : scoped;
  }, [notes, view, query, tag, sort, category, channel]);
  const draftNote = useMemo(() => (editing ? { ...editing, tags: normalizeTags(editing.tags) } : null), [editing]);
  const tagSuggestions = useMemo(() => (draftNote ? suggestTags(draftNote, notes) : []), [draftNote, notes]);
  const related = useMemo(() => (draftNote ? relatedNotes(draftNote, notes, 4) : []), [draftNote, notes]);
  const tags = useMemo(() => allTags(notes), [notes]);
  const counts = useMemo(() => ({
    notes: notes.filter((n) => !n.archived && !n.trashed).length,
    pinned: notes.filter((n) => n.pinned && !n.archived && !n.trashed).length,
    archive: notes.filter((n) => n.archived && !n.trashed).length,
    trash: notes.filter((n) => n.trashed).length,
  }), [notes]);

  function showToast(msg, mood = 'idle', action = null) {
    setToast({ msg, mood, action, key: Date.now() });
    clearTimeout(toastTimer.current);
    // Undo toasts stay longer: long enough to notice, read and act.
    toastTimer.current = setTimeout(() => setToast(null), action ? 6500 : 3200);
  }
  function powerUp(msg) { setBurst(Date.now()); showToast(msg, 'success'); }

  function switchTheme(id) {
    if (id === themeId) return;
    setTransforming(id);
    setTimeout(() => { setThemeId(id); setTimeout(() => setTransforming(null), 420); }, 260);
  }
  // New notes start on the current app theme; the editor's theme picker is
  // right there to change it before saving (one tap, or ignore and write).
  function newNote() { openerRef.current = document.activeElement; setPreview(false); setEditorError(''); setEditing(createNote({ color: 'sakura', theme: themeId })); }
  function openNote(note) {
    if (note.locked && !unlocked.has(note.id)) { setLockPrompt(note); setLockMode('pattern'); return; }
    openerRef.current = document.activeElement; setPreview(false); setEditorError(''); setEditing({ ...note, tags: note.tags.join(', ') });
  }
  async function verifyLock(secret) {
    const stored = safeGet(localStorage, 'quick-note-app:lock-hash:v1').value;
    if (!stored) { showToast('No pattern/PIN set yet — set one in the editor lock section.', 'error'); return; }
    const hash = await hashSecret(secret, 'quick-note-lock');
    if (hash === stored && lockPrompt) {
      setUnlocked((prev) => new Set(prev).add(lockPrompt.id));
      setEditing({ ...lockPrompt, tags: lockPrompt.tags.join(', ') }); setLockPrompt(null);
    } else showToast('Wrong pattern/PIN — note stays locked.', 'error');
  }
  async function setLockSecret(secret) {
    safeSet(localStorage, 'quick-note-app:lock-hash:v1', await hashSecret(secret, 'quick-note-lock'));
    showToast('Lock pattern/PIN saved on this device only.');
  }
  useEffect(() => {
    const tick = () => {
      for (const n of dueReminders(notes, Date.now())) {
        if ('Notification' in window && Notification.permission === 'granted') new Notification('Quick Note reminder', { body: n.locked ? 'Locked note reminder' : (n.title || n.body.slice(0, 80)) });
        showToast('Reminder: ' + (n.locked ? 'Locked note' : (n.title || 'Note')));
        setNotes((prev) => updateNote(prev, n.id, { reminderDone: true }));
      }
    };
    const id = setInterval(tick, 30000); tick(); return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes]);
  function download(name, content, type = 'text/plain') { const url = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 500); }
  function handleExport(kind) {
    if (kind === 'json') return exportNotes();
    if (kind === 'text') return download('quick-notes.txt', exportText(notes));
    if (kind === 'csv') return download('quick-notes.csv', exportCSV(notes), 'text/csv');
    if (kind === 'themes') return download('quick-note-themes.json', exportThemesJSON(THEMES, { themeId, themePhotoChoice, themeArtChoice }), 'application/json');
    if (kind === 'images') {
      const imgs = collectExportImages(notes);
      if (!imgs.length) { showToast('No note photos to export yet.', 'error'); return; }
      imgs.forEach((im, i) => { const a = document.createElement('a'); a.href = im.src; a.download = 'note-photo-' + (i + 1) + '.jpg'; a.click(); });
      showToast('Exporting ' + imgs.length + ' photo(s).');
    }
  }
  async function handleSync(action) {
    if (!syncBase.trim()) { setSyncStatus('Enter the deployed backend URL first (Render URL). Notes stay local until then.'); return; }
    safeSet(localStorage, 'quick-note-app:sync-base:v1', syncBase.trim());
    const client = createSyncClient({ baseUrl: syncBase.trim() });
    try {
      setSyncStatus('Working…');
      if (action === 'register') await client.register(syncEmail, syncPassword);
      if (action === 'login' || action === 'register') await client.login(syncEmail, syncPassword);
      if (action === 'logout') { await client.logout(); setSyncStatus('Signed out. Notes remain on this device.'); return; }
      const result = await client.syncNow(notes.filter((n) => !n.locked));
      if (result?.notes) setNotes((prev) => { const locked = prev.filter((n) => n.locked); const ids = new Set(result.notes.map((n) => n.id)); return [...result.notes.map((n) => createNote(n)), ...locked.filter((n) => !ids.has(n.id))]; });
      setSyncStatus('Synced ✓');
    } catch (e) { setSyncStatus('Sync failed: ' + (e.message || e) + ' — notes are safe on this device.'); }
  }
  async function attachPhotos(files) {
    if (!editing || !files?.length) return;
    const added = [];
    for (const f of [...files].slice(0, 6)) { const r = await processImageFile(f); if (r.ok) added.push({ src: r.dataUrl, caption: f.name.replace(/.[^.]+$/, '') }); }
    if (added.length) setEditing({ ...editing, photos: [...(editing.photos || []), ...added].slice(0, 12) });
    showToast(added.length ? added.length + ' photo(s) added to note' : 'Could not add that photo.');
  }
  function closeEditor() {
    if (!editing || editorClosing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setEditing(null); openerRef.current?.focus?.(); return; }
    setEditorClosing(true);
    setTimeout(() => { setEditing(null); setEditorClosing(false); openerRef.current?.focus?.(); }, 170);
  }
  function addSuggestedTag(t) {
    if (!editing) return;
    const current = normalizeTags(editing.tags);
    if (!current.includes(t)) setEditing({ ...editing, tags: [...current, t].join(', ') });
  }
  function openRelated(note) {
    // Don't silently drop unsaved edits when jumping to a related note.
    const saved = notes.find((n) => n.id === editing?.id);
    const dirty = editing && (editing.title.trim() || editing.body.trim())
      && (!saved || saved.title !== editing.title || saved.body !== editing.body
        || (saved.theme || null) !== (editing.theme || null)
        || saved.tags.join(', ') !== normalizeTags(editing.tags).join(', '));
    if (dirty) { showToast('Save this note first, then open the related one.', 'error'); return; }
    openNote(note);
  }
  function quickCapture(e) {
    e.preventDefault();
    const text = quick.trim(); if (!text) return;
    setNotes((prev) => [createNote({ title: text, body: '', theme: quickTheme, category: category === 'All' ? 'Personal' : category, channel: channel === 'All channels' ? 'Notes' : channel }), ...prev]);
    setQuick(''); setView('notes'); powerUp('Captured ✓');
  }
  function saveDraft() {
    if (!editing) return;
    if (!editing.title.trim() && !editing.body.trim()) {
      // Inline error tied to both fields (aria-describedby) + focus to the
      // title, so the problem is found where it must be fixed — not only
      // in a transient toast.
      setEditorError('Write something first — a title or a few words in the body, even one line counts.');
      document.getElementById('editor-title')?.focus();
      return;
    }
    setEditorError('');
    const exists = notes.some((n) => n.id === editing.id);
    setNotes((prev) => exists ? updateNote(prev, editing.id, editing) : [createNote(editing), ...prev]);
    closeEditor();
    powerUp(exists ? 'Note saved ✓' : 'New note created ✓');
  }
  async function pickCustomBg(file) {
    if (!file || !editing) return;
    const result = await processImageFile(file);
    if (!result.ok) { showToast(result.error, 'error'); return; }
    const themeIdForBg = resolveNoteTheme(editing, themeId).id;
    const key = bgScope === 'theme' ? themeBgKey(themeIdForBg) : noteBgKey(editing.id);
    const saved = await saveCustomBg(key, result.dataUrl);
    if (!saved.ok) { showToast(saved.error, 'error'); return; }
    setCustomBgs((prev) => ({ ...prev, [key]: result.dataUrl }));
    // Smart default: cover-fit centred on the photo, note sized to its aspect.
    const defaults = defaultBgSettings(result.width, result.height);
    if (bgScope === 'note') setEditing({ ...editing, bgCustom: true, bgSettings: defaults });
    else setThemeBgSettings((prev) => ({ ...prev, [themeIdForBg]: defaults }));
    powerUp(bgScope === 'theme'
      ? 'Your photo is now this theme\'s background — saved on this device only.'
      : 'Your photo is this note\'s background — saved on this device only.');
  }
  async function removeCustomBg() {
    if (!editing) return;
    const themeIdForBg = resolveNoteTheme(editing, themeId).id;
    const key = bgScope === 'theme' ? themeBgKey(themeIdForBg) : noteBgKey(editing.id);
    await deleteCustomBg(key);
    setCustomBgs((prev) => { const next = { ...prev }; delete next[key]; return next; });
    if (bgScope === 'note') setEditing({ ...editing, bgCustom: false });
    showToast('Background removed — back to the theme background.');
  }
  function act(note, flag, msg) {
    setNotes((prev) => toggleFlag(prev, note.id, flag));
    if (flag === 'pinned' && !note.pinned) { powerUp(msg); return; }
    // Reversible-but-disruptive actions get an Undo in the toast instead
    // of making the user hunt through Trash/Archive (user control &
    // freedom); permanent delete keeps its explicit confirm.
    const undoable = (flag === 'trashed' || flag === 'archived') && !note[flag];
    showToast(msg, 'idle', undoable ? {
      label: 'Undo',
      onAction: () => { setNotes((prev) => toggleFlag(prev, note.id, flag)); showToast('Undone — note is back.'); },
    } : null);
  }
  function exportNotes() {
    const blob = new Blob([exportJSON(notes)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'quick-notes.json'; a.click();
    URL.revokeObjectURL(url); showToast('Notes exported as JSON.');
  }
  async function importNotes(file) {
    if (!file) return;
    if (file.size > IMPORT_LIMITS.maxBytes) {
      showToast(`Import failed: that file is over ${Math.round(IMPORT_LIMITS.maxBytes / 1_000_000)} MB. Split it and import in parts.`, 'error');
      return;
    }
    setImporting(true);
    const result = validateImport(await file.text(), notes);
    setImporting(false);
    if (!result.ok) { showToast(`Import failed: ${result.error} Check the file and try again.`, 'error'); return; }
    setNotes((prev) => [...result.notes, ...prev]);
    const skipped = result.skippedDuplicates
      ? ` Skipped ${result.skippedDuplicates} duplicate${result.skippedDuplicates === 1 ? '' : 's'} you already had.` : '';
    powerUp(`Imported ${result.notes.length} note${result.notes.length === 1 ? '' : 's'}!${skipped}`);
  }
  function downloadRecovery() {
    if (!recovery?.rawBackup) return;
    const url = URL.createObjectURL(new Blob([recovery.rawBackup], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'quick-notes-recovery.json'; a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
      else if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); newNote(); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); if (editing) saveDraft(); }
      else if (e.key === 'Escape') { if (pickingQuickTheme) setPickingQuickTheme(false); else if (editing) closeEditor(); else { setQuery(''); setTag(''); } }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const emptyText = query || tag ? 'No notes match that search.'
    : view === 'trash' ? 'Trash is empty'
    : view === 'archive' ? 'Nothing archived yet.'
    : view === 'pinned' ? 'No pinned notes yet.'
    : 'No notes yet';
  const emptyHint = '';
  const editingTheme = editing ? resolveNoteTheme(editing, themeId) : theme;
  // Background precedence: note's own gallery photo > theme gallery photo >
  // designer's own theme artwork (default) — or the free-licence theme
  // photo when the user switches bgMode to 'photo' — > gradient.
  const editingCustomBg = editing
    ? (editing.bgCustom && customBgs[noteBgKey(editing.id)]) || customBgs[themeBgKey(editingTheme.id)] || null
    : null;
  const editingBgIsNote = Boolean(editing?.bgCustom && customBgs[noteBgKey(editing.id)]);
  const editingBgSettings = normalizeBgSettings(
    editingBgIsNote ? editing.bgSettings : themeBgSettings[editingTheme.id]);
  function changeBgSettings(next) {
    if (bgScope === 'theme' && !editingBgIsNote) {
      setThemeBgSettings((prev) => ({ ...prev, [editingTheme.id]: next }));
    } else if (editing) {
      setEditing({ ...editing, bgSettings: next });
    }
  }
  const editingOverlay = overlayRgba(editingTheme.vars['--bg1'], editing?.bgOverlay);
  const appCustomBg = customBgs[themeBgKey(theme.id)] || null;
  const photoBg = (t, note = null) => {
    if (bgMode !== 'photo' || !t) return null;
    const lib = resolvePhoto(t.id, note?.bgPhotoId || themePhotoChoice[t.id]);
    return lib ? `url('${lib.url}')` : t.vars['--photo-image'] || null;
  };
  // Approved designer image for a theme/note in designer mode, as a CSS
  // url(); null until its lazy chunk loads (SVG scene shows meanwhile),
  // when the user chose the scene, or for themes without approved art.
  const artBg = (t, note = null) => {
    if (bgMode !== 'designer' || !t) return null;
    const artId = resolveArtId(t.id, note?.bgArtId || themeArtChoice[t.id]);
    const url = artId && designerArt[t.id]?.[artId];
    return url ? `url("${url}")` : null;
  };
  // Fetch art chunks only for themes actually on screen.
  useEffect(() => {
    ensureDesignerArt(themeId);
    if (editing) { ensureDesignerArt(resolveNoteTheme(editing, themeId).id); ensurePhotoThumbs(resolveNoteTheme(editing, themeId).id); }
    for (const n of visible) if (n.theme) ensureDesignerArt(n.theme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeId, editing?.theme, visible]);
  const appBgImage = !appCustomBg ? (photoBg(theme) || artBg(theme)) : null;
  const appVars = {
    ...theme.vars,
    '--bg-image': appBgImage || 'none',
  };

  return (
    <div className={`app font-${fontStyle}${particlesPaused ? ' motion-paused' : ''}`} data-font-style={fontStyle} style={appVars} data-theme={theme.id}>
      {appCustomBg
        ? <BgLayer src={appCustomBg} settings={themeBgSettings[theme.id]} overlay={overlayRgba(theme.vars['--bg1'], 0.82)} />
        : !artBg(theme) && <ThemeScene themeId={theme.id} className="app-scene" />}
      <a className="skip-link" href="#notes-main">Skip to notes</a>
      {ambientOn && <Particles type={theme.particles} />}
      {ambientOn && <div className="speedlines" aria-hidden="true" />}
      {transforming && (() => { const target = themeById(transforming); const fam = themeFamily(target); return (
        <div className={`transform-flash flash-${fam}`} aria-hidden="true" style={target.vars}>
          <p>{target.name}</p>
        </div> ); })()}
      {burst > 0 && <div className="burst" key={burst} aria-hidden="true" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setBurst(0); }}><Burst color={theme.vars['--accent2']} variant={theme.celebration || 'burst'} /></div>}

      <header className="hero panel">
        <div className="hero-text">
          <h1>Quick Note <span>App</span></h1>
          <p className="tagline">{theme.name}</p>
          <form className="quick-capture" onSubmit={quickCapture}>
            <label className="sr-only" htmlFor="quick-capture">Quick capture a note</label>
            <input id="quick-capture" ref={quickRef} value={quick} onChange={(e) => setQuick(e.target.value)}
              placeholder="Quick note…" autoComplete="off" name="quick-capture" />
            <button className="btn primary quick-capture-btn" type="submit">Capture</button>
            <button className="btn quick-theme-btn" type="button" aria-haspopup="true" aria-expanded={pickingQuickTheme}
              onClick={() => setPickingQuickTheme((v) => !v)}
              title="Choose the theme for this quick note (Enter still captures instantly)">
              <span className="theme-dot" aria-hidden="true" style={{ background: resolveNoteTheme({ theme: quickTheme }, themeId).vars['--accent'] }} />
              <span className="quick-theme-name">{quickTheme ? themeById(quickTheme).name : 'App theme'}</span>
            </button>
          </form>
          {pickingQuickTheme && (
            <div className="quick-theme-panel">
              
              <ThemePicker compact bgMode={bgMode} themePhotoChoice={themePhotoChoice} designerArt={designerArt} value={quickTheme} label="Choose a theme for this quick note"
                onPick={(id) => { setQuickTheme(id); setPickingQuickTheme(false); quickRef.current?.focus(); }} />
            </div>
          )}
          <div className="hero-actions">
            <button className="btn primary" onClick={newNote}>＋ New note</button>
            <details className="more-menu"><summary className="btn text-btn">More</summary><div className="more-menu-body">
            <button className="btn" onClick={exportNotes}><Icon name="download" /> Export</button>
            <button className="btn" disabled={importing} aria-busy={importing} onClick={() => fileRef.current?.click()}>{importing ? 'Importing…' : <><Icon name="upload" /> Import</>}</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Import notes JSON file" onChange={(e) => { importNotes(e.target.files[0]); e.target.value = ''; }} />
            <button className="btn" type="button" aria-pressed={particlesPaused}
              onClick={() => setParticlesPaused((v) => !v)}
              title="Pause or resume the ambient particle background and idle motion">
              {particlesPaused ? <><Icon name="play" /> Motion</> : <><Icon name="pause" /> Motion</>}
            </button>
            <button className="btn" type="button" aria-pressed={bgMode === 'photo'}
              onClick={() => setBgMode((m) => (m === 'designer' ? 'photo' : 'designer'))}
              title="Theme background: designer's own artwork (default) or the free-licence photo alternate">
              {bgMode === 'designer' ? <><Icon name="themes" /> Art</> : <><Icon name="camera" /> Photo</>}
            </button>
            <span className="font-setting" role="radiogroup" aria-label="Text style">
              <span className="font-setting-label">Text</span>
              {FONT_STYLES.map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={fontStyle === id}
                  className={`font-option font-option-${id}${fontStyle === id ? ' active' : ''}`}
                  onClick={() => setFontStyle(id)}>{label}</button>
              ))}
            </span>
            </div></details>
          </div>
          {recovery?.rawBackup && (
            <p className="recovery-banner" role="alert">
              Your previous saved notes were damaged and could not be backed up in this browser.
              <button className="btn small" type="button" onClick={downloadRecovery}>Download recovery copy</button>
            </p>
          )}
        </div>
      </header>

      <nav className="toolbar panel" aria-label="Note filters">
        <div className="views">
          {VIEWS.map(([id, label, icon]) => (
            <button key={id} className={view === id ? 'active' : ''} aria-pressed={view === id} onClick={() => setView(id)}><Icon name={icon} /> {label} <b>{counts[id]}</b></button>
          ))}
        </div>
        <label className="search"><Icon name="search" /> <input ref={searchRef} type="search" name="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search…" aria-label="Search notes" /></label>
        
        <label className="sort"><span>Sort</span>
          <select name="sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort notes">
            {Object.entries(SORT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </nav>

      <div className="category-tabs" role="tablist" aria-label="Note categories">
        {CATEGORIES.map((c) => <button key={c} role="tab" aria-selected={category === c} className={category === c ? 'active' : ''} onClick={() => setCategory(c)}>{c}</button>)}
        <span className="view-toggle" role="group" aria-label="Home layout">
          <button className={layout === 'grid' ? 'active' : ''} aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}><Icon name="grid" /> Cards</button>
          <button className={layout === 'sticky' ? 'active' : ''} aria-pressed={layout === 'sticky'} onClick={() => setLayout('sticky')}><Icon name="sticky" /> Sticky</button>
        </span>
        <button onClick={() => setDrawerOpen(true)}><Icon name="menu" /> {channel}</button>
      </div>
      {tags.length > 0 && (
        <div className="tagbar" role="group" aria-label="Filter by tag">
          <button className={!tag ? 'chip active' : 'chip'} aria-pressed={!tag} onClick={() => setTag('')}>All tags</button>
          {tags.map(({ tag: t, count }) => (
            <button key={t} className={tag === t ? 'chip active' : 'chip'} aria-pressed={tag === t} aria-label={`Filter by tag ${t}`} onClick={() => setTag(tag === t ? '' : t)}>#{t} · {count}</button>
          ))}
        </div>
      )}

      {screen === 'calendar' && <section className="panel screen-panel"><h2>Calendar</h2><CalendarView notes={notes.filter((n) => !n.trashed)} monthCursor={monthCursor} setMonthCursor={setMonthCursor} onOpen={openNote} onToggleCheck={(note, itemIndex, item, nextBody) => setNotes((p) => updateNote(p, note.id, { body: nextBody ?? toggleChecklist(note.body, item?.lineIndex ?? itemIndex) }))} /></section>}
      {screen === 'chat' && <section className="panel screen-panel"><h2>Chat capture · {channel}</h2><ChatCapture notes={visible} onOpen={openNote} onSend={(text) => { setNotes((p) => [createNote({ title: '', body: text, theme: themeId, category: category === 'All' ? 'Personal' : category, channel: channel === 'All channels' ? 'Notes' : channel }), ...p]); powerUp('Sent to notes ✓'); }} /></section>}
      {screen === 'journal' && <section className="panel screen-panel"><h2>Journal</h2><JournalView notes={notes.filter((n) => !n.trashed && !n.archived)} onOpen={openNote} /></section>}
      {screen === 'themes' && <section className="panel screen-panel"><h2>Themes</h2><ThemePreviewGrid themes={THEMES} activeId={themeId} onPick={(id) => switchTheme(id)} /></section>}
      {screen === 'export' && <section className="panel screen-panel"><h2>Export &amp; sync</h2>
        <ExportScreen counts={{ notes: notes.length, images: collectExportImages(notes).length, themes: THEMES.length }} onExport={handleExport} onImport={(file) => importNotes(file)} syncPanel={(
          <div className="sync-box"><h3>Sync on all devices</h3><p>{syncStatus}</p>
            <input aria-label="Sync server URL" placeholder="Backend URL (e.g. https://quick-note-api.onrender.com)" value={syncBase} onChange={(e) => setSyncBase(e.target.value)} />
            <input aria-label="Sync email" type="email" placeholder="Email" value={syncEmail} onChange={(e) => setSyncEmail(e.target.value)} />
            <input aria-label="Sync password" type="password" placeholder="Password" value={syncPassword} onChange={(e) => setSyncPassword(e.target.value)} />
            <div className="hero-actions"><button className="btn" onClick={() => handleSync('register')}>Create account + sync</button><button className="btn primary" onClick={() => handleSync('login')}>Sign in + sync</button><button className="btn" onClick={() => handleSync('sync')}>Sync now</button><button className="btn" onClick={() => handleSync('logout')}>Sign out</button></div>
            <p>Locked notes never sync.</p>
          </div>)} />
      </section>}
      {screen === 'notes' && (<>
      <main id="notes-main" tabIndex={-1}>
        {visible.length === 0 ? (
          <section className="empty panel view-enter" key={view}>
            <div className="empty-icon" aria-hidden="true"><Icon name="note" /></div>
            <h2>{emptyText}</h2>
            
            {(query || tag) && <button className="btn primary" onClick={() => { setQuery(''); setTag(''); searchRef.current?.focus(); }}>Clear search &amp; tag</button>}
            {view === 'pinned' && !query && !tag && <button className="btn primary" onClick={() => setView('notes')}>Browse all notes</button>}
            {view === 'notes' && !query && !tag && <>
              <button className="btn primary" onClick={newNote}>Write your first note</button>
              <p className="empty-starters-label"></p>
              <div className="empty-starters">
                {['Today I learned…', 'Idea: ', 'Remember to…'].map((prompt) => (
                  <button key={prompt} className="chip" type="button"
                    onClick={() => { setQuick(prompt); quickRef.current?.focus(); }}>{prompt}</button>
                ))}
              </div>
            </>}
          </section>
        ) : (
          <section className={`grid view-enter${layout === 'sticky' ? ' sticky' : ''}`} key={view + layout}>
            {visible.map((note, i) => { const nt = note.theme ? themeById(note.theme) : null;
              const cardCustom = (note.bgCustom && customBgs[noteBgKey(note.id)]) || (nt && customBgs[themeBgKey(nt.id)]) || null;
              const cardBgSettings = normalizeBgSettings(
                note.bgCustom && customBgs[noteBgKey(note.id)] ? note.bgSettings : nt && themeBgSettings[nt.id]);
              const cardPhoto = nt ? photoBg(nt, note) : null;
              const cardArt = nt ? artBg(nt, note) : null;
              const cardImage = cardPhoto || cardArt;
              const cardBg = cardCustom
                ? `linear-gradient(160deg, ${nt?.vars['--bg2'] || '#222'}, ${nt?.vars['--card'] || '#333'} 72%)`
                : cardImage
                  ? `linear-gradient(${nt.vars['--bg-overlay']}, ${nt.vars['--bg-overlay']}), ${cardImage} center/cover no-repeat, linear-gradient(160deg, ${nt.vars['--bg2']}, ${nt.vars['--card']} 72%)`
                  : nt ? `linear-gradient(160deg, ${nt.vars['--bg2']}, ${nt.vars['--card']} 72%)` : undefined;
              return (
              <article key={note.id} className={`card color-${note.color}${nt ? ' card-themed' : ''}`}
                style={nt
                  ? { ...nt.vars, animationDelay: `${Math.min(i, 8) * 30}ms`, background: cardBg, color: nt.vars['--ink'], borderColor: nt.vars['--accent'] }
                  : { animationDelay: `${Math.min(i, 8) * 30}ms` }}>
                {cardCustom
                  ? <BgLayer src={cardCustom} settings={cardBgSettings} overlay={overlayRgba(nt?.vars['--bg1'], note.bgOverlay)} />
                  : nt && !cardImage && <ThemeScene themeId={nt.id} className="card-scene" />}
                <div className="card-top">
                  <h2>{note.title || 'Untitled note'}</h2>
                  {nt && <span className="card-theme-badge" title={`${nt.name} theme`}><span className="theme-dot" aria-hidden="true" style={{ background: nt.vars['--accent'] }} /><span>{nt.name}</span></span>}
                  {note.pinned && <span className="pin-badge" role="img" aria-label="Pinned"><Icon name="pin" /></span>}
                </div>
                <div className="card-meta-row"><span>{note.category}</span><span>#{note.channel}</span>{note.reminderAt && <span><Icon name="clock" /> {new Date(note.reminderAt).toLocaleString()}</span>}{note.locked && <span><Icon name="lock" /> Locked</span>}</div>
                {note.locked && !unlocked.has(note.id)
                  ? <div className="card-body locked-mask" aria-label="Locked note content hidden">••••••••••••••••••••<br />••••••••••••<br /><button className="btn small" onClick={() => openNote(note)}><Icon name="lock" /> Unlock</button></div>
                  : <>
                    {parseChecklist(note.body).length > 0 && <ul className="card-checklist">{parseChecklist(note.body).slice(0, 6).map((item) => <li key={item.lineIndex}><label className={item.done ? 'done' : ''}><input type="checkbox" checked={item.done} onChange={() => setNotes((p) => updateNote(p, note.id, { body: toggleChecklist(note.body, item.lineIndex) }))} />{item.text}</label></li>)}</ul>}
                    <div className="card-body" dangerouslySetInnerHTML={{ __html: renderMarkdownLite(note.body) || '<p><em>No content yet.</em></p>' }} />
                    {note.photos?.length > 0 && <div className="card-photos">{note.photos.map((ph, i) => <figure key={i}><img src={ph.src} alt={ph.caption || 'Note photo'} loading="lazy" />{ph.caption && <figcaption>{ph.caption}</figcaption>}</figure>)}</div>}
                  </>}
                {note.tags.length > 0 && <div className="card-tags">{note.tags.map((t) => <button key={t} aria-label={`Filter by tag ${t}`} onClick={() => setTag(t)}>#{t}</button>)}</div>}
                <footer>
                  <span>{fmtDate(note.updatedAt)} · {wordCount(note.body)} words</span>
                  <div className="card-actions">
                    {view !== 'trash' && <>
                      <button title="Edit" aria-label={`Edit note ${note.title || 'Untitled'}`} onClick={() => openNote(note)}><Icon name="pencil" /></button>
                      <button title={note.pinned ? 'Unpin' : 'Pin'} aria-label={`${note.pinned ? 'Unpin' : 'Pin'} note ${note.title || 'Untitled'}`} aria-pressed={note.pinned} onClick={() => act(note, 'pinned', note.pinned ? 'Unpinned.' : 'Pinned')}><Icon name="pin" /></button>
                      <button title={note.archived ? 'Unarchive' : 'Archive'} aria-label={`${note.archived ? 'Unarchive' : 'Archive'} note ${note.title || 'Untitled'}`} aria-pressed={note.archived} onClick={() => act(note, 'archived', note.archived ? 'Restored from archive.' : 'Archived.')}><Icon name="archive" /></button>
                      <button title="Move to trash" aria-label={`Move note ${note.title || 'Untitled'} to trash`} onClick={() => act(note, 'trashed', 'Moved to trash.')}><Icon name="trash" /></button>
                    </>}
                    {view === 'trash' && <>
                      <button title="Restore" aria-label={`Restore note ${note.title || 'Untitled'}`} onClick={() => act(note, 'trashed', 'Restored from trash!')}>↩ Restore</button>
                      {confirmDeleteId === note.id
                        ? <button className="danger" aria-label={`Confirm delete forever ${note.title || 'Untitled'}`} onClick={() => { setNotes((p) => permanentlyDelete(p, note.id)); setConfirmDeleteId(null); showToast('Deleted forever.', 'error'); }}>Confirm delete?</button>
                        : <button title="Delete forever" aria-label={`Delete note ${note.title || 'Untitled'} forever`} onClick={() => setConfirmDeleteId(note.id)}>✖ Forever</button>}
                    </>}
                  </div>
                </footer>
              </article>
            ); })}
          </section>
        )}
      </main></>)}

      <footer className="app-footer panel"><span>Quick Note · {theme.name}</span></footer>

      {editing && (
        <div className={`modal-backdrop${editorClosing ? ' backdrop-closing' : ''}`} onClick={closeEditor}>
          <section className={`modal panel modal-themed${editorClosing ? ' modal-closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="editor-heading" onClick={(e) => e.stopPropagation()}
            style={{ ...editingTheme.vars, background: editingCustomBg
              ? `linear-gradient(160deg, ${editingTheme.vars['--bg2']}, ${editingTheme.vars['--bg1']} 60%, ${editingTheme.vars['--bg3']})`
              : `linear-gradient(${editingTheme.vars['--bg-overlay'] || 'transparent'}, ${editingTheme.vars['--bg-overlay'] || 'transparent'}), ${photoBg(editingTheme, editing) || artBg(editingTheme, editing) || 'none'} center/cover no-repeat, linear-gradient(160deg, ${editingTheme.vars['--bg2']}, ${editingTheme.vars['--bg1']} 60%, ${editingTheme.vars['--bg3']})`, color: editingTheme.vars['--ink'] }}
            onKeyDown={(e) => { if (e.key !== 'Tab') return; const f = e.currentTarget.querySelectorAll('button,input,textarea,select,[tabindex]'); const list = [...f].filter((el) => !el.disabled); if (!list.length) return; const first = list[0]; const last = list[list.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }}>
            {editingCustomBg
              ? <BgLayer src={editingCustomBg} settings={editingBgSettings} overlay={editingOverlay} />
              : !artBg(editingTheme, editing) && <ThemeScene themeId={editingTheme.id} className="editor-scene" />}
            {ambientOn && <Particles type={editingTheme.particles} scoped />}
            <h2 id="editor-heading" className="sr-only">Note editor</h2>
            {!editingCustomBg && (photoBg(editingTheme, editing) || artBg(editingTheme, editing)) && (
              <div className="editor-photo-banner" aria-hidden="true"
                style={{ backgroundImage: photoBg(editingTheme, editing) || artBg(editingTheme, editing) }} />
            )}
            <div className="modal-head">
              <input className="title-input" id="editor-title" autoFocus value={editing.title} name="title" autoComplete="off"
                aria-invalid={Boolean(editorError)} aria-describedby={editorError ? 'editor-error' : undefined}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); bodyRef.current?.focus(); } }} placeholder="Note title…" aria-label="Note title"
                onChange={(e) => { setEditorError(''); setEditing({ ...editing, title: e.target.value }); }} />
              <button className="btn ghost" onClick={closeEditor} aria-label="Close editor">✖</button>
            </div>
            {editorError && <p className="editor-error" id="editor-error" role="alert">{editorError}</p>}
            <details className="more-options"><summary>Options</summary>
            <ThemePicker compact bgMode={bgMode} themePhotoChoice={themePhotoChoice} designerArt={designerArt} value={editing.theme || null} onPick={(id) => setEditing({ ...editing, theme: id })} />
            <div className="custom-bg-box">
              {hasDesignerArt(editingTheme.id) && (<>
              <p className="note-theme-label">Art</p>
              <div className="photo-library-strip" role="radiogroup" aria-label={`Choose designer art for ${editingTheme.name}`}>
                {artForTheme(editingTheme.id).map((a) => {
                  const current = editing.bgArtId || themeArtChoice[editingTheme.id];
                  const active = resolveArtId(editingTheme.id, current) === a.id;
                  const thumb = designerArt[editingTheme.id]?.[a.id];
                  return (
                    <button key={a.id} type="button" role="radio" aria-checked={active}
                      className={`photo-library-thumb designer-art-thumb${active ? ' active' : ''}`}
                      title={`${a.label} — ${a.desc}${a.isDefault ? ' (default)' : ''}`}
                      aria-label={`Use designer art: ${a.label}${a.isDefault ? ' (default)' : ''}`}
                      onClick={() => {
                        setBgMode('designer');
                        if (bgScope === 'theme') setThemeArtChoice((prev) => ({ ...prev, [editingTheme.id]: a.id }));
                        else setEditing({ ...editing, theme: editingTheme.id, bgArtId: a.id });
                      }}>
                      {thumb ? <img src={thumb} alt="" loading="eager" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : <span className="designer-art-loading">{a.label}</span>}
                    </button>
                  );
                })}
                {(() => {
                  const current = editing.bgArtId || themeArtChoice[editingTheme.id];
                  const active = current === SCENE_ART_ID;
                  return (
                    <button type="button" role="radio" aria-checked={active}
                      className={`photo-library-thumb designer-art-thumb${active ? ' active' : ''}`}
                      title="Drawn SVG scene (offline fallback)"
                      aria-label="Use the drawn SVG scene instead of a designer image"
                      onClick={() => {
                        setBgMode('designer');
                        if (bgScope === 'theme') setThemeArtChoice((prev) => ({ ...prev, [editingTheme.id]: SCENE_ART_ID }));
                        else setEditing({ ...editing, theme: editingTheme.id, bgArtId: SCENE_ART_ID });
                      }}>
                      <span className="designer-art-scene" aria-hidden="true"><ThemeScene themeId={editingTheme.id} /></span>
                    </button>
                  );
                })()}
              </div>
              </>)}
              <p className="note-theme-label">Photos</p>
              <div className="photo-library-strip" role="radiogroup" aria-label={`Choose a free library photo for ${editingTheme.name}`}>
                {photosForTheme(editingTheme.id).map((p) => {
                  const active = (editing.bgPhotoId || themePhotoChoice[editingTheme.id]) === p.id
                    || (!editing.bgPhotoId && !themePhotoChoice[editingTheme.id] && photosForTheme(editingTheme.id)[0]?.id === p.id);
                  return (
                    <button key={p.id} type="button" role="radio" aria-checked={active}
                      className={`photo-library-thumb${active ? ' active' : ''}`}
                      title={`${p.title} — ${p.photographer} (${p.source}, ${p.licence})`}
                      aria-label={`Use photo: ${p.title} by ${p.photographer}`}
                      onClick={() => {
                        setBgMode('photo');
                        if (bgScope === 'theme') setThemePhotoChoice((prev) => ({ ...prev, [editingTheme.id]: p.id }));
                        else setEditing({ ...editing, theme: editingTheme.id, bgPhotoId: p.id });
                      }}>
                      <SafeThumb className="photo-strip-img" themeId={editingTheme.id} src={photoThumbs[editingTheme.id]?.[p.id] || p.thumb} />
                    </button>
                  );
                })}
              </div>
              <p className="note-theme-label">Background</p>
              <div className="custom-bg-row">
                <div className="custom-bg-scope" role="radiogroup" aria-label="Apply background to">
                  <button type="button" role="radio" aria-checked={bgScope === 'note'} className={`chip${bgScope === 'note' ? ' active' : ''}`} onClick={() => setBgScope('note')}>This note</button>
                  <button type="button" role="radio" aria-checked={bgScope === 'theme'} className={`chip${bgScope === 'theme' ? ' active' : ''}`} onClick={() => setBgScope('theme')}>Whole theme</button>
                </div>
                <button type="button" className="btn small" onClick={() => bgFileRef.current?.click()}><Icon name="camera" /> Gallery</button>
                <input ref={bgFileRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a background photo from your gallery"
                  onChange={(e) => { pickCustomBg(e.target.files?.[0]); e.target.value = ''; }} />
                {((bgScope === 'note' && editing.bgCustom) || (bgScope === 'theme' && customBgs[themeBgKey(editingTheme.id)])) && (
                  <button type="button" className="btn small ghost" onClick={removeCustomBg}>Remove</button>
                )}
              </div>
              {editingCustomBg && (
                <BgAdjust src={editingCustomBg} settings={editingBgSettings} overlay={editingOverlay} onChange={changeBgSettings} />
              )}
              {editingCustomBg && (
                <label className="custom-bg-slider">Darkness
                  <input type="range" min="0.45" max="0.95" step="0.01" value={clampOverlay(editing.bgOverlay)}
                    aria-label="Background overlay darkness"
                    onChange={(e) => setEditing({ ...editing, bgOverlay: clampOverlay(e.target.value) })} />
                </label>
              )}
            </div>
            </details>
            <div className="editor-tools">
              <div className="color-row" role="radiogroup" aria-label="Note colour"
                onKeyDown={(e) => radioKeyNav(e, NOTE_COLORS, editing.color, (c) => setEditing({ ...editing, color: c }))}>
                {NOTE_COLORS.map((c) => (
                  <button key={c} role="radio" aria-checked={editing.color === c} tabIndex={editing.color === c ? 0 : -1} aria-label={`${c} colour`}
                    className={`swatch color-${c}${editing.color === c ? ' active' : ''}`} onClick={() => setEditing({ ...editing, color: c })} />
                ))}
              </div>
              <button className="btn small" onClick={() => setPreview(!preview)}>{preview ? <><Icon name="pencil" /> Write</> : <><Icon name="eye" /> Preview</>}</button>
              <span className="wordcount">{wordCount(editing.body)} words</span>
            </div>
            {preview
              ? <div className="preview card-body" dangerouslySetInnerHTML={{ __html: renderMarkdownLite(editing.body) || '<p><em>Nothing to preview yet.</em></p>' }} />
              : <textarea ref={bodyRef} value={editing.body} rows={10} aria-label="Note body" name="body"
                  aria-invalid={Boolean(editorError)} aria-describedby={editorError ? 'editor-error' : undefined}
                  placeholder={'Write…' }
                  onChange={(e) => { setEditorError(''); setEditing({ ...editing, body: e.target.value }); }} />}
            <div className="editor-fields">
              <label>Category<select value={editing.category || 'Personal'} onChange={(e) => setEditing({ ...editing, category: e.target.value })}><option>Personal</option><option>Work</option><option>Other</option></select></label>
              <label>Channel<select value={editing.channel || 'Notes'} onChange={(e) => setEditing({ ...editing, channel: e.target.value })}>{channels.map((c) => <option key={c.name || c} value={c.name || c}>{c.name || c}</option>)}</select></label>
              <label>Reminder<input type="datetime-local" value={editing.reminderAt ? new Date(editing.reminderAt - new Date(editing.reminderAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''} onChange={(e) => { const v = e.target.value ? new Date(e.target.value).getTime() : null; setEditing({ ...editing, reminderAt: v, reminderDone: false }); if (v && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission(); }} /></label>
              <label>Lock note<span><input type="checkbox" checked={Boolean(editing.locked)} onChange={(e) => setEditing({ ...editing, locked: e.target.checked })} /> Pattern/PIN required to open</span></label>
            </div>
            {editing.locked && <div className="custom-bg-box"><p className="note-theme-label">Pattern / PIN</p>
              <PatternLock title="Set lock pattern" onComplete={(seq) => { if (isValidPattern(seq)) setLockSecret(seq.join('-')); else showToast('Pattern needs at least 4 dots.', 'error'); }} onCancel={() => {}} />
              <PinPad onSubmit={(pin) => setLockSecret('pin:' + pin)} onCancel={() => {}} /></div>}
            <div className="custom-bg-box" onPaste={(e) => { const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/')); if (files.length) { e.preventDefault(); attachPhotos(files); } }}>
              <p className="note-theme-label">Photos</p>
              <button type="button" className="btn small" onClick={() => photoFileRef.current?.click()}><Icon name="camera" /> Add photo</button>
              <input ref={photoFileRef} type="file" accept="image/*" multiple className="sr-only" aria-label="Add photos to note" onChange={(e) => { attachPhotos(e.target.files); e.target.value = ''; }} />
              {editing.photos?.length > 0 && <div className="card-photos">{editing.photos.map((ph, i) => <figure key={i}><img src={ph.src} alt={ph.caption || 'Note photo'} /><figcaption><input aria-label="Photo caption" value={ph.caption} onChange={(e) => setEditing({ ...editing, photos: editing.photos.map((x, j) => j === i ? { ...x, caption: e.target.value } : x) })} /><button type="button" className="btn small ghost" aria-label="Remove photo" onClick={() => setEditing({ ...editing, photos: editing.photos.filter((_, j) => j !== i) })}>✖</button></figcaption></figure>)}</div>}
            </div>
            <label className="tags-input">Tags
              <input value={editing.tags} name="tags" autoComplete="off" placeholder="ideas, study, story" onChange={(e) => setEditing({ ...editing, tags: e.target.value })} />
            </label>
            {tagSuggestions.length > 0 && (
              <div className="smart-box">
                <p className="smart-label">✦ Tags</p>
                <div className="smart-chips">
                  {tagSuggestions.map(({ tag: t, reason }) => (
                    <button key={t} type="button" className="chip smart-chip" title={reason}
                      aria-label={`Add suggested tag ${t} (${reason})`} onClick={() => addSuggestedTag(t)}>＋ #{t}</button>
                  ))}
                </div>
              </div>
            )}
            {related.length > 0 && (
              <div className="smart-box">
                <p className="smart-label">Related</p>
                <ul className="related-list">
                  {related.map(({ note: rel, reason }) => (
                    <li key={rel.id}>
                      <button type="button" className="related-item" onClick={() => openRelated(rel)}
                        aria-label={`Open related note ${rel.title || 'Untitled'} (${reason})`}>
                        <b>{rel.title || 'Untitled note'}</b>
                        <span>{reason}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="modal-actions">
              <label className="pin-toggle"><input type="checkbox" checked={editing.pinned} onChange={(e) => setEditing({ ...editing, pinned: e.target.checked })} /> Pin this note</label>
              <button className="btn" onClick={closeEditor}>Cancel</button>
              <button className="btn primary" onClick={saveDraft}>Save</button>
            </div>
          </section>
        </div>
      )}

      <ChannelsDrawer open={drawerOpen} channels={channels} active={channel} counts={Object.fromEntries(channels.map((c) => { const n = c.name || c; return [n, notes.filter((x) => x.channel === n && !x.trashed).length]; }))} onClose={() => setDrawerOpen(false)} onPick={(name) => { setChannel(name); setDrawerOpen(false); setScreen('notes'); }} onAdd={(name) => setChannels((prev) => addChannel(prev, name))} />
      {lockPrompt && <div className="modal-backdrop"><section className="modal panel" role="dialog" aria-modal="true" aria-label="Unlock note">
        <h2>{lockPrompt.title || 'Locked note'}</h2><p>Draw your pattern to unlock.</p>
        {lockMode === 'pattern' ? <PatternLock title="Draw a lock pattern" onComplete={(seq) => verifyLock(seq.join('-'))} onCancel={() => setLockPrompt(null)} />
          : <PinPad onSubmit={(pin) => verifyLock('pin:' + pin)} onCancel={() => setLockPrompt(null)} />}
        <button className="btn" onClick={() => setLockMode(lockMode === 'pattern' ? 'pin' : 'pattern')}>{lockMode === 'pattern' ? 'Use PIN instead' : 'Use pattern instead'}</button>
      </section></div>}
      <button className="fab" aria-label="New note" onClick={newNote}><Icon name="pencil" /></button>
      <nav className="bottom-nav" aria-label="Main">
        {[['notes', 'Notes', 'note'], ['calendar', 'Calendar', 'calendar'], ['chat', 'Chat', 'chat'], ['journal', 'Journal', 'journal'], ['themes', 'Themes', 'themes'], ['export', 'Export', 'download']].map(([id, label, icon]) => (
          <button key={id} className={screen === id ? 'active' : ''} aria-current={screen === id ? 'page' : undefined} onClick={() => setScreen(id)}><Icon name={icon} /><span>{label}</span></button>))}
        <button onClick={() => setDrawerOpen(true)}><Icon name="menu" /><span>Channels</span></button>
      </nav>
      <div aria-live={toast?.mood === 'error' ? 'assertive' : 'polite'} aria-atomic="true">
        {toast && (
          <div className={`toast toast-${toast.mood}`} key={toast.key} role={toast.mood === 'error' ? 'alert' : 'status'}>
            <span className="toast-icon" aria-hidden="true">{toast.mood === 'error' ? '!' : toast.mood === 'success' ? '✓' : 'i'}</span><span>{toast.msg}</span>
            {toast.action && (
              <button type="button" className="btn small toast-action"
                onClick={() => { const a = toast.action; setToast(null); a.onAction(); }}>{toast.action.label}</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
