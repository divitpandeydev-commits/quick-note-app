// Mongoose + MongoDB repository — used when MONGODB_URI is set.
// Same interface as memory.js. Note ids are client ids, unique per user
// (compound unique index on { userId, id }), mirroring the frontend model.
import mongoose from 'mongoose';

// NOTE: `unique: true` already creates an index; adding `index: true` on
// top (as earlier revisions did) declares a redundant second index.
const userSchema = new mongoose.Schema({
  _id: { type: String, maxlength: 64 }, // uuid
  name: { type: String, default: '', maxlength: 80 },
  email: {
    type: String, required: true, unique: true, lowercase: true, trim: true,
    maxlength: 254, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  passwordHash: { type: String, required: true, maxlength: 255 },
  createdAt: { type: Number, required: true, min: 0 },
}, { versionKey: false });

const noteSchema = new mongoose.Schema({
  userId: { type: String, required: true, maxlength: 64 },
  id: { type: String, required: true, maxlength: 64, match: /^[A-Za-z0-9_-]+$/ },
  title: { type: String, default: '', maxlength: 200 },
  body: { type: String, default: '', maxlength: 100000 },
  tags: {
    type: [{ type: String, maxlength: 32 }], default: [],
    validate: { validator: (v) => v.length <= 12, message: 'at most 12 tags' },
  },
  color: { type: String, enum: ['sakura', 'sky', 'mint', 'lemon', 'grape', 'peach', 'ink'], default: 'sakura' },
  theme: { type: String, enum: [null, 'sakura', 'ninja', 'magic', 'mecha', 'samurai', 'space',
    'devil-pact', 'twin-shadow', 'yin-yang-dragon', 'gothic-hunter',
    'monarch-domain', 'crimson-samurai',
    'deepak-light', 'lotus-dawn', 'temple-morning', 'peacock-feather', 'ganga-sunrise'], default: null },
  pinned: { type: Boolean, default: false },
  archived: { type: Boolean, default: false },
  trashed: { type: Boolean, default: false },
  createdAt: { type: Number, required: true, min: 0 },
  updatedAt: { type: Number, required: true, min: 0 },
  version: {
    type: Number, required: true, default: 1, min: 1,
    validate: { validator: Number.isInteger, message: 'version must be a whole number' },
  },
  wordCount: {
    type: Number, default: 0, min: 0,
    validate: { validator: Number.isInteger, message: 'wordCount must be a whole number' },
  },
}, { versionKey: false });
noteSchema.index({ userId: 1, id: 1 }, { unique: true });
// Delta sync sorts by { updatedAt: 1, id: 1 }; id is in the index so the
// sort is served by the index instead of a blocking in-memory sort.
noteSchema.index({ userId: 1, updatedAt: 1, id: 1 });
noteSchema.index({ userId: 1, trashed: 1, archived: 1, pinned: -1, updatedAt: -1 }); // list views
// Tag filter (list defaults trashed=false) and tagCounts ($match
// { userId, trashed: false } then $unwind tags) both use this shape.
noteSchema.index({ userId: 1, trashed: 1, tags: 1 });
// Declared for a future relevance-ranked search. Today's ?q= is substring
// regex (frontend semantics) and does NOT use this index; it still taxes
// every note write. Drop it if search stays substring-based.
noteSchema.index({ title: 'text', body: 'text', tags: 'text' });

const tombstoneSchema = new mongoose.Schema({
  userId: { type: String, required: true, maxlength: 64 },
  id: { type: String, required: true, maxlength: 64 },
  deletedAt: { type: Number, required: true, min: 0 },
  // TTL cleanup after 90 days; clients offline longer than that must full-resync.
  expiresAt: { type: Date, default: () => new Date(Date.now() + 90 * 24 * 3600 * 1000) },
}, { versionKey: false });
tombstoneSchema.index({ userId: 1, id: 1 }, { unique: true });
tombstoneSchema.index({ userId: 1, deletedAt: 1, id: 1 }); // delta sync sort
tombstoneSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const refreshSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true, match: /^[a-f0-9]{64}$/ },
  userId: { type: String, required: true, maxlength: 64, index: true }, // revoke-all
  expiresAt: { type: Number, required: true, min: 0 }, // epoch ms, API-facing
  revokedAt: { type: Number, default: null },
  createdAt: { type: Number, required: true, min: 0 },
  // TTL needs a Date field; expiresAt is epoch-ms Number, so without this
  // refresh records would accumulate forever. Revoked tokens stay until
  // expiry so reuse detection keeps working, then MongoDB purges them.
  purgeAt: {
    type: Date,
    default: function purgeAtDefault() { return new Date(this.expiresAt); },
  },
}, { versionKey: false });
refreshSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

const deniedSchema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true, maxlength: 64 },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });
deniedSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const plainUser = (u) => (u ? { id: u._id, name: u.name, email: u.email, passwordHash: u.passwordHash, createdAt: u.createdAt } : null);
const plainNote = (n) => (n ? {
  userId: n.userId, id: n.id, title: n.title, body: n.body, tags: [...n.tags], color: n.color, theme: n.theme ?? null,
  pinned: n.pinned, archived: n.archived, trashed: n.trashed,
  createdAt: n.createdAt, updatedAt: n.updatedAt, version: n.version, wordCount: n.wordCount,
} : null);

