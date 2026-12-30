import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { nowLocal, periodOf, readSpan, report, stockOf, toCsv, validAt } from '../lib/ledger.js';
import { createApp } from '../server.js';

const L = [
  { type: 'purchase', at: '2026-12-01T09:00', itemId: 'A', itemName: 'A', qty: 10, amountRm: 200 },
  { type: 'purchase', at: '2026-12-10T09:00', itemId: 'A', itemName: 'A', qty: 10, amountRm: 300 },
  { type: 'sale', at: '2026-12-23T10:00', itemId: 'A', itemName: 'A', qty: 2, amountRm: 100, feeRm: 15, channel: 'shopee', receivedAt: '2026-12-24T02:00' },
  { type: 'sale', at: '2026-12-24T01:00', itemId: 'A', itemName: 'A', qty: 1, amountRm: 60, feeRm: 10, channel: 'ebay', receivedAt: null },
  { type: 'expense', at: '2026-12-24T01:30', amountRm: 12.5 },
  { type: 'adjust', at: '2026-12-24T01:40', itemId: 'A', itemName: 'A', qty: -1 },
];

test('stok: baki, purata kos dan nilai', () => {
  assert.deepEqual(stockOf(L, 'A'), { onHand: 16, unitsIn: 20, unitsOut: 4, moves: 5, avgCostRm: 25, valueRm: 400 });
});

test('duit masuk dikira bila payout diterima, bukan bila dijual', () => {
  const r = report(L, 'today', '2026-12-24T03:47');
  assert.equal(r.current.moneyIn, 85);
  assert.equal(r.current.moneyOut, 12.5);
  assert.equal(r.current.net, 72.5);
  assert.equal(r.current.orders, 1);
  assert.equal(r.current.unitsOut, 2);
  assert.equal(r.payouts.totalRm, 50);
  assert.equal(r.buckets[2].moneyIn, 85);
  assert.equal(r.previous.orders, 0, 'jualan semalam 10:00 belum berlaku pada 03:47');
});

test('jumlah carta sama dengan jumlah kad untuk setiap tempoh', () => {
  for (const [p, n] of [['today', 24], ['week', 7], ['month', 31], ['year', 12]]) {
    const r = report(L, p, '2026-12-24T03:47');
    assert.equal(r.buckets.length, n);
    for (const k of ['moneyIn', 'moneyOut', 'unitsIn', 'unitsOut']) assert.equal(r.buckets.reduce((s, b) => s + b[k], 0), r.current[k], `${p} ${k}`);
  }
});

test('minggu bermula Isnin, dan banding bulan lepas tak bertindih', () => {
  assert.equal(report([], 'week', '2026-12-27T10:00').buckets[0].at, '2026-12-21T00:00');
  const feb = [{ type: 'expense', at: '2026-03-01T01:00', amountRm: 5 }];
  assert.equal(report(feb, 'month', '2026-03-31T10:00').previous.moneyOut, 0);
});

test('waktu Malaysia dan tarikh palsu', () => {
  assert.equal(nowLocal(new Date('2026-12-23T19:47:00Z')), '2026-12-24T03:47');
  assert.ok(!validAt('2026-02-30T10:00') && !validAt('x') && validAt('2026-02-28T10:00'));
});

test('CSV selamat untuk Excel', () => {
  const csv = toCsv([{ id: 'TX1', type: 'expense', at: '2026-12-24T01:00', amountRm: 5, note: '=cmd("x")' }]);
  assert.ok(csv.includes(`"'=cmd(""x"")"`));
  assert.ok(csv.includes('"-5"'));
});

test('API: stok tak boleh negatif, payout sekali, dan rekod dilindungi', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-'));
  const app = createApp({ env: {}, dataDir });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const call = async (method, p, body) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method, headers: { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const buy = await call('POST', '/ledger', { type: 'purchase', newName: 'Jacket', qty: 3, amountRm: 90 });
  assert.equal(buy.status, 200);
  const itemId = buy.body.itemId;
  assert.equal((await call('POST', '/ledger', { type: 'sale', itemId, qty: 4, amountRm: 200, channel: 'shopee' })).status, 400);
  const sale = await call('POST', '/ledger', { type: 'sale', itemId, qty: 2, amountRm: 120, feeRm: 18, channel: 'shopee' });
  assert.equal((await call('DELETE', `/ledger/${buy.body.id}`)).status, 409);
  assert.equal((await call('DELETE', `/items/${itemId}`)).status, 409);
  assert.equal((await call('POST', `/ledger/${sale.body.id}/received`)).status, 200);
  assert.equal((await call('POST', `/ledger/${sale.body.id}/received`)).status, 409);
  assert.equal((await call('POST', '/ledger', { type: 'expense', amountRm: 5, at: '2099-01-01T00:00' })).status, 400);
  const s = (await call('GET', '/state?period=year')).body;
  assert.equal(s.items[0].stock.onHand, 1);
  assert.equal(s.report.current.moneyIn, 102);
  assert.equal(s.report.current.moneyOut, 90);
});

