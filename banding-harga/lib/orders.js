// Tukar order eBay kepada baris jualan. Nama, alamat dan username pembeli tak dibaca atau disimpan.
import { nowLocal } from './ledger.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const PAID = ['PAID', 'PARTIALLY_REFUNDED'];
const cancelled = (o) => o.cancelStatus?.cancelState === 'CANCELED' || o.orderPaymentStatus === 'FULLY_REFUNDED';
export const lineKey = (o, l) => `${o.orderId}/${l.lineItemId}`;

// eBay mungkin dah tukar mata wang. Ambil RM atau USD; selain tu null, supaya tak silap kira.
function toRm(a, usdMyr) {
  if (!a) return null;
  for (const [v, c] of [[a.value, a.currency], [a.convertedFromValue, a.convertedFromCurrency]]) {
    const n = Number(v); if (v === undefined || !Number.isFinite(n)) continue;
    if (c === 'MYR') return n;
    if (c === 'USD') return n * usdMyr;
  }
  return null;
}

function amount(l, rate) {
  const total = toRm(l.total, rate); if (total !== null) return total;
  const cost = toRm(l.discountedLineItemCost || l.lineItemCost, rate);
  return cost === null ? null : cost + (toRm(l.deliveryCost?.shippingCost, rate) || 0);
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
