import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RATES, guessWeight, rateFor } from '../lib/shipping.js';
import { DEFAULT_SETTINGS as S, agentPrice, newPrice, analyse, costLimit, decide, enough, priceForMargin, profitAt, shipSafe } from '../lib/pricing.js';
import { count, gramsIn } from '../lib/weights.js';
import { createEbay } from '../lib/ebay.js';
import { createApp } from '../server.js';

const item = (name, extra = {}) => ({ id: 'X', name, target: 'ebay', costRm: 20, listing: {}, ebayResults: [{ totalUsd: 30 }], ...extra });

test('kadar SpeedPAK: bundar ke atas ikut band, tiada kadar lebih 5 kg', () => {
  for (const [kg, rm] of [[0.1, 32.67], [0.11, 35.89], [0.5, 49.89], [0.75, 58.56], [1, 65.11], [2, 95.33], [2.1, 111], [5, 189.67]]) assert.equal(rateFor(kg), rm, `${kg}`);
  for (const kg of [5.01, 0, null]) assert.equal(rateFor(kg), null);
  assert.equal(rateFor(1, 10), 71.62);
  for (let i = 1; i < RATES.bands.length; i++) assert.ok(RATES.bands[i][0] > RATES.bands[i - 1][0] && RATES.bands[i][1] > RATES.bands[i - 1][1]);
});

test('anggaran berat: tertulis, bilangan, cecair, jenis barang dan yang tak pasti', () => {
  assert.equal(guessWeight(item('Kopi Kampung 500g x 2')).kg, 1.14);
  assert.equal(guessWeight(item('Shampoo 400ml')).sure, 'fair');
  assert.match(guessWeight(item('Kipas Mini USB')).why, /mini fan/);
  assert.match(guessWeight(item('Water Bottle for School Bag 1L')).why, /bottle/);
  assert.ok(guessWeight(item('Charger Cable 3 pcs')).kg > guessWeight(item('Charger Cable')).kg);
  assert.ok(guessWeight(item('Phone Holder max load 5kg')).kg < 1, 'beban maksimum bukan berat barang');
  const m = guessWeight(item('Mystery thing')); assert.equal(m.sure, 'low'); assert.ok(m.low < m.kg && m.kg < m.high); assert.match(m.why, /rough guess/);
  for (const n of ['Lunch Box', 'Kasut', 'Dumbbell 2kg']) { const g = guessWeight(item(n)); assert.ok(g.low <= g.kg && g.kg <= g.high, n); }
});

test('anggaran berat pada tajuk sebenar dari eBay', () => {
  // [tajuk, paling ringan yang munasabah, paling berat], kg siap bungkus
  for (const [t, lo, hi] of [
    ['REAL RIDERS RUBBER TIRES 5 SPOKE CHROME 10MM 20 SETS 1/64  MATCHBOX', 0.09, 0.2], ['🔥 4 Spoke Donuts Rubber Tire 40 set (Chrome) for JDM 1:64', 0.15, 0.35], ['5 SETS 1/64 Custom RUBBER TIRES 10MM CHROME WHITE WALL TIRE REAL RIDE', 0.05, 0.1],
    ['MINI GT x Kaido House KHMG145 Chevrolet Silverado Vintage Spec V1 1:64 Diecast', 0.18, 0.3], ['Stabilo Point 88 Fineliner Pen 0.4mm 20 Color Set Zebrui Casing - Germany', 0.2, 0.35], ['Sakura Gelly Roll Glaze Colour Set - 12 Pens', 0.14, 0.26],
    ['BMX Fork 20" Chrome Disk Brake Hanger 25.4mm 10mm Axle With Free Headset', 0.9, 1.35], ['NOS BMX Folding Fork Standers Step Pegs Chrome Steel Old School Freestyle Pair', 0.3, 0.85], ['Dyno BMX Handlebar End Caps Plugs – Aluminum Alloy Black – Old School BMX Grip', 0.05, 0.12],
    ['NOS ODYSSEY PITBULL-TRIAX VINTAGE OLD SCHOOL BMX BRAKE SHOES FREESTYLE', 0.08, 0.25], ['NEW CLUTCH CABLE to fit Proton Savvy 2005-2013 with manual transmission', 0.4, 0.8], ['Fits For Timing Valve Variable Solenoid Toyota VVT Camry 15330-28020 Scion 2.4L', 0.15, 0.55],
    ['Mei Hachimoku 3 Book Set English Light Novels Spring Summer Autumn Collection', 0.75, 1.3], ['Violet Evergarden Light Novel Vol. 1–5 | Complete English Book Set FREE SHIPPING', 1.2, 2.1], ['Poppy Playtime Series 5 Monster Building 7-Piece Set (947 Pieces)', 1.1, 2.2],
    ['3x30g Myanmar Tun Shwe Wah Herbal Balm Muscle Joint Pain Relief Insect Bite', 0.14, 0.32], ['Rohto Eye Drops Cool Tired Eye Relief 13ml ( X 3 )', 0.09, 0.26], ['8x Tupperware Mini Midgets 2oz Containers Set With Seals', 0.12, 0.35], ['Corelle Classic Pure White Square 12-Piece Dinnerware Set', 2.9, 4.6],
    ['Clear Acetate Stencil Sheets 12 Inch X 80 Ft Roll 6 Mil Mylar Craft Material', 0.9, 2.3], ['Band Bezel Set for Casio G-Shock DW-5600 Square Resin Replacement Strap', 0.05, 0.12], ['G Shock Watch Stainless Steel Metal Band KEEPER/LOOP 22mm', 0.04, 0.08], ['1941 WW2 USA CARTOON WAR STAMPS PROPAGANDA POSTER', 0.08, 0.35],
  ]) { const g = guessWeight(item(t)); assert.ok(g.kg >= lo && g.kg <= hi, `${g.kg} kg: ${t}`); assert.ok(g.low <= g.kg && g.kg <= g.high, t); assert.notEqual(g.sure, 'low', t); }
  assert.equal(guessWeight(item('BMX Bicycle 20" PVC Sport Rim Complete (RED) Wheelset-Hub SeT')).big, true);
  for (const [t, n] of [['12 Inch X 80 Ft Roll', 1], ['Vol. 1–5', 5], ['75ml X 6 Bottle', 6], ['( X 3 )', 3], ['15 sets JDM', 15], ['7pcs 6 Types', 7], ['Brownie 25x25x3cm', 1]]) assert.equal(count(t), n, t);
});

