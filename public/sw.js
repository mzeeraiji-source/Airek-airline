const CACHE_NAME = 'aeriq-ke-v2';
const RUNTIME_API_CACHE = 'aeriq-ke-api-v2';

const OFFLINE_ASSETS = [
  '/',
  '/trips',
  '/explore',
  '/profile',
  '/sign-in',
  '/offline.html',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/icons/192.png',
  '/icons/512.png',
  '/icons/maskable.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(OFFLINE_ASSETS).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== RUNTIME_API_CACHE)
            .map((k) => caches.delete(k))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Cache read-only trip & catalog API responses for offline resilience
  if (url.pathname.startsWith('/api/')) {
    if (
      url.pathname === '/api/bookings' ||
      url.pathname.startsWith('/api/catalog') ||
      url.pathname.startsWith('/api/flights/search')
    ) {
      event.respondWith(
        fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(RUNTIME_API_CACHE).then((c) => c.put(request, clone)).catch(() => undefined);
            }
            return res;
          })
          .catch(() => caches.match(request))
      );
    }
    return;
  }

  // Page navigations: Network-first, fallback to cached route, then /offline.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => undefined);
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('/offline.html'))
        )
    );
    return;
  }

  // Static assets: Network-first with cache fallback
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => undefined);
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
