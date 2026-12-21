// Runs public/sw.js against an in-memory Cache Storage and a fake network.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import swSource from '../public/sw.js?raw';

const ORIGIN = 'https://app.test';
const url = (path: string): string => `${ORIGIN}${path}`;

type RequestLike = string | { url: string };
const keyOf = (request: RequestLike): string => (typeof request === 'string' ? request : request.url);
const withoutSearch = (href: string): string => href.split('?')[0];

class FakeCache {
  readonly entries = new Map<string, Response>();

  async match(request: RequestLike, options?: { ignoreSearch?: boolean }): Promise<Response | undefined> {
    const key = keyOf(request);
    for (const [stored, response] of this.entries) {
      const same = options?.ignoreSearch ? withoutSearch(stored) === withoutSearch(key) : stored === key;
      if (same) return response.clone();
    }
    return undefined;
  }

  async put(request: RequestLike, response: Response): Promise<void> {
    this.entries.set(keyOf(request), response);
  }

  async keys(): Promise<{ url: string }[]> {
    return [...this.entries.keys()].map((key) => ({ url: key }));
  }

  async delete(request: RequestLike): Promise<boolean> {
    return this.entries.delete(keyOf(request));
  }
}

class FakeCacheStorage {
  readonly stores = new Map<string, FakeCache>();

  async open(name: string): Promise<FakeCache> {
    let cache = this.stores.get(name);
    if (!cache) {
      cache = new FakeCache();
      this.stores.set(name, cache);
    }
    return cache;
  }

  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }

  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }

  async match(
    request: RequestLike,
    options?: { cacheName?: string; ignoreSearch?: boolean },
  ): Promise<Response | undefined> {
    const names = options?.cacheName ? [options.cacheName] : [...this.stores.keys()];
    for (const name of names) {
      const hit = await this.stores.get(name)?.match(request, options);
      if (hit) return hit;
    }
    return undefined;
  }

  /** All cached URLs across every cache. */
  urls(): string[] {
    return [...this.stores.values()].flatMap((cache) => [...cache.entries.keys()]);
  }
}

interface Resource {
  body: string;
  type: string;
}

function indexHtml(js: string, css: string): string {
  return [
    '<!doctype html><html lang="pl"><head>',
    '<link rel="icon" href="/icons/favicon.svg" />',
    '<link rel="manifest" href="/manifest.webmanifest" />',
    `<script type="module" crossorigin src="/assets/${js}"></script>`,
    `<link rel="stylesheet" crossorigin href="/assets/${css}">`,
    '</head><body><div id="root"></div></body></html>',
  ].join('');
}

type Listener = (event: unknown) => void;

