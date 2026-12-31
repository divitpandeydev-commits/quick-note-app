import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORIES, DEFAULT_CHANNELS, LOCKED_PLACEHOLDER,
  normalizeChannel, addChannel,
  parseChecklist, toggleChecklist, checklistProgress,
  isValidPattern, patternToString, hashSecret, maskBody, isLockedNote,
  calendarMonth, notesOnDate, upcomingReminders, dueReminders, groupJournal,
  exportText, exportCSV, exportThemesJSON, collectExportImages, parseTextImport,
} from './features.js';

// Local-time constructor so calendar expectations hold in any timezone.
const at = (y, mo, d, h = 12, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const note = (partial = {}) => ({
  id: 'n1', title: 'Title', body: 'Body', tags: [],
  createdAt: at(2026, 12, 31), updatedAt: at(2026, 12, 31), ...partial,
});

test('CATEGORIES is exactly All/Personal/Work/Other', () => {
  assert.deepEqual(CATEGORIES, ['All', 'Personal', 'Work', 'Other']);
});

test('DEFAULT_CHANNELS has the nine channels, each with id, name and icon', () => {
  assert.deepEqual(DEFAULT_CHANNELS.map((c) => c.name), [
    'Notes', 'To Do', 'Journal', 'Groceries', 'Favorite quotes',
    'Movies to watch', 'Shopping list', 'Errands', 'Habit tracking',
  ]);
  for (const c of DEFAULT_CHANNELS) {
    assert.ok(c.id && c.icon, `channel ${c.name} needs id and icon`);
  }
  assert.equal(new Set(DEFAULT_CHANNELS.map((c) => c.id)).size, 9);
});

test('normalizeChannel trims, collapses space and slugs custom channels', () => {
  assert.deepEqual(normalizeChannel('  Travel   Ideas '),
    { id: 'travel-ideas', name: 'Travel Ideas', icon: '📌' });
  assert.deepEqual(normalizeChannel({ name: 'Ideas', icon: '💡' }),
    { id: 'ideas', name: 'Ideas', icon: '💡' });
});

test('normalizeChannel resolves default names case-insensitively', () => {
  assert.deepEqual(normalizeChannel('to do'), { id: 'to-do', name: 'To Do', icon: '✅' });
  assert.equal(normalizeChannel('JOURNAL').icon, '📖');
});

test('normalizeChannel rejects empty input', () => {
  for (const bad of ['', '   ', null, undefined, 42, {}, { name: ' ' }]) {
    assert.equal(normalizeChannel(bad), null, JSON.stringify(bad));
  }
});

test('addChannel appends without mutating the original list', () => {
  const before = [...DEFAULT_CHANNELS];
  const after = addChannel(before, 'Travel');
  assert.equal(before.length, 9);
  assert.equal(after.length, 10);
  assert.equal(after.at(-1).name, 'Travel');
  assert.notEqual(after, before);
});

test('addChannel ignores duplicates and invalid names', () => {
  assert.equal(addChannel(DEFAULT_CHANNELS, 'journal').length, 9);
  assert.equal(addChannel(DEFAULT_CHANNELS, '  ').length, 9);
  const once = addChannel([], 'Ideas');
  assert.equal(addChannel(once, 'IDEAS').length, 1);
  assert.deepEqual(addChannel(null, 'Ideas').map((c) => c.name), ['Ideas']);
});

test('parseChecklist finds items with line indices and done state', () => {
  const body = ['Intro', '- [ ] milk', '- [x] eggs', 'plain line', '* [X] bread', '[ ] loose'].join('\n');
  assert.deepEqual(parseChecklist(body), [
    { lineIndex: 1, text: 'milk', done: false },
    { lineIndex: 2, text: 'eggs', done: true },
    { lineIndex: 4, text: 'bread', done: true },
    { lineIndex: 5, text: 'loose', done: false },
  ]);
});

test('parseChecklist handles indent, numbering, empty and non-checklist text', () => {
  assert.deepEqual(parseChecklist('  1. [ ] first\r\n+ [x] second'), [
    { lineIndex: 0, text: 'first', done: false },
    { lineIndex: 1, text: 'second', done: true },
  ]);
  assert.deepEqual(parseChecklist(''), []);
  assert.deepEqual(parseChecklist(null), []);
  assert.deepEqual(parseChecklist('a [bracket] but no checkbox'), []);
});

test('toggleChecklist flips both ways and preserves formatting', () => {
  const body = 'Head\n  - [ ] milk\n- [x] eggs';
  assert.equal(toggleChecklist(body, 1), 'Head\n  - [x] milk\n- [x] eggs');
  assert.equal(toggleChecklist(body, 2), 'Head\n  - [ ] milk\n- [ ] eggs');
  assert.equal(toggleChecklist(toggleChecklist(body, 1), 1), body);
});

test('toggleChecklist leaves non-checklist and out-of-range lines untouched', () => {
  const body = 'Head\n- [ ] milk';
  assert.equal(toggleChecklist(body, 0), body);
  assert.equal(toggleChecklist(body, 99), body);
  assert.equal(toggleChecklist(body, -1), body);
  assert.equal(toggleChecklist(null, 0), '');
  assert.equal(toggleChecklist('- [ ] a\r\n- [ ] b', 0), '- [x] a\r\n- [ ] b');
});

test('checklistProgress counts done/total/percent from body or parsed items', () => {
  const body = '- [x] a\n- [ ] b\n- [x] c\ntext';
  assert.deepEqual(checklistProgress(body),
    { total: 3, done: 2, remaining: 1, ratio: 2 / 3, percent: 67 });
  assert.deepEqual(checklistProgress(parseChecklist(body)), checklistProgress(body));
  assert.deepEqual(checklistProgress('no items'),
    { total: 0, done: 0, remaining: 0, ratio: 0, percent: 0 });
});

test('isValidPattern needs >=4 unique dots in 0-8', () => {
  assert.equal(isValidPattern([0, 1, 2, 5]), true);
  assert.equal(isValidPattern([8, 7, 6, 5, 4, 3, 2, 1, 0]), true);
  assert.equal(isValidPattern([0, 1, 2]), false);
  assert.equal(isValidPattern([0, 1, 2, 2]), false);
  assert.equal(isValidPattern([0, 1, 2, 9]), false);
  assert.equal(isValidPattern([0, 1, 2, -1]), false);
  assert.equal(isValidPattern([0, 1, 2, 2.5]), false);
  assert.equal(isValidPattern([]), false);
  assert.equal(isValidPattern(null), false);
  assert.equal(isValidPattern('0-1-2-5'), true);
});

test('patternToString canonicalises valid patterns and blanks invalid ones', () => {
  assert.equal(patternToString([0, 1, 2, 5]), '0-1-2-5');
  assert.equal(patternToString('0125'), '0-1-2-5');
  assert.equal(patternToString([0, 1]), '');
  assert.equal(patternToString([0, 0, 1, 2]), '');
  assert.equal(patternToString(null), '');
});

test('hashSecret is deterministic SHA-256 hex and salt-sensitive', async () => {
  const a = await hashSecret('1234', 'device-salt');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, await hashSecret('1234', 'device-salt'));
  assert.notEqual(a, await hashSecret('1234', 'other-salt'));
  assert.notEqual(a, await hashSecret('9999', 'device-salt'));
  // Independently computed expectation for `${salt}:${secret}`.
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode('device-salt:1234'));
  const expected = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  assert.equal(a, expected);
});

