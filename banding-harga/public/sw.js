// Simpan halaman "app tak hidup" sahaja. Fail app sentiasa terus dari server, supaya versi lama tak tersangkut.
const CACHE = 'bh-25';
const FILES = ['/offline.html', '/offline.css', '/offline.js'];
const SKY = '/stardust.png'; // latar halaman offline; server diutamakan
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...FILES, SKY])).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (FILES.includes(u.pathname)) e.respondWith(caches.match(u.pathname).then((r) => r || fetch(e.request)));
  else if (u.pathname === SKY) e.respondWith(fetch(e.request).catch(() => caches.match(SKY)));
  else if (e.request.mode === 'navigate' && u.pathname === '/') e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
});
