import test from 'node:test';
import assert from 'node:assert/strict';
import { planOf } from '../lib/plan.js';

const item = (id, o = {}) => ({ id, name: id, decision: 'proceed', status: 'draft', listing: { title: id, stock: 1 }, analysis: { ready: true, costRm: 20, postRm: 10, totalCostRm: 70, chosen: { revenueRm: 160, feesRm: 30, dutyRm: 15, profitRm: 45, roiPct: 64 } }, ...o });
const sale = (itemId, amountRm, feeRm, qty = 1) => ({ type: 'sale', itemId, qty, amountRm, feeRm, at: '2026-12-30T10:00' });

test('stok listing: modal termasuk pos Malaysia, draf dan live dijumlah berasingan', () => {
  const p = planOf([item('A', { status: 'published', listing: { title: 'A', stock: 2 } }), item('B'), item('C', { decision: 'skipped' }), item('D', { analysis: { ready: false } })], []);
  assert.deepEqual(p.rows.map((r) => r.id), ['A', 'B', 'D']);
  assert.deepEqual([p.live.units, p.live.capitalRm, p.live.profitRm], [2, 60, 90]);
  assert.deepEqual([p.waiting.listings, p.waiting.capitalRm, p.waiting.profitRm, p.waiting.noCost], [2, 30, 45, 1]);
});
test('jualan tepat seperti anggaran tally; yang lebih murah menunjukkan beza', () => {
  assert.equal(planOf([item('A')], [sale('A', 160, 30)]).sold.gapRm, 0);
  const p = planOf([item('A')], [{ type: 'purchase', itemId: 'A', qty: 1, amountRm: 35, at: '2026-12-29T10:00' }, sale('A', 150, 28)]);
  assert.deepEqual([p.rows[0].sold.realRm, p.rows[0].sold.gapRm, p.rows[0].sold.paid], [32, -13, true]); // 150 - 28 - 35 - 55
});
test('barang yang dah dibuang masih dikira kalau ia pernah terjual', () => {
  const p = planOf([item('A', { decision: 'skipped' })], [sale('A', 160, 30)]); assert.equal(p.rows.length, 1); assert.equal(p.waiting.capitalRm, 0); assert.equal(p.sold.units, 1);
});
test('unit yang dah terjual tak dikira lagi sebagai modal yang menunggu', () => {
  const p = planOf([item('A', { status: 'published', listing: { title: 'A', stock: 3 } })], [sale('A', 160, 30, 1)]); assert.deepEqual([p.live.units, p.live.capitalRm], [2, 60]);
});
