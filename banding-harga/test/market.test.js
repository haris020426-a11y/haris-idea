import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { createEbay } from '../lib/ebay.js';
import { openStore } from '../lib/store.js';
import { guessWeight } from '../lib/shipping.js';
import { CATS, closest, rankActive, shopWords, unitsIn } from '../lib/sold.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bh-'));
const row = (id, title, sold, x = {}) => ({ id, title, url: `https://www.ebay.com/itm/${id}`, img: null, priceUsd: 20, shippingUsd: 5, totalUsd: 25, sold, listed: null, ...x });

test('susunan: paling banyak terjual di atas, tiada jualan dibuang, purata sebulan perlukan umur listing', () => {
  const now = Date.parse('2026-12-28T00:00:00Z');
  const r = rankActive([row('1', 'a', 5), row('2', 'b', 0), row('3', 'c', 120, { listed: '2026-06-28T00:00:00Z' }), row('1', 'a', 9), row('4', 'd', 7, { listed: '2026-12-20T00:00:00Z' })], now);
  assert.deepEqual(r.map((x) => [x.id, x.sold, x.monthly]), [['3', 120, 20], ['1', 9, null], ['4', 7, null]]);
});

test('panggilan eBay: Malaysia sahaja, satu barang gagal tak rosakkan yang lain, had dicapai berhenti', async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); const seen = []; let bad = 404; let all = false;
  const sum = (n, country = 'MY', currency = 'USD') => ({ itemId: `v1|10000000000${n}|0`, legacyItemId: `10000000000${n}`, title: `Barang ${n}`, itemLocation: { country }, price: { value: '10.50', currency }, shippingOptions: [{ shippingCost: { value: '4.50' } }], image: { imageUrl: 'https://i.ebayimg.com/images/g/x/s-l225.jpg' } });
  globalThis.fetch = async (to) => {
    const u = new URL(to); seen.push(u);
    if (/token/.test(u.pathname)) return Response.json({ access_token: 'app', expires_in: 7200 });
    if (/item_summary/.test(u.pathname)) return Response.json({ itemSummaries: [sum(1), sum(2), sum(3, 'CN'), sum(4, 'MY', 'GBP'), sum(5)] });
    if (all || u.pathname.includes('100000000002')) return Response.json({ errors: [{ message: 'gagal' }] }, { status: bad });
    return Response.json({ estimatedAvailabilities: [{ estimatedSoldQuantity: 140 }], itemCreationDate: '2026-01-01T00:00:00Z' });
  };
  const e = createEbay((k) => (k === 'EBAY_ENV' ? '' : 'id'), openStore(tmp()));
  const r = await e.fromMalaysia({ q: 'batik', category: 6028 });
  assert.deepEqual(r.rows.map((x) => [x.id, x.sold, x.totalUsd]).sort(), [['100000000001', 140, 15], ['100000000005', 140, 15]]); assert.equal(r.missed, 1);
  const s = seen.find((u) => /item_summary/.test(u.pathname)).searchParams; assert.match(s.get('filter'), /itemLocationCountry:MY/); assert.equal(s.get('category_ids'), '6028'); assert.equal(s.get('q'), 'batik');
  seen.length = 0; const words = CATS.find((c) => c.id === 6028).words; const sent = () => seen.findLast((u) => /item_summary/.test(u.pathname)).searchParams.get('q');
  await e.fromMalaysia({ category: 6028, words }); assert.equal(sent(), words, 'alat ganti perlukan kata kunci'); assert.ok(words.length <= 100);
  await e.fromMalaysia({ q: 'batik', category: 6028, words }); assert.equal(sent(), 'batik'); await e.fromMalaysia({ category: 1 }); assert.equal(sent(), null);
  bad = 429; all = true; await assert.rejects(e.fromMalaysia({ q: 'batik' }), /gagal/);
});

