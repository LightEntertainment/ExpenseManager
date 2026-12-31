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
const TABLES = ['sites', 'site_money', 'materials', 'vendors', 'contracts', 'purchases', 'deliveries', 'funds', 'payments', 'files', 'profiles'];
const FOLDERS = ['Material bills', 'Site plans', 'Site photos', 'Customer images', 'Other documents', 'Owner documents'];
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
    materials: M.map(([k, name, unit]) => ({ id: n(k), name, unit })),
    vendors: V.map(([k, name]) => ({ id: n(k), name, mobile: '' })),
    contracts: [['c1', 'cement', 'depot', 3000, 390], ['c2', 'steel', 'yard', 30000, 62], ['c3', 'msand', 'sand', 300, 1450], ['c4', 'brick', 'works', 70000, 9]].map(([k, m, v, qty, rate]) => ({ id: n(k), site: s, material: n(m), vendor: n(v), qty, rate, start: day(-120), until: day(180), terms: 'Pay within 15 days' })),
    purchases: [p('cement', 'depot', 'c1', 300, 390, -4), p('steel', 'yard', 'c2', 2000, 62, -7), p('msand', 'sand', 'c3', 40, 1450, -10), p('brick', 'works', 'c4', 8000, 9, -12), p('wire', 'elec', null, 20, 1700, -1, 'waiting')],
    deliveries: [['msand', 'sand', 'c3', 20, -2], ['steel', 'yard', 'c2', 1000, 1], ['brick', 'works', 'c4', 4000, 3], ['cement', 'depot', 'c1', 200, 5]].map(([m, v, c, qty, d]) => ({ id: uid(), site: s, material: n(m), vendor: n(v), contract: n(c), qty, due: day(d), delivered_on: null, note: '' })),
    funds: [[2000000, -130, 'Advance', 'Bank transfer'], [1500000, -80, 'Foundation complete', 'Bank transfer']].map(([amount, d, stage, mode]) => ({ id: uid(), site: s, amount, date: day(d), stage, mode, ref: '' })),
    payments: [[n('sand'), 58000, -8, 'Bank transfer', ''], [n('works'), 72000, -9, 'Bank transfer', ''], [n('yard'), 60000, -3, 'UPI', ''], [null, 240000, -5, 'Cash', 'Labour']].map(([vendor, amount, d, mode, payee]) => ({ id: uid(), site: s, vendor, payee, amount, date: day(d), mode, ref: '' })),
    profiles: [{ id: 'me', name: 'Owner', role: 'owner' }, { id: 'eng', name: 'Site engineer', role: 'engineer' }]
  };
}
const explain = (e) => {
  const m = e?.message || String(e);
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
  return { D: D2, OUT, ISS: [...I.values()], since: next.since !== base.since ? next.since : cur.since, last: next.last !== base.last ? next.last : cur.last, v: next.v };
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
    n ||= blank(); for (const t of TABLES) n.D[t] ||= []; use(n);
  },
  async put(t, row) { const OUT = queue(t, row.id, row); await commit({ ...ST, OUT, D: { ...D, [t]: D[t].filter((x) => x.id !== row.id).concat({ ...row, _rev: by(t, row.id)?._rev || 0 }) } }); later(); },
  async del(t, id) {
    if (TABLES.some((k) => D[k].some((x) => Object.keys(REF).some((c) => REF[c] === t && x[c] === id)))) throw new Error('This is used in other entries, so it cannot be deleted.');
    const x = by(t, id), OUT = t === 'files' && x._local ? ST.OUT : queue(t, id), d = { ...D, [t]: D[t].filter((y) => y.id !== id) };
    if (t === 'sites') { d.site_money = D.site_money.filter((y) => y.id !== id); delete OUT['site_money:' + id]; }
    await commit({ ...ST, OUT, D: d }); if (t === 'files') await idb.del('blobs', id); later();
  },
  async addFile(site, folder, blob, name) {
    const id = uid(); await idb.put('blobs', id, blob);
    await commit({ ...ST, D: { ...D, files: D.files.concat({ id, site, folder, name, type: blob.type, size: blob.size, date: today(), created_by: ME.id, by: ME.name, _rev: 0, _local: LIVE }) } });
    later(); return id;
  },
  has: (id) => idb.get('blobs', id),
  async file(id) { let b = await idb.get('blobs', id); if (!b && LIVE) { const a = await api({ action: 'file', id }); b = new Blob([Uint8Array.from(atob(a.data), (c) => c.charCodeAt(0))], { type: a.type }); await idb.put('blobs', id, b).catch(() => {}); } if (!b) throw new Error('This file is not on this phone.'); return b; }
};

/* ---------- Google: login and sync ---------- */
async function api(q) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 120000);
  try {
    // Sent as plain text on purpose: Google Apps Script cannot answer the browser's extra check for JSON.
    const a = await fetch(LINK, { method: 'POST', body: JSON.stringify({ token: SES?.token, ...q }), signal: c.signal }), s = await a.text(); let o;
    try { o = JSON.parse(s); } catch { throw new Error('The Google link did not answer correctly. Check that the web app is deployed with access set to Anyone.'); }
    if (!o.ok) throw Object.assign(new Error(o.message), { code: o.code }); return o;
  } finally { clearTimeout(t); }
}
async function keyOf(username, password) {
  if (!crypto.subtle) throw new Error('Open the app with its https address to log in.');
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(password), 'PBKDF2', false, ['deriveBits']);
  return [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('site-expenses:' + username.trim().toLowerCase()), iterations: 200000 }, k, 256))].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const saveSession = (s) => { SES = s; return s ? idb.put('kv', 'session', s) : idb.del('kv', 'session'); };
let syncing = false, syncErr = '', lt;
const later = () => { if (LIVE) { clearTimeout(lt); lt = setTimeout(() => sync(), 1500); paintSync(); } };
const waiting = () => Object.keys(ST?.OUT || {}).length + (D.files || []).filter((x) => x._local).length;
const mapIds = (o, from, to) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, REF[k] && v === from ? to : v]));
async function round() {
  const rank = (o) => (o.del ? 100 - TABLES.indexOf(o.t) : TABLES.indexOf(o.t));
  const ops = Object.values(ST.OUT).sort((a, b) => rank(a) - rank(b)).slice(0, 300), since = ST.since;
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
  const changed = SES.me.role !== a.me.role; ME = a.me; await saveSession({ ...SES, me: a.me });
  await commit({ ...ST, D: d, OUT, ISS, since: changed ? 0 : a.rev });
  if (changed) return round();
  if (Object.values(ST.OUT).some((o) => !ops.some((x) => x.op === o.op))) return round();
}
const T_ALL = Object.fromEntries(TABLES.filter((t) => t !== 'profiles').map((t) => [t, 1]));
const label = (t, x) => t === 'purchases' ? `Purchase: ${nm('materials', x.material)}, ${rs(amt(x))}` : t === 'payments' || t === 'funds' ? `${t === 'funds' ? 'Money received' : 'Payment'}: ${rs(x.amount)}` : x.material ? `${t === 'contracts' ? 'Contract' : 'Delivery'}: ${nm('materials', x.material)}` : t === 'site_money' ? 'Site budget: ' + nm('sites', x.id) : x.name || 'Entry';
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
    for (const f of D.files.filter((x) => x._local && by('sites', x.site))) {
      const b = await idb.get('blobs', f.id); let row;
      if (!b) { await commit({ ...ST, D: { ...D, files: D.files.filter((x) => x.id !== f.id) } }); continue; }
      const data = await new Promise((ok, no) => { const q = new FileReader(); q.onload = () => ok(q.result.split(',')[1]); q.onerror = no; q.readAsDataURL(b); });
      ({ row } = await api({ action: 'upload', op: f.id, row: bare(f), data })); sent++;
      await commit({ ...ST, D: { ...D, files: D.files.filter((x) => x.id !== f.id).concat(row) } }); paintSync();
    }
    if (sent) await round();
    await commit({ ...ST, last: Date.now() });
    if (manual) toast(ST.ISS.length ? 'Synced. Some entries need your answer.' : 'Synced with Google');
  } catch (e) { if (SES === me || SES) { syncErr = explain(e); if (e.code === 'login') await saveSession({ ...SES, expired: true }); if (manual) toast(syncErr); } }
  syncing = false; if (!SES) return;
  if (!F && !S && !busy) render(); else paintSync();
}
const syncText = () => syncing ? 'Syncing' + (waiting() ? `, ${waiting()} to send` : '') : SES?.expired ? 'Log in again to sync' : syncErr ? 'Not synced. Tap for details' : ST.ISS.length ? `${ST.ISS.length} need your answer` : !navigator.onLine ? `Offline${waiting() ? `, ${waiting()} to send` : ''}` : waiting() ? `${waiting()} to send` : ST.last ? 'Synced ' + new Date(ST.last).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : 'Not synced yet';
// Only shown once a Google Sheet is connected. In the trial, "Connect Google Sheet" is on the login and More screens.
const strip = () => LIVE && h`<div class="trial row ${waiting() || syncErr || SES?.expired || ST.ISS.length ? 'hot' : ''}" style="align-items:center"><button class="lk" data-a="go" data-to="sync" data-p="{}" id="synct">${syncText()}</button><button class="b sm s" style="width:auto;min-height:44px" data-a="sync" id="syncb" ${syncing ? 'disabled' : ''}>Sync</button></div>`;
const paintSync = () => { if ($('#synct')) { $('#synct').closest('.trial').classList.toggle('hot', !!(waiting() || syncErr || SES?.expired || ST.ISS.length)); $('#synct').textContent = syncText(); $('#syncb').disabled = syncing; } };

