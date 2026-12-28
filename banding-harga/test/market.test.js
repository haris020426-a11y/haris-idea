import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { createEbay } from '../lib/ebay.js';
import { openStore } from '../lib/store.js';
import { CATS, rankActive } from '../lib/sold.js';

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
