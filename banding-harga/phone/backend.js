// Versi phone: logik sama seperti PC (lib/core.js), data disimpan dalam storan peribadi artifact.
import { createCore } from './lib/core.js';
import { DEFAULT_SETTINGS } from './lib/pricing.js';
import { toCsv } from './lib/ledger.js';

export const phone = true;
const mem = { items: [], ledger: [], settings: { ...DEFAULT_SETTINGS } };
const none = { hasKeys: false, canConnect: false, connected: false };
const isImage = (u) => /^\/_blob\/[\w.-]+$/.test(u);
const core = createCore({ db: mem, save() {}, ebay: none, shopee: none, affiliate: none, isLive: () => false, isImage, dropImages, hash: (it) => JSON.stringify(it.listing) });

let db = null; let assets = null; let ref = null; let onChange = () => {};
let ready = false; let flushing = null; let latest = {};
const saved = new Map(); // apa yang storan ada sekarang, ikut dokumen

const use = (name) => Promise.race([Promise.resolve(globalThis.claude?.use?.(name) ?? null).catch(() => null), new Promise((ok) => setTimeout(ok, 15000, null))]);
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const text = (v) => JSON.stringify(sorted(v));

function docs() {
  const m = new Map([['settings/main', mem.settings]]);
  for (const k of ['items', 'ledger']) for (const x of mem[k]) m.set(`${k}/${x.id}`, x);
  return m;
}
const message = (e) => (e?.code === 'quota_exceeded' ? 'Storage is full, so this wasn\'t saved. Delete something first.' : 'Couldn\'t save. Check your connection, then try again.');

// Hantar dokumen yang berubah sahaja, satu demi satu.
async function flush() {
  if (!ready) return;
  while (flushing) await flushing.catch(() => {});
  const wrote = new Set();
  flushing = (async () => {
    const now = docs();
    for (const [k, v] of now) {
      const t = text(v); if (saved.get(k) === t || (k === 'settings/main' && !saved.has(k) && t === text(DEFAULT_SETTINGS))) continue;
      try { await ref(k).set(JSON.parse(t)); } catch (e) { if (e?.code !== 'unavailable') throw e; await new Promise((ok) => setTimeout(ok, 700)); await ref(k).set(JSON.parse(t)); }
      saved.set(k, t); wrote.add(k.split('/')[0]);
    }
    for (const k of [...saved.keys()]) if (!now.has(k)) { wrote.add(k.split('/')[0]); await ref(k).delete(); saved.delete(k); }
  })();
  try { await flushing; } catch (e) { throw new Error(message(e)); } finally {
    flushing = null;
    for (const l of wrote) latest[l] = null; // salinan lama; yang baru sampai sendiri
    if (merge()) onChange();
  }
}

// Ambil perubahan daripada peranti lain. Yang belum sempat disimpan di sini tak ditimpa.
function merge() {
  if (flushing) return false;
  let changed = false; const now = docs();
  for (const list of ['settings', 'items', 'ledger']) {
    const snap = latest[list]; if (!snap || snap.metadata.fromCache || snap.metadata.hasPendingWrites) continue;
    const seen = new Set();
    for (const d of snap.docs) {
      const k = `${list}/${d.id}`; const t = text(d.data()); seen.add(k);
      if (saved.get(k) === t) continue;
      const mine = now.get(k); if (ready && mine && list !== 'settings' && text(mine) !== saved.get(k)) continue;
      saved.set(k, t); changed = true; const v = JSON.parse(t);
      if (list === 'settings') Object.assign(mem.settings, v);
      else { const i = mem[list].findIndex((x) => x.id === v.id); if (i < 0) mem[list].push(v); else mem[list][i] = v; }
    }
    for (const k of [...saved.keys()]) if (k.startsWith(list + '/') && !seen.has(k)) { const mine = now.get(k); if (list !== 'settings' && mine && text(mine) !== saved.get(k)) continue; saved.delete(k); if (list !== 'settings') mem[list] = mem[list].filter((x) => `${list}/${x.id}` !== k); changed = true; }
  }
  if (changed) { mem.items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); mem.ledger.sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0)); }
  return changed;
}

export async function start(changed) {
  onChange = changed;
  const [d, a, user] = await Promise.all([use('db'), use('assets'), use('user')]);
  assets = a; const id = await user?.id?.();
  if (!d || !id) return; // tiada storan dalam paparan ni: app jalan tapi beritahu tak disimpan
  db = d; const base = `data/users/${id}/lists/`;
  ref = (k) => { const [list, doc] = k.split('/'); return db.collection(base + list).doc(doc); };
  await new Promise((ok, no) => {
    const wait = setTimeout(() => no(new Error('Your records are taking too long to load. Check your connection, then open the app again.')), 20000);
    for (const list of ['settings', 'items', 'ledger']) db.collection(base + list).onSnapshot((snap) => {
      latest[list] = snap; const c = merge();
      if (!ready && ['settings', 'items', 'ledger'].every((l) => latest[l] && !latest[l].metadata.fromCache)) { ready = true; clearTimeout(wait); ok(); } else if (ready && c) changed();
    }, () => { if (ready) changed('Saving stopped working. Close the app and open it again.'); else { clearTimeout(wait); no(new Error('Your records couldn\'t be loaded. Close the app and open it again.')); } });
  });
}

function dropImages(urls) { for (const u of urls) if (isImage(u)) assets?.delete(u.slice(7)).catch(() => {}); }

export async function call(method, path, body) {
  const url = new URL('https://x/api' + path);
  if (url.pathname === '/api/state') return structuredClone({ ...core.state(url.searchParams.get('period'), null, Object.fromEntries(url.searchParams)), phone: true, saves: ready, keys: {}, ebay: none, shopee: none, affiliate: none });
  if (url.pathname === '/api/images') {
    if (!assets) throw new Error('Photos can\'t be uploaded in this view.');
    try { return { url: '/_blob/' + (await assets.upload(body)).id }; } catch (e) { throw new Error(e?.message || 'The photo couldn\'t be uploaded.'); }
  }
  const out = structuredClone(await core.route(method, url.pathname, body || {}));
  await flush();
  return out;
}

export async function exportCsv() {
  const downloads = await use('downloads');
  if (!downloads) throw new Error('Downloads aren\'t available in this view.');
  await downloads.save({ filename: 'price-compare.csv', data: new Blob([toCsv(mem.ledger)], { type: 'text/csv' }) });
}
