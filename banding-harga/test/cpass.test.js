import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { carryOf } from '../lib/carry.js';
import { createEbay } from '../lib/ebay.js';
import { CODES, suggestHs } from '../lib/hs.js';
import { rateFor } from '../lib/shipping.js';
import { checkKind } from '../lib/safety.js';
import { openStore } from '../lib/store.js';
import { createApp } from '../server.js';

const H = { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }; const ID = 'BH00000000000A'; const ID2 = 'BH00000000000B';
const usd = (v) => ({ value: String(v), currency: 'USD' }); const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
const item = (id, title, n, o = {}) => ({ id, name: title, target: 'ebay', status: 'published', decision: 'proceed', createdAt: ago(500), publishedAt: ago(400), costRm: 20, shippingRm: null, otherRm: null, packedKg: null, shopeePrice: null, shopeeOffers: [], shopeeUrl: '', ebayResults: [], ebaySource: null, facts: { features: [], box: [] }, listing: { title, price: 40, stock: 2, images: [], description: '', aspects: {}, categoryId: '' }, listingId: '11000000000' + n, listingUrl: '', ebayOfferId: 'OF' + n, ...o });
const line = (sku, title, q = 1, o = {}) => ({ lineItemId: 'L1', sku, legacyItemId: '110000000009', title, quantity: q, lineItemCost: usd(40 * q), total: usd(40 * q + 5), lineItemFulfillmentInstructions: { shipByDate: ago(-20) }, ...o });
const order = (id, lines, o = {}) => ({ orderId: id, creationDate: ago(30), orderPaymentStatus: 'PAID', orderFulfillmentStatus: 'NOT_STARTED', cancelStatus: { cancelState: 'NONE_REQUESTED' }, totalMarketplaceFee: usd(6), buyer: { username: 'pembeli-rahsia', buyerRegistrationAddress: { fullName: 'Nama Rahsia' } }, fulfillmentStartInstructions: [{ shippingStep: { shipTo: { fullName: 'Nama Rahsia', contactAddress: { addressLine1: '12 Jalan Rahsia' } } } }], lineItems: lines, ...o });
const POST_T = '25.4mm BMX Bicycle Bike SEAT POST Alloy RED'; const VIT_T = 'Pharmaton Multivitamins & Minerals Ginseng 100 Capsules';
async function start(t, { settings = {}, ebay = {}, extraDb = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ items: [item(ID, POST_T, 1), item(ID2, VIT_T, 2)], settings: { live: true, usdMyr: 4, ...settings }, ...extraDb }));
  const list = [order('O-1', [line(ID, POST_T)]), order('O-2', [line(ID2, VIT_T, 2), line(undefined, 'Proton Emblem')]), order('O-3', [line(ID, POST_T)], { orderFulfillmentStatus: 'FULFILLED', creationDate: ago(200) }), order('O-4', [line(ID, POST_T)], { cancelStatus: { cancelState: 'CANCELED' } })];
  const fake = { hasKeys: true, canConnect: true, connected: true, extra: true, orders: async () => list, offer: async () => ({ price: 40, quantity: 2, live: true }), conversations: async () => [], shipments: async () => [{ shipmentTrackingNumber: 'EE123456789MY', shippingCarrierCode: 'eBay SpeedPAK', shippedDate: ago(100) }], ...ebay };
  const app = createApp({ env: {}, dataDir: dir, ebay: fake }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const call = async (method, p, body) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method, headers: H, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const post = (p, b) => call('POST', `/desk/cpass${p}`, b); const row = async (id = 'O-1') => (await call('GET', '/desk/cpass')).body.rows.find((r) => r.id === id);
  return { call, post, row, list, raw: () => fs.readFileSync(path.join(dir, 'db.json'), 'utf8'), db: () => JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')) };
}
const full = { id: 'O-1', lines: [{ key: ID, name: 'Bicycle seat post', origin: 'CN', hs: '871499', netKg: '0.4' }], l: '35', w: '12', h: '10', kg: '0.55' };

test('hs: cadangan ikut barang utama, dan diam bila tak pasti', () => {
  const want = { '25.4mm BMX Bicycle Bike SEAT POST Laidback Alloy': '8714.99', 'Brownie Divider Pan with Cutter Aluminum Baking Tray': '7615.10', 'Power Window Switch For Mitsubishi EVO': '8536.50', 'G Shock Watch Stainless Steel Metal Band KEEPER 22mm': '9113.20', 'Artline 500A Whiteboard Marker Set 6 Colours': '9608.20', 'Wait For Me Yesterday in Spring Light Novel': '4901.99', 'Universal Motorcycle Helmet Inner Foam Padding': '6507.00', 'ACRYLIC DISPLAY CASE for Hot Wheels Godzilla Skyline': '3926.90', 'Pineapple Tart Jam Linzer Cookies Cutter mold': null, 'Steel lunch box blue 1L': null, 'Proton Logo Emblem Badge Wira Satria': null };
  for (const [name, code] of Object.entries(want)) assert.equal(suggestHs(name)?.code ?? null, code, name);
  for (const c of CODES) { assert.match(c.code, /^\d{4}\.\d\d$/); assert.ok(c.label); }
});

test('pembawa: ubat, makanan, pisau dan lilin ditanda; barang lain tak diganggu, dan pilihan Daily AI tak berubah', () => {
  const level = (n) => carryOf(n)?.level ?? null;
  for (const n of [VIT_T, '6x Monkey Holding White Balm 18g', 'Rohto Extra Cool Eye Drops 13mL', 'Panadol ActiFast 100 tablets', 'A1 Sweet Prune Powder 3 Packs', 'Scented candle lavender', 'Kitchen knife stainless 8 inch', 'Eau de parfum EDP 50ml']) assert.equal(level(n), 'no', n);
  for (const n of ['Bluetooth speaker JBL', '2x 100 BD Alcohol Swabs', 'JRL Black Straight Edge Razor', 'Malaysia 1 ringgit banknote 1967']) assert.equal(level(n), 'ask', n);
  for (const n of [POST_T, 'Steel lunch box blue 1L', 'Candle jars 12 pcs empty glass', 'Knife sharpener', 'Acne-Aid Cleansing Soap Bar 100g', 'Darlie Toothpaste 250g', 'Baseus Wired Earphones', 'G-Shock DW5600 Band Bezel Set', 'Pineapple Tart Cookies Cutter', 'Battery holder case', '']) assert.equal(level(n), null, n);
  assert.match(carryOf('Loki (2021–2023) – Complete TV Series - Fan Made').text, /unlicensed copy/); assert.equal(level('USB desk fan 8 inch'), null);
  assert.ok(![...checkKind('Scented candle lavender').stop, ...checkKind('Scented candle lavender').care].some((x) => x.policy === 'carrier'), 'pemilihan Daily AI guna checkKind, jadi amaran pembawa tak masuk di situ');
});

test('cpass: hanya order yang perlu dihantar, tiada data pembeli dihantar atau disimpan', async (t) => {
  const s = await start(t); const d = (await s.call('GET', '/desk/cpass')).body;
  assert.deepEqual(d.rows.map((r) => r.id).sort(), ['O-1', 'O-2']); const a = d.rows.find((r) => r.id === 'O-1'); const b = d.rows.find((r) => r.id === 'O-2');
  assert.equal(a.lines[0].unitUsd, 40, 'harga barang tanpa pos'); assert.equal(b.lines[0].unitUsd, 40, 'harga seunit, bukan jumlah'); assert.equal(a.lines[0].origin, '', 'negara asal tak pernah diteka'); assert.equal(a.lines[0].hs, ''); assert.equal(a.lines[0].hsTip.code, '8714.99');
  assert.equal(a.next, 'ready'); assert.ok(a.lacks.includes('Country of origin') && a.lacks.includes('HS code') && a.lacks.includes('Packed weight')); assert.equal(a.care.length, 0); assert.equal(b.care[0].level, 'no');
  assert.deepEqual(d.refuse.map((x) => x.id), [ID2]); assert.equal(d.places.length, new Set(d.places.map((x) => x[0])).size); assert.ok(d.places.some((x) => x[1] === 'Malaysia')); assert.ok(d.places.every((x) => x[1] && x[1] !== x[0]));
  await s.post('/parcel', full); await s.post('/step', { id: 'O-1', quoteRm: 50, tracking: 'EE1234567890MY' });
  assert.doesNotMatch(JSON.stringify((await s.call('GET', '/desk/cpass')).body) + JSON.stringify((await s.call('GET', '/desk/cpass/sent')).body) + s.raw(), /rahsia/i);
});

test('cpass: butiran diingat untuk order seterusnya, dan berat sebenar sampai ke produk tanpa membatalkan kelulusan', async (t) => {
  const s = await start(t); const hash = async () => (await s.call('GET', '/state')).body.items.find((i) => i.id === ID).hash; const before = await hash(); const r = (await s.post('/parcel', full)).body.rows.find((x) => x.id === 'O-1');
  assert.deepEqual(r.lacks, []); assert.equal(r.lines[0].hs, '8714.99'); assert.equal(r.lines[0].origin, 'CN'); assert.equal(r.kg, 0.55); assert.equal(r.estRm, rateFor(0.55)); assert.equal(s.db().items.find((i) => i.id === ID).packedKg, 0.55); assert.equal(await hash(), before);
  s.list.push(order('O-9', [line(ID, POST_T)])); await s.call('POST', '/desk/refresh'); const next = await s.row('O-9'); assert.deepEqual(next.lacks, []); assert.deepEqual([next.l, next.w, next.h, next.lines[0].name], [35, 12, 10, 'Bicycle seat post']);
  // Order dua barang: saiz dan berat milik parcel tu sahaja, bukan produk.
  await s.post('/parcel', { id: 'O-2', lines: [], l: 20, w: 20, h: 20, kg: 1.2 }); assert.equal(s.db().items.find((i) => i.id === ID2).packedKg ?? null, null); assert.equal((await s.row('O-2')).kg, 1.2);
  const two = await s.row('O-2'); const own = two.lines[1].key; assert.match(own, /^E\d+$/); const saved = await s.post('/parcel', { id: 'O-2', lines: [{ key: own, name: 'Car badge', origin: 'MY', hs: '8708.29', netKg: 0.1 }], l: 20, w: 20, h: 20, kg: 1.2 }); assert.equal(saved.body.rows.find((x) => x.id === 'O-2').lines[1].name, 'Car badge', 'barang yang tak dipadankan pun boleh diisi');
});

test('cpass: input yang salah ditolak dan tiada apa disimpan', async (t) => {
  const s = await start(t); const was = s.raw(); const bad = async (p, b, code = 400) => assert.equal((await s.post(p, b)).status, code, JSON.stringify(b));
  const ln = (x) => ({ ...full, lines: [{ ...full.lines[0], ...x }] });
  await bad('/parcel', ln({ name: 'Basikal 自転車' })); await bad('/parcel', ln({ name: 'x' })); await bad('/parcel', ln({ origin: 'XX' })); await bad('/parcel', ln({ hs: '87' })); await bad('/parcel', ln({ hs: 'abc123' })); await bad('/parcel', ln({ netKg: -1 })); await bad('/parcel', { ...full, kg: 99 }); await bad('/parcel', { ...full, l: { a: 1 } });
  await bad('/parcel', ln({ key: ID2 }), 409); await bad('/parcel', { ...full, id: 'O-404' }, 404); await bad('/parcel', { ...full, id: '__proto__' }, 404); await bad('/parcel', ln({ key: '__proto__' }), 409); await bad('/item', { key: 'BHX' }, 404); await bad('/item', { key: '__proto__' }, 404);
  await bad('/step', { id: 'O-1', quoteRm: 0 }); await bad('/step', { id: 'O-1', tracking: 'a b' }); await bad('/step', { id: 'O-1', tracking: '<script>' }); await bad('/step', { id: 'O-1', pickup: '2027-99-99' }); await bad('/balance', { rm: -5 }); await bad('/balance', {}); await bad('/expense', { id: 'O-1' }); await bad('/extra', {}, 409); await bad('/allow', { id: 'tiada', on: true }, 404); await bad('/lain', {}, 404);
  const a = JSON.parse(was); const b = s.db(); assert.deepEqual(b.items.map((i) => [i.id, i.packedKg ?? null, i.carryOk ?? null]), a.items.map((i) => [i.id, i.packedKg ?? null, i.carryOk ?? null])); assert.deepEqual(b.cpass?.items ?? {}, {}); assert.ok(!Object.values(b.cpass?.orders ?? {}).some((r) => r.quoteRm || r.tracking || r.kg)); assert.equal((b.ledger || []).length, 0);
});

test('cpass: langkah, baki, kos masuk Money sekali sahaja, dan Extra per parcel hanya bila ditekan', async (t) => {
  const s = await start(t); let d = (await s.post('/balance', { rm: 60 })).body; assert.equal(d.balance.leftRm, 60); await new Promise((r) => setTimeout(r, 5));
  await s.post('/parcel', full); d = (await s.post('/step', { id: 'O-1', quoteRm: 50 })).body; let r = d.rows.find((x) => x.id === 'O-1'); assert.equal(d.balance.leftRm, 10); assert.equal(d.balance.short, true, 'O-2 masih menunggu'); assert.equal(r.next, 'label'); assert.equal(r.diffRm, Math.round((50 - rateFor(0.55)) * 100) / 100); assert.equal(d.learn, null, 'satu quote belum cukup');
  const sum = (await s.call('GET', '/desk')).body; assert.ok(sum.cpass.short && sum.todo.some((x) => x.tab === 'cpass' && /balance/.test(x.text))); assert.ok(sum.todo.some((x) => x.tab === 'cpass' && /refuse/.test(x.text)));
  d = (await s.post('/step', { id: 'O-1', tracking: 'ee 1234-567890 my' })).body; r = d.rows.find((x) => x.id === 'O-1'); assert.equal(r.tracking, 'EE1234567890MY'); assert.equal(r.next, 'pickup'); d = (await s.post('/step', { id: 'O-1', pickup: '2027-01-03' })).body; assert.equal(d.rows.find((x) => x.id === 'O-1').next, 'sent');
  assert.equal((await s.post('/expense', { id: 'O-1' })).status, 200); assert.equal((await s.post('/expense', { id: 'O-1' })).status, 409); const led = s.db().ledger; assert.equal(led.length, 1); assert.deepEqual([led[0].type, led[0].category, led[0].amountRm], ['expense', 'postage', 50]); assert.equal((await s.row()).paid, true);
  assert.equal((await s.call('DELETE', `/ledger/${led[0].id}`)).status, 200); assert.equal((await s.row()).paid, false, 'rekod dipadam, jadi boleh dimasukkan semula');
  await s.post('/parcel', { id: 'O-2', lines: [], l: 20, w: 20, h: 20, kg: 1 }); d = (await s.post('/step', { id: 'O-2', quoteRm: rateFor(1) + 7 })).body; const flat = Math.round(((50 - rateFor(0.55) + 7) / 2) * 100) / 100; assert.deepEqual(d.learn, { n: 2, flatRm: Math.max(0, flat), nowRm: 0 }); assert.equal(s.db().settings.shipFlatRm ?? 0, 0); d = (await s.post('/extra')).body; assert.equal(s.db().settings.shipFlatRm, Math.max(0, flat)); assert.equal(d.learn, null);
  d = (await s.post('/step', { id: 'O-1', quoteRm: '' })).body; assert.equal(d.rows.find((x) => x.id === 'O-1').quoteRm, null);
});

test('cpass: produk disediakan awal, amaran pembawa boleh ditutup, dan tracking dibaca dari eBay', async (t) => {
  const s = await start(t); let d = (await s.call('GET', '/desk/cpass')).body; assert.equal(d.prep.length, 2); d = (await s.post('/item', { key: ID, ...full.lines[0], l: 35, w: 12, h: 10, kg: 0.55 })).body; assert.deepEqual(d.prep.map((x) => x.key), [ID2]); assert.equal(d.prepDone, 1);
  const care = async () => (await s.call('GET', '/state')).body.items.find((i) => i.id === ID2).safety.care.some((x) => x.policy === 'carrier'); const hash = async () => (await s.call('GET', '/state')).body.items.find((i) => i.id === ID2).hash; const h = await hash(); assert.equal(await care(), true); await s.post('/allow', { id: ID2, on: true }); assert.equal(await care(), false); assert.equal(await hash(), h); d = (await s.call('GET', '/desk/cpass')).body; assert.equal(d.refuse.length, 0); assert.equal(d.rows.find((r) => r.id === 'O-2').care.length, 0); await s.post('/allow', { id: ID2, on: false }); assert.equal(await care(), true);
  const sent = (await s.call('GET', '/desk/cpass/sent')).body.rows; assert.deepEqual(sent.map((r) => [r.id, r.parcels[0].no]), [['O-3', 'EE123456789MY']]); assert.doesNotMatch(s.raw(), /EE123456789MY/, 'tracking dari eBay tak ditulis ke fail');
});

test('cpass: rekod order lama dibuang, eBay perlu disambung, dan had saiz diberitahu', async (t) => {
  const s = await start(t, { extraDb: { cpass: { items: { E5: { name: 'Lama' }, [ID]: { hs: '8714.99' } }, orders: { 'O-LAMA': { at: ago(24 * 200), quoteRm: 9 }, 'O-BARU': { at: ago(24 * 20), quoteRm: 9, quotedAt: ago(480) } } } } });
  await s.post('/parcel', { ...full, l: 70, w: 20, h: 20, kg: 6 }); const c = s.db().cpass; assert.deepEqual(Object.keys(c.orders).sort(), ['O-1', 'O-BARU']); assert.deepEqual(Object.keys(c.items), [ID]); const r = await s.row(); assert.equal(r.estRm, null); assert.ok(r.care.some((x) => /5 kg/.test(x.text)) && r.care.some((x) => /60 cm/.test(x.text)));
  const off = await start(t, { ebay: { connected: false } }); assert.equal((await off.call('GET', '/desk/cpass')).status, 409); assert.equal((await off.post('/step', { id: 'O-1', ready: true })).status, 409);
});

test('ebay: tracking dibaca dari alamat order yang betul, dengan token penjual', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); const store = openStore(dir); store.db.tokens.ebay = { access: 'a', refresh: 'r', expires: 0 }; const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); const seen = [];
  globalThis.fetch = async (to, o = {}) => { const u = new URL(to); seen.push([o.method || 'GET', u.pathname]); return Response.json(/oauth2\/token/.test(u.pathname) ? { access_token: 'b', expires_in: 7200 } : { fulfillments: [{ shipmentTrackingNumber: 'AB123456' }] }); };
  const e = createEbay((k) => (k === 'EBAY_ENV' ? '' : 'id'), store); assert.equal((await e.shipments('12-3/4'))[0].shipmentTrackingNumber, 'AB123456'); assert.deepEqual(seen.at(-1), ['GET', '/sell/fulfillment/v1/order/12-3%2F4/shipping_fulfillment']);
});
