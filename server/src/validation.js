import { badRequest } from './errors.js';
import { NOTE_COLORS, NOTE_THEMES, NOTE_SORTS, LIMITS, normalizeTags } from './domain/note.js';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function rejectUnknown(obj, allowed, where = 'body') {
  const unknown = Object.keys(obj).filter((k) => !allowed.includes(k));
  if (unknown.length) throw badRequest(`Unknown field(s) in ${where}: ${unknown.join(', ')}.`, { fields: unknown });
}
export function requireObject(body) {
  if (!isPlainObject(body)) throw badRequest('Request body must be a JSON object.');
  return body;
}
// Accepts epoch ms (number or numeric string) or an ISO-8601 timestamp. Returns ms or null.
export function parseTimestamp(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.trunc(value);
  if (typeof value === 'string') {
    if (/^\d+$/.test(value)) return Number(value);
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return ms;
  }
  return undefined; // invalid marker
}
function optBool(obj, field, out) {
  if (obj[field] === undefined) return;
  if (typeof obj[field] !== 'boolean') throw badRequest(`"${field}" must be a boolean.`, { field });
  out[field] = obj[field];
}
function optString(obj, field, max, out, { trim = false } = {}) {
  if (obj[field] === undefined) return;
  if (typeof obj[field] !== 'string') throw badRequest(`"${field}" must be a string.`, { field });
  const v = trim ? obj[field].trim() : obj[field];
  if (v.length > max) throw badRequest(`"${field}" must be at most ${max} characters.`, { field, max });
  out[field] = v;
}

// Note fields a client may write. `partial` = PATCH semantics (all optional).
export function validateNoteInput(body, { partial = false, allowSyncFields = false } = {}) {
  requireObject(body);
  const allowed = ['id', 'title', 'body', 'tags', 'color', 'theme', 'pinned', 'archived', 'trashed',
    'clientUpdatedAt', 'baseVersion', ...(allowSyncFields ? ['createdAt', 'updatedAt', 'version', 'wordCount'] : [])] // version/wordCount accepted and ignored on sync;
  rejectUnknown(body, allowed);
  const out = {};
  if (body.id !== undefined) {
    if (typeof body.id !== 'string' || !ID_RE.test(body.id)) {
      throw badRequest('"id" must be 1-64 characters of letters, digits, "-" or "_".', { field: 'id' });
    }
    out.id = body.id;
  }
  optString(body, 'title', LIMITS.title, out, { trim: true });
  optString(body, 'body', LIMITS.body, out);
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) && typeof body.tags !== 'string') {
      throw badRequest('"tags" must be an array of strings (or a comma-separated string).', { field: 'tags' });
    }
    if (Array.isArray(body.tags) && body.tags.some((t) => typeof t !== 'string')) {
      throw badRequest('"tags" must contain only strings.', { field: 'tags' });
    }
    out.tags = normalizeTags(body.tags);
  }
  if (body.color !== undefined) {
    if (!NOTE_COLORS.includes(body.color)) {
      throw badRequest(`"color" must be one of: ${NOTE_COLORS.join(', ')}.`, { field: 'color', allowed: NOTE_COLORS });
    }
    out.color = body.color;
  }
  if (body.theme !== undefined) {
    if (body.theme !== null && !NOTE_THEMES.includes(body.theme)) {
      throw badRequest(`"theme" must be null or one of: ${NOTE_THEMES.join(', ')}.`, { field: 'theme', allowed: NOTE_THEMES });
    }
    out.theme = body.theme;
  }
  for (const f of ['pinned', 'archived', 'trashed']) optBool(body, f, out);
  if (body.clientUpdatedAt !== undefined) {
    const ms = parseTimestamp(body.clientUpdatedAt);
    if (ms === undefined || ms === null) throw badRequest('"clientUpdatedAt" must be epoch ms or an ISO timestamp.', { field: 'clientUpdatedAt' });
    out.clientUpdatedAt = ms;
  }
  if (body.baseVersion !== undefined) {
    if (!Number.isInteger(body.baseVersion) || body.baseVersion < 1) {
      throw badRequest('"baseVersion" must be a positive integer.', { field: 'baseVersion' });
    }
    out.baseVersion = body.baseVersion;
  }
  for (const f of ['createdAt', 'updatedAt']) {
    if (allowSyncFields && body[f] !== undefined) {
      const ms = parseTimestamp(body[f]);
      if (ms === undefined || ms === null) throw badRequest(`"${f}" must be epoch ms or an ISO timestamp.`, { field: f });
      out[f] = ms;
    }
  }
  if (!partial && out.title === undefined && out.body === undefined) {
    throw badRequest('A note needs at least a "title" or a "body".', { fields: ['title', 'body'] });
  }
  if (partial && Object.keys(out).filter((k) => !['id', 'clientUpdatedAt', 'baseVersion'].includes(k)).length === 0) {
    throw badRequest('Nothing to update: send at least one note field.');
  }
  return out;
}