test('app: tak simpan apa-apa sampai satu dipilih, kemudian listing siap tapi belum dipublish', async (t) => {
  let has = false; let calls = 0; let fail = false; let refuse = 0;
  const ebay = { get hasKeys() { return has; }, canConnect: false, connected: false, fromMalaysia: async ({ category }) => { calls++; if (refuse && category === refuse) throw Object.assign(new Error('perlu kata kunci'), { status: 400 }); if (fail) throw Object.assign(new Error('had harian'), { status: 429 }); const rows = [row(`20000000${category || 1000}`.padEnd(12, '0'), 'Cotton Batik Sarong Handmade', 30 + (category || 0) % 7), row('300000000000', 'Pewter Mug', 12)]; return { rows, checked: 2, missed: 0 }; } };
  const app = createApp({ env: {}, dataDir: tmp(), ebay }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); });
  const call = async (m, p, b) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method: m, headers: { 'X-App': 'banding-harga' }, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  assert.equal((await call('POST', '/market', { q: 'batik' })).status, 400); has = true;
  assert.equal((await call('POST', '/market', { category: 999 })).status, 400);
  const r = (await call('POST', '/market', { q: 'batik' })).body; assert.deepEqual(r.rows.map((x) => x.sold), [30, 12]);
  await call('POST', '/market', { q: 'Batik' }); assert.equal(calls, 1, 'hasil sejam diguna semula'); await call('POST', '/market', { q: 'batik', fresh: true }); assert.equal(calls, 2);
  assert.equal((await call('GET', '/state')).body.items.length, 0);
  assert.equal((await call('POST', '/market/use', { id: '1' })).status, 409);
  const it = (await call('POST', '/market/use', { id: r.rows[0].id, q: 'batik' })).body;
  assert.equal(it.fromSold.n, 30); assert.equal(it.status, 'draft'); assert.ok(it.listing.price > 0); assert.ok(it.listing.title); assert.ok(it.listing.description);
  assert.equal((await call('POST', '/market/use', { id: r.rows[0].id })).body.id, it.id); assert.equal((await call('GET', '/state')).body.items.length, 1);
  calls = 0; const all = (await call('POST', '/market', { all: true })).body; assert.equal(calls, CATS.length); assert.equal(all.name, 'All categories'); assert.equal(new Set(all.rows.map((x) => x.id)).size, all.rows.length);
  calls = 0; refuse = CATS[0].id; const part = await call('POST', '/market', { all: true, fresh: true }); assert.equal(part.status, 200); assert.equal(calls, CATS.length, 'kategori pertama gagal, yang lain diteruskan'); assert.ok(part.body.rows.length); refuse = 0;
  fail = true; const e = await call('POST', '/market', { q: 'lain' }); assert.ok(e.status >= 400); assert.match(JSON.stringify(e.body), /had harian/);
});

test('kata carian Shopee dan padanan: buang hiasan, tolak barang yang tak serupa', () => {
  assert.equal(shopWords('1 x MTG Commander Masters Collector Booster Box New Sealed 4 packs(60 Cards)/Box'), 'MTG Commander Masters Collector Booster Box 4 packs');
  assert.equal(shopWords('⚡FAST TRADE⚡ Pokémon TCG Pocket | Trade to ANY Trainer 2⭐ Card').startsWith('FAST TRADE Pokémon TCG Pocket'), true);
  assert.equal(unitsIn('8x Abbott Pro Sure Milk'), 8); assert.equal(unitsIn('4 Cans Ensure 800g'), 4);
  const kg = (name) => guessWeight({ name })?.kg; assert.ok(kg('8x Abbott Milk 380g Vanilla') > 3); assert.ok(kg('4 Cans Ensure 800g') > 3.2); assert.equal(kg('1 x Kopi 200g'), kg('Kopi 200g')); assert.equal(unitsIn('1 x Kopi'), 1); assert.equal(unitsIn('Honda Civic 4Door'), 1);
  assert.equal(shopWords('Hot Wheels 2027 NEW Case E Draguar Orange Color (Combined Shipping Available)'), 'Hot Wheels 2027 Case E Draguar Orange Color');
  const one = kg('The Apothecary Diaries Manga English'); assert.ok(one < 0.4); assert.ok(kg('The Apothecary Diaries Manga English (Vol.1-15) Full Set Comic Book Express Ship') > 2.5); assert.ok(kg('Jujutsu Kaisen Manga FULL SET Vol 0-30 English Version Comic Book') > 5); assert.ok(kg('Buku resepi') > one);
  const found = [{ title: 'Kabel USB', priceRm: 5 }, { title: 'Sakura Gelly Roll Glaze 12 Pens Set', priceRm: 60 }];
  assert.equal(closest('Sakura Gelly Roll Glaze Colour Set - 12 Pens', found).priceRm, 60); assert.equal(closest('Hot Wheels 2027 Draguar', found), null);
});