test('petunjuk eBay: berat yang penjual isi dan kategori, dengan semakan akal', async () => {
  for (const [t, g] of [['250 g', 250], ['0.5kg', 500], ['1 lb 2 oz', 510.3], ['Does not apply', null], ['3.040', null], ['0 g', null]]) assert.equal(gramsIn(t), g, t);
  const kg = (name, fromSold) => guessWeight(item(name, { fromSold })); assert.equal(kg('Mystery thing', { g: 500 }).kg, 0.59); assert.match(kg('Mystery thing', { g: 500 }).why, /eBay listing: 500 g/);
  assert.notEqual(kg('Phone case', { g: 9000 }).kg, 9.94, 'berat yang tak masuk akal diabaikan'); assert.match(kg('Zxq 88', { cat: 'Home & Garden|Kettles' }).why, /kettle, from its eBay category/); assert.match(kg('Zxq 88', { cat: 'Stamps|Asia' }).why, /for Stamps/);
  const real = globalThis.fetch; const sent = []; globalThis.fetch = async (u) => { sent.push(String(u)); return new Response(JSON.stringify(/oauth/.test(u) ? { access_token: 'x', expires_in: 7200 } : { estimatedAvailabilities: [{ estimatedSoldQuantity: 7 }], categoryPath: 'Toys & Hobbies|Diecast|Cars', localizedAspects: [{ name: 'Item Weight', value: '120 g' }] }), { headers: { 'Content-Type': 'application/json' } }); };
  try { const e = createEbay((k) => ({ EBAY_CLIENT_ID: 'a', EBAY_CLIENT_SECRET: 'b' })[k] || '', { db: { settings: { ebay: {} } }, save() {} }); assert.deepEqual((await e.soldNow([{ id: '1', ref: 'v1|1|0' }])).rows, [{ id: '1', ref: 'v1|1|0', sold: 7, g: 120, cat: 'Toys & Hobbies|Cars' }]); } finally { globalThis.fetch = real; }
});

test('belajar daripada berat yang kau dah sahkan', () => {
  const known = [{ id: 'A', name: 'Steel Lunch Box Blue', packedKg: 0.72 }, { id: 'B', name: 'Steel Lunch Box Red' }];
  const g = guessWeight(item('Steel Lunch Box Green'), known);
  assert.equal(g.kg, 0.72); assert.match(g.why, /you weighed at 0.72 kg/);
  assert.notEqual(guessWeight(item('Steel Lunch Box Green 3 pcs'), known).kg, 0.72, 'bilangan lain bukan barang serupa');
});

test('pos dan duti masuk dalam untung; kos yang kau isi mengatasi tekaan', () => {
  const a = analyse(item('Lunch Box'), S);
  assert.equal(a.totalCostRm, 20 + a.ship.rateRm); assert.equal(a.ship.confirmed, false);
  assert.ok(decide(item('Lunch Box'), a, S).warn.some((w) => /estimated weight/.test(w)));
  assert.equal(analyse(item('Lunch Box', { shippingRm: 0 }), S).totalCostRm, 20);
  assert.equal(analyse(item('Lunch Box', { packedKg: 6 }), S).ship.over, true);
  assert.equal(analyse({ ...item('Lunch Box'), target: 'shopee' }, S).ship, null);
  const d = { ...S, usDutyPct: 10 };
  assert.equal(profitAt(25, 50, 'ebay', d).dutyRm, 10.45);
  assert.ok(Math.abs(profitAt(priceForMargin(30, 50, 'ebay', d), 50, 'ebay', d).marginPct - 30) < 0.1);
  assert.ok(analyse(item('X'), d).ready && !decide(item('X'), analyse(item('X'), d), d).warn.some((w) => /duty/.test(w)));
});