export function validateAuthInput(body, { register = false } = {}) {
  requireObject(body);
  rejectUnknown(body, register ? ['name', 'email', 'password'] : ['email', 'password']);
  const out = {};
  if (typeof body.email !== 'string' || !EMAIL_RE.test(body.email.trim()) || body.email.trim().length > 254) {
    throw badRequest('"email" must be a valid email address.', { field: 'email' });
  }
  out.email = body.email.trim().toLowerCase();
  if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) {
    throw badRequest('"password" must be 8-128 characters.', { field: 'password' });
  }
  out.password = body.password;
  if (register && body.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length > 80) {
      throw badRequest('"name" must be a string of at most 80 characters.', { field: 'name' });
    }
    out.name = body.name.trim();
  }
  return out;
}

// Delta-sync composite cursor (gap G5): notes and tombstones form ONE
// stream ordered by (stamp, kind, id) — kind 'n' (note) before 't'
// (tombstone) at equal stamps. The opaque cursor is base64url JSON
// { v:1, t:stamp, k:kind, i:id } of the last delivered entry, so paging
// can neither skip same-timestamp entries (strict `>` on stamp alone
// did) nor let one stream's page hide the other's older entries.
export function encodeDeltaCursor({ stamp, kind, id }) {
  return Buffer.from(JSON.stringify({ v: 1, t: stamp, k: kind, i: id }), 'utf8').toString('base64url');
}
export function decodeDeltaCursor(value) {
  if (typeof value !== 'string' || value.length > 256) return null;
  try {
    const o = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (o?.v !== 1 || !Number.isInteger(o.t) || o.t < 0 || !['n', 't'].includes(o.k)
      || typeof o.i !== 'string' || !ID_RE.test(o.i)) return null;
    return { stamp: o.t, kind: o.k, id: o.i };
  } catch { return null; }
}

export function parseListQuery(query) {
  const allowed = ['q', 'search', 'tag', 'color', 'theme', 'pinned', 'archived', 'trashed', 'sort', 'page', 'limit', 'since', 'cursor'];
  rejectUnknown(query, allowed, 'query');
  const out = { sort: 'pinned-updated', page: 1, limit: 20 };
  const q = query.q ?? query.search;
  if (q !== undefined) {
    if (typeof q !== 'string' || q.length > 200) throw badRequest('"q" must be a string of at most 200 characters.', { field: 'q' });
    if (q.trim()) out.q = q.trim();
  }
  if (query.tag !== undefined) {
    const [tag] = normalizeTags([query.tag]);
    if (!tag) throw badRequest('"tag" must be a non-empty tag.', { field: 'tag' });
    out.tag = tag;
  }
  if (query.color !== undefined) {
    if (!NOTE_COLORS.includes(query.color)) throw badRequest(`"color" must be one of: ${NOTE_COLORS.join(', ')}.`, { field: 'color', allowed: NOTE_COLORS });
    out.color = query.color;
  }
  if (query.theme !== undefined) {
    if (!NOTE_THEMES.includes(query.theme)) throw badRequest(`"theme" must be one of: ${NOTE_THEMES.join(', ')}.`, { field: 'theme', allowed: NOTE_THEMES });
    out.theme = query.theme;
  }
  for (const f of ['pinned', 'archived', 'trashed']) {
    if (query[f] !== undefined) {
      if (query[f] !== 'true' && query[f] !== 'false') throw badRequest(`"${f}" must be "true" or "false".`, { field: f });
      out[f] = query[f] === 'true';
    }
  }
  if (query.sort !== undefined) {
    if (!NOTE_SORTS.includes(query.sort)) throw badRequest(`"sort" must be one of: ${NOTE_SORTS.join(', ')}.`, { field: 'sort', allowed: NOTE_SORTS });
    out.sort = query.sort;
  }
  const deltaMode = query.since !== undefined || query.cursor !== undefined;
  for (const [f, max] of [['page', 100000], ['limit', deltaMode ? 1000 : 100]]) {
    if (query[f] !== undefined) {
      const n = Number(query[f]);
      if (!Number.isInteger(n) || n < 1 || n > max) throw badRequest(`"${f}" must be an integer between 1 and ${max}.`, { field: f });
      out[f] = n;
    }
  }
  if (query.since !== undefined && query.cursor !== undefined) {
    throw badRequest('Send either "since" (first pull) or "cursor" (next page), not both.', { fields: ['since', 'cursor'] });
  }
  if (query.since !== undefined) {
    const ms = parseTimestamp(query.since);
    if (ms === undefined || ms === null) throw badRequest('"since" must be epoch ms or an ISO timestamp.', { field: 'since' });
    out.since = ms;
  }
  if (query.cursor !== undefined) {
    const cursor = decodeDeltaCursor(query.cursor);
    if (!cursor) throw badRequest('"cursor" is not a valid delta-sync cursor; restart the pull with "since".', { field: 'cursor' });
    out.cursor = cursor;
  }
  if (deltaMode && query.limit === undefined) out.limit = 500; // delta-sync page size
  return out;
}
