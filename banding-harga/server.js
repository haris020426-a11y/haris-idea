import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openStore } from './lib/store.js';
import { analyse, decide } from './lib/pricing.js';
import { cutTitle, makeDescription, nameFromLink, popularWords } from './lib/listing.js';
import { createAffiliate } from './lib/affiliate.js';
import { createEbay, demoSearch } from './lib/ebay.js';
import { createShopee } from './lib/shopee.js';
import { requestJson } from './lib/http.js';
import { TYPES as ENTRY_TYPES, nowLocal, report, stockOf, toCsv, validAt } from './lib/ledger.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const LABELS = { usdMyr: 'USD rate', ebayFeePct: 'eBay fee', ebayFxPct: 'Conversion cost', ebayFixedUsd: 'eBay fixed fee', shopeeFeePct: 'Shopee fee', shopeeFixedRm: 'Shopee fixed fee', marginMin: 'Minimum margin', marginMax: 'Maximum margin', lowStock: 'Low stock alert' };
const KEYS = {
  ebay: ['EBAY_CLIENT_ID', 'EBAY_CLIENT_SECRET', 'EBAY_RUNAME'],
  affiliate: ['SHOPEE_AFFILIATE_ID', 'SHOPEE_AFFILIATE_SECRET'],
};
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

class UserError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

const num = (v, name, { min = 0, max = 1e7 } = {}) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new UserError(`${name} is not valid.`);
  return n;
};
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const link = (v, name) => {
  const s = str(v, 2000);
  if (!s) return '';
  let u;
  try { u = new URL(s); } catch { throw new UserError(`${name} is not a valid link.`); }
  if (u.protocol !== 'https:') throw new UserError(`${name} must start with https://`);
  return u.href;
};

export const listingHash = (item, live) => crypto.createHash('sha256').update(JSON.stringify([item.id, item.target, live, item.listing])).digest('hex');