test('anggaran berat diterima kalau kau tetap untung pada berat paling tinggi; kalau tak, kau kena sahkan', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); const app = createApp({ env: {}, dataDir: dir });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const call = async (method, p, body) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method, headers: { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  let r = await call('POST', '/items', { name: 'Lunch Box', target: 'ebay', costRm: 20, listing: { description: 'd', price: 40, stock: 1 } }); const u = `/items/${r.body.id}`;
  assert.equal(r.body.packedKg, null, 'tekaan tak disimpan'); assert.equal(r.body.analysis.ship.safe, true); assert.deepEqual(r.body.missing, []);
  r = await call('PATCH', u, { listing: { price: 24 } }); assert.equal(r.body.analysis.ship.safe, false);
  r = await call('POST', u + '/submit'); assert.equal(r.status, 400); assert.match(r.body.error, /packed weight/);
  assert.equal((await call('PATCH', u, { packedKg: 0 })).status, 400);
  await call('PATCH', u, { packedKg: 0.3 }); assert.equal((await call('POST', u + '/submit')).body.status, 'pending');
  const set = { usdMyr: 4, usDutyPct: 12, shipExtraPct: 5 };
  assert.equal((await call('POST', '/settings', set)).status, 200); assert.equal((await call('GET', '/state')).body.settings.usDutyPct, 12);
  await call('POST', '/settings', { usDutyPct: '' }); assert.equal((await call('GET', '/state')).body.settings.usDutyPct, null);
});

test('pos RM10 dari Shopee masuk dalam kos, tapi bukan pada harga pembekal yang kau taip sendiri', () => {
  const base = { id: 'X', name: 'x', target: 'ebay', shippingRm: 40, listing: { price: 40 }, ebayResults: [{ totalUsd: 40 }] };
  const shopee = analyse({ ...base, shopeePrice: 20 }, S); const own = analyse({ ...base, costRm: 20 }, S); const ai = analyse({ ...base, costRm: 20, agent: { costRm: 20 } }, S);
  assert.equal(shopee.totalCostRm, 70); assert.equal(own.totalCostRm, 60); assert.equal(ai.totalCostRm, 70); assert.equal(shopee.postRm, 10);
  assert.equal(analyse({ ...base, shopeePrice: 20 }, { ...S, shopeePostRm: 0 }).totalCostRm, 60);
});
test('untung RM30 dengan margin 10% ke atas dah memadai; margin nipis tetap diberi amaran', () => {
  const cfg = { ...S, okProfitRm: 30, okRoi: 35 };
  assert.ok(!enough({ profitRm: 35, marginPct: 15, roiPct: 34 }, cfg)); assert.ok(enough({ profitRm: 35, marginPct: 15, roiPct: 36 }, cfg));
  assert.ok(enough({ profitRm: 35, marginPct: 15 }, cfg)); assert.ok(!enough({ profitRm: 35, marginPct: 8 }, cfg)); assert.ok(!enough({ profitRm: 20, marginPct: 15 }, cfg)); assert.ok(!enough({ profitRm: 35, marginPct: 15 }, S));
});
test('had harga Shopee: beli tepat pada had memberi untung minimum pada harga eBay', () => {
  const it = { id: 'X', name: 'Batik sarong', target: 'ebay', packedKg: 0.3, listing: {}, ebayResults: [{ totalUsd: 60 }] };
  const limit = costLimit(analyse(it, S), { min: 30, roi: 35 }, S); assert.ok(limit > 0);
  const p = newPrice(analyse({ ...it, shopeePrice: limit }, S), { min: 30, roi: 35 }, 'ebay', S); assert.ok(p.fits); assert.equal(p.price, 60); assert.ok(p.profitRm >= 30 && p.roiPct >= 35 && p.roiPct < 35.3, JSON.stringify(p));
  assert.ok(!newPrice(analyse({ ...it, shopeePrice: limit + 1 }, S), { min: 30, roi: 35 }, 'ebay', S).fits);
});

test('harga AI: serendah yang boleh dengan ROI 35%, dan tak melebihi harga eBay semata-mata kerana RM30', () => {
  const goal = { min: 30, roi: 35 }; const at = (cost, usd) => agentPrice(analyse({ id: 'X', name: 'x', target: 'ebay', costRm: cost, shippingRm: 40, listing: {}, ebayResults: [{ totalUsd: usd }] }, S), goal, 'ebay', S);
  const big = at(80, 65); assert.ok(big.roiPct >= 35 && big.roiPct < 35.2, 'kos besar: ROI yang menentukan'); assert.ok(big.price < 65);
  const small = at(20, 27); assert.ok(small.roiPct >= 35 && small.price <= 27, 'kos kecil: berhenti di harga eBay'); assert.ok(small.profitRm < 30 && !small.fits);
});
