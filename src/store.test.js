import test from 'node:test';
import assert from 'node:assert/strict';
import { createNote, updateNote, toggleFlag, permanentlyDelete, normalizeTags, wordCount, allTags, searchNotes, sortNotes, filterNotes, exportJSON, validateImport } from './store.js';

test('createNote applies defaults and sanitises colour/tags', () => {
  const n = createNote({ title: ' Hi ', tags: 'Study, study, #Ideas', color: 'nope' }, 1000);
  assert.equal(n.title, 'Hi'); assert.deepEqual(n.tags, ['study', 'ideas']); assert.equal(n.color, 'sakura');
  assert.equal(n.pinned, false); assert.equal(n.createdAt, 1000);
});
test('normalizeTags dedupes, lowercases and caps', () => {
  assert.deepEqual(normalizeTags(['A B', 'a-b', '', '#C']), ['a-b', 'c']);
});
test('updateNote edits immutably and bumps updatedAt', () => {
  const a = createNote({ title: 'old' }, 1); const out = updateNote([a], a.id, { title: 'new' }, 99);
  assert.equal(out[0].title, 'new'); assert.equal(out[0].updatedAt, 99); assert.equal(a.title, 'old');
});
test('toggleFlag pins, archives and trashes/restores', () => {
  let notes = [createNote({ title: 'x' }, 1)]; const id = notes[0].id;
  notes = toggleFlag(notes, id, 'pinned'); assert.equal(notes[0].pinned, true);
  notes = toggleFlag(notes, id, 'archived'); assert.equal(notes[0].archived, true);
  notes = toggleFlag(notes, id, 'trashed'); assert.equal(notes[0].trashed, true);
  notes = toggleFlag(notes, id, 'trashed'); assert.equal(notes[0].trashed, false);
  assert.equal(toggleFlag(notes, 'missing', 'pinned'), notes);
});
test('permanentlyDelete removes only the target', () => {
  const a = createNote({}, 1); const b = createNote({}, 2);
  assert.deepEqual(permanentlyDelete([a, b], a.id).map((n) => n.id), [b.id]);
});
test('wordCount handles empty and multi-space text', () => {
  assert.equal(wordCount(''), 0); assert.equal(wordCount('  one  two\nthree '), 3);
});
test('search matches title, body and tags case-insensitively', () => {
  const notes = [createNote({ title: 'Alpha' }), createNote({ body: 'beta body' }), createNote({ tags: ['gamma'] })];
  assert.equal(searchNotes(notes, 'ALP').length, 1);
  assert.equal(searchNotes(notes, 'beta').length, 1);
  assert.equal(searchNotes(notes, 'gam').length, 1);
  assert.equal(searchNotes(notes, '').length, 3);
});
test('allTags counts non-trashed notes, most-used first', () => {
  const notes = [createNote({ tags: ['a', 'b'] }), createNote({ tags: ['a'] }), createNote({ tags: ['a'], trashed: true })];
  assert.deepEqual(allTags(notes), [{ tag: 'a', count: 2 }, { tag: 'b', count: 1 }]);
});
test('filterNotes separates notes/pinned/archive/trash views and tag filter', () => {
  const notes = [createNote({ title: 'plain', tags: ['x'] }), createNote({ title: 'pin', pinned: true }),
    createNote({ title: 'arch', archived: true }), createNote({ title: 'bin', trashed: true })];
  assert.deepEqual(filterNotes(notes, { view: 'notes' }).map((n) => n.title).sort(), ['pin', 'plain']);
  assert.deepEqual(filterNotes(notes, { view: 'pinned' }).map((n) => n.title), ['pin']);
  assert.deepEqual(filterNotes(notes, { view: 'archive' }).map((n) => n.title), ['arch']);
  assert.deepEqual(filterNotes(notes, { view: 'trash' }).map((n) => n.title), ['bin']);
  assert.deepEqual(filterNotes(notes, { tag: 'x' }).map((n) => n.title), ['plain']);
});
test('sortNotes supports pinned/updated/title/words orders', () => {
  const a = createNote({ title: 'B', body: 'one two three', pinned: false }, 10);
  const b = createNote({ title: 'A', body: 'one', pinned: true }, 5);
  assert.equal(sortNotes([a, b], 'pinned-updated')[0].title, 'A');
  assert.equal(sortNotes([a, b], 'title')[0].title, 'A');
  assert.equal(sortNotes([a, b], 'words')[0].title, 'B');
  assert.equal(sortNotes([b, a], 'updated')[0].title, 'B');
});
test('export/import round-trips notes with fresh ids', () => {
  const original = [createNote({ title: 'Keep', body: 'me', tags: ['x'] })];
  const result = validateImport(exportJSON(original));
  assert.equal(result.ok, true); assert.equal(result.notes[0].title, 'Keep');
  assert.notEqual(result.notes[0].id, original[0].id);
});
test('validateImport rejects bad JSON, wrong shape and malformed notes', () => {
  assert.equal(validateImport('{nope').ok, false);
  assert.equal(validateImport('{"hello":1}').ok, false);
  assert.equal(validateImport('[{"title":42}]').ok, false);
  assert.equal(validateImport('[]').ok, true);
});
test('per-note theme: valid id kept, missing/unknown follows global (null)', () => {
  assert.equal(createNote({ title: 'x', theme: 'devil-pact' }).theme, 'devil-pact');
  assert.equal(createNote({ title: 'old note, no theme field' }).theme, null);
  assert.equal(createNote({ title: 'x', theme: 'not-a-theme' }).theme, null);
  assert.equal(createNote({ title: 'x', theme: null }).theme, null);
  const n = createNote({ title: 'x', theme: 'ninja' }, 1);
  assert.equal(updateNote([n], n.id, { theme: 'crimson-samurai' }, 2)[0].theme, 'crimson-samurai');
  assert.equal(updateNote([n], n.id, { title: 'y' }, 2)[0].theme, 'ninja');
  assert.equal(updateNote([n], n.id, { theme: null }, 2)[0].theme, null);
});
test('per-note theme round-trips through export/import; old exports import as null', () => {
  const themed = [createNote({ title: 'Dark', theme: 'monarch-domain' })];
  const back = validateImport(exportJSON(themed));
  assert.equal(back.ok, true); assert.equal(back.notes[0].theme, 'monarch-domain');
  const old = validateImport(JSON.stringify({ notes: [{ title: 'Old', body: 'b' }] }));
  assert.equal(old.ok, true); assert.equal(old.notes[0].theme, null);
});

