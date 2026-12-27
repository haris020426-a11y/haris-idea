// Resit perbelanjaan dan dokumen bisnes. Tiada fungsi khas Node di sini, supaya versi phone pun boleh muatkan fail ni.
import { nowLocal, validAt } from './ledger.js';

export const CATEGORIES = {
  stock: 'Stock and goods to sell', postage: 'Postage and packaging', fees: 'Platform and bank fees', ads: 'Advertising', tools: 'Equipment and software',
  travel: 'Petrol, parking and travel', food: 'Meals and refreshments', utilities: 'Phone, internet and utilities', rent: 'Rent', salary: 'Salary and contractors', other: 'Other',
};
export const DOCS = {
  invoice: { name: 'Invoice', prefix: 'INV', money: 'income' }, quotation: { name: 'Quotation', prefix: 'QUO' }, receipt: { name: 'Official receipt', prefix: 'RCP', money: 'income' },
  delivery: { name: 'Delivery order', prefix: 'DO' }, voucher: { name: 'Payment voucher', prefix: 'PV', money: 'expense' }, payslip: { name: 'Payslip', prefix: 'PAY', money: 'expense' },
};
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const cut = (v, max) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);

// Jawapan AI disemak semula di sini: apa yang pelik dikosongkan dan ditanda untuk pengguna isi.
export function tidyFound(r, now, usdMyr) {
  const unclear = new Set((Array.isArray(r?.unclear) ? r.unclear : []).filter((k) => ['seller', 'receiptNo', 'date', 'total', 'tax'].includes(k)));
  const money = (v) => (typeof v === 'number' && v > 0 && v < 1e7 ? round2(v) : null);
  const out = { isReceipt: r?.isReceipt === true, seller: cut(r?.seller, 120), regNo: cut(r?.regNo, 60), receiptNo: cut(r?.receiptNo, 60), category: Object.hasOwn(CATEGORIES, r?.category) ? r.category : 'other', at: '', amountRm: money(r?.total), taxRm: money(r?.tax), foreign: '' };
  const time = /^\d{2}:\d{2}$/.test(r?.time || '') ? r.time : null;
  let at = `${cut(r?.date, 10)}T${time || '12:00'}`; if (validAt(at) && at > now && at.slice(0, 10) === now.slice(0, 10)) at = now;
  if (validAt(at) && at <= now) out.at = at; else unclear.add('date');
  const cur = cut(r?.currency, 3).toUpperCase() || 'MYR';
  if (cur !== 'MYR' && out.amountRm) { // tukar USD ikut kadar dalam Settings; mata wang lain diisi sendiri
    out.foreign = `${cur} ${out.amountRm.toFixed(2)}`; const k = cur === 'USD' ? usdMyr : 0;
    out.amountRm = k ? round2(out.amountRm * k) : null; out.taxRm = k && out.taxRm ? round2(out.taxRm * k) : null; unclear.add('total');
  }
  if (!out.amountRm) unclear.add('total'); if (!out.seller) unclear.add('seller');
  if (out.taxRm && out.amountRm && out.taxRm >= out.amountRm) { out.taxRm = null; unclear.add('tax'); }
  out.items = (Array.isArray(r?.items) ? r.items : []).slice(0, 60).map((x) => ({ name: cut(x?.name, 120), amount: typeof x?.amount === 'number' && Math.abs(x.amount) < 1e7 ? round2(x.amount) : null })).filter((x) => x.name);
  out.unclear = [...unclear];
  return out;
}

const plain = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function sameReceipt(ledger, r) {
  const e = ledger.find((x) => ['expense', 'purchase'].includes(x.type) && ((r.receiptNo && x.receipt?.no && plain(x.receipt.no) === plain(r.receiptNo) && plain(x.receipt.seller) === plain(r.seller)) || (r.at && r.amountRm && x.amountRm === r.amountRm && x.at.slice(0, 10) === r.at.slice(0, 10))));
  return e ? { at: e.at, amountRm: e.amountRm, seller: e.receipt?.seller || e.itemName || e.note || '' } : null;
}

export const categoryOf = (e) => (e.type === 'purchase' ? 'stock' : e.category || 'other');
export function yearOf(ledger, year) {
  const spent = ledger.filter((e) => e.type === 'expense' || e.type === 'purchase');
  const rows = spent.filter((e) => e.at.startsWith(`${year}-`)).sort((a, b) => a.at.localeCompare(b.at)).map((e) => ({ id: e.id, at: e.at, type: e.type, amountRm: e.amountRm, category: categoryOf(e), note: e.note, itemName: e.itemName, qty: e.qty, receipt: e.receipt || null }));
  const totals = {}; for (const r of rows) totals[r.category] = round2((totals[r.category] || 0) + r.amountRm);
  const missing = rows.filter((r) => !r.receipt);
  return { year, years: [...new Set([nowLocal().slice(0, 4), ...spent.map((e) => e.at.slice(0, 4))])].sort().reverse(), rows, totals, totalRm: round2(rows.reduce((n, r) => n + r.amountRm, 0)), missing: { count: missing.length, totalRm: round2(missing.reduce((n, r) => n + r.amountRm, 0)) } };
}

