// Shows offline.html when a page can't be reached. Nothing else is stored, so prices and accounts are never out of date.
const CACHE = 'offline-1', PAGE = '/offline.html';
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(PAGE, { cache: 'reload' }))));
});
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))));
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(async () => (await caches.match(PAGE)) ?? Response.error()));
});