test('hashSecret falls back to clearly-prefixed FNV without subtle crypto', async () => {
  const a = await hashSecret('1234', 'salt', { subtle: null });
  assert.match(a, /^fnv1a64:[0-9a-f]{16}$/);
  assert.equal(a, await hashSecret('1234', 'salt', { subtle: null }));
  assert.notEqual(a, await hashSecret('1234', 'other', { subtle: null }));
  assert.notEqual(a, await hashSecret('9999', 'salt', { subtle: null }));
  // A throwing subtle implementation also falls back instead of rejecting.
  const broken = { digest: async () => { throw new Error('nope'); } };
  assert.match(await hashSecret('1234', 'salt', { subtle: broken }), /^fnv1a64:/);
});

test('maskBody hides content and length; empty stays empty', () => {
  assert.equal(maskBody('secret diary entry'), LOCKED_PLACEHOLDER);
  assert.equal(maskBody('a\nb\nc'), LOCKED_PLACEHOLDER);
  assert.equal(maskBody(''), '');
  assert.equal(maskBody(null), '');
  assert.equal(maskBody(note({ body: 'x' })), LOCKED_PLACEHOLDER);
  assert.equal(isLockedNote(note({ locked: true })), true);
  assert.equal(isLockedNote(note()), false);
});

test('calendarMonth builds Sunday-first weeks with adjacent-month cells', () => {
  // Dec 2026: the 1st is a Tuesday, the 31st a Thursday.
  const weeks = calendarMonth(2026, 12, []);
  assert.equal(weeks.length, 5);
  assert.ok(weeks.every((w) => w.length === 7));
  assert.deepEqual(weeks[0][0], { dateKey: '2026-11-29', day: 29, inMonth: false, notes: [] });
  assert.equal(weeks[0][2].dateKey, '2026-12-01');
  assert.equal(weeks[0][2].inMonth, true);
  assert.equal(weeks.at(-1).at(-1).dateKey, '2027-01-02');
  assert.equal(weeks.flat().filter((c) => c.inMonth).length, 31);
});