/* ---------- data questions ---------- */
const by = (t, id) => (D[t] || []).find((x) => x.id === id);
const nm = (t, id) => by(t, id)?.name || 'Not named';
const at = (t, site) => D[t].filter((x) => x.site === site);
const newest = (l, k = 'date') => [...l].sort((a, b) => (b[k] || '').localeCompare(a[k] || ''));
const amt = (p) => r2(num(p.qty) * num(p.rate));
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
const wa = (mobile, text) => { let d = (mobile || '').replace(/\D/g, '').replace(/^0+/, ''); if (d.length === 10) d = '91' + d; return 'https://wa.me/' + d + '?text=' + encodeURIComponent(text); };

/* ---------- navigation ---------- */
let R = { n: 'sites' }, F = null, S = null, busy = false;
const push = (r, rep) => { try { history[rep ? 'replaceState' : 'pushState']({ r, d: rep ? history.state?.d || 0 : (history.state?.d || 0) + 1 }, ''); } catch {} };
const go = (n, p = {}, rep) => { R = { n, ...p }; F = null; S = null; push(R, rep); render(); scrollTo(0, 0); };
const back = () => { if (history.state?.d > 0) history.back(); else go('sites', {}, true); };
addEventListener('popstate', (e) => {
  if (S) { S = null; push(R); return render(); }
  R = e.state?.r || { n: 'sites' }; F = null; render(); scrollTo(0, 0);
});
let tt; const toast = (m) => { $('#toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => { $('#toast').textContent = ''; }, 2600); };

/* ---------- pieces ---------- */
const ICONS = {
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
const bar = (p, over) => h`<div class="bar ${over ? 'over' : ''}"><i style="width:${Math.max(0, Math.min(100, p || 0))}%"></i></div>`;
const nav = () => { const n = pending().length, d = todo().filter((x) => gap(x.due) <= 0).length;
  return h`<nav class="nav" aria-label="Main">${[['sites', 'Sites', 'home'], ['bills', 'Bills', 'bill', n], ['reminders', 'Deliveries', 'truck', d], owner() && ['insights', 'Insights', 'chart'], ['more', 'More', 'more']].filter(Boolean).map(([k, t, i, c]) => h`<button data-a="go" data-to="${k}" data-p="{}" ${R.n === k ? h`aria-current="page"` : ''}><span class="o">${ic(i)}</span>${t}${c > 0 && h`<span class="n">${c}</span>`}</button>`)}</nav>`; };
const STAT = { waiting: ['Waiting', ''], approved: ['Approved', 'blue'], returned: ['Sent back', 'warn'] };
const billItem = (p, showSite) => item(nm('materials', p.material), rs(amt(p)), h`${nm('vendors', p.vendor)}, ${sd(p.date)}${showSite && h`<br>${nm('sites', p.site)}`}`, STAT[p.status][0], 'pill ' + p.status, 'purchase', { id: p.id }, 'bill', { approved: 'g', returned: 'r' }[p.status]);
const billRows = () => { const q = (R.q || '').trim().toLowerCase(), st = R.st || 'all'; const l = newest(D.purchases.filter((p) => (!R.id || p.site === R.id) && (st === 'all' || p.status === st) && (!q || [nm('materials', p.material), nm('vendors', p.vendor), nm('sites', p.site), p.note].join(' ').toLowerCase().includes(q))));
  return h`${l.length > 0 && (q || st !== 'all') && h`<p class="mut">${l.length} ${l.length === 1 ? 'bill' : 'bills'}, ${rs(sum(l, amt))}</p>`}${list(l.slice(0, 150).map((p) => billItem(p, !R.id)), q ? 'No bills match your search.' : st === 'waiting' ? 'All bills are checked.' : 'No bills here yet.')}${l.length > 150 && h`<p class="mut">Showing the newest 150. Search to find older bills.</p>`}`; };
const billTools = () => h`<div class="se">${ic('search')}<input id="q" type="search" placeholder="Material, vendor or site" aria-label="Search bills" value="${R.q || ''}"></div>${chips('st', [['all', 'All'], ['waiting', 'Waiting'], ['approved', 'Approved'], ['returned', 'Sent back']])}<div id="results" style="display:flex;flex-direction:column;gap:12px">${billRows()}</div>`;
// Money that left or was committed: approved purchases, plus labour and other payments.
const spends = (site) => [...D.purchases.filter((p) => p.status === 'approved').map((p) => ({ site: p.site, date: p.date, n: amt(p), k: nm('materials', p.material) })), ...D.payments.filter((p) => !p.vendor).map((p) => ({ site: p.site, date: p.date, n: num(p.amount), k: p.payee || 'Other' }))].filter((x) => !site || x.site === site);
const short = (n) => n >= 1e7 ? '₹' + (n / 1e7).toFixed(1).replace(/\.0$/, '') + ' cr' : n >= 1e5 ? '₹' + (n / 1e5).toFixed(1).replace(/\.0$/, '') + ' L' : n >= 1000 ? '₹' + Math.round(n / 1000) + 'k' : '₹' + Math.round(n);
const months = (l, count) => { const d = new Date(); return Array.from({ length: count }, (_, i) => { const m = new Date(d.getFullYear(), d.getMonth() - count + 1 + i, 1), k = iso(m).slice(0, 7); return { t: m.toLocaleDateString('en-IN', { month: 'short' }), n: sum(l.filter((x) => x.date.startsWith(k)), (x) => x.n) }; }); };
const delCard = (x, showSite) => { const late = gap(x.due) < 0, v = by('vendors', x.vendor), what = qu(x.qty, x.material);
  const text = `Reminder: ${nm('materials', x.material)}, ${what}, for site ${nm('sites', x.site)}. Delivery date: ${dt(x.due)}. Please confirm.`;
  return h`<div class="card"><button class="it i" style="padding:0 0 14px" data-a="go" data-to="form" data-p="${JSON.stringify({ f: 'delivery', id: x.id, site: x.site })}">${tl('truck', x.delivered_on ? 'g' : late ? 'r' : '')}<span><span class="row"><b>${nm('materials', x.material)}, ${what}</b><b class="${late ? 'warn' : ''}">${x.delivered_on ? dt(x.delivered_on) : when(x.due)}</b></span><span class="mut">${nm('vendors', x.vendor)}${late && !x.delivered_on && `, due ${sd(x.due)}`}${showSite && h`<br>${nm('sites', x.site)}`}</span></span></button>
  ${x.delivered_on ? act('Move back to deliver', 'undeliver', x.id, 's sm') : h`<div class="two"><a class="b s sm" target="_blank" rel="noopener" href="${wa(v?.mobile, text)}">Remind vendor</a>${act('Mark delivered', 'deliver', x.id, 'k sm')}</div>`}</div>`; };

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
    return h`${top(R.folder, s.name)}<main>${busy && h`<p class="card">Adding files</p>`}${l.length ? h`<div class="grid">${l.map((x) => h`<button class="tile" data-a="go" data-to="file" data-p="${JSON.stringify({ id: x.id })}">${x.type === 'application/pdf' ? h`<span class="ph">PDF</span>` : h`<img alt="" data-thumb="${x.id}">`}<span>${x.name}</span>${x._local && h`<span class="mut">To send</span>`}</button>`)}</div>` : h`<p class="card mut">This folder is empty.</p>`}</main>${foot(h`<label class="b" for="i-files">Add photos or PDF</label><input id="i-files" class="sr" type="file" accept="image/*,application/pdf" multiple>`)}`; },
  file: () => { const x = by('files', R.id); if (!x) return gone(); const pdf = x.type === 'application/pdf';
    return h`${top(x.name, `${x.folder}, ${nm('sites', x.site)}`)}<main>${pdf ? h`<a class="b s" data-pdf="${x.id}" target="_blank" rel="noopener">Opening the PDF</a>` : h`<img class="photo" data-photo="${x.id}" alt="${x.name}">`}<div class="card"><dl><dt>Added</dt><dd>${dt(x.date)}${x.by && ` by ${x.by}`}</dd><dt>Status</dt><dd>${!LIVE ? 'On this phone' : x._local ? 'Waiting to be sent' : 'In Google Drive'}</dd></dl></div>${owner() && x.url && h`<a class="b s" href="${x.url}" target="_blank" rel="noopener">Open in Google Drive</a>`}${(owner() || x.created_by === ME.id) && act('Delete file', 'askFile', x.id, 'd')}</main>`; },
  fail: () => h`${top('Could not open your sites', null, false)}<main><p class="err" role="alert">${R.err}</p>${act('Try again', 'reload')}</main>`,
  sites: () => {
    const l = [...D.sites].sort((a, b) => a.name.localeCompare(b.name)), hand = sum(l, (s) => totals(s.id).hand), late = todo().filter((x) => gap(x.due) < 0), n = pending().length, d = todo().length;
    const hr = new Date().getHours(), six = months(spends(), 6), max = Math.max(1, ...six.map((x) => x.n)), owe = sum(l, (s) => sum(dues(s.id).filter((x) => x.due > 0), (x) => x.due));
    return h`<header class="top hi"><img src="logo-mark.svg" width="74" height="25" alt="LPK Construction"><div><p class="mut">Good ${hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening'}</p><b class="mid">${ME.name}</b></div>${owner() && fab('plus', 'Add site', 'form', { f: 'site' })}</header>
    <main>${owner() && h`<section class="hero"><p class="mut">${hand < 0 ? 'Paid more than collected' : 'Balance in hand'}</p><p class="big">${rs(Math.abs(hand))}</p><span class="pill ${hand < 0 ? 'red' : 'g'}">${hand < 0 ? 'Short' : 'In hand'} across ${l.length} ${l.length === 1 ? 'site' : 'sites'}</span>
      <div class="sp" aria-hidden="true">${six.map((x) => h`<i style="height:${Math.round(x.n / max * 100)}%"></i>`)}</div><p class="mut row" style="margin-top:8px;font-size:14.5px"><span>Spending since ${six[0].t}</span><span>${rs(six[5].n)} in ${six[5].t}</span></p></section>`}
    <div class="two"><button class="st" data-a="go" data-to="bills" data-p="${JSON.stringify({ st: 'waiting' })}">${tl('bill', 'n')}<span class="mut">${owner() ? 'To approve' : 'Waiting'}</span><span class="big">${n}</span><span class="mut">${n === 1 ? 'bill' : 'bills'}</span></button>
    <button class="st g" data-a="go" data-to="reminders" data-p="{}">${tl('truck')}<span class="mut">Arriving</span><span class="big">${d}</span><span class="mut">${d === 1 ? 'delivery' : 'deliveries'}</span></button></div>
    ${(late.length > 0 || owner() && owe > 0) && h`<div class="card list">${late.length > 0 && item(late.length === 1 ? '1 delivery is late' : late.length + ' deliveries are late', '', 'Remind the vendor', '', '', 'reminders', {}, 'truck', 'r')}${owner() && owe > 0 && item('Due to vendors', rs(owe), 'All sites', '', '', 'insights', {}, 'wallet')}</div>`}
    <h1 style="font-size:22px;margin-top:6px">Your sites</h1>
    ${l.map((s) => { const t = totals(s.id), b = num(by('site_money', s.id)?.budget), c = todo(s.id).length; return h`<button class="card it" data-a="go" data-to="site" data-p="${JSON.stringify({ id: s.id })}" style="padding:16px 18px"><span class="it i" style="padding:0">${tl('site', 'b1')}<span><span class="row"><b class="mid">${s.name}</b>${owner() && h`<b class="mid ${t.hand < 0 ? 'warn' : ''}">${rs(Math.abs(t.hand))}</b>`}</span><span class="row mut"><span>${c} to deliver</span>${owner() && h`<span class="${t.hand < 0 ? 'warn' : ''}">${t.hand < 0 ? 'short' : 'in hand'}</span>`}</span></span></span>${owner() && b > 0 && h`${bar(t.spent / b * 100, t.spent > b)}<span class="mut" style="font-size:14.5px">${Math.round(t.spent / b * 100)}% of budget used</span>`}</button>`; })}
    ${!l.length && h`<p class="card mut">${owner() ? 'No sites yet. Add your first site to start.' : 'No sites yet. Ask the owner to add one.'}</p>${owner() && goBtn('Add site', 'form', { f: 'site' })}`}</main>${nav()}`; },
  insights: () => { if (!owner()) return gone(); const site = R.site && R.site !== 'all' ? R.site : null, l = spends(site), all = sum(l, (x) => x.n), g = {}; for (const x of l) g[x.k] = (g[x.k] || 0) + x.n;
    let p = Object.entries(g).sort((a, b) => b[1] - a[1]); if (p.length > 5) p = [...p.slice(0, 4), ['Everything else', sum(p.slice(4), (x) => x[1])]];
    const col = ['#00183D', '#0047AB', '#00A651', '#7FA8E0', '#C3CEDD'], C = 2 * Math.PI * 40; let off = 0; const six = months(l, 6), max = Math.max(1, ...six.map((x) => x.n)), sites = D.sites.filter((s) => (!site || s.id === site) && num(by('site_money', s.id)?.budget) > 0);
    return h`${top('Insights', 'Where the money goes', false)}<main>${D.sites.length > 1 && chips('site', [['all', 'All sites'], ...D.sites.map((s) => [s.id, s.name])])}
    ${!all ? h`<p class="card mut">Charts appear here after the first approved purchase or payment.</p>` : h`<div class="card dn"><svg viewBox="0 0 100 100" role="img" aria-label="${rs(all)} spent. ${p.map(([k, n]) => `${k} ${Math.round(n / all * 100)}%`).join(', ')}"><g transform="rotate(-90 50 50)" fill="none" stroke-width="14">${p.map(([, n], i) => { const w = n / all * C, x = h`<circle cx="50" cy="50" r="40" stroke="${col[i]}" stroke-dasharray="${Math.max(0.5, w - (p.length > 1 ? 1 : 0))} ${C}" stroke-dashoffset="${-off}"/>`; off += w; return x; })}</g><text x="50" y="51" text-anchor="middle" font-family="Rupee,Outfit" font-weight="700" font-size="12" fill="#00183D">${short(all)}</text><text x="50" y="60" text-anchor="middle" font-family="Roboto" font-size="6.5" fill="#52617A">spent</text></svg>
      <div class="lg">${p.map(([k, n], i) => h`<i style="background:${col[i]}"></i><span>${k}</span><b>${rs(n)}</b><span>${Math.round(n / all * 100)}%</span>`)}</div></div>
    <div class="card"><h2 style="margin-bottom:14px">Spending by month</h2><div class="cols">${six.map((x) => h`<div><b>${x.n ? short(x.n) : ''}</b><i style="height:${Math.round(x.n / max * 72)}%"></i>${x.t}</div>`)}</div></div>`}
    ${sites.length > 0 && h`<h2>Budget used</h2><div class="card">${sites.map((s, i) => { const b = num(by('site_money', s.id).budget), u = totals(s.id).spent; return h`<div style="${i ? 'margin-top:16px' : ''}"><div class="row"><b>${s.name}</b><b class="${u > b ? 'warn' : ''}">${Math.round(u / b * 100)}%</b></div>${bar(u / b * 100, u > b)}<p class="mut">${rs(u)} of ${rs(b)}</p></div>`; })}</div>`}
    ${D.sites.filter((s) => !site || s.id === site).map((s) => ({ s, d: sum(dues(s.id).filter((x) => x.due > 0), (x) => x.due) })).filter((x) => x.d > 0).map((x, i) => h`${!i && h`<h2>Due to vendors</h2>`}<div class="card list">${item(x.s.name, rs(x.d), 'See vendors', '', '', 'payments', { id: x.s.id }, 'wallet')}</div>`)}</main>${nav()}`; },
  site: () => {
    const s = by('sites', R.id); if (!s) return gone();
    const t = totals(s.id), m = by('site_money', s.id) || {}, due = dues(s.id).filter((x) => x.due > 0), cs = at('contracts', s.id), ds = todo(s.id), late = ds.filter((x) => gap(x.due) < 0).length, over = num(m.budget) && t.spent > num(m.budget);
    const bu = num(m.budget), wait = at('purchases', s.id).filter((p) => p.status === 'waiting').length, id = { id: s.id };
    return h`${top(s.name, s.address)}<main>${owner() && h`<section class="hero"><p class="mut">${t.hand < 0 ? 'Short: paid more than collected' : 'Balance in hand'}</p><p class="big">${rs(Math.abs(t.hand))}</p>${bu > 0 && h`${bar(t.spent / bu * 100, over)}<p class="mut row"><span>Budget used ${Math.round(t.spent / bu * 100)}%</span><span>${rs(t.spent)} of ${short(bu)}</span></p>`}
      <div class="pr"><span><span class="mut">Collected</span><br><b class="mid">${rs(t.got)}</b></span><span><span class="mut">Paid out</span><br><b class="mid">${rs(t.paid)}</b></span></div></section>`}
    ${goBtn(h`${ic('plus')}Add purchase`, 'form', { f: 'purchase', site: s.id })}
    <div class="tl">${tile('bill', 'n', 'Purchases', at('purchases', s.id).length, wait ? wait + ' waiting' : 'All checked', '', 'purchases', id)}
    ${tile('truck', late ? 'r' : 'g', 'Deliveries', ds.length, late ? late + ' late' : 'None late', late ? 'warn' : '', 'deliveries', id)}
    ${owner() && tile('rupee', 'g', 'Customer funds', rs(t.got), num(m.contract_value) ? short(Math.max(0, m.contract_value - t.got)) + ' to collect' : 'Collected', '', 'funds', id)}
    ${owner() && tile('wallet', '', 'Payments', rs(sum(due, (x) => x.due)), due.length ? `due to ${due.length} ${due.length === 1 ? 'vendor' : 'vendors'}` : 'Nothing due', due.length ? 'warn' : '', 'payments', id)}
    ${tile('photo', '', 'Photos and files', at('files', s.id).length, 'Bills, plans, images', '', 'files', id)}
    ${tile('paper', 'n', 'Material contracts', cs.length, 'Agreed rates', '', 'contracts', id)}</div>
    <div class="card"><dl><dt>Customer</dt><dd>${s.customer || 'Not added'}</dd><dt>Mobile</dt><dd>${s.mobile || 'Not added'}</dd><dt>Finish by</dt><dd>${dt(s.finish) || 'Not added'}</dd></dl></div>
    ${owner() && goBtn('Edit site details', 'form', { f: 'site', id: s.id }, 's')}</main>`; },
  purchases: () => h`${top('Purchases', nm('sites', R.id))}<main><section class="hero bl"><p class="mut">Approved purchases</p><p class="big">${rs(sum(good(R.id), amt))}</p></section>${billTools()}</main>${foot(goBtn(h`${ic('plus')}Add purchase`, 'form', { f: 'purchase', site: R.id }))}`,
  bills: () => { const l = pending(); return h`${top('Bills', l.length ? `${l.length} waiting, ${rs(sum(l, amt))}` : 'Nothing waiting', false)}<main>${billTools()}</main>${nav()}`; },
  purchase: () => { const p = by('purchases', R.id); if (!p) return gone(); const c = by('contracts', p.contract), mine = p.created_by === ME.id, who = by('profiles', p.created_by);
    return h`${top(nm('materials', p.material), nm('sites', p.site))}<main><section class="hero"><p class="mut">${nm('vendors', p.vendor)}</p><p class="big">${rs(amt(p))}</p><p style="margin-top:8px"><span class="pill ${p.status}">${STAT[p.status][0]}</span>${p.owner_note && h` ${p.owner_note}`}</p></section>
    <div class="card"><dl><dt>Quantity</dt><dd>${qu(p.qty, p.material)}</dd><dt>Rate</dt><dd>${rs(p.rate)} per ${by('materials', p.material)?.unit}</dd><dt>Vendor</dt><dd>${nm('vendors', p.vendor)}</dd><dt>Rate from</dt><dd>${c ? h`Contract at ${rs(c.rate)}${num(c.rate) !== num(p.rate) && h` <b class="warn">(${rs(Math.abs(p.rate - c.rate))} ${num(p.rate) > num(c.rate) ? 'more' : 'less'})</b>`}` : 'New entry, no contract'}</dd><dt>Date</dt><dd>${dt(p.date)}</dd><dt>Added by</dt><dd>${mine ? 'You' : who?.name || 'Site engineer'}</dd>${p.note && h`<dt>Note</dt><dd>${p.note}</dd>`}</dl></div>
    ${p.photo ? h`<img class="photo" data-photo="${p.photo}" alt="Photo of the bill">` : h`<p class="mut">No bill photo.</p>`}
    ${(owner() || mine && p.status !== 'approved') && goBtn('Edit purchase', 'form', { f: 'purchase', id: p.id, site: p.site }, 's')}</main>
    ${owner() && p.status === 'waiting' && foot(h`<div class="two">${act('Send back', 'askReturn', p.id, 's')}${act('Approve', 'approve', p.id, 'g')}</div>`)}`; },
  contracts: () => { const l = at('contracts', R.id); return h`${top('Material contracts', nm('sites', R.id))}<main>${l.map((c) => { const u = used(c), left = c.qty - u; return h`<button class="card it" style="padding:14px 16px" data-a="go" data-to="form" data-p="${JSON.stringify({ f: 'contract', id: c.id, site: c.site })}" ${owner() ? '' : 'disabled'}><span class="row"><b>${nm('materials', c.material)}</b><b>${rs(c.rate)} per ${by('materials', c.material)?.unit}</b></span><span class="mut">${nm('vendors', c.vendor)}${c.until && `, until ${dt(c.until)}`}</span>${bar(u / c.qty * 100, left < 0)}<span class="row"><span>${qt(u)} of ${qu(c.qty, c.material)}</span><b class="${left < 0 ? 'warn' : ''}">${left < 0 ? qt(-left) + ' over' : qt(left) + ' left'}</b></span></button>`; })}${!l.length && h`<p class="card mut">No contracts for this site yet.</p>`}</main>${owner() && foot(goBtn('Add material contract', 'form', { f: 'contract', site: R.id }))}`; },
  deliveries: () => { const t = R.tab !== 'done', a = todo(R.id), b = newest(at('deliveries', R.id).filter((x) => x.delivered_on), 'delivered_on'); return h`${top('Deliveries', nm('sites', R.id))}<main><div class="seg"><button data-a="tab" data-id="todo" aria-pressed="${t}">To deliver (${a.length})</button><button data-a="tab" data-id="done" aria-pressed="${!t}">Delivered (${b.length})</button></div>${(t ? a : b).map((x) => delCard(x))}${!(t ? a : b).length && h`<p class="card mut">${t ? 'Nothing to deliver.' : 'Nothing delivered yet.'}</p>`}</main>${foot(goBtn('Add delivery', 'form', { f: 'delivery', site: R.id }))}`; },
  reminders: () => { const l = todo(); return h`${top('Deliveries', l.length ? l.length + ' to deliver, all sites' : 'Nothing to deliver', false)}<main>${l.map((x) => delCard(x, true))}${!l.length && h`<p class="card mut">Open a site to add its next delivery.</p>`}</main>${nav()}`; },
  funds: () => { if (!owner()) return gone(); const l = newest(at('funds', R.id)), t = totals(R.id), m = num(by('site_money', R.id)?.contract_value); return h`${top('Customer funds', nm('sites', R.id))}<main><section class="hero bl"><p class="big">${rs(t.got)}</p><p class="mut">collected${m > 0 && ` of ${rs(m)} contract`}</p>${m > 0 && h`${bar(t.got / m * 100)}<p><b>${rs(Math.max(0, m - t.got))}</b> still to collect</p>`}</section>${list(l.map((x) => item(x.stage || 'Payment', rs(x.amount), dt(x.date), x.mode, '', 'form', { f: 'fund', id: x.id, site: x.site }, 'rupee', 'g')), 'No money received yet.')}</main>${foot(goBtn('Add money received', 'form', { f: 'fund', site: R.id }))}`; },
  payments: () => { if (!owner()) return gone(); const d = dues(R.id), l = newest(at('payments', R.id)); return h`${top('Payments', nm('sites', R.id))}<main><section class="hero row"><span><span class="mut">Paid out</span><br><b class="mid">${rs(totals(R.id).paid)}</b></span><span><span class="mut">Due to vendors</span><br><b class="mid">${rs(sum(d.filter((x) => x.due > 0), (x) => x.due))}</b></span></section>
    ${d.length > 0 && h`<h2>Vendor balances</h2><div class="card list">${d.map(({ v, due }) => h`<div class="it row" style="align-items:center"><span><b>${v.name}</b><br><span class="mut">${due > 0 ? rs(due) + ' due' : rs(-due) + ' paid in advance'}</span></span>${due > 0 && h`<button class="b sm" style="width:auto" data-a="go" data-to="form" data-p="${JSON.stringify({ f: 'payment', site: R.id, vendor: v.id, amount: due })}" aria-label="Pay ${v.name}">Pay</button>`}</div>`)}</div>`}
    <h2>Paid</h2>${list(l.map((x) => item(x.vendor ? nm('vendors', x.vendor) : x.payee || 'Other', rs(x.amount), dt(x.date), x.mode, '', 'receipt', { id: x.id }, x.vendor ? 'wallet' : 'people')), 'No payments yet.')}</main>${foot(goBtn('Add payment', 'form', { f: 'payment', site: R.id }))}`; },
  receipt: () => { const p = by('payments', R.id); if (!p) return gone(); const v = by('vendors', p.vendor), due = v ? dues(p.site).find((x) => x.v.id === v.id)?.due || 0 : 0, text = receiptText(p);
    return h`${top('Payment details', nm('sites', p.site))}<main><section class="hero"><p class="mut">Paid to</p><p class="mid">${v ? v.name : p.payee}</p><p class="big">${rs(p.amount)}</p></section><div class="card"><dl><dt>Date</dt><dd>${dt(p.date)}</dd><dt>Paid by</dt><dd>${p.mode}</dd>${p.ref && h`<dt>Reference</dt><dd>${p.ref}</dd>`}${v && h`<dt>Still due</dt><dd><b>${rs(Math.max(0, due))}</b></dd>`}</dl></div>${goBtn('Edit payment', 'form', { f: 'payment', id: p.id, site: p.site }, 's')}</main>${foot(h`<a class="b" target="_blank" rel="noopener" href="${wa(v?.mobile, text)}">Send on WhatsApp</a>${act('Copy details', 'copy', p.id, 's')}`)}`; },
  more: () => h`${top('More', ME.name, false)}<main><div class="card list">${item('Materials', D.materials.length, 'Names and units', '', '', 'names', { t: 'materials' }, 'cart')}${item('Vendors', D.vendors.length, 'Names and mobile numbers', '', '', 'names', { t: 'vendors' }, 'truck', 'g')}${LIVE && owner() && item('Team', D.profiles.length, 'Who can use this app', '', '', 'team', {}, 'people', 'n')}</div>
    ${LIVE ? h`${goBtn('Sync', 'sync', {}, 's')}${owner() && act('Save a backup file', 'backup', '', 's')}${goBtn('Change password', 'password', {}, 's')}${act('Log out', 'logout', '', 's')}` : h`<div class="card"><b>Trial version</b><p>Entries stay on this phone only. The site names, vendors and amounts it starts with are samples.</p></div>${goBtn('Connect Google Sheet', 'connect', {})}${owner() && act('Remove sample data and start empty', 'askEmpty', '', 'd')}${act('Log out', 'logout', '', 's')}`}</main>${nav()}`,
  names: () => { const m = R.t === 'materials', l = [...D[R.t]].sort((a, b) => a.name.localeCompare(b.name)); return h`${top(m ? 'Materials' : 'Vendors')}<main>${list(l.map((x) => owner() ? item(x.name, '', m ? 'Counted in ' + plural(x.unit, 2) : x.mobile || 'No mobile number', '', '', 'form', { f: m ? 'material' : 'vendor', id: x.id }) : h`<div class="it"><b>${x.name}</b><br><span class="mut">${m ? x.unit : x.mobile}</span></div>`), 'Nothing here yet.')}</main>${foot(goBtn(m ? 'Add material' : 'Add vendor', 'form', { f: m ? 'material' : 'vendor' }))}`; },
  team: () => { if (!owner() || !LIVE) return gone(); return h`${top('Team')}<main>${list(D.profiles.map((p) => item(p.name, ROLES[p.role] || '', p.username, p.id === ME.id ? 'You' : '', '', 'form', { f: 'person', id: p.id })), 'Nobody yet.')}</main>${foot(goBtn('Add person', 'form', { f: 'person' }))}`; },
  form: () => { if (!F || F.f !== R.f) openForm(); const X = FORMS[R.f]; if (!F) return gone();
    return h`${top((F.old ? 'Edit ' : 'Add ') + X.name, F.v.site && R.f !== 'site' ? nm('sites', F.v.site) : null)}<main>${F.err && h`<p class="err" role="alert">${F.err}</p>`}${X.body(F.v)}${F.old && owner() && !X.keep && act('Delete', 'askDelete', '', 'd')}${F.old && !owner() && R.f === 'purchase' && act('Delete', 'askDelete', '', 'd')}</main>${foot(h`${X.total && h`<div class="row"><span>Total</span><b class="mid" id="total">${X.total(F.v)}</b></div>`}<button class="b" data-a="save" ${busy ? 'disabled' : ''}>${busy ? 'Saving' : 'Save ' + X.name}</button>`)}`; }
};
const gone = () => h`${top('Not found')}<main><p class="card">This entry is no longer here.</p>${goBtn('Go to sites', 'sites')}</main>`;
const receiptText = (p) => `Payment details\nAmount: ${rs(p.amount)}\nTo: ${p.vendor ? nm('vendors', p.vendor) : p.payee}\nSite: ${nm('sites', p.site)}\nDate: ${dt(p.date)}\nPaid by: ${p.mode}${p.ref ? '\nReference: ' + p.ref : ''}`;

/* ---------- forms ---------- */
const ROLES = { owner: 'Owner', engineer: 'Site engineer', off: 'No access' };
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
const FORMS = {
  purchase: { name: 'purchase', table: 'purchases',
    init: (v) => ({ qty: '', rate: '', date: today(), src: 'new', contract: null, note: '', photo: null, status: owner() ? 'approved' : 'waiting', owner_note: '', created_by: ME.id, ...v }),
    edit: (v) => ({ ...v, src: v.contract ? 'contract' : 'new' }),
    total: (v) => rs(amt(v)),
    body: (v) => { const os = v.material ? offers(v) : [], c = by('contracts', v.contract), l = v.material && last(v);
      return h`${pick('Material', 'material', 'materials')}
      ${v.material && h`<div class="f"><span class="lb">Rate</span><div class="seg"><button type="button" data-a="src" data-id="contract" aria-pressed="${v.src === 'contract'}">Use contract (${os.length})</button><button type="button" data-a="src" data-id="new" aria-pressed="${v.src === 'new'}">New entry</button></div></div>
      ${v.src === 'contract' ? os.length ? os.map((o) => h`<button type="button" class="ch" data-a="contract" data-id="${o.id}" aria-pressed="${v.contract === o.id}"><span class="row"><b>${nm('vendors', o.vendor)}</b><b>${rs(o.rate)} per ${unit(v)}</b></span><span class="mut">${qt(Math.max(0, o.qty - used(o, v.id)))} of ${qu(o.qty, o.material)} left${o.until && o.until < today() ? h`, <b class="warn">ended ${dt(o.until)}</b>` : ''}</span></button>`) : h`<p class="note">No contract for this material on this site. Choose New entry and type the rate.</p>` : pick('Vendor', 'vendor', 'vendors')}
      ${(v.src === 'new' || c) && h`${two(inp(`Quantity (${plural(unit(v), 2)})`, 'qty', 'num'), inp(`Rate (₹ per ${unit(v)})`, 'rate', 'num'))}<p class="hint" id="live">${live(v)}</p>
      ${v.src === 'new' && l && h`<p class="hint">Last rate: ${rs(l.rate)} from ${nm('vendors', l.vendor)}, ${dt(l.date)}</p>`}
      ${v.src === 'new' && owner() && h`<label class="ck"><input type="checkbox" id="i-mk" data-k="mk" ${v.mk ? 'checked' : ''}>Save this rate as a contract too</label>${v.mk && inp(`Agreed total quantity (${plural(unit(v), 2)})`, 'cqty', 'num')}`}
      ${inp('Purchase date', 'date', 'date')}
      <div class="f"><label for="i-file">Bill photo</label><input id="i-file" type="file" accept="image/*">${(F.blob || v.photo) && h`<span class="hint">Photo added. Choose another to replace it.</span>`}</div>
      ${inp('Note (optional)', 'note')}`}`}`; },
    check: (v) => need(v, { material: 'Choose a material.' }) || (v.src === 'contract' && !v.contract ? 'Choose a contract, or use New entry.' : null) || need(v, { vendor: 'Choose a vendor.', date: 'Choose the purchase date.' }) || pos(v, 'qty', 'Type a quantity above 0.') || pos(v, 'rate', 'Type a rate above 0.') || (v.src === 'new' && v.mk ? pos(v, 'cqty', 'Type the agreed total quantity.') : null),
    save: async (v) => {
      if (F.blob) { v.photo = await Store.addFile(v.site, 'Material bills', F.blob, `${v.date} ${nm('materials', v.material)} ${nm('vendors', v.vendor)}.jpg`); F.blob = null; }
      let contract = v.src === 'contract' ? v.contract : null;
      if (v.src === 'new' && v.mk && owner()) { v.newC ||= uid(); await Store.put('contracts', { id: v.newC, site: v.site, material: v.material, vendor: v.vendor, qty: num(v.cqty), rate: num(v.rate), start: v.date, until: null, terms: '' }); contract = v.newC; }
      await Store.put('purchases', { ...text(only(v, ['id', 'site', 'material', 'vendor', 'date', 'note', 'photo', 'status', 'owner_note', 'created_by']), ['note', 'owner_note']), contract, qty: num(v.qty), rate: num(v.rate), status: owner() ? v.status : 'waiting' });
      if (v.delivery) { const x = by('deliveries', v.delivery); if (x && !x.delivered_on) await Store.put('deliveries', { ...x, delivered_on: v.date }); }
      toast(owner() ? 'Purchase saved' : 'Purchase sent for approval');
    } },
  contract: { name: 'contract', table: 'contracts', init: (v) => ({ start: today(), terms: 'Pay within 15 days', ...v }), total: (v) => rs(amt(v)),
    body: (v) => h`${pick('Material', 'material', 'materials')}${pick('Vendor', 'vendor', 'vendors')}${two(inp(`Agreed quantity (${plural(unit(v), 2)})`, 'qty', 'num'), inp(`Rate (₹ per ${unit(v)})`, 'rate', 'num'))}${two(inp('Start date', 'start', 'date'), inp('Valid until', 'until', 'date'))}${sel('Payment terms', 'terms', ['Pay within 15 days', 'Pay on delivery', 'Pay within 30 days', 'Advance'])}`,
    check: (v) => need(v, { material: 'Choose a material.', vendor: 'Choose a vendor.' }) || pos(v, 'qty', 'Type the agreed quantity.') || pos(v, 'rate', 'Type the agreed rate.') || (v.start && v.until && v.until < v.start ? 'The end date is before the start date.' : null),
    save: (v) => Store.put('contracts', { ...only(v, ['id', 'site', 'material', 'vendor', 'start', 'until', 'terms']), qty: num(v.qty), rate: num(v.rate) }) },
  delivery: { name: 'delivery', table: 'deliveries', init: (v) => ({ due: day(1), delivered_on: null, note: '', contract: null, ...v }),
    body: (v) => h`${pick('Material', 'material', 'materials')}${pick('Vendor', 'vendor', 'vendors')}${two(inp(`Quantity (${plural(unit(v), 2)})`, 'qty', 'num'), inp('Delivery date', 'due', 'date'))}${inp('Note for the site (optional)', 'note', 'text', { ph: 'Example: unload near the gate' })}<p class="hint">It stays in the Deliveries list until someone marks it delivered. Late ones show in red on the first screen.</p>`,
    check: (v) => need(v, { material: 'Choose a material.', vendor: 'Choose a vendor.', due: 'Choose the delivery date.' }) || pos(v, 'qty', 'Type a quantity above 0.'),
    save: (v) => { const c = D.contracts.find((x) => x.site === v.site && x.material === v.material && x.vendor === v.vendor); return Store.put('deliveries', { ...text(only(v, ['id', 'site', 'material', 'vendor', 'due', 'delivered_on', 'note']), ['note']), contract: c?.id || null, qty: num(v.qty) }); } },
  fund: { name: 'money received', table: 'funds', init: (v) => ({ date: today(), mode: 'Bank transfer', stage: 'Advance', ...v }),
    body: () => h`${inp('Amount (₹)', 'amount', 'num')}${sel('Payment for', 'stage', ['Advance', 'Foundation complete', 'Plinth complete', 'Structure complete', 'Finishing complete', 'Extra work', 'Other'])}${inp('Date received', 'date', 'date')}${sel('Received by', 'mode', MODES)}${inp('Reference or cheque number (optional)', 'ref')}`,
    check: (v) => pos(v, 'amount', 'Type the amount received.') || need(v, { date: 'Choose the date.' }),
    save: (v) => Store.put('funds', { ...text(only(v, ['id', 'site', 'date', 'stage', 'mode', 'ref']), ['ref']), amount: num(v.amount) }) },
  payment: { name: 'payment', table: 'payments', init: (v) => ({ date: today(), mode: 'UPI', kind: 'vendor', payee: 'Labour', ...v }), edit: (v) => ({ ...v, kind: v.vendor ? 'vendor' : 'other' }),
    body: (v) => h`<div class="seg"><button type="button" data-a="kind" data-id="vendor" aria-pressed="${v.kind === 'vendor'}">Material vendor</button><button type="button" data-a="kind" data-id="other" aria-pressed="${v.kind === 'other'}">Labour or other</button></div>${v.kind === 'vendor' ? pick('Vendor', 'vendor', 'vendors') : inp('Paid for', 'payee', 'text', { ph: 'Example: labour, transport' })}${inp('Amount paid (₹)', 'amount', 'num')}${inp('Date paid', 'date', 'date')}${sel('Paid by', 'mode', MODES)}${inp('Transaction number (optional)', 'ref')}<p class="hint">This records a payment you have already made. It does not send money.</p>`,
    check: (v) => (v.kind === 'vendor' ? need(v, { vendor: 'Choose a vendor.' }) : need(v, { payee: 'Type what this was for.' })) || pos(v, 'amount', 'Type the amount paid.') || need(v, { date: 'Choose the date.' }),
    save: (v) => Store.put('payments', { ...text(only(v, ['id', 'site', 'date', 'mode', 'ref', 'payee']), ['ref', 'payee']), amount: num(v.amount), vendor: v.kind === 'vendor' ? v.vendor : null, ...(v.kind === 'vendor' ? { payee: '' } : {}) }),
    after: (v) => go('receipt', { id: v.id }, true) },
  site: { name: 'site', table: 'sites', init: (v) => ({ start: today(), ...v }), edit: (v) => ({ ...v, ...(by('site_money', v.id) || {}) }),
    body: () => h`${inp('Site name', 'name', 'text', { ph: 'Example: Residence, G+2' })}${inp('Site address', 'address')}${inp('Customer name', 'customer')}${inp('Customer mobile', 'mobile', 'tel')}${two(inp('Contract value (₹)', 'contract_value', 'num'), inp('Budget (₹)', 'budget', 'num'))}${two(inp('Start date', 'start', 'date'), inp('Finish date', 'finish', 'date'))}`,
    check: (v) => need(v, { name: 'Type the site name.' }),
    save: async (v) => { await Store.put('sites', text(only(v, ['id', 'name', 'address', 'customer', 'mobile', 'start', 'finish']), ['name', 'address', 'customer', 'mobile'])); await Store.put('site_money', { id: v.id, contract_value: num(v.contract_value), budget: num(v.budget) }); } },
  person: { name: 'person', table: 'profiles', keep: true, init: (v) => ({ role: 'engineer', ...v }),
    body: (v) => h`${inp('Name', 'name')}${F.old ? h`<p>Username: <b>${v.username}</b></p>` : inp('Username', 'username', 'text', { hint: 'Letters and numbers, no spaces.' })}<div class="f"><label for="i-role">Access</label><select id="i-role" data-k="role">${Object.entries(ROLES).filter(([k]) => F.old || k !== 'off').map(([k, t]) => h`<option value="${k}" ${v.role === k ? 'selected' : ''}>${t}</option>`)}</select></div>${v.id !== ME.id && inp(F.old ? 'New starting password (only to reset it)' : 'Starting password, at least 8 characters', 'pass', 'text', { hint: 'They must choose their own at first login.' })}<p class="hint">Changing the team needs internet.</p>`,
    check: (v) => need(v, { name: 'Type a name.', username: 'Type a username.' }) || ((!F.old || v.pass) && String(v.pass || '').length < 8 ? 'Use at least 8 characters for the starting password.' : null),
    save: async (v) => { const a = await api({ action: 'user', user: only(v, ['id', 'name', 'username', 'role']), key: v.pass ? await keyOf(v.username, v.pass) : null }); await commit({ ...ST, D: { ...D, profiles: a.profiles } }); } },
  material: { name: 'material', table: 'materials', init: (v) => ({ unit: 'bag', ...v }), body: () => h`${inp('Material name', 'name')}<div class="f"><label for="i-u">Counted in</label><select id="i-u" data-u="i-unit">${unitList(F.v.unit)}</select><input id="i-unit" data-k="unit" ${UNITS.some(([k]) => k === F.v.unit) ? 'hidden' : ''} value="${F.v.unit || ''}" maxlength="30" placeholder="Type the unit, for example: plank" aria-label="Your own unit">${F.old && h`<span class="hint">Changing the unit does not convert quantities you already entered.</span>`}</div>`,
    check: (v) => need(v, { name: 'Type the material name.', unit: 'Choose a unit, or type your own.' }) || (D.materials.some((x) => x.id !== v.id && same(x.name, v.name)) ? 'That material is already in the list.' : null),
    save: (v) => Store.put('materials', text(only(v, ['id', 'name', 'unit']), ['name'])) },
  vendor: { name: 'vendor', table: 'vendors', init: (v) => v, body: () => h`${inp('Vendor name', 'name')}${inp('WhatsApp mobile number', 'mobile', 'tel', { hint: 'Used to send reminders and payment details.' })}`,
    check: (v) => need(v, { name: 'Type the vendor name.' }) || (D.vendors.some((x) => x.id !== v.id && same(x.name, v.name)) ? 'That vendor is already in the list.' : null),
    save: (v) => Store.put('vendors', text(only(v, ['id', 'name', 'mobile']), ['name', 'mobile'])) }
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
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That file is not a photo this phone can read.')); i.src = url; });
    const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => b ? ok(b) : no(new Error('The photo could not be prepared.')), 'image/jpeg', 0.65));
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- bottom sheets ---------- */
const sheetView = () => {
  if (S.k === 'pick') {
    const m = S.t === 'materials', q = (S.q || '').trim();
    if (S.add) return h`<div class="sh" role="dialog" aria-modal="true" aria-label="Add new"><h2>Add ${q}</h2>${S.err && h`<p class="err" role="alert">${S.err}</p>`}${m ? h`<div class="f"><label for="s-x">Counted in</label><select id="s-x" data-u="s-o"><option value="">Choose a unit</option>${unitList(S.u)}</select><input id="s-o" ${S.u === 'other' ? '' : 'hidden'} maxlength="30" placeholder="Type the unit, for example: plank" aria-label="Your own unit"></div>` : h`<div class="f"><label for="s-x">WhatsApp mobile number (optional)</label><input id="s-x" type="tel"></div>`}<button class="b" data-a="addName" ${busy ? 'disabled' : ''}>Add ${m ? 'material' : 'vendor'}</button>${act('Cancel', 'close', '', 's')}</div>`;
    return h`<div class="sh full" role="dialog" aria-modal="true" aria-label="Choose"><div class="row" style="align-items:center"><h2>${m ? 'Choose material' : 'Choose vendor'}</h2><button class="bk" data-a="close">Close</button></div><div class="f"><label for="s-q">Search, or type a new name</label><input id="s-q" value="${S.q || ''}" autocomplete="off"></div><div class="opts" id="opts">${options()}</div></div>`;
  }
  return h`<div class="sh" role="dialog" aria-modal="true" aria-label="${S.title}"><h2>${S.title}</h2>${S.text && h`<p>${S.text}</p>`}${S.err && h`<p class="err" role="alert">${S.err}</p>`}${S.ask && h`<div class="f"><label for="s-x">${S.ask}</label><input id="s-x" type="${S.type || 'text'}"></div>`}<button class="b ${S.danger ? 'd' : ''}" data-a="${S.ok}" ${busy ? 'disabled' : ''}>${S.yes}</button>${act('Cancel', 'close', '', 's')}</div>`;
};
const options = () => { const q = (S.q || '').trim(), l = [...D[S.t]].sort((a, b) => a.name.localeCompare(b.name)), f = l.filter((x) => x.name.toLowerCase().includes(q.toLowerCase()));
  return h`${q && !l.some((x) => same(x.name, q)) && h`<button class="b" style="margin-bottom:8px" data-a="startAdd">Add "${q}"</button>`}${f.map((x) => h`<button class="it" data-a="choose" data-id="${x.id}"><b>${x.name}</b><br><span class="mut">${x.unit || x.mobile || ''}</span></button>`)}${!f.length && !q && h`<p class="mut">The list is empty. Type a name to add the first one.</p>`}`; };

