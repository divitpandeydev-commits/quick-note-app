import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, PARTICLE_TYPES, CELEBRATION_TYPES } from './themes.js';

const REQUIRED_VARS = ['--bg1', '--bg2', '--bg3', '--ink', '--muted', '--accent', '--accent2',
  '--card', '--panel', '--accent-strong', '--accent2-strong', '--focus', '--radius',
  '--radius-sm', '--font-display', '--font-body', '--motion-quick', '--motion-standard',
  '--motion-celebrate', '--ease-playful', '--ease-overshoot'];

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('seventeen themes: original six, six dark, five devotional originals', () => {
  assert.deepEqual(THEMES.map((t) => t.id), [
    'sakura', 'ninja', 'magic', 'mecha', 'samurai', 'space',
    'devil-pact', 'twin-shadow', 'yin-yang-dragon', 'gothic-hunter',
    'monarch-domain', 'crimson-samurai',
    'deepak-light', 'lotus-dawn', 'temple-morning', 'peacock-feather', 'ganga-sunrise',
  ]);
  // Clean UI: no cartoon characters anywhere in theme data.
  for (const t of THEMES) {
    assert.equal(t.mascot, undefined, `${t.id} must not carry a mascot`);
    assert.equal(t.who, undefined, `${t.id} must not carry a character name`);
  }
});

test('every theme is a full token set with known particle/celebration types', () => {
  for (const t of THEMES) {
    for (const v of REQUIRED_VARS) assert.ok(t.vars[v], `${t.id} missing ${v}`);
    assert.ok(PARTICLE_TYPES.includes(t.particles), `${t.id} particle ${t.particles}`);
    assert.ok(CELEBRATION_TYPES.includes(t.celebration || 'burst'), `${t.id} celebration`);
    assert.ok(t.name && t.desc && t.personality, `${t.id} labels`);
  }
});

test('text contrast is at least 4.5:1 in every theme', () => {
  for (const t of THEMES) {
    const v = t.vars;
    for (const bg of ['--bg1', '--bg2', '--bg3', '--card']) {
      assert.ok(contrast(v['--ink'], v[bg]) >= 4.5, `${t.id} ink on ${bg}: ${contrast(v['--ink'], v[bg]).toFixed(2)}`);
      assert.ok(contrast(v['--muted'], v[bg]) >= 4.5, `${t.id} muted on ${bg}: ${contrast(v['--muted'], v[bg]).toFixed(2)}`);
    }
    // White button text sits on the strong accent gradient ends.
    assert.ok(contrast('#ffffff', v['--accent-strong']) >= 4.5, `${t.id} white on accent-strong`);
    assert.ok(contrast('#ffffff', v['--accent2-strong']) >= 4.5, `${t.id} white on accent2-strong`);
    // Focus ring is a UI component: at least 3:1 against the page ground.
    assert.ok(contrast(v['--focus'], v['--bg1']) >= 3, `${t.id} focus on bg1`);
  }
});

test('no copyrighted character or franchise names in theme data', () => {
  const banned = ['asta', 'liebe', 'gojo', 'megumi', 'sukuna', 'jinwoo', 'levi',
    'bloodborne', 'ghost', 'black clover', 'jujutsu', 'solo leveling',
    'attack on titan', 'call of duty'];
  const text = JSON.stringify(THEMES).toLowerCase();
  for (const name of banned) assert.ok(!text.includes(name), `theme data must not name ${name}`);
});

import { THEME_IDS, isThemeId, themeById, resolveNoteTheme } from './themes.js';
test('resolveNoteTheme: note theme wins, null/unknown follows global', () => {
  assert.equal(THEME_IDS.length, 17);
  assert.ok(isThemeId('devil-pact')); assert.ok(isThemeId('deepak-light')); assert.ok(isThemeId('ganga-sunrise')); assert.equal(isThemeId('nope'), false);
  assert.equal(resolveNoteTheme({ theme: 'devil-pact' }, 'sakura').id, 'devil-pact');
  assert.equal(resolveNoteTheme({ theme: null }, 'ninja').id, 'ninja');
  assert.equal(resolveNoteTheme({}, 'magic').id, 'magic');
  assert.equal(resolveNoteTheme({ theme: 'bogus' }, 'space').id, 'space');
  assert.equal(themeById('bogus', 'also-bogus').id, 'sakura');
});

