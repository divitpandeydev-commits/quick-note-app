// Pure note-store logic — framework-free so it can be unit-tested with node:test.
import { isThemeId } from './themes.js';
export const NOTE_COLORS = ['sakura', 'sky', 'mint', 'lemon', 'grape', 'peach', 'ink'];
let counter = 0;
export function makeId(now = Date.now()) {
  counter += 1;
  return `n-${now.toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
export function normalizeTags(input) {
  const raw = Array.isArray(input) ? input : String(input || '').split(',');
  const seen = new Set(); const out = [];
  for (const t of raw) {
    const tag = String(t).trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-').slice(0, 32);
    if (tag && !seen.has(tag)) { seen.add(tag); out.push(tag); }
  }
  return out.slice(0, 12);
}
export function createNote(partial = {}, now = Date.now()) {
  return {
    id: partial.id || makeId(now),
    title: String(partial.title || '').trim(),
    body: String(partial.body || ''),
    tags: normalizeTags(partial.tags || []),
    color: NOTE_COLORS.includes(partial.color) ? partial.color : 'sakura',
    // Per-note theme id; null = follow the global app theme (old notes too).
    theme: isThemeId(partial.theme) ? partial.theme : null,
    pinned: Boolean(partial.pinned),
    archived: Boolean(partial.archived),
    trashed: Boolean(partial.trashed),
    createdAt: partial.createdAt || now,
    updatedAt: partial.updatedAt || now,
  };
}
export function updateNote(notes, id, patch, now = Date.now()) {
  return notes.map((n) => (n.id === id ? createNote({ ...n, ...patch, id: n.id, createdAt: n.createdAt, updatedAt: now }) : n));
}
export function toggleFlag(notes, id, flag, now = Date.now()) {
  const note = notes.find((n) => n.id === id);
  if (!note) return notes;
  return updateNote(notes, id, { [flag]: !note[flag] }, now);
}
export function permanentlyDelete(notes, id) { return notes.filter((n) => n.id !== id); }
export function wordCount(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  return String(text || '').trim() ? words.length : 0;
}
export function allTags(notes) {
  const counts = new Map();
  for (const n of notes) if (!n.trashed) for (const t of n.tags) counts.set(t, (counts.get(t) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, count]) => ({ tag, count }));
}
export function searchNotes(notes, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return notes;
  return notes.filter((n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || n.tags.some((t) => t.includes(q)));
}
export const SORTS = ['pinned-updated', 'updated', 'created', 'title', 'words'];
export function sortNotes(notes, sort = 'pinned-updated') {
  const arr = [...notes];
  const by = {
    updated: (a, b) => b.updatedAt - a.updatedAt,
    created: (a, b) => b.createdAt - a.createdAt,
    title: (a, b) => (a.title || 'Untitled').localeCompare(b.title || 'Untitled'),
    words: (a, b) => wordCount(b.body) - wordCount(a.body),
    'pinned-updated': (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt,
  };
  return arr.sort(by[sort] || by['pinned-updated']);
}
export function filterNotes(notes, { view = 'notes', query = '', tag = '', sort = 'pinned-updated' } = {}) {
  let out = notes.filter((n) => (view === 'trash' ? n.trashed : view === 'archive' ? n.archived && !n.trashed : view === 'pinned' ? n.pinned && !n.archived && !n.trashed : !n.archived && !n.trashed));
  if (tag) out = out.filter((n) => n.tags.includes(tag));
  return sortNotes(searchNotes(out, query), sort);
}
export function exportJSON(notes) {
  return JSON.stringify({ app: 'quick-note-app', version: 1, exportedAt: new Date().toISOString(), notes }, null, 2);
}
export function validateImport(text) {
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, error: 'That file is not valid JSON.' }; }
  const list = Array.isArray(data) ? data : data?.notes;
  if (!Array.isArray(list)) return { ok: false, error: 'Expected a JSON array of notes, or an object with a "notes" array.' };
  if (list.length > 5000) return { ok: false, error: 'Import is too large (max 5000 notes).' };
  const notes = [];
  for (const item of list) {
    if (!item || typeof item !== 'object' || (typeof item.title !== 'string' && typeof item.body !== 'string')) {
      return { ok: false, error: 'Every note needs a title or body string.' };
    }
    notes.push(createNote({ ...item, id: undefined }));
  }
  return { ok: true, notes };
}
export function seedNotes(now = Date.now()) {
  return [
    createNote({ title: 'Welcome to Quick Note ✦', body: 'Your **anime-inspired** notebook is ready!\n\n- Press `Ctrl+K` to search\n- Press `Ctrl+N` for a new note\n- Every new note can pick its own theme\n\n*All artwork here is original, drawn in code.*', tags: ['welcome', 'guide'], color: 'sakura', theme: 'sakura', pinned: true }, now - 3000),
    createNote({ title: 'Power-up checklist', body: '- [x] Dream big\n- [ ] Train daily\n- [ ] Save this note and watch the burst\n\n**Tip:** pin a note to trigger a power-up!', tags: ['ideas'], color: 'lemon', theme: 'devil-pact' }, now - 2000),
    createNote({ title: 'Story spark', body: 'A tiny note-keeper guards a library where every page *glows* when a memory is written honestly...', tags: ['story', 'ideas'], color: 'grape', theme: 'yin-yang-dragon' }, now - 1000),
  ];
}