/* ---------- drawing ---------- */
function render() {
  const y = scrollY, view = V[R.n] || V.sites;
  $('#app').innerHTML = (ME && ['sites', 'site', 'bills', 'reminders', 'insights', 'more'].includes(R.n) ? out(strip()) : '') + out(view());
  $('#sheet').innerHTML = S ? out(sheetView()) : '';
  document.body.style.overflow = S ? 'hidden' : '';
  scrollTo(0, y);
  const show = async (q, get) => { for (const i of document.querySelectorAll(q)) try { const b = await get(i.dataset.photo || i.dataset.thumb || i.dataset.pdf); if (!b) { i.replaceWith(Object.assign(document.createElement('span'), { className: 'ph', textContent: 'Open' })); continue; } const u = typeof b === 'string' ? b : URL.createObjectURL(b); if (i.dataset.pdf) { i.href = u; i.textContent = 'Open PDF'; } else { i.src = u; if (u !== b) i.onload = () => URL.revokeObjectURL(u); } } catch (e) { i.replaceWith(explain(e)); } };
  show('[data-photo],[data-pdf]', (id) => id.startsWith('data:') ? id : Store.file(id)); show('[data-thumb]', Store.has);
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
  addName: async () => { let x = $('#s-x').value.trim(); const s = S; if (s.t === 'materials' && x === 'other') x = $('#s-o').value.trim().toLowerCase(); if (s.t === 'materials' && !x) { s.err = 'Choose a unit, or type your own.'; s.u = $('#s-x').value; return render(); } const row = { id: s.id ||= uid(), name: s.q.trim(), [s.t === 'materials' ? 'unit' : 'mobile']: x }; if (await run(() => Store.put(s.t, row), sheetErr)) set(s.key, row.id); },
  src: (e) => { const v = F.v; v.src = e.dataset.id; if (v.src === 'new') v.contract = null; else { const o = offers(v); v.contract = null; if (o.length === 1) useContract(v, o[0]); } render(); },
  contract: (e) => { useContract(F.v, by('contracts', e.dataset.id)); render(); },
  kind: (e) => { F.v.kind = e.dataset.id; render(); },
  save: async () => { const X = FORMS[F.f], v = F.v, m = X.check(v); F.err = m || ''; if (m) { render(); return scrollTo(0, 0); }
    if (await run(() => X.save(v), (t) => { F.err = t; scrollTo(0, 0); })) { if (X.after && !F.old) X.after(v); else back(); if (X.name !== 'purchase') toast('Saved'); } },
  askDelete: () => { S = { title: 'Delete this entry?', text: 'This cannot be undone.', ok: 'delete', yes: 'Delete', danger: true }; render(); },
  delete: async () => { const X = FORMS[F.f], id = F.v.id, t = F.f; if (await run(() => Store.del(X.table, id), sheetErr)) { S = null; if (history.state?.d > 1 && ['purchase', 'payment', 'site'].includes(t)) history.go(-2); else back(); toast('Deleted'); } },
  askFile: (e) => { S = { title: 'Delete this file?', text: LIVE ? 'It also moves to the bin in Google Drive.' : 'This cannot be undone.', ok: 'deleteFile', yes: 'Delete', danger: true, id: e.dataset.id }; render(); },
  deleteFile: async () => { const id = S.id; if (await run(() => Store.del('files', id), sheetErr)) { S = null; back(); toast('Deleted'); } },
  askFolder: (e) => { S = { title: 'Add folder', ask: 'Folder name', ok: 'folder', yes: 'Open folder', text: 'The folder is kept once you add the first file.', id: e.dataset.id }; render(); $('#s-x').focus(); },
  folder: () => { const x = $('#s-x').value.trim().replace(/[\\/|]/g, ' ').slice(0, 60); if (!x) { S.err = 'Type a folder name.'; return render(); } const f = FOLDERS.concat(at('files', S.id).map((y) => y.folder)).find((y) => same(x, y)) || x; if (f === PRIVATE && !owner()) { S.err = 'That name is reserved for the owner.'; return render(); } go('folder', { id: S.id, folder: f }); },
  sync: () => { sync(true); if (R.n === 'sync') render(); }, relogin: () => { R = { n: 'login' }; render(); },
  theirs: (e) => quick(() => commit({ ...ST, ISS: ST.ISS.filter((x) => x.k !== e.dataset.id) })),
  mine: (e) => quick(async () => { const x = ST.ISS.find((y) => y.k === e.dataset.id), m = x.mine, now = by(x.t, x.id), d = { ...D, [x.t]: D[x.t].filter((y) => y.id !== x.id) }; if (!m.del) d[x.t] = d[x.t].concat({ ...m.row, _rev: now?._rev || 0 }); await commit({ ...ST, D: d, ISS: ST.ISS.filter((y) => y.k !== x.k), OUT: { ...ST.OUT, [x.t + ':' + x.id]: { ...m, op: uid(), base: now?._rev || 0 } } }); later(); }),
  disconnect: async () => { await saveSession(null); await idb.del('kv', 'link'); tell('session'); LINK = ''; LIVE = false; ME = null; R = { n: 'login' }; render(); },
  approve: (e) => quick(() => Store.put('purchases', { ...by('purchases', e.dataset.id), status: 'approved', owner_note: '' }), 'Bill approved'),
  askReturn: (e) => { S = { title: 'Send this bill back?', ask: 'What should be corrected?', ok: 'return', yes: 'Send back', id: e.dataset.id }; render(); $('#s-x').focus(); },
  return: () => { const id = S.id, note = $('#s-x').value.trim(); quick(() => Store.put('purchases', { ...by('purchases', id), status: 'returned', owner_note: note }), 'Bill sent back'); },
  deliver: (e) => { const x = by('deliveries', e.dataset.id); S = { title: 'Material delivered?', text: `${nm('materials', x.material)}, ${qu(x.qty, x.material)}. You can add the bill now or later.`, ok: 'deliverBill', yes: 'Delivered, add the bill', id: x.id }; render(); const c = document.createElement('div'); c.innerHTML = out(act('Delivered, bill later', 'deliverOnly', '', 'k')); $('.sh').insertBefore(c, $('.sh').lastElementChild); },
  deliverBill: () => { const x = by('deliveries', S.id); go('form', { f: 'purchase', site: x.site, material: x.material, vendor: x.vendor, contract: x.contract, qty: x.qty, delivery: x.id }); },
  deliverOnly: () => { const x = by('deliveries', S.id); quick(() => Store.put('deliveries', { ...x, delivered_on: today() }), 'Marked delivered'); },
  undeliver: (e) => quick(() => Store.put('deliveries', { ...by('deliveries', e.dataset.id), delivered_on: null }), 'Moved back'),
  copy: async (e) => { try { await navigator.clipboard.writeText(receiptText(by('payments', e.dataset.id))); toast('Details copied'); } catch { toast('Copy is blocked here. Use WhatsApp instead.'); } },
  askEmpty: () => { S = { title: 'Remove all data?', text: 'This removes the samples and everything you added in this browser.', ok: 'empty', yes: 'Remove all', danger: true }; render(); },
  empty: () => quick(async () => { const d = Object.fromEntries(TABLES.map((t) => [t, []])); d.profiles = D.profiles; await commit({ ...blank(), D: d }); try { localStorage.removeItem(KEY); } catch {} for (const k of await idb.keys('blobs')) await idb.del('blobs', k); }, 'Ready for your own sites'),
  backup: () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' })); a.href = u; a.download = 'site-expenses-backup-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); },
  reload: () => boot(),
  logout: () => { if (LIVE && waiting()) { S = { title: `${waiting()} not sent yet`, text: 'Logging out removes this account from the phone. Entries that were not sent will be lost. Sync first to keep them.', ok: 'leave', yes: 'Log out and lose them', danger: true }; return render(); } A.leave(); },
  leave: async () => { if (syncing) return toast('Wait until the sync finishes.'); clearTimeout(lt); if (LIVE) { const ids = D.files.map((x) => x.id); await idb.del('kv', 'st:' + space()); for (const k of ids) await idb.del('blobs', k); await saveSession(null); } else who.set(null); tell('session'); ST = null; D = {}; ME = null; R = { n: 'login' }; F = S = null; push(R, true); render(); }
};
function set(k, id) { const v = F.v; v[k] = id; S = null; F.err = '';
  if (k === 'material' && F.f === 'purchase') { const o = offers(v); v.contract = null; v.rate = ''; if (o.length) { v.src = 'contract'; if (o.length === 1) useContract(v, o[0]); } else { v.src = 'new'; } }
  render(); }
