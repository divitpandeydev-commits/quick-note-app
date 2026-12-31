/* Quick Note App service worker (31 Dec 2026, Responsive/PWA team).
   Deliberately simple and safe:
   - Navigations: network-first, cached app shell only as offline fallback
     (a new deploy is never masked by a stale HTML page).
   - Same-origin static assets (hashed JS/CSS, icons, manifest):
     cache-first, filled at runtime; hashed names make this safe.
   - Cross-origin (fonts, theme photos) and non-GET: untouched.
   Bump CACHE_VERSION to drop every old cache on activate. */
const CACHE_VERSION = 'quick-note-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((hit) => hit || fetch(request).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
      }
      return res;
    })),
  );
});
