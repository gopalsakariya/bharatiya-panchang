const CACHE_VERSION = 'panchang-pro-v16';
const DATA_CACHE = 'panchang-data-v16';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './data/backup.json',
  './data/holidays.json',
  './data/kathas.json',
  './data/samvatsara.json',
  './data/teerth.json',
  './data/gita.json',
  './assets/icons/icon.svg',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './css/android-native.css',
  './js/config.js',
  './js/astronomy.js',
  './js/holidays.js',
  './js/apiExtras.js',
  './js/jyotish.js',
  './js/audio.js',
  './js/qr.js',
  './js/kathas.js',
  './js/personal.js',
  './js/shareCard.js',
  './js/voice.js',
  './js/store.js',
  './js/utils.js',
  './js/router.js',
  './js/app.js',
  './js/androidShell.js',
  './js/views/today.js',
  './js/views/calendar.js',
  './js/views/festivals.js',
  './js/views/tools.js',
  './js/views/settings.js',
  './js/views/poster.js',
  './js/views/widget.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.hostname.includes('opensheet.elk.sh') || url.pathname.endsWith('/data/backup.json')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(DATA_CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (
            response.ok &&
            (url.origin === location.origin ||
              url.hostname.includes('cdn') ||
              url.hostname.includes('unpkg') ||
              url.hostname.includes('fonts'))
          ) {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});