// In-memory repository — zero-setup default. Data is lost on restart; set
// MONGODB_URI for persistence. Implements the same interface as mongo.js.
import { randomUUID } from 'node:crypto';

const clone = (v) => (v == null ? v : structuredClone(v));

export function createMemoryRepository() {
  const users = new Map();          // id -> user
  const userIdByEmail = new Map();  // email -> id
  const notes = new Map();          // `${userId}:${id}` -> note
  const tombstones = new Map();     // `${userId}:${id}` -> { userId, id, deletedAt }
  const refreshTokens = new Map();  // tokenHash -> record
  const deniedAccess = new Map();   // jti -> expiresAtMs
  const key = (userId, id) => `${userId}:${id}`;

  return {
    mode: 'memory',
    async ready() { return true; },
    async close() {},

    async createUser({ name, email, passwordHash }) {
      if (userIdByEmail.has(email)) return null;
      const user = { id: randomUUID(), name: name || '', email, passwordHash, createdAt: Date.now() };
      users.set(user.id, user); userIdByEmail.set(email, user.id);
      return clone(user);
    },
    async findUserByEmail(email) { const id = userIdByEmail.get(email); return id ? clone(users.get(id)) : null; },
    async findUserById(id) { return clone(users.get(id) ?? null); },

    async saveRefreshToken(rec) { refreshTokens.set(rec.tokenHash, { ...rec }); },
    async findRefreshToken(tokenHash) { return clone(refreshTokens.get(tokenHash) ?? null); },
    // True only for the caller that actually revoked it (rotation claim).
    async revokeRefreshToken(tokenHash, at = Date.now()) {
      const rec = refreshTokens.get(tokenHash);
      if (!rec || rec.revokedAt) return false;
      rec.revokedAt = at;
      return true;
    },
    async revokeAllRefreshTokens(userId, at = Date.now()) {
      for (const rec of refreshTokens.values()) if (rec.userId === userId && !rec.revokedAt) rec.revokedAt = at;
    },
    async denyAccessToken(jti, expiresAtMs) { deniedAccess.set(jti, expiresAtMs); },
    async isAccessTokenDenied(jti) {
      const exp = deniedAccess.get(jti);
      if (exp === undefined) return false;
      if (exp <= Date.now()) { deniedAccess.delete(jti); return false; }
      return true;
    },

    async getNote(userId, id) { return clone(notes.get(key(userId, id)) ?? null); },
    async insertNote(note) {
      const k = key(note.userId, note.id);
      if (notes.has(k)) return null;
      notes.set(k, clone(note)); tombstones.delete(k);
      return clone(note);
    },
    // Conditional on version, mirroring mongo.js: null means a concurrent
    // update already moved the note past the version this write was based on.
    async replaceNote(note) {
      const k = key(note.userId, note.id);
      const existing = notes.get(k);
      if (!existing || existing.version !== note.version - 1) return null;
      notes.set(k, clone(note));
      return clone(note);
    },
    async getTombstone(userId, id) {
      return clone(tombstones.get(key(userId, id)) ?? null);
    },
    async recordTombstone(userId, id, deletedAt) {
      const tombstone = { userId, id, deletedAt };
      tombstones.set(key(userId, id), tombstone);
      return clone(tombstone);
    },
    async deleteNote(userId, id, deletedAt) {
      const k = key(userId, id);
      if (!notes.delete(k)) return false;
      tombstones.set(k, { userId, id, deletedAt });
      return true;
    },
    async listNotes(userId, f) {
      let out = [...notes.values()].filter((n) => n.userId === userId);
      if (f.trashed !== undefined) out = out.filter((n) => n.trashed === f.trashed);
      if (f.archived !== undefined) out = out.filter((n) => n.archived === f.archived);
      if (f.pinned !== undefined) out = out.filter((n) => n.pinned === f.pinned);
      if (f.color) out = out.filter((n) => n.color === f.color);
      if (f.theme) out = out.filter((n) => n.theme === f.theme);
      if (f.tag) out = out.filter((n) => n.tags.includes(f.tag));
      if (f.q) {
        const q = f.q.toLowerCase();
        out = out.filter((n) => n.title.toLowerCase().includes(q)
          || n.body.toLowerCase().includes(q) || n.tags.some((t) => t.includes(q)));
      }
      const by = {
        updated: (a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id),
        created: (a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id),
        title: (a, b) => (a.title || 'Untitled').localeCompare(b.title || 'Untitled') || a.id.localeCompare(b.id),
        words: (a, b) => b.wordCount - a.wordCount || b.updatedAt - a.updatedAt,
        'pinned-updated': (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id),
      };
      out.sort(by[f.sort] || by['pinned-updated']);
      const total = out.length;
      const start = (f.page - 1) * f.limit;
      return { items: clone(out.slice(start, start + f.limit)), total };
    },
    // One merged stream ordered by (stamp, kind, id), kind 'n' before 't'
    // at equal stamps. `after` is { stamp } for a legacy `since` pull
    // (strictly after the stamp) or { stamp, kind, id } for a composite
    // cursor page. The page limit applies to the merged stream, so no
    // entry can be skipped by the other stream's newer stamp (gap G5).
    async listChangedSince(userId, after, limit) {
      const kindOrder = { n: 0, t: 1 };
      const entries = [
        ...[...notes.values()].filter((n) => n.userId === userId)
          .map((n) => ({ stamp: n.updatedAt, kind: 'n', id: n.id, note: n })),
        ...[...tombstones.values()].filter((t) => t.userId === userId)
          .map((t) => ({ stamp: t.deletedAt, kind: 't', id: t.id, tombstone: t })),
      ].filter((e) => e.stamp > after.stamp
        || (after.kind !== undefined && e.stamp === after.stamp
          && (kindOrder[e.kind] > kindOrder[after.kind]
            || (e.kind === after.kind && e.id > after.id))))
        .sort((a, b) => a.stamp - b.stamp || kindOrder[a.kind] - kindOrder[b.kind] || a.id.localeCompare(b.id));
      const page = entries.slice(0, limit);
      const hasMore = entries.length > limit;
      const last = page[page.length - 1];
      return {
        notes: clone(page.filter((e) => e.kind === 'n').map((e) => e.note)),
        tombstones: clone(page.filter((e) => e.kind === 't').map((e) => e.tombstone)),
        hasMore,
        nextCursor: hasMore && last ? { stamp: last.stamp, kind: last.kind, id: last.id } : null,
      };
    },
    async tagCounts(userId) {
      const counts = new Map();
      for (const n of notes.values()) {
        if (n.userId !== userId || n.trashed) continue;
        for (const t of n.tags) counts.set(t, (counts.get(t) || 0) + 1);
      }
      return [...counts.entries()].map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
    },
  };
}
