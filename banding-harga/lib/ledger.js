// Satu buku rekod untuk stok dan duit. Masa disimpan sebagai waktu Malaysia: 'YYYY-MM-DDTHH:mm'.
import { memo } from './memo.js';
export const TYPES = ['sale', 'purchase', 'expense', 'income', 'adjust'];
export const OVERDUE_DAYS = 7;

const DAY = 864e5;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const toMs = memo((s) => Date.parse(s + ':00Z'), 50000); // kira atas waktu tempatan tanpa zon
const fromMs = (ms) => new Date(ms).toISOString().slice(0, 16);

const LOCAL = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'short', timeStyle: 'short' }); // dibuat sekali: membinanya setiap kali sangat lambat
let minute = null; let shown = ''; // jawapan sama sepanjang minit yang sama, dan ia ditanya sekali bagi setiap barang
export function nowLocal(date = new Date()) {
  const m = Math.floor(date / 6e4); if (m !== minute) { shown = LOCAL.format(date).replace(' ', 'T'); minute = m; }
  return shown;
}
export function validAt(s) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && !Number.isNaN(toMs(s)) && fromMs(toMs(s)) === s;
}

export const net = (e) => round2(e.amountRm - (e.feeRm || 0));
export const units = (e) => (e.type === 'purchase' || e.type === 'adjust' ? e.qty : e.type === 'sale' ? -e.qty : 0);
// Duit masuk dikira bila payout diterima, bukan bila barang dijual.
const cash = (e) => {
  if (e.type === 'sale') return e.receivedAt ? { at: e.receivedAt, in: net(e), out: 0 } : null;
  if (e.type === 'income') return { at: e.at, in: e.amountRm, out: 0 };
  if (e.type === 'purchase' || e.type === 'expense') return { at: e.at, in: 0, out: e.amountRm };
  return null;
};

export function stockOf(ledger, itemId) {
  let onHand = 0, unitsIn = 0, unitsOut = 0, boughtQty = 0, boughtRm = 0, moves = 0;
  for (const e of ledger) {
    if (e.itemId !== itemId) continue;
    const u = units(e);
    moves++; onHand += u;
    if (u > 0) unitsIn += u; else unitsOut -= u;
    if (e.type === 'purchase') { boughtQty += e.qty; boughtRm += e.amountRm; }
  }
  const avgCostRm = boughtQty ? round2(boughtRm / boughtQty) : null;
  return { onHand, unitsIn, unitsOut, moves, avgCostRm, valueRm: boughtQty ? round2((boughtRm / boughtQty) * Math.max(onHand, 0)) : null };
}

// Stok untuk banyak barang: buku dibaca sekali dan diasingkan ikut barang, bukan dibaca semula bagi setiap satu.
export function stocks(ledger) {
  const by = new Map(); for (const e of ledger) if (e.itemId) { if (!by.has(e.itemId)) by.set(e.itemId, []); by.get(e.itemId).push(e); }
  return (id) => stockOf(by.get(id) || [], id);
}

