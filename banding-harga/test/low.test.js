import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { averageUsd } from '../lib/pricing.js';
import { packs, searches, sellersOf, similar, sizes } from '../lib/rivals.js';
import { noteSold, saleInfo } from '../lib/sales.js';
import { sumsOf } from '../public/low.js';
import { ofRow, sortBy } from '../public/ui.js';

const row = (n, title, usd, sold = 50) => ({ id: String(300000000000 + n), ref: `v1|${300000000000 + n}|0`, title, url: `https://www.ebay.com/itm/${300000000000 + n}`, img: null, priceUsd: usd, shippingUsd: 0, totalUsd: usd, sold, listed: '2026-01-01T00:00:00Z' });
const ROWS = [row(1, 'Batik sarong cotton Malaysia 2m', 60, 90), row(4, 'Bamboo soap dish small', 14, 60)];
const near = (list) => async () => list.map(([title, usd], i) => ({ title, url: `https://www.ebay.com/itm/40000000000${i}?x=1`, image: null, priceUsd: usd, shippingUsd: 0, totalUsd: usd }));
async function start(t, { price = 25, rows = ROWS, db, ebay = {}, keys = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); if (db) fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(db)); const log = [];
  const app = createApp({ env: { PUBLISH_LIVE: 'ya' }, dataDir: dir, affiliate: { hasKeys: keys, search: async (q) => [{ title: q, url: null, image: null, priceRm: price }] }, ebay: { hasKeys: true, canConnect: true, connected: true, publish: async () => { log.push('publish'); }, categories: async () => [], aspects: async () => [], fromMalaysia: async ({ category }) => ({ rows: category === 6028 ? structuredClone(rows) : [], checked: 1, missed: 0 }), ...ebay } });
  await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const call = async (m, p, b) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method: m, headers: { 'X-App': 'banding-harga' }, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  const run = async () => { await call('POST', '/agent/run'); for (let i = 0; i < 300; i++) { const r = (await call('GET', '/agent')).body; if (!r.running) return r; await new Promise((x) => setTimeout(x, 20)); } throw new Error('lama sangat'); };
  return { call, run, log, low: async () => (await call('GET', '/agent/low')).body, items: async () => (await call('GET', '/state')).body.items };
}
const same = (r, d) => sumsOf(r, r.set || d.goal, d.rates);

test('barang yang tak lepas ROI disimpan, dan harganya ikut kau', async (t) => {
  const a = await start(t, { price: 60 }); await a.call('POST', '/agent', { maxCost: 70, minProfit: 90 }); const log = (await a.run()).runs[0]; assert.equal(log.made.length, 0);
  let d = await a.low(); assert.equal(d.rows.length, 2, 'tiada yang dibuang'); let r = d.rows.find((x) => x.id === ROWS[0].id); assert.equal(r.why, 'profit'); assert.equal(r.costRm, 60, 'harga Shopee yang dah dicari dikekalkan');
  assert.equal(same(r, d).price, 60, 'asalnya ikut harga eBay');
  for (const [way, value, k] of [['roi', 20, 'roiPct'], ['margin', 12, 'marginPct'], ['profit', 15, 'profitRm'], ['price', 66.5, 'price']]) {
    const s = await a.call('POST', '/agent/low/set', { id: r.id, way, value }); assert.equal(s.status, 200); const x = same(s.body.row, d); assert.ok(Math.abs(x[k] - value) < 0.1, `${way}: ${x[k]}`);
  }
  for (const bad of [{ way: 'margin', value: 89 }, { way: 'roi', value: -100 }, { way: 'price', value: 0 }, { way: 'lain', value: 1 }, { shipRm: -3 }]) assert.equal((await a.call('POST', '/agent/low/set', { id: r.id, ...bad })).status, 400, JSON.stringify(bad));
  await a.call('POST', '/agent/low/set', { id: r.id, way: 'roi', value: 18 }); r = (await a.low()).rows.find((x) => x.id === r.id); const want = same(r, d);
  await a.run(); assert.deepEqual((await a.low()).rows.find((x) => x.id === r.id).set, { way: 'roi', value: 18 }, 'AI tak ubah pilihan kau');
  const m = await a.call('POST', '/agent/low/make', { id: r.id }); assert.equal(m.status, 200, JSON.stringify(m.body)); const [it] = await a.items(); assert.equal(it.listing.price, want.price); assert.ok(Math.abs(it.analysis.chosen.profitRm - want.profitRm) < 0.02, 'server dan skrin sama'); assert.ok(Math.abs(it.analysis.chosen.roiPct - 18) < 0.1);
  assert.equal(it.status, 'draft'); assert.equal(a.log.length, 0, 'tak publish'); assert.equal((await a.low()).rows.length, 1); await a.run(); assert.equal((await a.items())[0].listing.price, want.price, 'harga kau kekal'); assert.equal((await a.items()).length, 1);
});

