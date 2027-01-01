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
  // app.js?v=18 never changes, so a saved copy of that same version is right and opens at once.
  const v = mine && /^\?v=\d+$/.test(u.search), key = mine ? u.origin + u.pathname + (v ? u.search : '') : e.request.url, page = mine && (/\/$|\.html$|sw\.js$/.test(u.pathname));
  const store = async (r) => { if (!r.ok && r.type !== 'opaque') return r; const c = await caches.open(NAME), copy = r.clone();
    if (v) for (const k of await c.keys()) { const o = new URL(k.url); if (o.origin + o.pathname === u.origin + u.pathname && o.search !== u.search && o.search) await c.delete(k); }
    await c.put(key, copy); if (v) await c.put(u.origin + u.pathname, (await c.match(key)).clone()); return r; };
  const net = () => fetch(mine ? new Request(e.request.url, { cache: v ? 'default' : 'no-cache' }) : e.request).then(store);
  e.respondWith((async () => {
    const c = await caches.open(NAME), had = await c.match(key);
    if (had && (v || font)) return had;
    const fresh = net(); e.waitUntil(fresh.catch(() => {}));
    if (!had) return v ? fresh.catch(async () => (await c.match(u.origin + u.pathname)) || Response.error()) : fresh;
    if (!page) return had; // pictures, fonts, the PDF viewer: saved copy now, newer one next time
    return Promise.race([fresh.then((r) => r.ok ? r : had, () => had), new Promise((ok) => setTimeout(() => ok(had), 1500))]);
  })());
});
