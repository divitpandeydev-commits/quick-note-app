// Pure feature logic for categories, channels, checklists, pattern/PIN
// locking, calendar, reminders, journal grouping and import/export.
// Framework-free and side-effect-free (hashSecret aside, which only reads
// WebCrypto) so it can be unit-tested with node:test.
//
// Conventions used throughout:
// - A note is a plain object; the fields read here are id, title, body,
//   category, channel, tags, createdAt, updatedAt, reminderAt, locked,
//   pinned, archived, trashed and photos. Timestamps may be epoch ms,
//   Date objects or ISO strings.
// - dateKeys are LOCAL calendar days, 'YYYY-MM-DD'.
// - Locked notes (locked/isLocked === true) never leak their body (or
//   photos) through an export unless opts.includeLocked === true.

export const CATEGORIES = ['All', 'Personal', 'Work', 'Other'];

export const LOCKED_PLACEHOLDER = '[Locked note — body hidden]';

const slugify = (name) =>
  String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const DEFAULT_CHANNELS = Object.freeze(
  [
    { id: 'notes', name: 'Notes', icon: '📝' },
    { id: 'to-do', name: 'To Do', icon: '✅' },
    { id: 'journal', name: 'Journal', icon: '📖' },
    { id: 'groceries', name: 'Groceries', icon: '🛒' },
    { id: 'favorite-quotes', name: 'Favorite quotes', icon: '💬' },
    { id: 'movies-to-watch', name: 'Movies to watch', icon: '🎬' },
    { id: 'shopping-list', name: 'Shopping list', icon: '🛍️' },
    { id: 'errands', name: 'Errands', icon: '🏃' },
    { id: 'habit-tracking', name: 'Habit tracking', icon: '📈' },
  ].map((c) => Object.freeze(c)),
);

// Accepts a name string or a { name, icon?, id? } object. Returns a fresh
// { id, name, icon } or null when there is no usable name. Names matching a
// default channel (case-insensitively) resolve to that default, so
// 'to do' and 'To Do' are the same channel.
export function normalizeChannel(input) {
  const raw = typeof input === 'string' ? { name: input } : input && typeof input === 'object' ? input : null;
  if (!raw) return null;
  const name = String(raw.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!name) return null;
  const known = DEFAULT_CHANNELS.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (known) return { ...known };
  const icon = String(raw.icon || '').trim().slice(0, 8) || '📌';
  return { id: slugify(raw.id || name) || 'channel', name, icon };
}

// Returns a NEW list with the channel appended; the input list is never
// mutated. Invalid names and duplicates (by id or case-insensitive name)
// return an unchanged copy.
export function addChannel(list, name) {
  const current = (Array.isArray(list) ? list : []).map(normalizeChannel).filter(Boolean);
  const channel = normalizeChannel(name);
  if (!channel) return current;
  const dupe = current.some(
    (c) => c.id === channel.id || c.name.toLowerCase() === channel.name.toLowerCase(),
  );
  return dupe ? current : [...current, channel];
}

// ---------------------------------------------------------------- checklists

// Matches: optional indent, optional -, *, + or "1." / "1)" bullet, then
// [ ], [x] or [X], then the item text.
const CHECKLIST_RE = /^(\s*(?:[-*+]|\d+[.)])?\s*)\[([ xX])\](\s*)(.*)$/;

export function parseChecklist(body) {
  const items = [];
  String(body || '')
    .split('\n')
    .forEach((line, lineIndex) => {
      const m = CHECKLIST_RE.exec(line.replace(/\r$/, ''));
      if (m) items.push({ lineIndex, text: m[4].trim(), done: m[2].toLowerCase() === 'x' });
    });
  return items;
}

// Flips one checklist line, preserving its indent, bullet and text exactly.
// A line that is not a checklist item (or is out of range) returns the body
// unchanged.
export function toggleChecklist(body, lineIndex) {
  const text = String(body || '');
  const lines = text.split('\n');
  if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= lines.length) return text;
  const cr = lines[lineIndex].endsWith('\r') ? '\r' : '';
  const m = CHECKLIST_RE.exec(cr ? lines[lineIndex].slice(0, -1) : lines[lineIndex]);
  if (!m) return text;
  const flipped = m[2].toLowerCase() === 'x' ? ' ' : 'x';
  lines[lineIndex] = `${m[1]}[${flipped}]${m[3]}${m[4]}${cr}`;
  return lines.join('\n');
}

// Accepts a body string or an already-parsed parseChecklist() array.
export function checklistProgress(bodyOrItems) {
  const items = Array.isArray(bodyOrItems) ? bodyOrItems : parseChecklist(bodyOrItems);
  const total = items.length;
  const done = items.filter((i) => i && i.done).length;
  return {
    total,
    done,
    remaining: total - done,
    ratio: total ? done / total : 0,
    percent: total ? Math.round((done / total) * 100) : 0,
  };
}