test('satu tetapan untuk semua, rugi perlu disahkan, dan buang', async (t) => {
  const a = await start(t, { price: 60 }); await a.call('POST', '/agent', { maxCost: 70, minProfit: 90 }); await a.run(); const [x, y] = [ROWS[0].id, ROWS[1].id]; await a.call('POST', '/agent/low/set', { id: y, price: 5 });
  await a.call('POST', '/agent/low/set', { id: x, way: 'price', value: 70 }); assert.equal((await a.call('POST', '/agent/low', { way: 'price', value: 5 })).status, 400);
  const d = (await a.call('POST', '/agent/low', { way: 'profit', value: 12 })).body; const of = (id) => d.rows.find((r) => r.id === id); assert.ok(Math.abs(same(of(y), d).profitRm - 12) < 0.05); assert.equal(same(of(x), d).price, 70, 'yang kau ubah sendiri kekal');
  await a.call('POST', '/agent/low/set', { id: y, way: 'price', value: 10 }); assert.match((await a.call('POST', '/agent/low/make', { id: y })).body.error, /lose RM/); assert.equal((await a.call('POST', '/agent/low/make', { id: y, loss: true })).status, 200); assert.equal((await a.items())[0].listing.price, 10);
  await a.call('POST', '/agent/low/remove', { id: x }); assert.equal((await a.low()).rows.length, 0); await a.run(); assert.equal((await a.low()).rows.length, 0, 'yang kau buang tak kembali'); assert.equal((await a.call('POST', '/agent/low/make', { id: x })).status, 404);
});

test('tanpa key Shopee: harga yang kau semak tak hilang, dan barang tak diminta dua kali', async (t) => {
  const a = await start(t, { keys: false }); await a.call('POST', '/agent', { maxCost: 70, minProfit: 90 }); const ask = (await a.run()).ask; assert.equal(ask.length, 1); let low = (await a.low()).rows; assert.equal(low.length, 1, 'barang murah tiada ruang untung'); assert.equal(low[0].costRm, null);
  assert.match((await a.call('POST', '/agent/low/make', { id: low[0].id })).body.error, /Shopee price first/);
  assert.equal((await a.call('POST', '/agent/price', { id: ask[0].id, price: 65 })).body.result.no, 'profit'); low = (await a.low()).rows; assert.equal(low.find((r) => r.id === ask[0].id).costRm, 65); assert.equal((await a.run()).ask.length, 0);
  const s = (await a.call('POST', '/agent/low/set', { id: ROWS[1].id, price: '4.50 5.50' })).body.row; assert.equal(s.costRm, 5); assert.equal(s.mine, true);
});

test('barang yang dah terbuang dulu dipulihkan dari eBay, sekali sahaja', async (t) => {
  const seen = { 300000000001: { day: '2026-12-29', why: 'profit' }, 300000000002: { day: '2026-12-29', why: 'rules' }, 300000000003: { day: '2026-12-29', why: 'dear' }, 300000000005: { day: '2026-12-29', why: 'cost' }, 300000000006: { day: '2026-12-29', why: 'skip' } }; const asked = [];
  const a = await start(t, { db: { items: [], agent: { on: false, minProfit: 30, minRoi: 35, seen }, shopeeSeen: { 300000000001: { priceRm: 44, at: '2026-12-29T00:00:00Z' } } }, ebay: { items: async (ids) => { asked.push(...ids); return ids.filter((i) => i !== '300000000005').map((i) => ({ ...row(0, i === '300000000003' ? 'Nike running shoes' : 'Batik sarong cotton Malaysia 2m', 60), id: i, url: `https://www.ebay.com/itm/${i}` })); } } });
  for (let i = 0; i < 100; i++) { const d = await a.low(); if (d.rows.length && !d.busy) break; await new Promise((r) => setTimeout(r, 20)); }
  const { rows } = await a.low(); assert.deepEqual(rows.map((r) => [r.id, r.costRm, r.why]), [['300000000001', 44, 'profit']], 'jenama berisiko dan listing yang dah tamat tak dibawa balik'); assert.deepEqual(asked.sort(), ['300000000001', '300000000003', '300000000005']); await a.low(); assert.equal(asked.length, 3);
});

