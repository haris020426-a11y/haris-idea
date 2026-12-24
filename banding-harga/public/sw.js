// Rangka app sahaja disimpan. Harga dan kelulusan sentiasa datang terus dari server.
const CACHE = 'bh-6';
const SHELL = ['/', '/app.js', '/track.js', '/product.js', '/style.css', '/icon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !SHELL.includes(u.pathname)) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(u.pathname)));
});
