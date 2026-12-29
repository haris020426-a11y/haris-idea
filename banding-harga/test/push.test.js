import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { DEFAULT_SETTINGS, analyse, profitCheck } from '../lib/pricing.js';
import { noteSold, pushRank, saleInfo } from '../lib/sales.js';
import { sortBy } from '../public/ui.js';

const SET = { ...DEFAULT_SETTINGS, ebayFeePct: 15, ebayFxPct: 0, ebayFixedUsd: 0.3, usdMyr: 4.2, marginMin: 30, promoPct: 0, usDutyPct: null };
const item = (o = {}) => ({ target: 'ebay', name: '', facts: { features: [], box: [] }, listing: { title: '', price: null, aspects: {} }, ebayResults: o.market ? [{ totalUsd: o.market }] : [], shopeePrice: null, costRm: o.cost ?? 18, packedKg: null, shippingRm: o.ship ?? 28, otherRm: 0 });
const check = (price, o) => { const a = analyse(item(o), SET); return profitCheck(price, a, 'ebay', SET); };

test('untung rugi: sama dengan kalkulator dalam buku kau', () => {
  const usd = 19; const c = check(usd, { market: 24 }); const k = 0.85; const rev = (usd * k - 0.3) * 4.2; const tot = 46; const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 0.02, `${what}: ${a} lawan ${b}`);
  near(c.receivedRm, rev, 'diterima'); near(c.spentRm, tot, 'dibelanja'); near(c.profitRm, rev - tot, 'untung'); near(c.keepPct, ((rev - tot) / rev) * 100, 'margin'); near(c.roiPct, ((rev - tot) / tot) * 100, 'ROI');
  near(c.breakEven, (tot / 4.2 + 0.3) / k, 'pulang modal'); near(c.goalPrice, (tot / 0.7 / 4.2 + 0.3) / k, 'harga sasaran'); near(c.marketPct, (19 / 24 - 1) * 100, 'lawan pasaran');
});
test('untung rugi: rugi, nipis dan terlalu mahal ditolak', () => {
  const lose = check(12, { market: 24 }); assert.equal(lose.level, 'stop'); assert.equal(lose.pass, false); assert.match(lose.notes[0].text, /You lose RM/);
  const thin = check(14, { market: 24 }); assert.ok(thin.keepPct > 0 && thin.keepPct < 10); assert.equal(thin.pass, false);
  assert.equal(check(24, { market: 21 }).pass, false, '14% atas pasaran'); assert.match(check(30, { market: 21 }).notes.map((n) => n.text).join(), /very unlikely/);
  assert.match(check(20, { market: 13 }).notes.map((n) => n.text).join(), /Break-even is above/); assert.equal(check(24, { market: 24 }).level, 'ok'); assert.equal(check(24, {}).pass, true);
  assert.equal(check(0, {}), null);
});

const D = (d, h = '02:00') => `2026-12-${String(d).padStart(2, '0')}T${h}:00.000Z`;
test('tarikh terakhir terjual: tepat, julat, atau belum diketahui', () => {
  const log = {}; assert.equal(noteSold(log, [{ id: '1', sold: 10, ref: 'v1|1|0' }, { id: '2', sold: 5 }], D(20)), 0); assert.equal(noteSold(log, [{ id: '1', sold: 13 }, { id: '2', sold: 5 }], D(22)), 1);
  assert.deepEqual(log[1].up, [{ from: D(20), to: D(22), n: 3 }]); assert.equal(log[1].ref, 'v1|1|0');
  const up = saleInfo(['1'], { log }, '2026-12-24'); assert.deepEqual([up.last.date, up.last.n, up.last.days, up.last.from], ['2026-12-22', 3, 2, D(20)]);
  const none = saleInfo(['2'], { log }, '2026-12-24'); assert.equal(none.last, null); assert.equal(none.watch.first, D(20)); assert.equal(saleInfo(['9'], { log }, '2026-12-24').watch, null);
  // tarikh tepat dalam julat yang sama dipilih; kiraan yang naik selepas tarikh tu lebih baru
  assert.deepEqual(saleInfo(['1'], { log, dates: { 1: '2026-12-21' } }, '2026-12-24').last, { date: '2026-12-21', days: 3 }); assert.equal(saleInfo(['1'], { log, dates: { 1: '2026-12-10' } }, '2026-12-24').last.date, '2026-12-22');
  const own = saleInfo([], { own: [{ at: '2026-12-23T10:00', qty: 2 }, { at: '2026-12-01T10:00', qty: 1 }] }, '2026-12-24').own; assert.deepEqual(own, { date: '2026-12-23', n: 3, times: 2, days: 1 });
  noteSold(log, [{ id: '3', sold: 1 }], '2027-04-01T00:00:00.000Z'); assert.deepEqual(Object.keys(log), ['3'], 'rekod lama dibuang');
});
test('push dulu: baru terjual dan untung di atas, rugi di bawah', () => {
  const s = (days) => ({ last: days === null ? null : { days } }); const a = pushRank({ sale: s(1), monthly: 60, roi: 90 }); const b = pushRank({ sale: s(20), monthly: 60, roi: 90 }); const c = pushRank({ sale: s(null), monthly: 60, roi: 90 });
  assert.equal(a.level, 'first'); assert.ok(a.score > b.score); assert.notEqual(c.level, 'first', 'tarikh belum diketahui'); assert.equal(pushRank({ sale: s(1), monthly: 60, roi: -5 }).score, 0); assert.equal(pushRank({ sale: s(1), monthly: 60, roi: 90, stop: true }).level, 'later');
  const rows = [{ n: 'x', roi: 10, days: null }, { n: 'y', roi: 80, days: 9 }, { n: 'z', roi: null, days: 2 }]; const names = (k) => sortBy(rows, k, (r) => r).map((r) => r.n).join('');
  assert.equal(names('roi'), 'yxz'); assert.equal(names('last'), 'zyx');
});

