import React, { useEffect, useMemo, useRef, useState } from 'react';
import { THEMES, Mascot, Burst } from './mascots.jsx';
import { themeById, resolveNoteTheme } from './themes.js';
import { createNote, updateNote, toggleFlag, permanentlyDelete, filterNotes, allTags, wordCount, exportJSON, validateImport, seedNotes, normalizeTags, NOTE_COLORS } from './store.js';
import { suggestTags, relatedNotes, smartSearch } from './smart.js';
import { renderMarkdownLite } from './markdown.js';
import { expressionForState } from './expression.js';

const LS_NOTES = 'quick-note-app:notes:v1';
const LS_THEME = 'quick-note-app:theme:v1';
const VIEWS = [['notes', '📓 Notes'], ['pinned', '📌 Pinned'], ['archive', '🗄 Archive'], ['trash', '🗑 Trash']];
const SORT_LABELS = { 'pinned-updated': 'Pinned, then newest', updated: 'Recently edited', created: 'Newest first', title: 'Title A–Z', words: 'Longest first' };

function loadNotes() {
  try {
    const raw = localStorage.getItem(LS_NOTES);
    if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) return parsed.map((n) => createNote(n)); }
  } catch { /* corrupted storage falls through to seed */ }
  return seedNotes();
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

// Grid of all 12 themes (mascot + name + palette preview) plus a
// "follow app theme" choice (value null). Native buttons: Tab + Enter/Space
// work, and the current choice is announced via aria-checked.
function ThemePicker({ value, onPick, label = 'Choose a theme for this note', compact = false }) {
  return (
    <div className={`note-theme-picker${compact ? ' compact' : ''}`} role="radiogroup" aria-label={label}>
      <button type="button" role="radio" aria-checked={value === null}
        className={`note-theme-option follow${value === null ? ' active' : ''}`}
        onClick={() => onPick(null)} title="Use the app theme and follow it when it changes">
        <span className="note-theme-follow-icon" aria-hidden="true">✦</span>
        <span className="note-theme-name">App theme</span>
        <span className="note-theme-who">follows global</span>
      </button>
      {THEMES.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={value === t.id}
          className={`note-theme-option${value === t.id ? ' active' : ''}`}
          style={{ ...t.vars, background: `linear-gradient(150deg, ${t.vars['--bg2']}, ${t.vars['--bg3']})`, color: t.vars['--ink'] }}
          onClick={() => onPick(t.id)} title={`${t.name} — ${t.who}. ${t.desc}`}
          aria-label={`${t.name} theme, with ${t.who}`}>
          <Mascot id={t.mascot} size={compact ? 40 : 52} decorative />
          <span className="note-theme-name">{t.name}</span>
          <span className="note-theme-dots" aria-hidden="true">
            <i style={{ background: t.vars['--accent'] }} /><i style={{ background: t.vars['--accent2'] }} /><i style={{ background: t.vars['--card'] }} />
          </span>
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [notes, setNotes] = useState(loadNotes);
  const [themeId, setThemeId] = useState(() => localStorage.getItem(LS_THEME) || 'sakura');
  const [view, setView] = useState('notes');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState('pinned-updated');
  const [editing, setEditing] = useState(null); // draft object or null
  const [preview, setPreview] = useState(false);
  const [toast, setToast] = useState(null);
  const [burst, setBurst] = useState(0);
  const [transforming, setTransforming] = useState(false);
  const [quick, setQuick] = useState('');
  const [quickTheme, setQuickTheme] = useState(null); // null = follow app theme
  const [pickingQuickTheme, setPickingQuickTheme] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const searchRef = useRef(null); const fileRef = useRef(null); const toastTimer = useRef(null);
  const quickRef = useRef(null); const bodyRef = useRef(null); const openerRef = useRef(null);

  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
  useEffect(() => { localStorage.setItem(LS_NOTES, JSON.stringify(notes)); }, [notes]);
  useEffect(() => { localStorage.setItem(LS_THEME, themeId); }, [themeId]);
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

  function showToast(msg, mood = 'idle') {
    setToast({ msg, mood, key: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }
  function powerUp(msg) { setBurst(Date.now()); showToast(msg, 'success'); }

  function switchTheme(id) {
    if (id === themeId) return;
    setTransforming(true);
    setTimeout(() => { setThemeId(id); setTimeout(() => setTransforming(false), 420); }, 260);
  }
  // New notes start on the current app theme; the editor's theme picker is
  // right there to change it before saving (one tap, or ignore and write).
  function newNote() { openerRef.current = document.activeElement; setPreview(false); setEditing(createNote({ color: 'sakura', theme: themeId })); }
  function openNote(note) { openerRef.current = document.activeElement; setPreview(false); setEditing({ ...note, tags: note.tags.join(', ') }); }
  function closeEditor() { setEditing(null); openerRef.current?.focus?.(); }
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
    if (!editing.title.trim() && !editing.body.trim()) { showToast('Write something first — even one line counts!', 'error'); return; }
    const exists = notes.some((n) => n.id === editing.id);
    setNotes((prev) => exists ? updateNote(prev, editing.id, editing) : [createNote(editing), ...prev]);
    closeEditor();
    powerUp(exists ? 'Note saved — power up! ✦' : 'New note created — power up! ✦');
  }
  function act(note, flag, msg) {
    setNotes((prev) => toggleFlag(prev, note.id, flag));
    if (flag === 'pinned' && !note.pinned) powerUp(msg); else showToast(msg);
  }
  function exportNotes() {
    const blob = new Blob([exportJSON(notes)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'quick-notes.json'; a.click();
    URL.revokeObjectURL(url); showToast('Notes exported as JSON.');
  }
  async function importNotes(file) {
    if (!file) return;
    setImporting(true);
    const result = validateImport(await file.text());
    setImporting(false);
    if (!result.ok) { showToast(`Import failed: ${result.error} Check the file and try again.`, 'error'); return; }
    setNotes((prev) => [...result.notes, ...prev]);
    powerUp(`Imported ${result.notes.length} note${result.notes.length === 1 ? '' : 's'}!`);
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

  return (
    <div className="app" style={theme.vars} data-theme={theme.id}>
      <a className="skip-link" href="#notes-main">Skip to notes</a>
      <Particles type={theme.particles} />
      <div className="speedlines" aria-hidden="true" />
      {transforming && <div className="transform-flash" aria-hidden="true"><Mascot id={theme.mascot} size={150} mood="success" decorative /><p>TRANSFORM!</p></div>}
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
            <button className="btn primary" type="submit">Capture</button>
            <button className="btn quick-theme-btn" type="button" aria-haspopup="true" aria-expanded={pickingQuickTheme}
              onClick={() => setPickingQuickTheme((v) => !v)}
              title="Choose the theme for this quick note (Enter still captures instantly)">
              <Mascot id={resolveNoteTheme({ theme: quickTheme }, themeId).mascot} size={26} decorative />
              {quickTheme ? themeById(quickTheme).name : 'App theme'}
            </button>
          </form>
          {pickingQuickTheme && (
            <div className="quick-theme-panel">
              <p className="note-theme-label">Theme for this quick note — pick one, or press Enter to capture with the current choice.</p>
              <ThemePicker compact value={quickTheme} label="Choose a theme for this quick note"
                onPick={(id) => { setQuickTheme(id); setPickingQuickTheme(false); quickRef.current?.focus(); }} />
            </div>
          )}
          <div className="hero-actions">
            <button className="btn primary" onClick={newNote}>＋ New note <kbd>Ctrl+N</kbd></button>
            <button className="btn" onClick={exportNotes}>⬇ Export JSON</button>
            <button className="btn" disabled={importing} aria-busy={importing} onClick={() => fileRef.current?.click()}>{importing ? 'Importing…' : '⬆ Import JSON'}</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Import notes JSON file" onChange={(e) => { importNotes(e.target.files[0]); e.target.value = ''; }} />
          </div>
        </div>
        <div className="theme-picker" role="radiogroup" aria-label="Choose a mascot theme">
          {THEMES.map((t) => (
            <button key={t.id} role="radio" aria-checked={t.id === themeId} className={`theme-chip${t.id === themeId ? ' active' : ''}`} onClick={() => switchTheme(t.id)} title={`${t.name} — ${t.who}`}>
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

      <main id="notes-main">
        {visible.length === 0 ? (
          <section className="empty panel">
            <Mascot id={theme.mascot} size={140} mood="empty" />
            <h2>{emptyText}</h2>
            <p className="empty-hint">{emptyHint}</p>
            {(query || tag) && <button className="btn primary" onClick={() => { setQuery(''); setTag(''); searchRef.current?.focus(); }}>Clear search &amp; tag</button>}
            {view === 'pinned' && !query && !tag && <button className="btn primary" onClick={() => setView('notes')}>Browse all notes</button>}
            {view === 'notes' && !query && !tag && <button className="btn primary" onClick={newNote}>Write your first note</button>}
          </section>
        ) : (
          <section className="grid">
            {visible.map((note, i) => { const nt = note.theme ? themeById(note.theme) : null; return (
              <article key={note.id} className={`card color-${note.color}${nt ? ' card-themed' : ''}`}
                style={nt
                  ? { ...nt.vars, animationDelay: `${Math.min(i, 8) * 30}ms`, background: `linear-gradient(160deg, ${nt.vars['--bg2']}, ${nt.vars['--card']} 72%)`, color: nt.vars['--ink'], borderColor: nt.vars['--accent'] }
                  : { animationDelay: `${Math.min(i, 8) * 30}ms` }}>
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
        <div className="modal-backdrop" onClick={closeEditor}>
          <section className="modal panel modal-themed" role="dialog" aria-modal="true" aria-labelledby="editor-title" onClick={(e) => e.stopPropagation()}
            style={{ ...editingTheme.vars, background: `linear-gradient(160deg, ${editingTheme.vars['--bg2']}, ${editingTheme.vars['--bg1']} 60%, ${editingTheme.vars['--bg3']})`, color: editingTheme.vars['--ink'] }}
            onKeyDown={(e) => { if (e.key !== 'Tab') return; const f = e.currentTarget.querySelectorAll('button,input,textarea,select,[tabindex]'); const list = [...f].filter((el) => !el.disabled); if (!list.length) return; const first = list[0]; const last = list[list.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }}>
            <Particles type={editingTheme.particles} scoped />
            <div className="modal-head">
              <Mascot id={editingTheme.mascot} size={56} mood="idle" decorative />
              <input id="editor-title" className="title-input" autoFocus value={editing.title} name="title" autoComplete="off"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); bodyRef.current?.focus(); } }} placeholder="Note title…" aria-label="Note title"
                onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              <button className="btn ghost" onClick={closeEditor} aria-label="Close editor">✖</button>
            </div>
            <p className="note-theme-label">🎨 Theme for this note — <b>{editing.theme ? editingTheme.name : `App theme (${theme.name})`}</b> with {editingTheme.who}. Pick any theme; this note keeps it.</p>
            <ThemePicker compact value={editing.theme || null} onPick={(id) => setEditing({ ...editing, theme: id })} />
            <div className="editor-tools">
              <div className="color-row" role="radiogroup" aria-label="Note colour">
                {NOTE_COLORS.map((c) => (
                  <button key={c} role="radio" aria-checked={editing.color === c} aria-label={`${c} colour`}
                    className={`swatch color-${c}${editing.color === c ? ' active' : ''}`} onClick={() => setEditing({ ...editing, color: c })} />
                ))}
              </div>
              <button className="btn small" onClick={() => setPreview(!preview)}>{preview ? '✏️ Write' : '👁 Preview'}</button>
              <span className="wordcount">{wordCount(editing.body)} words</span>
            </div>
            {preview
              ? <div className="preview card-body" dangerouslySetInnerHTML={{ __html: renderMarkdownLite(editing.body) || '<p><em>Nothing to preview yet.</em></p>' }} />
              : <textarea ref={bodyRef} value={editing.body} rows={10} aria-label="Note body" name="body"
                  placeholder={'Write here… Markdown-lite works:\n**bold**  *italic*  `code`\n# Heading\n- list item\n- [ ] task'}
                  onChange={(e) => setEditing({ ...editing, body: e.target.value })} />}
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
          </div>
        )}
      </div>
    </div>
  );
}
