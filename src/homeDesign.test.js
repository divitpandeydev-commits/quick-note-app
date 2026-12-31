import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORY_PILLS, CUSTOM_PILL_CYCLE, NOTE_TINTS, CARD_TEXT, pillFor,
  cardTint, autoColor, contrastRatio, isDarkTheme, fmtCardDate, plainPreview, mixHex,
} from './homeDesign.js';
import { THEMES } from './themes.js';
import { createNote } from './store.js';

test('category pills: idle, selected and dark labels all pass 4.5:1', () => {
  const pills = [...Object.values(CATEGORY_PILLS), ...CUSTOM_PILL_CYCLE];
  for (const p of pills) {
    assert.ok(contrastRatio(p.text, p.tint) >= 4.5, `idle ${p.text} on ${p.tint}`);
    assert.ok(contrastRatio('#ffffff', p.fill) >= 4.5, `white on fill ${p.fill}`);
    assert.ok(contrastRatio(p.darkText, p.darkTint) >= 4.5, `dark ${p.darkText} on ${p.darkTint}`);
  }
  // Spec colours: All blue, Personal amber, Work green, Other blue tint.
  assert.equal(pillFor('All').fill, '#0b76d1');
  assert.equal(pillFor('Nope', 1), CUSTOM_PILL_CYCLE[1]);
});

test('note colour tints: card ink and muted pass 4.5:1 in both modes', () => {
  for (const [name, t] of Object.entries(NOTE_TINTS)) {
    assert.ok(contrastRatio(CARD_TEXT.light.ink, t.bg) >= 4.5, `${name} ink`);
    assert.ok(contrastRatio(CARD_TEXT.light.muted, t.bg) >= 4.5, `${name} muted`);
    assert.ok(contrastRatio(CARD_TEXT.dark.ink, t.darkBg) >= 4.5, `${name} dark ink`);
    assert.ok(contrastRatio(CARD_TEXT.dark.muted, t.darkBg) >= 4.5, `${name} dark muted`);
  }
});

test('themed cards keep theme accent as bar, tint stays readable', () => {
  for (const theme of THEMES) {
    for (const dark of [false, true]) {
      const c = cardTint({ color: 'sky' }, theme, dark);
      assert.equal(c.bar, theme.vars['--accent']);
      assert.ok(contrastRatio(c.ink, c.bg) >= 4.5, `${theme.id} ink dark=${dark}`);
      assert.ok(contrastRatio(c.muted, c.bg) >= 4.5, `${theme.id} muted dark=${dark}`);
    }
  }
  const plain = cardTint({ color: 'mint' }, null, false);
  assert.equal(plain.bar, NOTE_TINTS.mint.bar);
  assert.equal(plain.bg, NOTE_TINTS.mint.bg);
});

test('dark themes detected from base background', () => {
  const byId = Object.fromEntries(THEMES.map((t) => [t.id, t]));
  assert.equal(isDarkTheme(byId.sakura), false);
  assert.equal(isDarkTheme(byId['lotus-dawn']), false);
  assert.equal(isDarkTheme(byId['devil-pact']), true);
  assert.equal(isDarkTheme(byId['twin-shadow']), true);
  assert.equal(isDarkTheme(byId['peacock-feather']), true);
  assert.equal(isDarkTheme(null), false);
});

test('card date and plain preview formatting', () => {
  const now = new Date(2026, 11, 31, 23, 50).getTime();
  assert.equal(fmtCardDate(new Date(2026, 11, 31, 14, 0).getTime(), now), 'Today 14:00');
  assert.equal(fmtCardDate(new Date(2026, 3, 5, 9, 0).getTime(), now), '5 Apr');
  assert.equal(fmtCardDate(new Date(2025, 2, 10, 9, 0).getTime(), now), '10 Mar 2025');
  assert.equal(fmtCardDate(NaN), '');
  const body = '# Title line\n- [x] done thing\n- [ ] open thing\nSome **bold** and `code` text\n- plain bullet';
  assert.equal(plainPreview(body), 'Title line\nSome bold and code text\n• plain bullet');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
});

test('custom categories survive note creation, capped and trimmed', () => {
  assert.equal(createNote({ category: '  Study  ' }).category, 'Study');
  assert.equal(createNote({ category: '' }).category, 'Personal');
  assert.equal(createNote({ category: 'x'.repeat(40) }).category.length, 24);
});

test('default-colour notes get varied stable colours, explicit pick wins', () => {
  const notes = Array.from({ length: 14 }, (_, i) => ({ id: 'n-' + i, color: 'sakura' }));
  const colours = new Set(notes.map(autoColor));
  assert.ok(colours.size >= 4, 'varied: ' + [...colours].join(','));
  assert.equal(autoColor(notes[3]), autoColor({ ...notes[3] }), 'stable');
  assert.equal(autoColor({ id: 'x', color: 'sakura', colorSet: true }), 'sakura');
  assert.equal(autoColor({ id: 'x', color: 'mint' }), 'mint');
  assert.equal(createNote({ color: 'sky', colorSet: true }).colorSet, true);
});
