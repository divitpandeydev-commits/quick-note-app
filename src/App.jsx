import React, { useEffect, useMemo, useRef, useState } from 'react';
import { THEMES, Mascot, Burst } from './mascots.jsx';
import { createNote, updateNote, toggleFlag, permanentlyDelete, filterNotes, allTags, wordCount, exportJSON, validateImport, seedNotes, NOTE_COLORS } from './store.js';
import { renderMarkdownLite } from './markdown.js';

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

function Particles({ type }) {
  const items = useMemo(() => Array.from({ length: type === 'speed' ? 26 : 34 }, (_, i) => ({
    left: (i * 37.7) % 100, delay: -((i * 1.37) % 14), dur: 7 + ((i * 53) % 9), size: 5 + ((i * 29) % 11), drift: ((i * 41) % 70) - 35,
  })), [type]);
  return <div className={`particles particles-${type}`} aria-hidden="true">
    {items.map((p, i) => <span key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, width: p.size, height: type === 'speed' ? 2 : p.size, '--drift': `${p.drift}px` }} />)}
  </div>;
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
  const searchRef = useRef(null); const fileRef = useRef(null); const toastTimer = useRef(null);

  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
  useEffect(() => { localStorage.setItem(LS_NOTES, JSON.stringify(notes)); }, [notes]);
  useEffect(() => { localStorage.setItem(LS_THEME, themeId); }, [themeId]);

  const visible = useMemo(() => filterNotes(notes, { view, query, tag, sort }), [notes, view, query, tag, sort]);
  const tags = useMemo(() => allTags(notes), [notes]);
  const counts = useMemo(() => ({
    notes: notes.filter((n) => !n.archived && !n.trashed).length,
    pinned: notes.filter((n) => n.pinned && !n.archived && !n.trashed).length,
    archive: notes.filter((n) => n.archived && !n.trashed).length,
    trash: notes.filter((n) => n.trashed).length,
  }), [notes]);

  function showToast(msg, mood = 'happy') {
    setToast({ msg, mood, key: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }
  function powerUp(msg) { setBurst(Date.now()); showToast(msg, 'wow'); }

  function switchTheme(id) {
    if (id === themeId) return;
    setTransforming(true);
    setTimeout(() => { setThemeId(id); setTimeout(() => setTransforming(false), 420); }, 260);
  }
  function newNote() { setPreview(false); setEditing(createNote({ color: 'sakura' })); }
  function openNote(note) { setPreview(false); setEditing({ ...note, tags: note.tags.join(', ') }); }
  function saveDraft() {
    if (!editing) return;
    if (!editing.title.trim() && !editing.body.trim()) { showToast('Write something first — even one line counts!', 'sleepy'); return; }
    const exists = notes.some((n) => n.id === editing.id);
    setNotes((prev) => exists ? updateNote(prev, editing.id, editing) : [createNote(editing), ...prev]);
    setEditing(null);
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
    const result = validateImport(await file.text());
    if (!result.ok) { showToast(`Import failed: ${result.error}`, 'sleepy'); return; }
    setNotes((prev) => [...result.notes, ...prev]);
    powerUp(`Imported ${result.notes.length} note${result.notes.length === 1 ? '' : 's'}!`);
  }

  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
      else if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); newNote(); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); if (editing) saveDraft(); }
      else if (e.key === 'Escape') { setEditing(null); setQuery(''); setTag(''); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const emptyText = view === 'trash' ? 'Trash is empty. Clean sweep, hero!'
    : view === 'archive' ? 'Nothing archived yet. Old quests will rest here.'
    : query || tag ? 'No notes match that search. Try another keyword or tag.'
    : 'No notes yet — your first adventure page awaits!';

  return (
    <div className="app" style={theme.vars} data-theme={theme.id}>
      <Particles type={theme.particles} />
      <div className="speedlines" aria-hidden="true" />
      {transforming && <div className="transform-flash" aria-hidden="true"><Mascot id={theme.mascot} size={150} mood="wow" /><p>TRANSFORM!</p></div>}
      {burst > 0 && <div className="burst" key={burst} aria-hidden="true" onAnimationEnd={() => setBurst(0)}><Burst color={theme.vars['--accent2']} /></div>}

      <header className="hero panel">
        <div className="hero-mascot"><Mascot id={theme.mascot} size={118} /></div>
        <div className="hero-text">
          <h1>Quick Note <span>App</span></h1>
          <p className="tagline">{theme.name} · with {theme.who} — {theme.desc}. Original anime-inspired art, drawn in code.</p>
          <div className="hero-actions">
            <button className="btn primary" onClick={newNote}>＋ New note <kbd>Ctrl+N</kbd></button>
            <button className="btn" onClick={exportNotes}>⬇ Export JSON</button>
            <button className="btn" onClick={() => fileRef.current?.click()}>⬆ Import JSON</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { importNotes(e.target.files[0]); e.target.value = ''; }} />
          </div>
        </div>
        <div className="theme-picker" role="radiogroup" aria-label="Choose a mascot theme">
          {THEMES.map((t) => (
            <button key={t.id} role="radio" aria-checked={t.id === themeId} className={`theme-chip${t.id === themeId ? ' active' : ''}`} onClick={() => switchTheme(t.id)} title={`${t.name} — ${t.who}`}>
              <Mascot id={t.mascot} size={44} /><span>{t.name}</span>
            </button>
          ))}
        </div>
      </header>

      <nav className="toolbar panel" aria-label="Note filters">
        <div className="views">
          {VIEWS.map(([id, label]) => (
            <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>{label} <b>{counts[id]}</b></button>
          ))}
        </div>
        <label className="search">🔍 <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, body, tags… (Ctrl+K)" aria-label="Search notes" /></label>
        <label className="sort">Sort
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort notes">
            {Object.entries(SORT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </nav>

      {tags.length > 0 && (
        <div className="tagbar" aria-label="Filter by tag">
          <button className={!tag ? 'chip active' : 'chip'} onClick={() => setTag('')}>All tags</button>
          {tags.map(({ tag: t, count }) => (
            <button key={t} className={tag === t ? 'chip active' : 'chip'} onClick={() => setTag(tag === t ? '' : t)}>#{t} · {count}</button>
          ))}
        </div>
      )}

      <main>
        {visible.length === 0 ? (
          <section className="empty panel">
            <Mascot id={theme.mascot} size={140} mood={query || tag ? 'sleepy' : 'happy'} />
            <h2>{emptyText}</h2>
            {view === 'notes' && !query && !tag && <button className="btn primary" onClick={newNote}>Write your first note</button>}
          </section>
        ) : (
          <section className="grid">
            {visible.map((note, i) => (
              <article key={note.id} className={`card color-${note.color}`} style={{ animationDelay: `${Math.min(i, 12) * 55}ms` }}>
                <div className="card-top">
                  <h2>{note.title || 'Untitled note'}</h2>
                  {note.pinned && <span className="pin-badge" title="Pinned">📌</span>}
                </div>
                <div className="card-body" dangerouslySetInnerHTML={{ __html: renderMarkdownLite(note.body) || '<p><em>No content yet.</em></p>' }} />
                {note.tags.length > 0 && <div className="card-tags">{note.tags.map((t) => <button key={t} onClick={() => setTag(t)}>#{t}</button>)}</div>}
                <footer>
                  <span>{fmtDate(note.updatedAt)} · {wordCount(note.body)} words</span>
                  <div className="card-actions">
                    {view !== 'trash' && <>
                      <button title="Edit" aria-label="Edit note" onClick={() => openNote(note)}>✏️</button>
                      <button title={note.pinned ? 'Unpin' : 'Pin'} aria-label="Toggle pin" onClick={() => act(note, 'pinned', note.pinned ? 'Unpinned.' : 'Pinned — power up! 📌')}>📌</button>
                      <button title={note.archived ? 'Unarchive' : 'Archive'} aria-label="Toggle archive" onClick={() => act(note, 'archived', note.archived ? 'Restored from archive.' : 'Archived.')}>🗄</button>
                      <button title="Move to trash" aria-label="Move to trash" onClick={() => act(note, 'trashed', 'Moved to trash.')}>🗑</button>
                    </>}
                    {view === 'trash' && <>
                      <button title="Restore" aria-label="Restore note" onClick={() => act(note, 'trashed', 'Restored from trash!')}>↩ Restore</button>
                      <button title="Delete forever" aria-label="Delete forever" onClick={() => { setNotes((p) => permanentlyDelete(p, note.id)); showToast('Deleted forever.', 'sleepy'); }}>✖ Forever</button>
                    </>}
                  </div>
                </footer>
              </article>
            ))}
          </section>
        )}
      </main>

      <footer className="app-footer panel">
        <span>⌨️ <kbd>Ctrl+K</kbd> search · <kbd>Ctrl+N</kbd> new · <kbd>Ctrl+S</kbd> save · <kbd>Esc</kbd> close</span>
        <span>Notes live in your browser (localStorage). All mascots & scenes are original SVG/CSS art inspired by anime tropes — no copyrighted characters or clips.</span>
      </footer>

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <section className="modal panel" role="dialog" aria-modal="true" aria-label="Edit note" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <Mascot id={theme.mascot} size={56} mood="wow" />
              <input className="title-input" autoFocus value={editing.title} placeholder="Note title…" aria-label="Note title"
                onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              <button className="btn ghost" onClick={() => setEditing(null)} aria-label="Close editor">✖</button>
            </div>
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
              : <textarea value={editing.body} rows={10} aria-label="Note body"
                  placeholder={'Write here… Markdown-lite works:\n**bold**  *italic*  `code`\n# Heading\n- list item\n- [ ] task'}
                  onChange={(e) => setEditing({ ...editing, body: e.target.value })} />}
            <label className="tags-input">Tags (comma separated)
              <input value={editing.tags} placeholder="ideas, study, story" onChange={(e) => setEditing({ ...editing, tags: e.target.value })} />
            </label>
            <div className="modal-actions">
              <label className="pin-toggle"><input type="checkbox" checked={editing.pinned} onChange={(e) => setEditing({ ...editing, pinned: e.target.checked })} /> 📌 Pin this note</label>
              <button className="btn" onClick={() => setEditing(null)}>Cancel (Esc)</button>
              <button className="btn primary" onClick={saveDraft}>💾 Save (Ctrl+S)</button>
            </div>
          </section>
        </div>
      )}

      {toast && (
        <div className="toast" key={toast.key} role="status">
          <Mascot id={theme.mascot} size={52} mood={toast.mood} /><span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