// Tempoh yang boleh dipilih: nama di bawah, atau tarikh sendiri 'YYYY-MM-DD~YYYY-MM-DD'.
const SPANS = ['today', 'week', '30d', 'month', 'year'];
export function readSpan(text, now) {
  const m = /^(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})$/.exec(text || ''); if (!m) return SPANS.includes(text) ? text : 'today';
  const today = now.slice(0, 10); let [a, b] = [m[1], m[2]].sort().map((d) => (d > today ? today : d)); if (!validAt(a + 'T00:00') || !validAt(b + 'T00:00')) return 'today';
  const oldest = `${b.slice(0, 4) - 10}-01-01`; if (a < oldest) a = oldest; return `${a}~${b}`;
}
export function spanOf(text, now) {
  const span = readSpan(text, now); const d = new Date(toMs(now)); const [y, m, day] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
  const at = (...a) => Date.UTC(...a); const today = at(y, m, day); const over = toMs(now);
  // Tempoh sebelumnya sama panjang dan bersambung, kecuali bulan dan tahun yang ikut kalendar.
  const fixed = (start, days, end, unit, n, edge) => ({ span, unit, days, n, start, end: Math.min(end, over), prev: start - days * DAY, edge, was: (i) => edge(i) - days * DAY });
  const hourly = (s) => fixed(s, 1, s + DAY - 6e4, 'hour', 24, (i) => s + i * 36e5); const daily = (s, n, end = over) => fixed(s, n, end, 'day', n, (i) => s + i * DAY);
  if (span === 'week') return daily(today - ((d.getUTCDay() + 6) % 7) * DAY, 7);
  if (span === '30d') return daily(today - 29 * DAY, 30);
  if (span === 'month') { const n = new Date(at(y, m + 1, 0)).getUTCDate(); return { span, unit: 'day', days: n, n, start: at(y, m, 1), end: over, prev: at(y, m - 1, 1), edge: (i) => at(y, m, 1 + i), was: (i) => at(y, m - 1, 1 + i) }; }
  if (span === 'year') return { span, unit: 'month', days: 365, n: 12, start: at(y, 0, 1), end: over, prev: at(y - 1, 0, 1), edge: (i) => at(y, i, 1), was: (i) => at(y - 1, i, 1) };
  if (span === 'today') return hourly(today);
  const [a, b] = span.split('~').map((x) => toMs(x + 'T00:00')); const days = (b - a) / DAY + 1; const end = b + DAY - 6e4;
  if (days === 1) return hourly(a); if (days <= 92) return daily(a, days, end);
  const [y0, m0, y1, m1] = [a, b].flatMap((x) => [new Date(x).getUTCFullYear(), new Date(x).getUTCMonth()]);
  return fixed(a, days, end, 'month', (y1 - y0) * 12 + m1 - m0 + 1, (i) => (i ? at(y0, m0 + i, 1) : a));
}
// Petak carta, dan petak mana yang kena untuk sesuatu masa: dalam tempoh ini, atau dalam tempoh sebelumnya.
export function slotsOf(r, blank) {
  const buckets = Array.from({ length: r.n }, (_, i) => ({ at: fromMs(r.edge(i)), ...blank, before: 0 })); const find = (edge, ms) => { let i = r.n - 1; while (i > 0 && edge(i) > ms) i--; return buckets[i]; };
  return { buckets, prevEnd: Math.min(r.prev + (r.end - r.start), r.start - 60000), now: (s) => { const ms = toMs(s); return ms < r.start || ms > r.end ? null : find(r.edge, ms); }, was: (s) => { const ms = toMs(s); return ms < r.prev || ms >= r.start ? null : find(r.was, ms); } };
}
export const spanDates = (r) => ({ period: r.span, unit: r.unit, days: r.days, from: fromMs(r.start).slice(0, 10), to: fromMs(r.end).slice(0, 10) });

function totals(ledger, from, to) {
  const t = { moneyIn: 0, moneyOut: 0, orders: 0, sales: 0, unitsIn: 0, unitsOut: 0, channels: {} };
  const inside = (s) => { const ms = toMs(s); return ms >= from && ms <= to; };
  for (const e of ledger) {
    const c = cash(e);
    if (c && inside(c.at)) { t.moneyIn += c.in; t.moneyOut += c.out; }
    if (!inside(e.at)) continue;
    const u = units(e);
    if (u > 0) t.unitsIn += u; else t.unitsOut -= u;
    if (e.type === 'sale') {
      t.orders++; t.sales += e.amountRm;
      const ch = (t.channels[e.channel] ??= { orders: 0, sales: 0 });
      ch.orders++; ch.sales = round2(ch.sales + e.amountRm);
    }
  }
  for (const k of ['moneyIn', 'moneyOut', 'sales']) t[k] = round2(t[k]);
  return { ...t, net: round2(t.moneyIn - t.moneyOut), avgOrder: t.orders ? round2(t.sales / t.orders) : null };
}

