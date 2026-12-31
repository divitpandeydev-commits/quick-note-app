import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_LIBRARY, photosForTheme, photoById, resolvePhoto, isLibraryPhotoId } from './photoLibrary.js';
import { THEMES } from './themes.js';
import { createNote } from './store.js';

test('every theme has a free-licence photo library (4-6, peacock 3 loadable)', () => {
  assert.deepEqual(Object.keys(PHOTO_LIBRARY).sort(), THEMES.map((t) => t.id).sort());
  let total = 0;
  for (const t of THEMES) {
    const list = photosForTheme(t.id);
    total += list.length;
    // Peacock Feather: a 4th candidate's image URL 404'd and was dropped
    // rather than shipped broken (see CREDITS.md).
    const min = t.id === 'peacock-feather' ? 3 : 4;
    assert.ok(list.length >= min && list.length <= 6, `${t.id} has ${list.length} photos`);
    assert.equal(new Set(list.map((p) => p.id)).size, list.length, `${t.id} photo ids unique`);
  }
  assert.equal(total, 84);
});

test('every library photo records photographer, source page and free licence', () => {
  for (const [themeId, list] of Object.entries(PHOTO_LIBRARY)) {
    for (const p of list) {
      assert.ok(p.title && p.photographer, `${themeId}/${p.id} title+photographer`);
      assert.ok(['Pexels', 'Unsplash'].includes(p.source), `${themeId}/${p.id} source`);
      assert.match(p.licence, /^(Pexels|Unsplash) License \(Free\)$/, `${themeId}/${p.id} licence`);
      assert.match(p.sourceUrl, /^https:\/\/(www\.pexels\.com\/photo\/|unsplash\.com\/photos\/)/, `${themeId}/${p.id} sourceUrl`);
      assert.match(p.url, /^https:\/\//, `${themeId}/${p.id} url`);
      assert.match(p.thumb, /^https:\/\//, `${themeId}/${p.id} thumb`);
    }
  }
});

test('photo choice resolves per theme and falls back to the first photo', () => {
  const list = photosForTheme('devil-pact');
  assert.equal(resolvePhoto('devil-pact', list[2].id).id, list[2].id);
  assert.equal(resolvePhoto('devil-pact', 'bogus').id, list[0].id);
  assert.equal(resolvePhoto('devil-pact', null).id, list[0].id);
  assert.equal(resolvePhoto('no-such-theme', null), null);
  assert.ok(isLibraryPhotoId('devil-pact', list[1].id));
  assert.equal(isLibraryPhotoId('sakura', list[1].id), false, 'photo must belong to the theme');
  assert.equal(photoById('devil-pact', 'bogus'), null);
});

test('note keeps a library photo choice only for its own theme', () => {
  const pick = photosForTheme('twin-shadow')[1].id;
  assert.equal(createNote({ theme: 'twin-shadow', bgPhotoId: pick }).bgPhotoId, pick);
  assert.equal(createNote({ theme: 'sakura', bgPhotoId: pick }).bgPhotoId, null);
  assert.equal(createNote({ theme: null, bgPhotoId: pick }).bgPhotoId, null);
  assert.equal(createNote({ theme: 'twin-shadow', bgPhotoId: 'bogus' }).bgPhotoId, null);
});

test('library photos keep text contrast via the theme overlay (worst-case pixels)', () => {
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  for (const t of THEMES) {
    assert.ok(photosForTheme(t.id).length > 0, `${t.id} library present`);
    const m = t.vars['--bg-overlay'].match(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/);
    assert.ok(m, `${t.id} overlay`);
    const [r, g, b, a] = [+m[1], +m[2], +m[3], +m[4]];
    for (const px of [0, 255]) {
      const blend = [r, g, b].map((c) => Math.round(c * a + px * (1 - a)));
      const hex = '#' + blend.map((c) => c.toString(16).padStart(2, '0')).join('');
      assert.ok(contrast(t.vars['--ink'], hex) >= 4.5, `${t.id} ink over photo pixel ${px}`);
      assert.ok(contrast(t.vars['--muted'], hex) >= 4.5, `${t.id} muted over photo pixel ${px}`);
    }
  }
});

test('embedded thumbnails exist for every library photo (strip never breaks)', async () => {
  const { loadPhotoThumbs } = await import('./photoLibrary.js');
  for (const [themeId, list] of Object.entries(PHOTO_LIBRARY)) {
    const thumbs = await loadPhotoThumbs(themeId);
    for (const p of list) {
      assert.match(thumbs[p.id] || '', /^data:image\/(jpeg|png|webp);base64,/,
        `${themeId}/${p.id} has an embedded thumbnail`);
    }
  }
});
