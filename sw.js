/** Duvar internetsizken de açılsın: önce ağ, olmazsa en son görülen sayfa ve listeler. Resimler saklanmaz. */
const SHELL = 'duvar-1', LISTS = 'duvar-liste', KEEP = 40;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== SHELL && k !== LISTS) await caches.delete(k);
  await clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || (url.origin !== location.origin && url.host !== 'raw.githubusercontent.com')) return;
  const list = url.pathname.includes('/veri/');
  e.respondWith((async () => {
    const cache = await caches.open(list ? LISTS : SHELL);
    try {
      const r = await fetch(e.request);
      if (r.ok) {
        const copy = r.clone();
        e.waitUntil((async () => {
          await cache.put(e.request, copy);
          if (list) for (const old of (await cache.keys()).slice(0, -KEEP)) await cache.delete(old);
        })());
      }
      return r;
    } catch (error) {
      const old = await cache.match(e.request, { ignoreSearch: true });
      if (old) return old;
      throw error;
    }
  })());
});
