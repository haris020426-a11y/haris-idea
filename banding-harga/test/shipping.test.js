import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RATES, guessWeight, rateFor } from '../lib/shipping.js';
import { DEFAULT_SETTINGS as S, analyse, decide, priceForMargin, profitAt } from '../lib/pricing.js';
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
  for (const n of ['Phone Holder max load 5kg', 'Mystery thing']) assert.equal(guessWeight(item(n)), null, n);
  for (const n of ['Lunch Box', 'Kasut', 'Dumbbell 2kg']) { const g = guessWeight(item(n)); assert.ok(g.low <= g.kg && g.kg <= g.high, n); }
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

test('berat tekaan tak boleh masuk kelulusan sehingga disahkan', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); const app = createApp({ env: {}, dataDir: dir });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const call = async (method, p, body) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method, headers: { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  let r = await call('POST', '/items', { name: 'Lunch Box', target: 'ebay', costRm: 20, listing: { description: 'd', price: 40, stock: 1 } }); const u = `/items/${r.body.id}`;
  assert.equal(r.body.packedKg, null, 'tekaan tak disimpan');
  r = await call('POST', u + '/submit'); assert.equal(r.status, 400); assert.match(r.body.error, /packed weight/);
  assert.equal((await call('PATCH', u, { packedKg: 0 })).status, 400);
  await call('PATCH', u, { packedKg: 0.6 }); assert.equal((await call('POST', u + '/submit')).body.status, 'pending');
  const set = { usdMyr: 4, usDutyPct: 12, shipExtraPct: 5 };
  assert.equal((await call('POST', '/settings', set)).status, 200); assert.equal((await call('GET', '/state')).body.settings.usDutyPct, 12);
  await call('POST', '/settings', { usDutyPct: '' }); assert.equal((await call('GET', '/state')).body.settings.usDutyPct, null);
});
