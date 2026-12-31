// Mirrors the frontend note model in ../../src/store.js exactly, so sync is a clean mapping:
// { id, title, body, tags, color, theme, pinned, archived, trashed, createdAt, updatedAt }
// theme = per-note theme id, or null to follow the client's global theme.
// createdAt/updatedAt are epoch milliseconds (numbers), as in the frontend.
// Server adds: version (revision counter), wordCount, deletedAt (tombstones only).
export const NOTE_COLORS = ['sakura', 'sky', 'mint', 'lemon', 'grape', 'peach', 'ink'];
export const NOTE_THEMES = ['sakura', 'ninja', 'magic', 'mecha', 'samurai', 'space',
  'devil-pact', 'twin-shadow', 'yin-yang-dragon', 'gothic-hunter',
  'monarch-domain', 'crimson-samurai',
  'deepak-light', 'lotus-dawn', 'temple-morning', 'peacock-feather', 'ganga-sunrise'];
export const NOTE_SORTS = ['pinned-updated', 'updated', 'created', 'title', 'words'];
export const LIMITS = { title: 200, body: 100_000, tags: 12, tagLength: 32, id: 64 };

// Same normalisation as the frontend normalizeTags().
export function normalizeTags(input) {
  const raw = Array.isArray(input) ? input : String(input || '').split(',');
  const seen = new Set(); const out = [];
  for (const t of raw) {
    const tag = String(t).trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-').slice(0, LIMITS.tagLength);
    if (tag && !seen.has(tag)) { seen.add(tag); out.push(tag); }
  }
  return out.slice(0, LIMITS.tags);
}
export function wordCount(text) {
  const s = String(text || '').trim();
  return s ? s.split(/\s+/).length : 0;
}
export function serializeNote(n) {
  return {
    id: n.id, title: n.title, body: n.body, tags: [...n.tags], color: n.color,
    theme: n.theme ?? null,
    pinned: n.pinned, archived: n.archived, trashed: n.trashed,
    createdAt: n.createdAt, updatedAt: n.updatedAt,
    version: n.version, wordCount: n.wordCount,
  };
}