test('harga listing baru ikut purata penjual lain, bukan pek lain atau harga pelik', async (t) => {
  assert.equal(averageUsd([10, 11, 12, 90]), 11); assert.equal(averageUsd([10, 20]), 10, 'dua harga yang jauh: ambil yang murah'); assert.equal(averageUsd([10, 12]), 11); assert.equal(averageUsd([]), null);
  assert.equal(packs('3Pcs Dumpling Mold'), '3'); assert.equal(packs('Soap x 3 bars'), '3'); assert.equal(packs('Viartril 1500mg 30 Sachets'), '30'); assert.equal(packs('1x Honda C50 25.4mm x 400mm'), ''); assert.equal(packs('Pack of 12 candles'), '12');
  assert.deepEqual(sizes('6X Geliga Muscular Balm 20g'), ['20g']); assert.deepEqual(sizes('Rice 1.5kg and 500 ml oil, 1L, 25.4mm, G-Shock'), ['1500g', '500ml', '1000ml']); assert.equal(similar('Geliga Muscular Balm 20g', await near([['Geliga Muscular Balm 40g', 65], ['Geliga Muscular Balm 20 g', 40], ['Geliga Muscular Balm', 41]])()).length, 2);
  const list = [['Batik sarong cotton Malaysia 2m', 66], ['Batik sarong cotton Malaysia 2m new', 69], ['3Pcs Batik sarong cotton Malaysia 2m', 120], ['Batik sarong cotton 2m Malaysia', 300], ['Steel lunch box', 9]]; const found = await near(list)(); assert.equal(similar('Batik sarong cotton Malaysia 2m', found).length, 3); assert.equal(similar('Batik sarong cotton Malaysia 2m', found, new Set(['400000000000'])).length, 2);
  const a = await start(t, { rows: [ROWS[0]], ebay: { search: near(list) } }); await a.run(); const [it] = await a.items(); assert.equal(it.listing.price, 65, '(60 + 66 + 69) / 3'); assert.equal(it.analysis.market, 65); assert.equal(it.ebayResults[0].url, ROWS[0].url, 'listing asal kekal pertama');
  const b = await start(t, { rows: [ROWS[0]], price: 27, ebay: { search: near([['Batik sarong cotton Malaysia 2m', 20], ['Batik sarong cotton Malaysia 2m', 22], ['Batik sarong cotton Malaysia 2m', 24]]) } }); await b.run(); assert.equal((await b.items()).length, 0, 'purata terlalu rendah'); const r = (await b.low()).rows[0]; assert.equal(r.avg, 22); assert.equal(r.sellers, 4); assert.equal(sumsOf(r, { way: 'market', value: 0 }, (await b.low()).rates).price, 22);
});

test('draf lama yang belum live dibanding semula, dan harga yang kau taip tak disentuh', async (t) => {
  let list = []; const a = await start(t, { rows: [ROWS[0], row(7, 'Wau bulan mini Kelantan', 55)], ebay: { search: async (q) => (list.length ? near(/Wau/.test(q) ? [['Wau bulan mini Kelantan', 75]] : list)() : []) } }); await a.run(); let items = await a.items(); assert.equal(items.length, 2); const wau = items.find((i) => /Wau/.test(i.name)); const batik = items.find((i) => i !== wau); assert.equal(batik.listing.price, 60);
  await a.call('PATCH', `/items/${wau.id}`, { listing: { price: 58 } }); list = [['Batik sarong cotton Malaysia 2m', 70]]; await a.run(); assert.equal((await a.items()).find((i) => i.id === batik.id).listing.price, 60, 'dibanding seminggu sekali');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 8 * 864e5 }); await a.run(); items = await a.items(); assert.equal(items.find((i) => i.id === batik.id).listing.price, 65); assert.equal(items.find((i) => i.id === wau.id).listing.price, 58);
});

