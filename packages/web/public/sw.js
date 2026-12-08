// Service worker: main lokal tetap jalan tanpa internet.
// - /assets/* (nama ber-hash) → cache dulu, selamanya
// - halaman → jaringan dulu, cadangan dari cache saat offline
// - /ws & /health tidak pernah disentuh
const CACHE = 'monopoli-v4'; // v4: buang index.html lama yang mungkin tertimpa halaman lain
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/ws') || url.pathname.endsWith('/health')) return;

  if (url.pathname.includes('/assets/')) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
            return res.clone();
          }),
      ),
    );
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          // hanya halaman app (root/index.html) yang sukses yang boleh jadi cadangan offline —
          // jangan sampai /privacy, /terms, 404, atau 5xx menimpa index.html
          const base = new URL(self.registration.scope).pathname;
          const isApp = url.pathname === base || url.pathname === base + 'index.html';
          if (res.ok && isApp) caches.open(CACHE).then((c) => c.put('./index.html', res.clone()));
          return res.clone();
        })
        .catch(() => caches.match('./index.html')),
    );
  }
});
