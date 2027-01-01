/**
 * Site Expenses: the Google side of the app.
 * Paste this whole file into a new project at script.google.com, run "setup" once
 * (it creates the Sheet and the Drive folder), then deploy it as a web app. README.md has every step.
 *
 * The app writes to this Sheet. Read, sort a copy, or print it freely, but make changes
 * in the app: edits typed into the Sheet are not sent back to the phones.
 */
const ROOT = 'Site Expenses';
const FOLDERS = ['Material bills', 'Customer bills', 'Site plans', 'Site photos', 'Customer images', 'Other documents', 'Owner documents'];
const PRIVATE = 'Owner documents';
const START_KEY = 'df8582aedb41407bab606d82269e2f9609246e37fd14f5cfca507e626bd5a3ee'; // owner / owner123, must be changed at first login
const DAY = 86400000, MAX_FILE = 10 * 1024 * 1024;

const uuid = 'uuid', text = 'text', money = 'money', pct = 'pct', pos = 'pos', date = 'date', opt = 'opt';
const T = {
  sites: { tab: 'Sites', f: { name: 'name', address: text, customer: text, mobile: text, start: opt, finish: opt } },
  site_money: { tab: 'Site budgets', owner: true, f: { contract_value: money, budget: money } },
  quotes: { tab: 'Site estimates', f: { base: money, split: text, stages: 'stages', extras: 'stages', extra: money, cont: money, cont_in: text, disc: money, disc_in: text, gst: pct } },
  materials: { tab: 'Materials', f: { name: 'name', unit: 'name', hsn: text, gst: pct } },
  vendors: { tab: 'Vendors', f: { name: 'name', mobile: text } },
  contracts: { tab: 'Contracts', f: { site: 'sites', material: 'materials', vendor: 'vendors', qty: pos, rate: pos, start: opt, until: opt, terms: text } },
  deliveries: { tab: 'Deliveries', f: { site: 'sites', material: 'materials', vendor: 'vendors', contract: '?contracts', qty: pos, due: date, delivered_on: opt, note: text, purchase: text } },
  purchases: { tab: 'Purchases', f: { site: 'sites', material: 'materials', vendor: 'vendors', contract: '?contracts', qty: pos, rate: pos, gst: pct, date: date, note: text, photo: text, status: 'status', owner_note: text, bill: text, bill_no: text } },
  funds: { tab: 'Customer funds', f: { site: 'sites', amount: pos, date: date, stage: text, mode: text, ref: text } },
  payments: { tab: 'Payments', f: { site: 'sites', vendor: '?vendors', payee: text, amount: pos, date: date, mode: text, ref: text, purchase: text } },
  reminders: { tab: 'Reminders', owner: true, f: { site: 'sites', kind: text, vendor: '?vendors', purchase: text, amount: money, due: date, note: text, done_on: opt } },
  files: { tab: 'Files', f: { site: '?sites', vendor: text, folder: 'name', name: 'name', type: text, size: money, date: date } },
  sends: { tab: 'WhatsApp history', f: { date: date, time: text, site: text, party: text, who: text, phone: text, vendor: text, what: text, message: 'long', file: text, link: text } },
  enquiries: { tab: 'Enquiries', owner: true, f: { date: date, time: text, name: 'name', phone: text, email: text, type: text, location: text, budget: text, details: text, source: text, status: 'stage', note: text } }
};
const ORDER = Object.keys(T);
const VIEW = {
  sites: [['Site', (r) => r.name], ['Address', (r) => r.address], ['Customer', (r) => r.customer], ['Mobile', (r) => r.mobile], ['Start', (r) => r.start], ['Finish', (r) => r.finish]],
  site_money: [['Site', (r, n) => n('sites', r.id)], ['Contract value', (r, n, db) => { const q = db.quotes && db.quotes.get(r.id); return q && q.base > 0 ? quoteSum(q).total : r.contract_value; }], ['Budget', (r) => r.budget]],
  quotes: [['Site', (r, n) => n('sites', r.id)], ['Stage now', (r) => { const s = r.stages.find((x) => !x.done); return s ? s.n : r.stages.length ? 'All finished' : ''; }], ['Work value', (r) => r.base], ['Stages', (r) => r.stages.map((x) => x.n + ': ' + r2(stageAmt(r, x))).join('\n')], ['Additional work', (r) => (r.extras || []).map((x) => x.n + ': ' + r2(x.v)).join('\n')], ['Additional cost', (r) => r.extra], ['Contingency', (r) => quoteSum(r).cont], ['Discount', (r) => quoteSum(r).disc], ['Before GST', (r) => quoteSum(r).net], ['GST %', (r) => r.gst || 0], ['GST amount', (r) => quoteSum(r).gst], ['Total', (r) => quoteSum(r).total]],
  materials: [['Material', (r) => r.name], ['Unit', (r) => r.unit], ['HSN', (r) => r.hsn], ['GST %', (r) => r.gst]],
  vendors: [['Vendor', (r) => r.name], ['Mobile', (r) => r.mobile]],
  contracts: [['Site', site], ['Material', mat], ['Vendor', ven], ['Agreed quantity', (r) => r.qty], ['Unit', unitOf], ['Rate', (r) => r.rate], ['Value', (r) => r2(r.qty * r.rate)], ['Start', (r) => r.start], ['Valid until', (r) => r.until], ['Terms', (r) => r.terms]],
  deliveries: [['Due', (r) => r.due], ['Site', site], ['Material', mat], ['Vendor', ven], ['Quantity', (r) => r.qty], ['Unit', unitOf], ['Delivered on', (r) => r.delivered_on || 'Not yet'], ['Bill amount', (r, n, db) => { const p = db.purchases && db.purchases.get(r.purchase); return p ? billOf(p) : ''; }], ['Note', (r) => r.note]],
  purchases: [['Date', (r) => r.date], ['Site', site], ['Material', mat], ['Vendor', ven], ['Quantity', (r) => r.qty], ['Unit', unitOf], ['Rate', (r) => r.rate], ['GST %', (r) => r.gst || 0], ['GST amount', (r) => r2(r2(r.qty * r.rate) * (r.gst || 0) / 100)], ['Amount', (r) => billOf(r)], ['Bill no.', (r) => r.bill_no || ''], ['Rate from', (r) => r.contract ? 'Contract' : 'New entry'], ['Status', (r) => ({ waiting: 'Waiting', approved: 'Approved', returned: 'Sent back' })[r.status]], ['Note', (r) => r.note], ['Bill photo', (r, n, db) => { const f = db.files && db.files.get(r.photo); return f ? f.url : ''; }], ['Added by', (r) => r.by]],
  funds: [['Date', (r) => r.date], ['Site', site], ['Amount', (r) => r.amount], ['Payment for', (r) => r.stage], ['Received by', (r) => r.mode], ['Reference', (r) => r.ref]],
  payments: [['Date', (r) => r.date], ['Site', site], ['Paid to', (r, n) => r.vendor ? n('vendors', r.vendor) : r.payee], ['Amount', (r) => r.amount], ['Paid by', (r) => r.mode], ['Reference', (r) => r.ref], ['For the bill', (r, n, db) => { const p = db.purchases && db.purchases.get(r.purchase); return p ? n('materials', p.material) + ', ' + p.date : ''; }]],
  reminders: [['Date', (r) => r.due], ['Site', site], ['What', (r) => ({ vendor: 'Pay vendor', customer: 'Ask customer' })[r.kind] || 'Other'], ['Vendor', ven], ['Amount', (r) => r.amount || ''], ['Note', (r) => r.note], ['Done on', (r) => r.done_on || 'Not yet']],
  files: [['Date', (r) => r.date], ['Site', site], ['Vendor', (r, n) => r.vendor ? n('vendors', r.vendor) : ''], ['Folder', (r) => r.folder], ['File', (r) => r.name], ['Link', (r) => r.url], ['Added by', (r) => r.by]],
  sends: [['Date', (r) => r.date], ['Time', (r) => r.time], ['Site', site], ['Sent to', (r) => r.who], ['Phone', (r) => r.phone], ['About', (r) => r.what], ['Message', (r) => r.message], ['PDF', (r, n, db) => { const f = db.files && db.files.get(r.file); return f ? f.url : ''; }], ['Sent by', (r) => r.by]],
  enquiries: [['Date', (r) => r.date], ['Time', (r) => r.time], ['Name', (r) => r.name], ['Phone', (r) => r.phone], ['Email', (r) => r.email], ['Project type', (r) => r.type], ['Location', (r) => r.location], ['Budget', (r) => r.budget], ['Details', (r) => r.details], ['Status', (r) => ({ new: 'New', contacted: 'Contacted', won: 'Won', rejected: 'Rejected' })[r.status]], ['Our note', (r) => r.note], ['Came from', (r) => r.source]]
};
function site(r, n) { return n('sites', r.site); }
function mat(r, n) { return n('materials', r.material); }
function ven(r, n) { return n('vendors', r.vendor); }
function unitOf(r, n, db) { const m = db.materials.get(r.material); return m ? m.unit : ''; }
function billOf(p) { return r2(r2(p.qty * p.rate) * (1 + (p.gst || 0) / 100)); }
function stageAmt(q, s) { return q.split === 'percent' ? q.base * s.v / 100 : s.v; }
function quoteSum(q) {
  const cont = r2(q.cont_in === '%' ? q.base * q.cont / 100 : q.cont), disc = r2(q.disc_in === '%' ? (q.base + q.extra + cont) * q.disc / 100 : q.disc);
  const net = r2(q.base + q.extra + cont - disc), gst = r2(net * (q.gst || 0) / 100);
  return { cont: cont, disc: disc, net: net, gst: gst, total: r2(net + gst) };
}
function r2(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }

