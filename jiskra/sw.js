// Offline režim: appka se otevře z mezipaměti a na pozadí si stáhne novější verzi,
// která se ukáže při dalším spuštění.
const CACHE = 'jiskra-v1';
const FONT_CACHE = 'jiskra-fonts-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/maskable-512.png'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700;800&family=Anton&display=swap';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

async function cacheFonts() {
  const cache = await caches.open(FONT_CACHE);
  const res = await fetch(FONT_CSS);
  if (!res.ok) return;
  const css = await res.clone().text();
  // Čeština potřebuje jen sady latin a latin-ext.
  const urls = [...css.matchAll(/\/\*\s*(latin|latin-ext)\s*\*\/[^}]*?url\((https:[^)]+)\)/g)].map(m => m[2]);
  await cache.addAll([...new Set(urls)]);
  await cache.put(FONT_CSS, res);
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
    // Bez písem appka funguje dál se systémovým písmem.
    await cacheFonts().catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('jiskra-') && k !== CACHE && k !== FONT_CACHE) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith((async () => {
      const cache = await caches.open(FONT_CACHE);
      const hit = await cache.match(req.url);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) await cache.put(req.url, res.clone());
      return res;
    })());
    return;
  }

  if (!url.href.startsWith(self.registration.scope)) return;
  const key = req.mode === 'navigate' ? self.registration.scope : url.origin + url.pathname;
  const fresh = (async () => {
    const res = await fetch(key, { cache: 'no-cache' });
    if (res.ok) await (await caches.open(CACHE)).put(key, res.clone());
    return res;
  })();
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => (await (await caches.open(CACHE)).match(key)) || fresh)());
});
