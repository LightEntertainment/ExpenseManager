'use strict';
{
/* ---------- helpers ---------- */
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const out = (v) => v == null || v === false ? '' : Array.isArray(v) ? v.map(out).join('') : v instanceof Raw ? v.s : esc(v);
const h = (s, ...v) => new Raw(s.reduce((a, x, i) => a + x + (i < v.length ? out(v[i]) : ''), ''));
const $ = (q) => document.querySelector(q);
const num = (x) => Number(x) || 0;
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const rs = (n) => (n < 0 ? '-' : '') + '₹' + Math.abs(r2(num(n))).toLocaleString('en-IN', { minimumFractionDigits: r2(num(n)) % 1 ? 2 : 0 });
const qt = (n) => num(n).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const today = () => day(0);
const dt = (s) => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); };
const gap = (s) => { const p = (x) => { const [y, m, d] = x.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(s) - p(today())) / 864e5); };
// Lists leave the year out for dates close to today.
const sd = (s) => { if (!s) return ''; if (Math.abs(gap(s)) > 300) return dt(s); const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
const uid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
// [saved name, plural, label in the list]. Saved names of older entries must stay as they are.
const UNIT_GROUPS = {
  'Sand, jelly, earth': [['cubic foot', 'cubic feet', 'Cubic foot (cft)'], ['unit of 100 cft', 'units of 100 cft', 'Unit (100 cft)'], ['cubic metre', 'cubic metres', 'Cubic metre (m³)'], ['brass', 'brass', 'Brass (100 cft)'], ['load', 'loads', 'Load'], ['lorry load', 'lorry loads', 'Lorry or tipper load'], ['tractor load', 'tractor loads', 'Tractor load']],
  'Weight': [['tonne', 'tonnes', 'Tonne'], ['kg', 'kg', 'Kilogram (kg)'], ['quintal', 'quintals', 'Quintal (100 kg)'], ['gram', 'grams', 'Gram']],
  'Count': [['bag', 'bags', 'Bag'], ['piece', 'pieces', 'Piece (nos)'], ['thousand', 'thousand', 'Thousand (1,000 nos)'], ['box', 'boxes', 'Box'], ['bundle', 'bundles', 'Bundle'], ['roll', 'rolls', 'Roll'], ['coil', 'coils', 'Coil'], ['sheet', 'sheets', 'Sheet'], ['rod', 'rods', 'Rod'], ['pipe', 'pipes', 'Pipe or length'], ['set', 'sets', 'Set'], ['pair', 'pairs', 'Pair'], ['dozen', 'dozen', 'Dozen'], ['packet', 'packets', 'Packet']],
  'Length': [['foot', 'feet', 'Foot'], ['running foot', 'running feet', 'Running foot (rft)'], ['metre', 'metres', 'Metre'], ['running metre', 'running metres', 'Running metre (rmt)'], ['inch', 'inches', 'Inch']],
  'Area': [['square foot', 'square feet', 'Square foot (sq ft)'], ['square metre', 'square metres', 'Square metre (sq m)'], ['square yard', 'square yards', 'Square yard']],
  'Paint, water, chemicals': [['litre', 'litres', 'Litre'], ['millilitre', 'millilitres', 'Millilitre (ml)'], ['can', 'cans', 'Can'], ['bucket', 'buckets', 'Bucket'], ['drum', 'drums', 'Drum'], ['tanker', 'tankers', 'Water tanker']],
  'Work and hire': [['day', 'days', 'Day'], ['hour', 'hours', 'Hour'], ['trip', 'trips', 'Trip'], ['job', 'jobs', 'Full job']]
};
const UNITS = Object.values(UNIT_GROUPS).flat();
const unitList = (v) => h`${Object.entries(UNIT_GROUPS).map(([g, l]) => h`<optgroup label="${g}">${l.map(([k, , t]) => h`<option value="${k}" ${v === k ? 'selected' : ''}>${t}</option>`)}</optgroup>`)}<option value="other" ${v && !UNITS.some(([k]) => k === v) ? 'selected' : ''}>Other: type my own</option>`;
const MODES = ['UPI', 'Bank transfer', 'Cheque', 'Cash'];
const USUAL = [['Foundation', 15], ['Basement and plinth', 10], ['Walls up to lintel', 15], ['Roof slab', 20], ['Plastering', 10], ['Electrical and plumbing', 10], ['Flooring and tiles', 10], ['Painting and finishing', 10]];
const TABLES = ['sites', 'site_money', 'quotes', 'materials', 'vendors', 'contracts', 'purchases', 'deliveries', 'funds', 'payments', 'reminders', 'files', 'daily', 'sends', 'enquiries', 'profiles'];
const FOLDERS = ['Material bills', 'Customer bills', 'Site plans', 'Site photos', 'Customer images', 'Other documents', 'Owner documents'];
const PRIVATE = 'Owner documents';

/* ---------- storage: everything is saved on this phone first, then synced to Google ---------- */
const cfg = window.SITE_CONFIG || {};
let LINK = cfg.sync || '', LIVE = !!LINK; // LIVE: connected to a Google Sheet
const KEY = 'site-expenses-v1';
// Default logins for the trial only. The live app never has a built-in password.
const TRIAL = { owner: ['owner123', 'me'], engineer: ['engineer123', 'eng'] };
const who = { get: () => { try { return localStorage.getItem(KEY + '-user'); } catch { return who.id; } }, set: (x) => { who.id = x; try { x ? localStorage.setItem(KEY + '-user', x) : localStorage.removeItem(KEY + '-user'); } catch {} } };
let ST = null, D = {}, ME = null, SES = null, oldKey = null;

function sample() {
  const id = {}; const n = (k) => id[k] ||= uid();
  const M = [['cement', 'OPC 53 cement', 'bag'], ['steel', 'TMT steel', 'kg'], ['msand', 'M-sand', 'tonne'], ['brick', 'Red bricks', 'piece'], ['wire', 'Copper wire', 'box']];
  const V = [['depot', 'Cement Depot'], ['yard', 'Steel Yard'], ['sand', 'Sand and Aggregate Supply'], ['works', 'Brick Works'], ['elec', 'Electrical Store']];
  const s = n('res'), p = (m, v, c, q, rate, d, status = 'approved') => ({ id: uid(), site: s, material: n(m), vendor: n(v), contract: c && n(c), qty: q, rate, date: day(d), note: '', photo: null, status, owner_note: '', created_by: 'me' });
  return {
    sites: [{ id: s, name: 'Residence, G+2', address: '', customer: '', mobile: '', start: day(-140), finish: day(180) }, { id: n('shop'), name: 'Shop building', address: '', customer: '', mobile: '', start: day(-60), finish: day(200) }],
    site_money: [{ id: s, contract_value: 10000000, budget: 8500000 }, { id: n('shop'), contract_value: 4500000, budget: 3800000 }],
    quotes: [{ id: s, base: 8000000, split: 'percent', stages: USUAL.map(([n, v], i) => ({ n, v, done: i < 2 ? day(-70 + i * 30) : null, plan: i === 2 ? day(12) : null })), extras: [{ n: 'Interior', v: 150000 }, { n: 'Compound wall', v: 50000 }], extra: 200000, cont: 3, cont_in: '%', disc: 50000, disc_in: '₹', gst: 18 }],
    materials: M.map(([k, name, unit]) => ({ id: n(k), name, unit })),
    vendors: V.map(([k, name]) => ({ id: n(k), name, mobile: '' })),
    contracts: [['c1', 'cement', 'depot', 3000, 390], ['c2', 'steel', 'yard', 30000, 62], ['c3', 'msand', 'sand', 300, 1450], ['c4', 'brick', 'works', 70000, 9]].map(([k, m, v, qty, rate]) => ({ id: n(k), site: s, material: n(m), vendor: n(v), qty, rate, start: day(-120), until: day(180), terms: 'Pay within 15 days' })),
    purchases: [p('cement', 'depot', 'c1', 300, 390, -4), p('steel', 'yard', 'c2', 2000, 62, -7), p('msand', 'sand', 'c3', 40, 1450, -10), p('brick', 'works', 'c4', 8000, 9, -12), p('wire', 'elec', null, 20, 1700, -1, 'waiting')],
    deliveries: [['msand', 'sand', 'c3', 20, -2], ['steel', 'yard', 'c2', 1000, 1], ['brick', 'works', 'c4', 4000, 3], ['cement', 'depot', 'c1', 200, 5]].map(([m, v, c, qty, d]) => ({ id: uid(), site: s, material: n(m), vendor: n(v), contract: n(c), qty, due: day(d), delivered_on: null, note: '' })),
    funds: [[2000000, -130, 'Advance', 'Bank transfer'], [1500000, -80, 'Foundation complete', 'Bank transfer']].map(([amount, d, stage, mode]) => ({ id: uid(), site: s, amount, date: day(d), stage, mode, ref: '' })),
    payments: [[n('sand'), 58000, -8, 'Bank transfer', ''], [n('works'), 72000, -9, 'Bank transfer', ''], [n('yard'), 60000, -3, 'UPI', ''], [null, 240000, -5, 'Cash', 'Labour']].map(([vendor, amount, d, mode, payee]) => ({ id: uid(), site: s, vendor, payee, amount, date: day(d), mode, ref: '' })),
    enquiries: [['Sample enquiry 1', 'Residential construction', 'Vadavalli', '₹25 to 50 lakh', 'new', 0], ['Sample enquiry 2', 'Turnkey construction', 'Saravanampatti', '₹50 lakh to ₹1 crore', 'contacted', -3], ['Sample enquiry 3', 'Residential construction', 'Kovaipudur', '₹25 to 50 lakh', 'won', -20], ['Sample enquiry 4', 'Renovation or extension', 'Peelamedu', 'Below ₹25 lakh', 'rejected', -34]].map(([name, type, location, budget, status, d]) => ({ id: uid(), date: day(d), time: '10:30', name, phone: '', email: '', type, location, budget, details: '', source: 'Website contact form', status, note: '' })),
    profiles: [{ id: 'me', name: 'Owner', role: 'owner' }, { id: 'eng', name: 'Site engineer', role: 'engineer' }]
  };
}
const NEED = 'The app needs an update. Please contact the admin.';
let LASTERR = '';
const explain = (e) => {
  const m = e?.message || String(e); LASTERR = (e?.name && e.name !== 'Error' ? e.name + ': ' : '') + m;
  if (e?.code === 'error' || ['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'InvalidStateError', 'DataError'].includes(e?.name) && !/fetch|network|load failed/i.test(m)) { console.error(e); return NEED; }
  if (e?.name === 'QuotaExceededError') return 'This phone is out of storage. Free some space and try again.';
  if (e?.name === 'AbortError' || /fetch|network|load failed/i.test(m)) return navigator.onLine ? 'The Google Sheet could not be reached. Check the internet connection and try again.' : 'There is no internet connection.';
  return m;
};
// A small database in the browser. "kv" holds entries, "blobs" holds photos and files.
const idb = (() => {
  let open; const mem = { kv: new Map(), blobs: new Map() };
  const get = () => open ||= new Promise((ok) => { try { const q = indexedDB.open('site-expenses', 1); q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('blobs'); }; q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); } catch { ok(null); } });
  const act = async (store, mode, f, alt) => { const d = await get(); if (!d) return alt(mem[store]); return new Promise((ok, no) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error('This phone could not save the entry.')); }); };
  return { get: (s, k) => act(s, 'readonly', (o) => o.get(k), (m) => m.get(k)), put: (s, k, v) => act(s, 'readwrite', (o) => o.put(v, k), (m) => { m.set(k, v); }), del: (s, k) => act(s, 'readwrite', (o) => o.delete(k), (m) => { m.delete(k); }), keys: (s) => act(s, 'readonly', (o) => o.getAllKeys(), (m) => [...m.keys()]) };
})();
const space = () => LIVE ? 'g:' + SES.link + ':' + SES.me.id : 'trial';
const blank = () => ({ D: Object.fromEntries(TABLES.map((t) => [t, []])), OUT: {}, ISS: [], since: 0, last: null });
const use = (n) => { ST = n; D = n.D; };
// Several tabs can be open at once. Each change is added to the newest saved copy, never written over it.
const only1 = (name, opt, f) => { let went = false; const go = (l) => { went = true; return f(l); }; try { if (navigator.locks) return navigator.locks.request('site-expenses-' + name, opt, go).catch((e) => { if (went) throw e; return f(true); }); } catch {} return f(true); };
let tabs = null; try { tabs = new BroadcastChannel('site-expenses'); } catch {}
const tell = (m) => { try { tabs?.postMessage(m); } catch {} };
function merge(base, next, cur) {
  const newer = (k) => cur.OUT[k] && cur.OUT[k].op !== base.OUT[k]?.op; // another tab changed this entry meanwhile
  const D2 = {}; for (const t of TABLES) {
    const b = new Map((base.D[t] || []).map((x) => [x.id, x])), n = new Map((next.D[t] || []).map((x) => [x.id, x])), c = new Map((cur.D[t] || []).map((x) => [x.id, x]));
    for (const [id, x] of n) if (b.get(id) !== x && (!newer(t + ':' + id) || next.OUT[t + ':' + id] !== base.OUT[t + ':' + id])) c.set(id, x);
    for (const id of b.keys()) if (!n.has(id) && !newer(t + ':' + id)) c.delete(id);
    D2[t] = [...c.values()];
  }
  const OUT = { ...cur.OUT }; for (const k in next.OUT) if (next.OUT[k] !== base.OUT[k]) OUT[k] = next.OUT[k]; for (const k in base.OUT) if (!next.OUT[k] && !newer(k)) delete OUT[k];
  const I = new Map(cur.ISS.map((x) => [x.k, x])), had = new Set(base.ISS.map((x) => x.k)), has = new Set(next.ISS.map((x) => x.k)); for (const x of next.ISS) if (!had.has(x.k)) I.set(x.k, x); for (const k of had) if (!has.has(k)) I.delete(k);
  return { D: D2, OUT, ISS: [...I.values()], since: next.since !== base.since ? next.since : cur.since, last: next.last !== base.last ? next.last : cur.last, v: next.v, see: next.see, as: next.as };
}
// Show the change at once, and take it back if the phone could not store it.
let saving = 0;
async function commit(n) {
  const base = ST, key = 'st:' + space(); n.v = uid(); use(n); saving++;
  try {
    const m = await only1('store', {}, async () => { const cur = await idb.get('kv', key), x = cur && cur.v !== base.v ? merge(base, n, cur) : n; await idb.put('kv', key, x); return x; });
    saving--; if (!saving) use(m); tell(key);
  } catch (e) { saving--; if (ST === n) use(base); throw e; }
}
async function refresh() { if (!ST || saving) return; const x = await idb.get('kv', 'st:' + space()); if (!x || saving || x.v === ST.v) return; for (const t of TABLES) x.D[t] ||= []; use(x); if (!F && !S && !busy && ME) render(); else paintSync(); }
if (tabs) tabs.onmessage = (e) => { if (e.data === 'session') location.reload(); else if (ST && ME && e.data === 'st:' + space()) refresh(); };
const REF = { site: 'sites', material: 'materials', vendor: 'vendors', contract: 'contracts' };
const bare = (x) => Object.fromEntries(Object.entries(x).filter(([k]) => k[0] !== '_'));
const queue = (t, id, row) => { if (!LIVE) return ST.OUT; const k = t + ':' + id, was = ST.OUT[k]; return { ...ST.OUT, [k]: { t, id, op: uid(), base: was ? was.base : by(t, id)?._rev || 0, ...(row ? { row: bare(row) } : { del: true }) } }; };
const Store = {
  async load() {
    const key = 'st:' + space(); let n = await idb.get('kv', key);
    if (!n && !LIVE) await only1('store', {}, async () => { n = await idb.get('kv', key); if (n) return; n = blank(); let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch {} n.D = d && d.sites ? d : sample(); n.v = uid(); await idb.put('kv', key, n); }); // entries from the first trial version are kept
    n ||= blank(); if (['enquiries', 'quotes', 'reminders', 'sends', 'daily'].some((t) => !n.D[t]) || n.see !== 1) n.since = 0; n.see = 1; /* first run with new lists: fetch everything once */ const as = ME ? areaOf(ME) : ''; if (LIVE && n.as !== as) { if (n.as && (ME.role === 'customer' || n.as.startsWith('customer'))) { n.D = blank().D; n.OUT = {}; } if (n.as) n.since = 0; n.as = as; } for (const t of TABLES) n.D[t] ||= []; use(n);
  },
  async put(t, row) { const OUT = queue(t, row.id, row); await commit({ ...ST, OUT, D: { ...D, [t]: D[t].filter((x) => x.id !== row.id).concat({ ...row, _rev: by(t, row.id)?._rev || 0 }) } }); later(); },
  async del(t, id) {
    if (TABLES.some((k) => D[k].some((x) => Object.keys(REF).some((c) => REF[c] === t && x[c] === id)))) throw new Error('This is used in other entries, so it cannot be deleted.');
    const x = by(t, id), OUT = t === 'files' && x._local ? ST.OUT : queue(t, id), d = { ...D, [t]: D[t].filter((y) => y.id !== id) };
    if (t === 'sites') { d.site_money = D.site_money.filter((y) => y.id !== id); delete OUT['site_money:' + id]; d.quotes = D.quotes.filter((y) => y.id !== id); delete OUT['quotes:' + id]; }
    await commit({ ...ST, OUT, D: d }); if (t === 'files') await idb.del('blobs', id); later();
  },
  async addFile(site, folder, blob, name, vendor = null) {
    const id = uid(); await idb.put('blobs', id, blob);
    await commit({ ...ST, D: { ...D, files: D.files.concat({ id, site, vendor, folder, name, type: blob.type, size: blob.size, date: today(), created_by: ME.id, by: ME.name, _rev: 0, _local: LIVE }) } });
    later(); return id;
  },
  has: (id) => idb.get('blobs', id),
  async file(id) { let b = await idb.get('blobs', id); if (!b && LIVE) { const a = await api({ action: 'file', id }); b = new Blob([Uint8Array.from(atob(a.data), (c) => c.charCodeAt(0))], { type: a.type }); await idb.put('blobs', id, b).catch(() => {}); } if (!b) throw new Error('This file is not on this phone.'); return b; }
};

/* ---------- Google: login and sync ---------- */
async function api(q, wait = 120000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), wait);
  try {
    // Sent as plain text on purpose: Google Apps Script cannot answer the browser's extra check for JSON.
    const a = await fetch(LINK, { method: 'POST', body: JSON.stringify({ token: SES?.token, ...q }), signal: c.signal }), s = await a.text(); let o;
    try { o = JSON.parse(s); } catch { throw Object.assign(new Error('Google did not answer correctly'), { code: 'error' }); }
    if (!o.ok) throw Object.assign(new Error(o.message), { code: o.code }); return o;
  } finally { clearTimeout(t); }
}
async function keyOf(username, password) {
  if (!crypto.subtle) throw new Error('Open the app with its https address to log in.');
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(password), 'PBKDF2', false, ['deriveBits']);
  return [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('site-expenses:' + username.trim().toLowerCase()), iterations: 200000 }, k, 256))].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const saveSession = (s) => { const t = SES?.token; SES = s; if (!s || s.token !== t) watchPhone(); return s ? idb.put('kv', 'session', s) : Promise.all([idb.del('kv', 'session'), idb.del('kv', 'lock')]); };
// Phone notifications come from the LPK Android app, which asks Google about once an hour, also when it is closed.
let WATCH = false;
function watchPhone() { const n = window.LPKApp; if (!n?.watch) return; try { if (WATCH && LIVE && SES && !SES.must) n.watch(LINK, SES.token); else n.unwatch(); } catch {} }
/* App lock: a PIN, or the phone's own fingerprint or screen lock in the LPK Android app. It hides the screen; the login itself stays. */
let LOCK = null, LOCKED = false, away = 0, lockErr = '';
const pinKey = (pin) => keyOf('lock:' + (SES?.me?.id || ME?.id || ''), pin);
const canPhoneLock = () => { try { return !!window.LPKApp?.canLock?.(); } catch { return false; } };
function askPhone() { try { window.LPKApp.unlock(); } catch { lockErr = 'The phone lock did not open. Log in again.'; render(); } }
window.lpkUnlocked = (ok) => { if (!LOCKED) return; if (ok) { LOCKED = false; lockErr = ''; away = 0; render(); } else { lockErr = 'Not unlocked. Try again.'; render(); } };
async function tryPin(pin) {
  const now = Date.now(); if (LOCK.until > now) { lockErr = `Too many wrong tries. Wait ${Math.ceil((LOCK.until - now) / 1000)} seconds.`; return render(); }
  if (await pinKey(pin) === LOCK.h) { LOCK = { ...LOCK, bad: 0, until: 0 }; await idb.put('kv', 'lock', LOCK); LOCKED = false; lockErr = ''; return render(); }
  const bad = (LOCK.bad || 0) + 1; LOCK = { ...LOCK, bad, until: bad >= 5 ? now + 60000 : 0 }; await idb.put('kv', 'lock', LOCK); lockErr = bad >= 5 ? 'Too many wrong tries. Wait 60 seconds.' : 'Wrong PIN.'; render(); $('#pin')?.focus();
}
document.addEventListener('visibilitychange', () => { if (!LOCK) return; if (document.hidden) { if (!LOCKED) away = Date.now(); } else if (!LOCKED && away && Date.now() - away > 120000) { LOCKED = true; lockErr = ''; render(); if (LOCK.k === 'phone') askPhone(); } });
let syncing = false, syncErr = '', lt, UP = null, pause = 15000;
const setFile = (id, o) => commit({ ...ST, D: { ...D, files: D.files.map((x) => x.id === id ? { ...x, ...o } : x) } });
const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const later = () => { if (LIVE) { clearTimeout(lt); lt = setTimeout(() => sync(), 1500); paintSync(); } };
const waiting = () => Object.keys(ST?.OUT || {}).length + (D.files || []).filter((x) => x._local).length;
const mapIds = (o, from, to) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, REF[k] && v === from ? to : v]));
async function round() {
  const rank = (o) => (o.del ? 100 - TABLES.indexOf(o.t) : TABLES.indexOf(o.t));
  const ops = Object.values(ST.OUT).sort((a, b) => rank(a) - rank(b)).slice(0, 300), since = ME?.role === 'customer' ? 0 : ST.since; // a customer's small list always comes whole, so nothing that was hidden stays on the phone
  const a = await api({ action: 'sync', ops, since });
  const OUT = { ...ST.OUT }, ISS = [...ST.ISS]; let d = { ...D };
  const putRow = (t, x) => { d[t] = d[t].filter((y) => y.id !== x.id).concat(x); }, drop = (t, id) => { d[t] = d[t].filter((y) => y.id !== id); };
  a.results.forEach((q, i) => {
    const sent = ops[i], k = sent.t + ':' + sent.id, now = OUT[k];
    if (q.remap) { delete OUT[k]; drop(sent.t, sent.id); for (const t of TABLES) d[t] = d[t].map((x) => mapIds(x, sent.id, q.remap)); for (const j in OUT) if (OUT[j].row) OUT[j] = { ...OUT[j], row: mapIds(OUT[j].row, sent.id, q.remap) }; if (F) F.v = mapIds(F.v, sent.id, q.remap); }
    else if (q.ok) { if (now?.op === sent.op) delete OUT[k]; else if (now) OUT[k] = { ...now, base: q.rev || 0 }; const x = d[sent.t].find((y) => y.id === sent.id); if (x && q.rev) putRow(sent.t, { ...x, _rev: q.rev }); }
    else { const theirs = q.conflict || q.theirs || null; delete OUT[k]; ISS.push({ k: uid(), t: sent.t, id: sent.id, mine: now || sent, theirs, name: label(sent.t, sent.row || theirs || {}), msg: q.conflict ? 'Someone else changed this entry before yours arrived.' : q.error }); if (theirs) putRow(sent.t, theirs); else drop(sent.t, sent.id); }
  });
  for (const t of Object.keys(T_ALL)) { if (!since) d[t] = d[t].filter((x) => OUT[t + ':' + x.id] || x._local); for (const x of a.rows[t] || []) if (!OUT[t + ':' + x.id]) putRow(t, x); }
  for (const g of a.gone) if (d[g.t] && !OUT[g.t + ':' + g.id]) drop(g.t, g.id);
  d.profiles = a.profiles;
  // Rows deleted by hand in the Google Sheet are not reported one by one. When the numbers differ, fetch everything again.
  const off = since && a.count && Object.keys(a.count).some((t) => d[t] && d[t].filter((x) => x._rev && !x._local).length !== a.count[t] + Object.values(OUT).filter((o) => o.t === t && o.row && o.base && !d[t].some((x) => x.id === o.id)).length - Object.values(OUT).filter((o) => o.t === t && o.del && o.base).length);
  const changed = areaOf(SES.me) !== areaOf(a.me) && a.me.role !== 'customer'; ME = a.me; await saveSession({ ...SES, me: a.me });
  await commit({ ...ST, D: d, OUT, ISS, since: changed || off ? 0 : a.rev });
  if (changed || off) return round();
  if (Object.values(ST.OUT).some((o) => !ops.some((x) => x.op === o.op))) return round();
}
const T_ALL = Object.fromEntries(TABLES.filter((t) => t !== 'profiles').map((t) => [t, 1]));
const label = (t, x) => t === 'daily' ? 'Daily report: ' + nm('sites', x.site) : t === 'sends' ? 'WhatsApp history: ' + x.who : t === 'reminders' ? 'Reminder' + (x.note ? ': ' + x.note : '') : t === 'enquiries' ? 'Enquiry: ' + x.name : t === 'purchases' ? `Purchase: ${nm('materials', x.material)}, ${rs(amt(x))}` : t === 'payments' || t === 'funds' ? `${t === 'funds' ? 'Money received' : 'Payment'}: ${rs(x.amount)}` : x.material ? `${t === 'contracts' ? 'Contract' : 'Delivery'}: ${nm('materials', x.material)}` : t === 'quotes' ? 'Site estimate: ' + nm('sites', x.id) : t === 'site_money' ? 'Site budget: ' + nm('sites', x.id) : x.name || 'Entry';
async function sync(manual) {
  if (syncing || !LIVE || !SES || SES.must) return;
  await only1('sync', { ifAvailable: true }, async (l) => { if (!l) { if (manual) toast('Already syncing in another tab'); return; } await refresh(); await syncNow(manual); });
}
async function syncNow(manual) {
  if (syncing || !LIVE || !SES || SES.must) return;
  if (!navigator.onLine) { syncErr = ''; paintSync(); if (manual) toast('No internet. Your entries are safe on this phone.'); return; }
  syncing = true; syncErr = ''; paintSync(); const me = SES;
  try {
    await round(); let sent = 0;
    const list = D.files.filter((x) => x._local && !x._err && (!x.site || by('sites', x.site))); let net = null;
    for (const [i, f] of list.entries()) {
      if (!by('files', f.id)?._local) continue; // deleted meanwhile
      UP = { id: f.id, i: i + 1, of: list.length }; paintSync();
      const b = await idb.get('blobs', f.id);
      if (!b) { await setFile(f.id, { _err: 'This file is no longer on this phone. Delete it and add it again.' }); continue; }
      for (let go = 0; ; go++) {
        try {
          const data = await new Promise((ok, no) => { const q = new FileReader(); q.onload = () => ok(q.result.split(',')[1]); q.onerror = () => no(Object.assign(new Error('This phone could not read the file. Delete it and add it again.'), { code: 'bad' })); q.readAsDataURL(b); });
          const { row } = await api({ action: 'upload', op: f.id, row: bare(f), data }, 300000); sent++;
          await commit({ ...ST, D: { ...D, files: D.files.some((x) => x.id === f.id) ? D.files.filter((x) => x.id !== f.id).concat(row) : D.files } }); break;
        } catch (e) {
          if (e.code === 'login') throw e;
          // Until the Google script is updated it accepts only files that belong to one site.
          if (e.code === 'bad' && !f.site && /missing/.test(e.message)) { f.site = D.purchases.find((p) => p.vendor === f.vendor)?.site || D.sites[0]?.id || null; if (f.site) { await setFile(f.id, { site: f.site }); continue; } }
          if (e.code === 'bad' || e.code === 'no') { await setFile(f.id, { _err: explain(e) }); break; }
          if (go < 2 && navigator.onLine) { await nap(e.code === 'busy' ? 6000 : 2500); continue; }
          net = e; break; // stays in the queue
        }
      }
      if (net && !navigator.onLine) break;
    }
    UP = null; if (net) throw net;
    if (sent) await round();
    await commit({ ...ST, last: Date.now() }); pause = 15000;
    if (manual) toast(ST.ISS.length ? 'Synced. Some entries need your answer.' : 'Synced with Google');
  } catch (e) { if (SES === me || SES) { syncErr = explain(e); if (e.code === 'login') await saveSession({ ...SES, expired: true }); if (manual) toast(syncErr); } }
  syncing = false; UP = null; if (!SES) return;
  if (!SES.expired && navigator.onLine && (Object.keys(ST.OUT).length || D.files.some((x) => x._local && !x._err))) { clearTimeout(lt); lt = setTimeout(() => sync(), pause); pause = Math.min(pause * 2, 300000); }
  if (!F && !S && !busy) render(); else paintSync();
}
const upText = () => UP ? `Uploading ${UP.i} of ${UP.of}` : '';
const syncText = () => UP ? upText() : syncing ? 'Syncing' + (waiting() ? `, ${waiting()} to send` : '') : SES?.expired ? 'Log in again to sync' : syncErr ? 'Not synced. Tap for details' : ST.ISS.length ? `${ST.ISS.length} need your answer` : !navigator.onLine ? `Offline${waiting() ? `, ${waiting()} to send` : ''}` : waiting() ? `${waiting()} to send` : ST.last ? 'Synced ' + new Date(ST.last).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : 'Not synced yet';
// Only shown once a Google Sheet is connected. In the trial, "Connect Google Sheet" is on the login and More screens.
const strip = () => LIVE && h`<div class="trial row ${waiting() || syncErr || SES?.expired || ST.ISS.length ? 'hot' : ''}" style="align-items:center"><button class="lk" data-a="go" data-to="sync" data-p="{}" id="synct">${syncText()}</button><button class="b sm s" style="width:auto;min-height:44px" data-a="sync" id="syncb" ${syncing ? 'disabled' : ''}>Sync</button></div>`;
const fileState = (x) => !LIVE || !x._local ? '' : UP?.id === x.id ? 'Uploading' : x._err ? 'Not sent' : navigator.onLine ? 'Waiting' : 'Saved, no internet';
const badge = (x) => { const t = fileState(x); return h`<span class="fs ${t === 'Uploading' ? 'on' : t === 'Not sent' ? 'no' : ''}" data-fs="${x.id}" ${t ? '' : 'hidden'}>${t}</span>`; };
const upCard = () => { const l = D.files.filter((x) => x._local), bad = l.filter((x) => x._err).length; return h`<div class="card up" id="upc" ${LIVE && l.length ? '' : 'hidden'}><b>${UP ? upText() : bad === l.length ? `${bad} not sent` : `${l.length - bad} waiting to upload`}</b><p class="mut">${bad && !UP ? 'Open the file to see why, or press Sync.' : 'Saved on this phone. You can keep working.'}</p>${UP && h`<div class="ind"><i></i></div>`}</div>`; };
const paintSync = () => { for (const e of document.querySelectorAll('[data-fs]')) { const x = by('files', e.dataset.fs); if (x) e.outerHTML = out(badge(x)); } if ($('#upc')) $('#upc').outerHTML = out(upCard()); if ($('#synct')) { $('#synct').closest('.trial').classList.toggle('hot', !!(waiting() || syncErr || SES?.expired || ST.ISS.length)); $('#synct').textContent = syncText(); $('#syncb').disabled = syncing; } };

