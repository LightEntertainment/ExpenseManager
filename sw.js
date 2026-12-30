// Keeps a copy of the app on the phone so that it opens with no internet.
// Each file is shown from the phone and refreshed in the background, so an update appears the next time the app opens.
const NAME = 'site-expenses', FILES = ['./', 'index.html', 'app.js', 'config.js', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), mine = u.origin === location.origin, font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || !(mine || font)) return;
  e.respondWith(caches.open(NAME).then(async (c) => {
    const had = await c.match(e.request, { ignoreSearch: mine });
    const fresh = fetch(e.request, mine ? { cache: 'no-cache' } : {}).then((r) => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; });
    if (had) { e.waitUntil(fresh.catch(() => {})); return had; }
    return fresh;
  }));
});
