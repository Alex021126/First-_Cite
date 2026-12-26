const CACHE_NAME = 'signal-hub-v33';
const APP_SHELL = [
  './',
  './index.html',
  './personal.html',
  './offline.html',
  './assets/css/style.css?v=20261226j',
  './assets/css/index.css?v=20261226j',
  './assets/css/personal.css?v=20261226p',
  './assets/js/app-shell.js?v=20261226c',
  './assets/js/index.js?v=20261226j',
  './assets/js/personal.js?v=20261226n',
  './assets/icons/favicon.svg',
  './assets/docs/Zuo-Rongxin-CV.pdf',
  './manifest.webmanifest',
  './assets/vendor/leaflet/dist/leaflet.css',
  './assets/vendor/leaflet/dist/leaflet.js',
  './assets/js/land.js',
  './assets/vendor/supabase/supabase-2.121.0.js',
  './pages/games/pulse-runner/ball.html',
  './pages/games/pulse-runner/leaderboard.js?v=20261226i',
  './pages/games/pulse-runner/style.css?v=20261226m',
  './pages/games/pulse-runner/main.js?v=20261226m'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('signal-hub-v') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

const shellUrls = new Set(APP_SHELL.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok && shellUrls.has(request.url)) {
          await cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        return await cache.match(request, {ignoreSearch:true}) || cache.match('./offline.html');
      }
    })());
  } else if (shellUrls.has(request.url)) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => await cache.match(request) || fetch(request)));
  }
});