export function defineModels() {
  return {
    User: mongoose.models.QnUser || mongoose.model('QnUser', userSchema),
    Note: mongoose.models.QnNote || mongoose.model('QnNote', noteSchema),
    Tombstone: mongoose.models.QnTombstone || mongoose.model('QnTombstone', tombstoneSchema),
    Refresh: mongoose.models.QnRefreshToken || mongoose.model('QnRefreshToken', refreshSchema),
    Denied: mongoose.models.QnDeniedToken || mongoose.model('QnDeniedToken', deniedSchema),
  };
}

// One pool per process; instances x maxPoolSize must stay under the Atlas
// connection limit, hence 10 rather than Mongoose's default 100.
// autoIndex is off in production: index builds/drops are a deploy step
// (scripts/ensure-indexes.js), not a boot-time race between instances.
export function mongoConnectOptions(env = process.env) {
  const int = (name, fallback) => {
    const v = Number.parseInt(env[name] ?? '', 10);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  return {
    maxPoolSize: int('MONGODB_MAX_POOL_SIZE', 10),
    minPoolSize: 0,
    // Bound pool waits so overload fails fast and visibly instead of
    // queueing requests until they time out elsewhere; prune idle
    // connections so scaled-down instances release their share.
    waitQueueTimeoutMS: int('MONGODB_WAIT_QUEUE_TIMEOUT_MS', 5000),
    maxIdleTimeMS: 60_000,
    serverSelectionTimeoutMS: int('MONGODB_SERVER_SELECTION_TIMEOUT_MS', 5000),
    connectTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
    retryWrites: true,
    autoIndex: env.NODE_ENV !== 'production',
  };
}

export async function createMongoRepository(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, mongoConnectOptions());
  const { User, Note, Tombstone, Refresh, Denied } = defineModels();
  await Promise.all([User.init(), Note.init(), Tombstone.init(), Refresh.init(), Denied.init()]);

  // Upserts a tombstone, refreshing the 90-day TTL on every (re-)delete:
  // upserting only deletedAt would keep a stale TTL from an earlier
  // tombstone and could purge this deletion record early.
  async function upsertTombstone(userId, id, deletedAt) {
    const update = { $set: { deletedAt, expiresAt: new Date(deletedAt + 90 * 24 * 3600 * 1000) } };
    try {
      await Tombstone.updateOne({ userId, id }, update, { upsert: true, runValidators: true });
    } catch (e) {
      if (e.code !== 11000) throw e;
      await Tombstone.updateOne({ userId, id }, update, { runValidators: true });
    }
    return { userId, id, deletedAt };
  }

  return {
    mode: 'mongodb',
    async ready() { return mongoose.connection.readyState === 1; },
    async close() { await mongoose.disconnect(); },

    async createUser({ name, email, passwordHash }) {
      const { randomUUID } = await import('node:crypto');
      try {
        const u = await User.create({ _id: randomUUID(), name: name || '', email, passwordHash, createdAt: Date.now() });
        return plainUser(u);
      } catch (e) { if (e.code === 11000) return null; throw e; }
    },
    async findUserByEmail(email) { return plainUser(await User.findOne({ email: String(email).trim().toLowerCase() }).lean()); },
    async findUserById(id) { return plainUser(await User.findById(id).lean()); },

    async saveRefreshToken(rec) { await Refresh.create(rec); },
    async findRefreshToken(tokenHash) {
      const r = await Refresh.findOne({ tokenHash }).lean();
      return r ? { tokenHash: r.tokenHash, userId: r.userId, expiresAt: r.expiresAt, revokedAt: r.revokedAt, createdAt: r.createdAt } : null;
    },
    // Returns true only for the caller that actually revoked it — the
    // conditional update is the rotation claim (see authService.refresh).
    async revokeRefreshToken(tokenHash, at = Date.now()) {
      const res = await Refresh.updateOne({ tokenHash, revokedAt: null }, { $set: { revokedAt: at } });
      return res.modifiedCount > 0;
    },
    async revokeAllRefreshTokens(userId, at = Date.now()) {
      await Refresh.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: at } });
    },
    async denyAccessToken(jti, expiresAtMs) {
      const update = { $set: { expiresAt: new Date(expiresAtMs) } };
      try {
        await Denied.updateOne({ jti }, update, { upsert: true });
      } catch (e) {
        if (e.code !== 11000) throw e; // concurrent upsert won; retry as update
        await Denied.updateOne({ jti }, update);
      }
    },
    async isAccessTokenDenied(jti) { return Boolean(await Denied.exists({ jti, expiresAt: { $gt: new Date() } })); },

    async getNote(userId, id) { return plainNote(await Note.findOne({ userId, id }).lean()); },
    async insertNote(note) {
      try {
        const n = await Note.create(note);
        await Tombstone.deleteOne({ userId: note.userId, id: note.id });
        return plainNote(n);
      } catch (e) { if (e.code === 11000) return null; throw e; }
    },
    // Conditional replace: only applies if the stored version is exactly
    // one behind the incoming note, so two concurrent updates that both
    // passed the service-layer LWW check cannot silently overwrite each
    // other. Returns null on a version race (service turns it into 409).
    async replaceNote(note) {
      const n = await Note.findOneAndUpdate(
        { userId: note.userId, id: note.id, version: note.version - 1 },
        { $set: note },
        { new: true, runValidators: true },
      ).lean();
      return plainNote(n);
    },
    async getTombstone(userId, id) {
      const t = await Tombstone.findOne({ userId, id }).lean();
      return t ? { userId: t.userId, id: t.id, deletedAt: t.deletedAt } : null;
    },
    async recordTombstone(userId, id, deletedAt) {
      return upsertTombstone(userId, id, deletedAt);
    },
    async deleteNote(userId, id, deletedAt) {
      const res = await Note.deleteOne({ userId, id });
      if (!res.deletedCount) return false;
      // Note delete + tombstone write are not one transaction (needs a
      // replica set / Atlas); see DATABASE.md for the upgrade path.
      await upsertTombstone(userId, id, deletedAt);
      return true;
    },
    async listNotes(userId, f) {
      const filter = { userId };
      if (f.trashed !== undefined) filter.trashed = f.trashed;
      if (f.archived !== undefined) filter.archived = f.archived;
      if (f.pinned !== undefined) filter.pinned = f.pinned;
      if (f.color) filter.color = f.color;
      if (f.theme) filter.theme = f.theme;
      if (f.tag) filter.tags = f.tag;
      if (f.q) {
        // Substring search, matching the frontend searchNotes() semantics exactly.
        // (A text index exists for a future relevance-ranked search.)
        const rx = new RegExp(escapeRegExp(f.q), 'i');
        filter.$or = [{ title: rx }, { body: rx }, { tags: rx }];
      }
      const sorts = {
        updated: { updatedAt: -1, id: 1 },
        created: { createdAt: -1, id: 1 },
        title: { title: 1, id: 1 },
        words: { wordCount: -1, updatedAt: -1 },
        'pinned-updated': { pinned: -1, updatedAt: -1, id: 1 },
      };
      const [items, total] = await Promise.all([
        Note.find(filter).sort(sorts[f.sort] || sorts['pinned-updated'])
          .skip((f.page - 1) * f.limit).limit(f.limit).lean(),
        Note.countDocuments(filter),
      ]);
      return { items: items.map(plainNote), total };
    },
    // Merged (stamp, kind, id) stream, same contract as memory.js.
    // `after.kind` undefined = legacy `since` (strictly after the stamp).
    // At an equal stamp notes sort before tombstones, so after a note
    // cursor the tombstones at that stamp are all still pending, and
    // after a tombstone cursor the notes at that stamp are all delivered.
    // Both queries ride the {userId, updatedAt|deletedAt, id} indexes.
    async listChangedSince(userId, after, limit) {
      const { stamp, kind, id } = after;
      const noteFilter = kind === 'n'
        ? { userId, $or: [{ updatedAt: { $gt: stamp } }, { updatedAt: stamp, id: { $gt: id } }] }
        : { userId, updatedAt: { $gt: stamp } };
      const tombFilter = kind === 't'
        ? { userId, $or: [{ deletedAt: { $gt: stamp } }, { deletedAt: stamp, id: { $gt: id } }] }
        : kind === 'n'
          ? { userId, deletedAt: { $gte: stamp } }
          : { userId, deletedAt: { $gt: stamp } };
      const [notes, tombs] = await Promise.all([
        Note.find(noteFilter).sort({ updatedAt: 1, id: 1 }).limit(limit + 1).lean(),
        Tombstone.find(tombFilter).sort({ deletedAt: 1, id: 1 }).limit(limit + 1).lean(),
      ]);
      const kindOrder = { n: 0, t: 1 };
      const entries = [
        ...notes.map((n) => ({ stamp: n.updatedAt, kind: 'n', id: n.id, note: n })),
        ...tombs.map((t) => ({ stamp: t.deletedAt, kind: 't', id: t.id, tombstone: t })),
      ].sort((a, b) => a.stamp - b.stamp || kindOrder[a.kind] - kindOrder[b.kind] || a.id.localeCompare(b.id));
      const page = entries.slice(0, limit);
      const hasMore = entries.length > limit;
      const last = page[page.length - 1];
      return {
        notes: page.filter((e) => e.kind === 'n').map((e) => plainNote(e.note)),
        tombstones: page.filter((e) => e.kind === 't')
          .map((e) => ({ userId: e.tombstone.userId, id: e.tombstone.id, deletedAt: e.tombstone.deletedAt })),
        hasMore,
        nextCursor: hasMore && last ? { stamp: last.stamp, kind: last.kind, id: last.id } : null,
      };
    },
    async tagCounts(userId) {
      const rows = await Note.aggregate([
        { $match: { userId, trashed: false } },
        { $unwind: '$tags' },
        { $group: { _id: '$tags', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]);
      return rows.map((r) => ({ tag: r._id, count: r.count }));
    },
  };
}
