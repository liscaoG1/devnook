/*
 * DevNook service worker.
 *
 * Privacy boundary: this worker only ever handles same-origin GET requests
 * for static assets. User content never appears in a request body or URL,
 * so nothing private can enter the cache.
 *
 * Strategy:
 *  - install: precache the shell, manifest, icons, the JS/CSS referenced
 *    by index.html (their filenames are content-hashed by Vite), and the
 *    font files those stylesheets reference
 *  - navigation: network-first, falling back to the cached index
 *  - other same-origin GETs: cache-first, then network (and cache the result)
 *
 * Bump CACHE_NAME when changing the shell/manifest so old entries are purged.
 */
const CACHE_NAME = 'devnook-v8';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(
        CORE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })),
        ),
      );

      // Vite emits hashed asset filenames, so discover them from the HTML
      // instead of hardcoding them here.
      try {
        const response = await fetch('./index.html', { cache: 'reload' });
        if (response.ok) {
          const html = await response.clone().text();
          await cache.put('./index.html', response);
          const assets = new Set();
          const pattern = /(?:src|href)="([^"]+)"/g;
          let match = pattern.exec(html);
          while (match !== null) {
            try {
              const url = new URL(match[1], self.registration.scope);
              if (
                url.origin === self.location.origin &&
                /\.(?:js|css)$/.test(url.pathname)
              ) {
                assets.add(url.href);
              }
            } catch {
              // Ignore malformed URLs in the built HTML.
            }
            match = pattern.exec(html);
          }
          const fonts = new Set();
          await Promise.allSettled(
            [...assets].map(async (url) => {
              const asset = await fetch(url, { cache: 'reload' });
              if (!asset.ok) return;
              if (new URL(url).pathname.endsWith('.css')) {
                // Collect @font-face files so the bundled font works offline.
                try {
                  const cssText = await asset.clone().text();
                  const fontPattern = /url\(["']?([^"')]+)["']?\)/g;
                  let fontMatch = fontPattern.exec(cssText);
                  while (fontMatch !== null) {
                    try {
                      const fontUrl = new URL(fontMatch[1], url);
                      if (
                        fontUrl.origin === self.location.origin &&
                        /\.(?:woff2|ttf)$/.test(fontUrl.pathname) &&
                        !/(?:cyrillic|greek|vietnamese|latin-ext)/i.test(
                          fontUrl.pathname,
                        )
                      ) {
                        fonts.add(fontUrl.href);
                      }
                    } catch {
                      // Ignore malformed URLs in the built CSS.
                    }
                    fontMatch = fontPattern.exec(cssText);
                  }
                } catch {
                  // Fonts are best-effort; never fail install over CSS.
                }
              }
              await cache.put(url, asset);
            }),
          );
          await Promise.allSettled(
            [...fonts].map(async (url) => {
              const font = await fetch(url, { cache: 'reload' });
              if (font.ok) await cache.put(url, font);
            }),
          );
        }
      } catch {
        // The shell may still work from the core precache; never fail install.
      }

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) => name.startsWith('devnook-') && name !== CACHE_NAME,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

async function handleNavigation(request) {
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
  } catch {
    // Cache storage unavailable; fall through to network fetch.
  }
  try {
    const response = await fetch(request);
    if (cache && response.ok && response.status !== 206) {
      try {
        await cache.put('./index.html', response.clone());
        await cache.put('./', response.clone());
      } catch {
        // Ignore storage/quota errors so the live response is preserved.
      }
    }
    return response;
  } catch {
    if (cache) {
      try {
        const cached =
          (await cache.match(request)) ||
          (await cache.match('./index.html')) ||
          (await cache.match('./'));
        if (cached) return cached;
      } catch {
        // Ignore cache read errors.
      }
    }
    return Response.error();
  }
}

async function cacheFirst(request) {
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
  } catch {
    // Cache storage unavailable; fall through to network fetch.
  }
  try {
    const response = await fetch(request);
    if (
      cache &&
      response.ok &&
      response.status !== 206 &&
      response.type === 'basic'
    ) {
      try {
        await cache.put(request, response.clone());
      } catch {
        // Ignore storage/quota errors so the live response is preserved.
      }
    }
    return response;
  } catch {
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});