/* ---------- data questions ---------- */
const by = (t, id) => (D[t] || []).find((x) => x.id === id);
const nm = (t, id) => by(t, id)?.name || 'Not named';
const at = (t, site) => D[t].filter((x) => x.site === site);
const newest = (l, k = 'date') => [...l].sort((a, b) => (b[k] || '').localeCompare(a[k] || ''));
const plain = (p) => r2(num(p.qty) * num(p.rate)), taxOn = (p) => r2(plain(p) * num(p.gst) / 100);
const amt = (p) => r2(plain(p) + taxOn(p)); // what is paid: with GST when the bill includes it
// Usual GST by material. It only fills the box: the rate on the bill can always be typed.
const GST = [
  ['Ready-mix concrete', '3824', 18, /\brmc\b|ready.?mix/i], ['Sand-lime bricks', '6810', 5, /sand.?lime/i], ['Concrete blocks, pavers and precast', '6810', 18, /paver|precast|cover block|(concrete|cement|hollow|solid) (block|brick)/i],
  ['Fly ash bricks and blocks', '6815', 12, /fly.?ash|\baac\b/i], ['Red clay bricks', '6904', 12, /brick/i], ['Cement (OPC, PPC, PSC)', '2523', 18, /cement|\b[op]pc\b|\bpsc\b/i], ['Steel and TMT bars', '7214', 18, /steel|\btmt\b|rebar/i],
  ['Sand and M-sand', '2505', 5, /sand\b/i], ['Aggregates, gravel and quarry dust', '2517', 5, /aggregate|gravel|jelly|quarry|crushed|\bdust\b/i], ['Marble, granite and worked stone', '6802', 18, /marble|granite|\bstone/i],
  ['Paint, varnish and putty', '3208', 18, /paint|varnish|putty|primer/i], ['Plastic pipes and fittings', '3917', 18, /pipe|pvc|fitting/i], ['Sanitaryware', '6910', 18, /sanitary|closet|wash.?basin/i], ['Glass', '7005', 18, /glass/i], ['Wood, boards, doors and windows', '4418', 18, /wood|teak|ply|board|door|window/i]
];
const taxOf = (id) => { const m = by('materials', id) || {}, g = GST.find((x) => x[3].test(m.name || '')); return { hsn: m.hsn || g?.[1] || '', gst: m.gst ?? g?.[2] ?? 18 }; };
// Site estimate: work value split into stages, then additional cost, contingency, discount and GST.
const stageAmt = (q, s) => r2(q.split === 'percent' ? num(q.base) * num(s.v) / 100 : num(s.v));
const extrasOf = (q) => q.extras?.length ? q.extras : num(q.extra) ? [{ n: 'Additional cost', v: num(q.extra) }] : [];
const quoteSum = (q) => { const base = num(q.base), extra = r2(sum(extrasOf(q), (x) => num(x.v))), cont = r2(q.cont_in === '%' ? base * num(q.cont) / 100 : num(q.cont)), disc = r2(q.disc_in === '%' ? (base + extra + cont) * num(q.disc) / 100 : num(q.disc)), net = r2(base + extra + cont - disc), gst = r2(net * num(q.gst) / 100); return { base, extra, cont, disc, net, gst, total: r2(net + gst) }; };
const quoteOf = (id) => { const q = by('quotes', id); return q && num(q.base) > 0 ? q : null; };
const contractOf = (id) => { const q = quoteOf(id); return q ? quoteSum(q).total : num(by('site_money', id)?.contract_value); };
const budgetOf = (id) => { const q = quoteOf(id); return q ? num(q.base) : num(by('site_money', id)?.budget); };
// Orange: more spent than the site budget. Red: more spent than the whole estimate (with additional costs and GST).
const spendOf = (id) => { const u = totals(id).spent, b = budgetOf(id), e = contractOf(id) || b, tone = e > 0 && u > e ? 'over' : b > 0 && u > b ? 'near' : ''; return { u, b, e, tone, pc: b > 0 ? Math.round(u / b * 100) : 0, note: tone === 'over' ? `Over the estimate by ${rs(u - e)}` : tone ? `Over the budget by ${rs(u - b)}, within the estimate` : '' }; };
const toneText = { over: 'warn', near: 'amb' };
const quoteLines = (q) => { const t = quoteSum(q); return [['Work value', t.base], ...extrasOf(q).filter((x) => num(x.v)).map((x) => [x.n || 'Additional cost', num(x.v)]), t.cont && [`Contingency${q.cont_in === '%' ? ` (${num(q.cont)}%)` : ''}`, t.cont], t.disc && [`Discount${q.disc_in === '%' ? ` (${num(q.disc)}%)` : ''}`, -t.disc], t.gst && ['Before GST', t.net], t.gst && [`GST (${num(q.gst)}%)`, t.gst]].filter(Boolean); };
// What is still unpaid on a bill: payments made for that bill first, then the vendor's other payments, oldest bill first.
const unpaid = (site, vendor) => {
  const l = newest(D.purchases.filter((x) => x.site === site && x.vendor === vendor && x.status === 'approved')).reverse(), m = new Map(l.map((x) => [x.id, amt(x)])); let pool = 0;
  for (const y of D.payments) if (y.site === site && y.vendor === vendor) { const a = num(y.amount), t = Math.min(a, m.get(y.purchase) || 0); if (t) m.set(y.purchase, r2(m.get(y.purchase) - t)); pool += a - t; }
  for (const x of l) { const t = Math.min(pool, m.get(x.id)); m.set(x.id, r2(m.get(x.id) - t)); pool -= t; }
  return m;
};
// Which payments paid which bill, in the same order as unpaid(): payments made for the bill, then the vendor's other payments, oldest first.
function payParts(site, vendor) {
  const l = newest(D.purchases.filter((x) => x.site === site && x.vendor === vendor && x.status === 'approved')).reverse(), m = new Map(l.map((x) => [x.id, { left: amt(x), by: [] }])), pool = [];
  for (const y of newest(D.payments.filter((q) => q.site === site && q.vendor === vendor)).reverse()) { const b = m.get(y.purchase), t = b ? Math.min(num(y.amount), b.left) : 0; if (t > 0) { b.left = r2(b.left - t); b.by.push({ y, a: t }); } if (num(y.amount) - t > 0) pool.push({ y, a: r2(num(y.amount) - t) }); }
  for (const x of l) { const b = m.get(x.id); for (const q of pool) { if (b.left <= 0) break; const t = Math.min(q.a, b.left); if (t > 0) { q.a = r2(q.a - t); b.left = r2(b.left - t); b.by.push({ y: q.y, a: t }); } } }
  return m;
}
const shipText = (p) => { const x = shipOf(p.id); return !x ? 'Not tracked' : x.delivered_on ? 'Delivered ' + dt(x.delivered_on) : gap(x.due) < 0 ? 'Not delivered, was expected ' + dt(x.due) : 'Not delivered, expected ' + dt(x.due); };
const shipCount = (l) => { const x = l.map((p) => shipOf(p.id)), got = x.filter((y) => y?.delivered_on).length, no = x.filter((y) => y && !y.delivered_on).length, un = x.filter((y) => !y).length; return [`${got} delivered`, `${no} yet to deliver`, un && `${un} not tracked`].filter(Boolean).join(', '); };
const leftOn = (p) => unpaid(p.site, p.vendor).get(p.id) ?? amt(p);
const payText = (p) => { const l = leftOn(p); return l <= 0 ? 'Paid' : l < amt(p) ? rs(l) + ' left to pay' : 'Not paid yet'; };
const shipOf = (id) => D.deliveries.find((x) => x.purchase === id);
// Money still to pay, by vendor over all sites
const owing = () => D.vendors.map((v) => ({ v, l: D.sites.map((s) => ({ s, d: dues(s.id).find((x) => x.v.id === v.id)?.due || 0 })).filter((x) => x.d > 0) })).filter((x) => x.l.length).map((x) => ({ ...x, d: r2(sum(x.l, (y) => y.d)) })).sort((a, b) => b.d - a.d);
// Where the work stands, and what the customer should pay so that the next stage can start
function stageOf(id) {
  const q = quoteOf(id); if (!q?.stages?.length) return null;
  const l = q.stages, i = l.findIndex((s) => !s.done), t = quoteSum(q), got = totals(id).got, upTo = (k) => r2(t.total * sum(l.slice(0, k + 1), (s) => stageAmt(q, s)) / t.base), now = i < 0 ? null : l[i], next = i < 0 ? null : l[i + 1] || null;
  return { q, l, i, now, next, total: t.total, got, ask: r2(Math.max(0, (next ? upTo(i + 1) : t.total) - got)), share: Math.round(sum(l.filter((s) => s.done), (s) => stageAmt(q, s)) / t.base * 100) };
}
const askLink = (id, a) => { const s = by('sites', id), g = stageOf(id), n = a ?? g?.ask ?? 0; return wa(s?.mobile, `Hello${s?.customer ? ' ' + s.customer : ''}, this is LPK Construction. ${g?.now ? `At ${s.name}, ${g.now.n} is in progress.${g.next ? ` The next stage is ${g.next.n}.` : ''} ` : `About ${s?.name}: `}Please pay ${rs(n)}${g?.next ? ' so that we can start it on time' : ''}.${g ? ` Paid so far: ${rs(g.got)} of ${rs(g.total)}.` : ''}`); };
const remBill = (x) => x.purchase ? D.purchases.filter((p) => p.bill === x.purchase && p.site === x.site) : [];
const remAmt = (x) => { const p = x.purchase && by('purchases', x.purchase), l = remBill(x); return p ? leftOn(p) : l.length ? r2(sum(l, leftOn)) : num(x.amount); };
const openRem = (site) => D.reminders.filter((x) => !x.done_on && (!site || x.site === site) && !(x.purchase && (by('purchases', x.purchase) || remBill(x).length) && remAmt(x) <= 0)).sort((a, b) => a.due.localeCompare(b.due));
const calLink = (x, t) => { const d = x.due.replace(/-/g, ''), [y, m, dd] = x.due.split('-').map(Number), e = iso(new Date(y, m - 1, dd + 1)).replace(/-/g, ''); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(t)}&dates=${d}/${e}&details=${encodeURIComponent(nm('sites', x.site) + (x.note ? '. ' + x.note : ''))}`; };
// The Indian financial year, April to March
const fyOf = (d) => { const [y, m] = d.split('-').map(Number); return m > 3 ? y : y - 1; }, fyName = (y) => `${y}-${String(y + 1).slice(2)}`;
const owner = () => ME?.role === 'owner';
const plural = (u, n) => num(n) === 1 ? u : (UNITS.find(([k]) => k === u) || [0, u])[1];
const qu = (q, mat) => qt(q) + ' ' + plural(by('materials', mat)?.unit || 'unit', q);
const used = (c, skip) => sum(D.purchases.filter((p) => p.contract === c.id && p.id !== skip && p.status !== 'returned'), (p) => num(p.qty));
const good = (site) => at('purchases', site).filter((p) => p.status === 'approved');
const totals = (site) => {
  const got = sum(at('funds', site), (x) => num(x.amount)), paid = sum(at('payments', site), (x) => num(x.amount));
  const bought = sum(good(site), amt), other = sum(at('payments', site).filter((x) => !x.vendor), (x) => num(x.amount));
  return { got, paid, hand: got - paid, spent: bought + other, bought };
};
const dues = (site) => D.vendors.map((v) => ({ v, due: r2(sum(good(site).filter((p) => p.vendor === v.id), amt) - sum(at('payments', site).filter((p) => p.vendor === v.id), (p) => num(p.amount))) })).filter((x) => x.due !== 0);
const pending = () => newest(D.purchases.filter((p) => p.status === 'waiting'));
const todo = (site) => D.deliveries.filter((x) => !x.delivered_on && (!site || x.site === site)).sort((a, b) => a.due.localeCompare(b.due));
const when = (d) => { const n = gap(d); return n < -1 ? -n + ' days late' : n === -1 ? '1 day late' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : sd(d); };
const digitsOf = (m) => { const d = (m || '').replace(/\D/g, '').replace(/^0+/, ''); return d.length === 10 ? '91' + d : d; };
const wa = (mobile, text) => { const d = digitsOf(mobile); return 'https://wa.me/' + d + '?text=' + encodeURIComponent(text); };

/* ---------- navigation ---------- */
let R = { n: 'sites' }, F = null, S = null, busy = false;
const push = (r, rep) => { try { history[rep ? 'replaceState' : 'pushState']({ r, d: rep ? history.state?.d || 0 : (history.state?.d || 0) + 1 }, ''); } catch {} };
const go = (n, p = {}, rep) => { R = { n, ...p }; F = null; S = null; push(R, rep); render(); scrollTo(0, 0); };
const back = () => { if (history.state?.d > 0) history.back(); else go('sites', {}, true); };
addEventListener('popstate', (e) => {
  if (DOC?.box.classList.contains('max')) { DOC.box.querySelector('.fu').click(); return push(R); }
  if (S) { S = null; push(R); return render(); }
  R = e.state?.r || { n: 'sites' }; F = null; render(); scrollTo(0, 0);
});
let tt; const toast = (m) => { $('#toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => { $('#toast').textContent = ''; }, 2600); };

/* ---------- pieces ---------- */
const ICONS = {
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  chat: 'M12 4a8 8 0 0 0-6.900 12L4 20l4.200-1.100A8 8 0 1 0 12 4zM9 11h6M9 14h4',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.500M10 20v-5h4v5', bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9.500 8h5M9.500 12h5', truck: 'M2.500 6h11v10h-11zM13.500 10h4l4 3.500V16h-8M7 19a1.800 1.800 0 1 0 0-3.600A1.800 1.800 0 0 0 7 19zM17.500 19a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600z',
  chart: 'M5 20V11M12 20V4M19 20v-6', more: 'M5 7h14M5 12h14M5 17h9', plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7', cart: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', photo: 'M4 7h4l1.500-2h5L16 7h4v12H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  paper: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5', rupee: 'M7 5h10M7 9.500h10M7 5h4a4.300 4.300 0 0 1 0 8.500H7L14.500 20', wallet: 'M4 7h14a2 2 0 0 1 2 2v9H6a2 2 0 0 1-2-2V7zM4 7l11-3v3M16.500 13.500h.01', people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-3.500 2.500-6 6-6s6 2.500 6 6M16 4.500a3.500 3.500 0 0 1 0 6M18 14.500c2 .8 3 2.800 3 5.500',
  folder: 'M3 6h6l2 2h10v11H3z', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500', site: 'M3 20h18M5 20V10l7-6 7 6v10M10 20v-6h4v6'
};
const ic = (k) => new Raw(`<svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="${ICONS[k]}"/></svg>`);
const tl = (k, c = '') => h`<span class="t ${c}">${ic(k)}</span>`;
const top = (t, sub, b = true, right) => h`<header class="top">${b && h`<button class="rd" data-a="back" aria-label="Back">${ic('back')}</button>`}<div><h1>${t}</h1>${sub && h`<p class="mut">${sub}</p>`}</div>${right}</header>`;
const fab = (k, label, to, p) => h`<button class="rd on" data-a="go" data-to="${to}" data-p="${JSON.stringify(p)}" aria-label="${label}">${ic(k)}</button>`;
const foot = (x) => h`<footer class="foot">${x}</footer>`;
const act = (t, a, id = '', cls = '') => h`<button class="b ${cls}" data-a="${a}" data-id="${id}">${t}</button>`;
const goBtn = (t, n, p, cls = '') => h`<button class="b ${cls}" data-a="go" data-to="${n}" data-p="${JSON.stringify(p || {})}">${t}</button>`;
const item = (a, b, c, d, cls, n, p, k, tone) => h`<button class="it ${k ? 'i' : ''}" data-a="go" data-to="${n}" data-p="${JSON.stringify(p)}">${k && tl(k, tone)}<span><span class="row"><b>${a}</b><b>${b}</b></span><span class="row mut"><span>${c}</span><span class="${cls}">${d}</span></span></span></button>`;
const tile = (k, tone, a, v, c, cls, n, p) => h`<button class="it" data-a="go" data-to="${n}" data-p="${JSON.stringify(p)}">${tl(k, tone)}<span class="x"><b>${a}</b><span class="v">${v}</span><span class="${cls || 'mut'}">${c}</span></span></button>`;
const chips = (key, l) => h`<div class="cs">${l.map(([k, t]) => h`<button data-a="chip" data-k="${key}" data-id="${k}" aria-pressed="${(R[key] ?? l[0][0]) === k}">${t}</button>`)}</div>`;
const list = (l, empty) => l.length ? h`<div class="card list">${l}</div>` : h`<p class="card mut">${empty}</p>`;
const bar = (p, over) => h`<div class="bar ${over === true ? 'over' : over || ''}"><i style="width:${Math.max(0, Math.min(100, p || 0))}%"></i></div>`;
const nav = () => { const n = pending().length, d = todo().filter((x) => gap(x.due) <= 0).length;
  return h`<nav class="nav" aria-label="Main">${[['sites', 'Sites', 'home'], ['bills', 'Bills', 'bill', n], ['reminders', 'Deliveries', 'truck', d], owner() && ['insights', 'Insights', 'chart'], ['more', 'More', 'more']].filter(Boolean).map(([k, t, i, c]) => h`<button data-a="go" data-to="${k}" data-p="{}" ${R.n === k ? h`aria-current="page"` : ''}><span class="o">${ic(i)}</span>${t}${c > 0 && h`<span class="n">${c}</span>`}</button>`)}</nav>`; };
const STAT = { waiting: ['Waiting', ''], approved: ['Approved', 'blue'], returned: ['Sent back', 'warn'] };
// Bill colours. Red: delivered, not paid. Blue: not paid, not delivered. Light green: paid, not delivered. Dark green: paid and delivered.
const billState = (p, left = leftOn(p)) => { const x = shipOf(p.id), got = !!x?.delivered_on, paid = left <= 0; return { k: paid ? got ? 'pd' : 'pn' : got ? 'ud' : 'un', paid, got, t: `${paid ? 'Paid' : left < amt(p) ? rs(left) + ' not paid' : 'Not paid'}, ${got ? 'delivered' : x ? 'not delivered' : 'delivery not tracked'}` }; };
const billItem = (p, showSite) => { const ok = p.status === 'approved', b = ok && billState(p), bg = b ? 'c-' + b.k : '';
  return h`<button class="it i bi" data-a="go" data-to="purchase" data-p="${JSON.stringify({ id: p.id })}"><span class="t ${bg}">${ic('bill')}</span><span><span class="row"><b>${nm('materials', p.material)}</b><b>${rs(amt(p))}</b></span><span class="mut" style="display:block">${nm('vendors', p.vendor)}, ${sd(p.date)}${showSite && h`<br>${nm('sites', p.site)}`}</span><span class="pay ${bg || (p.status === 'returned' ? 'c-re' : 'c-wa')}">${b ? b.t : STAT[p.status][0]}</span></span></button>`; };
const billRows = () => { const q = (R.q || '').trim().toLowerCase(), st = R.st || 'all'; const l = newest(D.purchases.filter((p) => (!R.id || p.site === R.id) && (st === 'all' || (st === 'unpaid' || st === 'paid' ? p.status === 'approved' && (leftOn(p) <= 0) === (st === 'paid') : p.status === st)) && (!q || [nm('materials', p.material), p.bill_no || '', nm('vendors', p.vendor), nm('sites', p.site), p.note].join(' ').toLowerCase().includes(q))));
  return h`${l.length > 0 && (q || st !== 'all') && h`<p class="mut">${l.length} ${l.length === 1 ? 'bill' : 'bills'}, ${rs(sum(l, amt))}</p>`}${list(l.slice(0, 150).map((p) => billItem(p, !R.id)), q ? 'No bills match your search.' : st === 'waiting' ? 'All bills are checked.' : st === 'unpaid' ? 'All bills are paid.' : st === 'paid' ? 'No bill is fully paid yet.' : 'No bills here yet.')}${l.length > 150 && h`<p class="mut">Showing the newest 150. Search to find older bills.</p>`}`; };
// Bills grouped by vendor: what is pending in total, over one site or all sites
const vendorBills = (vendor, site) => { const l = newest(D.purchases.filter((p) => p.vendor === vendor && p.status === 'approved' && (!site || p.site === site))).reverse().map((p) => ({ p, left: leftOn(p) })), open = l.filter((x) => x.left > 0), sites = D.sites.filter((s) => !site || s.id === site).map((s) => ({ s, d: dues(s.id).find((x) => x.v.id === vendor)?.due || 0 })).filter((x) => x.d > 0); return { l, open, sites, due: r2(sum(sites, (x) => x.d)), total: sum(l, (x) => amt(x.p)), got: open.some((x) => shipOf(x.p.id)?.delivered_on) }; };
const vendorDocs = (id) => { const own = new Set(D.purchases.filter((p) => p.vendor === id && p.photo).map((p) => p.photo)); return newest(D.files.filter((f) => f.vendor === id || own.has(f.id))); };
const docItem = (f) => item(f.name.replace(/\.[^.]*$/, ''), '', [f.site ? nm('sites', f.site) : 'All sites', sd(f.date)].join(', '), '', '', 'file', { id: f.id }, 'paper');
const vendorBillRows = () => { const q = (R.q || '').trim().toLowerCase(), l = D.vendors.filter((v) => !q || v.name.toLowerCase().includes(q)).map((v) => ({ v, b: vendorBills(v.id, R.id) })).filter((x) => x.b.l.length).sort((a, b) => b.b.due - a.b.due || b.b.total - a.b.total);
  return h`${l.length > 0 && h`<p class="mut row"><span>Pending to ${count(l.filter((x) => x.b.due > 0).length, 'vendor')}</span><b>${rs(sum(l, (x) => x.b.due))}</b></p>`}${list(l.map(({ v, b }) => { const k = b.due > 0 ? b.got ? 'ud' : 'un' : 'pd'; return h`<button class="it i" data-a="go" data-to="vbill" data-p="${JSON.stringify({ vendor: v.id, site: R.id || null })}"><span class="t c-${k}">${ic('wallet')}</span><span><span class="row"><b>${v.name}</b><b>${rs(b.due > 0 ? b.due : b.total)}</b></span><span class="mut" style="display:block">${b.due > 0 ? `${count(b.open.length, 'bill')} not paid, of ${b.l.length}` : count(b.l.length, 'bill')}</span><span class="pay c-${k}">${b.due > 0 ? 'Pending' : 'All paid'}</span></span></button>`; }), q ? 'No vendor matches your search.' : 'No approved bills yet.')}`; };
const billView = () => h`${D.sites.length > 0 && goBtn(h`${ic('plus')}Add vendor bill`, 'form', { f: 'multi', site: R.id || null }, 's')}<div class="seg"><button data-a="chip" data-k="by" data-id="bill" aria-pressed="${R.by !== 'vendor'}">By bill</button><button data-a="chip" data-k="by" data-id="vendor" aria-pressed="${R.by === 'vendor'}">By vendor</button></div>${R.by === 'vendor' ? h`<div class="se">${ic('search')}<input id="q" type="search" placeholder="Vendor name" aria-label="Search vendors" value="${R.q || ''}"></div><div id="results" style="display:flex;flex-direction:column;gap:12px">${vendorBillRows()}</div>` : billTools()}`;
const paidAllText = (l) => { const p = l[0]; return [`Hello ${nm('vendors', p.vendor)}, this is LPK Construction. We have paid ${rs(sum(l, (x) => num(x.amount)))} on ${dt(p.date)} by ${p.mode}${p.ref ? `, reference ${p.ref}` : ''}.`, ...(l.length > 1 ? l.map((x) => `${nm('sites', x.site)}: ${rs(x.amount)}`) : [`Site: ${nm('sites', p.site)}`]), `All your bills${l.length > 1 ? '' : ' for ' + nm('sites', p.site)} up to this date are paid. Please confirm.`].join('\n'); };
const billTools = () => h`<div class="se">${ic('search')}<input id="q" type="search" placeholder="Material, vendor or site" aria-label="Search bills" value="${R.q || ''}"></div>${chips('st', [['all', 'All'], ['unpaid', 'Not paid'], ['paid', 'Paid'], ['waiting', 'Waiting'], ['returned', 'Sent back']])}<div id="results" style="display:flex;flex-direction:column;gap:12px">${billRows()}</div>`;
// Money that left or was committed: approved purchases, plus labour and other payments.
const spends = (site) => [...D.purchases.filter((p) => p.status === 'approved').map((p) => ({ site: p.site, date: p.date, n: amt(p), k: nm('materials', p.material) })), ...D.payments.filter((p) => !p.vendor).map((p) => ({ site: p.site, date: p.date, n: num(p.amount), k: p.payee || 'Other' }))].filter((x) => !site || x.site === site);
const vendorRows = (site) => D.vendors.map((v) => { const p = D.purchases.filter((x) => x.vendor === v.id && x.status === 'approved' && (!site || x.site === site)), n = r2(sum(p, amt)), paid = r2(sum(D.payments.filter((x) => x.vendor === v.id && (!site || x.site === site)), (x) => num(x.amount))); return { v, p, n, paid, due: r2(n - paid) }; }).filter((x) => x.p.length || x.paid).sort((a, b) => b.n - a.n || b.paid - a.paid);
const groupBy = (l, key) => { const m = new Map(); for (const x of l) { const k = x[key], g = m.get(k) || { k, l: [], n: 0, q: 0, b: 0 }; g.l.push(x); g.n = r2(g.n + amt(x)); g.q = r2(g.q + num(x.qty)); g.b = r2(g.b + plain(x)); m.set(k, g); } return [...m.values()].sort((a, b) => b.n - a.n); };
const qtyOf = (q, m) => qu(q, m);
const count = (n, a) => `${n} ${a}${n === 1 ? '' : 's'}`;
const dueText = (d) => d > 0 ? rs(d) + ' due' : d < 0 ? rs(-d) + ' paid in advance' : 'Fully paid';
const STAGE = { new: 'New', contacted: 'Contacted', won: 'Won', rejected: 'Rejected' }, STAGES = Object.keys(STAGE);
const stamp = (x) => x.date + ' ' + (x.time || '');
const enqs = () => [...D.enquiries].sort((a, b) => stamp(b).localeCompare(stamp(a)));
const clock = (t) => { const [a, b] = (t || '').split(':').map(Number); return Number.isFinite(b) ? `${a % 12 || 12}:${String(b).padStart(2, '0')} ${a < 12 ? 'am' : 'pm'}` : ''; };
const tag = (s) => h`<span class="tg ${s}">${STAGE[s] || s}</span>`;
const stageCard = (s) => { const g = stageOf(s.id); if (!g) return '';
  return h`<div class="card"><p class="mut">${g.now ? `Stage ${g.i + 1} of ${g.l.length}` : 'Work status'}</p><h2 style="margin:2px 0 10px">${g.now ? g.now.n : 'All stages finished'}</h2>${bar(g.share)}<p class="mut row" style="margin-top:8px"><span>${g.share}% of the work value finished</span></p>
    ${g.now && h`<p style="margin:8px 0">Next: <b>${g.next ? g.next.n : 'Handover'}</b></p><div class="f"><label for="plan">Plan to finish ${g.now.n} by</label><input id="plan" type="date" data-plan="${s.id}" value="${g.now.plan || ''}">${g.now.plan && gap(g.now.plan) < 0 && h`<span class="warn">${when(g.now.plan)}</span>`}</div>`}
    <div class="${g.now && g.i > 0 ? 'two' : ''}" style="margin-top:12px">${g.i !== 0 && act('Undo last', 'stageBack', s.id, 's sm')}${g.now && act('Stage finished', 'stageDone', s.id, 'k sm')}</div></div>
  ${owner() && g.ask > 0 && h`<div class="card"><p class="mut">${g.next ? `To start ${g.next.n}, ask the customer for` : 'Still to collect from the customer'}</p><p class="mid" style="margin:2px 0 12px"><b>${rs(g.ask)}</b></p><div class="two"><a class="b k sm" target="_blank" rel="noopener" href="${askLink(s.id)}" ${lg({ site: s.id, party: 'customer', who: s.customer, what: 'Payment request' })}>Ask on WhatsApp</a>${goBtn('Remind me', 'form', { f: 'reminder', site: s.id, kind: 'customer', amount: g.ask }, 's sm')}</div></div>`}`; };
const remTitle = (x) => x.kind === 'vendor' ? 'Pay ' + (x.vendor ? nm('vendors', x.vendor) : 'vendor') : x.kind === 'customer' ? 'Ask ' + (by('sites', x.site)?.customer || 'the customer') : x.note || 'Reminder';
const remCard = (x) => { const a = remAmt(x), late = gap(x.due) < 0, t = remTitle(x) + (a ? ': ' + rs(a) : ''), p = by('purchases', x.purchase);
  return h`<div class="card"><button class="it i" style="padding:0 0 14px" data-a="go" data-to="form" data-p="${JSON.stringify({ f: 'reminder', id: x.id, site: x.site })}">${tl(x.kind === 'customer' ? 'rupee' : x.kind === 'vendor' ? 'wallet' : 'bell', late ? 'r' : x.kind === 'customer' ? 'g' : '')}<span><span class="row"><b>${remTitle(x)}</b><b>${a ? rs(a) : ''}</b></span><span class="row mut"><span>${nm('sites', x.site)}${p && `, ${nm('materials', p.material)}`}</span><span class="${gap(x.due) <= 0 ? 'warn' : ''}">${when(x.due)}</span></span>${x.note && x.kind !== 'other' && h`<span class="mut">${x.note}</span>`}</span></button>
  <div class="two">${x.kind === 'vendor' ? goBtn('Pay', 'form', { f: 'payment', site: x.site, vendor: x.vendor, amount: a || '', purchase: x.purchase || null, reminder: x.id }, 'k sm') : x.kind === 'customer' ? h`<a class="b k sm" target="_blank" rel="noopener" href="${askLink(x.site, a || undefined)}" ${lg({ site: x.site, party: 'customer', who: by('sites', x.site)?.customer, what: 'Payment request' })}>WhatsApp</a>` : ''}${act('Done', 'remDone', x.id, 's sm')}</div><a class="cal" target="_blank" rel="noopener" href="${calLink(x, t)}">Add to Google Calendar</a></div>`; };
const quoteTable = (q) => h`<div class="qt">${quoteLines(q).map(([k, n]) => h`<div class="row"><span>${k}</span><span>${rs(n)}</span></div>`)}<div class="row big2"><b>Total</b><b>${rs(quoteSum(q).total)}</b></div></div>`;
/* WhatsApp history: written when a WhatsApp button is used. The app cannot see inside WhatsApp, so it keeps what it handed over. */
const lg = (o) => h`data-log="${JSON.stringify(o)}"`;
const PARTY = { customer: 'Customer', vendor: 'Vendor', enquiry: 'Enquiry', report: 'Report' };
const logSend = (o) => { const t = new Date(); return Store.put('sends', { id: uid(), date: today(), time: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, site: null, party: 'customer', who: '', phone: '', vendor: null, what: '', message: '', file: null, link: null, created_by: ME.id, by: ME.name, ...o }); };
const sentOf = (f = {}) => [...D.sends].filter((x) => (!f.site || x.site === f.site) && (!f.vendor || x.vendor === f.vendor) && (!f.link || x.link === f.link)).sort((a, b) => stamp(b).localeCompare(stamp(a)));
const sentItem = (x) => item(x.who || 'Chosen in WhatsApp', sd(x.date), [x.what, x.file && 'PDF', x.site && nm('sites', x.site)].filter(Boolean).join(', '), clock(x.time), '', 'send', { id: x.id }, x.file ? 'paper' : 'chat', x.party === 'vendor' ? '' : x.party === 'report' ? 'n' : 'g');
const sentRows = () => { const q = (R.q || '').trim().toLowerCase(), st = R.st || 'all', l = sentOf({ site: R.site, vendor: R.vendor }).filter((x) => (st === 'all' || x.party === st) && (!q || [x.who, x.phone, x.what, x.message, x.site && nm('sites', x.site), x.by].join(' ').toLowerCase().includes(q)));
  return l.length ? h`<div class="card list">${l.map(sentItem)}</div>` : h`<p class="card mut">${D.sends.length ? 'Nothing matches.' : 'What you send with the WhatsApp buttons in this app is listed here.'}</p>`; };
const enqRows = () => { const q = (R.q || '').trim().toLowerCase(), st = R.st || 'all', l = enqs().filter((x) => (st === 'all' || x.status === st) && (!q || [x.name, x.phone, x.type, x.location, x.budget, x.details, x.note].join(' ').toLowerCase().includes(q)));
  return l.length ? h`<div class="card list">${l.map((x) => h`<button class="it" data-a="go" data-to="enquiry" data-p="${JSON.stringify({ id: x.id })}"><span class="row"><b>${x.name}</b>${tag(x.status)}</span><span class="row mut"><span>${[x.type, x.location].filter(Boolean).join(', ') || x.phone}</span><span>${sd(x.date)}</span></span></button>`)}</div>` : h`<p class="card mut">${D.enquiries.length ? 'No enquiry matches.' : LIVE ? 'Enquiries from the LPK website appear here by themselves after a sync.' : 'Enquiries from the website appear here.'}</p>`; };
function audit(site, pick) {
  const here = (x) => !site || x.site === site, F1 = D.funds.filter(here), P1 = D.payments.filter(here), B1 = D.purchases.filter((x) => here(x) && x.status === 'approved'), now = fyOf(today());
  const years = [...new Set([now, ...[...F1, ...P1, ...B1].map((x) => fyOf(x.date))])].sort((a, b) => b - a), fy = years.includes(+pick) ? +pick : now, inn = (x) => fyOf(x.date) === fy;
  years.sort((a, b) => (b === now) - (a === now) || b - a);
  const f = newest(F1.filter(inn)).reverse(), p = newest(P1.filter(inn)).reverse(), b = newest(B1.filter(inn)).reverse(), add = (l, m) => sum(l.filter((x) => (x.mode || 'Not given') === m), (x) => num(x.amount));
  const modes = [...new Set([...MODES, ...[...f, ...p].map((x) => x.mode || 'Not given')])].map((k) => ({ k, i: add(f, k), o: add(p, k) })).filter((m) => m.i || m.o);
  const tax = [...new Set(b.map((x) => num(x.gst)))].filter((r) => r > 0).sort((a, c) => a - c).map((r) => { const l = b.filter((x) => num(x.gst) === r); return { r, b: sum(l, plain), t: sum(l, taxOn) }; });
  return { years, fy, f, p, b, modes, tax, got: sum(f, (x) => num(x.amount)), paid: sum(p, (x) => num(x.amount)) };
}
const stock = (site) => groupBy(D.deliveries.filter((x) => x.site === site && x.delivered_on), 'material').sort((a, b) => nm('materials', a.k).localeCompare(nm('materials', b.k)));
const areaOf = (u) => u.role + '|' + [...(u.sites || [])].sort().join(',');
const team = (role, site) => D.profiles.filter((p) => p.role === role && (p.sites || []).includes(site));
const keeper = (site) => team('engineer', site).map((p) => p.name).join(', ') || 'Owner only';
const CUSTOMER_MAY = ['login', 'connect', 'password', 'load', 'fail', 'mine', 'came', 'dailies', 'daily', 'file', 'report', 'lock', 'sync'];
const canWatch = () => !!window.LPKApp?.watch;
// Instant enquiry notifications, in Chrome on Android and computers, and on an iPhone once the app is on the home screen.
const canPush = () => !window.claude && !NATIVE && !WRAP && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const iPhoneTab = () => /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
let PUSH = false;
const bytesOf = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pushSub = async () => canPush() ? (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() : null;
async function pushOn() {
  const ask = await Notification.requestPermission(); // must come first: the phone only asks right after a tap
  if (ask !== 'granted') throw new Error('Notifications are blocked. In the browser open Site settings for this page, allow Notifications, then try again.');
  const { key } = await api({ action: 'push' }), reg = await navigator.serviceWorker.ready, k = bytesOf(key); let s = await reg.pushManager.getSubscription();
  if (s && [...new Uint8Array(s.options.applicationServerKey || [])].join() !== [...k].join()) { await s.unsubscribe(); s = null; }
  s ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
  await idb.del('kv', 'seen'); const a = await api({ action: 'push', address: s.endpoint });
  if (!a.sent) { await s.unsubscribe(); throw new Error('The test notification could not be sent. Try again in a minute.'); }
  PUSH = true;
}
async function pushOff() { try { await (await pushSub())?.unsubscribe(); } catch {} PUSH = false; }
// Vendors of one material, lowest first, by the last rate each one charged (before GST).
const ratesOf = (m, skip) => groupBy(D.purchases.filter((p) => p.material === m && p.status !== 'returned' && p.id !== skip), 'vendor').map((g) => { const l = newest(g.l); return { v: g.k, last: l[0], rate: num(l[0].rate), low: Math.min(...l.map((x) => num(x.rate))), times: l.length, q: g.q }; }).sort((a, b) => a.rate - b.rate);
const cheaper = (m, vendor, rate, skip) => { if (!m || !(num(rate) > 0)) return ''; const x = ratesOf(m, skip).find((y) => y.v !== vendor && y.rate < num(rate)); return x ? `${nm('vendors', x.v)} charged less: ${rs(x.rate)} on ${dt(x.last.date)}` : ''; };
// The same paper bill typed twice: same vendor with the same bill number, or the same day, site, material, quantity and rate.
const twinBill = (v, vendor, no) => { const k = no.trim().toLowerCase(), l = k ? D.purchases.filter((p) => p.vendor === vendor && p.status !== 'returned' && p.bill !== v.id && p.id !== v.id && !Object.values(v.ids || {}).includes(p.id) && (p.bill_no || '').trim().toLowerCase() === k && (!v.bill || p.bill !== v.bill)) : []; return l.length ? `Bill number ${no.trim()} from ${nm('vendors', vendor)} is already entered: ${dt(l[0].date)}, ${rs(sum(l, amt))}.` : ''; };
const twinLine = (v, x) => { const p = D.purchases.find((y) => y.id !== v.id && y.bill !== v.id && !Object.values(v.ids || {}).includes(y.id) && y.status !== 'returned' && y.vendor === x.vendor && y.site === x.site && y.material === x.material && y.date === x.date && num(y.qty) === num(x.qty) && num(y.rate) === num(x.rate)); return p ? `${nm('materials', p.material)}, ${qu(p.qty, p.material)} at ${rs(p.rate)} from ${nm('vendors', p.vendor)} on ${dt(p.date)} is already entered for ${nm('sites', p.site)}.` : ''; };
const askTwin = (v, m) => { if (!m || v.twin === m) return null; v.twin = m; return m + ' If this is a different bill, tap Save again.'; };
// Money received minus costs, month by month in a financial year
function profit(site, pick) {
  const here = (x) => !site || x.site === site, F1 = D.funds.filter(here), B1 = D.purchases.filter((x) => here(x) && x.status === 'approved'), O1 = D.payments.filter((x) => here(x) && !x.vendor), now = fyOf(today());
  const years = [...new Set([now, ...[...F1, ...B1, ...O1].map((x) => fyOf(x.date))])].sort((a, b) => b - a), fy = years.includes(+pick) ? +pick : now, cut = today().slice(0, 7);
  const l = Array.from({ length: 12 }, (_, i) => { const y = i < 9 ? fy : fy + 1, k = `${y}-${String((i + 3) % 12 + 1).padStart(2, '0')}`, inn = (x) => x.date.startsWith(k), got = sum(F1.filter(inn), (x) => num(x.amount)), mat = sum(B1.filter(inn), amt), oth = sum(O1.filter(inn), (x) => num(x.amount)); return { k, t: new Date(y, (i + 3) % 12, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }), got, mat, oth, net: r2(got - mat - oth) }; }).filter((x) => x.k <= cut || x.got || x.mat || x.oth);
  return { years, fy, l, got: sum(l, (x) => x.got), mat: sum(l, (x) => x.mat), oth: sum(l, (x) => x.oth), net: r2(sum(l, (x) => x.net)) };
}
const dailiesOf = (site) => newest(at('daily', site));
const cameIn = (site, date) => D.deliveries.filter((x) => x.site === site && x.delivered_on === date);
const dailyText = (x) => { const s = by('sites', x.site), g = stageOf(x.site); return [`Hello${s?.customer ? ' ' + s.customer : ''}, this is LPK Construction. Report for ${s?.name}, ${dt(x.date)}:`, x.work, num(x.workers) ? `Workers: ${num(x.workers)}${x.crew ? ' (' + x.crew + ')' : ''}` : '', g?.now ? `Stage now: ${g.now.n}` : '', x.next ? `Next: ${x.next}` : ''].filter(Boolean).join('\n'); };
const tally = (l, key, none) => { const g = {}; for (const x of l) { const k = x[key] || none; g[k] = (g[k] || 0) + 1; } return Object.entries(g).sort((a, b) => b[1] - a[1]); };
const share = (n, of) => of ? Math.round(n / of * 100) + '%' : '0%';
const short = (n) => n >= 1e7 ? '₹' + (n / 1e7).toFixed(1).replace(/\.0$/, '') + ' cr' : n >= 1e5 ? '₹' + (n / 1e5).toFixed(1).replace(/\.0$/, '') + ' L' : n >= 1000 ? '₹' + Math.round(n / 1000) + 'k' : '₹' + Math.round(n);
const months = (l, count) => { const d = new Date(); return Array.from({ length: count }, (_, i) => { const m = new Date(d.getFullYear(), d.getMonth() - count + 1 + i, 1), k = iso(m).slice(0, 7); return { t: m.toLocaleDateString('en-IN', { month: 'short' }), n: sum(l.filter((x) => x.date.startsWith(k)), (x) => x.n) }; }); };
const delCard = (x, showSite) => { const late = gap(x.due) < 0, v = by('vendors', x.vendor), what = qu(x.qty, x.material);
  const text = `Reminder: ${nm('materials', x.material)}, ${what}, for site ${nm('sites', x.site)}. Delivery date: ${dt(x.due)}. Please confirm.`;
  return h`<div class="card"><button class="it i" style="padding:0 0 14px" data-a="go" data-to="form" data-p="${JSON.stringify({ f: 'delivery', id: x.id, site: x.site })}">${tl('truck', x.delivered_on ? 'g' : late ? 'r' : '')}<span><span class="row"><b>${nm('materials', x.material)}, ${what}</b><b class="${late ? 'warn' : ''}">${x.delivered_on ? dt(x.delivered_on) : when(x.due)}</b></span><span class="mut">${nm('vendors', x.vendor)}${late && !x.delivered_on && `, due ${sd(x.due)}`}${showSite && h`<br>${nm('sites', x.site)}`}${by('purchases', x.purchase) && h`<br>Bought ${sd(by('purchases', x.purchase).date)}${by('purchases', x.purchase).status === 'approved' && h`, <b class="${leftOn(by('purchases', x.purchase)) > 0 ? 'warn' : 'ok'}" style="font-size:inherit">${payText(by('purchases', x.purchase)).toLowerCase()}</b>`}`}</span></span></button>
  ${x.delivered_on ? act('Move back to deliver', 'undeliver', x.id, 's sm') : h`<div class="two"><a class="b s sm" target="_blank" rel="noopener" href="${wa(v?.mobile, text)}" ${lg({ site: x.site, party: 'vendor', who: v?.name, vendor: x.vendor, what: 'Delivery reminder', link: x.purchase || null })}>Remind vendor</a>${act('Mark delivered', 'deliver', x.id, 'k sm')}</div>`}</div>`; };

/* ---------- screens ---------- */
const V = {
  login: () => h`<header class="lo"><img src="logo.webp" width="720" height="330" alt="LPK Construction: We Build Your Dream House"></header>
    <main><form id="login" style="display:flex;flex-direction:column;gap:16px"><div><h1>Site Expenses</h1><p class="mut">Log in to see your sites</p></div>${R.err && h`<p class="err" role="alert">${R.err}</p>`}
    <div class="f"><label for="le">Username</label><input id="le" autocapitalize="none" autocomplete="username" value="${LIVE ? SES?.me?.username || '' : 'owner'}" required></div>
    <div class="f"><label for="lp">Password</label><input id="lp" type="password" value="${LIVE ? '' : 'owner123'}" autocomplete="current-password" required></div>
    <button class="b" ${busy ? 'disabled' : ''}>Log in</button></form>
    ${LIVE ? !cfg.sync && h`<button class="bk" data-a="disconnect">Use a different Google link</button>` : h`<div class="card"><b>Trial logins</b><dl style="margin-top:8px"><dt>Owner</dt><dd>owner / owner123</dd><dt>Site engineer</dt><dd>engineer / engineer123</dd></dl></div><button class="b s" data-a="go" data-to="connect" data-p="{}">Connect Google Sheet</button>`}</main>`,
  connect: () => h`${top('Connect Google Sheet')}<main><form id="connect" style="display:flex;flex-direction:column;gap:14px">${R.err && h`<p class="err" role="alert">${R.err}</p>`}
    ${window.claude ? h`<p class="note">This preview cannot reach Google. Connect from the copy of the app on your own web address.</p>` : ''}
    <p>Paste the web app link from Google Apps Script. The setup steps are in the README file that came with the app.</p>
    <div class="f"><label for="cl">Google web app link</label><input id="cl" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${R.link || ''}" required></div><button class="b" ${busy ? 'disabled' : ''}>Connect</button></form>
    <p class="hint">The app then opens empty. Trial entries are not copied to your Sheet.</p></main>`,
  password: () => h`${top(SES?.must ? 'Choose your own password' : 'Change password', SES?.must ? 'The starting password works only once.' : null, !SES?.must)}<main><form id="newpass" style="display:flex;flex-direction:column;gap:14px">${R.err && h`<p class="err" role="alert">${R.err}</p>`}
    ${!oldKey && h`<div class="f"><label for="p0">Current password</label><input id="p0" type="password" autocomplete="current-password" required></div>`}
    <div class="f"><label for="p1">New password, at least 8 characters</label><input id="p1" type="password" minlength="8" autocomplete="new-password" required></div><div class="f"><label for="p2">Type it again</label><input id="p2" type="password" minlength="8" autocomplete="new-password" required></div><button class="b" ${busy ? 'disabled' : ''}>Save password</button></form></main>`,
  sync: () => { if (!LIVE) return gone(); const n = waiting(); return h`${top('Sync')}<main><div class="card"><p class="mid">${n ? `${n} ${n === 1 ? 'entry' : 'entries'} to send` : 'Everything is sent'}</p><p class="mut">${ST.last ? 'Last synced ' + new Date(ST.last).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Not synced yet'}</p></div>
    ${syncErr && h`<p class="err" role="alert">${syncErr}</p>`}${SES.expired && act('Log in again', 'relogin', '', 's')}
    ${ST.ISS.length > 0 && h`<h2>These need your answer</h2>${ST.ISS.map((x) => h`<div class="card"><b>${x.name}</b><p>${x.msg}</p><div class="two" style="margin-top:10px">${act(x.theirs ? 'Keep theirs' : 'Remove mine', 'theirs', x.k, 's sm')}${act(x.theirs ? 'Use mine' : 'Try again', 'mine', x.k, 'sm')}</div></div>`)}`}
    <p class="mut">Entries are saved on this phone first, so you can work with no internet. They go to the Google Sheet by themselves when there is a connection, or when you press Sync.</p></main>${foot(act(syncing ? 'Syncing' : 'Sync now', 'sync'))}`; },
  files: () => { const s = by('sites', R.id); if (!s) return gone(); const l = at('files', s.id), more = [...new Set(l.map((x) => x.folder))].filter((f) => !FOLDERS.includes(f)).sort();
    return h`${top('Photos and files', s.name)}<main><div class="card list">${[...FOLDERS, ...more].filter((f) => f !== PRIVATE || owner()).map((f) => { const n = l.filter((x) => x.folder === f).length; return item(f, n, f === PRIVATE ? 'Only owners can see this' : f === 'Material bills' ? 'Bill photos arrive here by themselves' : '', n === 1 ? 'file' : 'files', '', 'folder', { id: s.id, folder: f }, f === PRIVATE ? 'lock' : 'folder'); })}</div><p class="mut">${LIVE ? 'The same folders are in Google Drive, under Site Expenses, ' + s.name + '.' : 'When you connect Google, these folders are made in Google Drive for every site.'}</p></main>${foot(act('Add folder', 'askFolder', s.id, 's'))}`; },
  folder: () => { const s = by('sites', R.id); if (!s) return gone(); const l = newest(at('files', s.id).filter((x) => x.folder === R.folder));
    return h`${top(R.folder, s.name)}<main>${PREP && h`<div class="card up"><b>Preparing ${PREP.i} of ${PREP.of}</b><div class="bar"><i style="width:${PREP.i / PREP.of * 100}%"></i></div></div>`}${upCard()}${l.length ? h`<div class="grid">${l.map((x) => h`<button class="tile" data-a="go" data-to="file" data-p="${JSON.stringify({ id: x.id })}">${x.type === 'application/pdf' ? h`<span class="ph">PDF</span>` : h`<img alt="" data-thumb="${x.id}">`}<span>${x.name}</span>${badge(x)}</button>`)}</div>` : h`<p class="card mut">This folder is empty.</p>`}</main>${foot(PREP ? h`<button class="b" disabled>Preparing files</button>` : h`<label class="b" for="i-files">Add photos or PDF</label><input id="i-files" class="sr" type="file" accept="image/*,application/pdf" multiple>`)}`; },
  file: () => { const x = by('files', R.id); if (!x) return gone();
    return h`${top(x.name, [x.folder, x.site ? nm('sites', x.site) : x.vendor ? nm('vendors', x.vendor) : ''].filter(Boolean).join(', '))}<main><div id="doc"></div>${x._err && h`<p class="err" role="alert">${x._err}</p>`}<div class="card"><dl><dt>Added</dt><dd>${dt(x.date)}${x.by && ` by ${x.by}`}</dd>${ME.role !== 'customer' && h`<dt>Status</dt><dd>${!LIVE ? 'On this phone' : x._local ? badge(x) : 'In Google Drive'}</dd>`}</dl></div>${LIVE && x._local && act('Try to send now', 'retry', x.id, 's')}${canFile && act('Send file', 'sendDoc', x.id, 's')}${WRAP ? h`<p class="hint">${OLDAPP}</p>` : !window.claude && act('Save to phone', 'saveFile', x.id, 's')}${(owner() || x.created_by === ME.id) && act('Delete file', 'askFile', x.id, 'd')}</main>`; },
  fail: () => h`${top(R.err === NEED ? 'Update needed' : 'Could not open your sites', null, false)}<main><p class="err" role="alert">${R.err}</p><p>Your saved entries are safe on this phone.</p>${act('Try again', 'home')}${LIVE && SES && act('Log out', 'quit', '', 's')}${LASTERR && h`<p class="hint">For the admin: ${LASTERR.slice(0, 200)}</p>`}</main>`,
  load: () => h`<div class="lo sp"><img src="logo.webp" width="720" height="330" alt=""><h1>LPK Construction</h1><span class="spin"></span><b>Getting your sites from Google</b><p class="mut">This happens once on a new phone and can take up to a minute.</p></div><main style="flex:none">${act('Try again', 'home', '', 's')}${act('Log out', 'quit', '', 's')}</main>`,
  sites: () => {
    const l = [...D.sites].sort((a, b) => a.name.localeCompare(b.name)), hand = sum(l, (s) => totals(s.id).hand), late = todo().filter((x) => gap(x.due) < 0), n = pending().length, d = todo().length;
    const hr = new Date().getHours(), six = months(spends(), 6), max = Math.max(1, ...six.map((x) => x.n)), owe = sum(l, (s) => sum(dues(s.id).filter((x) => x.due > 0), (x) => x.due));
    return h`<header class="top hi"><img src="logo-mark.svg" width="74" height="25" alt="LPK Construction"><div><p class="mut">Good ${hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening'}</p><b class="mid">${ME.name}</b></div>${fab('plus', 'Add site', 'form', { f: 'site' })}</header>
    <main>${owner() && h`<section class="hero"><p class="mut">${hand < 0 ? 'Paid more than collected' : 'Balance in hand'}</p><p class="big">${rs(Math.abs(hand))}</p><span class="pill ${hand < 0 ? 'red' : 'g'}">${hand < 0 ? 'Short' : 'In hand'} across ${l.length} ${l.length === 1 ? 'site' : 'sites'}</span>
      <div class="sp" aria-hidden="true">${six.map((x) => h`<i style="height:${Math.round(x.n / max * 100)}%"></i>`)}</div><p class="mut row" style="margin-top:8px;font-size:14.5px"><span>Spending since ${six[0].t}</span><span>${rs(six[5].n)} in ${six[5].t}</span></p></section>`}
    <div class="two"><button class="st" data-a="go" data-to="bills" data-p="${JSON.stringify({ st: 'waiting' })}">${tl('bill', 'n')}<span class="mut">${owner() ? 'To approve' : 'Waiting'}</span><span class="big">${n}</span><span class="mut">${n === 1 ? 'bill' : 'bills'}</span></button>
    <button class="st g" data-a="go" data-to="reminders" data-p="{}">${tl('truck')}<span class="mut">Arriving</span><span class="big">${d}</span><span class="mut">${d === 1 ? 'delivery' : 'deliveries'}</span></button></div>
    ${(late.length > 0 || owner() && owe > 0) && h`<div class="card list">${late.length > 0 && item(late.length === 1 ? '1 delivery is late' : late.length + ' deliveries are late', '', 'Remind the vendor', '', '', 'reminders', {}, 'truck', 'r')}${owner() && owe > 0 && item('Pending to vendors', rs(owe), 'All sites', '', '', 'notes', {}, 'wallet')}</div>`}
    ${owner() && ((l) => h`<div class="card list">${item('Reminders', l.length, l.length ? `Next: ${when(l[0].due)}` : 'Pay vendors, ask customers', l.filter((x) => gap(x.due) <= 0).length ? l.filter((x) => gap(x.due) <= 0).length + ' due' : '', 'warn', 'notes', {}, 'bell', 'n')}</div>`)(openRem())}
    ${owner() && h`<div class="card list">${item('Enquiries', D.enquiries.filter((x) => x.status === 'new').length, 'From the LPK website', 'new', '', 'enquiries', {}, 'people', 'g')}</div>`}
    <div class="card list">${item('WhatsApp history', D.sends.length, 'What was sent, and to whom', '', '', 'sent', {}, 'chat', 'g')}</div>
    <h1 style="font-size:22px;margin-top:6px">Your sites</h1>
    ${l.map((s) => { const t = totals(s.id), b = budgetOf(s.id), c = todo(s.id).length, g = stageOf(s.id), m = spendOf(s.id); return h`<button class="card it" data-a="go" data-to="site" data-p="${JSON.stringify({ id: s.id })}" style="padding:16px 18px"><span class="it i" style="padding:0">${tl('site', 'b1')}<span><span class="row"><b class="mid">${s.name}</b>${owner() && h`<b class="mid ${t.hand < 0 ? 'warn' : ''}">${rs(Math.abs(t.hand))}</b>`}</span><span class="row mut"><span>${c} to deliver</span>${owner() && h`<span class="${t.hand < 0 ? 'warn' : ''}">${t.hand < 0 ? 'short' : 'in hand'}</span>`}</span>${quoteOf(s.id) && h`<span class="row mut"><span>Estimate</span><span>${rs(contractOf(s.id))}</span></span>`}${g && h`<span class="mut">${g.now ? h`<b class="stg">${g.now.n}</b> now${g.next && `, next ${g.next.n}`}` : 'All stages finished'}</span>`}</span></span>${owner() && b > 0 && h`${bar(m.pc, m.tone)}<span class="row mut" style="font-size:14.5px"><span>Spent ${rs(m.u)} of ${rs(b)} budget</span><span>${m.pc}%</span></span>${m.note && h`<span class="${toneText[m.tone]}" style="font-size:14.5px">${m.note}</span>`}`}</button>`; })}
    ${!l.length && h`<p class="card mut">${owner() || !LIVE ? 'No sites yet. Add your first site to start.' : 'No sites yet. Ask the owner to give you a site, or add a new one.'}</p>${goBtn('Add site', 'form', { f: 'site' })}`}</main>${nav()}`; },
  insights: () => { if (!owner()) return gone(); const site = R.site && R.site !== 'all' ? R.site : null, l = spends(site), all = sum(l, (x) => x.n), g = {}; for (const x of l) g[x.k] = (g[x.k] || 0) + x.n;
    let p = Object.entries(g).sort((a, b) => b[1] - a[1]); if (p.length > 5) p = [...p.slice(0, 4), ['Everything else', sum(p.slice(4), (x) => x[1])]];
    const col = ['#00183D', '#0047AB', '#00A651', '#7FA8E0', '#C3CEDD'], C = 2 * Math.PI * 40; let off = 0; const six = months(l, 6), max = Math.max(1, ...six.map((x) => x.n)), sites = D.sites.filter((s) => (!site || s.id === site) && budgetOf(s.id) > 0);
    const byV = R.view === 'vendors', byE = R.view === 'enquiries', byA = R.view === 'audit', head = h`${top('Insights', byA ? 'Money in and out for audit' : byE ? 'Who wants to build with you' : byV ? 'What you buy from each vendor' : 'Where the money goes', false)}<main><div class="seg s4"><button data-a="chip" data-k="view" data-id="sites" aria-pressed="${!byV && !byE && !byA}">By site</button><button data-a="chip" data-k="view" data-id="vendors" aria-pressed="${byV}">By vendor</button><button data-a="chip" data-k="view" data-id="enquiries" aria-pressed="${byE}">Enquiries</button><button data-a="chip" data-k="view" data-id="audit" aria-pressed="${byA}">Audit</button></div>${!byE && D.sites.length > 1 && chips('site', [['all', 'All sites'], ...D.sites.map((s) => [s.id, s.name])])}`;
    const pdf = goBtn(h`${ic('paper')}Export to PDF`, 'report', { kind: byV ? 'vendors' : 'sites', site }, 's');
    if (byA) { const a = audit(site, R.fy);
      return h`${head}${chips('fy', a.years.map((y) => [String(y), 'April ' + fyName(y)]))}<section class="hero"><p class="mut">Received, April ${a.fy} to March ${a.fy + 1}</p><p class="big">${rs(a.got)}</p><div class="pr"><span><span class="mut">Paid out</span><br><b class="mid">${rs(a.paid)}</b></span><span><span class="mut">${a.got < a.paid ? 'Short' : 'Difference'}</span><br><b class="mid">${rs(Math.abs(a.got - a.paid))}</b></span></div></section>
      <h2>Cash, UPI and bank</h2>${a.modes.length ? h`<div class="card"><table class="tb"><thead><tr><th>Paid by</th><th>Received</th><th>Paid out</th></tr></thead><tbody>${a.modes.map((m) => h`<tr><td>${m.k}</td><td>${rs(m.i)}</td><td>${rs(m.o)}</td></tr>`)}</tbody><tfoot><tr><td>Total</td><td>${rs(a.got)}</td><td>${rs(a.paid)}</td></tr></tfoot></table></div>` : h`<p class="card mut">No money received or paid in this year.</p>`}
      <h2>GST on purchases</h2>${a.tax.length ? h`<div class="card"><table class="tb"><thead><tr><th>Rate</th><th>Before GST</th><th>GST</th></tr></thead><tbody>${a.tax.map((x) => h`<tr><td>${x.r}%</td><td>${rs(x.b)}</td><td>${rs(x.t)}</td></tr>`)}</tbody><tfoot><tr><td>Total</td><td>${rs(sum(a.tax, (x) => x.b))}</td><td>${rs(sum(a.tax, (x) => x.t))}</td></tr></tfoot></table></div>` : h`<p class="card mut">No approved purchase with GST in this year.</p>`}
      ${goBtn(h`${ic('paper')}Export to PDF`, 'report', { kind: 'audit', site, fy: String(a.fy) }, 's')}</main>${nav()}`; }
    if (byE) { const l = D.enquiries, n = l.length, c = (k) => l.filter((x) => x.status === k).length, six = months(l.map((x) => ({ date: x.date, n: 1 })), 6), mx = Math.max(1, ...six.map((x) => x.n));
      const part = (t, rows) => h`<h2>${t}</h2><div class="card">${rows.slice(0, 8).map(([k, v], i) => h`<div style="${i ? 'margin-top:14px' : ''}"><div class="row"><span>${k}</span><b>${v}</b></div>${bar(v / n * 100)}</div>`)}</div>`;
      return h`${head}${!n ? h`<p class="card mut">Charts appear here after the first enquiry.</p>` : h`<section class="hero"><p class="mut">Enquiries</p><p class="big">${n}</p><div class="pr"><span><span class="mut">Won</span><br><b class="mid">${c('won')} (${share(c('won'), n)})</b></span><span><span class="mut">Not called yet</span><br><b class="mid">${c('new')}</b></span></div></section>
      ${part('Status', STAGES.map((k) => [STAGE[k], c(k)]))}
      <div class="card"><h2 style="margin-bottom:14px">Enquiries by month</h2><div class="cols">${six.map((x) => h`<div><b>${x.n || ''}</b><i style="height:${Math.round(x.n / mx * 72)}%"></i>${x.t}</div>`)}</div></div>
      ${part('Project type', tally(l, 'type', 'Not given'))}${part('Budget', tally(l, 'budget', 'Not given'))}${part('Location', tally(l, 'location', 'Not given'))}
      ${goBtn('See all enquiries', 'enquiries', {})}${goBtn(h`${ic('paper')}Export to PDF`, 'report', { kind: 'enquiries' }, 's')}`}</main>${nav()}`; }
    if (byV) { const vs = vendorRows(site), tot = sum(vs, (x) => x.n), top1 = Math.max(1, ...vs.map((x) => x.n));
      return h`${head}${!vs.length ? h`<p class="card mut">Vendors appear here after their first approved purchase or payment.</p>` : h`<section class="hero"><p class="mut">Bought from ${count(vs.length, 'vendor')}</p><p class="big">${rs(tot)}</p><div class="pr"><span><span class="mut">Paid</span><br><b class="mid">${rs(sum(vs, (x) => x.paid))}</b></span><span><span class="mut">Due</span><br><b class="mid">${rs(sum(vs, (x) => Math.max(0, x.due)))}</b></span></div></section>
      <div class="card list">${vs.map((x) => h`<button class="it" data-a="go" data-to="vendor" data-p="${JSON.stringify({ id: x.v.id, site })}"><span class="row"><b>${x.v.name}</b><b>${rs(x.n)}</b></span>${bar(x.n / top1 * 100)}<span class="row mut"><span>${count(x.p.length, 'purchase')}</span><span class="${x.due > 0 ? 'warn' : ''}">${dueText(x.due)}</span></span></button>`)}</div>${pdf}`}</main>${nav()}`; }
    return h`${head}
    ${!all ? h`<p class="card mut">Charts appear here after the first approved purchase or payment.</p>` : h`<div class="card dn"><svg viewBox="0 0 100 100" role="img" aria-label="${rs(all)} spent. ${p.map(([k, n]) => `${k} ${Math.round(n / all * 100)}%`).join(', ')}"><g transform="rotate(-90 50 50)" fill="none" stroke-width="14">${p.map(([, n], i) => { const w = n / all * C, x = h`<circle cx="50" cy="50" r="40" stroke="${col[i]}" stroke-dasharray="${Math.max(0.5, w - (p.length > 1 ? 1 : 0))} ${C}" stroke-dashoffset="${-off}"/>`; off += w; return x; })}</g><text x="50" y="51" text-anchor="middle" font-family="Rupee,Outfit" font-weight="700" font-size="12" fill="#00183D">${short(all)}</text><text x="50" y="60" text-anchor="middle" font-family="Roboto" font-size="6.5" fill="#52617A">spent</text></svg>
      <div class="lg">${p.map(([k, n], i) => h`<i style="background:${col[i]}"></i><span>${k}</span><b>${rs(n)}</b><span>${Math.round(n / all * 100)}%</span>`)}</div></div>
    <div class="card"><h2 style="margin-bottom:14px">Spending by month</h2><div class="cols">${six.map((x) => h`<div><b>${x.n ? short(x.n) : ''}</b><i style="height:${Math.round(x.n / max * 72)}%"></i>${x.t}</div>`)}</div></div>`}
    ${sites.length > 0 && h`<h2>Budget used</h2><div class="card">${sites.map((s, i) => { const { b, u, tone, pc, note } = spendOf(s.id); return h`<div style="${i ? 'margin-top:16px' : ''}"><div class="row"><b>${s.name}</b><b class="${toneText[tone] || ''}">${pc}%</b></div>${bar(pc, tone)}<p class="mut">Spent ${rs(u)} of ${rs(b)} budget</p>${note && h`<p class="${toneText[tone]}">${note}</p>`}</div>`; })}</div>`}
    ${D.sites.filter((s) => !site || s.id === site).map((s) => ({ s, d: sum(dues(s.id).filter((x) => x.due > 0), (x) => x.due) })).filter((x) => x.d > 0).map((x, i) => h`${!i && h`<h2>Due to vendors</h2>`}<div class="card list">${item(x.s.name, rs(x.d), 'See vendors', '', '', 'payments', { id: x.s.id }, 'wallet')}</div>`)}${goBtn('Monthly profit', 'profit', { site: site || 'all' }, 's')}${(all > 0 || D.sites.length > 0) && pdf}</main>${nav()}`; },
  vendor: () => { if (!owner()) return gone(); const v = by('vendors', R.id); if (!v) return gone(); const site = R.site && R.site !== 'all' ? R.site : null, x = vendorRows(site).find((y) => y.v.id === v.id) || { p: [], n: 0, paid: 0, due: 0 }, six = months(x.p.map((p) => ({ date: p.date, n: amt(p) })), 6), max = Math.max(1, ...six.map((m) => m.n)), wait = D.purchases.filter((p) => p.vendor === v.id && p.status === 'waiting' && (!site || p.site === site)).length;
    return h`${top(v.name, site ? nm('sites', site) : 'All sites')}<main>${D.sites.length > 1 && chips('site', [['all', 'All sites'], ...D.sites.map((s) => [s.id, s.name])])}
    <section class="hero"><p class="mut">Bought</p><p class="big">${rs(x.n)}</p><div class="pr"><span><span class="mut">Paid</span><br><b class="mid">${rs(x.paid)}</b></span><span><span class="mut">${x.due < 0 ? 'Paid in advance' : 'Due'}</span><br><b class="mid">${rs(Math.abs(x.due))}</b></span></div></section>
    ${wait > 0 && h`<p class="mut">${count(wait, 'purchase')} waiting for approval, not counted here.</p>`}
    ${x.p.length > 0 && h`<h2>Materials</h2><div class="card list">${groupBy(x.p, 'material').map((g) => h`<div class="it"><span class="row"><b>${nm('materials', g.k)}</b><b>${rs(g.n)}</b></span><span class="row mut"><span>${qtyOf(g.q, g.k)}</span><span>Average ${rs(g.b / (g.q || 1))}</span></span></div>`)}</div>
    ${!site && D.sites.length > 1 && h`<h2>Sites</h2><div class="card list">${groupBy(x.p, 'site').map((g) => h`<div class="it"><span class="row"><b>${nm('sites', g.k)}</b><b>${rs(g.n)}</b></span><span class="mut">${count(g.l.length, 'purchase')}</span></div>`)}</div>`}
    <div class="card"><h2 style="margin-bottom:14px">Purchases by month</h2><div class="cols">${six.map((m) => h`<div><b>${m.n ? short(m.n) : ''}</b><i style="height:${Math.round(m.n / max * 72)}%"></i>${m.t}</div>`)}</div></div>
    <h2>Purchases</h2><div class="card list">${newest(x.p).map((p) => item(nm('materials', p.material), rs(amt(p)), `${dt(p.date)}${site ? '' : ', ' + nm('sites', p.site)}`, qtyOf(p.qty, p.material), '', 'purchase', { id: p.id }))}</div>`}
    ${sentOf({ vendor: v.id }).length > 0 && h`<h2>Sent on WhatsApp</h2><div class="card list">${sentOf({ vendor: v.id }).slice(0, 5).map(sentItem)}</div>${goBtn('See all messages and PDFs', 'sent', { vendor: v.id }, 's')}`}
    ${goBtn(h`${ic('paper')}Export to PDF`, 'report', { kind: 'vendor', id: v.id, site }, 's')}</main>`; },
  notes: () => { if (!owner()) return gone(); const l = openRem(), v = owing(), c = D.sites.map((s) => ({ s, g: stageOf(s.id) })).filter((x) => x.g?.ask > 0);
    return h`${top('Reminders', 'Pay vendors and ask customers')}<main><section class="hero"><p class="mut">Pending to all vendors</p><p class="big">${rs(sum(v, (x) => x.d))}</p><div class="pr"><span><span class="mut">Vendors</span><br><b class="mid">${v.length}</b></span><span><span class="mut">To ask customers</span><br><b class="mid">${rs(sum(c, (x) => x.g.ask))}</b></span></div></section>
    <h2>Reminders</h2>${l.length ? l.map(remCard) : h`<p class="card mut">Nothing to remember now. Choose Pay later on a purchase, or add a reminder here.</p>`}
    <h2>Pending for each vendor, all sites</h2>${v.length ? h`<div class="card list">${v.map((x) => h`<button class="it" data-a="go" data-to="vbill" data-p="${JSON.stringify({ vendor: x.v.id, site: null })}"><span class="row"><b>${x.v.name}</b><b class="warn">${rs(x.d)}</b></span>${x.l.map((y) => h`<span class="row mut"><span>${y.s.name}</span><span>${rs(y.d)}</span></span>`)}</button>`)}</div>` : h`<p class="card mut">All vendors are paid.</p>`}
    ${c.length > 0 && h`<h2>Ask customers for the next stage</h2><div class="card list">${c.map((x) => item(x.s.customer || x.s.name, rs(x.g.ask), x.g.next ? `${x.s.name}, for ${x.g.next.n}` : x.s.name, '', '', 'site', { id: x.s.id }, 'rupee', 'g'))}</div>`}</main>${foot(goBtn(h`${ic('plus')}Add reminder`, 'form', { f: 'reminder' }))}`; },
  vbill: () => { const v = by('vendors', R.vendor); if (!v) return gone(); const site = R.site || null, b = vendorBills(v.id, site), wait = D.purchases.filter((p) => p.vendor === v.id && p.status === 'waiting' && (!site || p.site === site)).length, paid = b.l.filter((x) => x.left <= 0);
    const row = (x) => billItem(x.p, !site);
    return h`${top(v.name, site ? nm('sites', site) : 'All sites')}<main><section class="hero"><p class="mut">${b.due > 0 ? 'Total pending' : 'All bills are paid'}</p><p class="big">${rs(b.due)}</p><div class="pr"><span><span class="mut">Bills</span><br><b class="mid">${rs(b.total)}</b></span><span><span class="mut">Not paid</span><br><b class="mid">${count(b.open.length, 'bill')}</b></span></div></section>
    ${b.sites.length > 1 && h`<div class="card">${b.sites.map((x, i) => h`<div class="row" style="${i ? 'margin-top:10px' : ''}"><span>${x.s.name}</span><b>${rs(x.d)}</b></div>`)}</div>`}
    ${goBtn(h`${ic('plus')}Add bill from ${v.name}`, 'form', { f: 'multi', vendor: v.id, site }, 's')}
    ${b.due > 0 && h`${owner() && goBtn(`Pay full amount ${rs(b.due)}`, 'form', { f: 'payall', vendor: v.id, site }, 'g')}`}${b.l.length > 0 && goBtn(h`${ic('paper')}Send bill PDF to the vendor`, 'report', { kind: 'statement', id: v.id, site }, 's')}
    ${vendorDocs(v.id).length > 0 && h`<div class="card list">${item('Vendor folder', vendorDocs(v.id).length, 'Bill photos and PDFs, all sites', '', '', 'vdocs', { vendor: v.id }, 'folder')}</div>`}
    ${wait > 0 && h`<p class="mut">${count(wait, 'bill')} waiting for approval, not counted here.</p>`}
    ${b.open.length > 0 && h`<h2>Not paid</h2><div class="card list">${b.open.map(row)}</div>`}${paid.length > 0 && h`<h2>Paid</h2><div class="card list">${[...paid].reverse().slice(0, 50).map(row)}</div>`}</main>`; },
  vfolders: () => { const l = D.vendors.map((v) => ({ v, n: vendorDocs(v.id).length })).sort((a, b) => a.v.name.localeCompare(b.v.name)); return h`${top('Vendor folders', 'Bills of every vendor, all sites')}<main>${list(l.map(({ v, n }) => item(v.name, n, n ? count(n, 'document') : 'No documents yet', '', '', 'vdocs', { vendor: v.id }, 'folder')), 'No vendors yet.')}</main>`; },
  vdocs: () => { const v = by('vendors', R.vendor); if (!v) return gone(); return h`${top(v.name, 'Documents, all sites')}<main>${list(vendorDocs(v.id).map(docItem), 'Bill photos and PDFs of this vendor appear here.')}${goBtn('See bills', 'vbill', { vendor: v.id, site: null }, 's')}</main>`; },
  paidall: () => { const l = (R.ids || []).map((i) => by('payments', i)).filter(Boolean); if (!l.length) return gone(); const p = l[0], v = by('vendors', p.vendor);
    return h`${top('Payment details', v?.name)}<main><section class="hero"><p class="mut">Paid to ${v?.name}</p><p class="big">${rs(sum(l, (x) => num(x.amount)))}</p><span class="pay c-pd">All bills paid</span></section><div class="card"><dl><dt>Date</dt><dd>${dt(p.date)}</dd><dt>Paid by</dt><dd>${p.mode}</dd>${p.ref && h`<dt>Reference</dt><dd>${p.ref}</dd>`}${l.map((x) => h`<dt>${nm('sites', x.site)}</dt><dd>${rs(x.amount)}</dd>`)}</dl></div></main>${foot(h`${canFile && goBtn('Send bill PDF on WhatsApp', 'report', { kind: 'statement', id: p.vendor, site: l.length === 1 ? p.site : null })}<a class="b ${canFile ? 's' : ''}" target="_blank" rel="noopener" href="${wa(v?.mobile, paidAllText(l))}" ${lg({ site: l.length === 1 ? p.site : null, party: 'vendor', who: v?.name, vendor: p.vendor, what: 'Payment details' })}>${canFile ? 'Send as a message' : 'Send on WhatsApp'}</a>`)}`; },
  locked: () => h`<div class="lo sp"><img src="logo.webp" width="720" height="330" alt=""><h1>LPK Construction</h1>${LOCK.k === 'phone' ? h`<p class="mut">Locked</p>${lockErr && h`<p class="err" role="alert">${lockErr}</p>`}<button class="b" data-a="unlock">Unlock</button>` : h`<form id="unlock" style="display:flex;flex-direction:column;gap:14px;width:min(300px,100%)"><div class="f"><label for="pin">Enter your PIN</label><input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" autofocus></div>${lockErr && h`<p class="err" role="alert">${lockErr}</p>`}<button class="b">Unlock</button></form>`}<button class="bk" data-a="forgot">Forgot it? Log in with your password</button></div>`,
  lock: () => h`${top('App lock', LOCK ? LOCK.k === 'phone' ? 'On: fingerprint or screen lock' : 'On: PIN' : 'Off')}<main><p>The app asks again when it is opened, and after 2 minutes in the background.</p>${R.err && h`<p class="err" role="alert">${R.err}</p>`}
    ${canPhoneLock() && LOCK?.k !== 'phone' && act('Use fingerprint or phone lock', 'lockPhone')}
    <form id="setpin" class="card" style="display:flex;flex-direction:column;gap:14px"><div class="f"><label for="n1">${LOCK?.k === 'pin' ? 'New PIN' : 'PIN'}, 4 to 6 numbers</label><input id="n1" type="password" inputmode="numeric" autocomplete="off" maxlength="6"></div><div class="f"><label for="n2">PIN again</label><input id="n2" type="password" inputmode="numeric" autocomplete="off" maxlength="6"></div><button class="b s">${LOCK?.k === 'pin' ? 'Change PIN' : 'Use a PIN'}</button></form>
    ${LOCK && act('Turn off app lock', 'lockOff', '', 'd')}<p class="hint">If you forget it, log in again with your username and password. Your entries stay on the phone.</p></main>`,
  prices: () => { const q = (R.q || '').trim().toLowerCase(); return h`${top('Compare prices', 'Last rate of each vendor, before GST')}<main><div class="se">${ic('search')}<input id="q" type="search" placeholder="Material" aria-label="Search materials" value="${R.q || ''}"></div><div id="results" style="display:flex;flex-direction:column;gap:12px">${priceRows(q)}</div>${owner() && goBtn(h`${ic('paper')}Export to PDF`, 'report', { kind: 'prices' }, 's')}</main>`; },
  profit: () => { if (!owner()) return gone(); const site = R.site && R.site !== 'all' ? R.site : null, a = profit(site, R.fy);
    return h`${top('Monthly profit', site ? nm('sites', site) : 'All sites')}<main>${D.sites.length > 1 && chips('site', [['all', 'All sites'], ...D.sites.map((s) => [s.id, s.name])])}${chips('fy', a.years.map((y) => [String(y), 'April ' + fyName(y)]))}
    <section class="hero"><p class="mut">${a.net < 0 ? 'Loss' : 'Profit'}, April ${a.fy} to March ${a.fy + 1}</p><p class="big">${rs(Math.abs(a.net))}</p><div class="pr"><span><span class="mut">Received</span><br><b class="mid">${rs(a.got)}</b></span><span><span class="mut">Costs</span><br><b class="mid">${rs(a.mat + a.oth)}</b></span></div></section>
    <div class="card list">${[...a.l].reverse().map((x) => h`<div class="it"><span class="row"><b>${x.t}</b><b class="${x.net < 0 ? 'warn' : 'ok'}">${x.net < 0 ? '-' : ''}${rs(Math.abs(x.net))}</b></span><span class="row mut"><span>Received ${rs(x.got)}</span><span>Costs ${rs(x.mat + x.oth)}</span></span></div>`)}</div>
    <p class="hint">Profit here is money received from customers, minus approved material bills and other payments such as labour. A material bill counts in the month of the bill, even if it is not paid yet.</p>${goBtn(h`${ic('paper')}Export to PDF`, 'report', { kind: 'profit', site, fy: String(a.fy) }, 's')}</main>`; },
  dailies: () => { const s = by('sites', R.id); if (!s) return gone(); return h`${top('Daily reports', s.name)}<main>${list(dailiesOf(s.id).map(dailyItem), ME.role === 'customer' ? 'No report yet.' : 'No report yet. Add one at the end of the day.')}</main>${ME.role !== 'customer' && foot(goBtn(h`${ic('plus')}Add report`, 'form', { f: 'daily', site: s.id }))}`; },
  daily: () => { const x = by('daily', R.id); if (!x) return gone(); const g = cameIn(x.site, x.date), cust = ME.role === 'customer', mine = owner() || x.created_by === ME.id;
    return h`${top(dt(x.date), nm('sites', x.site))}<main><div class="card"><h2 style="margin-top:0">Work done</h2><p style="white-space:pre-wrap">${x.work}</p></div>
    <div class="card"><dl>${num(x.workers) > 0 && h`<dt>Workers</dt><dd>${num(x.workers)}${x.crew && ` (${x.crew})`}</dd>`}${x.next && h`<dt>Next</dt><dd>${x.next}</dd>`}${g.length > 0 && h`<dt>Material received</dt><dd>${g.map((d) => h`${nm('materials', d.material)}, ${qu(d.qty, d.material)}<br>`)}</dd>`}${!cust && x.note && h`<dt>Office note</dt><dd>${x.note}</dd>`}${!cust && h`<dt>Customer</dt><dd>${x.share ? 'Can see this report' : 'Cannot see this report'}</dd><dt>Added by</dt><dd>${x.by || 'You'}</dd>`}</dl></div>
    ${(x.photos || []).length > 0 && h`<h2>Photos</h2><div class="ps">${x.photos.filter((i) => !cust || by('files', i)).map((i) => h`<button data-a="go" data-to="file" data-p="${JSON.stringify({ id: i })}" aria-label="Open photo"><img class="photo" data-photo="${i}" alt="Site photo"></button>`)}</div>`}
    ${goBtn(h`${ic('paper')}${cust ? 'Open as PDF' : 'PDF for the customer'}`, 'report', { kind: 'daily', id: x.id, site: x.site })}${!cust && mine && goBtn('Edit report', 'form', { f: 'daily', id: x.id, site: x.site }, 's')}</main>`; },
  mine: () => { const s = by('sites', R.site) || [...D.sites].sort((a, b) => a.name.localeCompare(b.name))[0]; if (!s) return h`${top('LPK Construction', ME.name, false)}<main><p class="card">Your site is not shown yet. Please contact LPK Construction.</p>${act('Try again', 'home', '', 's')}${act('Log out', 'logout', '', 's')}</main>`;
    const q = quoteOf(s.id), t = q && quoteSum(q), g = stageOf(s.id), got = sum(at('funds', s.id), (x) => num(x.amount)), d = dailiesOf(s.id);
    return h`${top(s.name, s.customer || ME.name, false)}<main>${D.sites.length > 1 && h`<div class="cs">${[...D.sites].sort((a, b) => a.name.localeCompare(b.name)).map((y) => h`<button data-a="chip" data-k="site" data-id="${y.id}" aria-pressed="${y.id === s.id}">${y.name}</button>`)}</div>`}<section class="hero"><p class="mut">${t ? 'Balance to pay' : 'Paid so far'}</p><p class="big">${rs(t ? Math.max(0, t.total - got) : got)}</p>${t && h`<div class="pr"><span><span class="mut">Total</span><br><b class="mid">${rs(t.total)}</b></span><span><span class="mut">Paid</span><br><b class="mid">${rs(got)}</b></span></div>`}</section>
    ${g && h`<div class="card"><p class="mut">${g.now ? `Stage ${g.i + 1} of ${g.l.length}` : 'Work status'}</p><h2 style="margin:2px 0 10px">${g.now ? g.now.n : 'All stages finished'}</h2>${bar(g.share)}<p class="mut" style="margin-top:8px">${g.share}% of the work finished${g.now?.plan ? `. ${g.now.n} planned by ${dt(g.now.plan)}` : ''}</p>${g.l.map((x) => h`<div class="row" style="margin-top:10px"><span>${x.n}</span><span class="${x.done ? 'ok' : 'mut'}">${x.done ? 'Finished ' + sd(x.done) : x === g.now ? 'In progress' : 'Later'}</span></div>`)}</div>`}
    <h2>Site details</h2><div class="card"><dl><dt>Site</dt><dd>${s.name}</dd>${s.address && h`<dt>Address</dt><dd>${s.address}</dd>`}${s.start && h`<dt>Started</dt><dd>${dt(s.start)}</dd>`}${s.finish && h`<dt>Finish by</dt><dd>${dt(s.finish)}</dd>`}</dl></div>
    <h2>Activity at your site</h2>${list(d.slice(0, 3).map(dailyItem), 'Reports with photos appear here.')}${d.length > 3 && goBtn('See all reports', 'dailies', { id: s.id }, 's')}
    <h2>Materials at your site</h2>${((l) => h`${list(l.slice(0, 6).map((x) => h`<div class="it row"><span>${nm('materials', x.k)}</span><b>${qu(x.q, x.k)}</b></div>`), 'Materials appear here when they arrive.')}${at('deliveries', s.id).length > 0 && goBtn('See dates and what is coming', 'came', { id: s.id }, 's')}`)(stock(s.id))}
    <h2>Site plans</h2>${((l) => l.length ? h`<div class="card list">${l.map((x) => item(x.name, '', dt(x.date), '', '', 'file', { id: x.id }, 'paper'))}</div>` : h`<p class="card mut">No plan added yet.</p>`)(newest(at('files', s.id).filter((x) => x.folder === 'Site plans')))}
    <h2>Your payments</h2>${list(newest(at('funds', s.id)).map((x) => h`<div class="it"><span class="row"><b>${x.stage || 'Payment'}</b><b>${rs(x.amount)}</b></span><span class="row mut"><span>${dt(x.date)}</span><span>${x.mode}</span></span></div>`), 'No payments yet.')}
    ${q && goBtn(h`${ic('paper')}Estimate PDF`, 'report', { kind: 'quote', site: s.id }, 's')}<a class="b k" target="_blank" rel="noopener" href="${wa('918220066622', `Hello LPK Construction, this is ${s.customer || ME.name}, about ${s.name}. `)}">Message LPK Construction</a>
    ${settings()}${LIVE && goBtn('Change password', 'password', {}, 's')}${act('Log out', 'logout', '', 's')}</main>`; },
  sent: () => h`${top('WhatsApp history', R.vendor ? nm('vendors', R.vendor) : R.site ? nm('sites', R.site) : 'What was sent, and to whom')}<main><div class="se">${ic('search')}<input id="q" type="search" placeholder="Name, site or message" aria-label="Search history" value="${R.q || ''}"></div>${!R.vendor && chips('st', [['all', 'All'], ['customer', 'Customers'], ['vendor', 'Vendors'], ...(owner() ? [['enquiry', 'Enquiries'], ['report', 'Reports']] : [])])}<div id="results" style="display:flex;flex-direction:column;gap:12px">${sentRows()}</div></main>`,
  send: () => { const x = by('sends', R.id); if (!x) return gone(); const f = by('files', x.file), p = by('purchases', x.link);
    return h`${top(x.who || 'WhatsApp', `${dt(x.date)}, ${clock(x.time)}`)}<main><div class="card"><dl><dt>Sent to</dt><dd>${x.who || 'Chosen in WhatsApp'}${PARTY[x.party] && ` (${PARTY[x.party].toLowerCase()})`}</dd>${x.phone && h`<dt>Phone</dt><dd>+${x.phone}</dd>`}<dt>About</dt><dd>${x.what}</dd>${x.site && h`<dt>Site</dt><dd>${nm('sites', x.site)}</dd>`}<dt>Sent by</dt><dd>${x.by}</dd></dl></div>
    ${x.file && (f ? h`<h2>Document</h2><div class="card list">${item(f.name, '', LIVE && f._local ? 'Waiting to go to Google Drive' : `In ${f.folder}`, '', '', 'file', { id: f.id }, 'paper')}</div>` : h`<p class="card mut">The document was deleted.</p>`)}
    ${x.message && h`<h2>Message</h2><div class="msg">${x.message}</div>`}
    ${p && goBtn('Open this purchase', 'purchase', { id: p.id }, 's')}${x.message && h`<a class="b" target="_blank" rel="noopener" href="${wa(x.phone, x.message)}" ${lg({ site: x.site, party: x.party, who: x.who, vendor: x.vendor, what: x.what, file: x.file, link: x.link })}>Send the message again</a>`}
    <p class="hint">This is what the app handed to WhatsApp. Replies, and whether it was really sent, can be seen only in WhatsApp.</p></main>`; },
  enquiries: () => { if (!owner()) return gone(); return h`${top('Enquiries', ((n) => n === 1 ? '1 new enquiry' : n + ' new enquiries')(D.enquiries.filter((x) => x.status === 'new').length))}<main><div class="se">${ic('search')}<input id="q" type="search" placeholder="Name, phone or location" aria-label="Search enquiries" value="${R.q || ''}"></div>${chips('st', [['all', 'All'], ...STAGES.map((k) => [k, STAGE[k]])])}<div id="results" style="display:flex;flex-direction:column;gap:12px">${enqRows()}</div></main>${foot(goBtn(h`${ic('plus')}Add enquiry`, 'form', { f: 'enquiry' }))}`; },
  enquiry: () => { if (!owner()) return gone(); const x = by('enquiries', R.id); if (!x) return gone(); const d = (x.phone || '').replace(/[^\d+]/g, ''), rows = [['Phone', x.phone], ['Project type', x.type], ['Location', x.location], ['Budget', x.budget], ['Email', x.email], ['Details', x.details], ['Came from', x.source], ['Our note', x.note]].filter((r) => r[1]);
    return h`${top(x.name, dt(x.date) + (clock(x.time) && ', ' + clock(x.time)))}<main>${d && h`<div class="two"><a class="b" href="tel:${d}">Call</a><a class="b k" target="_blank" rel="noopener" href="${wa(x.phone, `Hello ${x.name}, this is LPK Construction. Thank you for your enquiry${x.type ? ' about ' + x.type.toLowerCase() : ''}. When is a good time to talk?`)}" ${lg({ party: 'enquiry', who: x.name, what: 'Enquiry reply' })}>WhatsApp</a></div>`}
    <h2>Status</h2><div class="seg s4">${STAGES.map((k) => h`<button data-a="stage" data-id="${k}" aria-pressed="${x.status === k}">${STAGE[k]}</button>`)}</div>
    ${rows.length > 0 && h`<div class="card"><dl>${rows.map(([k, v]) => h`<dt>${k}</dt><dd>${v}</dd>`)}</dl></div>`}${goBtn(x.note ? 'Edit details or note' : 'Add a note or edit details', 'form', { f: 'enquiry', id: x.id }, 's')}</main>`; },
  report: () => { const ex = forOut(); if (!owner() && !ex) return gone(); if (ex && !(R.kind === 'quote' ? quoteOf(R.site) : R.kind === 'statement' ? by('vendors', R.id) : R.kind === 'daily' ? by('daily', R.id) : by('purchases', R.id))) return gone(); if (ME.role === 'customer') return h`${top(R.kind === 'daily' ? 'Site report' : 'Estimate', reportName())}<main><div id="doc"></div>${!window.claude && !WRAP && act('Save to phone', 'saveReport')}${canFile && act('Share', 'sharePlain', '', 's')}</main>`; const site = reportSite(), to = ex && outText();
    return h`${top(R.kind === 'quote' ? 'Estimate PDF' : R.kind === 'order' ? 'Purchase PDF' : R.kind === 'statement' ? 'Bill PDF' : 'PDF report', reportName())}<main><div id="doc"></div>${canFile ? h`${act('Send PDF on WhatsApp', 'shareReport')}${!(NATIVE && digitsOf(to?.mobile)) && h`<p class="hint">Choose WhatsApp, then the contact${to?.who ? ': ' + to.who : ''}.</p>`}` : h`<p class="hint">${WRAP ? OLDAPP : 'This browser cannot hand a file to WhatsApp. Save the PDF, then attach it in the chat.'}</p>`}${ex && !canFile && h`<a class="b s" target="_blank" rel="noopener" href="${wa(to.mobile, to.text)}" ${lg(outLog())}>Open ${to.who || 'WhatsApp'} chat with the totals</a>`}${!window.claude && !WRAP && act('Save to phone', 'saveReport', '', 's')}${LIVE && h`<button class="b s" data-a="driveReport" ${DOC?.sent ? 'disabled' : ''}>${DOC?.sent ? 'Saved in ' + (site ? outFolder() : outLog().vendor ? 'the vendor folder' : 'Owner reports') : 'Save to Google Drive'}</button>`}</main>`; },
  site: () => {
    const s = by('sites', R.id); if (!s) return gone();
    const t = totals(s.id), worth = contractOf(s.id), quote = quoteOf(s.id), due = dues(s.id).filter((x) => x.due > 0), cs = at('contracts', s.id), ds = todo(s.id), late = ds.filter((x) => gap(x.due) < 0).length, sp = spendOf(s.id);
    const bu = budgetOf(s.id), wait = at('purchases', s.id).filter((p) => p.status === 'waiting').length, id = { id: s.id };
    return h`${top(s.name, s.address)}<main>${owner() && h`<section class="hero"><p class="mut">${t.hand < 0 ? 'Short: paid more than collected' : 'Balance in hand'}</p><p class="big">${rs(Math.abs(t.hand))}</p>${bu > 0 && h`${bar(sp.pc, sp.tone)}<p class="mut row"><span>Spent ${rs(t.spent)}</span><span>${sp.pc}% of ${short(bu)} budget</span></p>${sp.note && h`<p><b>${sp.note}</b></p>`}`}
      <div class="pr"><span><span class="mut">Collected</span><br><b class="mid">${rs(t.got)}</b></span><span><span class="mut">Paid out</span><br><b class="mid">${rs(t.paid)}</b></span></div></section>`}
    ${goBtn(h`${ic('plus')}Add purchase`, 'form', { f: 'purchase', site: s.id })}
    ${stageCard(s)}
    <div class="tl">${tile('bill', 'n', 'Purchases', at('purchases', s.id).length, wait ? wait + ' waiting' : 'All checked', '', 'purchases', id)}
    ${tile('truck', late ? 'r' : 'g', 'Deliveries', ds.length, late ? late + ' late' : 'None late', late ? 'warn' : '', 'deliveries', id)}
    ${tile('rupee', 'g', 'Customer funds', rs(t.got), worth ? short(Math.max(0, worth - t.got)) + ' to collect' : 'Collected', '', 'funds', id)}
    ${tile('wallet', '', 'Payments', rs(sum(due, (x) => x.due)), due.length ? `due to ${due.length} ${due.length === 1 ? 'vendor' : 'vendors'}` : 'Nothing due', due.length ? 'warn' : '', 'payments', id)}
    ${tile('photo', 'g', 'Daily reports', at('daily', s.id).length, ((l) => l ? 'Last: ' + sd(l.date) : 'Work and photos')(dailiesOf(s.id)[0]), '', 'dailies', id)}
    ${tile('photo', '', 'Photos and files', at('files', s.id).length, 'Bills, plans, images', '', 'files', id)}
    ${tile('paper', 'n', 'Material contracts', cs.length, 'Agreed rates', '', 'contracts', id)}
    ${tile('chat', 'g', 'WhatsApp history', sentOf({ site: s.id }).length, 'Messages and PDFs sent', '', 'sent', { site: s.id })}</div>
    <div class="card"><dl><dt>Customer</dt><dd>${s.customer || 'Not added'}</dd><dt>Mobile</dt><dd>${s.mobile || 'Not added'}</dd><dt>Finish by</dt><dd>${dt(s.finish) || 'Not added'}</dd>${LIVE && h`<dt>Engineer</dt><dd>${keeper(s.id)}</dd><dt>Customer login</dt><dd>${team('customer', s.id).map((p) => p.username || p.name).join(', ') || 'Not added'}</dd>`}</dl></div>
    ${LIVE && h`<div class="two">${owner() && goBtn('Choose engineer', 'form', { f: 'assign', site: s.id }, 's sm')}${team('customer', s.id).length ? goBtn('Customer logins', 'team', {}, 's sm') : goBtn('Add customer login', 'form', { f: 'person', role: 'customer', sites: [s.id], name: s.customer || '' }, 's sm')}</div>`}
    ${quote ? h`<h2>Budget and stages</h2><div class="card">${quote.stages.map((x, i) => h`<div class="row" style="${i ? 'margin-top:10px' : ''}"><span>${x.n}${quote.split === 'percent' && h` <span class="mut">${num(x.v)}%</span>`}${x.done && h`<br><span class="mut" style="font-size:14px">Finished ${sd(x.done)}</span>`}</span><b>${rs(stageAmt(quote, x))}</b></div>`)}${quoteTable(quote)}</div>${goBtn(h`${ic('paper')}Estimate PDF for the customer`, 'report', { kind: 'quote', site: s.id })}` : h`<p class="card mut">To follow the work stage by stage, add the budget and stages under Edit site and budget.</p>`}
    ${goBtn('Edit site and budget', 'form', { f: 'site', id: s.id }, 's')}</main>`; },
  purchases: () => h`${top('Purchases', nm('sites', R.id))}<main><section class="hero bl"><p class="mut">Approved purchases</p><p class="big">${rs(sum(good(R.id), amt))}</p></section>${billView()}</main>${foot(goBtn(h`${ic('plus')}Add purchase`, 'form', { f: 'purchase', site: R.id }))}`,
  bills: () => { const l = pending(); return h`${top('Bills', l.length ? `${l.length} waiting, ${rs(sum(l, amt))}` : 'Nothing waiting', false)}<main>${billView()}</main>${nav()}`; },
  purchase: () => { const p = by('purchases', R.id); if (!p) return gone(); const c = by('contracts', p.contract), mine = p.created_by === ME.id, who = by('profiles', p.created_by);
    return h`${top(nm('materials', p.material), nm('sites', p.site))}<main><section class="hero"><p class="mut">${nm('vendors', p.vendor)}</p><p class="big">${rs(amt(p))}</p><p style="margin-top:8px"><span class="pill ${p.status}">${STAT[p.status][0]}</span>${p.status === 'approved' && ((b) => h` <span class="pay c-${b.k}">${b.t}</span>`)(billState(p))}${p.owner_note && h` ${p.owner_note}`}</p></section>
    <div class="card"><dl><dt>Quantity</dt><dd>${qu(p.qty, p.material)}</dd><dt>Rate</dt><dd>${rs(p.rate)} per ${by('materials', p.material)?.unit}</dd>${num(p.gst) > 0 && h`<dt>Before GST</dt><dd>${rs(plain(p))}</dd><dt>GST ${num(p.gst)}%</dt><dd>${rs(taxOn(p))}</dd>`}<dt>Vendor</dt><dd>${nm('vendors', p.vendor)}</dd><dt>Rate from</dt><dd>${c ? h`Contract at ${rs(c.rate)}${num(c.rate) !== num(p.rate) && h` <b class="warn">(${rs(Math.abs(p.rate - c.rate))} ${num(p.rate) > num(c.rate) ? 'more' : 'less'})</b>`}` : 'New entry, no contract'}</dd><dt>Date</dt><dd>${dt(p.date)}</dd>${p.bill_no && h`<dt>Bill number</dt><dd>${p.bill_no}</dd>`}<dt>Delivery</dt><dd>${((x) => !x ? 'Not tracked' : x.delivered_on ? 'Delivered ' + dt(x.delivered_on) : h`Not delivered, expected ${dt(x.due)}`)(shipOf(p.id))}</dd>${p.status === 'approved' && h`<dt>Payment</dt><dd class="${leftOn(p) > 0 ? 'warn' : ''}">${payText(p)}</dd>`}<dt>Added by</dt><dd>${mine ? 'You' : who?.name || 'Site engineer'}</dd>${p.note && h`<dt>Note</dt><dd>${p.note}</dd>`}</dl></div>
    ${!p.photo ? h`<p class="mut">No bill photo.</p>` : by('files', p.photo)?.type === 'application/pdf' ? goBtn(h`${ic('paper')}Open bill PDF`, 'file', { id: p.photo }, 's') : by('files', p.photo) ? h`<button class="pb" data-a="go" data-to="file" data-p="${JSON.stringify({ id: p.photo })}" aria-label="View the bill larger"><img class="photo" data-photo="${p.photo}" alt="Photo of the bill"></button>` : h`<img class="photo" data-photo="${p.photo}" alt="Photo of the bill">`}
    ${((x) => x && !x.delivered_on && act('Mark delivered', 'deliver', x.id, 'k'))(shipOf(p.id))}${owner() && p.status === 'approved' && leftOn(p) > 0 && goBtn(`Pay ${rs(leftOn(p))}`, 'form', { f: 'payment', site: p.site, vendor: p.vendor, amount: leftOn(p), purchase: p.id }, 'g')}
    ${goBtn(h`${ic('paper')}Purchase PDF for the vendor`, 'report', { kind: 'order', id: p.id, site: p.site }, 's')}
    ${(owner() || mine && p.status !== 'approved') && goBtn('Edit purchase', 'form', { f: 'purchase', id: p.id, site: p.site }, 's')}</main>
    ${owner() && p.status === 'waiting' && foot(h`<div class="two">${act('Send back', 'askReturn', p.id, 's')}${act('Approve', 'approve', p.id, 'g')}</div>`)}`; },
  contracts: () => { const l = at('contracts', R.id); return h`${top('Material contracts', nm('sites', R.id))}<main>${l.map((c) => { const u = used(c), left = c.qty - u; return h`<button class="card it" style="padding:14px 16px" data-a="go" data-to="form" data-p="${JSON.stringify({ f: 'contract', id: c.id, site: c.site })}" ${owner() ? '' : 'disabled'}><span class="row"><b>${nm('materials', c.material)}</b><b>${rs(c.rate)} per ${by('materials', c.material)?.unit}</b></span><span class="mut">${nm('vendors', c.vendor)}${c.until && `, until ${dt(c.until)}`}</span>${bar(u / c.qty * 100, left < 0)}<span class="row"><span>${qt(u)} of ${qu(c.qty, c.material)}</span><b class="${left < 0 ? 'warn' : ''}">${left < 0 ? qt(-left) + ' over' : qt(left) + ' left'}</b></span></button>`; })}${!l.length && h`<p class="card mut">No contracts for this site yet.</p>`}</main>${owner() && foot(goBtn('Add material contract', 'form', { f: 'contract', site: R.id }))}`; },
  deliveries: () => { const t = R.tab !== 'done', a = todo(R.id), b = newest(at('deliveries', R.id).filter((x) => x.delivered_on), 'delivered_on'); return h`${top('Deliveries', nm('sites', R.id))}<main><div class="seg"><button data-a="tab" data-id="todo" aria-pressed="${t}">To deliver (${a.length})</button><button data-a="tab" data-id="done" aria-pressed="${!t}">Delivered (${b.length})</button></div>${(t ? a : b).map((x) => delCard(x))}${!(t ? a : b).length && h`<p class="card mut">${t ? 'Nothing to deliver.' : 'Nothing delivered yet.'}</p>`}</main>${foot(goBtn('Add delivery', 'form', { f: 'delivery', site: R.id }))}`; },
  reminders: () => { const l = todo(); return h`${top('Deliveries', l.length ? l.length + ' to deliver, all sites' : 'Nothing to deliver', false)}<main>${l.map((x) => delCard(x, true))}${!l.length && h`<p class="card mut">Open a site to add its next delivery.</p>`}</main>${nav()}`; },
  funds: () => { const l = newest(at('funds', R.id)), t = totals(R.id), m = contractOf(R.id); return h`${top('Customer funds', nm('sites', R.id))}<main><section class="hero bl"><p class="big">${rs(t.got)}</p><p class="mut">collected${m > 0 && ` of ${rs(m)} contract`}</p>${m > 0 && h`${bar(t.got / m * 100)}<p><b>${rs(Math.max(0, m - t.got))}</b> still to collect</p>`}</section>${list(l.map((x) => owner() ? item(x.stage || 'Payment', rs(x.amount), dt(x.date), x.mode, '', 'form', { f: 'fund', id: x.id, site: x.site }, 'rupee', 'g') : h`<div class="it"><span class="row"><b>${x.stage || 'Payment'}</b><b>${rs(x.amount)}</b></span><span class="row mut"><span>${dt(x.date)}</span><span>${x.mode}</span></span></div>`), 'No money received yet.')}</main>${owner() && foot(goBtn('Add money received', 'form', { f: 'fund', site: R.id }))}`; },
  payments: () => { const d = dues(R.id), l = newest(at('payments', R.id)); return h`${top('Payments', nm('sites', R.id))}<main><section class="hero row"><span><span class="mut">Paid out</span><br><b class="mid">${rs(totals(R.id).paid)}</b></span><span><span class="mut">Due to vendors</span><br><b class="mid">${rs(sum(d.filter((x) => x.due > 0), (x) => x.due))}</b></span></section>
    ${d.length > 0 && h`<h2>Vendor balances</h2><div class="card list">${d.map(({ v, due }) => h`<div class="it row" style="align-items:center"><span style="text-align:left"><b>${v.name}</b><br><span class="mut">${due > 0 ? rs(due) + ' due' : rs(-due) + ' paid in advance'}</span></span>${owner() && due > 0 && h`<button class="b sm" style="width:auto" data-a="go" data-to="form" data-p="${JSON.stringify({ f: 'payment', site: R.id, vendor: v.id, amount: due })}" aria-label="Pay ${v.name}">Pay</button>`}</div>`)}</div>`}
    <h2>Paid</h2>${list(l.map((x) => item(x.vendor ? nm('vendors', x.vendor) : x.payee || 'Other', rs(x.amount), dt(x.date), x.mode, '', 'receipt', { id: x.id }, x.vendor ? 'wallet' : 'people')), 'No payments yet.')}</main>${owner() && foot(goBtn('Add payment', 'form', { f: 'payment', site: R.id }))}`; },
  receipt: () => { const p = by('payments', R.id); if (!p) return gone(); const v = by('vendors', p.vendor), due = v ? dues(p.site).find((x) => x.v.id === v.id)?.due || 0 : 0, text = receiptText(p);
    return h`${top('Payment details', nm('sites', p.site))}<main><section class="hero"><p class="mut">Paid to</p><p class="mid">${v ? v.name : p.payee}</p><p class="big">${rs(p.amount)}</p></section><div class="card"><dl><dt>Date</dt><dd>${dt(p.date)}</dd><dt>Paid by</dt><dd>${p.mode}</dd>${p.ref && h`<dt>Reference</dt><dd>${p.ref}</dd>`}${v && h`<dt>Still due</dt><dd><b>${rs(Math.max(0, due))}</b></dd>`}</dl></div>${owner() && goBtn('Edit payment', 'form', { f: 'payment', id: p.id, site: p.site }, 's')}</main>${foot(h`${canFile && v && goBtn('Send bill PDF on WhatsApp', 'report', { kind: 'statement', id: v.id, site: p.site })}<a class="b ${canFile && v ? 's' : ''}" target="_blank" rel="noopener" href="${wa(v?.mobile, text)}" ${lg({ site: p.site, party: v ? 'vendor' : 'customer', who: v?.name || p.payee, vendor: p.vendor || null, what: 'Payment details', link: p.purchase || null })}>${canFile && v ? 'Send as a message' : 'Send on WhatsApp'}</a>${act('Copy details', 'copy', p.id, 's')}`)}`; },
  more: () => h`${top('More', ME.name, false)}<main><div class="card list">${owner() && item('Enquiries', D.enquiries.length, 'From the LPK website', '', '', 'enquiries', {}, 'people', 'b1')}${owner() && item('Reminders', openRem().length, 'Pay vendors, ask customers', '', '', 'notes', {}, 'bell', 'n')}${item('WhatsApp history', D.sends.length, 'What was sent, and to whom', '', '', 'sent', {}, 'chat', 'g')}${item('Compare prices', D.materials.length, 'Which vendor is lowest', '', '', 'prices', {}, 'cart', 'g')}${owner() && item('Monthly profit', '', 'Received minus costs, each site', '', '', 'profit', {}, 'wallet', 'g')}${item('Vendor folders', D.vendors.length, 'Bill photos and PDFs, all sites', '', '', 'vfolders', {}, 'folder')}${item('Materials', D.materials.length, 'Names and units', '', '', 'names', { t: 'materials' }, 'cart')}${item('Vendors', D.vendors.length, 'Names, places and mobile numbers', '', '', 'names', { t: 'vendors' }, 'truck', 'g')}${LIVE && item('Site engineers', D.sites.length, 'Who looks after each site', '', '', 'care', {}, 'people', 'b1')}${LIVE && item(owner() ? 'Team and customers' : 'Customer logins', owner() ? D.profiles.length : D.profiles.filter((p) => p.role === 'customer' && p.sites?.length).length, owner() ? 'Who can use this app' : 'Customers of your sites', '', '', 'team', {}, 'people', 'n')}${item('How to use this app', '', 'What to add first', '', '', 'guide', {}, 'paper')}</div>
    ${settings()}
    ${LIVE ? h`${goBtn('Sync', 'sync', {}, 's')}${owner() && act('Save a backup file', 'backup', '', 's')}${goBtn('Change password', 'password', {}, 's')}${act('Log out', 'logout', '', 's')}` : h`<div class="card"><b>Trial version</b><p>Entries stay on this phone only. The site names, vendors and amounts it starts with are samples.</p></div>${goBtn('Connect Google Sheet', 'connect', {})}${owner() && act('Remove sample data and start empty', 'askEmpty', '', 'd')}${act('Log out', 'logout', '', 's')}`}</main>${nav()}`,
  names: () => { const m = R.t === 'materials', l = [...D[R.t]].sort((a, b) => a.name.localeCompare(b.name)); return h`${top(m ? 'Materials' : 'Vendors')}<main>${list(l.map((x) => owner() ? item(x.name, '', m ? 'Counted in ' + plural(x.unit, 2) : [x.place, x.mobile].filter(Boolean).join(', ') || 'No place or number yet', '', '', 'form', { f: m ? 'material' : 'vendor', id: x.id }) : h`<div class="it"><b>${x.name}</b><br><span class="mut">${m ? x.unit : [x.place, x.mobile].filter(Boolean).join(', ')}</span></div>`), 'Nothing here yet.')}</main>${foot(goBtn(m ? 'Add material' : 'Add vendor', 'form', { f: m ? 'material' : 'vendor' }))}`; },
  team: () => { if (!LIVE) return gone(); const names = (p) => (p.sites || []).map((i) => nm('sites', i)).filter(Boolean).join(', '), row = (p) => h`<button class="it" ${!p.username && 'disabled'} data-a="go" data-to="form" data-p="${JSON.stringify({ f: 'person', id: p.id })}"><span class="row"><b>${p.name}</b><span class="mut">${p.id === ME.id ? 'You' : ''}</span></span><span class="mut">${[p.username && 'Username ' + p.username, p.role === 'owner' ? 'all sites' : names(p) || 'no site yet'].filter(Boolean).join(', ')}</span></button>`;
    const part = (t, r, none) => { const l = D.profiles.filter((p) => p.role === r && (owner() || p.sites?.length)); return (l.length || none) && h`<h2>${t}</h2>${list(l.map(row), none)}`; };
    return h`${top(owner() ? 'Team and customers' : 'Customer logins')}<main>${owner() && h`${part('Owners', 'owner')}${part('Site engineers', 'engineer', 'No engineer yet.')}`}${part('Customers', 'customer', 'No customer login yet.')}${owner() && part('No access', 'off')}</main>${foot(owner() ? h`<div class="two">${goBtn('Add engineer', 'form', { f: 'person', role: 'engineer' }, 's')}${goBtn('Add customer', 'form', { f: 'person', role: 'customer' })}</div>` : goBtn('Add customer', 'form', { f: 'person', role: 'customer' }))}`; },
  came: () => { const s = by('sites', R.id); if (!s) return gone(); const l = at('deliveries', s.id), due = l.filter((x) => !x.delivered_on).sort((a, b) => a.due.localeCompare(b.due)), got = l.filter((x) => x.delivered_on).sort((a, b) => b.delivered_on.localeCompare(a.delivered_on)), row = (x, d) => h`<div class="it"><span class="row"><b>${nm('materials', x.material)}</b><b>${qu(x.qty, x.material)}</b></span><span class="mut">${d}</span></div>`;
    return h`${top('Materials', s.name)}<main>${due.length > 0 && h`<h2>Coming</h2>${list(due.map((x) => row(x, 'Expected ' + dt(x.due))))}`}<h2>Reached the site</h2>${list(got.map((x) => row(x, dt(x.delivered_on))), 'Nothing yet.')}</main>`; },
  care: () => { if (!LIVE) return gone(); const l = [...D.sites].sort((a, b) => a.name.localeCompare(b.name)), none = l.filter((s) => !team('engineer', s.id).length).length;
    return h`${top('Site engineers', none ? count(none, 'site') + ' with the owner only' : 'Who looks after each site')}<main>${list(l.map((s) => { const e = team('engineer', s.id), c = h`<span class="row"><b>${s.name}</b><b class="${e.length ? 'ok' : 'amb'}">${keeper(s.id)}</b></span><span class="mut">${s.customer ? 'Customer: ' + s.customer : 'No customer name'}${team('customer', s.id).length ? ', has a login' : ''}</span>`; return owner() ? h`<button class="it" data-a="go" data-to="form" data-p="${JSON.stringify({ f: 'assign', site: s.id })}">${c}</button>` : h`<div class="it">${c}</div>`; }), 'No sites yet.')}<p class="hint">${owner() ? 'Tap a site to choose its engineer. An engineer sees only their own sites. A site with no engineer is seen by the owner only.' : 'You see the sites the owner gave you. To get another site, ask the owner.'}</p></main>`; },
  guide: () => { const own = owner(), st = (n, t, d, to, p, b) => h`<div class="card"><h2 style="margin:0 0 4px">${n}. ${t}</h2><p>${d}</p>${to && h`<div style="margin-top:12px">${goBtn(b, to, p, 's sm')}</div>`}</div>`;
    return h`${top('How to use this app', 'Add things in this order')}<main>
    ${st(1, 'Vendors', 'The shops and suppliers you buy from: name, place and WhatsApp number.', 'names', { t: 'vendors' }, 'Open vendors')}
    ${st(2, 'Materials', 'What you buy, such as cement or steel. Choose the unit once: bag, kg, load.', 'names', { t: 'materials' }, 'Open materials')}
    ${st(3, 'Sites', 'Each building: name, address, customer and mobile number, then the budget and its stages.', 'sites', {}, 'Open sites')}
    ${own && LIVE && st(4, 'Site engineers', 'Add the engineer under Team and customers, then choose their sites. A site with no engineer is seen by the owner only.', 'care', {}, 'Choose engineers')}
    ${LIVE && st(own ? 5 : 4, 'Customer logins', 'Give a customer a username and a starting password, and tick their site or sites. The customer is the person who gave the building order. They see only their own site: activity, materials without rates, site details, plans and their own payments.', 'team', {}, 'Open logins')}
    <h2>Every day</h2>${st('A', 'Add each purchase', own ? 'Open the site, tap Add purchase, and add the bill photo. For one bill with many materials or sites, open Bills and choose the vendor bill.' : 'Open the site, tap Add purchase, and add the bill photo. The owner then approves it.')}
    ${st('B', 'Mark deliveries', 'When the material arrives, open Deliveries and tap Mark delivered.')}
    ${st('C', 'Daily report', 'Open the site, then Daily reports: work done, workers and photos. Send it as a PDF on WhatsApp.')}
    ${own && st('D', 'Money', 'Add money from the customer under Customer funds. Approve bills under Bills, and pay vendors from there.')}</main>`; },
  form: () => { if (!F || F.f !== R.f) openForm(); const X = FORMS[R.f]; if (!F) return gone();
    return h`${top((F.old ? 'Edit ' : 'Add ') + X.name, F.v.site && R.f !== 'site' ? nm('sites', F.v.site) : null)}<main>${F.err && h`<p class="err" role="alert">${F.err}</p>`}${X.body(F.v)}${F.old && owner() && !X.keep && act('Delete', 'askDelete', '', 'd')}${F.old && !owner() && R.f === 'purchase' && act('Delete', 'askDelete', '', 'd')}</main>${foot(h`${X.total && h`<div class="row"><span>Total</span><b class="mid" id="total">${X.total(F.v)}</b></div>`}<button class="b" data-a="save" ${busy ? 'disabled' : ''}>${busy ? 'Saving' : 'Save ' + X.name}</button>`)}`; }
};
const pushRow = () => !LIVE || !owner() || NATIVE || WRAP || window.claude ? '' : canPush() ? h`<button class="it i" data-a="push" ${busy ? 'disabled' : ''}>${tl('bell', PUSH ? 'g' : 'n')}<span><span class="row"><b>Enquiry notifications</b><b>${PUSH ? 'On' : 'Off'}</b></span><span class="mut">${PUSH ? 'A popup with sound, as soon as an enquiry comes' : 'Tap to turn on. A test comes at once.'}</span></span></button>` : iPhoneTab() ? h`<div class="it"><b>Enquiry notifications</b><br><span class="mut">In Safari tap Share, then Add to Home Screen. Open the app from there and turn them on here.</span></div>` : '';
const settings = () => h`<div class="card list">${pushRow()}${item('App lock', LOCK ? 'On' : 'Off', canPhoneLock() ? 'Fingerprint, phone lock or PIN' : 'PIN', '', '', 'lock', {}, 'lock', 'n')}${LIVE && canWatch() && h`<button class="it i" data-a="watch">${tl('bell', WATCH ? 'g' : 'n')}<span><span class="row"><b>Phone notifications</b><b>${WATCH ? 'On' : 'Off'}</b></span><span class="mut">${owner() ? 'Enquiries, payments due, late deliveries, new bills. Checked every 15 minutes or more.' : ME.role === 'customer' ? 'New reports from your site' : 'Deliveries due, bills sent back'}</span></span></button>`}</div>`;
const dailyItem = (x) => h`<button class="it i" data-a="go" data-to="daily" data-p="${JSON.stringify({ id: x.id })}">${tl('photo', x.share ? 'g' : 'n')}<span><span class="row"><b>${dt(x.date)}</b><b>${(x.photos || []).length ? count(x.photos.length, 'photo') : ''}</b></span><span class="mut" style="display:block">${x.work.length > 90 ? x.work.slice(0, 90) + '…' : x.work}</span></span></button>`;
const priceRows = (q) => { const l = D.materials.filter((m) => !q || m.name.toLowerCase().includes(q)).map((m) => ({ m, r: ratesOf(m.id) })).filter((x) => x.r.length).sort((a, b) => b.r.length - a.r.length || a.m.name.localeCompare(b.m.name));
  return l.length ? l.map(({ m, r }) => h`<div class="card"><div class="row"><b>${m.name}</b><span class="mut">per ${m.unit}</span></div>${r.map((x, i) => h`<button class="it" style="padding:12px 0 0" data-a="go" data-to="vbill" data-p="${JSON.stringify({ vendor: x.v, site: null })}"><span class="row"><span>${nm('vendors', x.v)}${!i && r.length > 1 && h` <span class="tg won">Lowest</span>`}</span><b>${rs(x.rate)}</b></span><span class="row mut"><span>${dt(x.last.date)}, bought ${x.times} ${x.times === 1 ? 'time' : 'times'}</span><span>${i ? rs(x.rate - r[0].rate) + ' more' : ''}</span></span></button>`)}</div>`) : h`<p class="card mut">${q ? 'No material matches.' : 'Prices appear here after the first purchases.'}</p>`; };
const gone = () => h`${top('Not found')}<main><p class="card">This entry is no longer here.</p>${goBtn('Go to sites', 'sites')}</main>`;
const receiptText = (p) => `Payment details\nAmount: ${rs(p.amount)}\nTo: ${p.vendor ? nm('vendors', p.vendor) : p.payee}\nSite: ${nm('sites', p.site)}\nDate: ${dt(p.date)}\nPaid by: ${p.mode}${p.ref ? '\nReference: ' + p.ref : ''}`;

/* ---------- forms ---------- */
const ROLES = { owner: 'Owner', engineer: 'Site engineer', customer: 'Customer', off: 'No access' };
const inp = (l, k, type = 'text', x = {}) => h`<div class="f"><label for="i-${k}">${l}</label><input id="i-${k}" data-k="${k}" type="${type === 'num' ? 'number' : type}" ${type === 'num' ? h`inputmode="decimal" step="any" min="0"` : ''} value="${F.v[k] ?? ''}" placeholder="${x.ph || ''}">${x.hint && h`<span class="hint">${x.hint}</span>`}</div>`;
const sel = (l, k, o) => h`<div class="f"><label for="i-${k}">${l}</label><select id="i-${k}" data-k="${k}">${(o.includes(F.v[k]) || !F.v[k] ? o : [F.v[k], ...o]).map((x) => h`<option ${F.v[k] === x ? 'selected' : ''}>${x}</option>`)}</select></div>`;
const pick = (l, k, t) => h`<div class="f"><span class="lb" id="l-${k}">${l}</span><button type="button" class="pk" data-a="pick" data-k="${k}" data-t="${t}" aria-labelledby="l-${k} v-${k}"><span id="v-${k}" class="${F.v[k] ? '' : 'mut'}">${F.v[k] ? nm(t, F.v[k]) : 'Choose or add new'}</span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 9l7 7 7-7"/></svg></button></div>`;
const two = (a, b) => h`<div class="two">${a}${b}</div>`;
const unit = (v) => by('materials', v.material)?.unit || 'unit';
const need = (v, o) => { for (const [k, m] of Object.entries(o)) if (v[k] == null || String(v[k]).trim() === '') return m; };
const pos = (v, k, m) => num(v[k]) > 0 ? null : m;
const only = (v, ks) => Object.fromEntries(ks.map((k) => [k, v[k] === '' || v[k] === undefined ? null : v[k]]));
const text = (o, ks) => { for (const k of ks) o[k] = (o[k] || '').trim(); return o; };
const offers = (v) => D.contracts.filter((c) => c.site === v.site && c.material === v.material);
const last = (v) => newest(D.purchases.filter((p) => p.material === v.material && p.id !== v.id && p.status !== 'returned'))[0];
const useContract = (v, c) => { v.src = 'contract'; v.contract = c.id; v.vendor = c.vendor; v.rate = c.rate; };
const taxed = (v) => ({ ...v, gst: v.tax ? v.gst : 0 });
const leftOf = (v) => r2((v.split === 'percent' ? 100 : num(v.base)) - sum(v.stages, (s) => num(s.v)));
const leftText = (v) => { if (!v.stages.length) return 'Add the stages, or start from the usual ones and change them.'; const l = leftOf(v), t = (n) => v.split === 'percent' ? `${Math.abs(n)}%${num(v.base) ? ` (${rs(Math.abs(num(v.base) * n / 100))})` : ''}` : rs(Math.abs(n)); return Math.abs(l) < 0.05 ? 'The full budget is split.' : l > 0 ? `${t(l)} left to split.` : `${t(l)} too much.`; };
const stageNote = (v, s) => !num(s.v) || !num(v.base) ? '' : v.split === 'percent' ? rs(stageAmt(v, s)) : r2(num(s.v) / num(v.base) * 100) + '% of the budget';
const withUnit = (l, k) => h`<div class="f"><label for="i-${k}">${l}</label><div class="un"><input id="i-${k}" data-k="${k}" type="number" inputmode="decimal" step="any" min="0" value="${F.v[k] || ''}"><select data-k="${k}_in" aria-label="${l}: counted in">${['%', '₹'].map((x) => h`<option ${F.v[k + '_in'] === x ? 'selected' : ''}>${x}</option>`)}</select></div></div>`;
function paintForm() { if (F.f === 'multi' && $('#msum')) { $('#msum').innerHTML = out(h`${mSum(F.v)}`); for (const i of F.v.L) { $('#lt-' + i).textContent = rs(amt(mLine(F.v, i))); $('#ch-' + i).textContent = cheaper(F.v['m' + i], F.v.vendor, F.v['r' + i]); } return; } if (F.f === 'purchase' && $('#chp')) { $('#chp').textContent = cheaper(F.v.material, F.v.vendor, F.v.rate, F.v.id); return; } if (F.f !== 'site' || !$('#calc')) return; $('#calc').innerHTML = out(quoteTable(taxed(F.v))); $('#left').textContent = leftText(F.v); F.v.stages.forEach((s, i) => { const e = $('#sa-' + i); if (e) e.textContent = stageNote(F.v, s); }); }
/* One bill from one vendor, with many lines. Every line has its own site and is saved as a purchase of that site. */
const mGst = (v, i) => v['g' + i] ?? taxOf(v['m' + i]).gst;
const mLine = (v, i) => ({ site: v['s' + i], material: v['m' + i], qty: num(v['q' + i]), rate: num(v['r' + i]), gst: v.tax && v['m' + i] ? num(mGst(v, i)) : 0 });
const mSum = (v) => { const g = groupBy(v.L.map((i) => ({ ...mLine(v, i), got: v['t' + i] === 'done' })).filter((x) => x.site && amt(x)), 'site'); return g.length ? g.map((x) => h`<div class="row"><span>${nm('sites', x.k)} <br><span class="mut">${count(x.l.length, 'material')}, ${x.l.filter((y) => y.got).length} delivered</span></span><b>${rs(x.n)}</b></div>`) : h`<span class="mut">Each line is saved under its own site.</span>`; };
const mRate = (v, i) => { const s = v['s' + i], m = v['m' + i], c = D.contracts.find((x) => x.site === s && x.material === m && x.vendor === v.vendor && (!x.until || x.until >= today())), l = newest(D.purchases.filter((p) => p.material === m && p.vendor === v.vendor && p.status !== 'returned'))[0]; return c?.rate || l?.rate || ''; };
const tick = (v, id, name, sub) => h`<label class="it ck"><input type="checkbox" data-tick="${id}" ${v.sites.includes(id) ? 'checked' : ''}><span><b>${name}</b>${sub && h`<br><span class="mut">${sub}</span>`}</span></label>`;
const FORMS = {
  multi: { name: 'vendor bill', table: 'purchases', init: (v) => ({ L: [1], n: 1, s1: v.site || (D.sites.length === 1 ? D.sites[0].id : ''), vendor: null, date: today(), bill_no: '', note: '', t1: 'later', e1: today(), pay: 'later', mode: 'UPI', remind: day(7), ids: {}, ...v, site: null }),
    total: (v) => rs(sum(v.L, (i) => amt(mLine(v, i)))),
    body: (v) => h`${pick('Vendor', 'vendor', 'vendors')}${two(inp('Bill date', 'date', 'date'), inp('Bill number (optional)', 'bill_no'))}
      <h2>Materials</h2>${v.L.map((i, x) => { const m = v['m' + i], u = by('materials', m)?.unit || 'unit'; return h`<div class="card ln"><div class="row"><b>${x + 1}.</b>${v.L.length > 1 && h`<button type="button" class="rm" data-a="dropLine" data-id="${i}" aria-label="Remove material ${x + 1}">Remove</button>`}</div>
        <div class="f"><label for="i-s${i}">Site</label><select id="i-s${i}" data-k="s${i}"><option value="">Choose a site</option>${D.sites.map((s) => h`<option value="${s.id}" ${v['s' + i] === s.id ? 'selected' : ''}>${s.name}</option>`)}</select></div>
        ${pick('Material', 'm' + i, 'materials')}${two(inp(`Quantity (${plural(u, 2)})`, 'q' + i, 'num'), inp(`Rate (₹ per ${u})`, 'r' + i, 'num'))}
        <p class="hint amb" id="ch-${i}">${cheaper(m, v.vendor, v['r' + i])}</p>
        ${v.tax && m && h`<div class="f"><label for="i-g${i}">GST (%)</label><input id="i-g${i}" data-k="g${i}" type="number" inputmode="decimal" step="any" min="0" value="${mGst(v, i)}"></div>`}
        <div class="f"><span class="lb">Delivery of this material</span><div class="seg"><button type="button" data-a="opt" data-k="t${i}" data-id="later" aria-pressed="${v['t' + i] === 'later'}">Not delivered</button><button type="button" data-a="opt" data-k="t${i}" data-id="done" aria-pressed="${v['t' + i] === 'done'}">Delivered</button></div></div>
        ${v['t' + i] === 'later' && inp('Expected delivery date', 'e' + i, 'date')}
        <div class="row"><span class="mut">Amount</span><b id="lt-${i}">${rs(amt(mLine(v, i)))}</b></div></div>`; })}
      <button type="button" class="b s" data-a="addLine">Add another material or site</button>
      <label class="ck"><input type="checkbox" id="i-tax" data-k="tax" ${v.tax ? 'checked' : ''}>Include GST</label>
      <h2>Amount for each site</h2><div class="card" id="msum" style="display:flex;flex-direction:column;gap:10px">${mSum(v)}</div>
      ${owner() && h`<div class="f"><span class="lb">Payment</span><div class="seg"><button type="button" data-a="opt" data-k="pay" data-id="later" aria-pressed="${v.pay === 'later'}">Pay later</button><button type="button" data-a="opt" data-k="pay" data-id="now" aria-pressed="${v.pay === 'now'}">Full bill paid</button></div></div>${v.pay === 'now' ? sel('Paid by', 'mode', MODES) : inp('Remind me to pay on', 'remind', 'date', { hint: 'It shows in Reminders. Leave it empty for no reminder.' })}`}
      <div class="f"><label for="i-file">Bill photo or PDF</label><input id="i-file" type="file" accept="image/*,application/pdf">${F.prep ? h`<div class="ind"><i></i></div><span class="hint">Preparing the bill</span>` : (F.blob || v.photo) && h`<span class="hint">${F.blob?.type === 'application/pdf' ? 'PDF' : 'Photo'} added. Choose another to replace it.</span>`}</div>
      ${inp('Note (optional)', 'note')}`,
    check: (v) => { const e = need(v, { vendor: 'Choose a vendor.', date: 'Choose the bill date.' }); if (e) return e;
      for (const [x, i] of v.L.entries()) { const l = mLine(v, i), n = `Material ${x + 1}: `; if (!l.site) return n + 'choose the site.'; if (!l.material) return n + 'choose the material.'; if (!(l.qty > 0)) return n + 'type a quantity above 0.'; if (!(l.rate > 0)) return n + 'type a rate above 0.'; if (v.tax && !(l.gst >= 0 && l.gst <= 100)) return n + 'the GST must be between 0 and 100.'; if (v['t' + i] === 'later' && !v['e' + i]) return n + 'choose the expected delivery date.'; }
      return F.prep ? 'The bill photo is still being prepared. Try again in a moment.' : askTwin(v, twinBill(v, v.vendor, v.bill_no) || v.L.map((i) => twinLine(v, { ...mLine(v, i), vendor: v.vendor, date: v.date })).find(Boolean)); },
    save: async (v) => {
      const lines = v.L.map((i) => ({ i, ...mLine(v, i) })), sites = [...new Set(lines.map((x) => x.site))], past = v.date > today() ? today() : v.date, key = (k) => (v.ids[k] ||= uid());
      if (F.blob) { v.photo = await Store.addFile(sites.length === 1 ? sites[0] : null, 'Material bills', F.blob, `${v.date} Bill ${v.bill_no.trim() ? v.bill_no.trim() + ' ' : ''}${nm('vendors', v.vendor)}${F.blob.type === 'application/pdf' ? '.pdf' : '.jpg'}`, v.vendor); F.blob = null; }
      for (const { i, ...l } of lines) {
        const id = key('p' + i), c = D.contracts.find((x) => x.site === l.site && x.material === l.material && x.vendor === v.vendor && num(x.rate) === l.rate)?.id || null;
        await Store.put('purchases', { id, ...l, vendor: v.vendor, contract: c, date: v.date, note: v.note.trim(), photo: v.photo || null, status: owner() ? 'approved' : 'waiting', owner_note: '', created_by: ME.id, bill: v.id, bill_no: v.bill_no.trim() });
        await Store.put('deliveries', { id: key('d' + i), site: l.site, material: l.material, vendor: v.vendor, contract: c, qty: l.qty, due: v['t' + i] === 'later' ? v['e' + i] : v.date, delivered_on: v['t' + i] === 'later' ? null : past, note: '', purchase: id });
        if (owner() && v.pay === 'now') await Store.put('payments', { id: key('y' + i), site: l.site, vendor: v.vendor, payee: '', amount: amt(l), date: past, mode: v.mode, ref: '', purchase: id });
      }
      if (owner() && v.pay === 'later' && v.remind) for (const s of sites) await Store.put('reminders', { id: key('r' + s), site: s, kind: 'vendor', vendor: v.vendor, purchase: v.id, amount: r2(sum(lines.filter((x) => x.site === s), amt)), due: v.remind, note: v.bill_no.trim() ? 'Bill ' + v.bill_no.trim() : '', done_on: null });
      toast(owner() ? 'Bill saved' : 'Bill sent for approval'); },
    after: (v) => go('vbill', { vendor: v.vendor, site: null }, true) },
  purchase: { name: 'purchase', table: 'purchases',
    init: (v) => ({ qty: '', rate: '', date: today(), src: 'new', contract: null, note: '', photo: null, status: owner() ? 'approved' : 'waiting', owner_note: '', created_by: ME.id, track: v.delivery ? 'done' : 'later', due: today(), pay: 'later', mode: 'UPI', remind: day(7), ...v }),
    edit: (v) => ({ ...v, src: v.contract ? 'contract' : 'new', tax: num(v.gst) > 0, ...((x) => ({ track: x ? x.delivered_on ? 'done' : 'later' : '', due: x?.due || today(), got_on: x?.delivered_on }))(shipOf(v.id)), pay: leftOn(v) > 0 ? 'later' : 'paid', mode: 'UPI', remind: D.reminders.find((x) => x.purchase === v.id && !x.done_on)?.due || '' }),
    total: (v) => rs(amt(taxed(v))),
    body: (v) => { const os = v.material ? offers(v) : [], c = by('contracts', v.contract), l = v.material && last(v);
      return h`${pick('Material', 'material', 'materials')}
      ${v.material && h`<div class="f"><span class="lb">Rate</span><div class="seg"><button type="button" data-a="src" data-id="contract" aria-pressed="${v.src === 'contract'}">Use contract (${os.length})</button><button type="button" data-a="src" data-id="new" aria-pressed="${v.src === 'new'}">New entry</button></div></div>
      ${v.src === 'contract' ? os.length ? os.map((o) => h`<button type="button" class="ch" data-a="contract" data-id="${o.id}" aria-pressed="${v.contract === o.id}"><span class="row"><b>${nm('vendors', o.vendor)}</b><b>${rs(o.rate)} per ${unit(v)}</b></span><span class="mut">${qt(Math.max(0, o.qty - used(o, v.id)))} of ${qu(o.qty, o.material)} left${o.until && o.until < today() ? h`, <b class="warn">ended ${dt(o.until)}</b>` : ''}</span></button>`) : h`<p class="note">No contract for this material on this site. Choose New entry and type the rate.</p>` : pick('Vendor', 'vendor', 'vendors')}
      ${(v.src === 'new' || c) && h`${two(inp(`Quantity (${plural(unit(v), 2)})`, 'qty', 'num'), inp(`Rate (₹ per ${unit(v)})`, 'rate', 'num'))}<p class="hint" id="live">${live(v)}</p><p class="hint amb" id="chp">${cheaper(v.material, v.vendor, v.rate, v.id)}</p>
      ${v.src === 'new' && l && h`<p class="hint">Last rate: ${rs(l.rate)} from ${nm('vendors', l.vendor)}, ${dt(l.date)}</p>`}
      ${v.src === 'new' && owner() && h`<label class="ck"><input type="checkbox" id="i-mk" data-k="mk" ${v.mk ? 'checked' : ''}>Save this rate as a contract too</label>${v.mk && inp(`Agreed total quantity (${plural(unit(v), 2)})`, 'cqty', 'num')}`}
      <label class="ck"><input type="checkbox" id="i-tax" data-k="tax" ${v.tax ? 'checked' : ''}>Include GST</label>${v.tax && inp('GST (%)', 'gst', 'num', { hint: `Usual rate for ${nm('materials', v.material)}: ${taxOf(v.material).gst}%${taxOf(v.material).hsn && `, HSN ${taxOf(v.material).hsn}`}. Type the rate printed on the bill if it is different.` })}
      ${inp('Purchase date', 'date', 'date')}
      <div class="f"><span class="lb">Material</span><div class="seg"><button type="button" data-a="opt" data-k="track" data-id="later" aria-pressed="${v.track === 'later'}">Not delivered yet</button><button type="button" data-a="opt" data-k="track" data-id="done" aria-pressed="${v.track === 'done'}">Delivered</button></div></div>
      ${v.track === 'later' && inp('Expected delivery date', 'due', 'date', { hint: 'It shows in Deliveries until someone marks it delivered.' })}
      ${owner() && (v.pay === 'paid' ? h`<p><b>Payment:</b> this bill is fully paid.</p>` : h`<div class="f"><span class="lb">Payment</span><div class="seg"><button type="button" data-a="opt" data-k="pay" data-id="later" aria-pressed="${v.pay === 'later'}">Pay later</button><button type="button" data-a="opt" data-k="pay" data-id="now" aria-pressed="${v.pay === 'now'}">Paid now</button></div></div>${v.pay === 'now' ? sel('Paid by', 'mode', MODES) : inp('Remind me to pay on', 'remind', 'date', { hint: 'It shows in Reminders. Leave it empty for no reminder.' })}`)}
      <div class="f"><label for="i-file">Bill photo or PDF</label><input id="i-file" type="file" accept="image/*,application/pdf">${F.prep ? h`<div class="ind"><i></i></div><span class="hint">Preparing the bill</span>` : (F.blob || v.photo) && h`<span class="hint">${F.blob?.type === 'application/pdf' ? 'PDF' : 'Photo'} added. Choose another to replace it.</span>`}</div>
      ${inp('Note (optional)', 'note')}`}`}`; },
    check: (v) => need(v, { material: 'Choose a material.' }) || (v.src === 'contract' && !v.contract ? 'Choose a contract, or use New entry.' : null) || need(v, { vendor: 'Choose a vendor.', date: 'Choose the purchase date.' }) || pos(v, 'qty', 'Type a quantity above 0.') || pos(v, 'rate', 'Type a rate above 0.') || (v.src === 'new' && v.mk ? pos(v, 'cqty', 'Type the agreed total quantity.') : null) || (v.tax && !(num(v.gst) > 0 && num(v.gst) <= 100) ? 'Type the GST percentage on the bill.' : null) || (v.track === 'later' ? need(v, { due: 'Choose the expected delivery date.' }) : null) || (F.old ? null : askTwin(v, twinLine(v, v))),
    save: async (v) => {
      if (F.blob) { v.photo = await Store.addFile(v.site, 'Material bills', F.blob, `${v.date} ${nm('materials', v.material)} ${nm('vendors', v.vendor)}${F.blob.type === 'application/pdf' ? '.pdf' : '.jpg'}`, v.vendor); F.blob = null; }
      let contract = v.src === 'contract' ? v.contract : null;
      if (v.src === 'new' && v.mk && owner()) { v.newC ||= uid(); await Store.put('contracts', { id: v.newC, site: v.site, material: v.material, vendor: v.vendor, qty: num(v.cqty), rate: num(v.rate), start: v.date, until: null, terms: '' }); contract = v.newC; }
      await Store.put('purchases', { ...text(only(v, ['id', 'site', 'material', 'vendor', 'date', 'note', 'photo', 'status', 'owner_note', 'created_by', 'bill', 'bill_no']), ['note', 'owner_note']), contract, qty: num(v.qty), rate: num(v.rate), gst: v.tax ? num(v.gst) : 0, status: owner() ? v.status : 'waiting' });
      const p = by('purchases', v.id), x = by('deliveries', v.delivery) || shipOf(v.id);
      if (v.track) { v.ship ||= x?.id || uid(); await Store.put('deliveries', { note: '', due: v.date, ...(x || {}), id: v.ship, site: v.site, material: v.material, vendor: v.vendor, contract, qty: num(v.qty), purchase: v.id, ...(v.track === 'later' ? { due: v.due, delivered_on: null } : { delivered_on: x?.delivered_on || v.got_on || (v.date > today() ? today() : v.date) }) }); }
      if (owner()) {
        const r = D.reminders.find((y) => y.purchase === v.id && !y.done_on);
        if (v.pay === 'now') { const a = r2(amt(p) - sum(D.payments.filter((y) => y.purchase === v.id && y.id !== v.payId), (y) => num(y.amount))); v.payId ||= uid(); if (a > 0) await Store.put('payments', { id: v.payId, site: v.site, vendor: v.vendor, payee: '', amount: a, date: v.date > today() ? today() : v.date, mode: v.mode, ref: '', purchase: v.id }); if (r) await Store.put('reminders', { ...r, done_on: today() }); }
        else if (v.pay === 'later' && v.remind) { v.remId ||= r?.id || uid(); await Store.put('reminders', { note: '', ...(r || {}), id: v.remId, site: v.site, kind: 'vendor', vendor: v.vendor, purchase: v.id, amount: amt(p), due: v.remind, done_on: null }); }
        else if (r) await Store.put('reminders', { ...r, done_on: today() });
      }
      toast(owner() ? 'Purchase saved' : 'Purchase sent for approval');
    } },
  contract: { name: 'contract', table: 'contracts', init: (v) => ({ start: today(), terms: 'Pay within 15 days', ...v }), total: (v) => rs(amt(v)),
    body: (v) => h`${pick('Material', 'material', 'materials')}${pick('Vendor', 'vendor', 'vendors')}${two(inp(`Agreed quantity (${plural(unit(v), 2)})`, 'qty', 'num'), inp(`Rate (₹ per ${unit(v)})`, 'rate', 'num'))}${two(inp('Start date', 'start', 'date'), inp('Valid until', 'until', 'date'))}${sel('Payment terms', 'terms', ['Pay within 15 days', 'Pay on delivery', 'Pay within 30 days', 'Advance'])}`,
    check: (v) => need(v, { material: 'Choose a material.', vendor: 'Choose a vendor.' }) || pos(v, 'qty', 'Type the agreed quantity.') || pos(v, 'rate', 'Type the agreed rate.') || (v.start && v.until && v.until < v.start ? 'The end date is before the start date.' : null),
    save: (v) => Store.put('contracts', { ...only(v, ['id', 'site', 'material', 'vendor', 'start', 'until', 'terms']), qty: num(v.qty), rate: num(v.rate) }) },
  delivery: { name: 'delivery', table: 'deliveries', init: (v) => ({ due: day(1), delivered_on: null, note: '', contract: null, ...v }),
    body: (v) => h`${pick('Material', 'material', 'materials')}${pick('Vendor', 'vendor', 'vendors')}${two(inp(`Quantity (${plural(unit(v), 2)})`, 'qty', 'num'), inp('Delivery date', 'due', 'date'))}${inp('Note for the site (optional)', 'note', 'text', { ph: 'Example: unload near the gate' })}<p class="hint">It stays in the Deliveries list until someone marks it delivered. Late ones show in red on the first screen.</p>`,
    check: (v) => need(v, { material: 'Choose a material.', vendor: 'Choose a vendor.', due: 'Choose the delivery date.' }) || pos(v, 'qty', 'Type a quantity above 0.'),
    save: (v) => { const c = D.contracts.find((x) => x.site === v.site && x.material === v.material && x.vendor === v.vendor); return Store.put('deliveries', { ...text(only(v, ['id', 'site', 'material', 'vendor', 'due', 'delivered_on', 'note', 'purchase']), ['note']), contract: c?.id || null, qty: num(v.qty) }); } },
  fund: { name: 'money received', table: 'funds', init: (v) => ({ date: today(), mode: 'Bank transfer', stage: 'Advance', ...v }),
    body: () => h`${inp('Amount (₹)', 'amount', 'num')}${sel('Payment for', 'stage', quoteOf(F.v.site)?.stages.length ? ['Advance', ...quoteOf(F.v.site).stages.map((x) => x.n), 'Extra work', 'Other'] : ['Advance', 'Foundation complete', 'Plinth complete', 'Structure complete', 'Finishing complete', 'Extra work', 'Other'])}${inp('Date received', 'date', 'date')}${sel('Received by', 'mode', MODES)}${inp('Reference or cheque number (optional)', 'ref')}`,
    check: (v) => pos(v, 'amount', 'Type the amount received.') || need(v, { date: 'Choose the date.' }),
    save: (v) => Store.put('funds', { ...text(only(v, ['id', 'site', 'date', 'stage', 'mode', 'ref']), ['ref']), amount: num(v.amount) }) },
  payment: { name: 'payment', table: 'payments', init: (v) => ({ date: today(), mode: 'UPI', kind: 'vendor', payee: 'Labour', ...v }), edit: (v) => ({ ...v, kind: v.vendor ? 'vendor' : 'other' }),
    body: (v) => h`<div class="seg"><button type="button" data-a="kind" data-id="vendor" aria-pressed="${v.kind === 'vendor'}">Material vendor</button><button type="button" data-a="kind" data-id="other" aria-pressed="${v.kind === 'other'}">Labour or other</button></div>${v.kind === 'vendor' ? pick('Vendor', 'vendor', 'vendors') : inp('Paid for', 'payee', 'text', { ph: 'Example: labour, transport' })}${inp('Amount paid (₹)', 'amount', 'num')}${inp('Date paid', 'date', 'date')}${sel('Paid by', 'mode', MODES)}${inp('Transaction number (optional)', 'ref')}<p class="hint">This records a payment you have already made. It does not send money.</p>`,
    check: (v) => (v.kind === 'vendor' ? need(v, { vendor: 'Choose a vendor.' }) : need(v, { payee: 'Type what this was for.' })) || pos(v, 'amount', 'Type the amount paid.') || need(v, { date: 'Choose the date.' }),
    save: (v) => Store.put('payments', { ...text(only(v, ['id', 'site', 'date', 'mode', 'ref', 'payee', 'purchase']), ['ref', 'payee']), amount: num(v.amount), vendor: v.kind === 'vendor' ? v.vendor : null, ...(v.kind === 'vendor' ? { payee: '' } : {}) }),
    after: async (v) => { const r = by('reminders', v.reminder); if (r && !(r.purchase && remAmt(r) > 0)) await Store.put('reminders', { ...r, done_on: today() }); go('receipt', { id: v.id }, true); } },
  payall: { name: 'payment', table: 'payments', init: (v) => ({ date: today(), mode: 'UPI', ref: '', ids: {}, ...v }), total: (v) => rs(vendorBills(v.vendor, v.site).due),
    body: (v) => { const b = vendorBills(v.vendor, v.site); return h`<div class="card"><p class="mut">Full payment to</p><h2 style="margin:2px 0 10px">${nm('vendors', v.vendor)}</h2>${b.open.map((x) => h`<div class="row" style="margin-top:8px"><span>${nm('materials', x.p.material)}, ${sd(x.p.date)}${!v.site && h` <span class="mut">${nm('sites', x.p.site)}</span>`}</span><b>${rs(x.left)}</b></div>`)}</div>${inp('Date paid', 'date', 'date')}${sel('Paid by', 'mode', MODES)}${inp('Transaction number (optional)', 'ref')}<p class="hint">Send the money first, in your UPI or bank app. Saving here marks all these bills as paid. It does not send money.</p>`; },
    check: (v) => need(v, { date: 'Choose the date.' }) || (vendorBills(v.vendor, v.site).due > 0 ? null : 'Nothing is pending for this vendor.'),
    save: async (v) => { const b = vendorBills(v.vendor, v.site); v.done ||= [];
      for (const x of b.sites) { const id = v.ids[x.s.id] ||= uid(); await Store.put('payments', { id, site: x.s.id, vendor: v.vendor, payee: '', amount: x.d, date: v.date, mode: v.mode, ref: (v.ref || '').trim(), purchase: null }); if (!v.done.includes(id)) v.done.push(id); }
      for (const r of D.reminders.filter((y) => !y.done_on && y.kind === 'vendor' && y.vendor === v.vendor && b.sites.some((x) => x.s.id === y.site))) await Store.put('reminders', { ...r, done_on: today() }); },
    after: (v) => go('paidall', { ids: v.done }, true) },
  daily: { name: 'daily report', table: 'daily', init: (v) => ({ date: today(), work: '', workers: '', crew: '', next: '', note: '', share: true, photos: [], created_by: ME.id, by: ME.name, ...v }), edit: (v) => ({ ...v, workers: num(v.workers) || '', photos: [...(v.photos || [])] }),
    body: (v) => h`${inp('Date', 'date', 'date')}<div class="f"><label for="i-work">Work done today</label><textarea id="i-work" data-k="work" rows="4" maxlength="3000" placeholder="Example: column concrete for first floor finished">${v.work || ''}</textarea></div>${inp('Workers present', 'workers', 'num')}${inp('Who (optional)', 'crew', 'text', { ph: '2 masons, 4 helpers' })}${inp('Plan for tomorrow (optional)', 'next')}
      <div class="f"><label for="i-pics">Photos, up to 12</label><input id="i-pics" type="file" accept="image/*" multiple>${F.prep && h`<div class="ind"><i></i></div><span class="hint">Preparing the photos</span>`}</div>
      ${(v.photos.length > 0 || (F.pics || []).length > 0) && h`<div class="ps">${v.photos.map((i) => h`<div><img class="photo" data-photo="${i}" alt="Site photo"><button type="button" class="rm" data-a="dropPic" data-id="${i}">Remove</button></div>`)}${(F.pics || []).map((p, i) => h`<div><img class="photo ok" src="${p.url}" alt="New site photo"><button type="button" class="rm" data-a="dropPic" data-n="${i}">Remove</button></div>`)}</div>`}
      <label class="ck"><input type="checkbox" id="i-share" data-k="share" ${v.share ? 'checked' : ''}>Show this report to the customer</label>${inp('Office note (the customer never sees this)', 'note')}`,
    check: (v) => need(v, { date: 'Choose the date.', work: 'Type the work done.' }) || (num(v.workers) < 0 ? 'The number of workers is not right.' : null),
    save: async (v) => { for (const p of F.pics || []) { p.id ||= await Store.addFile(v.site, 'Site photos', p.blob, `${v.date} ${nm('sites', v.site)} ${p.n}.jpg`); if (!v.photos.includes(p.id)) v.photos.push(p.id); }
      await Store.put('daily', { ...text(only(v, ['id', 'site', 'date', 'work', 'crew', 'next', 'note', 'created_by', 'by']), ['work', 'crew', 'next', 'note']), workers: num(v.workers), share: !!v.share, photos: v.photos.slice(0, 12) }); (F.pics || []).forEach((p) => URL.revokeObjectURL(p.url)); F.pics = null; },
    after: (v) => go('daily', { id: v.id }, true) },
  reminder: { name: 'reminder', table: 'reminders', init: (v) => ({ kind: 'vendor', due: day(1), note: '', amount: '', done_on: null, purchase: null, site: D.sites.length === 1 ? D.sites[0].id : '', ...v }),
    body: (v) => h`<div class="seg"><button type="button" data-a="kind" data-id="vendor" aria-pressed="${v.kind === 'vendor'}">Pay vendor</button><button type="button" data-a="kind" data-id="customer" aria-pressed="${v.kind === 'customer'}">Ask customer</button><button type="button" data-a="kind" data-id="other" aria-pressed="${v.kind === 'other'}">Other</button></div>
      <div class="f"><label for="i-site">Site</label><select id="i-site" data-k="site"><option value="">Choose a site</option>${D.sites.map((s) => h`<option value="${s.id}" ${v.site === s.id ? 'selected' : ''}>${s.name}</option>`)}</select></div>${v.kind === 'vendor' && pick('Vendor', 'vendor', 'vendors')}
      ${v.purchase && by('purchases', v.purchase) ? h`<p>For the bill of ${nm('materials', by('purchases', v.purchase).material)}: <b>${payText(by('purchases', v.purchase))}</b></p>` : inp('Amount (₹, optional)', 'amount', 'num')}${inp('Remind me on', 'due', 'date')}${inp('Note', 'note', 'text', { ph: 'Example: call before 10 am' })}<p class="hint">Reminders show on the first screen. For an alarm on your phone, use Add to Google Calendar on the reminder.</p>`,
    check: (v) => need(v, { site: 'Choose a site.' }) || (v.kind === 'vendor' ? need(v, { vendor: 'Choose a vendor.' }) : v.kind === 'other' ? need(v, { note: 'Type what to remember.' }) : null) || need(v, { due: 'Choose the date.' }) || (num(v.amount) < 0 ? 'The amount cannot be below 0.' : null),
    save: (v) => Store.put('reminders', { ...text(only(v, ['id', 'site', 'kind', 'due', 'note', 'done_on', 'purchase']), ['note']), vendor: v.kind === 'vendor' ? v.vendor : null, amount: num(v.amount) }) },
  site: { name: 'site', table: 'sites', init: (v) => ({ start: today(), split: 'percent', stages: [], extras: [], cont_in: '%', disc_in: '₹', ...v }), edit: (v) => { const m = by('site_money', v.id) || {}, q = by('quotes', v.id); return { split: 'percent', cont_in: '%', disc_in: '₹', base: num(m.contract_value) || '', ...(q || {}), ...v, stages: (q?.stages || []).map((x) => ({ ...x })), extras: q ? extrasOf(q).map((x) => ({ ...x })) : [], tax: num(q?.gst) > 0 }; }, total: (v) => rs(quoteSum(taxed(v)).total),
    body: () => h`${inp('Site name', 'name', 'text', { ph: 'Example: Residence, G+2' })}${inp('Site address', 'address')}${inp('Customer name', 'customer')}${inp('Customer mobile', 'mobile', 'tel')}${two(inp('Start date', 'start', 'date'), inp('Finish date', 'finish', 'date'))}
      <h2>Budget and stages</h2>${inp('Site budget (₹)', 'base', 'num', { hint: 'The work value agreed with the customer, before GST.' })}
      <div class="f"><span class="lb">Split into stages by</span><div class="seg"><button type="button" data-a="split" data-id="percent" aria-pressed="${F.v.split === 'percent'}">Percentage</button><button type="button" data-a="split" data-id="amount" aria-pressed="${F.v.split !== 'percent'}">Amount (₹)</button></div></div>
      ${F.v.stages.map((s, i) => h`<div class="sg"><input data-st="${i}" data-sk="n" value="${s.n}" placeholder="Stage name" aria-label="Stage ${i + 1} name" maxlength="80"><input data-st="${i}" data-sk="v" value="${s.v ?? ''}" type="number" inputmode="decimal" step="any" min="0" placeholder="${F.v.split === 'percent' ? '%' : '₹'}" aria-label="Stage ${i + 1} ${F.v.split === 'percent' ? 'percentage' : 'amount'}"><button type="button" data-a="dropStage" data-id="${i}" aria-label="Remove stage ${i + 1}">×</button><span class="mut" id="sa-${i}">${stageNote(F.v, s)}</span></div>`)}
      <p class="hint" id="left">${leftText(F.v)}</p>
      <div class="two"><button type="button" class="b s sm" data-a="addStage">Add stage</button>${!F.v.stages.length && h`<button type="button" class="b s sm" data-a="usual">Use usual stages</button>`}</div>
      <h2>Additional costs</h2><p class="hint" style="margin-top:-8px">Work outside the site budget, for example interior, compound wall or borewell.</p>
      <datalist id="xl">${['Interior', 'Modular kitchen', 'Compound wall', 'Borewell', 'Sump and septic tank', 'Plan approval', 'Electricity connection', 'Lift', 'Solar', 'Landscaping'].map((x) => h`<option value="${x}">`)}</datalist>
      ${F.v.extras.map((s, i) => h`<div class="sg"><input data-xt="${i}" data-sk="n" list="xl" value="${s.n}" placeholder="What for, example: Interior" aria-label="Additional cost ${i + 1} name" maxlength="80"><input data-xt="${i}" data-sk="v" value="${s.v ?? ''}" type="number" inputmode="decimal" step="any" min="0" placeholder="₹" aria-label="Additional cost ${i + 1} amount"><button type="button" data-a="dropExtra" data-id="${i}" aria-label="Remove additional cost ${i + 1}">×</button></div>`)}
      <button type="button" class="b s sm" data-a="addExtra">Add additional cost</button>
      ${withUnit('Contingency (optional)', 'cont')}${withUnit('Discount (optional)', 'disc')}
      <label class="ck"><input type="checkbox" id="i-tax" data-k="tax" ${F.v.tax ? 'checked' : ''}>Include GST</label>${F.v.tax && inp('GST for the customer (%)', 'gst', 'num')}
      <div class="card" id="calc">${quoteTable(taxed(F.v))}</div>`,
    check: (v) => { const l = v.stages.filter((s) => s.n.trim() || num(s.v)), left = leftOf(v); return need(v, { name: 'Type the site name.' }) || (l.some((s) => !s.n.trim()) ? 'Type a name for every stage.' : v.extras.some((s) => num(s.v) && !s.n.trim()) ? 'Type what each additional cost is for.' : v.extras.some((s) => s.n.trim() && !num(s.v)) ? 'Type the amount for each additional cost, or remove it.' : l.some((s) => num(s.v) < 0) || [v.base, v.cont, v.disc, ...v.extras.map((x) => x.v)].some((x) => num(x) < 0) ? 'Amounts cannot be below 0.' : l.length && !(num(v.base) > 0) ? 'Type the site budget first, then split it into stages.' : l.length && Math.abs(left) > (v.split === 'percent' ? 0.05 : 1) ? `The stages do not match the site budget. ${leftText(v)}` : !(num(v.base) > 0) && (v.extras.some((x) => num(x.v)) || num(v.cont) || num(v.disc)) ? 'Type the site budget first.' : quoteSum(v).net < 0 ? 'The discount is more than the budget.' : v.tax && !(num(v.gst) > 0 && num(v.gst) <= 100) ? 'Type the GST percentage.' : null); },
    save: async (v) => { await Store.put('sites', text(only(v, ['id', 'name', 'address', 'customer', 'mobile', 'start', 'finish']), ['name', 'address', 'customer', 'mobile'])); 
      const q = { id: v.id, base: num(v.base), split: v.split, stages: v.stages.filter((s) => s.n.trim()).map((s) => ({ n: s.n.trim(), v: num(s.v), done: s.done || null, plan: s.plan || null })), extras: v.extras.filter((s) => num(s.v)).map((s) => ({ n: s.n.trim(), v: num(s.v) })), extra: r2(sum(v.extras, (s) => num(s.v))), cont: num(v.cont), cont_in: v.cont_in, disc: num(v.disc), disc_in: v.disc_in, gst: v.tax ? num(v.gst) : 0 };
      if (q.base > 0 || by('quotes', v.id)) await Store.put('quotes', q);
      if (owner()) await Store.put('site_money', { id: v.id, contract_value: quoteSum(q).total, budget: q.base }); } },
  person: { get name() { return { customer: 'customer', engineer: 'engineer' }[F?.v?.role] || 'person'; }, table: 'profiles', keep: true, init: (v) => ({ role: owner() ? 'engineer' : 'customer', sites: [], ...v }), edit: (v) => ({ ...v, sites: [...(v.sites || [])] }),
    body: (v) => h`${inp('Name', 'name')}${F.old ? h`<p>Username: <b>${v.username}</b></p>` : inp('Username', 'username', 'text', { hint: 'Letters and numbers, no spaces.' })}${!owner() ? h`<p>This login is for a <b>customer</b>.</p>` : h`<div class="f"><label for="i-role">Access</label><select id="i-role" data-k="role">${Object.entries(ROLES).filter(([k]) => F.old || k !== 'off').map(([k, t]) => h`<option value="${k}" ${v.role === k ? 'selected' : ''}>${t}</option>`)}</select></div>`}${['customer', 'engineer'].includes(v.role) && h`<h2>${v.role === 'customer' ? 'Sites of this customer' : 'Sites this engineer looks after'}</h2>${D.sites.length ? h`<div class="card list">${[...D.sites].sort((a, b) => a.name.localeCompare(b.name)).map((s) => tick(v, s.id, s.name, s.customer || s.address || ''))}</div>` : h`<p class="card mut">Add a site first.</p>`}<p class="hint">${v.role === 'customer' ? 'Tick one site or more. A customer is the person who gave the order for the building. They see only their own site: activity, materials without rates, site details, plans, and their own estimate and payments.' : 'The engineer sees and adds entries only for the ticked sites.'}</p>`}${v.id !== ME.id && inp(F.old ? 'New starting password (only to reset it)' : 'Starting password, at least 8 characters', 'pass', 'text', { hint: 'They must choose their own at first login.' })}<p class="hint">Changing the team needs internet.</p>`,
    check: (v) => need(v, { name: 'Type a name.', username: 'Type a username.' }) || (v.role === 'customer' && !v.sites.length ? 'Choose the site of this customer.' : null) || ((!F.old || v.pass) && String(v.pass || '').length < 8 ? 'Use at least 8 characters for the starting password.' : null),
    save: async (v) => { if (waiting()) await sync(); const a = await api({ action: 'user', user: only(v, ['id', 'name', 'username', 'role', 'sites']), key: v.pass ? await keyOf(v.username, v.pass) : null }); await commit({ ...ST, D: { ...D, profiles: a.profiles } }); } },
  assign: { name: 'site engineer', table: 'profiles', init: (v) => ({ ...v, sites: team('engineer', v.site).map((p) => p.id) }),
    body: (v) => { const l = D.profiles.filter((p) => p.role === 'engineer'); return h`<p>Tick who looks after this site. With nobody ticked, only the owner sees it.</p>${l.length ? h`<div class="card list">${l.map((p) => tick(v, p.id, p.name, count((p.sites || []).length, 'site')))}</div>` : h`<p class="card mut">No engineer yet.</p>`}${goBtn('Add engineer', 'form', { f: 'person', role: 'engineer', sites: [v.site] }, 's')}`; },
    check: () => null, save: async (v) => { if (waiting()) await sync(); const a = await api({ action: 'assign', site: v.site, users: v.sites }); await commit({ ...ST, D: { ...D, profiles: a.profiles } }); } },
  material: { name: 'material', table: 'materials', init: (v) => ({ unit: 'bag', ...v }), body: () => h`${inp('Material name', 'name')}<div class="f"><label for="i-u">Counted in</label><select id="i-u" data-u="i-unit">${unitList(F.v.unit)}</select><input id="i-unit" data-k="unit" ${UNITS.some(([k]) => k === F.v.unit) ? 'hidden' : ''} value="${F.v.unit || ''}" maxlength="30" placeholder="Type the unit, for example: plank" aria-label="Your own unit">${F.old && h`<span class="hint">Changing the unit does not convert quantities you already entered.</span>`}</div>
      <div class="f"><label for="i-g">GST group</label><select id="i-g"><option value="">Choose to fill the GST rate</option>${GST.map((g, i) => h`<option value="${i}">${g[0]}: ${g[2]}%</option>`)}</select></div>${two(inp('GST (%)', 'gst', 'num', { ph: 'From the name' }), inp('HSN code', 'hsn'))}`,
    check: (v) => need(v, { name: 'Type the material name.', unit: 'Choose a unit, or type your own.' }) || (num(v.gst) < 0 || num(v.gst) > 100 ? 'The GST rate must be between 0 and 100.' : null) || (D.materials.some((x) => x.id !== v.id && same(x.name, v.name)) ? 'That material is already in the list.' : null),
    save: (v) => Store.put('materials', { ...text(only(v, ['id', 'name', 'unit', 'hsn']), ['name', 'hsn']), gst: v.gst === '' || v.gst == null ? null : num(v.gst) }) },
  enquiry: { name: 'enquiry', table: 'enquiries', init: (v) => ({ date: today(), status: 'new', source: 'Added by hand', ...v }),
    body: () => h`${inp('Name', 'name')}${inp('Phone number', 'phone', 'tel')}${inp('Our note', 'note', 'text', { ph: 'Example: call again on Monday' })}${inp('Project type', 'type')}${inp('Location', 'location')}${inp('Budget', 'budget')}${inp('Email', 'email', 'email')}${inp('Details', 'details')}${inp('Date', 'date', 'date')}`,
    check: (v) => need(v, { name: 'Type the name.', date: 'Choose the date.' }),
    save: (v) => { const t = ['name', 'time', 'phone', 'email', 'type', 'location', 'budget', 'details', 'source', 'status', 'note']; return Store.put('enquiries', text(only(v, ['id', 'date', ...t]), t)); } },
  vendor: { name: 'vendor', table: 'vendors', init: (v) => v, body: () => h`${inp('Vendor name', 'name')}${inp('Place', 'place', 'text', { ph: 'Area or full address' })}${inp('WhatsApp mobile number', 'mobile', 'tel', { hint: 'Used to send reminders and payment details.' })}`,
    check: (v) => need(v, { name: 'Type the vendor name.' }) || (D.vendors.some((x) => x.id !== v.id && same(x.name, v.name)) ? 'That vendor is already in the list.' : null),
    save: (v) => Store.put('vendors', text(only(v, ['id', 'name', 'mobile', 'place']), ['name', 'mobile', 'place'])) }
};
function live(v) {
  const c = v.src === 'contract' && by('contracts', v.contract); if (!c) return '';
  const left = c.qty - used(c, v.id), a = [];
  if (num(v.qty) > left) a.push(`This is ${qt(num(v.qty) - left)} more than the contract has left.`);
  if (num(v.rate) && num(v.rate) !== num(c.rate)) a.push(`The contract rate is ${rs(c.rate)}.`);
  return a.join(' ');
}
function openForm() {
  const X = FORMS[R.f], old = R.id && by(X.table, R.id);
  if (R.id && !old) { F = null; return; }
  const { n, f, ...p } = R;
  const v = old ? (X.edit ? X.edit({ ...old }) : { ...old }) : X.init({ ...p, id: uid() });
  F = { f: R.f, old: !!old, v, err: '' };
  if (R.f === 'purchase' && !old && v.material) { const c = by('contracts', v.contract) || offers(v)[0]; if (c) useContract(v, c); }
}
// Reads the file into the app at once: phones can take away access to a picked file later.
async function prepare(file) {
  let data; try { data = await file.arrayBuffer(); } catch { throw new Error('This phone could not read the file. Download it to the phone first, then add it.'); }
  const n = new Uint8Array(data), at0 = String.fromCharCode(...n.slice(0, 1024)), sig = (...b) => b.every((x, i) => n[i] === x);
  if (at0.includes('%PDF-')) { if (n.length > 10485760) throw new Error('This PDF is larger than 10 MB. Make it smaller first.'); return new Blob([data], { type: 'application/pdf' }); }
  const type = sig(255, 216) ? 'image/jpeg' : sig(137, 80, 78, 71) ? 'image/png' : at0.slice(8, 12) === 'WEBP' ? 'image/webp' : '', src = new Blob([data], { type: type || file.type });
  const draw = async (im, w, k) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w[0] * k)); c.height = Math.max(1, Math.round(w[1] * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.7)); c.width = c.height = 0; if (!b || b.size < 200) throw 0; return b; };
  const url = URL.createObjectURL(src);
  try {
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }), w = [im.naturalWidth, im.naturalHeight];
    return await draw(im, w, Math.min(1, 1600 / Math.max(...w)));
  } catch {
    try { const im = await createImageBitmap(src, { resizeWidth: 1600, resizeQuality: 'medium' }); return await draw(im, [im.width, im.height], 1); } catch {}
    if (type && n.length <= 10485760) return src; // keep the original if this phone cannot shrink it
    throw new Error(type ? 'This photo is too large for this phone.' : 'This is not a photo or PDF that this phone can read. Save it as JPG or PDF first.');
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- viewer: photos and PDFs open inside the app ---------- */
let DOC = null, PREP = null;
async function pdfLib() { const m = await import('./pdf.js'); m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.js', document.baseURI).href; return m; }
function viewer(x) {
  const box = document.createElement('div'); box.className = 'vw';
  box.innerHTML = '<div class="vp" tabindex="0" aria-label="Document"><div class="ld"><span class="spin"></span><p></p></div></div><div class="vb" hidden><button type="button" aria-label="Zoom out">\u2212</button><span>100%</span><button type="button" aria-label="Zoom in">+</button><button type="button" class="fu">Full screen</button></div>';
  const [vp, vb] = box.children, [minus, pct, plus, full] = vb.children; let z = 1, paint = () => {}, doc = null, url = null, dead = false;
  const say = (t) => { vp.querySelector('.ld p').textContent = t; }, fail = (t) => { vp.innerHTML = ''; const e = document.createElement('p'); e.className = 'err'; e.textContent = t; vp.append(e); };
  const zoom = (n) => { const mid = (vp.scrollTop + vp.clientHeight / 2) / Math.max(1, vp.scrollHeight), was = z; z = Math.min(4, Math.max(1, n)); if (z === was) return; pct.textContent = Math.round(z * 100) + '%'; paint(); vp.scrollTop = mid * vp.scrollHeight - vp.clientHeight / 2; };
  minus.onclick = () => zoom(z / 1.4); plus.onclick = () => zoom(z * 1.4);
  full.onclick = () => { const on = box.classList.toggle('max'); full.textContent = on ? 'Close' : 'Full screen'; document.body.style.overflow = on ? 'hidden' : ''; paint(); };
  (async () => {
    say('Opening');
    try {
      if (x.make) say('Making the PDF'); else if (!await Store.has(x.id)) { if (LIVE && !navigator.onLine) throw new Error('This file is in Google Drive. Connect to the internet to open it the first time.'); say('Getting the file from Google Drive. This can take a few seconds.'); }
      const b = await (x.make ? (x.blob ||= x.make()) : Store.file(x.id)); if (dead) return;
      if (b.type !== 'application/pdf') {
        const im = new Image(); url = URL.createObjectURL(b); im.alt = x.name; im.src = url; await im.decode().catch(() => { if (!im.naturalWidth) throw new Error('This photo cannot be shown on this phone.'); });
        vp.innerHTML = ''; vp.append(im); vp.classList.add('im'); im.ondblclick = () => zoom(z > 1 ? 1 : 2.4); paint = () => { im.style.width = z * 100 + '%'; }; paint();
      } else {
        const lib = await pdfLib(); doc = await lib.getDocument({ data: await b.arrayBuffer(), isEvalSupported: false }).promise; if (dead) return doc.destroy();
        vp.innerHTML = ''; const first = (await doc.getPage(1)).getViewport({ scale: 1 }), pages = [];
        const eye = new IntersectionObserver((l) => l.forEach((e) => { const p = pages[e.target.dataset.n - 1]; p.on = e.isIntersecting; if (p.on) draw(p); else if (p.cv) { p.cv.remove(); p.cv = null; p.w = 0; } }), { root: vp, rootMargin: '600px 0px' });
        for (let n = 1; n <= doc.numPages; n++) { const d = document.createElement('div'); d.className = 'pg'; d.dataset.n = n; d.style.aspectRatio = first.width + '/' + first.height; d.setAttribute('role', 'img'); d.setAttribute('aria-label', `Page ${n} of ${doc.numPages}`); vp.append(d); pages.push({ n, d }); }
        const draw = async (p) => { const w = p.d.clientWidth; if (!w || p.w === w || p.busy) return; p.busy = true; p.w = w;
          try { const pg = await doc.getPage(p.n), v1 = pg.getViewport({ scale: 1 }); p.d.style.aspectRatio = v1.width + '/' + v1.height; let k = w / v1.width * Math.min(window.devicePixelRatio || 1, 2.5); k = Math.min(k, Math.sqrt(12e6 / (v1.width * v1.height))); const v = pg.getViewport({ scale: k }), c = document.createElement('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height); await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; p.d.replaceChildren(c); p.cv = c; } catch (e) { p.w = 0; if (!dead) p.d.textContent = 'This page could not be shown.'; }
          p.busy = false; if (p.on && p.d.clientWidth !== p.w && p.w) draw(p); };
        pages.forEach((p) => eye.observe(p.d)); paint = () => { for (const p of pages) p.d.style.width = z * 100 + '%'; for (const p of pages) if (p.on) draw(p); }; paint();
        const tag = document.createElement('p'); tag.className = 'mut'; tag.textContent = doc.numPages === 1 ? '1 page' : doc.numPages + ' pages'; vb.prepend(tag);
      }
      vb.hidden = false;
    } catch (e) { fail(e?.name === 'PasswordException' ? 'This PDF has a password. Open it from Google Drive.' : /InvalidPDF|FormatError/.test(e?.name) ? 'This PDF is damaged and cannot be opened.' : explain(e)); }
  })();
  return { id: x.id, x, box, close: () => { dead = true; if (url) URL.revokeObjectURL(url); doc?.destroy(); } };
}

/* ---------- PDF reports, made on the phone so they work offline ---------- */
const OLDAPP = 'This app cannot send or save files. Install the new LPK Construction app, or open the website in Chrome.';
const forOut = () => ['quote', 'order', 'statement', 'daily'].includes(R.kind); // sheets for people outside: the customer or a vendor
function outText() {
  if (R.kind === 'quote') { const s = by('sites', R.site), q = quoteOf(R.site), t = quoteSum(q); return { who: s.customer, mobile: s.mobile, text: [`Hello${s.customer ? ' ' + s.customer : ''}, this is LPK Construction. Estimate for ${s.name}:`, ...q.stages.map((x) => `${x.n}: ${rs(stageAmt(q, x))}`), '', ...quoteLines(q).map(([k, n]) => `${k}: ${rs(n)}`), `Total: ${rs(t.total)}`, ...((g) => g ? [`Received: ${rs(g)}`, `Yet to receive: ${rs(Math.max(0, t.total - g))}`] : [])(sum(at('funds', R.site), (x) => num(x.amount)))].join('\n') }; }
  if (R.kind === 'daily') { const x = by('daily', R.id), s = by('sites', x.site); return { who: s?.customer, mobile: s?.mobile, text: dailyText(x) }; }
  if (R.kind === 'statement') { const v = by('vendors', R.id), b = vendorBills(R.id, R.site); return { who: v.name, mobile: v.mobile, text: [`Hello ${v.name}, this is LPK Construction. ${b.open.length ? 'Your bills not paid yet' : 'Your bills, all paid'}:`, ...(b.open.length ? b.open : b.l).slice(0, 40).map((x) => `${nm('sites', x.p.site)}, ${dt(x.p.date)}, ${nm('materials', x.p.material)}, ${qu(x.p.qty, x.p.material)} at ${rs(x.p.rate)}${num(x.p.gst) ? ` + GST ${num(x.p.gst)}%` : ''}: ${rs(amt(x.p))}${x.left < amt(x.p) ? ` (${rs(x.left)} left)` : ''}`), `Delivery: ${shipCount(b.l.map((x) => x.p))}`, `Bill total: ${rs(b.total)}`, `Already paid: ${rs(sum(D.payments.filter((q) => q.vendor === R.id && (!R.site || q.site === R.site)), (q) => num(q.amount)))}`, `Yet to pay: ${rs(b.due)}`].join('\n') }; }
  const p = by('purchases', R.id), v = by('vendors', p.vendor); return { who: v?.name, mobile: v?.mobile, text: [`Hello ${v?.name || ''}, this is LPK Construction. Purchase for site ${nm('sites', p.site)}, ${dt(p.date)}:`, `${nm('materials', p.material)}: ${qu(p.qty, p.material)} at ${rs(p.rate)}`, ...(num(p.gst) ? [`Before GST: ${rs(plain(p))}`, `GST ${num(p.gst)}%: ${rs(taxOn(p))}`] : []), `Total: ${rs(amt(p))}`, ...(p.status === 'approved' && leftOn(p) < amt(p) ? [`Already paid: ${rs(amt(p) - leftOn(p))}`, `Yet to pay: ${rs(leftOn(p))}`] : []), `Delivery: ${shipText(p)}`].join('\n') };
}
const outFolder = () => R.kind === 'daily' ? 'Other documents' : R.kind === 'quote' ? 'Customer bills' : R.kind === 'order' || R.kind === 'statement' ? 'Material bills' : PRIVATE;
const outLog = () => { if (R.kind === 'quote') return { site: R.site, party: 'customer', who: by('sites', R.site)?.customer, what: 'Estimate' }; if (R.kind === 'daily') return { site: by('daily', R.id).site, party: 'customer', who: by('sites', R.site)?.customer, what: 'Site report' }; if (R.kind === 'order') { const p = by('purchases', R.id); return { site: p.site, party: 'vendor', who: nm('vendors', p.vendor), vendor: p.vendor, what: 'Purchase bill', link: p.id }; } if (R.kind === 'statement') return { site: reportSite(), party: 'vendor', who: nm('vendors', R.id), vendor: R.id, what: 'Bill' }; return { site: reportSite(), party: 'report', vendor: R.kind === 'vendor' ? R.id : null, what: reportName() }; };
// Keeps the PDF with the site, once. The same document sent again uses the copy that is already there.
// Inside an app wrapper (WebView) a page can neither share a file nor download one that it made itself.
const WRAP = !window.LPKApp && /Android/i.test(navigator.userAgent) && !navigator.canShare;
function openWa(phone, text) {
  let left = false; const gone = () => { left = true; }; addEventListener('blur', gone, { once: true }); document.addEventListener('visibilitychange', gone, { once: true });
  setTimeout(() => { if (!left) toast('WhatsApp did not open. Check that it is installed on this phone.'); }, 4000);
  location.href = `whatsapp://send?${phone ? 'phone=' + phone + '&' : ''}text=${encodeURIComponent(text)}`;
}
// The LPK Android app adds window.LPKApp, which can send and save real files. A browser uses its own sharing.
const NATIVE = window.LPKApp || null, canFile = !!(NATIVE || navigator.canShare);
const b64 = (blob) => new Promise((ok, no) => { const q = new FileReader(); q.onload = () => ok(q.result.split(',')[1]); q.onerror = no; q.readAsDataURL(blob); });
async function sendFile(blob, name, phone, text) {
  if (NATIVE) { const e = NATIVE.share(await b64(blob), name, blob.type, phone || '', text || ''); if (e) throw new Error(e); return; }
  const f = new File([blob], name, { type: blob.type }); if (!navigator.canShare?.({ files: [f] })) throw new Error('This phone cannot send files from here. Use Save to phone.');
  await navigator.share({ files: [f] });
}
async function saveBlob(blob, name) {
  if (NATIVE) { const e = NATIVE.save(await b64(blob), name, blob.type); if (e) throw new Error(e); return toast('Saved in Downloads'); }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 30000);
}
async function keepDoc(d, text) {
  if (d.fileId) return d.fileId; const site = reportSite(), o = outLog(), { size } = await d.x.blob; if (d.fileId) return d.fileId;
  const was = text && D.sends.find((x) => x.file && x.message === text && (x.site || null) === site && (x.link || null) === (o.link || null) && by('files', x.file)?.size === size);
  d.sent = true; if (was) return d.fileId = was.file;
  try { return d.fileId = await Store.addFile(site, outFolder(), await d.x.blob, reportName() + '.pdf', o.vendor || null); } catch (e) { d.sent = false; throw e; }
}
const reportSite = () => R.kind === 'statement' && !R.site ? ((l) => l.length === 1 ? l[0] : null)([...new Set(vendorBills(R.id).l.map((x) => x.p.site))]) : R.site && R.site !== 'all' ? R.site : D.sites.length === 1 ? D.sites[0].id : null;
const reportName = () => `${R.kind === 'quote' ? 'Estimate' : R.kind === 'daily' ? 'Site report' : R.kind === 'prices' ? 'Vendor prices' : R.kind === 'profit' ? 'Monthly profit ' + fyName(+R.fy) : R.kind === 'statement' ? 'Bill ' + nm('vendors', R.id) : R.kind === 'order' ? 'Purchase ' + nm('vendors', by('purchases', R.id)?.vendor) : R.kind === 'audit' ? 'Audit ' + fyName(+R.fy) : R.kind === 'vendor' ? nm('vendors', R.id) : R.kind === 'vendors' ? 'Vendor purchases' : R.kind === 'enquiries' ? 'Enquiries' : 'Site spending'}${R.site ? ' ' + nm('sites', R.site) : ''} ${day(0)}`.replace(/[\\/:*?"<>|]/g, ' ');
function reportParts() {
  const site = R.site || null, P = [], where = site ? nm('sites', site) : 'All sites', stats = (l) => P.push({ stats: l }), table = (title, cols, rows, total) => rows.length && P.push({ title, cols, rows, total }), pay = (l) => sum(l, (x) => num(x.amount));
  const buys = (l, first) => table('Purchases', [['Date', 17], [first === 'vendor' ? 'Vendor' : 'Site', 25], ['Material', 24], ['Quantity', 16, 1], ['Rate', 14, 1], ['Amount', 18, 1]], newest(l).map((p) => [dt(p.date), first === 'vendor' ? nm('vendors', p.vendor) : nm('sites', p.site), nm('materials', p.material), qtyOf(p.qty, p.material), rs(p.rate), rs(amt(p))]), ['Total', '', '', '', '', rs(sum(l, amt))]);
  if (R.kind === 'quote') {
    const s = by('sites', site), q = quoteOf(site), t = quoteSum(q), funds = newest(at('funds', site)).reverse(), got = pay(funds);
    P.push({ facts: [['Customer', s.customer], ['Mobile', s.mobile], ['Site address', s.address], ['Start', dt(s.start)], ['Finish by', dt(s.finish)], ['Work now', stageOf(site) && (stageOf(site).now?.n || 'All stages finished')], ['Received', rs(got)], ['Yet to receive', rs(Math.max(0, t.total - got))]].filter((x) => x[1]) });
    stats([[t.gst ? 'Total with GST' : 'Total', rs(t.total)], ['Before GST', rs(t.net)], [t.gst ? `GST ${num(q.gst)}%` : 'GST', t.gst ? rs(t.gst) : 'Not included']]);
    table('Stages', [['No.', 8], ['Stage', 50], ['Share', 18, 1], ['Amount', 26, 1]], q.stages.map((x, i) => [i + 1, x.n, r2(stageAmt(q, x) / t.base * 100) + '%', rs(stageAmt(q, x))]), ['', 'Work value', '100%', rs(t.base)]);
    table('Total value', [['Item', 70], ['Amount', 30, 1]], quoteLines(q).map(([k, n]) => [k, rs(n)]), ['Total', rs(t.total)]);
    table('Payments received', [['Date', 20], ['For', 28], ['Paid by', 20], ['Reference', 24], ['Amount', 20, 1]], funds.map((x) => [dt(x.date), x.stage, x.mode, x.ref, rs(x.amount)]), ['Total received', '', '', '', rs(got)]);
    if (got) table('Balance', [['Item', 60], ['Amount', 30, 1]], [['Total', rs(t.total)], ['Received', rs(got)]], [got > t.total ? 'Received extra' : 'Yet to receive', rs(Math.abs(t.total - got))]);
    return { title: 'Estimate', sub: s.name, P };
  }
  if (R.kind === 'order') {
    const p = by('purchases', R.id), v = by('vendors', p.vendor), s = by('sites', p.site);
    P.push({ facts: [['Vendor', v?.name], ['Place', v?.place], ['Mobile', v?.mobile], ['Site', s?.name], ['Site address', s?.address], ['Bill number', p.bill_no], ['Purchase date', dt(p.date)], ['Delivery', shipText(p)], ...(p.status === 'approved' ? [['Already paid', rs(amt(p) - leftOn(p))], ['Yet to pay', rs(leftOn(p))]] : [['Status', 'Not approved yet']]), ['Note', p.note]].filter((x) => x[1]) });
    table('Material', [['Material', 34], ['HSN', 12], ['Quantity', 18, 1], ['Rate', 16, 1], ['Amount', 20, 1]], [[nm('materials', p.material), taxOf(p.material).hsn, qtyOf(p.qty, p.material), rs(p.rate), rs(plain(p))], ...(num(p.gst) ? [[`GST ${num(p.gst)}%`, '', '', '', rs(taxOn(p))]] : [])], ['Total', '', '', '', rs(amt(p))]);
    const by1 = payParts(p.site, p.vendor).get(p.id)?.by || []; table('Payments made for this bill', [['Paid date', 24], ['Paid by', 24], ['Reference', 28], ['Amount', 24, 1]], by1.map(({ y, a }) => [dt(y.date), y.mode, y.ref, rs(a)]), ['Already paid', '', '', rs(sum(by1, (x) => x.a))]);
    if (p.status === 'approved') table('Balance', [['Item', 60], ['Amount', 30, 1]], [['Bill total', rs(amt(p))], ['Already paid', rs(amt(p) - leftOn(p))]], ['Yet to pay', rs(leftOn(p))]);
    return { title: 'Purchase details', sub: v?.name || '', P };
  }
  if (R.kind === 'daily') {
    const x = by('daily', R.id), s = by('sites', x.site), g = stageOf(x.site), m = cameIn(x.site, x.date);
    P.push({ facts: [['Customer', s?.customer], ['Date', dt(x.date)], ['Workers', num(x.workers) ? num(x.workers) + (x.crew ? ` (${x.crew})` : '') : ''], ['Stage now', g && (g.now?.n || 'All stages finished')], ['Finished', g && g.share + '% of the work'], ['Next', x.next]].filter((y) => y[1]) });
    P.push({ para: ['Work done', x.work] }); table('Material received', [['Material', 60], ['Quantity', 30, 1]], m.map((d) => [nm('materials', d.material), qtyOf(d.qty, d.material)])); if ((x.photos || []).length) P.push({ pics: x.photos });
    return { title: 'Site report', sub: s?.name || '', P };
  }
  if (R.kind === 'prices') {
    for (const m of [...D.materials].sort((a, b) => a.name.localeCompare(b.name))) { const r = ratesOf(m.id); table(`${m.name} (per ${m.unit})`, [['Vendor', 40], ['Last rate', 20, 1], ['Date', 22], ['Lowest ever', 20, 1], ['Times', 12, 1]], r.map((x) => [nm('vendors', x.v), rs(x.rate), dt(x.last.date), rs(x.low), x.times])); }
    return { title: 'Vendor prices', sub: 'Lowest last rate first, before GST', P };
  }
  if (R.kind === 'profit') {
    const a = profit(site, R.fy), net = (n) => (n < 0 ? '-' : '') + rs(Math.abs(n));
    stats([[a.net < 0 ? 'Loss' : 'Profit', rs(Math.abs(a.net))], ['Received', rs(a.got)], ['Materials', rs(a.mat)], ['Labour and other', rs(a.oth)]]);
    table('Month by month', [['Month', 24], ['Received', 22, 1], ['Materials', 22, 1], ['Labour and other', 24, 1], ['Profit', 22, 1]], a.l.map((x) => [x.t, rs(x.got), rs(x.mat), rs(x.oth), net(x.net)]), ['Total', rs(a.got), rs(a.mat), rs(a.oth), net(a.net)]);
    if (!site && D.sites.length > 1) table('Each site', [['Site', 30], ['Received', 22, 1], ['Costs', 22, 1], ['Profit', 22, 1]], D.sites.map((s) => { const b = profit(s.id, String(a.fy)), y = b.fy === a.fy ? b : { got: 0, mat: 0, oth: 0, net: 0 }; return [s.name, rs(y.got), rs(y.mat + y.oth), net(y.net)]; }), ['Total', rs(a.got), rs(a.mat + a.oth), net(a.net)]);
    return { title: 'Monthly profit', sub: `1 April ${a.fy} to 31 March ${a.fy + 1}, ${where}`, P };
  }
  if (R.kind === 'statement') {
    const v = by('vendors', R.id), b = vendorBills(R.id, site), rows = b.l, tax = rows.some((x) => num(x.p.gst)), names = [...new Set(rows.map((x) => nm('sites', x.p.site)))], nos = rows.some((x) => x.p.bill_no), pays = newest(D.payments.filter((q) => q.vendor === R.id && (!site || q.site === site))).reverse(), paid = pay(pays), many = names.length > 1, extra = r2(b.due - (b.total - paid));
    P.push({ facts: [['Vendor', v.name], ['Place', v.place], ['Mobile', v.mobile], [names.length > 1 ? 'Sites' : 'Site', names.join(', ')], ['Delivery', shipCount(rows.map((x) => x.p))], ['Already paid', rs(paid)], ['Yet to pay', rs(b.due)]].filter((x) => x[1]) });
    table('Bill', [['No.', 8], ['Date', 19], ...(nos ? [['Bill no.', 14]] : []), ...(many ? [['Site', 23]] : []), ['Material', 22], ['Quantity', 17, 1], ['Rate', 14, 1], ...(tax ? [['GST', 10, 1]] : []), ['Amount', 19, 1]], rows.map(({ p }, i) => [i + 1, dt(p.date), ...(nos ? [p.bill_no || ''] : []), ...(many ? [nm('sites', p.site)] : []), nm('materials', p.material), qtyOf(p.qty, p.material), rs(p.rate), ...(tax ? [num(p.gst) ? num(p.gst) + '%' : ''] : []), rs(amt(p))]), ['', 'Total', '', '', '', ...(nos ? [''] : []), ...(many ? [''] : []), ...(tax ? [''] : []), rs(b.total)]);
    table('Delivery and payment of each bill', [['No.', 8], ['Material', 24], ['Delivery', 42], ['Already paid', 20, 1], ['Yet to pay', 20, 1]], rows.map(({ p, left }, i) => [i + 1, nm('materials', p.material), shipText(p), rs(amt(p) - left), rs(left)]));
    table('Payments made', [['Paid date', 20], ...(many ? [['Site', 26]] : []), ['Paid by', 20], ['Reference', 24], ['Amount', 20, 1]], pays.map((q) => [dt(q.date), ...(many ? [nm('sites', q.site)] : []), q.mode, q.ref, rs(q.amount)]), ['Total', '', '', ...(many ? [''] : []), rs(paid)]);
    table('Total', [['Item', 60], ['Amount', 30, 1]], [['Bill total', rs(b.total)], ['Already paid', rs(paid)], ...(extra > 0 ? [['Paid in advance, not used yet', rs(extra)]] : [])], ['Yet to pay', rs(b.due)]);
    if (b.sites.length > 1) table('Yet to pay, by site', [['Site', 60], ['Amount', 30, 1]], b.sites.map((x) => [x.s.name, rs(x.d)]), ['Total', rs(b.due)]);
    return { title: 'Bill', sub: `${v.name}, ${names.length === 1 ? names[0] : where}`, P };
  }
  if (R.kind === 'audit') {
    const a = audit(site, R.fy), rows = (l, f) => l.map((x) => [dt(x.date), nm('sites', x.site), f(x), x.mode, x.ref, rs(x.amount)]), cols = (t) => [['Date', 17], ['Site', 25], [t, 25], ['Paid by', 16], ['Reference', 20], ['Amount', 19, 1]];
    stats([['Received', rs(a.got)], ['Paid out', rs(a.paid)], ['Difference', rs(a.got - a.paid)], ['GST on purchases', rs(sum(a.tax, (x) => x.t))]]);
    table('Cash, UPI and bank', [['Paid by', 40], ['Received', 30, 1], ['Paid out', 30, 1], ['Difference', 30, 1]], a.modes.map((m) => [m.k, rs(m.i), rs(m.o), rs(m.i - m.o)]), ['Total', rs(a.got), rs(a.paid), rs(a.got - a.paid)]);
    table('GST on purchases', [['GST rate', 40], ['Before GST', 30, 1], ['GST', 30, 1], ['With GST', 30, 1]], a.tax.map((x) => [x.r + '%', rs(x.b), rs(x.t), rs(x.b + x.t)]), ['Total', rs(sum(a.tax, (x) => x.b)), rs(sum(a.tax, (x) => x.t)), rs(sum(a.tax, (x) => x.b + x.t))]);
    table('Money received', cols('Payment for'), rows(a.f, (x) => x.stage), ['Total', '', '', '', '', rs(a.got)]);
    table('Money paid out', cols('Paid to'), rows(a.p, (x) => x.vendor ? nm('vendors', x.vendor) : x.payee), ['Total', '', '', '', '', rs(a.paid)]);
    table('Purchases', [['Date', 17], ['Vendor', 24], ['Material', 22], ['HSN', 10], ['Before GST', 18, 1], ['GST', 15, 1], ['Total', 18, 1]], a.b.map((p) => [dt(p.date), nm('vendors', p.vendor), nm('materials', p.material), taxOf(p.material).hsn, rs(plain(p)), num(p.gst) ? rs(taxOn(p)) : 'None', rs(amt(p))]), ['Total', '', '', '', rs(sum(a.b, plain)), rs(sum(a.b, taxOn)), rs(sum(a.b, amt))]);
    return { title: `Audit ${fyName(a.fy)}`, sub: `1 April ${a.fy} to 31 March ${a.fy + 1}, ${where}`, P };
  }
  if (R.kind === 'vendor') {
    const x = vendorRows(site).find((y) => y.v.id === R.id) || { p: [], n: 0, paid: 0, due: 0 }, pays = D.payments.filter((q) => q.vendor === R.id && (!site || q.site === site));
    stats([['Bought', rs(x.n)], ['Paid', rs(x.paid)], [x.due < 0 ? 'Paid in advance' : 'Due', rs(Math.abs(x.due))]]);
    table('Materials', [['Material', 40], ['Quantity', 24, 1], ['Average rate', 22, 1], ['Amount', 24, 1]], groupBy(x.p, 'material').map((g) => [nm('materials', g.k), qtyOf(g.q, g.k), rs(g.b / (g.q || 1)), rs(g.n)]), ['Total', '', '', rs(x.n)]);
    if (!site) table('Sites', [['Site', 60], ['Purchases', 20, 1], ['Amount', 24, 1]], groupBy(x.p, 'site').map((g) => [nm('sites', g.k), g.l.length, rs(g.n)]), ['Total', x.p.length, rs(x.n)]);
    buys(x.p, 'site');
    table('Payments', [['Date', 20], ['Site', 34], ['Paid by', 24], ['Reference', 24], ['Amount', 20, 1]], newest(pays).map((q) => [dt(q.date), nm('sites', q.site), q.mode, q.ref, rs(q.amount)]), ['Total', '', '', '', rs(pay(pays))]);
    return { title: nm('vendors', R.id), sub: 'Vendor report, ' + where, P };
  }
  if (R.kind === 'enquiries') { const l = enqs(), n = l.length, c = (k) => l.filter((x) => x.status === k).length, part = (t, key) => table(t, [[t, 60], ['Enquiries', 20, 1], ['Won', 20, 1], ['Share', 20, 1]], tally(l, key, 'Not given').map(([k, v]) => [k, v, l.filter((x) => (x[key] || 'Not given') === k && x.status === 'won').length, share(v, n)]));
    stats([['Enquiries', String(n)], ...STAGES.map((k) => [STAGE[k], String(c(k))])]); part('Project type', 'type'); part('Budget', 'budget'); part('Location', 'location');
    table('All enquiries', [['Date', 17], ['Name', 22], ['Phone', 20], ['Project', 25], ['Location', 20], ['Status', 15]], l.map((x) => [dt(x.date), x.name, x.phone, x.type, x.location, STAGE[x.status]]));
    return { title: 'Enquiries', sub: 'From the LPK website and added by hand', P }; }
  const vs = vendorRows(site), vt = () => table('Vendors', [['Vendor', 38], ['Purchases', 16, 1], ['Bought', 22, 1], ['Paid', 22, 1], ['Due', 22, 1]], vs.map((x) => [x.v.name, x.p.length, rs(x.n), rs(x.paid), x.due < 0 ? rs(-x.due) + ' advance' : rs(x.due)]), ['Total', sum(vs, (x) => x.p.length), rs(sum(vs, (x) => x.n)), rs(sum(vs, (x) => x.paid)), rs(sum(vs, (x) => Math.max(0, x.due)))]);
  if (R.kind === 'vendors') {
    stats([['Bought', rs(sum(vs, (x) => x.n))], ['Paid', rs(sum(vs, (x) => x.paid))], ['Due', rs(sum(vs, (x) => Math.max(0, x.due)))]]); vt();
    for (const x of vs) table(x.v.name, [['Material', 40], ['Quantity', 24, 1], ['Average rate', 22, 1], ['Amount', 24, 1]], groupBy(x.p, 'material').map((g) => [nm('materials', g.k), qtyOf(g.q, g.k), rs(g.b / (g.q || 1)), rs(g.n)]), ['Total', '', '', rs(x.n)]);
    return { title: 'Vendor purchases', sub: where, P };
  }
  const ss = D.sites.filter((s) => !site || s.id === site).map((s) => ({ s, t: totals(s.id), b: budgetOf(s.id) })), S1 = (f) => rs(sum(ss, f)), g = {}, sp = spends(site); for (const x of sp) g[x.k] = (g[x.k] || 0) + x.n; const all = sum(sp, (x) => x.n);
  stats([['Spent', S1((x) => x.t.spent)], ['Collected', S1((x) => x.t.got)], ['Paid out', S1((x) => x.t.paid)], ['Balance in hand', S1((x) => x.t.hand)]]);
  table('Sites', [['Site', 32], ['Budget', 20, 1], ['Spent', 20, 1], ['Budget used', 18, 1], ['Collected', 20, 1], ['In hand', 20, 1]], ss.map((x) => [x.s.name, x.b ? rs(x.b) : 'Not set', rs(x.t.spent), x.b ? Math.round(x.t.spent / x.b * 100) + '%' : '', rs(x.t.got), rs(x.t.hand)]), ss.length > 1 && ['Total', S1((x) => x.b), S1((x) => x.t.spent), '', S1((x) => x.t.got), S1((x) => x.t.hand)]);
  table('Where the money goes', [['Spent on', 60], ['Share', 18, 1], ['Amount', 26, 1]], Object.entries(g).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, Math.round(n / all * 100) + '%', rs(n)]), ['Total', '', rs(all)]);
  vt(); if (site) buys(good(site), 'vendor');
  return { title: 'Site spending', sub: where, P };
}
/* Pages are drawn as pictures, so the rupee sign and Tamil names always print correctly. */
async function makeReport() {
  const { title, sub, P } = reportParts(), W = 1240, H = 1754, M = 76, K = 1.3, cv = document.createElement('canvas'); cv.width = W * K; cv.height = H * K; const c = cv.getContext('2d');
  const F = (w, z, f = 'Roboto') => `${w} ${z}px Rupee, ${f}, sans-serif`, logo = new Image(); logo.src = 'logo.webp';
  await Promise.all([logo.decode().catch(() => {}), ...[F(400, 22), F(600, 22), F(700, 40, 'Outfit')].map((f) => document.fonts.load(f, '₹1a').catch(() => {}))]);
  const pages = [[]]; let y = M; const put = (f) => pages.at(-1).push(f), next = () => { pages.push([]); y = M; }, room = (h1) => { if (y + h1 > H - 100) { next(); return true; } };
  const say = (t, x, yy, font, col, al = 'left') => put(() => { c.font = font; c.fillStyle = col; c.textAlign = al; c.fillText(t, x, yy); });
  const wrap = (t, w, font) => { c.font = font; const out = []; let line = ''; for (let word of String(t ?? '').split(/\s+/)) { while (c.measureText(word).width > w && word.length > 1) { let n = word.length - 1; while (n > 1 && c.measureText(word.slice(0, n)).width > w) n--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, n)); word = word.slice(n); } const j = line ? line + ' ' + word : word; if (c.measureText(j).width > w) { out.push(line); line = word; } else line = j; } out.push(line); return out; };
  if (logo.naturalWidth) put(() => c.drawImage(logo, W - M - 240, y0, 240, 240 * logo.naturalHeight / logo.naturalWidth)); const y0 = M;
  for (const l of wrap(title, W - 2 * M - 280, F(700, 42, 'Outfit'))) { say(l, M, y + 38, F(700, 42, 'Outfit'), '#00183D'); y += 50; }
  for (const l of [...wrap(sub, W - 2 * M - 280, F(400, 24)), dt(day(0)) + (['enquiries', 'quote', 'order', 'statement', 'daily', 'prices'].includes(R.kind) ? '' : '. Approved purchases only.')]) { say(l, M, y + 26, F(400, 24), '#52617A'); y += 34; }
  y = Math.max(y + 26, M + 140);
  for (const b of P) {
    if (b.para) { const fo = F(400, 23), l = b.para[1].split('\n').flatMap((q) => wrap(q, W - 2 * M, fo)); room(90); say(b.para[0], M, y + 26, F(700, 28, 'Outfit'), '#00183D'); y += 46; for (const q of l) { room(34); say(q, M, y + 24, fo, '#1B2B45'); y += 33; } y += 26; continue; }
    if (b.pics) { const w = (W - 2 * M - 20) / 2, hh = w * 0.75; let i = 0; for (const id of b.pics) { let m; try { m = await createImageBitmap(await Store.file(id)); } catch { continue; } if (i % 2 === 0) { const h1 = i ? 0 : 46; if (y + h1 + hh > H - 100) next(); if (!i) { say('Photos', M, y + 26, F(700, 28, 'Outfit'), '#00183D'); y += 46; } } const x = M + i % 2 * (w + 20), t = y, k = Math.max(w / m.width, hh / m.height), sw = w / k, sh = hh / k; put(() => c.drawImage(m, (m.width - sw) / 2, (m.height - sh) / 2, sw, sh, x, t, w, hh)); i++; if (i % 2 === 0) y += hh + 20; } if (i % 2) y += hh + 20; y += 20; continue; }
    if (b.facts) { for (const [k, v] of b.facts) { const l = wrap(v, W - 2 * M - 210, F(500, 23)); say(k, M, y + 24, F(400, 23), '#52617A'); l.forEach((q, j) => say(q, M + 200, y + 24 + j * 31, F(500, 23), '#00183D')); y += l.length * 31 + 7; } y += 22; continue; }
    if (b.stats) { const n = b.stats.length, w = (W - 2 * M - 16 * (n - 1)) / n, t = y; b.stats.forEach(([k, v], i) => { const x = M + i * (w + 16); put(() => { c.fillStyle = i ? '#EEF3FA' : '#00183D'; c.beginPath(); c.roundRect ? c.roundRect(x, t, w, 118, 16) : c.rect(x, t, w, 118); c.fill(); }); say(k, x + 22, t + 42, F(400, 22), i ? '#52617A' : '#C6D3E8'); let z = 34; for (c.font = F(700, z, 'Outfit'); c.measureText(v).width > w - 40 && z > 16; c.font = F(700, z, 'Outfit')) z--; say(v, x + 22, t + 88, F(700, z, 'Outfit'), i ? '#00183D' : '#fff'); }); y += 118 + 44; continue; }
    const tw = sum(b.cols, (x) => x[1]), cw = b.cols.map((x) => x[1] / tw * (W - 2 * M)), cx = cw.map((_, i) => M + sum(cw.slice(0, i), (x) => x));
    const line = (cells, font, col, bg) => { const ls = cells.map((t, i) => wrap(t, cw[i] - 24, font)), hh = Math.max(...ls.map((l) => l.length)) * 29 + 20; return { hh, go: () => { const t = y; put(() => { if (bg) { c.fillStyle = bg; c.fillRect(M, t, W - 2 * M, hh); } else { c.fillStyle = '#DCE4EF'; c.fillRect(M, t + hh - 1, W - 2 * M, 1.5); } }); ls.forEach((l, i) => l.forEach((q, j) => say(q, b.cols[i][2] ? cx[i] + cw[i] - 12 : cx[i] + 12, t + 32 + j * 29, font, col, b.cols[i][2] ? 'right' : 'left'))); y += hh; } }; };
    const head = () => line(b.cols.map((x) => x[0]), F(600, 21), '#fff', '#0047AB').go(); room(b.rows.length < 6 ? 44 + 60 * (b.rows.length + 2) : 190); say(b.title, M, y + 26, F(700, 28, 'Outfit'), '#00183D'); y += 44; head();
    for (const [i, r] of b.rows.entries()) { const l = line(r, F(400, 22), '#1B2B45'); if (room(l.hh + (b.total && i === b.rows.length - 1 ? line(b.total, F(600, 22), '', '').hh : 0))) head(); l.go(); }
    if (b.total) { const l = line(b.total, F(600, 22), '#00183D', '#E3ECF8'); if (room(l.hh)) head(); l.go(); } y += 46;
  }
  const jpg = []; for (let i = 0; i < pages.length; i++) { c.setTransform(K, 0, 0, K, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); for (const f of pages[i]) f(); c.font = F(400, 19); c.fillStyle = '#52617A'; c.textAlign = 'left'; c.fillText('LPK Construction, Coimbatore', M, H - 48); c.textAlign = 'right'; c.fillText(`Page ${i + 1} of ${pages.length}`, W - M, H - 48); jpg.push(new Uint8Array(await (await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.8))).arrayBuffer())); }
  const parts = [], at0 = []; let len = 0; const add = (x) => { const b = typeof x === 'string' ? new TextEncoder().encode(x) : x; parts.push(b); len += b.length; }, obj = (n, ...x) => { at0[n] = len; add(n + ' 0 obj\n'); x.forEach(add); add('\nendobj\n'); };
  add('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${jpg.length}/Kids[${jpg.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`);
  jpg.forEach((d, i) => { const n = 3 + i * 3, q = 'q 595 0 0 842 0 0 cm /I Do Q'; obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`); obj(n + 1, `<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${d.length}>>stream\n`, d, '\nendstream'); obj(n + 2, `<</Length ${q.length}>>stream\n${q}\nendstream`); });
  const x0 = len; add(`xref\n0 ${at0.length}\n0000000000 65535 f \n${at0.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${at0.length}/Root 1 0 R>>\nstartxref\n${x0}\n%%EOF`);
  cv.width = cv.height = 0; return new Blob(parts, { type: 'application/pdf' });
}

/* ---------- bottom sheets ---------- */
const sheetView = () => {
  if (S.k === 'pick') {
    const m = S.t === 'materials', q = (S.q || '').trim();
    if (S.add) return h`<div class="sh" role="dialog" aria-modal="true" aria-label="Add new"><h2>Add ${q}</h2>${S.err && h`<p class="err" role="alert">${S.err}</p>`}${m ? h`<div class="f"><label for="s-x">Counted in</label><select id="s-x" data-u="s-o"><option value="">Choose a unit</option>${unitList(S.u)}</select><input id="s-o" ${S.u === 'other' ? '' : 'hidden'} maxlength="30" placeholder="Type the unit, for example: plank" aria-label="Your own unit"></div>` : h`<div class="f"><label for="s-x">WhatsApp mobile number (optional)</label><input id="s-x" type="tel"></div><div class="f"><label for="s-p">Place (optional)</label><input id="s-p" maxlength="200"></div>`}<button class="b" data-a="addName" ${busy ? 'disabled' : ''}>Add ${m ? 'material' : 'vendor'}</button>${act('Cancel', 'close', '', 's')}</div>`;
    return h`<div class="sh full" role="dialog" aria-modal="true" aria-label="Choose"><div class="row" style="align-items:center"><h2>${m ? 'Choose material' : 'Choose vendor'}</h2><button class="bk" data-a="close">Close</button></div><div class="f"><label for="s-q">Search, or type a new name</label><input id="s-q" value="${S.q || ''}" autocomplete="off"></div><div class="opts" id="opts">${options()}</div></div>`;
  }
  return h`<div class="sh" role="dialog" aria-modal="true" aria-label="${S.title}"><h2>${S.title}</h2>${S.text && h`<p>${S.text}</p>`}${S.err && h`<p class="err" role="alert">${S.err}</p>`}${S.ask && h`<div class="f"><label for="s-x">${S.ask}</label><input id="s-x" type="${S.type || 'text'}"></div>`}<button class="b ${S.danger ? 'd' : ''}" data-a="${S.ok}" ${busy ? 'disabled' : ''}>${S.yes}</button>${act('Cancel', 'close', '', 's')}</div>`;
};
const options = () => { const q = (S.q || '').trim(), l = [...D[S.t]].sort((a, b) => a.name.localeCompare(b.name)), f = l.filter((x) => x.name.toLowerCase().includes(q.toLowerCase()));
  return h`${q && !l.some((x) => same(x.name, q)) && h`<button class="b" style="margin-bottom:8px" data-a="startAdd">Add "${q}"</button>`}${f.map((x) => h`<button class="it" data-a="choose" data-id="${x.id}"><b>${x.name}</b><br><span class="mut">${x.unit || x.mobile || ''}</span></button>`)}${!f.length && !q && h`<p class="mut">The list is empty. Type a name to add the first one.</p>`}`; };

/* ---------- drawing ---------- */
function draw1(view) { try { return out(view()); } catch (e) { LASTERR = e?.message || String(e); console.error(e); return out(h`${top('Update needed')}<main><p class="err" role="alert">${NEED}</p><p>Your saved entries are safe on this phone.</p>${act('Go to sites', 'reset')}${LIVE && SES ? act('Log out', 'quit', '', 's') : ''}<p class="hint">For the admin: ${LASTERR.slice(0, 200)}</p></main>`); } }
function render() {
  if (LOCKED) { $('#sheet').innerHTML = ''; $('#app').innerHTML = draw1(V.locked); document.body.style.overflow = ''; return; }
  if (ME?.role === 'customer' && !CUSTOMER_MAY.includes(R.n)) { R = { n: 'mine' }; push(R, true); }
  const y = scrollY, view = V[R.n] || V.sites;
  $('#app').innerHTML = (ME && ['sites', 'site', 'bills', 'reminders', 'insights', 'more', 'mine'].includes(R.n) ? out(strip()) : '') + draw1(view);
  $('#sheet').innerHTML = S ? out(sheetView()) : '';
  document.body.style.overflow = S ? 'hidden' : '';
  scrollTo(0, y);
  if (R.n !== 'file' && R.n !== 'report' && DOC) { DOC.close(); DOC = null; }
  if ($('#doc')) { const x = R.n === 'report' ? { id: 'report ' + JSON.stringify(R), name: reportName(), make: makeReport } : by('files', R.id); if (DOC?.id !== x.id) { DOC?.close(); DOC = viewer(x); } if (DOC.box.classList.contains('max')) document.body.style.overflow = 'hidden'; const v = DOC.box.firstChild, t = v.scrollTop; $('#doc').replaceWith(DOC.box); v.scrollTop = t; }
  const show = async (q, get) => { for (const i of document.querySelectorAll(q)) try { const b = await get(i.dataset.photo || i.dataset.thumb); if (!b) { i.replaceWith(Object.assign(document.createElement('span'), { className: 'ph', textContent: 'Open' })); continue; } const u = typeof b === 'string' ? b : URL.createObjectURL(b); i.src = u; if (u !== b) i.onload = () => { i.classList.add('ok'); URL.revokeObjectURL(u); }; } catch (e) { i.replaceWith(explain(e)); } };
  show('[data-photo]', (id) => id.startsWith('data:') ? id : Store.file(id)); show('[data-thumb]', Store.has);
}
const run = async (job, onErr) => {
  if (busy) return; busy = true; render();
  try { await job(); busy = false; return true; } catch (e) { busy = false; onErr(explain(e)); render(); return false; }
};
const sheetErr = (m) => { if (S) S.err = m; else toast(m); };
const quick = async (job, msg) => { if (await run(job, sheetErr)) { S = null; render(); if (msg) toast(msg); } };

/* ---------- actions ---------- */
const A = {
  back, go: (e) => go(e.dataset.to, JSON.parse(e.dataset.p)), close: () => { S = null; render(); },
  chip: (e) => { R[e.dataset.k] = e.dataset.id; push(R, true); render(); },
  tab: (e) => { R.tab = e.dataset.id; push(R, true); render(); },
  pick: (e) => { S = { k: 'pick', key: e.dataset.k, t: e.dataset.t, q: '' }; render(); $('#s-q').focus(); },
  choose: (e) => { set(S.key, e.dataset.id); },
  startAdd: () => { S.add = true; render(); $('#s-x').focus(); },
  addName: async () => { let x = $('#s-x').value.trim(); const s = S; if (s.t === 'materials' && x === 'other') x = $('#s-o').value.trim().toLowerCase(); if (s.t === 'materials' && !x) { s.err = 'Choose a unit, or type your own.'; s.u = $('#s-x').value; return render(); } const row = { id: s.id ||= uid(), name: s.q.trim(), ...(s.t === 'materials' ? { unit: x } : { mobile: x, place: $('#s-p').value.trim() }) }; if (await run(() => Store.put(s.t, row), sheetErr)) set(s.key, row.id); },
  src: (e) => { const v = F.v; v.src = e.dataset.id; if (v.src === 'new') v.contract = null; else { const o = offers(v); v.contract = null; if (o.length === 1) useContract(v, o[0]); } render(); },
  contract: (e) => { useContract(F.v, by('contracts', e.dataset.id)); render(); },
  kind: (e) => { F.v.kind = e.dataset.id; render(); },
  save: async () => { const X = FORMS[F.f], v = F.v, m = F.prep ? 'Wait a moment, the bill is still being prepared.' : X.check(v); F.err = m || ''; if (m) { render(); return scrollTo(0, 0); }
    if (await run(() => X.save(v), (t) => { F.err = t; scrollTo(0, 0); })) { if (X.after && !F.old) X.after(v); else back(); if (X.name !== 'purchase' && X.name !== 'vendor bill') toast('Saved'); } },
  askDelete: () => { S = { title: 'Delete this entry?', text: F.f === 'purchase' && D.payments.some((x) => x.purchase === F.v.id) ? 'This cannot be undone. The payment stays, as an advance to the vendor.' : 'This cannot be undone.', ok: 'delete', yes: 'Delete', danger: true }; render(); },
  delete: async () => { const X = FORMS[F.f], id = F.v.id, t = F.f; if (await run(async () => { if (t === 'purchase') { for (const x of D.deliveries.filter((y) => y.purchase === id && !y.delivered_on)) await Store.del('deliveries', x.id); if (owner()) for (const x of D.reminders.filter((y) => y.purchase === id)) await Store.del('reminders', x.id); } await Store.del(X.table, id); }, sheetErr)) { S = null; if (history.state?.d > 1 && ['purchase', 'payment', 'site', 'enquiry'].includes(t)) history.go(-2); else back(); toast('Deleted'); } },
  retry: async (e) => { if (!navigator.onLine) return toast('No internet. The file is safe on this phone.'); await setFile(e.dataset.id, { _err: undefined }); render(); sync(true); },
  opt: (e) => { F.v[e.dataset.k] = e.dataset.id; render(); },
  remDone: (e) => quick(() => Store.put('reminders', { ...by('reminders', e.dataset.id), done_on: today() }), 'Reminder done'),
  stageDone: async (e) => { const g = stageOf(e.dataset.id); if (g?.now) await quick(() => Store.put('quotes', { ...g.q, stages: g.l.map((s, i) => i === g.i ? { ...s, done: today() } : s) }), g.now.n + ' finished'); },
  stageBack: async (e) => { const g = stageOf(e.dataset.id), k = g ? (g.i < 0 ? g.l.length : g.i) - 1 : -1; if (k >= 0) await quick(() => Store.put('quotes', { ...g.q, stages: g.l.map((s, i) => i === k ? { ...s, done: null } : s) }), g.l[k].n + ' is in progress again'); },
  split: (e) => { const v = F.v, to = e.dataset.id; if (v.split === to) return; const b = num(v.base); if (b > 0) for (const s of v.stages) if (s.v !== '' && s.v != null) s.v = to === 'percent' ? r2(num(s.v) / b * 100) : r2(b * num(s.v) / 100); v.split = to; render(); },
  addExtra: () => { F.v.extras.push({ n: '', v: '' }); render(); document.querySelector(`[data-xt="${F.v.extras.length - 1}"]`).focus(); },
  dropExtra: (e) => { F.v.extras.splice(+e.dataset.id, 1); render(); },
  dropPic: (e) => { if (e.dataset.id) F.v.photos = F.v.photos.filter((i) => i !== e.dataset.id); else { URL.revokeObjectURL(F.pics[+e.dataset.n].url); F.pics.splice(+e.dataset.n, 1); } render(); },
  unlock: () => askPhone(), forgot: () => A.quit(),
  lockPhone: async () => { LOCK = { k: 'phone' }; await idb.put('kv', 'lock', LOCK); R = { n: 'lock' }; render(); toast('App lock is on'); },
  lockOff: async () => { LOCK = null; await idb.del('kv', 'lock'); R = { n: 'lock' }; render(); toast('App lock is off'); },
  push: async () => { if (PUSH) { await pushOff(); render(); return toast('Enquiry notifications are off'); } if (await run(pushOn, toast)) { render(); toast('Enquiry notifications are on'); } },
  watch: async () => { WATCH = !WATCH; await idb.put('kv', 'watch', WATCH); watchPhone(); render(); toast(WATCH ? 'Notifications are on. Allow them if the phone asks.' : 'Notifications are off'); },
  addLine: () => { const v = F.v, p = v.L.at(-1), i = ++v.n; v.L.push(i); for (const k of ['s', 't', 'e']) v[k + i] = v[k + p] || ''; render(); document.querySelector('#i-s' + i).scrollIntoView({ block: 'center' }); },
  dropLine: (e) => { F.v.L = F.v.L.filter((i) => i !== +e.dataset.id); render(); },
  addStage: () => { F.v.stages.push({ n: '', v: '' }); render(); document.querySelector(`[data-st="${F.v.stages.length - 1}"]`).focus(); },
  dropStage: (e) => { F.v.stages.splice(+e.dataset.id, 1); render(); },
  usual: () => { const b = num(F.v.base); if (F.v.split !== 'percent' && !b) { F.err = 'Type the site budget first.'; return render(), scrollTo(0, 0); } F.v.stages = USUAL.map(([n, v]) => ({ n, v: F.v.split === 'percent' ? v : r2(b * v / 100) })); render(); },
  stage: async (e) => { const x = by('enquiries', R.id), k = e.dataset.id; if (!x || x.status === k) return; await quick(() => Store.put('enquiries', { ...x, status: k }), 'Marked as ' + STAGE[k].toLowerCase()); },
  sharePlain: async () => { try { await sendFile(await DOC.x.blob, reportName() + '.pdf', '', ''); } catch (q) { if (q?.name !== 'AbortError') toast(explain(q)); } },
  saveReport: async () => { try { await saveBlob(await DOC.x.blob, reportName() + '.pdf'); } catch (q) { toast(explain(q)); } },
  shareReport: async () => { try { const d = DOC, blob = await d.x.blob, to = forOut() ? outText() : null, o = outLog(); await sendFile(blob, reportName() + '.pdf', digitsOf(to?.mobile), to?.text); const file = await keepDoc(d, to?.text || ''); await logSend({ ...o, who: o.who || '', phone: digitsOf(to?.mobile), message: to?.text || '', file }); if (DOC === d) render(); toast('Saved in WhatsApp history'); } catch (q) { if (q?.name !== 'AbortError') toast(explain(q)); } },
  driveReport: async () => { const d = DOC; if (d.sent) return; d.sent = true; render(); try { await keepDoc(d, forOut() ? outText().text : ''); toast(navigator.onLine ? 'Sending to Google Drive' : 'Saved. It goes to Google Drive when internet is back'); } catch (q) { d.sent = false; toast(explain(q)); } render(); },
  sendDoc: async (e) => { const x = by('files', e.dataset.id); try { await sendFile(await Store.file(x.id), x.name, '', ''); } catch (q) { if (q?.name !== 'AbortError') toast(explain(q)); } },
  saveFile: async (e) => { const x = by('files', e.dataset.id); toast('Preparing the file'); try { await saveBlob(await Store.file(x.id), x.name); } catch (q) { toast(explain(q)); } },
  askFile: (e) => { S = { title: 'Delete this file?', text: LIVE ? 'It also moves to the bin in Google Drive.' : 'This cannot be undone.', ok: 'deleteFile', yes: 'Delete', danger: true, id: e.dataset.id }; render(); },
  deleteFile: async () => { const id = S.id; if (await run(() => Store.del('files', id), sheetErr)) { S = null; back(); toast('Deleted'); } },
  askFolder: (e) => { S = { title: 'Add folder', ask: 'Folder name', ok: 'folder', yes: 'Open folder', text: 'The folder is kept once you add the first file.', id: e.dataset.id }; render(); $('#s-x').focus(); },
  folder: () => { const x = $('#s-x').value.trim().replace(/[\\/|]/g, ' ').slice(0, 60); if (!x) { S.err = 'Type a folder name.'; return render(); } const f = FOLDERS.concat(at('files', S.id).map((y) => y.folder)).find((y) => same(x, y)) || x; if (f === PRIVATE && !owner()) { S.err = 'That name is reserved for the owner.'; return render(); } go('folder', { id: S.id, folder: f }); },
  sync: async () => { if (D.files.some((x) => x._err)) await commit({ ...ST, D: { ...D, files: D.files.map((x) => x._err ? { ...x, _err: undefined } : x) } }); sync(true); if (R.n === 'sync') render(); }, relogin: () => { R = { n: 'login' }; render(); },
  theirs: (e) => quick(() => commit({ ...ST, ISS: ST.ISS.filter((x) => x.k !== e.dataset.id) })),
  mine: (e) => quick(async () => { const x = ST.ISS.find((y) => y.k === e.dataset.id), m = x.mine, now = by(x.t, x.id), d = { ...D, [x.t]: D[x.t].filter((y) => y.id !== x.id) }; if (!m.del) d[x.t] = d[x.t].concat({ ...m.row, _rev: now?._rev || 0 }); await commit({ ...ST, D: d, ISS: ST.ISS.filter((y) => y.k !== x.k), OUT: { ...ST.OUT, [x.t + ':' + x.id]: { ...m, op: uid(), base: now?._rev || 0 } } }); later(); }),
  disconnect: async () => { await saveSession(null); await idb.del('kv', 'link'); tell('session'); LINK = ''; LIVE = false; ME = null; R = { n: 'login' }; render(); },
  approve: (e) => quick(() => Store.put('purchases', { ...by('purchases', e.dataset.id), status: 'approved', owner_note: '' }), 'Bill approved'),
  askReturn: (e) => { S = { title: 'Send this bill back?', ask: 'What should be corrected?', ok: 'return', yes: 'Send back', id: e.dataset.id }; render(); $('#s-x').focus(); },
  return: () => { const id = S.id, note = $('#s-x').value.trim(); quick(() => Store.put('purchases', { ...by('purchases', id), status: 'returned', owner_note: note }), 'Bill sent back'); },
  deliver: (e) => { const x = by('deliveries', e.dataset.id); if (by('purchases', x.purchase)) { S = { title: 'Material delivered?', text: `${nm('materials', x.material)}, ${qu(x.qty, x.material)}, from ${nm('vendors', x.vendor)}.`, ok: 'deliverOnly', yes: 'Yes, delivered', id: x.id }; return render(); } S = { title: 'Material delivered?', text: `${nm('materials', x.material)}, ${qu(x.qty, x.material)}. You can add the bill now or later.`, ok: 'deliverBill', yes: 'Delivered, add the bill', id: x.id }; render(); const c = document.createElement('div'); c.innerHTML = out(act('Delivered, bill later', 'deliverOnly', '', 'k')); $('.sh').insertBefore(c, $('.sh').lastElementChild); },
  deliverBill: () => { const x = by('deliveries', S.id); go('form', { f: 'purchase', site: x.site, material: x.material, vendor: x.vendor, contract: x.contract, qty: x.qty, delivery: x.id }); },
  deliverOnly: () => { const x = by('deliveries', S.id); quick(() => Store.put('deliveries', { ...x, delivered_on: today() }), 'Marked delivered'); },
  undeliver: (e) => quick(() => Store.put('deliveries', { ...by('deliveries', e.dataset.id), delivered_on: null }), 'Moved back'),
  copy: async (e) => { try { await navigator.clipboard.writeText(receiptText(by('payments', e.dataset.id))); toast('Details copied'); } catch { toast('Copy is blocked here. Use WhatsApp instead.'); } },
  askEmpty: () => { S = { title: 'Remove all data?', text: 'This removes the samples and everything you added in this browser.', ok: 'empty', yes: 'Remove all', danger: true }; render(); },
  empty: () => quick(async () => { const d = Object.fromEntries(TABLES.map((t) => [t, []])); d.profiles = D.profiles; await commit({ ...blank(), D: d }); try { localStorage.removeItem(KEY); } catch {} for (const k of await idb.keys('blobs')) await idb.del('blobs', k); }, 'Ready for your own sites'),
  backup: () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' })); a.href = u; a.download = 'site-expenses-backup-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); },
  home: () => { history.replaceState(null, ''); location.reload(); },
  // Leaves the login only. Entries that were not sent stay on this phone for the next login with the same account.
  quit: async () => { await pushOff(); await idb.del('kv', 'seen'); await saveSession(null); tell('session'); history.replaceState(null, ''); location.reload(); },
  reset: () => { F = S = null; go('sites'); },
  logout: () => { if (LIVE && waiting()) { S = { title: `${waiting()} not sent yet`, text: 'Logging out removes this account from the phone. Entries that were not sent will be lost. Sync first to keep them.', ok: 'leave', yes: 'Log out and lose them', danger: true }; return render(); } A.leave(); },
  leave: async () => { if (syncing) return toast('Wait until the sync finishes.'); await pushOff(); await idb.del('kv', 'seen'); clearTimeout(lt); if (LIVE) { const ids = D.files.map((x) => x.id); await idb.del('kv', 'st:' + space()); for (const k of ids) await idb.del('blobs', k); await saveSession(null); } else who.set(null); tell('session'); ST = null; D = {}; ME = null; R = { n: 'login' }; F = S = null; push(R, true); render(); }
};
function set(k, id) { const v = F.v; v[k] = id; S = null; F.err = '';
  if (F.f === 'multi') { if (k[0] === 'm') { const i = k.slice(1); delete v['g' + i]; v['r' + i] = mRate(v, i); } else if (k === 'vendor') for (const i of v.L) if (v['m' + i] && !num(v['r' + i])) v['r' + i] = mRate(v, i); }
  if (k === 'material' && F.f === 'purchase') { v.gst = taxOf(id).gst; const o = offers(v); v.contract = null; v.rate = ''; if (o.length) { v.src = 'contract'; if (o.length === 1) useContract(v, o[0]); } else { v.src = 'new'; } }
  render(); }
// On Android the WhatsApp app is opened directly. A normal wa.me link would load WhatsApp's web page over this app when it runs inside an app wrapper.
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('a[href^="https://wa.me/"]'); if (!a) return;
  const u = new URL(a.href), phone = u.pathname.slice(1), text = u.searchParams.get('text') || '';
  if (a.dataset.log && ME) { const o = JSON.parse(a.dataset.log), d = R.n === 'report' && forOut() ? DOC : null; (async () => { try { const file = d ? await keepDoc(d, text) : o.file || null; await logSend({ ...o, who: o.who || '', phone, message: text, file }); } catch (e) { toast(explain(e)); } })(); }
  if (!/Android/i.test(navigator.userAgent)) return; ev.preventDefault();
  openWa(phone, text);
});
document.addEventListener('click', (ev) => { if (ev.target.id === 'sheet') return A.close(); const e = ev.target.closest('[data-a]'); if (e && !e.disabled) A[e.dataset.a]?.(e); });
document.addEventListener('input', (ev) => { const e = ev.target;
  if (e.id === 's-q') { S.q = e.value; $('#opts').innerHTML = out(options()); return; }
  if (e.id === 'q') { R.q = e.value; $('#results').innerHTML = out(R.n === 'enquiries' ? enqRows() : R.n === 'sent' ? sentRows() : R.n === 'prices' ? priceRows((R.q || '').trim().toLowerCase()) : R.by === 'vendor' ? vendorBillRows() : billRows()); return; }
  if (F && e.dataset.xt) { F.v.extras[e.dataset.xt][e.dataset.sk] = e.value; if ($('#total')) $('#total').textContent = FORMS[F.f].total(F.v); return paintForm(); }
  if (F && e.dataset.st) { F.v.stages[e.dataset.st][e.dataset.sk] = e.value; return paintForm(); }
  if (e.dataset.tick && F) { F.v.sites = F.v.sites.filter((i) => i !== e.dataset.tick).concat(e.checked ? [e.dataset.tick] : []); return; }
  if (!e.dataset.k || !F) return;
  if (e.type === 'checkbox') { F.v[e.dataset.k] = e.checked; if (e.dataset.k === 'tax' && e.checked && !num(F.v.gst)) F.v.gst = F.f === 'purchase' ? taxOf(F.v.material).gst : 18; return render(); }
  F.v[e.dataset.k] = e.value;
  if ($('#total')) $('#total').textContent = FORMS[F.f].total(F.v);
  if ($('#live')) $('#live').textContent = live(F.v); paintForm(); });
document.addEventListener('change', async (ev) => { const e = ev.target;
  if (e.id === 'i-role' && F) return render();
  if (e.id === 'i-pics' && e.files.length) { const f = F, l = [...e.files], bad = []; f.pics ||= []; f.prep = true; f.err = ''; render(); for (const file of l) { if (f.pics.length + f.v.photos.length >= 12) { bad.push('Only 12 photos fit in one report.'); break; } try { const blob = await prepare(file); if (blob.type === 'application/pdf') throw new Error('Choose photos, not a PDF.'); f.pics.push({ blob, url: URL.createObjectURL(blob), n: f.pics.length + f.v.photos.length + 1 }); } catch (x) { bad.push(x.message); } } f.prep = false; f.err = bad[0] || ''; if (F === f) render(); return; }
  if (e.id === 'i-file' && e.files[0]) { const f = F, file = e.files[0]; f.prep = true; f.err = ''; render(); try { f.blob = await prepare(file); } catch (x) { f.err = x.message; scrollTo(0, 0); } f.prep = false; if (F === f) render(); }
  if (e.dataset.plan) { const g = stageOf(e.dataset.plan); if (g?.now) await quick(() => Store.put('quotes', { ...g.q, stages: g.l.map((s, i) => i === g.i ? { ...s, plan: e.value || null } : s) }), 'Plan saved'); return; }
  if (e.id === 'i-g' && F && e.value) { const g = GST[e.value]; F.v.gst = g[2]; F.v.hsn = g[1]; return render(); }
  if (e.dataset.u) { const o = $('#' + e.dataset.u), own = e.value === 'other'; o.hidden = !own; if (o.dataset.k) { o.value = own ? '' : e.value; F.v[o.dataset.k] = o.value; } if (own) o.focus(); return; }
  if (e.id === 'i-files' && e.files.length && !PREP) { const l = [...e.files], { id, folder } = R, bad = []; let ok = 0;
    for (const [i, f] of l.entries()) { PREP = { i: i + 1, of: l.length }; if (R.n === 'folder') render(); await nap(30);
      try { const b = await prepare(f), n = f.name.replace(/\.[^.]*$/, '').slice(0, 80) || 'Photo'; await Store.addFile(id, folder, b, n + (b.type === 'application/pdf' ? '.pdf' : b.type === 'image/png' ? '.png' : b.type === 'image/webp' ? '.webp' : '.jpg')); ok++; } catch (x) { bad.push([f.name, explain(x)]); if (x?.name === 'QuotaExceededError') break; } }
    PREP = null; if (bad.length) S = { title: `${bad.length} not added`, text: bad.map(([n, m]) => `${n}: ${m}`).join(' '), ok: 'close', yes: 'OK' }; render(); if (ok) toast(ok === 1 ? 'File added' : ok + ' files added'); } });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && S) A.close(); });
document.addEventListener('submit', async (ev) => {
  if (ev.target.id === 'unlock') { ev.preventDefault(); return tryPin($('#pin').value.trim()); }
  if (ev.target.id === 'setpin') { ev.preventDefault(); const a = $('#n1').value.trim(), b = $('#n2').value.trim(); if (!/^\d{4,6}$/.test(a)) R.err = 'Use 4 to 6 numbers.'; else if (a !== b) R.err = 'The two PINs are not the same.'; else { LOCK = { k: 'pin', h: await pinKey(a), bad: 0, until: 0 }; await idb.put('kv', 'lock', LOCK); R = { n: 'lock' }; render(); return toast('App lock is on'); } return render(); }
 ev.preventDefault(); if (busy) return; const id = ev.target.id, val = (q) => $(q)?.value || '';
  const fail = (m, keep = {}) => { busy = false; R = { ...R, err: m }; render(); for (const [q, v] of Object.entries(keep)) if ($(q)) $(q).value = v; };
  if (id === 'connect') { const l = val('#cl').trim(); if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(l) && !/^http:\/\/localhost/.test(l)) return fail('That is not a Google web app link. It starts with https://script.google.com and ends with /exec.', { '#cl': l });
    busy = true; ev.target.querySelector('.b').disabled = true; LINK = l;
    try { const a = await (await fetch(l)).json(); if (a.app !== 'site-expenses') throw 0; await idb.put('kv', 'link', l); who.set(null); tell('session'); LIVE = true; busy = false; ME = null; SES = null; R = { n: 'login' }; push(R, true); render(); }
    catch { LINK = ''; fail('This link did not answer. Check the internet connection, and that the web app is deployed with access set to Anyone.', { '#cl': l }); } return; }
  if (id === 'login') { const u = val('#le').trim().toLowerCase(), p = val('#lp');
    if (!LIVE) { const t = TRIAL[u]; if (!t || t[0] !== p) return fail('Wrong username or password.', { '#le': u }); who.set(t[1]); tell('session'); R = { n: 'sites' }; push(R, true); return boot(); }
    busy = true; ev.target.querySelector('.b').disabled = true;
    try { const k = await keyOf(u, p), a = await api({ action: 'login', username: u, key: k, token: '' }); await saveSession({ link: LINK, token: a.token, me: a.me, must: a.must }); tell('session'); oldKey = a.must ? k : null; busy = false; syncErr = ''; R = { n: a.must ? 'password' : 'sites' }; push(R, true); a.must ? render() : await boot(); }
    catch (x) { fail(navigator.onLine ? explain(x) : 'You need internet for the first login on this phone.', { '#le': u }); } return; }
  if (id === 'newpass') { const n = val('#p1'), p0 = val('#p0'); if (n !== val('#p2')) return fail('The two passwords are not the same.'); busy = true; ev.target.querySelector('.b').disabled = true;
    try { const u = SES.me.username, a = await api({ action: 'password', old: oldKey || await keyOf(u, p0), key: await keyOf(u, n) }); await saveSession({ link: LINK, token: a.token, me: a.me }); tell('session'); oldKey = null; busy = false; R = { n: 'sites' }; push(R, true); await boot(); toast('Password changed'); }
    catch (x) { fail(explain(x)); } } });

/* ---------- start ---------- */
async function boot(kept) {
  try {
    LINK = cfg.sync || await idb.get('kv', 'link') || ''; LIVE = !!LINK;
    if (LIVE) { SES = await idb.get('kv', 'session') || null; if (SES && SES.link !== LINK) SES = null; if (!SES) { R = { n: 'login', err: R.err }; return render(); } ME = SES.me; if (SES.must) { R = { n: 'password' }; return render(); } }
    else if (!who.get()) { R = { n: ['login', 'connect'].includes(R.n) ? R.n : 'login', err: R.err }; return render(); }
    LOCK = await idb.get('kv', 'lock') || null; WATCH = !!await idb.get('kv', 'watch'); if (LOCK && LIVE && !LOCKED && !boot.ran) { LOCKED = true; } boot.ran = true; watchPhone();
    pushSub().then((s) => { PUSH = !!s && Notification.permission === 'granted'; if (PUSH && R.n === 'more') render(); }).catch(() => {});
    await Store.load();
    if (!LIVE) ME = by('profiles', who.get()) || D.profiles[0];
    // Only a phone with nothing saved yet has to wait for Google. Otherwise the app opens at once and syncs behind.
    if (LIVE && !ST.since && !D.sites.length && !waiting()) { const was = R; R = { n: 'load' }; render(); await sync(); if (R.n !== 'load') return; R = was; if (!ST.since) throw new Error(syncErr || (navigator.onLine ? 'Your sites did not arrive from Google yet. Try again.' : 'Connect to the internet once to get your sites.')); }
    if (['login', 'connect', 'fail', 'password'].includes(R.n)) R = { n: 'sites' };
    if (R.n === 'insights' && !owner()) R = { n: 'sites' };
    if (kept?.R && !['login', 'password', 'connect'].includes(kept.R.n)) { R = kept.R; if (kept.F) F = kept.F; } else if (!F && history.state?.r && !['login', 'password', 'connect', 'fail'].includes(history.state.r.n)) R = history.state.r;
    if (/[?&]go=enquiries\b/.test(location.search) && owner()) { R = { n: 'enquiries' }; F = null; try { history.replaceState({ r: R, d: 0 }, '', location.pathname); } catch {} }
    push(R, true); render(); if (LOCKED && LOCK.k === 'phone') askPhone(); if (LIVE) sync();
  } catch (e) { R = { n: 'fail', err: explain(e) }; render(); }
}
addEventListener('online', () => { pause = 15000; sync(); }); addEventListener('offline', paintSync);
document.addEventListener('visibilitychange', () => { if (!document.hidden && LIVE && ME && ST) { pause = 15000; sync(); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && DOC?.box.classList.contains('max')) DOC.box.querySelector('.fu').click(); });
window.claude?.hot?.snapshot?.(() => ({ R, F: F && { ...F, blob: null, v: { ...F.v, pass: undefined } } }));
window.APP_OK = true;
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.go === 'enquiries' && ME && owner() && !F && !busy) { go('enquiries'); sync(); } });
// A tab or app left open for days moves to the newest version by itself, when nothing is being typed or sent.
const VER = +(document.querySelector('script[src*="app.js?v="]')?.src.match(/v=(\d+)/)?.[1] || 0); let looked = 0;
async function newer() {
  if (window.claude || !VER || !navigator.onLine || document.hidden || Date.now() - looked < 60000) return; looked = Date.now();
  try { const n = +((await (await fetch('index.html', { cache: 'no-store' })).text()).match(/app\.js\?v=(\d+)/)?.[1] || 0); if (n <= VER || F || S || busy || UP || PREP || DOC || sessionStorage.getItem('upd') === String(n)) return; sessionStorage.setItem('upd', n); location.reload(); } catch {}
}
document.addEventListener('visibilitychange', newer); addEventListener('focus', newer); setInterval(newer, 300000);
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
if (!window.claude && 'serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.storage?.persist?.().catch(() => {}); }
}