test('garis tempoh sebelumnya jatuh pada petak yang sama', () => {
  const inc = (at, amountRm) => ({ id: at, type: 'income', amountRm, at });
  const at = (p, now, L) => report(L, p, now).buckets.map((b) => b.before);
  const d = at('today', '2026-12-24T03:47', [inc('2026-12-23T11:20', 99), inc('2026-12-22T11:20', 5), inc('2026-12-24T01:00', 7)]);
  assert.equal(d[11], 99); assert.equal(d.reduce((a, b) => a + b), 99);
  const m = at('month', '2026-02-10T10:00', [inc('2026-01-03T10:00', 20), inc('2026-01-31T10:00', 30)]);
  assert.equal(m[2], 20); assert.equal(m.at(-1), 30);
  assert.equal(at('year', '2026-02-10T10:00', [inc('2025-06-03T10:00', 12)])[5], 12);
});

test('tempoh sendiri: petak, tempoh sebelumnya dan jumlah sama', () => {
  const now = '2026-12-24T03:47'; const sum = (r, k) => r.buckets.reduce((s, b) => s + b[k], 0); const inc = (at, amountRm) => ({ type: 'income', at, amountRm });
  const X = [inc('2026-10-31T23:59', 7), inc('2026-11-01T00:00', 10), inc('2026-11-30T23:59', 20), inc('2026-12-01T00:00', 40)];
  const nov = periodOf(X, '2026-11-01~2026-11-30', now); assert.deepEqual([nov.current.moneyIn, nov.previous.moneyIn, nov.unit, nov.buckets.length, nov.days, nov.from, nov.to], [30, 7, 'day', 30, 30, '2026-11-01', '2026-11-30']); assert.equal(nov.buckets.at(-1).moneyIn, 20); assert.equal(nov.buckets.at(-1).before, 7);
  for (const [p, n, unit] of [['30d', 30, 'day'], ['2026-12-23~2026-12-23', 24, 'hour'], ['2026-01-15~2026-12-24', 12, 'month'], ['2025-11-20~2026-02-03', 76, 'day']]) { const r = periodOf(L, p, now); assert.deepEqual([r.buckets.length, r.unit], [n, unit], p); for (const k of ['moneyIn', 'moneyOut', 'unitsIn', 'unitsOut']) assert.equal(sum(r, k), r.current[k], `${p} ${k}`); }
  assert.equal(periodOf([inc('2026-01-14T10:00', 5), inc('2026-01-15T10:00', 6)], '2026-01-15~2026-12-24', now).current.moneyIn, 6);
});

test('tempoh sendiri: tarikh pelik tak merosakkan kiraan', () => {
  const now = '2026-12-24T03:47'; const r = (x) => readSpan(x, now);
  assert.equal(r('2026-11-30~2026-11-01'), '2026-11-01~2026-11-30'); assert.equal(r('2026-12-20~2027-05-01'), '2026-12-20~2026-12-24'); assert.equal(r('0001-01-01~2026-12-24'), '2016-01-01~2026-12-24');
  for (const x of [null, '', 'x', '2026-02-30~2026-03-01', '__proto__', '2026-01-01']) assert.equal(r(x), 'today', String(x));
});

test('API: Money dan Profit and loss ada tempoh sendiri, dan tak dihantar dua kali', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const app = createApp({ env: {}, dataDir }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); });
  const get = async (q) => (await fetch(`http://127.0.0.1:${app.address().port}/api/state?${q}`)).json();
  const a = await get('period=month&money=year&profit=2026-01-01~2026-01-31'); assert.deepEqual([a.report.period, a.cards.money.period, a.cards.profit.period], ['month', 'year', '2026-01-01~2026-01-31']); assert.equal(a.cards.money.payouts, undefined);
  assert.deepEqual((await get('period=week&money=week&profit=week')).cards, {}); assert.deepEqual((await get('')).cards, {});
});