document.addEventListener('click', (ev) => { if (ev.target.id === 'sheet') return A.close(); const e = ev.target.closest('[data-a]'); if (e && !e.disabled) A[e.dataset.a]?.(e); });
document.addEventListener('input', (ev) => { const e = ev.target;
  if (e.id === 's-q') { S.q = e.value; $('#opts').innerHTML = out(options()); return; }
  if (e.id === 'q') { R.q = e.value; $('#results').innerHTML = out(billRows()); return; }
  if (!e.dataset.k || !F) return;
  if (e.type === 'checkbox') { F.v[e.dataset.k] = e.checked; return render(); }
  F.v[e.dataset.k] = e.value;
  if ($('#total')) $('#total').textContent = FORMS[F.f].total(F.v);
  if ($('#live')) $('#live').textContent = live(F.v); });
document.addEventListener('change', async (ev) => { const e = ev.target;
  if (e.id === 'i-file' && e.files[0]) { const f = F; try { f.blob = await shrink(e.files[0]); f.err = ''; } catch (x) { f.err = x.message; scrollTo(0, 0); } if (F === f) render(); }
  if (e.dataset.u) { const o = $('#' + e.dataset.u), own = e.value === 'other'; o.hidden = !own; if (o.dataset.k) { o.value = own ? '' : e.value; F.v[o.dataset.k] = o.value; } if (own) o.focus(); return; }
  if (e.id === 'i-files' && e.files.length) { const l = [...e.files], { id, folder } = R, bad = []; await run(async () => { for (const f of l) { try { let b = f; if (f.type !== 'application/pdf') b = await shrink(f); else if (f.size > 10485760) throw 0; const n = f.name.replace(/\.[^.]*$/, '').slice(0, 80) || 'Photo'; await Store.addFile(id, folder, b, n + (b.type === 'application/pdf' ? '.pdf' : '.jpg')); } catch (x) { if (x?.name === 'QuotaExceededError') throw x; bad.push(f.name); } } }, toast); render(); toast(bad.length ? 'Not added: ' + bad.join(', ') + '. Use photos, or PDF files up to 10 MB.' : l.length === 1 ? 'File added' : l.length + ' files added'); } });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && S) A.close(); });
