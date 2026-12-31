import test from 'node:test';
import assert from 'node:assert/strict';
import { createNote } from './store.js';
import { suggestTags, relatedNotes, smartSearch, tokenize, editDistance } from './smart.js';

const corpus = () => [
  createNote({ id: 'a', title: 'React hooks deep dive', body: 'useEffect and useState patterns for React components and hooks.', tags: ['frontend', 'react'] }, 1),
  createNote({ id: 'b', title: 'React component patterns', body: 'Composing React components with hooks and props.', tags: ['frontend'] }, 2),
  createNote({ id: 'c', title: 'Sourdough starter diary', body: 'Feeding the starter, flour ratios and baking schedule.', tags: ['baking'] }, 3),
  createNote({ id: 'd', title: 'Weekend baking plan', body: 'Sourdough loaf and croissants for Sunday baking.', tags: ['baking', 'weekend'] }, 4),
];

test('tokenize lowercases, drops stopwords and stems plurals', () => {
  assert.deepEqual(tokenize('The Notes and the STUDIES'), ['note', 'study']);
  assert.deepEqual(tokenize(''), []);
  assert.deepEqual(tokenize(null), []);
});

test('suggestTags proposes existing tags from similar notes', () => {
  const notes = corpus();
  const draft = createNote({ id: 'new', title: 'More React hooks', body: 'Hooks inside React components, useEffect cleanup.' }, 5);
  const out = suggestTags(draft, notes);
  const tags = out.map((s) => s.tag);
  assert.ok(tags.includes('frontend'), `expected frontend in ${tags}`);
  assert.ok(tags.includes('react'), `expected react in ${tags}`);
  assert.ok(!tags.includes('baking'), `baking should not be suggested: ${tags}`);
});

test('suggestTags extracts keywords when there is no corpus', () => {
  const draft = createNote({ title: 'Kubernetes deployment notes', body: 'Kubernetes pods, Kubernetes services and deployment rollouts.' });
  const tags = suggestTags(draft, []).map((s) => s.tag);
  assert.equal(tags[0], 'kubernetes');
  assert.ok(tags.includes('deployment'));
});

test('suggestTags never suggests tags already on the note, and caps output', () => {
  const notes = corpus();
  const draft = createNote({ id: 'new', title: 'React hooks', body: 'React hooks components frontend', tags: ['frontend', 'react'] }, 5);
  const out = suggestTags(draft, notes);
  assert.ok(!out.some((s) => s.tag === 'frontend' || s.tag === 'react'));
  assert.ok(out.length <= 6);
  assert.ok(suggestTags(draft, notes, { limit: 2 }).length <= 2);
});

test('suggestTags is deterministic and empty for an empty note', () => {
  const notes = corpus();
  const draft = createNote({ id: 'new', title: 'Baking sourdough', body: 'Sourdough baking flour starter' }, 5);
  assert.deepEqual(suggestTags(draft, notes), suggestTags(draft, notes));
  assert.deepEqual(suggestTags(createNote({}), notes), []);
  assert.deepEqual(suggestTags(null, notes), []);
  // A trashed note's tags are not a suggestion source.
  const trashedOnly = [createNote({ id: 't', title: 'React hooks', body: 'React hooks', tags: ['secret-tag'], trashed: true })];
  assert.ok(!suggestTags(draft, trashedOnly).some((s) => s.tag === 'secret-tag'));
});

test('relatedNotes ranks the most similar note first with honest reasons', () => {
  const notes = corpus();
  const out = relatedNotes(notes[0], notes);
  assert.equal(out[0].note.id, 'b');
  assert.ok(out[0].score > 0 && out[0].score <= 1);
  assert.deepEqual(out[0].sharedTags, ['frontend']);
  assert.ok(out[0].sharedTerms.includes('react'));
  assert.equal(out[0].reason, 'Similar note');
  
  // Scores descend.
  for (let i = 1; i < out.length; i += 1) assert.ok(out[i - 1].score >= out[i].score);
});