// ------------------------------------------------------------- pattern / PIN

// Accepts an array of dot indices, or a string like '0-1-2-5' / '0125'.
function patternDots(seq) {
  if (Array.isArray(seq)) return seq;
  if (typeof seq === 'string') {
    const trimmed = seq.trim();
    if (!trimmed) return [];
    return trimmed.includes('-') || trimmed.includes(',')
      ? trimmed.split(/[-,\s]+/).filter(Boolean).map(Number)
      : [...trimmed].map(Number);
  }
  return null;
}

// A valid unlock pattern touches at least 4 distinct dots of the 3x3 grid.
export function isValidPattern(seq) {
  const dots = patternDots(seq);
  if (!dots || dots.length < 4 || dots.length > 9) return false;
  if (!dots.every((d) => Number.isInteger(d) && d >= 0 && d <= 8)) return false;
  return new Set(dots).size === dots.length;
}

// Canonical storage form, e.g. '0-1-2-5'. Invalid patterns return '' so a
// bad sequence can never be stored as if it were a credential.
export function patternToString(seq) {
  return isValidPattern(seq) ? patternDots(seq).join('-') : '';
}

// SHA-256 hex of `${salt}:${secret}` via WebCrypto. When subtle crypto is
// unavailable (non-secure context, very old runtime) falls back to FNV-1a
// 64-bit, clearly prefixed 'fnv1a64:' so a fallback hash can never be
// mistaken for — or compared against — a SHA-256 hash. The fallback is a
// last resort for local obfuscation only; it is NOT a secure KDF, and
// neither is a single SHA-256 round: treat this as a lock-screen check,
// not encryption. opts.subtle may inject a SubtleCrypto (or null) for tests.
export async function hashSecret(secret, salt = '', opts = {}) {
  const material = `${String(salt ?? '')}:${String(secret ?? '')}`;
  const subtle = opts && 'subtle' in opts ? opts.subtle : globalThis.crypto?.subtle;
  if (subtle?.digest) {
    try {
      const digest = await subtle.digest('SHA-256', new TextEncoder().encode(material));
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch {
      // Fall through to the prefixed fallback rather than failing the unlock.
    }
  }
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(material)) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return `fnv1a64:${hash.toString(16).padStart(16, '0')}`;
}

export function isLockedNote(note) {
  return Boolean(note && (note.locked === true || note.isLocked === true));
}

// Masks a body (or a note's body) for display/export. A single fixed
// placeholder: it leaks neither the content nor its length/line count.
export function maskBody(bodyOrNote) {
  const body = bodyOrNote && typeof bodyOrNote === 'object' ? bodyOrNote.body : bodyOrNote;
  return String(body || '').trim() ? LOCKED_PLACEHOLDER : '';
}

const exportableBody = (note, opts) =>
  isLockedNote(note) && !opts?.includeLocked ? maskBody(note.body) || LOCKED_PLACEHOLDER : String(note?.body || '');

// --------------------------------------------------------------------- dates

export function toTime(value) {
  if (value == null || value === '') return NaN;
  const t = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(t) ? t : NaN;
}

const pad2 = (n) => String(n).padStart(2, '0');

