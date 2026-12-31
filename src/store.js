// Pure note-store logic — framework-free so it can be unit-tested with node:test.
import { isThemeId } from './themes.js';
import { clampOverlay, normalizeBgSettings } from './customBg.js';
import { isLibraryPhotoId } from './photoLibrary.js';
import { isDesignerArtId } from './designerArt.js';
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
  if (!partial || typeof partial !== 'object') partial = {};
  return {
    id: partial.id || makeId(now),
    title: String(partial.title || '').trim(),
    body: String(partial.body || ''),
    tags: normalizeTags(partial.tags || []),
    color: NOTE_COLORS.includes(partial.color) ? partial.color : 'sakura',
    colorSet: Boolean(partial.colorSet),
    // Per-note theme id; null = follow the global app theme (old notes too).
    theme: isThemeId(partial.theme) ? partial.theme : null,
    // User's own gallery background: the image itself lives on-device in
    // IndexedDB (src/customBg.js), never in the note/export/sync payload.
    bgCustom: Boolean(partial.bgCustom),
    bgOverlay: clampOverlay(partial.bgOverlay),
    // Crop/zoom/position the user set for their gallery background.
    bgSettings: partial.bgSettings ? normalizeBgSettings(partial.bgSettings) : null,
    // Chosen free-licence library photo for this note (src/photoLibrary.js);
    // only kept when it belongs to the note's own theme library.
    bgPhotoId: isThemeId(partial.theme) && isLibraryPhotoId(partial.theme, partial.bgPhotoId)
      ? partial.bgPhotoId : null,
    // Chosen approved designer image for this note (src/designerArt.js),
    // or 'scene' for the drawn SVG scene; only kept for its own theme.
    // Like bgPhotoId it is a local display choice, not synced by the API.
    bgArtId: isThemeId(partial.theme) && isDesignerArtId(partial.theme, partial.bgArtId)
      ? partial.bgArtId : null,
    pinned: Boolean(partial.pinned),
    archived: Boolean(partial.archived),
    trashed: Boolean(partial.trashed),
    // Notein/Notestream-inspired organisation (own design): category tab,
    // channel/topic, reminder, lock, and inline photos with captions.
    category: String(partial.category || '').trim().slice(0, 24) || 'Personal', // built-in or user-added category
    channel: String(partial.channel || 'Notes').trim().slice(0, 40) || 'Notes',
    reminderAt: Number.isFinite(partial.reminderAt) && partial.reminderAt > 0 ? partial.reminderAt : null,
    reminderDone: Boolean(partial.reminderDone),
    // Optional end for a multi-day calendar span (after the reminder,
    // or after creation when there is no reminder).
    endsAt: Number.isFinite(partial.endsAt) && partial.endsAt > 0 ? partial.endsAt : null,
    // Calendar day-list checkbox.
    done: Boolean(partial.done),
    // Widgets screen: true = chosen, false = removed, null = not chosen
    // (pinned notes stand in until the user chooses). Size S/M/L.
    widget: partial.widget === true ? true : partial.widget === false ? false : null,
    widgetSize: ['S', 'M', 'L'].includes(partial.widgetSize) ? partial.widgetSize : 'M',
    locked: Boolean(partial.locked),
    // Pattern/PIN hashes live only in local settings, never on the note,
    // so exports/sync can never carry the secret verifier.
    photos: Array.isArray(partial.photos) ? partial.photos.slice(0, 12).map((p) => ({
      src: String(p?.src || ''), caption: String(p?.caption || '').slice(0, 200),
    })).filter((p) => p.src.startsWith('data:image/')) : [],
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
  return notes.filter((n) => n.title.toLowerCase().includes(q)
    || (!n.locked && (n.body.toLowerCase().includes(q) || n.tags.some((t) => t.includes(q)))));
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
  // Custom gallery backgrounds stay on the device (IndexedDB) and are
  // deliberately excluded from export — the flag/overlay go too, so an
  // imported copy simply uses its theme background.
  const clean = notes.map(({ bgCustom, bgOverlay, bgSettings, ...rest }) => (
    rest.locked ? { ...rest, title: 'Locked note', tags: [], body: 'Locked note — content hidden in export.', photos: [] } : rest));
  return JSON.stringify({ app: 'quick-note-app', version: 1, exportedAt: new Date().toISOString(), notes: clean }, null, 2);
}
// Import caps (gap G7): per-note limits mirror the server (title 200 /
// body 100,000 — server/src/domain/note.js LIMITS) so an imported notebook
// can always sync later; the byte cap is checked before JSON.parse and by
// the UI before file.text(), so a huge file can't exhaust storage/memory
// in one action. Re-importing the same export is de-duplicated on
// (title, createdAt, body) against existing notes and within the file.
export const IMPORT_LIMITS = { maxNotes: 5000, maxBytes: 5_000_000, title: 200, body: 100_000 };
const importKey = (n) => `${String(n.title || '').trim()}\u0000${n.createdAt || ''}\u0000${String(n.body || '')}`;
export function validateImport(text, existingNotes = []) {
  if (typeof text !== 'string' || text.length > IMPORT_LIMITS.maxBytes) {
    return { ok: false, error: `Import file is too large (max ${Math.round(IMPORT_LIMITS.maxBytes / 1_000_000)} MB). Split it and import in parts.` };
  }
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, error: 'That is not a Backup file. Import works with the Backup export.' }; }
  const list = Array.isArray(data) ? data : data?.notes;
  if (!Array.isArray(list)) return { ok: false, error: 'That is not a Backup file. Import works with the Backup export.' };
  if (list.length > IMPORT_LIMITS.maxNotes) return { ok: false, error: `Import is too large (max ${IMPORT_LIMITS.maxNotes} notes).` };
  const seen = new Set((existingNotes || []).map(importKey));
  // Re-importing your own backup: ids match even when a locked note's
  // body was replaced by the export placeholder, so it is not duplicated.
  const seenIds = new Set((existingNotes || []).map((n) => n?.id).filter(Boolean));
  const notes = []; let skippedDuplicates = 0;
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)
      || (item.title !== undefined && typeof item.title !== 'string')
      || (item.body !== undefined && typeof item.body !== 'string')
      || (typeof item.title !== 'string' && typeof item.body !== 'string')) {
      return { ok: false, error: 'Every note needs a title or body string.' };
    }
    if ((item.title || '').trim().length > IMPORT_LIMITS.title) {
      return { ok: false, error: `A note title is over ${IMPORT_LIMITS.title} characters — shorten it and re-import.` };
    }
    if ((item.body || '').length > IMPORT_LIMITS.body) {
      return { ok: false, error: `A note body is over ${IMPORT_LIMITS.body.toLocaleString()} characters — split that note and re-import.` };
    }
    const key = importKey(item); // raw createdAt: absent stays '' so in-file dupes still match
    const note = createNote({ ...item, id: undefined, bgCustom: false, bgOverlay: undefined, bgSettings: null });
    if (seen.has(key) || (item.id && seenIds.has(item.id))) { skippedDuplicates += 1; continue; }
    seen.add(key); if (item.id) seenIds.add(item.id); notes.push(note);
  }
  return { ok: true, notes, skippedDuplicates };
}
export function seedNotes(now = Date.now()) {
  return [
    createNote({ title: "Today's plan", body: '1. 09:00 Morning run\n2. 11:00 Meeting\n3. 15:00 Shopping\n4. 19:00 Check email', category: 'Personal', color: 'sky', colorSet: true, pinned: true, tags: ['sample'] }, now - 4000),
    createNote({ title: 'Shopping list', body: '- [ ] EGGS\n- [ ] BUTTER\n- [ ] MILK\n- [ ] BREAD', category: 'Personal', color: 'lemon', colorSet: true, tags: ['sample'] }, now - 86400000 - 3000),
    createNote({ title: 'Reading plan', body: '1. Wuthering Heights\n2. Animal Farm\n3. Crime and punishment', category: 'Other', color: 'sakura', colorSet: true, tags: ['sample'] }, now - 2*86400000 - 2000),
    createNote({ title: 'Travel diary', body: 'India, a land where ancient traditions merge with modern wonders.', category: 'Other', color: 'grape', colorSet: true, tags: ['sample'] }, now - 3*86400000 - 1000),
  ];
}