const row = (n, page = 0) => { const id = String(300000000000 + page * 1000 + n); return { id, ref: `v1|${id}|0`, title: `Wooden spoon craft w${page}x${n} m${n * 7}q z${n * 13}k`, url: `https://www.ebay.com/itm/${id}`, img: null, priceUsd: 60, shippingUsd: 0, totalUsd: 60, sold: 20 + n, listed: '2026-01-01T00:00:00Z' }; };
async function start(t, opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); const seen = { pages: [], watch: [], aspects: 0 };
  const defs = [{ name: 'Material', required: true, only: false, values: Array.from({ length: 200 }, (_, i) => `Value number ${i}`) }];
  const ebay = { hasKeys: true, canConnect: true, connected: true, categories: async () => [{ id: '77', name: 'Spoons', path: 'Kitchen > Spoons' }], aspects: async () => { seen.aspects++; return structuredClone(defs); },
    fromMalaysia: async ({ category, page = 0 }) => { if (category === 6028) seen.pages.push(page); return { rows: category === 6028 ? Array.from({ length: 130 }, (_, i) => row(i, page)) : [], checked: 130, missed: 0, more: category === 6028 }; }, soldNow: async (l) => { seen.watch.push(l.length); return { rows: [], ended: [] }; }, ...opts.ebay };
  const make = () => createApp({ env: { PUBLISH_LIVE: 'ya' }, dataDir, affiliate: { hasKeys: true, search: async (q) => [{ title: q, url: null, image: null, priceRm: 15 }] }, ...opts, ebay });
  const app = make(); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const root = `http://127.0.0.1:${app.address().port}`; const call = async (m, p, b) => { const r = await fetch(root + '/api' + p, { method: m, headers: { 'X-App': 'banding-harga' }, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  const run = async () => { await call('POST', '/agent/run'); for (let i = 0; i < 400; i++) { const r = (await call('GET', '/agent')).body; if (!r.running) return r; await new Promise((x) => setTimeout(x, 25)); } throw new Error('lama sangat'); };
  const file = path.join(dataDir, 'db.json'); return { call, root, run, seen, port: app.address().port, db: () => JSON.parse(fs.readFileSync(file)), put: (j) => fs.writeFileSync(file, JSON.stringify(j)) };
}

test('AI harian: sampai 100 draf sehari, tak lebih, dan esok cari halaman baru', async (t) => {
  const a = await start(t); const r = await a.run(); assert.equal(r.perDay, 100); assert.equal(r.runs[0].error, undefined); assert.equal(r.runs[0].made.length, 100);
  const y = a.db(); for (const v of Object.values(y.soldLog)) v.at = v.first = new Date(Date.now() - 864e5).toISOString(); a.put(y);
  const again = await a.run(); assert.equal(again.runs[0].made.length, 0); assert.equal(again.runs[0].capped, true); assert.deepEqual(a.seen.pages, [0, 1]); assert.ok(a.seen.watch.at(-1) >= 100, 'jualan barang dalam draf disemak semula');
  // senarai ringan: butiran berat hanya untuk barang yang dibuka, dan disimpan sekali sahaja
  const items = (await a.call('GET', '/state?open=')).body.items; assert.equal(items.length, 100); assert.ok(items.every((i) => i.light && !i.aspectDefs && !i.categoryOptions && i.check && i.sale.push)); assert.equal(a.seen.aspects, 1); assert.equal(a.db().items.some((i) => i.aspectDefs), false);
  const one = (await a.call('GET', `/state?open=${items[3].id}`)).body.items; assert.equal(one.filter((i) => i.aspectDefs?.length).length, 1); assert.equal(one[3].aspectDefs[0].values.length, 200); assert.equal((await a.call('GET', `/items/${items[5].id}`)).body.aspectDefs.length, 1);
  assert.ok(items[0].missing.some((m) => /Material/.test(m)), 'butiran wajib masih disemak'); assert.equal((await a.call('POST', '/agent', { perDay: 101 })).status, 400);
});
test('AI harian: kerja yang terhenti sambung dari kategori yang dah siap', async (t) => {
  let n = 0; const a = await start(t, { ebay: { fromMalaysia: async ({ category }) => { n++; if (n === 4) throw Object.assign(new Error('had harian'), { status: 429 }); return { rows: category === 6028 ? [row(1)] : [], checked: 1, missed: 0, more: false }; } } });
  await a.run(); const j = a.db(); assert.equal(j.agent.half, null); assert.equal(n, 4);
  j.agent.half = { day: new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10), done: Object.fromEntries((await a.call('GET', '/state')).body.cats.slice(0, 9).map((c) => [c.id, { rows: [], checked: 0, missed: 0, more: false }])) }; a.put(j); n = 10;
  await a.run(); assert.equal(n, 11, 'hanya satu kategori yang tinggal');
});
test('AI harian: jualan baru dikesan bila kiraan eBay naik', async (t) => {
  let up = 0; const a = await start(t, { ebay: { fromMalaysia: async ({ category }) => ({ rows: category === 6028 ? [{ ...row(1), sold: 21 + up }] : [], checked: 1, missed: 0 }) } });
  await a.run(); const it = (await a.call('GET', '/state')).body.items[0]; assert.equal(it.sale.last, null); assert.notEqual(it.sale.push.level, 'first');
  const j = a.db(); for (const v of Object.values(j.soldLog)) { v.at = v.first = new Date(Date.now() - 864e5).toISOString(); } a.put(j); up = 2; await a.run();
  const s = (await a.call('GET', '/state')).body.items[0].sale; assert.equal(s.last.n, 2); assert.equal(s.last.days, 0); assert.equal(s.ups.length, 1); assert.ok(s.push.score > it.sale.push.score);
});

test('kalkulator: cadang harga bila kosong, dan tiada apa disimpan', async (t) => {
  const a = await start(t); assert.deepEqual((await a.call('POST', '/calc', {})).body, { need: 'cost' });
  const c = (await a.call('POST', '/calc', { costRm: '18', shippingRm: '28', market: '30' })).body; assert.equal(c.own, false); assert.ok(c.price > c.breakEven && c.profitRm > 0); const own = (await a.call('POST', '/calc', { costRm: 18, shippingRm: 28, price: 10 })).body; assert.equal(own.own, true); assert.equal(own.level, 'stop');
  assert.equal((await a.call('POST', '/calc', { costRm: 'abc' })).status, 400); assert.equal((await a.call('GET', '/state')).body.items.length, 0);
});
test('penyata untung rugi: kos barang yang terjual sahaja, dan jualan tanpa kos diberitahu', async (t) => {
  const a = await start(t); const at = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 16); await a.call('POST', '/ledger', { type: 'purchase', newName: 'Sudu', qty: 10, amountRm: 100, at }); const id = (await a.call('GET', '/state')).body.items[0].id;
  await a.call('POST', '/ledger', { type: 'sale', itemId: id, qty: 2, amountRm: 80, feeRm: 12, channel: 'ebay', at }); await a.call('POST', '/ledger', { type: 'expense', amountRm: 9, category: 'other', at }); await a.call('POST', '/ledger', { type: 'income', amountRm: 5, at });
  const p = (await a.call('GET', '/state?period=today')).body.report.profit.now; assert.deepEqual([p.salesRm, p.feesRm, p.goodsRm, p.grossRm, p.otherRm, p.costsRm, p.netRm, p.noCost], [80, 12, 20, 48, 5, 9, 44, 0]); assert.equal(p.marginPct, 60); assert.equal(p.roiPct, 240);
});
test('halaman ringan: dimampatkan, dan fail yang tak berubah tak dihantar semula', async (t) => {
  const a = await start(t); const get = (p, headers) => new Promise((ok) => http.get({ port: a.port, path: p, headers }, (r) => { let n = 0; r.on('data', (c) => { n += c.length; }); r.on('end', () => ok({ s: r.statusCode, h: r.headers, n })); }));
  const plain = await get('/style.css', {}); const zip = await get('/style.css', { 'accept-encoding': 'gzip' }); assert.equal(plain.h['content-encoding'], undefined); assert.equal(zip.h['content-encoding'], 'gzip'); assert.ok(zip.n < plain.n / 2);
  assert.equal((await get('/style.css', { 'if-none-match': zip.h.etag })).s, 304); assert.equal((await get('/api/state', { 'accept-encoding': 'gzip' })).h['cache-control'], 'no-store');
});
test('AI harian: barang yang terlalu mahal atau berisiko dibuang, juga daripada senarai lama', async (t) => {
  const rows = [{ ...row(1), title: 'Mewah board game 60 cards', totalUsd: 568, priceUsd: 568 }, { ...row(2), title: 'Spirited (2022) 1-Disc New Box Set Sealed', totalUsd: 18, priceUsd: 18 }, { ...row(3), title: 'Rattan basket handmade Kelantan', totalUsd: 40, priceUsd: 40 }];
  const a = await start(t, { affiliate: { hasKeys: false }, ebay: { fromMalaysia: async ({ category }) => ({ rows: category === 6028 ? rows : [], checked: 3, missed: 0 }) } });
  let r = await a.run(); assert.deepEqual(r.ask.map((x) => x.title), ['Rattan basket handmade Kelantan']); assert.deepEqual([r.runs[0].skipped.dear, r.runs[0].skipped.rules], [1, 1]);
  const j = a.db(); const keep = j.agent.ask[0]; j.agent.ask.push({ ...keep, id: '300000000990', title: 'Phone 5G Dual SIM 256GB', totalUsd: 50 }, { ...keep, id: '300000000991', title: 'Tennis racket', totalUsd: 301 }); a.put(j);
  assert.equal((await a.call('GET', '/state')).body.agent.asks, 1, 'kiraan Dashboard sama dengan senarai'); assert.equal((await a.call('GET', '/agent')).body.ask.length, 1);
  r = await a.run(); assert.deepEqual(r.ask.map((x) => x.title), ['Rattan basket handmade Kelantan']); assert.deepEqual([r.runs[0].skipped.dear, r.runs[0].skipped.rules], [2, 2], 'senarai lama dan carian ditimbang semula setiap kali');
});
test('AI harian: semua barang ada anggaran berat dan had harga, senarai lama pun, dan perkhidmatan bukan barang', async (t) => {
  const rows = ['Wau bulan Kelantan', 'Priority Shipping Upgrade', 'Rattan basket handmade'].map((title, i) => ({ ...row(i + 1), title, totalUsd: 45, priceUsd: 45 }));
  const a = await start(t, { affiliate: { hasKeys: false }, ebay: { fromMalaysia: async ({ category }) => ({ rows: category === 6028 ? rows : [], checked: 3, missed: 0 }) } });
  let r = await a.run(); assert.deepEqual(r.ask.map((x) => x.title).sort(), ['Rattan basket handmade', 'Wau bulan Kelantan']); assert.ok(r.ask.every((x) => x.limit > 0 && x.kg > 0)); assert.equal(r.ask.find((x) => /Wau/.test(x.title)).rough, true); assert.equal(r.runs[0].skipped.rules, 1);
  const j = a.db(); const [x, y] = j.agent.ask; x.limit = null; j.agent.ask.push({ ...y, id: '300000000777', title: 'BMX Bicycle 20 inch wheelset', limit: null }); a.put(j);
  r = (await a.call('GET', '/agent')).body; assert.equal(r.ask.length, 2, 'terlalu besar untuk SpeedPAK'); assert.ok(r.ask.every((k) => k.limit > 0), 'yang dulu "berat tak diketahui" kini ada had');
});
