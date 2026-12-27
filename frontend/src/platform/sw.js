// Service worker: keeps the files of the website on the phone, so it opens without internet.
// VERSION and FILES are written here during the build (see vite.config.js).
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const CACHE = `dokonim-${VERSION}`;

/** A new version is saved completely before it is used. */
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

/** Files of old versions are removed. */
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

/** Pages are asked from the internet first, other files from the phone. The API is never kept. */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
    return;
  }
  // The same file may be asked in different ways (script, style), so only the address is compared.
  event.respondWith(caches.match(request, { ignoreVary: true }).then((saved) => saved ?? fetch(request)));
});