/* ---------- run once ---------- */
function setup() {
  const p = PropertiesService.getScriptProperties(), old = p.getProperty('sheet');
  const ss = old ? SpreadsheetApp.openById(old) : SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.create('Site Expenses data');
  p.setProperty('sheet', ss.getId());
  if (!p.getProperty('secret')) p.setProperty('secret', Utilities.getUuid() + Utilities.getUuid());
  if (!p.getProperty('rev')) p.setProperty('rev', '1');
  ORDER.forEach((t) => tab(ss, t));
  if (!p.getProperty('root')) p.setProperty('root', DriveApp.createFolder(ROOT).getId());
  hidden(ss, '_Deleted', ['table', 'id', 'rev']); hidden(ss, '_Folders', ['key', 'drive']);
  const u = hidden(ss, '_Users', ['id', 'username', 'json']);
  if (u.getLastRow() < 2) saveUser(ss, { id: Utilities.getUuid(), username: 'owner', name: 'Owner', role: 'owner', ver: 1, must: true }, START_KEY);
  Logger.log('Sheet: ' + ss.getUrl());
  Logger.log('Ready. Now deploy: Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.');
}
function tab(ss, t) {
  const heads = VIEW[t].map((c) => c[0]).concat(['id', 'rev', 'op', 'json']);
  let s = ss.getSheetByName(T[t].tab);
  if (!s) {
    s = ss.insertSheet(T[t].tab);
    s.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight('bold');
    s.setFrozenRows(1); s.hideColumns(heads.length - 3, 4);
    s.protect().setWarningOnly(true).setDescription('Make changes in the app');
  }
  return s;
}
function hidden(ss, name, heads) {
  let s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.getRange(1, 1, 1, heads.length).setValues([heads]); s.hideSheet(); s.protect().setWarningOnly(true); }
  return s;
}
/** Forgot the owner password? Run this. The owner login becomes owner / owner123 again and must be changed. */
function resetOwnerPassword() {
  const ss = book(), u = users(ss).find((x) => x.username === 'owner');
  u.must = true; u.ver++; saveUser(ss, u, START_KEY);
}