test('calendarMonth handles a month that fits exactly in four weeks', () => {
  // Feb 2026 starts on a Sunday and has 28 days.
  const weeks = calendarMonth(2026, 2, []);
  assert.equal(weeks.length, 4);
  assert.ok(weeks.flat().every((c) => c.inMonth));
  assert.equal(weeks[0][0].dateKey, '2026-02-01');
  assert.equal(weeks.at(-1).at(-1).dateKey, '2026-02-28');
});

test('calendarMonth places notes by reminderAt, else createdAt, skipping trash', () => {
  const created = note({ id: 'a', createdAt: at(2026, 12, 10) });
  const reminded = note({ id: 'b', createdAt: at(2026, 12, 10), reminderAt: at(2026, 12, 25, 9) });
  const trailing = note({ id: 'c', createdAt: at(2027, 1, 2) });
  const trashed = note({ id: 'd', createdAt: at(2026, 12, 10), trashed: true });
  const cells = calendarMonth(2026, 12, [created, reminded, trailing, trashed]).flat();
  const on = (key) => cells.find((c) => c.dateKey === key).notes.map((n) => n.id);
  assert.deepEqual(on('2026-12-10'), ['a']);
  assert.deepEqual(on('2026-12-25'), ['b']);
  assert.deepEqual(on('2027-01-02'), ['c']);
  assert.deepEqual(calendarMonth(2026, 13, []), []);
  assert.deepEqual(calendarMonth(2026, 0, []), []);
});

test('notesOnDate accepts a dateKey, Date or timestamp and sorts by time', () => {
  const late = note({ id: 'late', reminderAt: at(2026, 12, 31, 18) });
  const early = note({ id: 'early', createdAt: at(2026, 12, 31, 8) });
  const other = note({ id: 'other', createdAt: at(2026, 12, 30) });
  const notes = [late, early, other];
  assert.deepEqual(notesOnDate(notes, '2026-12-31').map((n) => n.id), ['early', 'late']);
  assert.deepEqual(notesOnDate(notes, new Date(at(2026, 12, 31))).map((n) => n.id), ['early', 'late']);
  assert.deepEqual(notesOnDate(notes, at(2026, 12, 30)).map((n) => n.id), ['other']);
  assert.deepEqual(notesOnDate(notes, 'not-a-date'), []);
});

test('upcomingReminders returns future reminders soonest-first', () => {
  const now = at(2026, 12, 31, 12);
  const notes = [
    note({ id: 'later', reminderAt: at(2027, 1, 2) }),
    note({ id: 'soon', reminderAt: at(2026, 12, 31, 18) }),
    note({ id: 'past', reminderAt: at(2026, 12, 31, 8) }),
    note({ id: 'none' }),
    note({ id: 'archived', reminderAt: at(2027, 1, 1), archived: true }),
    note({ id: 'trashed', reminderAt: at(2027, 1, 1), trashed: true }),
  ];
  assert.deepEqual(upcomingReminders(notes, now).map((n) => n.id), ['soon', 'later']);
  assert.deepEqual(upcomingReminders(notes, now, { limit: 1 }).map((n) => n.id), ['soon']);
  assert.deepEqual(
    upcomingReminders(notes, now, { withinMs: 24 * 3600e3 }).map((n) => n.id), ['soon']);
});

