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

/* A push has no content. Show something at once, because the phone requires it, then put the details of the enquiry in its place. */
const kv = (mode, f) => new Promise((ok) => { const q = indexedDB.open('site-expenses', 1); q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('blobs'); }; q.onerror = () => ok(null); q.onsuccess = () => { const d = q.result, r = f(d.transaction('kv', mode).objectStore('kv')); r.onsuccess = () => { ok(r.result); d.close(); }; r.onerror = () => { ok(null); d.close(); }; }; });
const LOOK = { icon: 'icon-192.png', badge: 'badge.png', vibrate: [300, 150, 300], data: { go: 'enquiries' } };
self.addEventListener('push', (e) => e.waitUntil((async () => {
  const show = (t, o) => self.registration.showNotification(t, { ...LOOK, ...o, ...(o.silent ? { vibrate: undefined } : {}) });
  await show('LPK Construction', { body: 'New message from the website. Tap to open.', tag: 'lpk', renotify: true });
  try {
    const s = await kv('readonly', (o) => o.get('session')), seen = await kv('readonly', (o) => o.get('seen')); if (!s?.token) return;
    const a = await (await fetch(s.link, { method: 'POST', body: JSON.stringify({ action: 'news', token: s.token }) })).json(); if (!a.ok) return;
    await kv('readwrite', (o) => o.put(a.items.map((x) => x.id), 'seen'));
    const l = seen ? a.items.filter((x) => !seen.includes(x.id)) : [];
    if (!seen || !l.length) return show('LPK Construction', { body: seen ? 'Open the app to see the enquiries.' : 'Notifications are working on this phone.', tag: 'lpk', silent: true });
    for (const c of await self.registration.getNotifications({ tag: 'lpk' })) c.close();
    for (const x of l.slice(0, 5)) await show(x.title, { body: x.text, tag: x.id, requireInteraction: true });
  } catch {}
})()));
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => {
  for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) if ('focus' in c) { c.postMessage({ go: 'enquiries' }); return c.focus(); }
  return self.clients.openWindow('./?go=enquiries');
})()); });
