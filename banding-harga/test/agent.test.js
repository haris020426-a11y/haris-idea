import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { checkKind } from '../lib/safety.js';

const row = (n, title, usd, sold = 50) => ({ id: String(300000000000 + n), title, url: `https://www.ebay.com/itm/${300000000000 + n}`, img: null, priceUsd: usd, shippingUsd: 0, totalUsd: usd, sold, listed: null });
const ROWS = [row(1, 'Batik sarong cotton Malaysia 2m', 60, 90), row(2, 'Steel lunch box 1.4L three tier', 60, 80), row(3, 'Nike running shoes', 90, 70), row(4, 'Bamboo soap dish small', 6, 60), row(5, 'Wau bulan mini Kelantan', 55, 40)];
async function start(t, opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); let sent = 0;
  const ebay = { hasKeys: true, canConnect: true, connected: true, publish: async () => { sent++; }, categories: async () => [], aspects: async () => [], fromMalaysia: async ({ category }) => ({ rows: category === 6028 ? structuredClone(ROWS) : [], checked: category === 6028 ? 5 : 0, missed: 0 }), ...opts.ebay };
  const app = createApp({ env: { PUBLISH_LIVE: 'ya' }, dataDir, ...opts, ebay });
  await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const root = `http://127.0.0.1:${app.address().port}`;
  const call = async (m, p, b) => { const r = await fetch(root + '/api' + p, { method: m, headers: { 'X-App': 'banding-harga' }, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  const done = async () => { for (let i = 0; i < 100; i++) { const r = (await call('GET', '/agent')).body; if (!r.running) return r; await new Promise((x) => setTimeout(x, 20)); } throw new Error('lama sangat'); };
  return { call, root, dataDir, done, sent: () => sent, items: async () => (await call('GET', '/state')).body.items };
}
const shop = (price, n = {}) => ({ hasKeys: true, search: async (q) => (n.q?.push(q), [{ title: q, url: 'https://shopee.com.my/x', image: null, priceRm: price }]) });

test('AI harian: draf dengan untung RM30 ke atas, tak pernah publish', async (t) => {
  const a = await start(t, { affiliate: shop(25) }); assert.equal((await a.call('GET', '/agent')).body.on, false);
  await a.call('POST', '/agent/run'); const r = await a.done(); const log = r.runs[0];
  assert.equal(log.error, undefined); assert.equal(log.made.length, 3, 'berat yang tak tertulis dianggar, bukan ditanya'); assert.equal(log.skipped.rules, 1, 'jenama dilangkau'); assert.equal(log.skipped.profit, 1);
  const items = await a.items(); assert.equal(items.length, 3);
  for (const it of items) {
    assert.ok(it.analysis.chosen.profitRm >= 30 && it.analysis.chosen.roiPct >= 35); assert.equal(it.listing.price, it.analysis.market, 'ikut harga penjual lain'); assert.equal(it.analysis.postRm, 10); assert.equal(it.status, 'draft'); assert.equal(it.listing.images.length, 0); assert.ok(it.unsaid.length, 'janji hanya kau boleh tanda');
    assert.equal((await a.call('POST', `/items/${it.id}/submit`)).status, 400);
  }
  assert.equal(a.sent(), 0);
  assert.equal(r.ask.length, 0); assert.ok(items.every((x) => x.packedKg === null && x.analysis.ship.kg > 0 && !x.missing.some((m) => /weight/.test(m))), 'anggaran dipakai, tapi tak disimpan sebagai berat yang kau timbang');
  await a.call('POST', '/agent/run'); assert.equal((await a.done()).runs[0].made.length, 0, 'tiada salinan kedua');
});

test('AI harian: RM30 atau lebih ditolak, dan untung ikut peraturan kau', async (t) => {
  const a = await start(t, { affiliate: shop(30) }); await a.call('POST', '/agent/run'); const r = await a.done(); assert.equal(r.runs[0].made.length, 0); assert.equal(r.runs[0].skipped.cost, 3);
  const b = await start(t, { affiliate: shop(25) }); await b.call('POST', '/agent', { minProfit: 300, minRoi: 35 }); await b.call('POST', '/agent/run'); assert.equal((await b.done()).runs[0].made.length, 0);
  assert.equal((await b.call('POST', '/agent', { minProfit: 0 })).status, 400); assert.equal((await b.call('POST', '/agent', { minRoi: 0 })).status, 400); assert.equal((await b.call('POST', '/agent', { perDay: 2.5 })).status, 400); assert.equal((await b.call('POST', '/agent', { hour: '' })).status, 400);
});

test('tanpa key Shopee: barang disenaraikan, dan harga yang kau taip terus jadi draf atau ditolak', async (t) => {
  const a = await start(t, { affiliate: { hasKeys: false } }); await a.call('POST', '/agent/run'); const r = await a.done(); assert.equal(r.runs[0].made.length, 0); assert.equal(r.ask.length, 3);
  const [one, two, three] = r.ask; assert.ok(one.limit > 0 && one.limit <= 30);
  assert.ok(r.ask.every((x) => x.limit > 0 && x.kg > 0)); assert.equal((await a.call('POST', '/agent/price', { id: one.id, price: 5, kg: -1 })).status, 400);
  const ok = (await a.call('POST', '/agent/price', { id: one.id, price: one.limit - 0.5 })).body; assert.ok(ok.result.made); assert.ok((await a.items())[0].analysis.chosen.profitRm >= 30); assert.equal((await a.items())[0].packedKg, null);
  assert.equal((await a.call('POST', '/agent/price', { id: two.id, price: 45 })).body.result.no, 'cost'); assert.equal((await a.call('POST', '/agent/skip', { id: three.id })).body.ask.length, 0);
});

test('barang kesihatan dibenarkan dengan amaran; ubat preskripsi, produk seks dan jenama tetap dilangkau', async (t) => {
  const list = [row(11, 'Paracetamol 500mg tablets 20 pack', 40), row(12, 'Acustop cataplasma plaster 6 pcs', 40), row(13, 'Leech oil men enlargement 3 bottles', 40), row(14, 'Nike running shoes', 40), row(15, 'Kopi tongkat 200g', 40), row(16, '4⭐ S19 Steeped', 40)]; let rows = list;
  const a = await start(t, { affiliate: { hasKeys: false }, ebay: { fromMalaysia: async ({ category }) => ({ rows: category === 6028 ? structuredClone(rows) : [], checked: 1, missed: 0 }) } });
  await a.call('POST', '/agent/run'); const r = await a.done(); assert.deepEqual(r.ask.map((x) => x.title), [list[0].title]); assert.equal(r.runs[0].skipped.rules, 5);
  const made = (await a.call('POST', '/agent/price', { id: r.ask[0].id, price: 6, kg: 0.1 })).body; assert.ok(made.result.made); const it = (await a.items())[0];
  assert.equal(it.status, 'draft'); assert.ok(it.safety.care.some((x) => x.policy === 'drugs' || /Health products/.test(x.text)), 'amaran kekal pada draf'); assert.equal(a.sent(), 0);
  // Barang yang Orange Connex tak bawa tetap dipilih. Ia cuma ditanda, dan tak pernah menghalang.
  assert.equal(r.ask[0].carrier, 'no'); assert.equal(it.safety.care.find((x) => x.policy === 'carrier').level, 'no'); assert.ok(!it.missing.some((m) => /Orange Connex|carrier/i.test(m)), 'amaran tak menghalang');
});
test('barang yang terlalu mahal ditimbang semula sebaik had dinaikkan, tak perlu tunggu seminggu', async (t) => {
  const a = await start(t, { affiliate: { hasKeys: false }, ebay: { fromMalaysia: async ({ category }) => ({ rows: category === 6028 ? [row(21, 'Steel lunch box 1.4L three tier', 70)] : [], checked: 1, missed: 0 }) } });
  await a.call('POST', '/agent/run'); let r = await a.done(); assert.equal(r.runs[0].skipped.dear, 1); assert.equal(r.ask.length, 0);
  await a.call('POST', '/agent', { maxCost: 70 }); await a.call('POST', '/agent/run'); r = await a.done(); assert.equal(r.ask.length, 1);
});
test('had harga Shopee dalam senarai ikut peraturan terbaru, bukan masa barang mula masuk', async (t) => {
  const a = await start(t, { affiliate: { hasKeys: false } }); await a.call('POST', '/agent/run'); const before = (await a.done()).ask; const of = (list, id) => list.find((r) => r.id === id)?.limit;
  const [one] = before.filter((r) => r.limit === 30); assert.ok(one, 'dihadkan pada RM30');
  const up = (await a.call('POST', '/agent', { maxCost: 70 })).body.ask; assert.ok(of(up, one.id) > 30 && of(up, one.id) <= 70); assert.equal(up.filter((r) => r.limit === null).length, before.filter((r) => r.limit === null).length, 'berat tak diketahui kekal begitu');
  const price = of(up, one.id) - 0.5; assert.ok((await a.call('POST', '/agent/price', { id: one.id, price })).body.result.made, 'harga yang ditunjuk memang lulus');
  assert.equal((await a.call('POST', '/agent', { minProfit: 1000, minRoi: 1000 })).body.ask.filter((r) => r.limit !== null && r.limit < 1).length, 0);
});

test('bila key Shopee dimasukkan, barang yang dah menunggu dicari dulu walaupun eBay tak tunjuk lagi', async (t) => {
  let has = false; let rows = ROWS; let found = (q) => [{ title: q, url: null, image: null, priceRm: 25 }]; const asked = [];
  const affiliate = { get hasKeys() { return has; }, search: async (q) => { asked.push(q); return found(q); } };
  const ebay = { fromMalaysia: async ({ category }) => ({ rows: category === 6028 ? structuredClone(rows) : [], checked: 1, missed: 0 }) };
  const run = async (a) => { await a.call('POST', '/agent/run'); return a.done(); };
  const a = await start(t, { affiliate, ebay }); assert.equal((await run(a)).ask.length, 3); assert.equal(asked.length, 0);
  has = true; rows = []; let r = await run(a); assert.equal(r.runs[0].made.length, 3); assert.equal(asked.length, 3, 'sekali setiap barang');
  assert.equal(r.ask.length, 0); assert.equal(a.sent(), 0);
  // terlalu mahal di Shopee: keluar dari senarai. Tak jumpa: kekal, dan tak dicari lagi setiap hari
  for (const [price, left, why] of [[45, 0, 'cost'], [null, 3, 'match']]) {
    has = false; rows = ROWS; asked.length = 0; const b = await start(t, { affiliate, ebay }); await run(b);
    has = true; found = (q) => (price ? [{ title: q, url: null, image: null, priceRm: price }] : []); r = await run(b);
    assert.equal(r.runs[0].skipped[why], 3); assert.equal(r.ask.length, left); assert.equal(asked.length, 3); await run(b); assert.equal(asked.length, 3);
  }
});

test('Claude tolak padanan yang salah, dan bilangan barang dikira dalam kos', async (t) => {
  const reader = { hasKey: true, match: async (rows) => rows.map((x) => ({ id: x.id, same: /Batik/.test(x.title), offer: 0, pieces: 2, title: 'Batik Sarong Cotton 2m Malaysia' })) };
  const a = await start(t, { affiliate: shop(12), reader }); await a.call('POST', '/agent/run'); const r = await a.done(); assert.equal(r.runs[0].made.length, 1); assert.equal(r.runs[0].skipped.match, 2);
  const [it] = await a.items(); assert.equal(it.costRm, 24); assert.equal(it.listing.title, 'Batik Sarong Cotton 2m Malaysia'); assert.ok(it.analysis.chosen.profitRm >= 30);
});

test('jalan sekali sehari bila dikejutkan, dan hanya bila dihidupkan', async (t) => {
  let looks = 0; const a = await start(t, { affiliate: shop(25), ebay: { fromMalaysia: async () => { looks++; return { rows: [], checked: 1, missed: 0 }; } } });
  const wake = async () => { const r = await fetch(a.root + '/agent/wake'); return [r.status, await r.json()]; };
  assert.deepEqual(await wake(), [200, { ok: true }]); assert.equal(looks, 0);
  await a.call('POST', '/agent', { on: true, hour: 0 }); await wake(); await a.done(); const n = looks; assert.ok(n > 0); await wake(); assert.equal(looks, n); assert.equal((await a.call('GET', '/agent')).body.ranToday, true);
});

test('eBay gagal: direkod, dan tak diulang bertubi-tubi', async (t) => {
  let n = 0; const a = await start(t, { affiliate: shop(25), ebay: { fromMalaysia: async () => { n++; throw Object.assign(new Error('eBay search: had dicapai'), { status: 429 }); } } });
  await a.call('POST', '/agent', { on: true, hour: 0 }); const r = await a.done(); assert.match(r.runs[0]?.error || (await fetch(a.root + '/agent/wake'), (await a.done()).runs[0].error), /had dicapai/); const was = n; await fetch(a.root + '/agent/wake'); assert.equal(n, was);
});

test('harga automatik ikut untung bila kos berubah, harga yang kau taip kekal', async (t) => {
  const a = await start(t, { affiliate: shop(20) }); await a.call('POST', '/agent/run'); await a.done(); const [x, y] = await a.items();
  await a.call('PATCH', `/items/${y.id}`, { listing: { price: 33 } });
  await a.call('PATCH', `/items/${x.id}`, { packedKg: 2.5 }); const now = (await a.items()).find((i) => i.id === x.id); assert.ok(now.analysis.chosen.roiPct >= 35, 'kos naik: harga naik ke had ROI'); assert.ok(now.listing.price > x.listing.price);
  const set = await a.call('POST', '/settings', { usdMyr: 2.4 }); assert.equal(set.status, 200, JSON.stringify(set.body)); await a.call('POST', '/agent/run'); const r = await a.done(); assert.ok(r.runs[0].repriced >= 1, JSON.stringify([r.runs, (await a.items()).map((i) => [i.autoPrice, i.listing.price, i.decision, i.status, i.analysis.verdict])]));
  const last = await a.items(); assert.ok(last.find((i) => i.id === x.id).analysis.chosen.profitRm >= 30); assert.equal(last.find((i) => i.id === y.id).listing.price, 33);
});

test('harga purata Shopee dan butiran listing terisi sendiri, dengan dan tanpa key', async (t) => {
  const defs = [{ name: 'Material', required: true, only: false, values: ['Cotton'] }, { name: 'Brand', required: true, only: false, values: [] }, { name: 'Color', required: false, only: true, values: ['Blue'] }, { name: 'Country of Origin', required: false, only: false, values: [] }, { name: 'UPC', required: false, only: false, values: [] }];
  const refs = []; const ebay = { categories: async () => [{ id: '99', name: 'Sarong', path: '' }], aspects: async () => defs,
    fromMalaysia: async ({ category }) => ({ rows: category === 6028 ? [{ ...structuredClone(ROWS[0]), ref: 'v1|300000000001|7' }] : [], checked: 1, missed: 0 }),
    specs: async (ref) => { refs.push(ref); return [{ name: 'material', value: 'cotton' }, { name: 'Brand', value: 'KedaiOrang' }, { name: 'Color', value: 'Tartan' }, { name: 'Country of Origin', value: 'Malaysia' }, { name: 'UPC', value: '123' }]; } };
  const near = (q) => [[q, 18], [`${q} kain`, 20], [`${q} viral`, 22], [`${q} premium`, 60]].map(([title, priceRm]) => ({ title, url: 'https://shopee.com.my/x', image: null, priceRm }));
  const check = (it) => {
    assert.equal(it.shopeePrice, 20); assert.equal(it.shopeeOffers[0].from.length, 3); assert.equal(it.shopeeOffers[0].left, 1);
    assert.deepEqual(it.listing.aspects, { Material: 'Cotton' }, 'jenama penjual lain, negara asal dan nombor siri tak disalin'); assert.deepEqual(it.specsUsed, ['Material']); assert.match(it.listing.description, /Material: Cotton/);
    assert.equal(it.listing.images.length, 0); assert.equal(it.status, 'draft'); assert.ok(it.analysis.chosen.profitRm >= 30);
  };
  const a = await start(t, { ebay, affiliate: { hasKeys: true, search: async (q) => near(q) } }); await a.call('POST', '/agent/run'); await a.done(); check((await a.items())[0]); assert.deepEqual(refs, ['v1|300000000001|7']);
  const b = await start(t, { ebay, affiliate: { hasKeys: false } }); await b.call('POST', '/agent/run'); const { ask } = await b.done(); assert.equal(ask.length, 1);
  const text = near(ask[0].title).map((x) => `${x.title}\nRM\n${x.priceRm}.00\n4.9\n50 sold\nFind Similar`).join('\n');
  assert.match((await b.call('POST', '/agent/price', { id: ask[0].id, text: 'kosong' })).body.error, /No Shopee prices/);
  const r = (await b.call('POST', '/agent/price', { id: ask[0].id, text })).body.result; assert.ok(r.made); assert.equal(r.priceRm, 20); assert.equal(r.from.length, 3); check((await b.items())[0]);
  // halaman produk: beberapa harga ditaip terus jadi purata, dan harga dikira semula
  const id = r.made; const x = (await b.call('POST', `/items/${id}/offers`, { on: 'shopee', price: '10 11 12' })).body; assert.equal(x.shopeePrice, 11); assert.equal(x.shopeeOffers[0].title, 'Average of 3 Shopee prices');
  assert.equal((await b.call('POST', `/items/${id}/recheck`, { price: '15' })).body.shopeePrice, 15); assert.equal(b.sent() + a.sent(), 0);
});

test('kondom: amaran peranti perubatan, dan AI tak pilih sendiri', () => {
  assert.equal(checkKind('Durex Close Fit Condoms 12').care[0].policy, 'medical'); assert.equal(checkKind('Batik sarong cotton').care.length, 0);
});

test('peraturan ROI lama ditukar sekali, dan barang yang ditolak kerananya ditimbang semula', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); const at = new Date().toISOString();
  fs.writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify({ items: [], agent: { on: false, hour: 7, maxCost: 70, minRoi: 50, perDay: 100, ask: [], runs: [], lastDay: null, seen: { 1: { at, why: 'roi' }, 2: { at, why: 'skip' } } } }));
  const a = await start(t, { dataDir }); const r = (await a.call('GET', '/agent')).body;
  assert.equal(r.minProfit, 30); assert.equal(r.aimProfit, undefined); assert.equal(r.maxCost, 70); assert.equal(r.minRoi, 35); assert.equal(r.postRm, 10);
});
