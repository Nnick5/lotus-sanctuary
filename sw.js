/* Lotus Sanctuary Offline-First Service Worker */
const CACHE_NAME = 'lotus-sanctuary-v1.1.0';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './design-system/lotus-sanctuary/tokens.css',
  './src/styles/base.css',
  './src/styles/stage.css',
  './src/styles/dock.css',
  './src/styles/modals.css',
  './src/styles/responsive.css',
  './src/js/main.js',
  './src/js/icons.js',
  './src/js/store.js',
  './src/js/ritual-core.js',
  './src/js/audio-engine.js',
  './src/js/stage-engine.js',
  './src/js/ritual-incense.js',
  './src/js/ritual-lamps.js',
  './src/js/ritual-offerings.js',
  './src/js/ritual-lots.js',
  './src/js/ritual-chant.js',
  './src/js/ui-panels.js',
  './data/temples.json',
  './data/tracks.json',
  './data/offerings.json',
  './data/lots-green-tara.json',
  './data/lots-mahakala.json',
  './data/lots-avalokiteshvara.json',
  './assets/ui/icon-180.png',
  './assets/ui/icon-192.png',
  './assets/ui/icon-512.png',
  './assets/ui/icon-maskable-512.png',
  './assets/ui/lot-cylinder.png',
  './assets/ui/mandala-halo.jpg',
  './assets/offerings/flower-lotus-white.png',
  './assets/offerings/flower-orchid-gold.png',
  './assets/offerings/flower-lotus-crimson.png',
  './assets/offerings/sutra-stitched.png',
  './assets/offerings/sutra-pecha.png',
  './assets/temples/green-tara/thumb.jpg',
  './assets/temples/green-tara/censer-bronze.png',
  './assets/temples/mahakala/thumb.jpg',
  './assets/temples/avalokiteshvara/thumb.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests (including ?temple=<id>): network-first with offline index.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Same-origin static assets & temple artwork: cache-first with background refresh
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