export function createApp({ env = process.env, dataDir = env.DATA_DIR || path.join(ROOT, 'data'), ebay, shopee, affiliate } = {}) {
  const store = openStore(dataDir);
  const { db, save } = store;
  const cfg = (k) => env[k] || db.keys[k] || ''; // .env diutamakan, kemudian key yang diisi dalam Settings
  ebay ??= createEbay(cfg, store);
  shopee ??= createShopee(cfg, store);
  affiliate ??= createAffiliate(cfg);
  const isLive = () => env.PUBLISH_LIVE === 'ya' || db.settings.live === true;
  const password = env.APP_PASSWORD || '';
  const sessions = new Map();
  let fails = [];

  const id4 = (p) => p + crypto.randomBytes(4).toString('hex').toUpperCase();
  const maxTitle = (it) => (it.target === 'ebay' ? 80 : 120);
  const view = (it) => {
    const analysis = analyse(it, db.settings);
    return { ...it, analysis, advice: decide(it, analysis, db.settings), hash: listingHash(it, isLive()), stock: stockOf(db.ledger, it.id), missing: missing(it),
      words: popularWords(it.ebayResults.filter((r) => !r.demo && !r.manual).map((r) => r.title), it.listing.title) };
  };
  // Penerangan ikut butiran secara automatik, selagi kau belum ubah sendiri.
  const describe = (it, force) => {
    const l = it.listing;
    if (!force && l.description && l.description !== it.autoDescription) return;
    l.description = it.autoDescription = makeDescription(it, db.settings.listingNote);
  };
  const setSource = (it) => { const r = it.ebayResults; it.ebaySource = !r.length ? null : r.some((x) => x.demo) ? 'demo' : r.some((x) => !x.manual) ? 'live' : 'manual'; };
  const useOffer = (it, id) => { const o = it.shopeeOffers.find((x) => x.id === id); it.shopeeUsed = o?.id || null; it.shopeePrice = o?.priceRm ?? null; it.shopeeUrl = o?.url || it.shopeeUrl; };
  const find = (id) => db.items.find((i) => i.id === id) || (() => { throw new UserError('Product not found.', 404); })();

  function applyInput(it, b) {
    if ('name' in b) it.name = str(b.name, 200);
    if (!it.name) throw new UserError('Enter a product name first.');
    if ('target' in b) {
      if (!['ebay', 'shopee'].includes(b.target)) throw new UserError('Invalid platform.');
      if (it.target && it.target !== b.target) { it.listing.price = null; it.listing.categoryId = ''; it.category = null; it.categoryOptions = null; it.aspectDefs = null; } // mata wang & kategori berbeza
      it.target = b.target;
    }
    if (b.facts) for (const k of ['features', 'box']) if (k in b.facts) it.facts[k] = String(b.facts[k] ?? '').split('\n').map((x) => str(x.replace(/^\s*[•*-]\s*/, ''), 200)).filter(Boolean).slice(0, 20);
    for (const [k, label] of [['costRm', 'Product cost'], ['shippingRm', 'Shipping cost'], ['otherRm', 'Other costs']]) if (k in b) it[k] = num(b[k], label);
    if (b.listing) {
      const l = b.listing;
      const t = it.listing;
      if ('title' in l) t.title = str(l.title, 200);
      if ('description' in l) t.description = str(String(l.description ?? '').replace(/\r\n/g, '\n'), 4000);
      if ('price' in l) t.price = num(l.price, 'Selling price');
      if ('stock' in l) { t.stock = num(l.stock, 'Stock', { max: 99999 }); if (t.stock !== null && !Number.isInteger(t.stock)) throw new UserError('Stock must be a whole number.'); }
      if ('weightKg' in l) t.weightKg = num(l.weightKg, 'Weight', { max: 1000 });
      if (l.aspects && typeof l.aspects === 'object') t.aspects = Object.fromEntries(Object.entries(l.aspects).slice(0, 40).map(([k, v]) => [str(k, 40), str(v, 50)]).filter(([k, v]) => k && v && !['__proto__', 'constructor'].includes(k)));
      if ('categoryId' in l) { t.categoryId = str(l.categoryId, 20); if (t.categoryId && !/^\d+$/.test(t.categoryId)) throw new UserError('Category ID must be a number.'); }
      if ('images' in l) t.images = (Array.isArray(l.images) ? l.images : []).filter(Boolean).slice(0, 12).map((x) => (store.isImage(x) ? x : link(x, 'Image link')));
    }
    if (it.decision === 'proceed') describe(it);
  }

  // Apa yang masih kurang sebelum listing boleh diluluskan.
  function missing(it) {
    const l = it.listing; const max = maxTitle(it); const out = [];
    if (!l.title) out.push('Enter a listing title.');
    if (l.title.length > max) out.push(`Title is too long (maximum ${max} characters).`);
    if (!l.description) out.push('Enter a listing description.');
    if (!(l.price > 0)) out.push('Choose or enter a selling price.');
    if (!(l.stock >= 1)) out.push('Stock must be at least 1.');
    if (it.target === 'shopee' && !(l.weightKg > 0)) out.push('Enter the product weight for Shopee.');
    if (it.target === 'ebay') for (const d of it.aspectDefs || []) if (d.required && d.name !== 'Brand' && !l.aspects[d.name]) out.push(`Fill in "${d.name}". eBay requires it for this category.`);
    if (isLive() && !l.images.length) out.push('Add at least one image.');
    if (isLive() && it.ebaySource === 'demo') out.push('This product\'s eBay prices are sample data. Replace them with real prices first.');
    return out;
  }
  function checkListing(it) { const m = missing(it); if (m.length) throw new UserError(m[0]); }

  // Semasa tunggu eBay menjawab, listing mungkin dah mula dipublish. Jangan ubah lagi.
  const settle = (it) => { if (['publishing', 'published'].includes(it.status)) throw new UserError('This product is being published.', 409); };

  async function setCategory(it, q, id) {
    const options = q ? await ebay.categories(q) : it.categoryOptions || [];
    const pick = id ? options.find((c) => c.id === id) || { id, name: `Category ${id}`, path: '' } : options[0];
    if (!pick) throw new UserError('eBay found no category for that. Try simpler words.');
    const defs = await ebay.aspects(pick.id);
    settle(it);
    it.categoryOptions = options; it.aspectDefs = defs; it.category = pick; it.status = 'draft'; it.listing.categoryId = pick.id;
  }

  function newItem(b) {
    const it = { id: 'BH' + crypto.randomBytes(6).toString('hex').toUpperCase(), createdAt: new Date().toISOString(), status: 'draft', ebayResults: [], ebaySource: null,
      decision: null, facts: { features: [], box: [] }, autoDescription: '', shopeeOffers: [], shopeeUsed: null,
      shopeeUrl: '', shopeePrice: null, costRm: null, shippingRm: null, otherRm: null,
      listing: { title: '', description: '', price: null, stock: 1, weightKg: null, aspects: {}, categoryId: '', images: [] } };
    // Pautan Shopee boleh ditampal terus dalam kotak nama.
    let name = str(b.name, 2000); let url = link(b.shopeeUrl, 'Shopee link');
    if (/^https?:\/\//i.test(name)) {
      const u = link(name, 'Link');
      if (!/(^|\.)(shopee\.com\.my|shopee\.[a-z.]+|shp\.ee)$/.test(new URL(u).hostname)) throw new UserError('Type the product name, or paste a Shopee product link.');
      url ||= u; name = nameFromLink(u);
      if (!name) throw new UserError('That link doesn\'t contain the product name. Type the name first, then add the link under Shopee.');
    }
    applyInput(it, { target: 'shopee', ...b, name });
    it.shopeeUrl = url;
    const price = num(b.shopeePrice, 'Shopee price');
    if (price > 0) { it.shopeeOffers.push({ id: id4('S'), title: it.name, url: url || null, priceRm: price, manual: true }); useOffer(it, it.shopeeOffers[0].id); }
    it.listing.title ||= cutTitle(it.name, maxTitle(it));
    return it;
  }

  function addEntry(b) {
    const now = nowLocal();
    const type = b.type;
    if (!ENTRY_TYPES.includes(type)) throw new UserError('Choose what to record.');
    const at = str(b.at, 16) || now;
    if (!validAt(at)) throw new UserError('Date is not valid.');
    if (at > now) throw new UserError('Date can\'t be in the future.');
    const e = { id: 'TX' + crypto.randomBytes(6).toString('hex').toUpperCase(), type, at, note: str(b.note, 300) };
    let created = null;
    if (['sale', 'purchase', 'adjust'].includes(type)) {
      if (type === 'purchase' && !b.itemId && str(b.newName, 200)) created = newItem({ name: b.newName, target: 'ebay' });
      if (!created && !b.itemId) throw new UserError('Choose a product.');
      const it = created || find(b.itemId);
      e.itemId = it.id; e.itemName = it.name;
      e.qty = num(b.qty, 'Quantity', { min: type === 'adjust' ? -99999 : 1, max: 99999 });
      if (!Number.isInteger(e.qty) || e.qty === 0) throw new UserError('Quantity must be a whole number and not 0.');
      const left = stockOf(db.ledger, it.id).onHand;
      const change = type === 'sale' ? -e.qty : e.qty;
      if (left + change < 0) throw new UserError(`Only ${left} in stock for ${it.name}. Record the stock you bought first.`);
    }
    if (type !== 'adjust') {
      e.amountRm = num(b.amountRm, 'Amount');
      if (!(e.amountRm > 0)) throw new UserError('Enter an amount above RM0.');
    }
    if (type === 'sale') {
      if (!['shopee', 'ebay', 'other'].includes(b.channel)) throw new UserError('Choose where it was sold.');
      e.channel = b.channel;
      e.feeRm = num(b.feeRm, 'Fees') ?? 0;
      if (e.feeRm > e.amountRm) throw new UserError('Fees can\'t be higher than the sale amount.');
      e.receivedAt = b.received ? at : null;
    }
    if (created) db.items.unshift(created);
    db.ledger.push(e); save();
    return e;
  }

  async function readRaw(req, max) {
    let size = 0; const parts = [];
    for await (const c of req) { size += c.length; if (size > max) throw new UserError('Request is too large.', 413); parts.push(c); }
    return Buffer.concat(parts);
  }
  async function readBody(req) {
    const raw = await readRaw(req, 200000);
    try { return raw.length ? JSON.parse(raw.toString('utf8')) : {}; } catch { throw new UserError('Invalid data.'); }
  }

  const loggedIn = (req) => {
    if (!password) return true;
    const sid = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
    return Boolean(sid && sessions.get(sid) > Date.now());
  };

  async function api(req, res, url) {
    const m = req.method;
    const p = url.pathname;
    if (m !== 'GET' && req.headers['x-app'] !== 'banding-harga') throw new UserError('Request refused.', 403); // sekat laman lain daripada klik bagi pihak kau
    if (p === '/api/images' && m === 'POST') {
      if (!loggedIn(req)) throw new UserError('Log in first.', 401);
      const url = store.saveImage(await readRaw(req, 10e6));
      if (!url) throw new UserError('Use a JPG, PNG or WebP photo.');
      return { url };
    }
    const b = m === 'GET' ? {} : await readBody(req);

    if (p === '/api/login' && m === 'POST') {
      fails = fails.filter((t) => t > Date.now() - 15 * 60000);
      if (fails.length >= 10) throw new UserError('Too many attempts. Try again in 15 minutes.', 429);
      const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
      if (!password || !crypto.timingSafeEqual(h(b.password), h(password))) { fails.push(Date.now()); throw new UserError('Wrong password.', 401); }
      const sid = crypto.randomBytes(32).toString('hex');
      sessions.set(sid, Date.now() + 30 * 864e5);
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      res.setHeader('Set-Cookie', `sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secure}`);
      return { ok: true };
    }
    if (!loggedIn(req)) throw new UserError('Log in first.', 401);

    if (p === '/api/state' && m === 'GET') {
      return {
        report: report(db.ledger, ['week', 'month', 'year'].includes(url.searchParams.get('period')) ? url.searchParams.get('period') : 'today', nowLocal()),
        ledger: db.ledger.toSorted((a, b) => b.at.localeCompare(a.at)).slice(0, 200), ledgerCount: db.ledger.length,
        items: db.items.map(view), settings: db.settings, live: isLive(), liveFixed: env.PUBLISH_LIVE === 'ya', hasPassword: Boolean(password),
        keys: Object.fromEntries(Object.values(KEYS).flat().map((k) => [k, Boolean(cfg(k))])), affiliate: { hasKeys: affiliate.hasKeys },
        ebay: { hasKeys: ebay.hasKeys, canConnect: ebay.canConnect, connected: ebay.connected },
        shopee: { hasKeys: shopee.hasKeys, canConnect: shopee.canConnect, connected: shopee.connected },
      };
    }
    if (p === '/api/settings' && m === 'POST') {
      const next = { ...db.settings };
      for (const k of ['usdMyr', 'ebayFeePct', 'ebayFxPct', 'ebayFixedUsd', 'shopeeFeePct', 'shopeeFixedRm', 'marginMin', 'marginMax', 'lowStock']) {
        if (k in b) { const v = num(b[k], LABELS[k], { max: 100 }); if (v === null) throw new UserError('Fill in every setting.'); next[k] = v; }
      }
      if ('listingNote' in b) next.listingNote = String(b.listingNote ?? '').replace(/\r\n/g, '\n').trim().slice(0, 1500);
      if (!(next.usdMyr > 0)) throw new UserError('The USD rate must be above 0.');
      if (next.marginMin > next.marginMax) throw new UserError('Minimum margin can\'t be higher than the maximum.');
      if (next.usdMyr !== db.settings.usdMyr) next.usdMyrDate = null;
      db.settings = next; save();
      return { ok: true };
    }
    if (p === '/api/rate' && m === 'POST') {
      const r = await requestJson('Exchange rate', 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=MYR');
      if (!(r.rates?.MYR > 0)) throw new Error('Exchange rate: incomplete response');
      db.settings.usdMyr = r.rates.MYR; db.settings.usdMyrDate = r.date; save();
      return { ok: true };
    }
    const conn = /^\/api\/connect\/(ebay|shopee)$/.exec(p);
    if (conn) {
      const c = conn[1] === 'ebay' ? ebay : shopee;
      if (!c.canConnect) throw new UserError('API keys are incomplete in the .env file.');
      if (m === 'GET') return { url: c.connectUrl() };
      let params;
      try { params = new URL(str(b.url, 8000)).searchParams; } catch { throw new UserError('Paste the full URL from the address bar.'); }
      await c.finishConnect(params);
      return { ok: true };
    }
    const keys = /^\/api\/keys\/(ebay|affiliate)$/.exec(p);
    if (keys && m === 'POST') {
      const got = KEYS[keys[1]].map((k) => [k, str(b[k], 500)]).filter(([, v]) => v);
      if (!got.length) throw new UserError('Paste at least one key.');
      if (got.some(([, v]) => /\s/.test(v))) throw new UserError('Keys can\'t contain spaces.');
      Object.assign(db.keys, Object.fromEntries(got)); save();
      return { ok: true };
    }
    if (keys && m === 'DELETE') {
      for (const k of KEYS[keys[1]]) delete db.keys[k];
      if (keys[1] === 'ebay') { delete db.tokens.ebay; db.settings.live = false; }
      save(); return { ok: true };
    }
    if (p === '/api/live' && m === 'POST') {
      if (b.on === true && !ebay.connected && !shopee.connected) throw new UserError('Connect your eBay account first.');
      db.settings.live = b.on === true; save();
      return { ok: true };
    }
    if (p === '/api/ebay/setup') {
      if (!ebay.connected) throw new UserError('Connect your eBay account first.');
      if (m === 'GET') return ebay.setup();
      for (const k of ['payment', 'returns', 'fulfillment', 'location']) if (k in b) db.settings.ebay = { ...db.settings.ebay, [k]: str(b[k], 60) };
      save(); return { ok: true };
    }
    if (p === '/api/ebay/location' && m === 'POST') {
      if (!ebay.connected) throw new UserError('Connect your eBay account first.');
      const [city, state, postcode] = [str(b.city, 100), str(b.state, 100), str(b.postcode, 10)];
      if (!city || !state || !/^\d{5}$/.test(postcode)) throw new UserError('Enter the city, state and 5-digit postcode.');
      db.settings.ebay = { ...db.settings.ebay, location: await ebay.addLocation({ name: city, city, state, postcode }) }; save();
      return { ok: true };
    }
    if (p === '/api/items' && m === 'POST') {
      const it = newItem(b);
      db.items.unshift(it); save();
      return view(it);
    }

    if (p === '/api/ledger' && m === 'POST') return addEntry(b);
    const tx = /^\/api\/ledger\/(TX[0-9A-F]{12})(\/received)?$/.exec(p);
    if (tx) {
      const e = db.ledger.find((x) => x.id === tx[1]);
      if (!e) throw new UserError('Record not found.', 404);
      if (tx[2] && m === 'POST') {
        if (e.type !== 'sale' || e.receivedAt) throw new UserError('This payout is already received.', 409);
        e.receivedAt = nowLocal(); save();
        return e;
      }
      if (!tx[2] && m === 'DELETE') {
        const rest = db.ledger.filter((x) => x !== e);
        if (e.itemId && stockOf(rest, e.itemId).onHand < 0) throw new UserError('Deleting this would make stock negative. Delete the sales recorded after it first.', 409);
        db.ledger = rest; save();
        return { ok: true };
      }
    }

    const r = /^\/api\/items\/(BH[0-9A-F]{12})(?:\/(search|shopee|offers|use|category|describe|proceed|skip|submit|reject|approve)(?:\/([ES][0-9A-F]+))?)?$/.exec(p);
    if (!r) throw new UserError('Not found.', 404);
    const it = find(r[1]);
    const action = r[2]; const rowId = r[3];
    if (it.status === 'publishing') throw new UserError('This product is being published.', 409);

    if (!action && m === 'DELETE') {
      if (db.ledger.some((e) => e.itemId === it.id)) throw new UserError('This product has stock records, so it can\'t be deleted. Delete those records first.', 409);
      db.items.splice(db.items.indexOf(it), 1); save();
      store.dropImages(it.listing.images); return { ok: true };
    }
    if (it.status === 'published') throw new UserError('This product is already published. Edit it on the platform.', 409);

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
      settle(it);
      Object.assign(it, { ebayResults: [...it.ebayResults.filter((x) => x.manual), ...results.map((x) => ({ id: id4('E'), ...x }))], ebayQuery: q, ebayAt: new Date().toISOString(), status: 'draft', error: null });
      setSource(it); save();
      return view(it);
    }
    if (action === 'shopee' && m === 'POST') {
      if (!affiliate.hasKeys) throw new UserError('Add your Shopee Affiliate keys in Settings to search automatically.');
      const found = await affiliate.search(str(b.q || it.name, 200));
      settle(it);
      it.shopeeOffers = [...it.shopeeOffers.filter((x) => x.manual || x.id === it.shopeeUsed), ...found.map((x) => ({ id: id4('S'), ...x }))];
      it.status = 'draft'; save();
      return view(it);
    }
    if (action === 'offers' && m === 'POST') {
      const url = link(b.url, 'Link') || null; const price = num(b.price, 'Price');
      if (!(price > 0)) throw new UserError('Enter the price you saw.');
      const title = str(b.title, 200);
      if (b.on === 'ebay') {
        const ship = num(b.shipping, 'Shipping') ?? 0;
        it.ebayResults = [{ id: id4('E'), manual: true, title: title || 'Price you added', url, priceUsd: price, shippingUsd: ship, totalUsd: Math.round((price + ship) * 100) / 100 }, ...it.ebayResults.filter((x) => !x.demo)];
        setSource(it);
      } else {
        const o = { id: id4('S'), manual: true, title: title || (url && nameFromLink(url)) || 'Price you added', url, priceRm: price };
        it.shopeeOffers.unshift(o);
        if (!it.shopeeUsed) useOffer(it, o.id);
      }
      it.status = 'draft'; save();
      return view(it);
    }
    if (action === 'offers' && rowId && m === 'DELETE') {
      it.ebayResults = it.ebayResults.filter((x) => x.id !== rowId); setSource(it);
      it.shopeeOffers = it.shopeeOffers.filter((x) => x.id !== rowId);
      if (it.shopeeUsed === rowId) useOffer(it, null);
      it.status = 'draft'; save();
      return view(it);
    }
    if (action === 'use' && rowId && m === 'POST') { useOffer(it, rowId); it.status = 'draft'; save(); return view(it); }
    if (action === 'category' && m === 'POST') {
      if (!ebay.hasKeys) throw new UserError('Add your eBay keys in Settings to look up categories.');
      await setCategory(it, str(b.q, 200), str(b.id, 20)); it.status = 'draft'; describe(it); save();
      return view(it);
    }
    if (action === 'describe' && m === 'POST') { describe(it, true); it.status = 'draft'; save(); return view(it); }
    if (action === 'skip' && m === 'POST') { Object.assign(it, { decision: 'skipped', status: 'draft' }); save(); return view(it); }
    if (action === 'proceed' && m === 'POST') {
      // Teruskan = siapkan listing. Publish masih perlukan kelulusan di bawah.
      const a = analyse(it, db.settings); const l = it.listing;
      it.decision = 'proceed'; it.status = 'draft';
      l.title ||= cutTitle(it.name, maxTitle(it));
      if (!(l.price > 0) && a.recommended) l.price = a.recommended.price;
      describe(it); save();
      if (it.target === 'ebay' && ebay.hasKeys && !l.categoryId) {
        try { await setCategory(it, l.title); it.categoryError = null; } catch (e) { it.categoryError = e.message; }
        save();
      }
      return view(it);
    }
    if (action === 'submit' && m === 'POST') { checkListing(it); it.status = 'pending'; it.decision = 'proceed'; it.error = null; save(); return view(it); }
    if (action === 'reject' && m === 'POST') { it.status = 'draft'; save(); return view(it); }
    if (action === 'approve' && m === 'POST') {
      // Satu-satunya jalan ke publish: mesti menunggu kelulusan, dan sama dengan apa yang kau nampak.
      if (it.status !== 'pending') throw new UserError('This product hasn\'t been submitted for approval.', 409);
      if (b.hash !== listingHash(it, isLive())) throw new UserError('The listing changed since you opened it. Review it again.', 409);
      checkListing(it);
      it.approvedAt = new Date().toISOString();
      if (!isLive()) { it.status = 'simulated'; save(); return view(it); }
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
    throw new UserError('Not found.', 404);
  }

  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' https:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const json = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
    try {
      const url = new URL(req.url, 'http://x');
      const hostname = (req.headers.host || '').replace(/:\d+$/, '');
      if (!password && !LOCAL.has(hostname)) return json(403, { error: 'Set APP_PASSWORD in .env to open the app from outside this PC.' });
      if (req.method === 'GET' && store.isImage(url.pathname)) {
        if (!loggedIn(req)) return json(401, { error: 'Log in first.' });
        const img = store.readImage(url.pathname);
        if (!img) return json(404, { error: 'Image not found.' });
        res.writeHead(200, { 'Content-Type': img.type, 'Cache-Control': 'private, max-age=31536000, immutable' });
        return res.end(img.data);
      }
      if (url.pathname === '/api/export.csv' && req.method === 'GET') {
        if (!loggedIn(req)) return json(401, { error: 'Log in first.' });
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="price-compare-${nowLocal().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' });
        return res.end(toCsv(db.ledger));
      }
      if (url.pathname.startsWith('/api/')) return json(200, await api(req, res, url));
      const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : path.normalize(decodeURIComponent(url.pathname)));
      if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Not found'); }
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
  if (!LOCAL.has(host) && !process.env.APP_PASSWORD) { console.error('HOST is open to the network but APP_PASSWORD is empty. Set it in .env first.'); process.exit(1); }
  const url = `http://localhost:${port}`;
  // mula.bat guna --open: browser dibuka hanya bila server dah sedia, atau dah memang hidup.
  const open = () => { if (process.argv.includes('--open') && process.platform === 'win32') spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).unref(); };
  // Semak port dulu, sebelum data dibuka, supaya dua app tak tulis fail data yang sama.
  const probe = net.createServer();
  probe.on('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.log(`Port ${port} is already in use. If that is Price Compare, it is already running: ${url}`);
    open(); process.exitCode = 1;
  }).listen(port, host, () => probe.close(() => {
    createApp().listen(port, host, () => { console.log(`Price Compare: ${url}\nKeep this window open while you use the app.`); open(); });
  }));
}
