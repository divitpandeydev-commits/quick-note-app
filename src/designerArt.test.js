import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DESIGNER_ART, SCENE_ART_ID, artForTheme, hasDesignerArt, isDesignerArtId, defaultArtId, resolveArtId } from './designerArt.js';
import { THEMES } from './themes.js';
import { createNote } from './store.js';

test('only the approved themes carry designer images (Twin Shadow wolf rejected)', () => {
  assert.deepEqual(Object.keys(DESIGNER_ART).sort(), ['crimson-samurai', 'devil-pact', 'monarch-domain']);
  assert.equal(hasDesignerArt('twin-shadow'), false, 'wolf images must not be used');
  assert.equal(artForTheme('sakura').length, 0);
  assert.equal(artForTheme('devil-pact').length, 4);
  assert.equal(artForTheme('monarch-domain').length, 2);
  assert.equal(artForTheme('crimson-samurai').length, 2);
  for (const [themeId, list] of Object.entries(DESIGNER_ART)) {
    assert.ok(THEMES.some((t) => t.id === themeId), `${themeId} is a real theme`);
    assert.equal(new Set(list.map((a) => a.id)).size, list.length, `${themeId} art ids unique`);
    assert.equal(list.filter((a) => a.isDefault).length, 1, `${themeId} exactly one default`);
    for (const a of list) assert.ok(a.label && a.desc, `${a.id} label+desc`);
  }
});

test('defaults are Divit\'s most praised options', () => {
  assert.equal(defaultArtId('devil-pact'), 'devil-pact-4');
  assert.equal(defaultArtId('monarch-domain'), 'monarch-domain-4');
  assert.equal(defaultArtId('crimson-samurai'), 'crimson-samurai-4');
  assert.equal(defaultArtId('twin-shadow'), null);
});

test('art choice resolves per theme, scene choice and bogus values fall back safely', () => {
  assert.equal(resolveArtId('devil-pact', 'devil-pact-2'), 'devil-pact-2');
  assert.equal(resolveArtId('devil-pact', 'bogus'), 'devil-pact-4');
  assert.equal(resolveArtId('devil-pact', null), 'devil-pact-4');
  assert.equal(resolveArtId('devil-pact', SCENE_ART_ID), null, 'explicit SVG scene choice');
  assert.equal(resolveArtId('sakura', 'devil-pact-2'), null);
  assert.ok(isDesignerArtId('monarch-domain', 'monarch-domain-3'));
  assert.equal(isDesignerArtId('crimson-samurai', 'monarch-domain-3'), false, 'art must belong to the theme');
  assert.ok(isDesignerArtId('devil-pact', SCENE_ART_ID));
  assert.equal(isDesignerArtId('sakura', SCENE_ART_ID), false);
});

test('note keeps a designer-art choice only for its own theme', () => {
  assert.equal(createNote({ theme: 'devil-pact', bgArtId: 'devil-pact-3' }).bgArtId, 'devil-pact-3');
  assert.equal(createNote({ theme: 'devil-pact', bgArtId: SCENE_ART_ID }).bgArtId, SCENE_ART_ID);
  assert.equal(createNote({ theme: 'monarch-domain', bgArtId: 'devil-pact-3' }).bgArtId, null);
  assert.equal(createNote({ theme: null, bgArtId: 'devil-pact-3' }).bgArtId, null);
  assert.equal(createNote({ theme: 'devil-pact', bgArtId: 'bogus' }).bgArtId, null);
});

test('embedded art modules carry exactly the approved ids as WebP data URLs, size-bounded', async () => {
  let totalBytes = 0;
  for (const [themeId, list] of Object.entries(DESIGNER_ART)) {
    const mod = await import(`./designerArt/${themeId}.js`);
    assert.deepEqual(Object.keys(mod.default).sort(), list.map((a) => a.id).sort(), `${themeId} embedded ids`);
    for (const a of list) {
      const url = mod.default[a.id];
      assert.ok(url.startsWith('data:image/webp;base64,'), `${a.id} webp data URL`);
      const bytes = Buffer.from(url.slice('data:image/webp;base64,'.length), 'base64');
      assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF', `${a.id} RIFF header`);
      assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WEBP', `${a.id} WEBP header`);
      assert.ok(bytes.length < 120_000, `${a.id} embedded size ${bytes.length} stays bounded`);
      totalBytes += bytes.length;
    }
    // Source module itself stays pushable text, not a multi-MB blob.
    const src = readFileSync(new URL(`./designerArt/${themeId}.js`, import.meta.url), 'utf8');
    assert.ok(src.length < 400_000, `${themeId} module ${src.length} chars`);
  }
  assert.ok(totalBytes < 600_000, `total embedded art ${totalBytes} B`);
});

test('designer images keep text contrast via the theme overlay (worst-case pixels)', () => {
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  for (const themeId of Object.keys(DESIGNER_ART)) {
    const t = THEMES.find((x) => x.id === themeId);
    const m = t.vars['--bg-overlay'].match(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/);
    assert.ok(m, `${themeId} overlay`);
    const [r, g, b, a] = [+m[1], +m[2], +m[3], +m[4]];
    for (const px of [0, 255]) {
      const blend = [r, g, b].map((c) => Math.round(c * a + px * (1 - a)));
      const hex = '#' + blend.map((c) => c.toString(16).padStart(2, '0')).join('');
      assert.ok(contrast(t.vars['--ink'], hex) >= 4.5, `${themeId} ink over art pixel ${px}`);
      assert.ok(contrast(t.vars['--muted'], hex) >= 4.5, `${themeId} muted over art pixel ${px}`);
    }
  }
});