test('tarikh terjual dan harga Shopee dalam senarai: kira untung, bawa ke listing, tak simpan sebelum ditekan', async (t) => {
  const rows = [row('200000000001', 'Sakura Gelly Roll Glaze Colour Set 12 Pens 200g', 41, { totalUsd: 60 }), row('200000000002', '8x Susu Tepung 100g', 5)];
  const ebay = { hasKeys: true, canConnect: false, connected: false, fromMalaysia: async () => ({ rows: structuredClone(rows), checked: 2, missed: 0 }), categories: async () => [], aspects: async () => [] };
  let has = false; let looks = 0; const affiliate = { get hasKeys() { return has; }, search: async (q) => { looks++; return /Sakura/.test(q) ? [{ title: 'Sakura Gelly Roll Glaze Set 12 Pens', url: 'https://shopee.com.my/x', image: null, priceRm: 55 }] : []; } };
  const app = createApp({ env: {}, dataDir: tmp(), ebay, affiliate }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); });
  const call = async (p, b) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method: b ? 'POST' : 'GET', headers: { 'X-App': 'banding-harga' }, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  const list = async () => (await call('/market', { q: 'pen' })).body; let [a, b] = (await list()).rows;
  assert.equal(a.last, null); assert.equal(a.shopee, null); assert.ok(a.calc.most > 0 && a.calc.best < a.calc.most); assert.ok(a.calc.shipRm > 0); assert.equal(b.units, 8);
  // Tarikh: semakan dulu tak simpan; lebih 30 hari pun diterima; negara lain tidak.
  const d = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); const card = (n, id, from) => `@@ITM:${id}\nSold  ${d(n)}\n@@ITM:${id}\nPen set nombor ${id}\n$20.00\n+$5.00 shipping\nLocated in ${from}\n`;
  const text = card(50, '200000000001', 'Malaysia') + card(45, '200000000001', 'Malaysia') + card(3, '200000000002', 'China');
  const read = (await call('/sold/read', { text })).body; assert.deepEqual(Object.keys(read.dates), ['200000000001']); assert.equal((await list()).rows[0].last, null);
  assert.equal((await call('/sold', { text, datesOnly: true })).body.n, 1); assert.equal((await call('/sold', { text: 'kosong', datesOnly: true })).status, 400);
  [a, b] = (await list()).rows; assert.equal(a.last, read.dates['200000000001']); assert.equal(b.last, null); assert.equal((await call('/sold')).body.searches.length, 0);
  // Harga sendiri.
  assert.equal((await call('/market/price', { id: '200000000001', price: '0' })).status, 400); assert.equal((await call('/market/price', { id: 'x', price: 5 })).status, 409);
  const set = (await call('/market/price', { id: '200000000001', price: '40' })).body; assert.equal(set.shopee.priceRm, 40); assert.ok(set.calc.profitRm > 0); assert.ok(['go', 'thin'].includes(set.calc.level));
  assert.equal((await call('/market/price', { id: '200000000001', price: '900' })).body.calc.level, 'no'); assert.equal((await call('/market/price', { id: '200000000001', price: '' })).body.shopee, null);
  // Automatik.
  assert.equal((await call('/market/shopee', { id: '200000000001' })).status, 400); has = true; assert.equal((await list()).auto, true);
  const auto = (await call('/market/shopee', { id: '200000000001' })).body; assert.equal(auto.shopee.priceRm, 55); assert.equal(auto.shopee.auto, true); await call('/market/shopee', { id: '200000000001' }); assert.equal(looks, 1);
  const none = (await call('/market/shopee', { id: '200000000002' })).body; assert.equal(none.shopee, null); assert.equal(none.looked, true);
  assert.equal((await call('/state')).body.items.length, 0);
  const it = (await call('/market/use', { id: '200000000001', q: 'pen' })).body; assert.equal(it.shopeePrice, 55); assert.equal(it.shopeeOffers.length, 1); assert.equal(it.shopeeOffers[0].url, 'https://shopee.com.my/x'); assert.ok(it.analysis.ready); assert.equal(it.listing.price, it.analysis.recommended.price); assert.equal(it.status, 'draft');
});
