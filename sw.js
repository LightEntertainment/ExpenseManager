// Keeps a copy of the app on the phone so that it opens with no internet.
// With internet, the newest version is used. If there is none, or it is very slow, the saved copy opens instead.
const NAME = 'site-expenses', FILES = ['./', 'index.html', 'app.js', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'logo.webp', 'logo-mark.svg', 'fonts/outfit.woff2', 'fonts/roboto.woff2', 'fonts/rupee.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
  // The PDF viewer is large, so a slow connection must not stop the app itself from being saved.
  .then(() => { caches.open(NAME).then((c) => c.addAll(['pdf.js', 'pdf.worker.js'])).catch(() => {}); return self.skipWaiting(); })); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), mine = u.origin === location.origin, font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || !(mine || font)) return;
  const key = mine ? u.origin + u.pathname : e.request.url;
  const saved = caches.open(NAME).then((c) => c.match(key));
  const fresh = fetch(mine ? new Request(e.request.url, { cache: 'no-cache' }) : e.request).then(async (r) => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); await (await caches.open(NAME)).put(key, copy); } return r; });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    const had = await saved;
    if (!had) return fresh;
    if (font) return had;
    return Promise.race([fresh.then((r) => r.ok ? r : had, () => had), new Promise((ok) => setTimeout(() => ok(had), 4000))]);
  })());
});
