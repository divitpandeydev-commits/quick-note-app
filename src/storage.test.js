import test from 'node:test';
import assert from 'node:assert/strict';
import { loadNotesFrom, saveNotesTo, parseStoredNotes, safeGet, safeSet } from './storage.js';
import { createNote } from './store.js';

const KEY = 'quick-note-app:notes:v1';
function fakeStorage(initial = {}, { failSet = false, failGet = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(k) { if (failGet) throw new Error('denied'); return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { if (failSet) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } map.set(k, String(v)); },
  };
}

test('fresh storage seeds; valid storage loads untouched', () => {
  const fresh = loadNotesFrom(fakeStorage(), KEY, 1000);
  assert.equal(fresh.status, 'fresh'); assert.ok(fresh.notes.length >= 1);
  const stored = JSON.stringify([createNote({ title: 'Mine', theme: 'ninja' }, 5)]);
  const ok = loadNotesFrom(fakeStorage({ [KEY]: stored }), KEY, 1000);
  assert.equal(ok.status, 'ok'); assert.equal(ok.notes[0].title, 'Mine');
  assert.equal(ok.notes[0].theme, 'ninja'); assert.equal(ok.backupKey, null);
});

test('corrupted JSON is quarantined BEFORE seeding overwrites it (G3)', () => {
  const storage = fakeStorage({ [KEY]: '{broken json…' });
  const res = loadNotesFrom(storage, KEY, 4242);
  assert.equal(res.status, 'seeded-after-corruption');
  assert.equal(res.backupKey, `${KEY}:corrupt:4242`);
  assert.equal(storage.map.get(res.backupKey), '{broken json…');
  assert.equal(storage.map.get(KEY), '{broken json…'); // original not yet touched
  assert.ok(res.notes.length >= 1); // seeds keep the app usable
});

test('non-array blob is treated as corruption, not as zero notes', () => {
  const storage = fakeStorage({ [KEY]: '{"notes":[]}' });
  const res = loadNotesFrom(storage, KEY, 7);
  assert.equal(res.status, 'seeded-after-corruption');
  assert.equal(storage.map.get(res.backupKey), '{"notes":[]}');
});

test('array with junk entries recovers the valid notes and quarantines the raw blob', () => {
  const raw = JSON.stringify([createNote({ title: 'Good' }, 1), null, 42, 'x', { title: 'Also good' }]);
  const storage = fakeStorage({ [KEY]: raw });
  const res = loadNotesFrom(storage, KEY, 9);
  assert.equal(res.status, 'recovered');
  assert.deepEqual(res.notes.map((n) => n.title), ['Good', 'Also good']);
  assert.equal(res.dropped, 3);
  assert.equal(storage.map.get(res.backupKey), raw);
});

test('empty array is a real empty notebook, not corruption', () => {
  const res = loadNotesFrom(fakeStorage({ [KEY]: '[]' }), KEY, 1);
  assert.equal(res.status, 'ok'); assert.deepEqual(res.notes, []);
});

test('quarantine failure hands the raw blob back instead of losing it', () => {
  const storage = fakeStorage({ [KEY]: '###' }, { failSet: true });
  const res = loadNotesFrom(storage, KEY, 3);
  assert.equal(res.backupKey, null);
  assert.equal(res.rawBackup, '###');
});

test('storage throws are results, not exceptions (G2)', () => {
  assert.equal(safeGet(fakeStorage({}, { failGet: true }), KEY).ok, false);
  assert.equal(safeSet(fakeStorage({}, { failSet: true }), KEY, 'v').ok, false);
  const res = loadNotesFrom(fakeStorage({}, { failGet: true }), KEY, 1);
  assert.equal(res.status, 'fresh');
  assert.equal(saveNotesTo(fakeStorage({}, { failSet: true }), KEY, []).ok, false);
  const storage = fakeStorage();
  assert.equal(saveNotesTo(storage, KEY, [createNote({ title: 'A' }, 1)]).ok, true);
  assert.equal(parseStoredNotes(storage.map.get(KEY)).notes[0].title, 'A');
});