// Untung rugi sebenar, seperti dalam buku kau: jualan tolak yuran, tolak kos barang yang terjual, tolak belanja.
// Barang yang dibeli tapi belum terjual ialah stok, bukan kerugian.
function profitOf(ledger, from, to) {
  const t = { salesRm: 0, feesRm: 0, goodsRm: 0, otherRm: 0, costsRm: 0, noCost: 0 }; const avg = new Map(); const stock = stocks(ledger);
  for (const e of ledger) {
    const ms = toMs(e.at); if (ms < from || ms > to) continue;
    if (e.type === 'sale') {
      if (!avg.has(e.itemId)) avg.set(e.itemId, stock(e.itemId).avgCostRm);
      const each = avg.get(e.itemId); t.salesRm += e.amountRm; t.feesRm += e.feeRm || 0; if (each === null) t.noCost++; else t.goodsRm += each * e.qty;
    } else if (e.type === 'expense') t.costsRm += e.amountRm; else if (e.type === 'income') t.otherRm += e.amountRm;
  }
  for (const k of ['salesRm', 'feesRm', 'goodsRm', 'otherRm', 'costsRm']) t[k] = round2(t[k]);
  const grossRm = round2(t.salesRm - t.feesRm - t.goodsRm); const netRm = round2(grossRm + t.otherRm - t.costsRm);
  return { ...t, grossRm, netRm, marginPct: t.salesRm > 0 ? round2((grossRm / t.salesRm) * 100) : null, roiPct: t.goodsRm > 0 ? round2((grossRm / t.goodsRm) * 100) : null };
}

// Angka untuk satu tempoh, berbanding tempoh sebelumnya sampai tahap yang sama.
export function periodOf(ledger, period, now) {
  const r = spanOf(period, now); const s = slotsOf(r, { moneyIn: 0, moneyOut: 0, unitsIn: 0, unitsOut: 0 });
  for (const e of ledger) {
    const c = cash(e); const w = c && s.was(c.at); const b = c && s.now(c.at);
    if (w) w.before = round2(w.before + c.in); // garis putus-putus: tempoh sebelumnya
    if (b) { b.moneyIn = round2(b.moneyIn + c.in); b.moneyOut = round2(b.moneyOut + c.out); }
    const u = units(e); const x = u && s.now(e.at); if (x) { if (u > 0) x.unitsIn += u; else x.unitsOut -= u; }
  }
  return { ...spanDates(r), now, current: totals(ledger, r.start, r.end), previous: totals(ledger, r.prev, s.prevEnd), buckets: s.buckets, profit: { now: profitOf(ledger, r.start, r.end), before: profitOf(ledger, r.prev, s.prevEnd) } };
}

export function report(ledger, period, now) {
  const end = toMs(now);
  const waiting = ledger.filter((e) => e.type === 'sale' && !e.receivedAt).sort((a, b) => a.at.localeCompare(b.at));
  return {
    ...periodOf(ledger, period, now),
    payouts: {
      totalRm: round2(waiting.reduce((n, e) => n + net(e), 0)),
      waiting: waiting.map((e) => ({ ...e, netRm: net(e), overdue: end - toMs(e.at) > OVERDUE_DAYS * DAY })),
      recent: ledger.filter((e) => e.type === 'sale' && e.receivedAt).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, 5).map((e) => ({ ...e, netRm: net(e) })),
    },
  };
}

export function toCsv(ledger) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // elak Excel jalankan teks sebagai formula
    return `"${s.replaceAll('"', '""')}"`;
  };
  const rows = [['Date', 'Type', 'Product', 'Channel', 'Stock change', 'Amount (RM)', 'Fees (RM)', 'Net cash (RM)', 'Payout received', 'Note', 'ID', 'Category', 'Seller', 'Seller reg. no.', 'Receipt no.', 'Tax (RM)', 'Receipt photo']];
  for (const e of [...ledger].sort((a, b) => a.at.localeCompare(b.at))) {
    const c = cash(e);
    rows.push([e.at.replace('T', ' '), e.type, e.itemName, e.channel, units(e) || '', e.amountRm ?? '', e.feeRm ?? '', c ? round2(c.in - c.out) : '', e.receivedAt?.replace('T', ' '), e.note, e.id, e.type === 'purchase' ? 'stock' : e.category, e.receipt?.seller, e.receipt?.regNo, e.receipt?.no, e.receipt?.taxRm || '', e.receipt ? 'Yes' : '']);
  }
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