function setup() {
  const server = new Map<string, Resource>();
  const network = { online: true };
  const publish = (path: string, body: string, type: string): void => {
    server.set(url(path), { body, type });
  };
  const deploy = (js: string, css: string): void => {
    const html = indexHtml(js, css);
    publish('/', html, 'text/html');
    publish('/index.html', html, 'text/html');
    publish(`/assets/${js}`, `// ${js}`, 'text/javascript');
    publish(`/assets/${css}`, `/* ${css} */`, 'text/css');
  };
  publish('/manifest.webmanifest', '{}', 'application/manifest+json');
  publish('/icons/icon-192.png', 'png', 'image/png');

  const fetchMock = vi.fn(async (input: RequestLike): Promise<Response> => {
    if (!network.online) throw new TypeError('Failed to fetch');
    const href = withoutSearch(keyOf(input));
    const resource = server.get(href) ?? (href.startsWith(url('/assets/')) ? undefined : server.get(url('/')));
    if (!resource) return new Response('Not found', { status: 404 });
    return new Response(resource.body, { headers: { 'content-type': resource.type } });
  });

  const caches = new FakeCacheStorage();
  const listeners = new Map<string, Listener>();
  const self = {
    registration: { scope: url('/') },
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };
  new Function('self', 'caches', 'fetch', swSource)(self, caches, fetchMock);

  const lifecycle = async (type: 'install' | 'activate'): Promise<void> => {
    const waits: Promise<unknown>[] = [];
    listeners.get(type)?.({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  };

  /** Dispatches a fetch event; resolves to the SW's response, or null when it did not respond. */
  const request = async (
    path: string,
    init: { mode?: string; method?: string; origin?: string } = {},
  ): Promise<Response | null> => {
    let responded: Promise<Response> | null = null;
    const waits: Promise<unknown>[] = [];
    listeners.get('fetch')?.({
      request: { url: `${init.origin ?? ORIGIN}${path}`, method: init.method ?? 'GET', mode: init.mode ?? 'cors' },
      respondWith: (p: Promise<Response>) => {
        responded = p;
      },
      waitUntil: (p: Promise<unknown>) => waits.push(p),
    });
    if (!responded) return null;
    const response = await responded;
    await Promise.all(waits);
    return response;
  };

  return { server, network, deploy, publish, fetchMock, caches, self, lifecycle, request };
}

describe('service worker', () => {
  let sw: ReturnType<typeof setup>;

  beforeEach(async () => {
    sw = setup();
    sw.deploy('index-a1.js', 'index-a1.css');
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
  });

  it('precaches index.html, its hashed assets and the manifest and icons on install', () => {
    expect(sw.caches.urls()).toEqual(
      expect.arrayContaining([
        url('/index.html'),
        url('/assets/index-a1.js'),
        url('/assets/index-a1.css'),
        url('/manifest.webmanifest'),
        url('/icons/icon-192.png'),
      ]),
    );
  });

  it('works fully offline after the first load', async () => {
    sw.network.online = false;

    const page = await sw.request('/', { mode: 'navigate' });
    expect(await page?.text()).toBe(indexHtml('index-a1.js', 'index-a1.css'));
    const deepLink = await sw.request('/anything?x=1', { mode: 'navigate' });
    expect(await deepLink?.text()).toBe(indexHtml('index-a1.js', 'index-a1.css'));

    expect(await (await sw.request('/assets/index-a1.js'))?.text()).toBe('// index-a1.js');
    expect(await (await sw.request('/assets/index-a1.css'))?.text()).toBe('/* index-a1.css */');
    expect(await (await sw.request('/manifest.webmanifest'))?.text()).toBe('{}');
  });

  it('serves navigation network-first and refreshes the cached shell with the new version', async () => {
    sw.deploy('index-b2.js', 'index-b2.css');

    const online = await sw.request('/', { mode: 'navigate' });
    expect(await online?.text()).toBe(indexHtml('index-b2.js', 'index-b2.css'));

    const urls = sw.caches.urls();
    expect(urls).toEqual(expect.arrayContaining([url('/assets/index-b2.js'), url('/assets/index-b2.css')]));
    expect(urls).not.toContain(url('/assets/index-a1.js'));
    expect(urls).not.toContain(url('/assets/index-a1.css'));

    sw.network.online = false;
    const offline = await sw.request('/', { mode: 'navigate' });
    expect(await offline?.text()).toBe(indexHtml('index-b2.js', 'index-b2.css'));
    expect(await (await sw.request('/assets/index-b2.js'))?.text()).toBe('// index-b2.js');
  });

  it('serves hashed assets cache-first without touching the network', async () => {
    sw.publish('/assets/index-a1.js', 'changed on the server', 'text/javascript');
    sw.fetchMock.mockClear();

    const response = await sw.request('/assets/index-a1.js');
    expect(await response?.text()).toBe('// index-a1.js');
    expect(sw.fetchMock).not.toHaveBeenCalled();
  });

  it('caches an asset that was not cached yet on first use', async () => {
    sw.publish('/assets/lazy-c3.js', '// lazy', 'text/javascript');
    expect(await (await sw.request('/assets/lazy-c3.js'))?.text()).toBe('// lazy');

    sw.network.online = false;
    expect(await (await sw.request('/assets/lazy-c3.js'))?.text()).toBe('// lazy');
  });

  it('keeps the cached shell when the new version cannot be cached completely', async () => {
    sw.deploy('index-b2.js', 'index-b2.css');
    sw.server.delete(url('/assets/index-b2.css'));

    await sw.request('/', { mode: 'navigate' });

    sw.network.online = false;
    const offline = await sw.request('/', { mode: 'navigate' });
    expect(await offline?.text()).toBe(indexHtml('index-a1.js', 'index-a1.css'));
    expect(await (await sw.request('/assets/index-a1.css'))?.text()).toBe('/* index-a1.css */');
  });

  it('waits for the next launch instead of taking over open windows', () => {
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
    expect(sw.self.clients.claim).not.toHaveBeenCalled();
  });

  it('deletes caches of older versions on activate', async () => {
    await sw.caches.open('satisfaction-v0');
    await sw.lifecycle('activate');
    expect(await sw.caches.keys()).toEqual(['satisfaction-v1']);
  });

  it('leaves other origins and non-GET requests to the browser', async () => {
    expect(await sw.request('/font.woff2', { origin: 'https://cdn.example' })).toBeNull();
    expect(await sw.request('/', { method: 'POST' })).toBeNull();
  });

  it('never intercepts or caches Supabase requests (spec §24.2)', async () => {
    const supabase = 'https://project.supabase.co';
    const path = '/rest/v1/focus_sessions';
    expect(await sw.request(path, { origin: supabase, method: 'POST' })).toBeNull();
    expect(await sw.request(path, { origin: supabase })).toBeNull();
    expect(sw.caches.urls().some((u) => u.includes('supabase'))).toBe(false);
  });
});