test('relatedNotes excludes self and trashed notes, and honours limit', () => {
  const notes = corpus();
  notes.push(createNote({ id: 'gone', title: 'React hooks', body: 'React hooks components', tags: ['frontend'], trashed: true }, 9));
  const out = relatedNotes(notes[0], notes);
  assert.ok(!out.some((r) => r.note.id === 'a' || r.note.id === 'gone'));
  assert.equal(relatedNotes(notes[0], notes, 1).length, 1);
  assert.deepEqual(relatedNotes(createNote({}), notes), []);
  assert.deepEqual(relatedNotes(notes[0], []), []);
});

test('smartSearch empty query returns input order with score 0', () => {
  const notes = corpus();
  const out = smartSearch(notes, '   ');
  assert.deepEqual(out.map((r) => r.note.id), ['a', 'b', 'c', 'd']);
  assert.ok(out.every((r) => r.score === 0));
});

test('smartSearch weights title and tag matches above body matches', () => {
  const notes = [
    createNote({ id: 'body', title: 'Shopping list', body: 'Remember the telescope batteries' }),
    createNote({ id: 'tag', title: 'Weekend plan', body: 'Pack snacks', tags: ['telescope'] }),
    createNote({ id: 'title', title: 'Telescope night', body: 'Clear skies expected' }),
  ];
  const out = smartSearch(notes, 'telescope');
  assert.deepEqual(out.map((r) => r.note.id), ['title', 'tag', 'body']);
  assert.equal(out[0].matches[0].field, 'title');
  assert.equal(out[1].matches[0].field, 'tags');
  assert.equal(out[2].matches[0].field, 'body');
});

test('smartSearch is multi-term: every term must match', () => {
  const notes = corpus();
  const out = smartSearch(notes, 'react hooks');
  assert.deepEqual(out.map((r) => r.note.id).sort(), ['a', 'b']);
  assert.deepEqual(smartSearch(notes, 'react sourdough'), []);
});

test('smartSearch supports prefix matching', () => {
  const notes = corpus();
  const out = smartSearch(notes, 'sourd');
  assert.deepEqual(out.map((r) => r.note.id).sort(), ['c', 'd']);
  assert.ok(out.every((r) => r.matches[0].kind === 'prefix' || r.matches[0].kind === 'substring'));
});

test('smartSearch tolerates small typos but not unrelated words', () => {
  const notes = corpus();
  // Transposition + one substitution style typos.
  assert.ok(smartSearch(notes, 'raect').length >= 1, 'transposed react should match');
  assert.ok(smartSearch(notes, 'sourdogh').length >= 1, 'missing-letter sourdough should match');
  assert.deepEqual(smartSearch(notes, 'xylophone'), []);
  assert.equal(editDistance('react', 'raect', 2), 1);
  assert.equal(editDistance('abc', 'xyz', 1), 2);
});

test('smartSearch ranks exact above typo and keeps ties in input order', () => {
  const notes = [
    createNote({ id: 'typo', title: 'Baking day', body: 'sourdogh starter' }),
    createNote({ id: 'exact1', title: 'Baking day', body: 'sourdough starter' }),
    createNote({ id: 'exact2', title: 'Baking day', body: 'sourdough starter' }),
  ];
  const out = smartSearch(notes, 'sourdough');
  assert.deepEqual(out.map((r) => r.note.id), ['exact1', 'exact2', 'typo']);
});

test('smartSearch finds numbers and single letters in titles', () => {
  const ns = [{ id: 'a', title: 'Soak note 7', body: '', tags: [] }, { id: 'b', title: 'Plan B', body: '', tags: [] }];
  assert.equal(smartSearch(ns, 'Soak note 7')[0].note.id, 'a');
  assert.equal(smartSearch(ns, 'plan b')[0].note.id, 'b');
});
