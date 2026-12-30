// Stok listing: setiap listing dengan modal dan anggaran untung, kemudian untung sebenar bila dah ada jualan.
// Ini rancangan sahaja. Duit keluar dan stok sebenar tetap datang dari rekod belian, supaya buku untuk LHDN betul.
import { stocks } from './ledger.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const RANK = { live: 0, waiting: 1 };

export function planOf(items, ledger, stock = stocks(ledger)) {
  const sales = new Map(); for (const e of ledger) if (e.type === 'sale' && e.itemId) { const s = sales.get(e.itemId) || { qty: 0, salesRm: 0, feesRm: 0 }; s.qty += e.qty; s.salesRm += e.amountRm; s.feesRm += e.feeRm || 0; sales.set(e.itemId, s); }
  const rows = [];
  for (const i of items) {
    const sold = sales.get(i.id); if (i.decision !== 'proceed' && !sold) continue;
    const a = i.analysis; const p = a?.chosen; const known = Boolean(a?.ready && p);
    const live = i.status === 'published'; const units = i.decision === 'proceed' ? Math.max(0, (i.listing.stock || 0) - (sold?.qty || 0)) : 0; // baki selepas jualan
    const buyRm = known ? round2(a.costRm + (a.postRm || 0)) : null; // barang + pos dalam Malaysia
    const sendRm = known ? round2(a.totalCostRm - buyRm + p.dutyRm) : null; // pos ke pembeli, lain-lain dan duti
    const row = { id: i.id, name: i.listing.title || i.name, stage: live ? 'live' : 'waiting', units, buyRm, sendRm, sellRm: known ? p.revenueRm : null, feesRm: known ? p.feesRm : null, profitRm: known ? p.profitRm : null, roiPct: known ? p.roiPct : null, capitalRm: known ? round2(buyRm * units) : null, expectRm: known ? round2(p.profitRm * units) : null, onHand: stock(i.id).onHand };
    if (sold) {
      const paid = stock(i.id).avgCostRm; const each = paid ?? buyRm;
      const ready = known && each !== null;
      const realRm = ready ? round2(sold.salesRm - sold.feesRm - (each + sendRm) * sold.qty) : null; const planRm = known ? round2(p.profitRm * sold.qty) : null;
      row.sold = { qty: sold.qty, salesRm: round2(sold.salesRm), realRm, planRm, gapRm: ready ? round2(realRm - planRm) : null, paid: paid !== null };
    }
    rows.push(row);
  }
  rows.sort((x, y) => Boolean(y.sold) - Boolean(x.sold) || RANK[x.stage] - RANK[y.stage] || (y.expectRm ?? -1) - (x.expectRm ?? -1));
  const sum = (list, f) => round2(list.reduce((n, r) => n + (f(r) || 0), 0));
  const group = (list) => ({ listings: list.length, units: sum(list, (r) => r.units), capitalRm: sum(list, (r) => r.capitalRm), profitRm: sum(list, (r) => r.expectRm), noCost: list.filter((r) => r.buyRm === null).length });
  const done = rows.filter((r) => r.sold && r.sold.gapRm !== null);
  return { rows, live: group(rows.filter((r) => r.stage === 'live')), waiting: group(rows.filter((r) => r.stage === 'waiting')), sold: { units: sum(rows, (r) => r.sold?.qty), realRm: sum(done, (r) => r.sold.realRm), planRm: sum(done, (r) => r.sold.planRm), gapRm: sum(done, (r) => r.sold.gapRm) } };
}