test('dueReminders returns reminders at/before now, most overdue first', () => {
  const now = at(2026, 12, 31, 12);
  const notes = [
    note({ id: 'just-due', reminderAt: now }),
    note({ id: 'overdue', reminderAt: at(2026, 12, 30) }),
    note({ id: 'future', reminderAt: at(2027, 1, 1) }),
    note({ id: 'archived', reminderAt: at(2026, 12, 1), archived: true }),
  ];
  assert.deepEqual(dueReminders(notes, now).map((n) => n.id), ['overdue', 'just-due']);
  assert.deepEqual(
    dueReminders(notes, now, { since: at(2026, 12, 31) }).map((n) => n.id), ['just-due']);
  // Boundary: exactly-now is due, never upcoming.
  assert.deepEqual(upcomingReminders(notes, now).map((n) => n.id), ['future']);
});

test('groupJournal groups by creation day, newest first, with labels', () => {
  const notes = [
    note({ id: 'a', createdAt: at(2026, 12, 30, 9) }),
    note({ id: 'b', createdAt: at(2026, 12, 31, 9) }),
    note({ id: 'c', createdAt: at(2026, 12, 31, 21), reminderAt: at(2027, 1, 5) }),
    note({ id: 'gone', createdAt: at(2026, 12, 31), trashed: true }),
    note({ id: 'nodate', createdAt: null, updatedAt: null }),
  ];
  const groups = groupJournal(notes);
  assert.deepEqual(groups.map((g) => g.dateKey), ['2026-12-31', '2026-12-30']);
  assert.equal(groups[0].label, 'Thu, 31 Dec 2026');
  assert.equal(groups[1].label, 'Wed, 30 Dec 2026');
  assert.deepEqual(groups[0].notes.map((n) => n.id), ['c', 'b']);
  assert.deepEqual(groupJournal([]), []);
});

test('exportText includes title, meta and body, separated per note', () => {
  const out = exportText([
    note({ title: 'Groceries', body: '- [ ] milk', category: 'Personal', channel: 'Groceries', tags: ['food'] }),
    note({ id: 'n2', title: '', body: 'second' }),
  ]);
  assert.match(out, /Groceries\nCategory: Personal · Channel: Groceries · Tags: food · Created: /);
  assert.match(out, /- \[ \] milk\n\n---\n\nUntitled\n/);
  assert.match(out, /second$/);
  assert.equal(exportText([]), '');
});

test('exportText masks locked bodies unless includeLocked', () => {
  const locked = note({ title: 'Diary', body: 'my secret', locked: true });
  const masked = exportText([locked]);
  assert.ok(masked.includes('Locked note')); assert.ok(!masked.includes('Diary'));
  assert.ok(masked.includes(LOCKED_PLACEHOLDER));
  assert.ok(!masked.includes('my secret'));
  assert.ok(exportText([locked], { includeLocked: true }).includes('my secret'));
});

test('exportCSV writes a header and RFC4180-escaped rows', () => {
  const csv = exportCSV([
    note({
      id: 'a', title: 'Hello, "world"', body: 'line1\nline2, with comma',
      category: 'Work', channel: 'To Do', tags: ['x', 'y'], pinned: true,
    }),
  ]);
  const [header, row] = csv.split('\r\n');
  assert.equal(header,
    'id,title,body,category,channel,tags,createdAt,updatedAt,reminderAt,locked,pinned,archived');
  assert.ok(row.startsWith('a,"Hello, ""world""","line1\nline2, with comma",Work,To Do,x; y,'));
  assert.ok(row.endsWith(',false,true,false'));
  assert.equal(exportCSV([]), header);
});

test('exportCSV masks locked bodies unless includeLocked', () => {
  const locked = note({ body: 'top,secret', locked: true });
  assert.ok(!exportCSV([locked]).includes('top'));
  assert.ok(exportCSV([locked]).includes(LOCKED_PLACEHOLDER));
  assert.ok(exportCSV([locked], { includeLocked: true }).includes('"top,secret"'));
});

