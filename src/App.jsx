import React, { useEffect, useMemo, useRef, useState } from 'react';
import { THEMES, Mascot, Burst } from './mascots.jsx';
import { themeById, resolveNoteTheme, isThemeId, themeFamily, FAMILY_FLASH } from './themes.js';
import { createNote, updateNote, toggleFlag, permanentlyDelete, filterNotes, allTags, wordCount, exportJSON, validateImport, normalizeTags, NOTE_COLORS, IMPORT_LIMITS } from './store.js';
import { loadNotesFrom, saveNotesTo, safeGet, safeSet } from './storage.js';
import { suggestTags, relatedNotes, smartSearch } from './smart.js';
import { renderMarkdownLite } from './markdown.js';
import { expressionForState } from './expression.js';
import { ThemeScene } from './scenes.jsx';
import { photosForTheme, resolvePhoto } from './photoLibrary.js';
import { artForTheme, hasDesignerArt, resolveArtId, loadDesignerArt, SCENE_ART_ID } from './designerArt.js';
import { loadAllCustomBgs, saveCustomBg, deleteCustomBg, processImageFile, noteBgKey, themeBgKey, overlayRgba, clampOverlay, defaultBgSettings, normalizeBgSettings, dragToPos, pinchZoom, previewAspect, bgImgStyle, clampZoom } from './customBg.js';

const LS_NOTES = 'quick-note-app:notes:v1';
const LS_THEME = 'quick-note-app:theme:v1';
const LS_PARTICLES = 'quick-note-app:particles:v1';
const LS_BG_MODE = 'quick-note-app:bg-mode:v1'; // 'designer' (default) | 'photo'
const LS_PHOTO_CHOICE = 'quick-note-app:photo-choice:v1'; // themeId -> library photo id
const LS_ART_CHOICE = 'quick-note-app:art-choice:v1'; // themeId -> approved designer art id (or 'scene')
const VIEWS = [['notes', '📓 Notes'], ['pinned', '📌 Pinned'], ['archive', '🗄 Archive'], ['trash', '🗑 Trash']];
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