test('optional photo alternates keep text contrast via overlay', () => {
  const photo = THEMES.filter((x) => x.vars['--photo-image']);
  // All 17 themes carry a free-licence photo library as an OPTIONAL
  // alternate; the default image is the designer's own artwork (below).
  assert.deepEqual(photo.map((x) => x.id), THEMES.map((x) => x.id));
  for (const th of photo) {
    const m = th.vars['--bg-overlay'].match(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/);
    assert.ok(m, th.id + ' overlay');
    const [r, g, b, a] = [ +m[1], +m[2], +m[3], +m[4] ];
    assert.ok(a >= 0.7, th.id + ' overlay alpha');
    // Worst cases: photo pixel pure black or pure white under the overlay.
    for (const px of [0, 255]) {
      const blend = [r, g, b].map((c) => Math.round(c * a + px * (1 - a)));
      const hex = '#' + blend.map((c) => c.toString(16).padStart(2, '0')).join('');
      assert.ok(contrast(th.vars['--ink'], hex) >= 4.5, th.id + ' ink over ' + hex);
      assert.ok(contrast(th.vars['--muted'], hex) >= 4.5, th.id + ' muted over ' + hex);
    }
  }
});

import { themeFamily } from './themes.js';
test('families: 6 bright, 6 dark, 5 devotional', () => {
  const by = { bright: [], dark: [], devotional: [] };
  for (const t of THEMES) by[themeFamily(t)].push(t.id);
  assert.equal(by.bright.length, 6); assert.equal(by.dark.length, 6); assert.equal(by.devotional.length, 5);
  assert.equal(themeFamily(null), 'bright'); assert.equal(themeFamily({}), 'bright');
});
test('clean UI: no mascot characters in app source', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const f of ['./App.jsx', './screens.jsx', './themes.js', './styles.css']) {
    const src = await readFile(new URL(f, import.meta.url), 'utf8');
    assert.ok(!/mascot/i.test(src), `${f} must not reference mascots`);
  }
});
test('celebration character is distinct per family', () => {
  const fam = (f) => new Set(THEMES.filter((t) => themeFamily(t) === f).map((t) => t.celebration || 'burst'));
  const [b, d, v] = [fam('bright'), fam('dark'), fam('devotional')];
  assert.deepEqual([...b], ['burst']); // bright = starburst pop
  for (const x of d) assert.ok(!b.has(x) && !v.has(x), `dark celebration ${x} must be its own`);
  for (const x of v) assert.ok(!b.has(x) && !d.has(x), `devotional celebration ${x} must be its own`);
  assert.equal(d.size, 6); assert.equal(v.size, 5);
});
test('designer artwork is the default image for every theme', async () => {
  const { readFile } = await import('node:fs/promises');
  const scenes = await readFile(new URL('./scenes.jsx', import.meta.url), 'utf8');
  for (const t of THEMES) {
    // A scene entry exists for every one of the 17 themes.
    assert.ok(scenes.includes(`'${t.id}':`) || scenes.includes(`${t.id}:`),
      `${t.id} missing designer scene`);
    assert.ok(scenes.includes(`'${t.id}': '`) || scenes.includes(`${t.id}: '`),
      `${t.id} missing artwork description`);
    // No theme bakes a photo in as its background var: --bg-image is set
    // at runtime only in photo mode; the designer scene is the default.
    assert.equal(t.vars['--bg-image'], undefined, `${t.id} must not default to a photo`);
  }
});

test('photo alternates carry a thumbnail-ready image plus contrast overlay', () => {
  for (const t of THEMES) {
    assert.match(t.vars['--photo-image'], /^url\('https:\/\/images\.pexels\.com\//, t.id);
    assert.match(t.vars['--bg-overlay'], /^rgba\(/, t.id);
  }
});
