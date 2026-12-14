const CACHE_NAME = 'naijapass-cbt-shell-v2';
const APP_SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/logo.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
];

const SPA_SHELL_PATHS = new Set([
  '/',
  '/dashboard',
  '/dashboard/practice',
  '/exam',
]);

function shouldBypassRequest(request) {
  if (request.method !== 'GET') return true;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return true;
  }

  // Only handle http(s) requests
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return true;
  }

  // NEVER cache or intercept backend API routes
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    return true;
  }

  // NEVER cache or intercept Supabase auth/database/realtime/RPC calls
  if (
    url.hostname.endsWith('.supabase.co') ||
    url.hostname.endsWith('.supabase.in') ||
    url.hostname === 'supabase.co'
  ) {
    return true;
  }

  // Only cache same-origin requests; let third-party APIs/CDNs go straight to network
  if (url.origin !== self.location.origin) {
    return true;
  }

  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .catch(() => {
        // Ignore individual precache failures so install still succeeds
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (shouldBypassRequest(request)) {
    return;
  }

  const url = new URL(request.url);

  // Network-first for HTML navigations so students always get the latest deployment,
  // with reliable offline fallback to the cached SPA shell (/, /dashboard, /dashboard/practice, /exam)
  if (
    request.mode === 'navigate' ||
    (request.headers.get('accept') || '').includes('text/html')
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const shellCopy = response.clone();
            const routeCopy = SPA_SHELL_PATHS.has(url.pathname)
              ? response.clone()
              : null;
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('/', shellCopy);
              if (routeCopy && url.pathname !== '/') {
                cache.put(url.pathname, routeCopy);
              }
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached =
            (await cache.match(request, { ignoreSearch: true })) ||
            (await cache.match(url.pathname, { ignoreSearch: true })) ||
            (await cache.match('/', { ignoreSearch: true }));
          return (
            cached ||
            new Response('Offline — please reconnect to load NaijaPass CBT.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }),
    );
    return;
  }

  // Cache-first with background refresh for all built Vite JS/CSS/MJS/font/KaTeX/image assets
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    /\.(?:js|mjs|css|png|jpg|jpeg|svg|webp|woff2?|ttf|eot|ico|webmanifest)$/i.test(
      url.pathname,
    );

  if (isStaticAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (response && response.ok && response.type === 'basic') {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cached);

          return cached || networkPromise;
        }),
      ),
    );
  }
});