/* ---------- requests ---------- */
function doGet() { return reply({ ok: true, app: 'site-expenses' }); }
function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.action === 'login') return reply(login(q));
    if (q.action === 'enquiry') return reply(enquiry(q));
    const ss = book(), me = whoIs(ss, q.token);
    if (q.action === 'password') return reply(locked(() => changePassword(ss, me, q)));
    if (me.must) stop('password', 'Change your starting password first.');
    if (q.action === 'sync') return reply(locked(() => sync(ss, me, q)));
    if (q.action === 'upload') return reply(locked(() => upload(ss, me, q)));
    if (q.action === 'file') return reply(readFile(ss, me, q));
    if (q.action === 'user') return reply(locked(() => editUser(ss, me, q)));
    stop('bad', 'Unknown request.');
  } catch (x) { return reply({ ok: false, code: x.code || 'error', message: x.message || String(x) }); }
}
function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function stop(code, message) { const e = new Error(message); e.code = code; throw e; }
function book() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('sheet')); }
function locked(f) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(25000)) stop('busy', 'Someone else is syncing. Try again in a minute.');
  try { const r = f(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}

/* ---------- people ---------- */
function hex(b) { return b.map((x) => ((x + 256) % 256).toString(16).padStart(2, '0')).join(''); }
function mac(s) { return hex(Utilities.computeHmacSha256Signature(s, PropertiesService.getScriptProperties().getProperty('secret'))); }
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
function rowsOf(s) { const n = s.getLastRow(); return n < 2 ? [] : s.getRange(2, 1, n - 1, s.getLastColumn()).getValues(); }
function users(ss) { return rowsOf(ss.getSheetByName('_Users')).map((r) => JSON.parse(r[2])); }
function saveUser(ss, u, key) {
  if (key) { if (!/^[0-9a-f]{64}$/.test(key)) stop('bad', 'That password could not be read.'); u.salt = Utilities.getUuid(); u.hash = mac(u.salt + '|' + key); }
  const s = ss.getSheetByName('_Users'), i = rowsOf(s).findIndex((r) => r[0] === u.id);
  s.getRange(i < 0 ? s.getLastRow() + 1 : i + 2, 1, 1, 3).setValues([[u.id, "'" + u.username, JSON.stringify(u)]]);
}
function token(u) { const b = [u.id, u.ver, Date.now() + 90 * DAY].join('.'); return b + '.' + mac('token|' + b); }
function whoIs(ss, t) {
  const p = String(t || '').split('.');
  if (p.length !== 4 || !same(p[3], mac('token|' + p.slice(0, 3).join('.'))) || Number(p[2]) < Date.now()) stop('login', 'Log in again.');
  const u = users(ss).find((x) => x.id === p[0]);
  if (!u || u.role === 'off' || String(u.ver) !== p[1]) stop('login', 'Log in again.');
  return u;
}
function pub(u) { return { id: u.id, name: u.name, username: u.username, role: u.role }; }
function login(q) {
  const name = String(q.username || '').trim().toLowerCase().slice(0, 40), c = CacheService.getScriptCache(), k = 'try|' + name, n = Number(c.get(k)) || 0;
  if (n >= 5) stop('wait', 'Too many wrong passwords. Wait 15 minutes and try again.');
  const u = users(book()).find((x) => x.username === name), h = mac((u ? u.salt : 'none') + '|' + String(q.key || ''));
  if (!u || u.role === 'off' || !same(u.hash, h)) { c.put(k, String(n + 1), 900); stop('wrong', 'Wrong username or password.'); }
  c.remove(k);
  return { ok: true, token: token(u), me: pub(u), must: !!u.must };
}
function changePassword(ss, me, q) {
  if (!same(me.hash, mac(me.salt + '|' + String(q.old || '')))) stop('wrong', 'The current password is wrong.');
  if (q.old === q.key) stop('bad', 'Choose a new password, not the same one.');
  me.must = false; me.ver++; saveUser(ss, me, q.key);
  return { ok: true, token: token(me), me: pub(me) };
}
function editUser(ss, me, q) {
  if (me.role !== 'owner') stop('no', 'Only the owner can change the team.');
  const all = users(ss), v = q.user || {}, name = String(v.name || '').trim().slice(0, 60), role = v.role;
  if (['owner', 'engineer', 'off'].indexOf(role) < 0 || !name) stop('bad', 'Add a name and an access level.');
  let u = all.find((x) => x.id === v.id);
  if (u) {
    if (u.id === me.id && role !== 'owner') stop('bad', 'You cannot remove your own access.');
    if (u.role !== role || q.key) u.ver++;
    u.name = name; u.role = role;
  } else {
    const n = String(v.username || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(n)) stop('bad', 'Use 3 to 30 letters or numbers for the username, with no spaces.');
    if (all.some((x) => x.username === n)) stop('bad', 'That username is already used.');
    if (!q.key) stop('bad', 'Add a starting password.');
    u = { id: v.id, username: n, name: name, role: role, ver: 1 }; id(u.id);
  }
  if (q.key && u.id !== me.id) u.must = true;
  saveUser(ss, u, q.key);
  return { ok: true, profiles: users(ss).map(pub) };
}

/* ---------- website enquiries ---------- */
/** The LPK website sends its enquiry form here. No login: it can only add a new enquiry, and never reads anything back. */
function enquiry(q) {
  const v = q.row || {}, cut = (x, n) => String(x == null ? '' : x).trim().slice(0, n), phone = cut(v.phone, 25), digits = phone.replace(/\D/g, '');
  if (q.website) return { ok: true }; // a box people cannot see: only robots fill it
  if (!cut(v.name, 80) || digits.length < 10 || digits.length > 15) stop('bad', 'Add a name and a phone number.');
  const row = clean({}, 'enquiries', {
    id: v.id, date: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd'), time: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'HH:mm'),
    name: cut(v.name, 80), phone: phone, email: cut(v.email, 120), type: cut(v.type, 80), location: cut(v.location, 120), budget: cut(v.budget, 60), details: cut(v.details, 500), source: cut(v.source, 40), status: 'new', note: ''
  });
  return locked(() => {
    const ss = book(), s = tab(ss, 'enquiries'), w = VIEW.enquiries.length;
    if (rowsOf(s).some((r) => r[w] === row.id)) return { ok: true }; // the same message arrived twice
    // Limits, so nobody can fill the Sheet: 60 an hour in all, and 5 a day from one number.
    const c = CacheService.getScriptCache(), a = 'enq|' + row.date + row.time.slice(0, 2), b = 'enq|' + row.date + digits.slice(-10), n = Number(c.get(a)) || 0, m = Number(c.get(b)) || 0;
    if (n >= 60 || m >= 5) stop('wait', 'Too many enquiries. Please call us.');
    c.put(a, String(n + 1), 3600); c.put(b, String(m + 1), 21600);
    row._rev = nextRev(); row._op = row.id; write(ss, { enquiries: new Map() }, 'enquiries', row);
    return { ok: true };
  });
}

/* ---------- entries ---------- */
function id(x) { if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(x))) stop('bad', 'This entry could not be read.'); return x; }
function loadAll(ss, fix) {
  const db = {}, moved = [];
  ORDER.forEach((t) => {
    const s = tab(ss, t), m = new Map(), full = VIEW[t].map((c) => c[0]).concat(['id', 'rev', 'op', 'json']), head = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
    let w = head.indexOf('id'); if (w < 0) w = VIEW[t].length;
    if (fix && head.slice(0, full.length).join('|') !== full.join('|')) { // a new version of the app has more columns
      const all = rowsOf(s), keep = all.filter((r) => r[w]).map((r) => VIEW[t].map(() => '').concat(r.slice(w, w + 4))), wide = s.getMaxColumns();
      if (wide < full.length) s.insertColumnsAfter(wide, full.length - wide);
      while (keep.length < all.length) keep.push(full.map(() => ''));
      s.showColumns(1, full.length); s.getRange(1, 1, keep.length + 1, full.length).setValues([full].concat(keep)); s.getRange(1, 1, 1, full.length).setFontWeight('bold');
      s.hideColumns(full.length - 3, 4); w = VIEW[t].length; moved.push(t);
    }
    rowsOf(tab(ss, t)).forEach((r, i) => { if (r[w]) { const o = JSON.parse(r[w + 3]); o._rev = Number(r[w + 1]); o._op = r[w + 2]; o._row = i + 2; m.set(o.id, o); } });
    db[t] = m;
  });
  moved.forEach((t) => redraw(ss, db, t));
  return db;
}
function day(x) { return /^\d{4}-\d\d-\d\d$/.test(String(x || '')) ? String(x) : null; }
function clean(db, t, x) {
  const o = { id: id(x.id) };
  Object.keys(T[t].f).forEach((k) => {
    const kind = T[t].f[k]; let v = x[k];
    if (kind === text || kind === 'name') { v = String(v == null ? '' : v).trim().slice(0, 500); if (kind === 'name' && !v) stop('bad', 'A name is missing.'); }
    else if (kind === money || kind === pos) { v = Number(v); if (!isFinite(v) || v < 0 || (kind === pos && v === 0) || v > 1e12) stop('bad', 'An amount or quantity is not right.'); }
    else if (kind === date || kind === opt) { v = v || null; if (v ? !/^\d{4}-\d\d-\d\d$/.test(v) : kind === date) stop('bad', 'A date is missing.'); }
    else if (kind === 'long') v = String(v == null ? '' : v).slice(0, 4000);
    else if (kind === pct) { v = v == null || v === '' ? null : Number(v); if (v !== null && !(v >= 0 && v <= 100)) stop('bad', 'The GST rate is not right.'); }
    else if (kind === 'stages') { v = (Array.isArray(v) ? v : []).slice(0, 40).map((s) => ({ n: String(s && s.n || '').trim().slice(0, 80), v: Number(s && s.v) || 0, done: day(s && s.done), plan: day(s && s.plan) })); if (v.some((s) => !s.n || s.v < 0 || s.v > 1e12)) stop('bad', 'A stage is not right.'); }
    else if (kind === 'stage') { if (['new', 'contacted', 'won', 'rejected'].indexOf(v) < 0) stop('bad', 'The status is not right.'); }
    else if (kind === 'status') { if (['waiting', 'approved', 'returned'].indexOf(v) < 0) stop('bad', 'The status is not right.'); }
    else { const ref = kind.replace('?', ''); v = v || null; if (!v && kind[0] !== '?') stop('bad', 'Something is missing in this entry.'); if (v && !db[ref].has(v)) stop('bad', 'It uses a ' + ref.replace(/s$/, '') + ' that was deleted.'); }
    o[k] = v;
  });
  return o;
}
function allowed(me, t, r) { return me.role === 'owner' || (!T[t].owner && !(t === 'files' && r && r.folder === PRIVATE) && !(t === 'sends' && r && (r.party === 'enquiry' || r.party === 'report'))); }
function checkRights(me, t, old, row, del) {
  if (me.role === 'owner') return;
  const mine = old && old.created_by === me.id, ok =
    t === 'purchases' ? (!old || (mine && old.status !== 'approved')) && (del || row.status === 'waiting') :
    t === 'sites' || t === 'quotes' ? !del :
    t === 'materials' || t === 'vendors' || t === 'sends' ? !old && !del && allowed(me, t, row) :
    t === 'deliveries' ? !del || !old.delivered_on :
    t === 'files' ? del && mine && old.folder !== PRIVATE : false;
  if (!ok) stop('no', 'Your account is not allowed to make this change.');
}
function nextRev() { const p = PropertiesService.getScriptProperties(), n = Number(p.getProperty('rev')) + 1; p.setProperty('rev', String(n)); return n; }
function safe(v) { return v == null ? '' : typeof v === 'string' && /^[=+\-@\t]/.test(v) ? "'" + v : v; }
function line(db, t, o) {
  const n = (k, i) => { const x = db[k].get(i); return x ? x.name : ''; }, j = {};
  Object.keys(o).forEach((k) => { if (k[0] !== '_') j[k] = o[k]; });
  return VIEW[t].map((c) => safe(c[1](o, n, db))).concat([o.id, o._rev, o._op || '', JSON.stringify(j)]);
}
function write(ss, db, t, o) {
  const s = tab(ss, t); if (!o._row) o._row = s.getLastRow() + 1;
  const l = line(db, t, o); s.getRange(o._row, 1, 1, l.length).setValues([l]); db[t].set(o.id, o);
}
function redraw(ss, db, t) { // names changed: refresh the readable columns
  const a = Array.from(db[t].values()).sort((x, y) => x._row - y._row); if (!a.length) return;
  const w = VIEW[t].length, s = tab(ss, t); a.forEach((o, i) => { o._row = i + 2; });
  s.getRange(2, 1, a.length, w).setValues(a.map((o) => line(db, t, o).slice(0, w)));
}
function sync(ss, me, q) {
  const db = loadAll(ss, true), map = {}, results = [], renamed = {}, ops = (q.ops || []).slice(0, 500);
  ops.forEach((op) => {
    let r = { op: op.op };
    try {
      if (!T[op.t] || !allowed(me, op.t)) stop('no', 'Your account is not allowed to make this change.');
      const old = db[op.t].get(id(op.id));
      if (old && !allowed(me, op.t, old)) stop('no', 'Your account is not allowed to make this change.');
      if (op.del) {
        if (old) {
          checkRights(me, op.t, old, null, true);
          if (old._rev !== op.base) { r.conflict = strip(old); results.push(r); return; }
          const used = ORDER.some((k) => Object.keys(T[k].f).some((f) => T[k].f[f].replace('?', '') === op.t && Array.from(db[k].values()).some((x) => x[f] === op.id)));
          if (used) stop('bad', 'It is used in other entries, so it cannot be deleted.');
          if (op.t === 'files' && old.drive) DriveApp.getFileById(old.drive).setTrashed(true);
          remove(ss, db, op.t, old);
          if (op.t === 'sites') ['site_money', 'quotes'].forEach((k) => { if (db[k].has(op.id)) remove(ss, db, k, db[k].get(op.id)); });
        }
        r.ok = true;
      } else if (old && old._op === op.op) { r.ok = true; r.rev = old._rev; } // the same message arrived twice
      else {
        if (op.t === 'files' && !old) stop('bad', 'Files are added by uploading them.');
        const x = Object.assign({}, op.row, { id: op.id });
        Object.keys(T[op.t].f).forEach((k) => { if (map[x[k]]) x[k] = map[x[k]]; });
        const row = clean(db, op.t, x);
        if (old && old._rev !== op.base) { r.conflict = strip(old); results.push(r); return; }
        if (!old && op.base) stop('bad', 'Someone else deleted this entry.');
        if ((op.t === 'site_money' || op.t === 'quotes') && !db.sites.has(op.id)) stop('bad', 'The site was deleted.');
        checkRights(me, op.t, old, row, false);
        if (!old && (op.t === 'materials' || op.t === 'vendors')) { // two phones added the same name offline
          const twin = Array.from(db[op.t].values()).find((y) => y.name.toLowerCase() === row.name.toLowerCase());
          if (twin) { map[op.id] = twin.id; r.ok = true; r.remap = twin.id; results.push(r); return; }
        }
        if (op.t === 'purchases' || op.t === 'sends') { row.created_by = old ? old.created_by : me.id; row.by = old ? old.by : me.name; }
        if (op.t === 'files') ['created_by', 'by', 'drive', 'url', 'folder', 'site', 'size', 'type'].forEach((k) => { row[k] = old[k]; });
        row._rev = nextRev(); row._op = op.op; row._row = old && old._row;
        write(ss, db, op.t, row);
        if (op.t === 'quotes' && db.site_money.has(op.id)) write(ss, db, 'site_money', db.site_money.get(op.id));
        if (old && old.name !== row.name && ['sites', 'materials', 'vendors'].indexOf(op.t) >= 0) renamed[op.t] = true;
        if (op.t === 'sites') { if (!old) FOLDERS.forEach((f) => folder(ss, row, f)); else if (old.name !== row.name) folder(ss, row).setName(row.name); }
        r.ok = true; r.rev = row._rev;
      }
    } catch (e) { r = { op: op.op, error: e.message || String(e), theirs: T[op.t] && db[op.t].has(op.id) && allowed(me, op.t) ? strip(db[op.t].get(op.id)) : null }; }
    results.push(r);
  });
  if (Object.keys(renamed).length) ORDER.forEach((t) => { if (t === 'site_money' || t === 'quotes' ? renamed.sites : Object.keys(T[t].f).some((k) => renamed[String(T[t].f[k]).replace('?', '')])) redraw(ss, db, t); });
  const since = Number(q.since) || 0, rows = {}, see = (t, x) => allowed(me, t, x);
  ORDER.forEach((t) => { if (see(t)) rows[t] = Array.from(db[t].values()).filter((x) => x._rev > since && see(t, x)).map(strip); });
  const gone = since ? rowsOf(ss.getSheetByName('_Deleted')).filter((r) => Number(r[2]) > since && see(r[0])).map((r) => ({ t: r[0], id: r[1] })) : [];
  return { ok: true, results: results, rows: rows, gone: gone, rev: Number(PropertiesService.getScriptProperties().getProperty('rev')), me: pub(me), profiles: users(ss).map((u) => me.role === 'owner' ? pub(u) : { id: u.id, name: u.name }) };
}
function strip(o) { const x = {}; Object.keys(o).forEach((k) => { if (k !== '_row' && k !== '_op' && k !== 'drive') x[k] = o[k]; }); return x; }
function remove(ss, db, t, o) {
  tab(ss, t).deleteRow(o._row); db[t].delete(o.id);
  db[t].forEach((x) => { if (x._row > o._row) x._row--; });
  const s = ss.getSheetByName('_Deleted'); s.getRange(s.getLastRow() + 1, 1, 1, 3).setValues([[t, o.id, nextRev()]]);
}