document.addEventListener('submit', async (ev) => { ev.preventDefault(); if (busy) return; const id = ev.target.id, val = (q) => $(q)?.value || '';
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
    await Store.load();
    if (!LIVE) ME = by('profiles', who.get()) || D.profiles[0];
    if (LIVE && !ST.since) { await sync(); if (!ST.since) throw new Error(syncErr || 'Connect to the internet once to get your sites.'); }
    if (['login', 'connect', 'fail', 'password'].includes(R.n)) R = { n: 'sites' };
    if (R.n === 'insights' && !owner()) R = { n: 'sites' };
    if (kept?.R && !['login', 'password', 'connect'].includes(kept.R.n)) { R = kept.R; if (kept.F) F = kept.F; } else if (!F && history.state?.r && !['login', 'password', 'connect', 'fail'].includes(history.state.r.n)) R = history.state.r;
    push(R, true); render(); if (LIVE) sync();
  } catch (e) { R = { n: 'fail', err: explain(e) }; render(); }
}
addEventListener('online', () => sync()); addEventListener('offline', paintSync);
document.addEventListener('visibilitychange', () => { if (!document.hidden && LIVE && ME && ST) sync(); });
window.claude?.hot?.snapshot?.(() => ({ R, F: F && { ...F, blob: null, v: { ...F.v, pass: undefined } } }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
if (!window.claude && 'serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.storage?.persist?.().catch(() => {}); }
}
