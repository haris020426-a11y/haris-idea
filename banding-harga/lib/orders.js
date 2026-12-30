// Tukar order eBay kepada baris jualan. Nama, alamat dan username pembeli tak dibaca atau disimpan.
import { nowLocal } from './ledger.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const PAID = ['PAID', 'PARTIALLY_REFUNDED'];
export const cancelled = (o) => o.cancelStatus?.cancelState === 'CANCELED' || o.orderPaymentStatus === 'FULLY_REFUNDED';
export const lineKey = (o, l) => `${o.orderId}/${l.lineItemId}`;

// eBay mungkin dah tukar mata wang. Ambil RM atau USD; selain tu null, supaya tak silap kira.
export function toRm(a, usdMyr) {
  if (!a) return null;
  for (const [v, c] of [[a.value, a.currency], [a.convertedFromValue, a.convertedFromCurrency]]) {
    const n = Number(v); if (v === undefined || !Number.isFinite(n)) continue;
    if (c === 'MYR') return n;
    if (c === 'USD') return n * usdMyr;
  }
  return null;
}

export function amount(l, rate) {
  const total = toRm(l.total, rate); if (total !== null) return total;
  const cost = toRm(l.discountedLineItemCost || l.lineItemCost, rate);
  return cost === null ? null : cost + (toRm(l.deliveryCost?.shippingCost, rate) || 0);
}

// Order yang belum dihantar ikut tarikh akhir, dan pembatalan oleh kau sendiri. Nama dan alamat pembeli tak dibaca.
export function orderHealth(orders, now = Date.now()) {
  const paid = orders.filter((o) => PAID.includes(o.orderPaymentStatus) || cancelled(o));
  const ship = paid.filter((o) => !cancelled(o) && o.orderFulfillmentStatus && o.orderFulfillmentStatus !== 'FULFILLED').map((o) => {
    const due = (o.lineItems || []).map((l) => l.lineItemFulfillmentInstructions?.shipByDate).filter((d) => Number.isFinite(Date.parse(d))).sort()[0] || null;
    return { orderId: o.orderId, title: String(o.lineItems?.[0]?.title || '').slice(0, 200), more: Math.max(0, (o.lineItems?.length || 0) - 1), due, day: due ? nowLocal(new Date(due)) : null, late: Boolean(due) && Date.parse(due) < now, soon: Boolean(due) && Date.parse(due) >= now && Date.parse(due) - now < 2 * 864e5 };
  }).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
  const mine = paid.filter((o) => (o.cancelStatus?.cancelRequests || []).some((r) => /seller/i.test(r.cancelInitiator || '')) && cancelled(o)).length;
  return { orders: paid.length, ship, cancelled: mine, pct: paid.length ? Math.round((mine / paid.length) * 1000) / 10 : 0 };
}

export function orderRows(orders, { items, ledger, hidden, settings: s }) {
  const have = new Map(ledger.filter((e) => e.ebayLine).map((e) => [e.ebayLine, e]));
  const rows = []; const changed = [];
  for (const o of orders) {
    const lines = o.lineItems || []; const sums = lines.map((l) => amount(l, s.usdMyr));
    const all = sums.reduce((n, x) => n + (x || 0), 0); const fee = toRm(o.totalMarketplaceFee, s.usdMyr);
    lines.forEach((l, i) => {
      const key = lineKey(o, l); const mine = have.get(key);
      if (mine) { if (cancelled(o)) changed.push({ id: mine.id, orderId: o.orderId, title: mine.itemName }); return; }
      if (cancelled(o) || !PAID.includes(o.orderPaymentStatus) || hidden.includes(key)) return;
      const rm = sums[i];
      // Yuran sebenar daripada eBay, dibahagi ikut nilai barang. Kos tukar USD ke RM masih anggaran.
      const cut = rm === null ? null : (fee === null || !all ? (rm * s.ebayFeePct) / 100 + (s.ebayFixedUsd * s.usdMyr) / lines.length : (fee * rm) / all) + (rm * s.ebayFxPct) / 100;
      const it = items.find((x) => x.id === l.sku || (x.listingId && x.target === 'ebay' && x.listingId === String(l.legacyItemId)));
      rows.push({ key, orderId: o.orderId, title: String(l.title || '').slice(0, 200), qty: Number(l.quantity) || 1, at: nowLocal(new Date(o.creationDate)), itemId: it?.id || null,
        amountRm: rm === null ? null : round2(rm), feeRm: cut === null ? null : round2(Math.min(cut, rm)), estimated: fee === null, partRefund: o.orderPaymentStatus === 'PARTIALLY_REFUNDED' });
    });
  }
  return { rows: rows.sort((a, b) => b.at.localeCompare(a.at)), changed };
}