test('validateImport caps file size, count, title and body (G7)', async () => {
  const { IMPORT_LIMITS } = await import('./store.js');
  assert.equal(validateImport('x'.repeat(IMPORT_LIMITS.maxBytes + 1)).ok, false);
  assert.match(validateImport(JSON.stringify([{ title: 't'.repeat(201), body: '' }])).error, /title is over 200/);
  assert.match(validateImport(JSON.stringify([{ title: 'ok', body: 'b'.repeat(100_001) }])).error, /body is over/);
  assert.equal(validateImport(JSON.stringify([{ title: 't'.repeat(200), body: 'b'.repeat(100_000) }])).ok, true);
  assert.equal(validateImport(JSON.stringify([{ title: 42, body: 'x' }])).ok, false);
  assert.equal(validateImport('[null]').ok, false);
});
test('validateImport de-duplicates re-imports and in-file repeats, with a report count', () => {
  const existing = [createNote({ title: 'Keep', body: 'me' }, 111)];
  const file = exportJSON([...existing, createNote({ title: 'New', body: 'n' }, 222), createNote({ title: 'New', body: 'n' }, 222)]);
  const res = validateImport(file, existing);
  assert.equal(res.ok, true);
  assert.deepEqual(res.notes.map((n) => n.title), ['New']);
  assert.equal(res.skippedDuplicates, 2);
  // Same title, different body/createdAt is a different note, not a dupe.
  const other = validateImport(JSON.stringify([{ title: 'Keep', body: 'different', createdAt: 999 }]), existing);
  assert.equal(other.notes.length, 1); assert.equal(other.skippedDuplicates, 0);
});
