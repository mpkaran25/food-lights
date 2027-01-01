// Keeps the app itself available offline. Product lookups always go to the network.
const CACHE = 'food-lights-7';
const FILES = ['./', 'styles.css', 'manifest.webmanifest', 'js/app.js', 'js/rules.js', 'js/additives.js', 'js/fodmap.js', 'js/trolley.js', 'js/diary.js', 'data/swaps.json', 'js/barcode.js', 'js/openfoodfacts.js', 'js/scanner.js',
  'vendor/zxing-reader.js', 'vendor/zxing_reader.wasm', 'vendor/overpass.woff2', 'icons/icon-180.png', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('food-lights-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit && url.pathname.includes('/vendor/')) return hit; // large and never changes within a version
    const fresh = fetch(e.request).then(r => { if (r.ok) e.waitUntil(cache.put(e.request, r.clone())); return r; });
    if (!hit) return fresh;
    // Prefer the latest copy, but don't keep people waiting on weak shop signal.
    return Promise.race([fresh.catch(() => hit), new Promise(r => setTimeout(r, 2500, hit))]);
  })());
});