// KWSP dan SIP: anggaran untuk warganegara bawah 60 tahun, ikut cara jadual caruman dibundarkan. PERKESO dan PCB diisi sendiri.
export function suggestDeductions({ basic = 0, allowance = 0, overtime = 0, bonus = 0, unpaid = 0 }) {
  const wage = round2(basic + allowance + bonus - unpaid); const cover = Math.min(round2(basic + allowance + overtime - unpaid), 6000);
  const step = wage <= 5000 ? 20 : 100; const band = Math.ceil(round2(wage / step)) * step;
  const pct = (p) => (wage > 10 ? Math.ceil(round2((band * p) / 100)) : 0);
  const eis = cover > 200 ? Math.ceil(round2((Math.ceil(round2(cover / 100)) * 100 - 50) * 0.002 * 20)) / 20 : 0;
  return { epf: pct(11), eis: round2(eis), employerEpf: pct(wage <= 5000 ? 13 : 12), employerEis: round2(eis) };
}

export function slipTotals(d) {
  const sum = (o) => round2(Object.values(o).reduce((n, v) => n + v, 0));
  const earned = round2(d.pay.basic + d.pay.allowance + d.pay.overtime + d.pay.bonus); const held = round2(sum(d.held) + d.pay.unpaid);
  return { earned, held, net: round2(earned - held), employer: sum(d.employer) };
}

export const EARN = ['basic', 'allowance', 'overtime', 'bonus', 'unpaid'];
export const HELD = ['epf', 'socso', 'eis', 'pcb', 'other'];
export const EMPLOYER = ['epf', 'socso', 'eis'];

// Semak dan bersihkan dokumen sebelum disimpan. `fail` melontar ralat yang pengguna nampak.
export function makeDoc(b, fail) {
  const type = Object.hasOwn(DOCS, b.type) ? b.type : fail('Choose which document to create.');
  const amount = (v, name, max = 1e7) => { if (v === '' || v === null || v === undefined) return 0; const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > max) fail(`${name} is not valid.`); return round2(n); };
  const day = (v, name) => { const s = cut(v, 10); if (!validAt(`${s}T00:00`)) fail(`${name} is not valid.`); return s; };
  const p = b.party || {};
  const d = { type, date: day(b.date, 'Date'), party: { name: cut(p.name, 160), regNo: cut(p.regNo, 60), address: cut(p.address, 400), phone: cut(p.phone, 60), email: cut(p.email, 160) }, note: cut(b.note, 1000) };
  if (!d.party.name) fail(type === 'payslip' ? 'Enter the employee\'s name.' : type === 'voucher' ? 'Enter who you are paying.' : 'Enter the customer\'s name.');
  if (type === 'payslip') {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month || '')) fail('Choose which month this payslip is for.');
    d.month = b.month; d.staff = Object.fromEntries(['position', 'ic', 'epfNo', 'socsoNo', 'taxNo', 'bank'].map((k) => [k, cut(b.staff?.[k], 100)]));
    const NAME = { basic: 'Basic salary', allowance: 'Allowance', overtime: 'Overtime', bonus: 'Bonus', unpaid: 'Unpaid leave', epf: 'EPF', socso: 'SOCSO', eis: 'EIS', pcb: 'PCB', other: 'Other deduction' };
    const read = (keys, from) => Object.fromEntries(keys.map((k) => [k, amount(from?.[k], NAME[k])]));
    d.pay = read(EARN, b.pay); d.held = read(HELD, b.held); d.employer = read(EMPLOYER, b.employer);
    if (!(d.pay.basic > 0)) fail('Enter the basic salary.');
    d.totalRm = slipTotals(d).net; if (d.totalRm < 0) fail('Deductions are higher than the pay.');
    return d;
  }
  d.lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 60).map((l) => ({ text: cut(l?.text, 300), qty: amount(l?.qty === '' || l?.qty === undefined ? 1 : l.qty, 'Quantity', 1e6), price: type === 'delivery' ? 0 : amount(l?.price, 'Price') })).filter((l) => l.text);
  if (!d.lines.length) fail('Add at least one line with a description.');
  if (d.lines.some((l) => !(l.qty > 0))) fail('Quantity must be above 0.');
  if (['invoice', 'quotation'].includes(type) && b.due) { d.due = day(b.due, type === 'invoice' ? 'Due date' : 'Valid until date'); if (d.due < d.date) fail('The due date can\'t be before the document date.'); }
  if (['receipt', 'voucher'].includes(type)) d.method = cut(b.method, 60);
  if (['invoice', 'receipt', 'delivery'].includes(type)) d.ref = cut(b.ref, 60);
  d.subRm = round2(d.lines.reduce((n, l) => n + round2(l.qty * l.price), 0));
  d.discountRm = type === 'delivery' ? 0 : amount(b.discountRm, 'Discount'); if (d.discountRm > d.subRm) fail('The discount is higher than the total.');
  d.taxPct = ['invoice', 'quotation', 'receipt'].includes(type) ? amount(b.taxPct, 'SST', 100) : 0;
  d.taxRm = round2(((d.subRm - d.discountRm) * d.taxPct) / 100); d.totalRm = round2(d.subRm - d.discountRm + d.taxRm);
  if (type !== 'delivery' && !(d.totalRm > 0)) fail('The total must be above RM0.');
  return d;
}

export function nextNo(docs, type, date) {
  const head = `${DOCS[type].prefix}-${date.slice(0, 4)}-`;
  const last = docs.reduce((n, d) => (d.no.startsWith(head) ? Math.max(n, Number(d.no.slice(head.length))) : n), 0);
  return head + String(last + 1).padStart(4, '0');
}
