import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openStore } from './lib/store.js';
import { analyse } from './lib/pricing.js';
import { createEbay, demoSearch } from './lib/ebay.js';
import { createShopee } from './lib/shopee.js';
import { requestJson } from './lib/http.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

class UserError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

const num = (v, name, { min = 0, max = 1e7 } = {}) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new UserError(`${name} tak sah.`);
  return n;
};
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const link = (v, name) => {
  const s = str(v, 2000);
  if (!s) return '';
  let u;
  try { u = new URL(s); } catch { throw new UserError(`${name} bukan pautan yang sah.`); }
  if (u.protocol !== 'https:') throw new UserError(`${name} mesti bermula dengan https://`);
  return u.href;
};

export const listingHash = (item, live) => crypto.createHash('sha256').update(JSON.stringify([item.id, item.target, live, item.listing])).digest('hex');

export function createApp({ env = process.env, dataDir = path.join(ROOT, 'data'), ebay, shopee } = {}) {
  const store = openStore(dataDir);
  const { db, save } = store;
  ebay ??= createEbay(env, store);
  shopee ??= createShopee(env, store);
  const live = env.PUBLISH_LIVE === 'ya';
  const password = env.APP_PASSWORD || '';
  const sessions = new Map();
  let fails = [];

  const view = (it) => ({ ...it, analysis: analyse(it, db.settings), hash: listingHash(it, live) });
  const find = (id) => db.items.find((i) => i.id === id) || (() => { throw new UserError('Barang tak dijumpai.', 404); })();

  function applyInput(it, b) {
    if ('name' in b) it.name = str(b.name, 200);
    if (!it.name) throw new UserError('Isi nama barang dulu.');
    if ('target' in b) {
      if (!['ebay', 'shopee'].includes(b.target)) throw new UserError('Platform tak sah.');
      if (it.target && it.target !== b.target) { it.listing.price = null; it.listing.categoryId = ''; } // mata wang & kategori berbeza
      it.target = b.target;
    }
    if ('shopeeUrl' in b) it.shopeeUrl = link(b.shopeeUrl, 'Link Shopee');
    for (const [k, label] of [['shopeePrice', 'Harga Shopee'], ['costRm', 'Modal'], ['shippingRm', 'Kos hantar'], ['otherRm', 'Kos lain']]) if (k in b) it[k] = num(b[k], label);
    if (b.listing) {
      const l = b.listing;
      const t = it.listing;
      if ('title' in l) t.title = str(l.title, 200);
      if ('description' in l) t.description = str(l.description, 5000);
      if ('price' in l) t.price = num(l.price, 'Harga jual');
      if ('stock' in l) { t.stock = num(l.stock, 'Stok', { max: 99999 }); if (t.stock !== null && !Number.isInteger(t.stock)) throw new UserError('Stok mesti nombor bulat.'); }
      if ('weightKg' in l) t.weightKg = num(l.weightKg, 'Berat', { max: 1000 });
      if ('brand' in l) t.brand = str(l.brand, 65);
      if ('categoryId' in l) { t.categoryId = str(l.categoryId, 20); if (t.categoryId && !/^\d+$/.test(t.categoryId)) throw new UserError('ID kategori mesti nombor.'); }
      if ('images' in l) t.images = (Array.isArray(l.images) ? l.images : []).filter(Boolean).slice(0, 9).map((x) => link(x, 'Pautan gambar'));
    }
  }

  function checkListing(it) {
    const l = it.listing;
    const max = it.target === 'ebay' ? 80 : 120;
    if (!l.title) throw new UserError('Isi tajuk listing.');
    if (l.title.length > max) throw new UserError(`Tajuk terlalu panjang (maksimum ${max} huruf).`);
    if (!l.description) throw new UserError('Isi penerangan listing.');
    if (!(l.price > 0)) throw new UserError('Pilih atau isi harga jual.');
    if (!(l.stock >= 1)) throw new UserError('Stok mesti sekurang-kurangnya 1.');
    if (it.target === 'shopee' && !(l.weightKg > 0)) throw new UserError('Isi berat barang untuk Shopee.');
    if (live && !l.images.length) throw new UserError('Letak sekurang-kurangnya satu gambar.');
    if (live && it.ebaySource === 'demo') throw new UserError('Harga eBay barang ni data contoh. Cari semula harga sebenar dulu.');
  }

  async function readBody(req) {
    let size = 0; const parts = [];
    for await (const c of req) { size += c.length; if (size > 200000) throw new UserError('Data terlalu besar.', 413); parts.push(c); }
    try { return parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}; } catch { throw new UserError('Data tak sah.'); }
  }

  const loggedIn = (req) => {
    if (!password) return true;
    const sid = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
    return Boolean(sid && sessions.get(sid) > Date.now());
  };

  async function api(req, res, url) {
    const m = req.method;
    const p = url.pathname;
    if (m !== 'GET' && req.headers['x-app'] !== 'banding-harga') throw new UserError('Permintaan ditolak.', 403); // sekat laman lain daripada klik bagi pihak kau
    const b = m === 'GET' ? {} : await readBody(req);

    if (p === '/api/login' && m === 'POST') {
      fails = fails.filter((t) => t > Date.now() - 15 * 60000);
      if (fails.length >= 10) throw new UserError('Terlalu banyak cubaan. Cuba lagi selepas 15 minit.', 429);
      const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
      if (!password || !crypto.timingSafeEqual(h(b.password), h(password))) { fails.push(Date.now()); throw new UserError('Kata laluan salah.', 401); }
      const sid = crypto.randomBytes(32).toString('hex');
      sessions.set(sid, Date.now() + 30 * 864e5);
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      res.setHeader('Set-Cookie', `sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secure}`);
      return { ok: true };
    }
    if (!loggedIn(req)) throw new UserError('Log masuk dulu.', 401);

    if (p === '/api/state' && m === 'GET') {
      return {
        items: db.items.map(view), settings: db.settings, live, hasPassword: Boolean(password),
        ebay: { hasKeys: ebay.hasKeys, canConnect: ebay.canConnect, connected: ebay.connected },
        shopee: { hasKeys: shopee.hasKeys, canConnect: shopee.canConnect, connected: shopee.connected },
      };
    }
    if (p === '/api/settings' && m === 'POST') {
      const next = { ...db.settings };
      for (const k of ['usdMyr', 'ebayFeePct', 'ebayFxPct', 'ebayFixedUsd', 'shopeeFeePct', 'shopeeFixedRm', 'marginMin', 'marginMax']) {
        if (k in b) { const v = num(b[k], k, { max: 100 }); if (v === null) throw new UserError('Semua tetapan mesti diisi.'); next[k] = v; }
      }
      if (!(next.usdMyr > 0)) throw new UserError('Kadar USD mesti lebih daripada 0.');
      if (next.marginMin > next.marginMax) throw new UserError('Margin minimum tak boleh lebih tinggi daripada maksimum.');
      if (next.usdMyr !== db.settings.usdMyr) next.usdMyrDate = null;
      db.settings = next; save();
      return { ok: true };
    }
    if (p === '/api/rate' && m === 'POST') {
      const r = await requestJson('Kadar tukaran', 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=MYR');
      if (!(r.rates?.MYR > 0)) throw new Error('Kadar tukaran: jawapan tak lengkap');
      db.settings.usdMyr = r.rates.MYR; db.settings.usdMyrDate = r.date; save();
      return { ok: true };
    }
    const conn = /^\/api\/connect\/(ebay|shopee)$/.exec(p);
    if (conn) {
      const c = conn[1] === 'ebay' ? ebay : shopee;
      if (!c.canConnect) throw new UserError('Key API belum lengkap dalam fail .env.');
      if (m === 'GET') return { url: c.connectUrl() };
      let params;
      try { params = new URL(str(b.url, 8000)).searchParams; } catch { throw new UserError('Tampal URL penuh dari bar alamat.'); }
      await c.finishConnect(params);
      return { ok: true };
    }
    if (p === '/api/items' && m === 'POST') {
      const it = { id: 'BH' + crypto.randomBytes(6).toString('hex').toUpperCase(), createdAt: new Date().toISOString(), status: 'draft', ebayResults: [], ebaySource: null,
        shopeeUrl: '', shopeePrice: null, costRm: null, shippingRm: null, otherRm: null,
        listing: { title: '', description: '', price: null, stock: 1, weightKg: null, brand: '', categoryId: '', images: [] } };
      applyInput(it, { target: 'shopee', ...b });
      it.listing.title ||= it.name.slice(0, it.target === 'ebay' ? 80 : 120);
      db.items.unshift(it); save();
      return view(it);
    }

    const r = /^\/api\/items\/(BH[0-9A-F]{12})(?:\/(search|submit|reject|approve))?$/.exec(p);
    if (!r) throw new UserError('Tak dijumpai.', 404);
    const it = find(r[1]);
    const action = r[2];
    if (it.status === 'publishing') throw new UserError('Barang ni sedang dipublish.', 409);

    if (!action && m === 'DELETE') { db.items.splice(db.items.indexOf(it), 1); save(); return { ok: true }; }
    if (it.status === 'published') throw new UserError('Barang ni dah dipublish. Ubah terus di platform.', 409);

    if (!action && m === 'PATCH') {
      const copy = structuredClone(it);
      applyInput(copy, b);
      Object.assign(it, copy, { status: 'draft', error: null }); // apa-apa perubahan perlukan kelulusan baru
      save();
      return view(it);
    }
    if (action === 'search' && m === 'POST') {
      const q = str(b.q || it.name, 200);
      const results = ebay.hasKeys ? await ebay.search(q) : demoSearch(q);
      Object.assign(it, { ebayResults: results, ebaySource: ebay.hasKeys ? 'live' : 'demo', ebayQuery: q, ebayAt: new Date().toISOString(), status: 'draft', error: null });
      save();
      return view(it);
    }
    if (action === 'submit' && m === 'POST') { checkListing(it); it.status = 'pending'; it.error = null; save(); return view(it); }
    if (action === 'reject' && m === 'POST') { it.status = 'draft'; save(); return view(it); }
    if (action === 'approve' && m === 'POST') {
      // Satu-satunya jalan ke publish: mesti menunggu kelulusan, dan sama dengan apa yang kau nampak.
      if (it.status !== 'pending') throw new UserError('Barang ni belum dihantar untuk kelulusan.', 409);
      if (b.hash !== listingHash(it, live)) throw new UserError('Listing dah berubah sejak kau buka. Semak semula.', 409);
      checkListing(it);
      it.approvedAt = new Date().toISOString();
      if (!live) { it.status = 'simulated'; save(); return view(it); }
      it.status = 'publishing'; save();
      try {
        const out = await (it.target === 'ebay' ? ebay : shopee).publish(it);
        Object.assign(it, { status: 'published', publishedAt: new Date().toISOString(), listingId: out.listingId, listingUrl: out.url, error: null });
      } catch (e) {
        Object.assign(it, { status: 'failed', error: e.message });
      }
      save();
      return view(it);
    }
    throw new UserError('Tak dijumpai.', 404);
  }

  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' https:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const json = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
    try {
      const url = new URL(req.url, 'http://x');
      const hostname = (req.headers.host || '').replace(/:\d+$/, '');
      if (!password && !LOCAL.has(hostname)) return json(403, { error: 'Tetapkan APP_PASSWORD dalam .env untuk buka app dari luar PC ni.' });
      if (url.pathname.startsWith('/api/')) return json(200, await api(req, res, url));
      const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : path.normalize(decodeURIComponent(url.pathname)));
      if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Tak dijumpai'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      json(e.status && e instanceof UserError ? e.status : 502, { error: e.message });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT) || 4321;
  if (!LOCAL.has(host) && !process.env.APP_PASSWORD) { console.error('HOST dibuka ke luar tapi APP_PASSWORD kosong. Isi dulu dalam .env.'); process.exit(1); }
  createApp().listen(port, host, () => console.log(`Banding Harga: http://localhost:${port}`));
}