test('carian penjual lain: lima perkataan utama bila tajuk penuh tak jumpa', async () => {
  const T = 'Handle Switch Left & Right Pair Fits Honda Cub Passport C50 C65 C70 C90 OEM Part'; assert.deepEqual(searches(T), ['Handle Switch Left Right Pair Fits Honda Cub', 'Handle Switch Left Right Honda']); assert.deepEqual(searches('Batik sarong'), ['Batik sarong']);
  const asked = []; const list = await near([['Handle Switch LH RH Pair Fits Honda Cub Passport C50 C65 C70 C90 OEM Part', 48], ['Steel lunch box', 9]])(); const got = await sellersOf(async (q) => { asked.push(q); return asked.length === 1 ? [] : list; }, T, new Set()); assert.equal(asked.length, 2); assert.deepEqual([got.rows.length, got.found], [1, 2]);
  await assert.rejects(sellersOf(async () => { throw new Error('had'); }, T, new Set()), /had/);
});

test('eBay tak menjawab: harga draf lama tak berubah, sebabnya ditunjuk, dan dicuba semula', async (t) => {
  let down = true; const title = 'Batik sarong cotton Malaysia 2m'; const db = { items: [{ id: 'BH000000000010', name: title, target: 'ebay', status: 'draft', decision: 'proceed', createdAt: '2026-12-29T00:00:00Z', costRm: 25, shippingRm: 40, otherRm: null, packedKg: 0.3, shopeePrice: null, shopeeOffers: [], shopeeUrl: '', ebayResults: [{ id: 'E1', title, url: ROWS[0].url, image: null, priceUsd: 60, shippingUsd: 0, totalUsd: 60 }], ebaySource: null, facts: { features: [], box: [] }, fromSold: { live: true }, agent: { at: '2026-12-29T00:00:00Z' }, autoPrice: 40, listing: { title, price: 40, stock: 2, images: [], description: '', aspects: {}, categoryId: '' } }], agent: { on: false, minProfit: 30, minRoi: 35, seen: {}, ask: [], runs: [] } };
  const a = await start(t, { db, ebay: { search: async (q) => { if (down) throw Object.assign(new Error('Too many requests'), { status: 429 }); return near([['Batik sarong cotton Malaysia 2m', 70]])(q); } } });
  const wait = async (ok) => { for (let i = 0; i < 100; i++) { const c = (await a.call('GET', '/agent')).body.compared; if (c && ok(c)) return c; await new Promise((r) => setTimeout(r, 20)); } throw new Error('tak dibanding'); };
  const c = await wait(() => true); assert.match(c.error, /Too many/); assert.equal(c.checked, 0); const [x] = await a.items(); assert.equal(x.listing.price, 42, 'tak dinaikkan ke harga listing asal'); down = false;
  await a.call('GET', '/state'); assert.equal((await a.items())[0].listing.price, 42, 'tak dicuba terus menerus'); t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 61 * 60000 }); const d = await wait((v) => v.checked); assert.deepEqual([d.checked, d.matched, d.error], [1, 1, null]); assert.equal((await a.items())[0].listing.price, 65);
});

test('jualan terbaru: dikira 7 dan 30 hari, boleh disusun, dan sejarah barang kau tak dibuang', () => {
  const D = (d) => `2026-12-${String(d).padStart(2, '0')}T02:00:00.000Z`; const log = {}; for (const [d, n] of [[1, 10], [5, 14], [20, 15], [24, 18]]) noteSold(log, [{ id: '1', sold: n }], D(d)); noteSold(log, [{ id: '2', sold: 900 }], D(1)); noteSold(log, [{ id: '2', sold: 906 }], D(6)); noteSold(log, [{ id: '3', sold: 5 }], D(24));
  const sale = (id, dates) => saleInfo([id], { log, dates }, '2026-12-25'); assert.deepEqual(sale('1').recent, { week: 4, month: 8 }); assert.deepEqual(sale('2').recent, { week: 0, month: 6 }); assert.deepEqual(sale('1', { 1: '2026-12-24' }).recent, { week: 4, month: 8 }, 'jualan yang sama tak dikira dua kali');
  const rows = ['3', '2', '1', '9'].map((id) => ({ id, sold: 1, sale: sale(id), push: { days: sale(id).last?.days ?? null, score: 0 } })); const order = (k) => sortBy(rows, k, ofRow).map((r) => r.id).join(''); assert.equal(order('recent'), '1239'); assert.equal(order('last'), '1239');
  const many = Array.from({ length: 4100 }, (_, i) => ({ id: 'x' + i, sold: 1 })); noteSold(log, many, D(26), new Set(['1'])); assert.equal(Object.keys(log).length, 4000); assert.equal(log[1].up.length, 3, 'sejarah kekal'); assert.equal(log[2], undefined);
});
