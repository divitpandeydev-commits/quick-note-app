import { randomUUID } from 'node:crypto';
import { conflict, notFound, badRequest } from '../errors.js';
import { serializeNote, wordCount } from '../domain/note.js';
import { validateNoteInput, encodeDeltaCursor } from '../validation.js';

const WRITE_FIELDS = ['title', 'body', 'tags', 'color', 'theme', 'pinned', 'archived', 'trashed'];
const defaults = () => ({ title: '', body: '', tags: [], color: 'sakura', theme: null, pinned: false, archived: false, trashed: false });

export function createNotesService(repo, config) {
  const clampClientTime = (ms, now) => Math.min(ms, now + config.clockSkewMs);

  // Last-write-wins guard. Throws 409 with the server copy when the server is newer.
  function assertNotStale(existing, { clientUpdatedAt, baseVersion }) {
    if (baseVersion !== undefined && baseVersion !== existing.version) {
      throw conflict('VERSION_CONFLICT',
        'This note changed on the server since you loaded it. Review the server copy and retry.',
        { serverNote: serializeNote(existing) });
    }
    if (clientUpdatedAt !== undefined && clientUpdatedAt < existing.updatedAt) {
      throw conflict('VERSION_CONFLICT',
        'The server copy of this note is newer than your edit (last-write-wins).',
        { serverNote: serializeNote(existing) });
    }
  }

  function nextStamp(existing, clientUpdatedAt, now) {
    // updatedAt is server-assigned and strictly increases per note, so delta
    // sync (?since=) never misses a change. A client timestamp within the
    // allowed clock skew is honoured so offline edits keep their ordering.
    const client = clientUpdatedAt !== undefined ? clampClientTime(clientUpdatedAt, now) : now;
    return Math.max(now, client, (existing?.updatedAt ?? 0) + 1);
  }

  async function mustGet(userId, id) {
    const note = await repo.getNote(userId, id);
    // 404 (not 403) for other users' notes: existence is never leaked.
    if (!note) throw notFound('Note not found.');
    return note;
  }

  async function applyUpdate(userId, existing, input, now = Date.now()) {
    assertNotStale(existing, input);
    const merged = { ...existing };
    for (const f of WRITE_FIELDS) if (input[f] !== undefined) merged[f] = input[f];
    merged.updatedAt = nextStamp(existing, input.clientUpdatedAt, now);
    merged.version = existing.version + 1;
    merged.wordCount = wordCount(merged.body);
    const saved = await repo.replaceNote(merged);
    if (!saved) {
      // Lost a concurrent-update race between the LWW check and the write.
      const current = await repo.getNote(userId, existing.id);
      throw conflict('VERSION_CONFLICT',
        'This note changed on the server since you loaded it. Review the server copy and retry.',
        current ? { serverNote: serializeNote(current) } : undefined);
    }
    return saved;
  }

  return {
    async create(userId, input) {
      const now = Date.now();
      const id = input.id || `n-${now.toString(36)}-${randomUUID().slice(0, 8)}`;
      const existing = await repo.getNote(userId, id);
      if (existing) {
        throw conflict('NOTE_EXISTS', 'A note with this id already exists. Use PATCH or POST /api/notes/sync to update it.',
          { serverNote: serializeNote(existing) });
      }
      // A tombstone newer than this create means the note was permanently
      // deleted on another device; recreating it from a stale copy would
      // resurrect it. A genuinely new note (fresh timestamp) still wins.
      const tombstone = await repo.getTombstone(userId, id);
      const createStamp = input.clientUpdatedAt !== undefined
        ? clampClientTime(input.clientUpdatedAt, now) : now;
      if (tombstone && tombstone.deletedAt >= createStamp) {
        throw conflict('NOTE_DELETED', 'This note was permanently deleted on another device. Pull the latest changes and retry with a new id if you meant to recreate it.');
      }
      const note = {
        ...defaults(), userId, id,
        ...Object.fromEntries(WRITE_FIELDS.filter((f) => input[f] !== undefined).map((f) => [f, input[f]])),
        createdAt: now, updatedAt: nextStamp(null, input.clientUpdatedAt, now), version: 1,
      };
      note.wordCount = wordCount(note.body);
      const saved = await repo.insertNote(note);
      if (!saved) throw conflict('NOTE_EXISTS', 'A note with this id already exists.');
      return serializeNote(saved);
    },

    async get(userId, id) { return serializeNote(await mustGet(userId, id)); },

    async list(userId, query) {
      if (query.since !== undefined || query.cursor !== undefined) return this.delta(userId, query);
      const filters = { ...query, trashed: query.trashed ?? false };
      const { items, total } = await repo.listNotes(userId, filters);
      return {
        data: items.map(serializeNote),
        meta: {
          page: query.page, limit: query.limit, total,
          totalPages: Math.max(1, Math.ceil(total / query.limit)),
          hasNext: query.page * query.limit < total, hasPrev: query.page > 1,
          sort: query.sort, serverTime: Date.now(),
        },
      };
    },

    // Delta sync: notes changed after `since` (including trashed ones, so
    // the client sees trash/restore), plus tombstones for permanent
    // deletions, as ONE stream ordered by (stamp, kind, id). Page with
    // meta.nextCursor (`?cursor=…`) while hasMore — a bare next `since`
    // cannot express "half of the entries at timestamp T" and skipped
    // entries (gap G5). nextSince is kept only as a final watermark hint
    // when the pull is complete; it is null while hasMore.
    async delta(userId, { since, cursor, limit }) {
      const after = cursor ?? { stamp: since };
      const { notes, tombstones, hasMore, nextCursor } = await repo.listChangedSince(userId, after, limit);
      const stamps = [...notes.map((n) => n.updatedAt), ...tombstones.map((t) => t.deletedAt)];
      return {
        data: notes.map(serializeNote),
        tombstones: tombstones.map((t) => ({ id: t.id, deletedAt: t.deletedAt })),
        meta: {
          since: since ?? null, serverTime: Date.now(), count: notes.length,
          tombstoneCount: tombstones.length, hasMore,
          nextCursor: nextCursor ? encodeDeltaCursor(nextCursor) : null,
          nextSince: hasMore ? null : (stamps.length ? Math.max(...stamps) : (since ?? null)),
        },
      };
    },

    async update(userId, id, input) {
      if (input.id !== undefined && input.id !== id) throw badRequest('"id" in the body must match the URL id.', { field: 'id' });
      const existing = await mustGet(userId, id);
      return serializeNote(await applyUpdate(userId, existing, input));
    },

    // Toggle helpers: pin/archive are just flag updates through the same LWW path.
    async setFlag(userId, id, flag, value, input = {}) {
      const existing = await mustGet(userId, id);
      const target = value !== undefined ? value : !existing[flag];
      return serializeNote(await applyUpdate(userId, existing, { ...input, [flag]: target }));
    },

    async trash(userId, id, input = {}) { return this.setFlag(userId, id, 'trashed', true, input); },
    async restore(userId, id, input = {}) { return this.setFlag(userId, id, 'trashed', false, input); },

    async deleteForever(userId, id) {
      const existing = await mustGet(userId, id);
      if (!existing.trashed) {
        throw conflict('NOT_TRASHED', 'Only a trashed note can be permanently deleted. Move it to trash first (DELETE /api/notes/:id).');
      }
      const deletedAt = Math.max(Date.now(), existing.updatedAt + 1);
      await repo.deleteNote(userId, id, deletedAt);
      return { id, deletedAt, permanentlyDeleted: true };
    },

    async tags(userId) { return { data: await repo.tagCounts(userId) }; },

    // Bulk upsert for initial / catch-up sync. Each item is a full frontend
    // note (id + updatedAt required); LWW decides per item, nothing is
    // all-or-nothing. Optional tombstones permanently delete notes whose
    // server copy is not newer than the deletion.
    async bulkSync(userId, payload) {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw badRequest('Body must be an object like { "notes": [...] }.');
      }
      const unknown = Object.keys(payload).filter((k) => !['notes', 'tombstones'].includes(k));
      if (unknown.length) throw badRequest(`Unknown field(s) in body: ${unknown.join(', ')}.`, { fields: unknown });
      const items = payload.notes ?? [];
      const tombs = payload.tombstones ?? [];
      if (!Array.isArray(items) || items.length > 500) throw badRequest('"notes" must be an array of at most 500 notes.', { field: 'notes' });
      if (!Array.isArray(tombs) || tombs.length > 500) throw badRequest('"tombstones" must be an array of at most 500 entries.', { field: 'tombstones' });
      const now = Date.now();
      const results = [];
      for (const item of items) {
        const label = item && typeof item.id === 'string' ? item.id : null;
        try {
          const input = validateNoteInput(item, { allowSyncFields: true });
          if (!input.id) throw badRequest('Each synced note needs its client "id".', { field: 'id' });
          const clientUpdatedAt = input.updatedAt ?? input.clientUpdatedAt;
          if (clientUpdatedAt === undefined) throw badRequest('Each synced note needs "updatedAt" (epoch ms).', { field: 'updatedAt' });
          const existing = await repo.getNote(userId, input.id);
          if (!existing) {
            // Resurrection guard: a tombstone at/after this copy's
            // updatedAt means another device permanently deleted the note
            // after this copy was last edited — deletion wins.
            const tombstone = await repo.getTombstone(userId, input.id);
            if (tombstone && tombstone.deletedAt >= clampClientTime(clientUpdatedAt, now)) {
              results.push({ id: input.id, status: 'conflict', deletedAt: tombstone.deletedAt });
              continue;
            }
            const note = {
              ...defaults(), userId, id: input.id,
              ...Object.fromEntries(WRITE_FIELDS.filter((f) => input[f] !== undefined).map((f) => [f, input[f]])),
              createdAt: input.createdAt ?? clampClientTime(clientUpdatedAt, now),
              updatedAt: clampClientTime(clientUpdatedAt, now), version: 1,
            };
            note.wordCount = wordCount(note.body);
            const saved = await repo.insertNote(note);
            if (!saved) {
              // Lost a concurrent-insert race; report the winning copy
              // instead of crashing on serializeNote(null).
              const winner = await repo.getNote(userId, input.id);
              results.push(winner
                ? { id: input.id, status: 'conflict', note: serializeNote(winner) }
                : { id: input.id, status: 'error', error: { code: 'NOTE_EXISTS', message: 'A note with this id already exists.' } });
              continue;
            }
            results.push({ id: input.id, status: 'created', note: serializeNote(saved) });
          } else if (clampClientTime(clientUpdatedAt, now) < existing.updatedAt) {
            results.push({ id: input.id, status: 'conflict', note: serializeNote(existing) });
          } else {
            const saved = await applyUpdate(userId, existing, { ...input, clientUpdatedAt }, now);
            results.push({ id: input.id, status: 'updated', note: serializeNote(saved) });
          }
        } catch (e) {
          results.push({ id: label, status: 'error', error: { code: e.code || 'VALIDATION_ERROR', message: e.message } });
        }
      }
      const tombstoneResults = [];
      for (const t of tombs) {
        const label = t && typeof t.id === 'string' ? t.id : null;
        try {
          if (!label || typeof t.deletedAt !== 'number') throw badRequest('Each tombstone needs "id" and numeric "deletedAt".');
          const existing = await repo.getNote(userId, t.id);
          if (!existing) {
            // Record the tombstone even though the note never reached this
            // server: without it, a stale copy on another device could
            // re-upload (resurrect) the note later, and delta clients
            // would never learn about the deletion. Stamp it at server
            // time so delta pull propagates it.
            const deletedAt = Math.max(now, clampClientTime(t.deletedAt, now));
            await repo.recordTombstone(userId, t.id, deletedAt);
            tombstoneResults.push({ id: t.id, status: 'already-deleted', deletedAt });
            continue;
          }
          if (clampClientTime(t.deletedAt, now) < existing.updatedAt) {
            tombstoneResults.push({ id: t.id, status: 'conflict', note: serializeNote(existing) });
            continue;
          }
          const deletedAt = Math.max(now, existing.updatedAt + 1);
          await repo.deleteNote(userId, t.id, deletedAt);
          tombstoneResults.push({ id: t.id, status: 'deleted', deletedAt });
        } catch (e) {
          tombstoneResults.push({ id: label, status: 'error', error: { code: e.code || 'VALIDATION_ERROR', message: e.message } });
        }
      }
      return { results, tombstoneResults, serverTime: Date.now() };
    },
  };
}