test('exportThemesJSON wraps themes and normalises choices', () => {
  const themes = [{ id: 'sakura', name: 'Sakura Library' }];
  const parsed = JSON.parse(exportThemesJSON(themes, 'sakura', { exportedAt: at(2026, 12, 31) }));
  assert.equal(parsed.app, 'quick-note-app');
  assert.equal(parsed.kind, 'themes');
  assert.deepEqual(parsed.themes, themes);
  assert.deepEqual(parsed.choices, { global: 'sakura' });
  assert.equal(parsed.exportedAt, new Date(at(2026, 12, 31)).toISOString());
  assert.deepEqual(JSON.parse(exportThemesJSON(themes, ['a', 'b'])).choices, { selected: ['a', 'b'] });
  assert.deepEqual(
    JSON.parse(exportThemesJSON(themes, { global: 'ninja', perNote: { n1: 'magic' } })).choices,
    { global: 'ninja', perNote: { n1: 'magic' } });
  assert.deepEqual(JSON.parse(exportThemesJSON(null)).themes, []);
});

test('collectExportImages flattens photos with captions and dedupes', () => {
  const notes = [
    note({
      id: 'a', title: 'Trip',
      photos: [
        { src: 'data:image/png;base64,AAA', caption: 'Beach' },
        { url: 'https://example.com/x.jpg', alt: 'Hill' },
        'https://example.com/y.jpg',
        { src: 'data:image/png;base64,AAA', caption: 'dupe' },
        { src: '  ' },
        {},
      ],
    }),
    note({ id: 'b', title: 'No photos' }),
    note({ id: 'c', title: 'Trashed', trashed: true, photos: [{ src: 'z.jpg' }] }),
  ];
  assert.deepEqual(collectExportImages(notes), [
    { noteId: 'a', title: 'Trip', src: 'data:image/png;base64,AAA', caption: 'Beach' },
    { noteId: 'a', title: 'Trip', src: 'https://example.com/x.jpg', caption: 'Hill' },
    { noteId: 'a', title: 'Trip', src: 'https://example.com/y.jpg', caption: '' },
  ]);
});

test('collectExportImages withholds locked-note photos unless includeLocked', () => {
  const locked = note({ id: 's', title: 'Secret', locked: true, photos: [{ src: 's.jpg' }] });
  assert.deepEqual(collectExportImages([locked]), []);
  assert.equal(collectExportImages([locked], { includeLocked: true }).length, 1);
});

test('parseTextImport uses a markdown heading as the title', () => {
  const [imported] = parseTextImport('# My Day\n\nWent well.\nMore.', 'whatever.txt');
  assert.equal(imported.title, 'My Day');
  assert.equal(imported.body, 'Went well.\nMore.');
  assert.equal(imported.category, 'Other');
  assert.equal(imported.channel, 'Notes');
  assert.deepEqual(imported.tags, []);
});

test('parseTextImport uses a short first line followed by a blank line', () => {
  const [imported] = parseTextImport('Shopping\n\nmilk\neggs', 'list.txt');
  assert.equal(imported.title, 'Shopping');
  assert.equal(imported.body, 'milk\neggs');
});

test('parseTextImport falls back to the filename for long first lines', () => {
  const long = 'x'.repeat(120);
  const [imported] = parseTextImport(`${long}\nbody`, 'my-trip_notes.md');
  assert.equal(imported.title, 'my trip notes');
  assert.ok(imported.body.startsWith(long));
});

test('parseTextImport handles single-line, CRLF, BOM and empty files', () => {
  assert.deepEqual(parseTextImport('just one line', 'a.txt').map((n) => [n.title, n.body]),
    [['just one line', '']]);
  const [crlf] = parseTextImport('\uFEFFTitle\r\n\r\nBody\r\n', 'a.txt');
  assert.equal(crlf.title, 'Title');
  assert.equal(crlf.body, 'Body');
  assert.deepEqual(parseTextImport('', 'a.txt'), []);
  assert.deepEqual(parseTextImport('  \n\n ', 'a.txt'), []);
  assert.deepEqual(parseTextImport(null), []);
});
