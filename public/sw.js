// Satisfaction service worker (spec §17.1). Hand-written, no libraries.
//
// - Navigation: network-first, falls back to the cached index.html when offline.
// - Hashed files under assets/: cache-first.
// - Other same-origin files (manifest, icons): network-first with the cache as fallback.
// - No skipWaiting() and no clients.claim(): a new version of this file waits until every
//   window of the app is closed and takes over on the next launch.

const CACHE = 'satisfaction-v1';
const SCOPE = self.registration.scope;
const INDEX_URL = new URL('index.html', SCOPE).href;
const ASSETS_PATH = new URL('assets/', SCOPE).pathname;
const STATIC_URLS = [
  'manifest.webmanifest',
  'icons/favicon.svg',
  'icons/favicon-32.png',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-512-maskable.png',
].map((path) => new URL(path, SCOPE).href);

/** URLs of the hashed assets that an index.html references. */
function assetUrlsIn(html) {
  const urls = new Set();
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const url = new URL(match[1], SCOPE);
    if (url.origin === self.location.origin && url.pathname.startsWith(ASSETS_PATH)) {
      urls.add(url.href);
    }
  }
  return [...urls];
}

/**
 * Stores index.html together with every asset it references, then drops assets that the new
 * index.html no longer uses. Assets go in first, so the cached index.html never points at
 * files that are missing from the cache.
 */
async function cacheShell(response) {
  const cache = await caches.open(CACHE);
  const urls = assetUrlsIn(await response.clone().text());
  await Promise.all(
    urls.map(async (url) => {
      if (await cache.match(url)) return;
      const asset = await fetch(url);
      if (!asset.ok) throw new Error(`Failed to cache ${url}: ${asset.status}`);
      await cache.put(url, asset);
    }),
  );
  await cache.put(INDEX_URL, response);
  const keep = new Set(urls);
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith(ASSETS_PATH) && !keep.has(request.url)) await cache.delete(request);
  }
}

async function cacheStatic() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    STATIC_URLS.map(async (url) => {
      try {
        const response = await fetch(url);
        if (response.ok) await cache.put(url, response);
      } catch {
        // Optional files; the app works without them.
      }
    }),
  );
}

async function install() {
  const response = await fetch(INDEX_URL, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Failed to fetch index.html: ${response.status}`);
  await Promise.all([cacheShell(response), cacheStatic()]);
}

async function activate() {
  for (const name of await caches.keys()) {
    if (name !== CACHE) await caches.delete(name);
  }
}

async function navigate(event) {
  try {
    const response = await fetch(event.request);
    if (response.ok && (response.headers.get('content-type') ?? '').includes('text/html')) {
      event.waitUntil(cacheShell(response.clone()).catch(() => undefined));
    }
    return response;
  } catch (error) {
    const cached = await caches.match(INDEX_URL, { cacheName: CACHE });
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { cacheName: CACHE });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const cached = await caches.match(request, { cacheName: CACHE, ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(install());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(activate());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Other origins (fonts aside, in practice Supabase, spec §24.2) are never intercepted or cached.
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigate(event));
  } else if (url.pathname.startsWith(ASSETS_PATH)) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});
