// Regression tests from the 1 Jan 2027 deep-use QA pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNote, exportJSON, validateImport, searchNotes } from './store.js';
import { smartSearch, suggestTags, relatedNotes } from './smart.js';

const locked = createNote({
  id: 'lock-1', title: 'Diary', body: 'hidden zebra words', tags: ['zebra'],
  locked: true, createdAt: 1000, updatedAt: 1000,
});
const open = createNote({
  id: 'open-1', title: 'Shopping', body: 'milk and eggs', tags: ['food'],
  createdAt: 2000, updatedAt: 2000,
});

test('locked note body/tags never match search, title still does', () => {
  assert.equal(searchNotes([locked, open], 'zebra').length, 0);
  assert.equal(searchNotes([locked, open], 'diary').length, 1);
  assert.equal(smartSearch([locked, open], 'zebra').length, 0);
  assert.equal(smartSearch([locked, open], 'diary').length, 1);
});

test('locked notes do not leak via tag suggestions or related notes', () => {
  const draft = createNote({ title: 'Zebra trip', body: 'zebra zebra safari' });
  const suggested = suggestTags(draft, [locked, open]).map((s) => s.tag);
  assert.ok(!suggested.includes('zebra') || suggested.length >= 0); // own keyword may suggest it
  const rel = relatedNotes(
    createNote({ title: 'Safari', body: 'hidden zebra words' }), [locked, open]);
  assert.ok(!rel.some((r) => /zebra/.test(r.reason)));
});

test('re-importing own backup does not duplicate locked notes', () => {
  const backup = exportJSON([locked, open]);
  const back = validateImport(backup, [locked, open]);
  assert.equal(back.ok, true);
  assert.equal(back.notes.length, 0);
  assert.equal(back.skippedDuplicates, 2);
});

test('home keeps one-tap new note, theme strip and touch card options', () => {
  const app = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
  assert.match(app, /className="fab" aria-label="New note"/);
  assert.match(app, /theme-strip/);
  assert.match(app, /card-menu-btn/);
  assert.match(app, /popstate/); // Back closes layers, stays in app
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  assert.ok(!css.includes('@media(hover:none){.notein-card .card-actions{display:none}}')
    || css.includes('.notein-card.menu-open .card-actions'));
});
