import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateImageFile, computeResize, clampOverlay, overlayRgba,
  dataUrlBytes, isDataImageUrl, noteBgKey, themeBgKey, CUSTOM_BG_LIMITS,
} from './customBg.js';

test('validateImageFile accepts gallery images, rejects others', () => {
  assert.equal(validateImageFile({ type: 'image/jpeg', size: 5_000_000 }).ok, true);
  assert.equal(validateImageFile({ type: 'image/png', size: 100 }).ok, true);
  assert.equal(validateImageFile({ type: 'application/pdf', size: 100 }).ok, false);
  assert.equal(validateImageFile({ type: 'image/jpeg', size: 26 * 1024 * 1024 }).ok, false);
  assert.equal(validateImageFile(null).ok, false);
});

test('computeResize caps the long side at 1600 and never upscales', () => {
  assert.deepEqual(computeResize(4000, 3000), { width: 1600, height: 1200, scaled: true });
  assert.deepEqual(computeResize(1080, 2400), { width: 720, height: 1600, scaled: true });
  assert.deepEqual(computeResize(800, 600), { width: 800, height: 600, scaled: false });
  assert.equal(computeResize(0, 0).width, 1);
});

test('overlay darkness is clamped to the readable range', () => {
  assert.equal(clampOverlay(0.1), CUSTOM_BG_LIMITS.minOverlay);
  assert.equal(clampOverlay(1), CUSTOM_BG_LIMITS.maxOverlay);
  assert.equal(clampOverlay('bogus'), CUSTOM_BG_LIMITS.defaultOverlay);
  assert.equal(overlayRgba('#0a0a0f', 0.82), 'rgba(10,10,15,0.82)');
  assert.equal(overlayRgba('#fff1f6', 0.88), 'rgba(255,241,246,0.88)');
  assert.match(overlayRgba('nope', 0.8), /^rgba\(10,10,16,/);
});

test('data url helpers and storage keys', () => {
  assert.equal(isDataImageUrl('data:image/jpeg;base64,AAAA'), true);
  assert.equal(isDataImageUrl('https://example.com/x.jpg'), false);
  assert.ok(dataUrlBytes('data:image/jpeg;base64,' + 'A'.repeat(400)) > 250);
  assert.equal(dataUrlBytes('nope'), 0);
  assert.equal(noteBgKey('n-1'), 'note:n-1');
  assert.equal(themeBgKey('devil-pact'), 'theme:devil-pact');
});

import { defaultBgSettings, normalizeBgSettings, dragToPos, pinchZoom, previewAspect, bgImgStyle, clampZoom } from './customBg.js';
test('smart default: cover, centred, zoom 1, image aspect kept', () => {
  assert.deepEqual(defaultBgSettings(1600, 900), { fit: 'cover', zoom: 1, posX: 50, posY: 50, aspect: 1.778 });
  assert.equal(defaultBgSettings(0, 0).aspect, 1.333);
});
test('settings normalise: bad fit/zoom/pos are clamped', () => {
  const s = normalizeBgSettings({ fit: 'bogus', zoom: 99, posX: -5, posY: 140, aspect: 0 });
  assert.equal(s.fit, 'cover'); assert.equal(s.zoom, 3); assert.equal(s.posX, 0); assert.equal(s.posY, 100);
  assert.equal(clampZoom(0.1), 0.5); assert.equal(clampZoom('x'), 1);
});
test('drag moves focal point opposite, finer when zoomed', () => {
  const base = defaultBgSettings(1000, 1000);
  const moved = dragToPos(base, 100, 0, 400, 400); // drag right 25% of box
  assert.equal(moved.posX, 25); assert.equal(moved.posY, 50);
  const zoomed = dragToPos({ ...base, zoom: 2 }, 100, 0, 400, 400);
  assert.equal(zoomed.posX, 37.5);
  assert.equal(dragToPos(base, 10000, 0, 400, 400).posX, 0); // clamped
});
test('pinch zoom scales and clamps', () => {
  const base = defaultBgSettings(1000, 1000);
  assert.equal(pinchZoom(base, 100, 200).zoom, 2);
  assert.equal(pinchZoom(base, 100, 1000).zoom, 3);
  assert.equal(pinchZoom(base, 0, 100).zoom, 1);
});
test('preview aspect follows image, clamped sensibly', () => {
  assert.equal(previewAspect(defaultBgSettings(1600, 900)), 16 / 9);
  assert.equal(previewAspect(defaultBgSettings(900, 1600)), 4 / 5);
  assert.ok(Math.abs(previewAspect(defaultBgSettings(1200, 1000)) - 1.2) < 0.01);
});
test('render style: object-fit/position + focal transform-origin', () => {
  const st = bgImgStyle({ fit: 'contain', zoom: 1.5, posX: 30, posY: 70, aspect: 1 });
  assert.equal(st.objectFit, 'contain');
  assert.equal(st.objectPosition, '30% 70%');
  assert.equal(st.transform, 'scale(1.5)');
  assert.equal(st.transformOrigin, '30% 70%');
});