/* ---------- Drive ---------- */
function folder(ss, st, name, known) {
  const s = ss.getSheetByName('_Folders'), key = st.id + (name ? '|' + (known || name.toLowerCase()) : '');
  const hit = rowsOf(s).find((r) => r[0] === key);
  if (hit) { try { const f = DriveApp.getFolderById(hit[1]); if (!f.isTrashed()) return f; } catch (e) { /* made again below */ } }
  const parent = name ? folder(ss, st) : DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('root'));
  const f = parent.createFolder(name || st.name), i = rowsOf(s).findIndex((r) => r[0] === key);
  s.getRange(i < 0 ? s.getLastRow() + 1 : i + 2, 1, 1, 2).setValues([[key, f.getId()]]);
  return f;
}
/** One folder for each vendor, over all sites: Site Expenses > Vendors > the vendor's name. */
function vendorFolder(ss, v) {
  const f = folder(ss, { id: 'vendors', name: 'Vendors' }, v.name, v.id);
  if (f.getName() !== v.name) f.setName(v.name);
  return f;
}
function upload(ss, me, q) {
  const db = loadAll(ss, true), old = db.files.get(id(q.row.id));
  if (old) return { ok: true, row: strip(old) }; // already here: the first answer was lost
  const row = clean(db, 'files', q.row);
  row.folder = row.folder.replace(/[\\/|]/g, ' ').slice(0, 60); row.name = row.name.replace(/[\\/|]/g, ' ').slice(0, 120);
  if (!allowed(me, 'files', row)) stop('no', 'Your account cannot use this folder.');
  if (['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].indexOf(row.type) < 0) stop('bad', 'Only photos and PDF files can be added.');
  const bytes = Utilities.base64Decode(q.data);
  if (bytes.length > MAX_FILE) stop('bad', 'The file is larger than 10 MB.');
  const ven = db.vendors.get(row.vendor), to = row.site ? folder(ss, db.sites.get(row.site), row.folder) : ven ? vendorFolder(ss, ven) : folder(ss, { id: 'reports', name: 'Owner reports' });
  const f = to.createFile(Utilities.newBlob(bytes, row.type, row.name));
  if (row.site && ven) { try { vendorFolder(ss, ven).createShortcut(f.getId()).setName(row.name); } catch (e) { console.error(e); } } // also listed in the vendor's own folder
  row.size = bytes.length; row.drive = f.getId(); row.url = f.getUrl(); row.created_by = me.id; row.by = me.name; row._rev = nextRev(); row._op = q.op;
  write(ss, db, 'files', row);
  db.purchases.forEach((p) => { if (p.photo === row.id) write(ss, db, 'purchases', p); }); // adds the photo link to its purchase
  db.sends.forEach((p) => { if (p.file === row.id) write(ss, db, 'sends', p); });
  return { ok: true, row: strip(row) };
}
function readFile(ss, me, q) {
  const f = loadAll(ss).files.get(id(q.id));
  if (!f || !allowed(me, 'files', f)) stop('bad', 'This file is no longer here.');
  return { ok: true, type: f.type, data: Utilities.base64Encode(DriveApp.getFileById(f.drive).getBlob().getBytes()) };
}