export function toDateKey(value) {
  const t = toTime(value);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// The day a note belongs to on the calendar: its reminder if it has one,
// otherwise the day it was created.
export function effectiveNoteTime(note) {
  const reminder = toTime(note?.reminderAt);
  return Number.isFinite(reminder) ? reminder : toTime(note?.createdAt);
}

const liveNotes = (notes) => (Array.isArray(notes) ? notes : []).filter((n) => n && typeof n === 'object' && !n.trashed);

const byEffectiveTime = (a, b) =>
  effectiveNoteTime(a) - effectiveNoteTime(b) || String(a.title || '').localeCompare(String(b.title || ''));

// month is 1-12. Returns an array of weeks (Sunday-first, 4-6 rows), each
// an array of 7 cells { dateKey, day, inMonth, notes } including the
// leading/trailing days of adjacent months. Notes sit on
// reminderAt || createdAt; trashed notes are omitted.
export function calendarMonth(year, month, notes = []) {
  const y = Number(year);
  const m = Number(month);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return [];
  const byKey = new Map();
  for (const note of liveNotes(notes)) {
    const key = toDateKey(effectiveNoteTime(note));
    if (!key) continue;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(note);
  }
  for (const list of byKey.values()) list.sort(byEffectiveTime);

  const first = new Date(y, m - 1, 1);
  const cursor = new Date(y, m - 1, 1 - first.getDay()); // back to Sunday
  const weeks = [];
  do {
    const week = [];
    for (let i = 0; i < 7; i += 1) {
      const dateKey = toDateKey(cursor);
      week.push({
        dateKey,
        day: cursor.getDate(),
        inMonth: cursor.getMonth() === m - 1,
        notes: byKey.get(dateKey) || [],
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  } while (cursor.getMonth() === m - 1);
  return weeks;
}

// date may be a 'YYYY-MM-DD' dateKey, a Date, or a timestamp.
export function notesOnDate(notes, date) {
  const key = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : toDateKey(date);
  if (!key) return [];
  return liveNotes(notes)
    .filter((n) => toDateKey(effectiveNoteTime(n)) === key)
    .sort(byEffectiveTime);
}

// Reminders still in the future (strictly after `now`), soonest first.
// Archived/trashed notes never fire. opts: { limit, withinMs }.
export function upcomingReminders(notes, now = Date.now(), opts = {}) {
  const at = toTime(now);
  const from = Number.isFinite(at) ? at : Date.now();
  let out = liveNotes(notes)
    .filter((n) => !n.archived && Number.isFinite(toTime(n.reminderAt)) && toTime(n.reminderAt) > from)
    .filter((n) => !Number.isFinite(opts?.withinMs) || toTime(n.reminderAt) <= from + opts.withinMs)
    .sort((a, b) => toTime(a.reminderAt) - toTime(b.reminderAt));
  if (Number.isInteger(opts?.limit) && opts.limit >= 0) out = out.slice(0, opts.limit);
  return out;
}

// Reminders at or before `now` (most overdue first) — the ones that should
// have fired. opts: { limit, since } to ignore ancient ones.
export function dueReminders(notes, now = Date.now(), opts = {}) {
  const at = toTime(now);
  const upto = Number.isFinite(at) ? at : Date.now();
  const since = toTime(opts?.since);
  let out = liveNotes(notes)
    .filter((n) => !n.archived && !n.reminderDone && Number.isFinite(toTime(n.reminderAt)) && toTime(n.reminderAt) <= upto)
    .filter((n) => !Number.isFinite(since) || toTime(n.reminderAt) >= since)
    .sort((a, b) => toTime(a.reminderAt) - toTime(b.reminderAt));
  if (Number.isInteger(opts?.limit) && opts.limit >= 0) out = out.slice(0, opts.limit);
  return out;
}

// ------------------------------------------------------------------- journal

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function journalLabel(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!m) return String(dateKey || '');
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

// Groups notes by the local day they were created (journal entries belong
// to the day they were written, not their reminder day), newest day first,
// newest note first within a day. Pass already-filtered journal notes;
// trashed notes and notes with no usable createdAt are omitted.
export function groupJournal(notes) {
  const byKey = new Map();
  for (const note of liveNotes(notes)) {
    const t = Number.isFinite(toTime(note.createdAt)) ? toTime(note.createdAt) : toTime(note.updatedAt);
    const key = toDateKey(t);
    if (!key) continue;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(note);
  }
  return [...byKey.keys()]
    .sort()
    .reverse()
    .map((dateKey) => ({
      dateKey,
      label: journalLabel(dateKey),
      notes: byKey.get(dateKey).sort((a, b) => toTime(b.createdAt) - toTime(a.createdAt)),
    }));
}

// ------------------------------------------------------------------- exports

const noteTitle = (note) => (isLockedNote(note) ? 'Locked note' : String(note?.title || '').trim() || 'Untitled');
const channelName = (note) => normalizeChannel(note?.channel)?.name || '';
const isoOrEmpty = (value) => {
  const t = toTime(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : '';
};

// Human-readable plain-text export. Locked bodies are masked unless
// opts.includeLocked === true.
export function exportText(notes, opts = {}) {
  const list = Array.isArray(notes) ? notes.filter((n) => n && typeof n === 'object') : [];
  return list
    .map((note) => {
      const lines = [noteTitle(note)];
      const meta = [];
      if (note.category) meta.push(`Category: ${note.category}`);
      if (channelName(note)) meta.push(`Channel: ${channelName(note)}`);
      if (!isLockedNote(note) && Array.isArray(note.tags) && note.tags.length) meta.push(`Tags: ${note.tags.join(', ')}`);
      if (isoOrEmpty(note.createdAt)) meta.push(`Created: ${isoOrEmpty(note.createdAt)}`);
      if (isoOrEmpty(note.reminderAt)) meta.push(`Reminder: ${isoOrEmpty(note.reminderAt)}`);
      if (meta.length) lines.push(meta.join(' · '));
      lines.push('', exportableBody(note, opts));
      return lines.join('\n').trimEnd();
    })
    .join('\n\n---\n\n');
}

const CSV_COLUMNS = [
  'id', 'title', 'body', 'category', 'channel', 'tags',
  'createdAt', 'updatedAt', 'reminderAt', 'locked', 'pinned', 'archived',
];

// RFC 4180 quoting: quote when the field contains a quote, comma or
// newline; double any embedded quotes. Rows are CRLF-separated.
const csvField = (value) => {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function exportCSV(notes, opts = {}) {
  const list = Array.isArray(notes) ? notes.filter((n) => n && typeof n === 'object') : [];
  const rows = list.map((note) =>
    [
      note.id || '',
      noteTitle(note),
      exportableBody(note, opts),
      note.category || '',
      channelName(note),
      isLockedNote(note) ? '' : (Array.isArray(note.tags) ? note.tags.join('; ') : ''),
      isoOrEmpty(note.createdAt),
      isoOrEmpty(note.updatedAt),
      isoOrEmpty(note.reminderAt),
      String(isLockedNote(note)),
      String(Boolean(note.pinned)),
      String(Boolean(note.archived)),
    ]
      .map(csvField)
      .join(','),
  );
  return [CSV_COLUMNS.join(','), ...rows].join('\r\n');
}

// Serialises theme definitions plus the user's choices (a theme id string,
// an array of ids, or a choices object such as { global, perNote }).
// opts.exportedAt may pin the timestamp (tests, reproducible exports).
export function exportThemesJSON(themes, choices = {}, opts = {}) {
  const normalizedChoices =
    typeof choices === 'string'
      ? { global: choices }
      : Array.isArray(choices)
        ? { selected: choices }
        : choices && typeof choices === 'object'
          ? choices
          : {};
  return JSON.stringify(
    {
      app: 'quick-note-app',
      kind: 'themes',
      version: 1,
      exportedAt: isoOrEmpty(opts?.exportedAt) || new Date().toISOString(),
      themes: themes ?? [],
      choices: normalizedChoices,
    },
    null,
    2,
  );
}

// Flattens note.photos into [{ noteId, title, src, caption }] for an image
// export/gallery. A photo may be a src string or { src|url|dataUrl,
// caption|title|alt }. Photos of locked notes are withheld unless
// opts.includeLocked === true; exact duplicates within a note collapse.
export function collectExportImages(notes, opts = {}) {
  const out = [];
  const seen = new Set();
  for (const note of Array.isArray(notes) ? notes : []) {
    if (!note || typeof note !== 'object' || note.trashed) continue;
    if (isLockedNote(note) && !opts?.includeLocked) continue;
    for (const photo of Array.isArray(note.photos) ? note.photos : []) {
      const src =
        typeof photo === 'string'
          ? photo.trim()
          : String(photo?.src || photo?.url || photo?.dataUrl || '').trim();
      if (!src) continue;
      const key = `${note.id || ''}\n${src}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        noteId: note.id || '',
        title: noteTitle(note),
        src,
        caption:
          typeof photo === 'object' && photo
            ? String(photo.caption || photo.title || photo.alt || '')
            : '',
      });
    }
  }
  return out;
}

// -------------------------------------------------------------------- import

const filenameTitle = (filename) =>
  String(filename || '')
    .split(/[\\/]/)
    .pop()
    .replace(/\.(txt|md|markdown|text)$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Parses one plain-text / Markdown file into a one-element array of note
// partials (ready for createNote), or [] for an empty file. Title comes
// from a leading '# heading', else a short first line followed by a blank
// line (or the only line), else the filename. The title line is removed
// from the body; the rest of the body is preserved as written.
export function parseTextImport(text, filename = '') {
  const cleaned = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!cleaned.trim()) return [];
  const lines = cleaned.split('\n');
  const firstIdx = lines.findIndex((l) => l.trim());
  const first = lines[firstIdx].trim();
  const heading = /^#{1,6}\s+(.*)$/.exec(first);
  const rest = lines.slice(firstIdx + 1);
  const nextNonBlank = rest.findIndex((l) => l.trim());

  let title = '';
  let bodyLines = lines.slice(firstIdx);
  if (heading) {
    title = heading[1].trim();
    bodyLines = rest;
  } else if (first.length <= 80 && (nextNonBlank === -1 || rest[0].trim() === '')) {
    title = first;
    bodyLines = rest;
  } else {
    title = filenameTitle(filename) || 'Imported note';
  }
  const body = bodyLines.join('\n').replace(/^\n+/, '').trimEnd();
  return [
    {
      title: (title || filenameTitle(filename) || 'Imported note').slice(0, 200),
      body,
      category: 'Other',
      channel: 'Notes',
      tags: [],
    },
  ];
}