// Grid of all 17 themes (mascot + name + palette preview) plus a
// "follow app theme" choice (value null). Native buttons: Tab + Enter/Space
// work, and the current choice is announced via aria-checked.
function ThemePicker({ value, onPick, label = 'Choose a theme for this note', compact = false, bgMode = 'designer', themePhotoChoice = {} }) {
  const values = [null, ...THEMES.map((t) => t.id)];
  return (
    <div className={`note-theme-picker${compact ? ' compact' : ''}`} role="radiogroup" aria-label={label}
      onKeyDown={(e) => radioKeyNav(e, values, value, onPick)}>
      <button type="button" role="radio" aria-checked={value === null} tabIndex={value === null ? 0 : -1}
        className={`note-theme-option follow${value === null ? ' active' : ''}`}
        onClick={() => onPick(null)} title="Use the app theme and follow it when it changes">
        <span className="note-theme-follow-icon" aria-hidden="true">✦</span>
        <span className="note-theme-name">App theme</span>
        <span className="note-theme-who">follows global</span>
      </button>
      {THEMES.map((t) => { const lib = bgMode === 'photo' ? resolvePhoto(t.id, themePhotoChoice[t.id]) : null; const photo = lib ? `url('${lib.url}')` : null; return (
        <button key={t.id} type="button" role="radio" aria-checked={value === t.id} tabIndex={value === t.id ? 0 : -1}
          className={`note-theme-option${value === t.id ? ' active' : ''}${photo ? ' has-photo' : ' has-art'}`}
          style={{ ...t.vars, background: photo
            ? `linear-gradient(${t.vars['--bg-overlay']}, ${t.vars['--bg-overlay']}), ${photo} center/cover no-repeat, linear-gradient(150deg, ${t.vars['--bg2']}, ${t.vars['--bg3']})`
            : `linear-gradient(150deg, ${t.vars['--bg2']}, ${t.vars['--bg3']})`, color: t.vars['--ink'] }}
          onClick={() => onPick(t.id)} title={`${t.name} — ${t.who}. ${t.desc}`}
          aria-label={`${t.name} theme, with ${t.who}`}>
          {photo
            ? <span className="note-theme-thumb" aria-hidden="true" style={{ backgroundImage: photo }} />
            : <span className="note-theme-thumb scene-thumb" aria-hidden="true"><ThemeScene themeId={t.id} /></span>}
          <Mascot id={t.mascot} size={compact ? 40 : 52} decorative />
          <span className="note-theme-name">{t.name}</span>
          <span className="note-theme-dots" aria-hidden="true">
            <i style={{ background: t.vars['--accent'] }} /><i style={{ background: t.vars['--accent2'] }} /><i style={{ background: t.vars['--card'] }} />
          </span>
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
        <span className="bg-adjust-hint">✋ Drag karke photo ghumao · pinch = zoom</span>
      </div>
      <div className="bg-adjust-controls">
        <div className="custom-bg-scope" role="radiogroup" aria-label="Background fit">
          {[['cover', 'Cover (poora bhare)'], ['contain', 'Contain (poori photo)'], ['fill', 'Fill (kheench ke)']].map(([fit, label]) => (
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
    return query.trim() ? smartSearch(base, query).map((r) => r.note) : base;
  }, [notes, view, query, tag, sort]);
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
  function openNote(note) { openerRef.current = document.activeElement; setPreview(false); setEditorError(''); setEditing({ ...note, tags: note.tags.join(', ') }); }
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
    setNotes((prev) => [createNote({ title: text, body: '', theme: quickTheme }), ...prev]);
    setQuick(''); setView('notes'); powerUp('Captured — power up! ✦');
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
    powerUp(exists ? 'Note saved — power up! ✦' : 'New note created — power up! ✦');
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
      ? 'Your photo is now this theme\'s background — saved on this device only. 🖼'
      : 'Your photo is this note\'s background — saved on this device only. 🖼');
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
    : view === 'trash' ? 'Trash is empty. Clean sweep, hero!'
    : view === 'archive' ? 'Nothing archived yet.'
    : view === 'pinned' ? 'No pinned notes yet.'
    : 'No notes yet — your first adventure page awaits!';
  const emptyHint = query || tag ? 'Try another keyword, or clear the search and tag filter.'
    : view === 'archive' ? 'Archive a note from its card and old quests will rest here.'
    : view === 'pinned' ? 'Pin an important note from its card and it will wait for you here.'
    : view === 'trash' ? 'Trashed notes land here before they are gone for good.'
    : 'Type one line in quick capture above and press Enter — that is all it takes.';
  const heroMood = expressionForState({ toastMood: toast?.mood, isEmpty: visible.length === 0, isEditing: !!editing });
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
    if (editing) ensureDesignerArt(resolveNoteTheme(editing, themeId).id);
    for (const n of visible) if (n.theme) ensureDesignerArt(n.theme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeId, editing?.theme, visible]);
  const appBgImage = !appCustomBg ? (photoBg(theme) || artBg(theme)) : null;
  const appVars = {
    ...theme.vars,
    '--bg-image': appBgImage || 'none',
  };

  return (
    <div className={`app${particlesPaused ? ' motion-paused' : ''}`} style={appVars} data-theme={theme.id}>
      {appCustomBg
        ? <BgLayer src={appCustomBg} settings={themeBgSettings[theme.id]} overlay={overlayRgba(theme.vars['--bg1'], 0.82)} />
        : !artBg(theme) && <ThemeScene themeId={theme.id} className="app-scene" />}
      <a className="skip-link" href="#notes-main">Skip to notes</a>
      {ambientOn && <Particles type={theme.particles} />}
      {ambientOn && <div className="speedlines" aria-hidden="true" />}
      {transforming && (() => { const target = themeById(transforming); const fam = themeFamily(target); return (
        <div className={`transform-flash flash-${fam}`} aria-hidden="true" style={target.vars}>
          <Mascot id={target.mascot} size={150} mood="success" decorative /><p>{FAMILY_FLASH[fam]}</p>
        </div> ); })()}
      {burst > 0 && <div className="burst" key={burst} aria-hidden="true" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setBurst(0); }}><Burst color={theme.vars['--accent2']} variant={theme.celebration || 'burst'} /></div>}

      <header className="hero panel">
        <div className="hero-mascot"><Mascot id={theme.mascot} size={118} mood={heroMood} /></div>
        <div className="hero-text">
          <h1>Quick Note <span>App</span></h1>
          <p className="tagline">{theme.name} · with {theme.who} — {theme.desc}. Original anime-inspired art, drawn in code.</p>
          <form className="quick-capture" onSubmit={quickCapture}>
            <label className="sr-only" htmlFor="quick-capture">Quick capture a note</label>
            <input id="quick-capture" ref={quickRef} value={quick} onChange={(e) => setQuick(e.target.value)}
              placeholder="Quick capture… type one line, press Enter" autoComplete="off" name="quick-capture" />
            <button className="btn primary quick-capture-btn" type="submit">Capture</button>
            <button className="btn quick-theme-btn" type="button" aria-haspopup="true" aria-expanded={pickingQuickTheme}
              onClick={() => setPickingQuickTheme((v) => !v)}
              title="Choose the theme for this quick note (Enter still captures instantly)">
              <Mascot id={resolveNoteTheme({ theme: quickTheme }, themeId).mascot} size={26} decorative />
              <span className="quick-theme-name">{quickTheme ? themeById(quickTheme).name : 'App theme'}</span>
            </button>
          </form>
          {pickingQuickTheme && (
            <div className="quick-theme-panel">
              <p className="note-theme-label">Theme for this quick note — pick one, or press Enter to capture with the current choice.</p>
              <ThemePicker compact bgMode={bgMode} themePhotoChoice={themePhotoChoice} value={quickTheme} label="Choose a theme for this quick note"
                onPick={(id) => { setQuickTheme(id); setPickingQuickTheme(false); quickRef.current?.focus(); }} />
            </div>
          )}
          <div className="hero-actions">
            <button className="btn primary" onClick={newNote}>＋ New note <kbd>Ctrl+N</kbd></button>
            <button className="btn" onClick={exportNotes}>⬇ Export JSON</button>
            <button className="btn" disabled={importing} aria-busy={importing} onClick={() => fileRef.current?.click()}>{importing ? 'Importing…' : '⬆ Import JSON'}</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Import notes JSON file" onChange={(e) => { importNotes(e.target.files[0]); e.target.value = ''; }} />
            <button className="btn" type="button" aria-pressed={particlesPaused}
              onClick={() => setParticlesPaused((v) => !v)}
              title="Pause or resume the ambient particle background and idle motion">
              {particlesPaused ? '▶ Resume particles' : '⏸ Pause particles'}
            </button>
            <button className="btn" type="button" aria-pressed={bgMode === 'photo'}
              onClick={() => setBgMode((m) => (m === 'designer' ? 'photo' : 'designer'))}
              title="Theme background: designer's own artwork (default) or the free-licence photo alternate">
              {bgMode === 'designer' ? '🎨 Designer art' : '📷 Photo bg'}
            </button>
          </div>
          {recovery?.rawBackup && (
            <p className="recovery-banner" role="alert">
              Your previous saved notes were damaged and could not be backed up in this browser.
              <button className="btn small" type="button" onClick={downloadRecovery}>Download recovery copy</button>
            </p>
          )}
        </div>
        <div className="theme-picker" role="radiogroup" aria-label="Choose a mascot theme"
          onKeyDown={(e) => radioKeyNav(e, THEMES.map((t) => t.id), themeId, switchTheme)}>
          {THEMES.map((t) => (
            <button key={t.id} role="radio" aria-checked={t.id === themeId} tabIndex={t.id === themeId ? 0 : -1} className={`theme-chip${t.id === themeId ? ' active' : ''}`} onClick={() => switchTheme(t.id)} title={`${t.name} — ${t.who}`}>
              <Mascot id={t.mascot} size={44} decorative /><span>{t.name}</span>
            </button>
          ))}
        </div>
      </header>

      <nav className="toolbar panel" aria-label="Note filters">
        <div className="views">
          {VIEWS.map(([id, label]) => (
            <button key={id} className={view === id ? 'active' : ''} aria-pressed={view === id} onClick={() => setView(id)}>{label} <b>{counts[id]}</b></button>
          ))}
        </div>
        <label className="search"><span aria-hidden="true">🔍</span> <input ref={searchRef} type="search" name="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, body, tags… (Ctrl+K)" aria-label="Search notes" /></label>
        <span className="result-count" aria-live="polite">{visible.length} shown{query.trim() ? ' · smart ranking (on-device)' : ''}</span>
        <label className="sort">Sort
          <select name="sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort notes">
            {Object.entries(SORT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </nav>

      {tags.length > 0 && (
        <div className="tagbar" role="group" aria-label="Filter by tag">
          <button className={!tag ? 'chip active' : 'chip'} aria-pressed={!tag} onClick={() => setTag('')}>All tags</button>
          {tags.map(({ tag: t, count }) => (
            <button key={t} className={tag === t ? 'chip active' : 'chip'} aria-pressed={tag === t} aria-label={`Filter by tag ${t}`} onClick={() => setTag(tag === t ? '' : t)}>#{t} · {count}</button>
          ))}
        </div>
      )}

      <main id="notes-main" tabIndex={-1}>
        {visible.length === 0 ? (
          <section className="empty panel view-enter" key={view}>
            <Mascot id={theme.mascot} size={140} mood="empty" />
            <h2>{emptyText}</h2>
            <p className="empty-hint">{emptyHint}</p>
            {(query || tag) && <button className="btn primary" onClick={() => { setQuery(''); setTag(''); searchRef.current?.focus(); }}>Clear search &amp; tag</button>}
            {view === 'pinned' && !query && !tag && <button className="btn primary" onClick={() => setView('notes')}>Browse all notes</button>}
            {view === 'notes' && !query && !tag && <>
              <button className="btn primary" onClick={newNote}>Write your first note</button>
              <p className="empty-starters-label">Or start from a spark — one tap fills quick capture:</p>
              <div className="empty-starters">
                {['Today I learned…', 'Idea: ', 'Remember to…'].map((prompt) => (
                  <button key={prompt} className="chip" type="button"
                    onClick={() => { setQuick(prompt); quickRef.current?.focus(); }}>{prompt}</button>
                ))}
              </div>
            </>}
          </section>
        ) : (
          <section className="grid view-enter" key={view}>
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
                  {nt && <span className="card-theme-badge" title={`${nt.name} theme — with ${nt.who}`}><Mascot id={nt.mascot} size={34} decorative /><span>{nt.name}</span></span>}
                  {note.pinned && <span className="pin-badge" role="img" aria-label="Pinned">📌</span>}
                </div>
                <div className="card-body" dangerouslySetInnerHTML={{ __html: renderMarkdownLite(note.body) || '<p><em>No content yet.</em></p>' }} />
                {note.tags.length > 0 && <div className="card-tags">{note.tags.map((t) => <button key={t} aria-label={`Filter by tag ${t}`} onClick={() => setTag(t)}>#{t}</button>)}</div>}
                <footer>
                  <span>{fmtDate(note.updatedAt)} · {wordCount(note.body)} words</span>
                  <div className="card-actions">
                    {view !== 'trash' && <>
                      <button title="Edit" aria-label={`Edit note ${note.title || 'Untitled'}`} onClick={() => openNote(note)}>✏️</button>
                      <button title={note.pinned ? 'Unpin' : 'Pin'} aria-label={`${note.pinned ? 'Unpin' : 'Pin'} note ${note.title || 'Untitled'}`} aria-pressed={note.pinned} onClick={() => act(note, 'pinned', note.pinned ? 'Unpinned.' : 'Pinned — power up! 📌')}>📌</button>
                      <button title={note.archived ? 'Unarchive' : 'Archive'} aria-label={`${note.archived ? 'Unarchive' : 'Archive'} note ${note.title || 'Untitled'}`} aria-pressed={note.archived} onClick={() => act(note, 'archived', note.archived ? 'Restored from archive.' : 'Archived.')}>🗄</button>
                      <button title="Move to trash" aria-label={`Move note ${note.title || 'Untitled'} to trash`} onClick={() => act(note, 'trashed', 'Moved to trash.')}>🗑</button>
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
      </main>

      <footer className="app-footer panel">
        <span>⌨️ <kbd>Ctrl+K</kbd> search · <kbd>Ctrl+N</kbd> new · <kbd>Ctrl+S</kbd> save · <kbd>Esc</kbd> close</span>
        <span>Notes live in your browser (localStorage). All mascots & scenes are original SVG/CSS art inspired by anime tropes — no copyrighted characters or clips.</span>
      </footer>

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
              <Mascot id={editingTheme.mascot} size={56} mood="idle" decorative />
              <input className="title-input" id="editor-title" autoFocus value={editing.title} name="title" autoComplete="off"
                aria-invalid={Boolean(editorError)} aria-describedby={editorError ? 'editor-error' : undefined}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); bodyRef.current?.focus(); } }} placeholder="Note title…" aria-label="Note title"
                onChange={(e) => { setEditorError(''); setEditing({ ...editing, title: e.target.value }); }} />
              <button className="btn ghost" onClick={closeEditor} aria-label="Close editor">✖</button>
            </div>
            {editorError && <p className="editor-error" id="editor-error" role="alert">{editorError}</p>}
            <p className="note-theme-label">🎨 Theme for this note — <b>{editing.theme ? editingTheme.name : `App theme (${theme.name})`}</b> with {editingTheme.who}. Pick any theme; this note keeps it.</p>
            <ThemePicker compact bgMode={bgMode} themePhotoChoice={themePhotoChoice} value={editing.theme || null} onPick={(id) => setEditing({ ...editing, theme: id })} />
            <div className="custom-bg-box">
              {hasDesignerArt(editingTheme.id) && (<>
              <p className="note-theme-label">🎨 Designer art — {editingTheme.name} ke liye approved designer images. Ek chuno (scope neeche: sirf ye note / poori theme); gallery photo sabse upar rahega.</p>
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
                      {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span className="designer-art-loading">{a.label}</span>}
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
              <p className="note-theme-label">📷 Free photo library — {editingTheme.name} ke liye {photosForTheme(editingTheme.id).length} copyright-free photos. Ek chuno (scope neeche: sirf ye note / poori theme); designer art default rahega, gallery photo sabse upar.</p>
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
                      <img src={p.thumb} alt="" loading="lazy" />
                    </button>
                  );
                })}
              </div>
              {(() => { const cur = resolvePhoto(editingTheme.id, editing.bgPhotoId || themePhotoChoice[editingTheme.id]); return cur ? (
                <p className="photo-library-credit">Photo: <a href={cur.sourceUrl} target="_blank" rel="noreferrer">{cur.title}</a> — {cur.photographer} · {cur.source} · {cur.licence}</p>
              ) : null; })()}
              <p className="note-theme-label">🖼 Apni photo background — gallery se apni image lagao. Photo sirf is device par rahegi, kahin upload nahi hogi.</p>
              <div className="custom-bg-row">
                <div className="custom-bg-scope" role="radiogroup" aria-label="Apply background to">
                  <button type="button" role="radio" aria-checked={bgScope === 'note'} className={`chip${bgScope === 'note' ? ' active' : ''}`} onClick={() => setBgScope('note')}>Sirf ye note</button>
                  <button type="button" role="radio" aria-checked={bgScope === 'theme'} className={`chip${bgScope === 'theme' ? ' active' : ''}`} onClick={() => setBgScope('theme')}>Poori {editingTheme.name} theme</button>
                </div>
                <button type="button" className="btn small" onClick={() => bgFileRef.current?.click()}>📷 Gallery se photo chuno</button>
                <input ref={bgFileRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a background photo from your gallery"
                  onChange={(e) => { pickCustomBg(e.target.files?.[0]); e.target.value = ''; }} />
                {((bgScope === 'note' && editing.bgCustom) || (bgScope === 'theme' && customBgs[themeBgKey(editingTheme.id)])) && (
                  <button type="button" className="btn small ghost" onClick={removeCustomBg}>Background hatao</button>
                )}
              </div>
              {editingCustomBg && (
                <BgAdjust src={editingCustomBg} settings={editingBgSettings} overlay={editingOverlay} onChange={changeBgSettings} />
              )}
              {editingCustomBg && (
                <label className="custom-bg-slider">Photo ke upar andhera (padhne ke liye)
                  <input type="range" min="0.45" max="0.95" step="0.01" value={clampOverlay(editing.bgOverlay)}
                    aria-label="Background overlay darkness"
                    onChange={(e) => setEditing({ ...editing, bgOverlay: clampOverlay(e.target.value) })} />
                </label>
              )}
            </div>
            <div className="editor-tools">
              <div className="color-row" role="radiogroup" aria-label="Note colour"
                onKeyDown={(e) => radioKeyNav(e, NOTE_COLORS, editing.color, (c) => setEditing({ ...editing, color: c }))}>
                {NOTE_COLORS.map((c) => (
                  <button key={c} role="radio" aria-checked={editing.color === c} tabIndex={editing.color === c ? 0 : -1} aria-label={`${c} colour`}
                    className={`swatch color-${c}${editing.color === c ? ' active' : ''}`} onClick={() => setEditing({ ...editing, color: c })} />
                ))}
              </div>
              <button className="btn small" onClick={() => setPreview(!preview)}>{preview ? '✏️ Write' : '👁 Preview'}</button>
              <span className="wordcount">{wordCount(editing.body)} words</span>
            </div>
            {preview
              ? <div className="preview card-body" dangerouslySetInnerHTML={{ __html: renderMarkdownLite(editing.body) || '<p><em>Nothing to preview yet.</em></p>' }} />
              : <textarea ref={bodyRef} value={editing.body} rows={10} aria-label="Note body" name="body"
                  aria-invalid={Boolean(editorError)} aria-describedby={editorError ? 'editor-error' : undefined}
                  placeholder={'Write here… Markdown-lite works:\n**bold**  *italic*  `code`\n# Heading\n- list item\n- [ ] task'}
                  onChange={(e) => { setEditorError(''); setEditing({ ...editing, body: e.target.value }); }} />}
            <label className="tags-input">Tags (comma separated)
              <input value={editing.tags} name="tags" autoComplete="off" placeholder="ideas, study, story" onChange={(e) => setEditing({ ...editing, tags: e.target.value })} />
            </label>
            {tagSuggestions.length > 0 && (
              <div className="smart-box">
                <p className="smart-label">✦ Smart suggestions (on-device) <span>from your own notes — nothing leaves this browser</span></p>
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
                <p className="smart-label">🔗 Related notes <span>smart suggestions (on-device)</span></p>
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
              <label className="pin-toggle"><input type="checkbox" checked={editing.pinned} onChange={(e) => setEditing({ ...editing, pinned: e.target.checked })} /> 📌 Pin this note</label>
              <button className="btn" onClick={closeEditor}>Cancel (Esc)</button>
              <button className="btn primary" onClick={saveDraft}>💾 Save (Ctrl+S)</button>
            </div>
          </section>
        </div>
      )}

      <div aria-live={toast?.mood === 'error' ? 'assertive' : 'polite'} aria-atomic="true">
        {toast && (
          <div className={`toast toast-${toast.mood}`} key={toast.key} role={toast.mood === 'error' ? 'alert' : 'status'}>
            <Mascot id={theme.mascot} size={52} mood={toast.mood} decorative /><span>{toast.msg}</span>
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
