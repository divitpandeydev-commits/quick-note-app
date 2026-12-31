// PWA readiness guards: manifest contract + service-worker safety rules.
// Reads the shipped files in public/ so a broken edit fails the suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const pub = new URL('../public/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', pub), 'utf8'));

test('manifest has installable identity', () => {
  assert.ok(manifest.name.length > 0);
  assert.ok(manifest.short_name.length > 0 && manifest.short_name.length <= 12);
  assert.equal(manifest.display, 'standalone');
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
  assert.equal(manifest.start_url, '/');
});

test('manifest icons cover 192, 512 and maskable, and files exist', () => {
  const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
  assert.ok(sizes.includes('192x192:any'));
  assert.ok(sizes.includes('512x512:any'));
  assert.ok(sizes.includes('512x512:maskable'));
  for (const icon of manifest.icons) {
    assert.ok(existsSync(new URL(icon.src.replace(/^\//, ''), pub)), icon.src);
  }
});

test('service worker is network-first for navigations, GET/same-origin only', () => {
  const sw = readFileSync(new URL('sw.js', pub), 'utf8');
  assert.match(sw, /request\.mode === 'navigate'/);
  assert.match(sw, /request\.method !== 'GET'/);
  assert.match(sw, /url\.origin !== self\.location\.origin/);
  assert.match(sw, /CACHE_VERSION/);
  assert.match(sw, /skipWaiting/);
});

test('index.html links the manifest and theme-color', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /rel="manifest"/);
  assert.match(html, /name="theme-color"/);
  assert.match(html, /name="viewport" content="width=device-width, initial-scale=1\.0"/);
});
