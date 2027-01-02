// Jambatan ke CPaSS, laman penghantaran eBay. CPaSS tiada API untuk app luar, jadi kau yang menekan Quote, label dan pickup di sana.
// App menyediakan setiap butiran borang, mengingatinya untuk order seterusnya, dan menjejak langkah, kos serta baki.
// Nama dan alamat pembeli tak dibaca atau disimpan: CPaSS mengambilnya sendiri daripada eBay.
import { UserError, str } from './core.js';
import { carryOf } from './carry.js';
import { GUIDE } from './guide.js';
import { suggestHs } from './hs.js';
import { nowLocal } from './ledger.js';
import { cutTitle } from './listing.js';
import { guessWeight, rateFor } from './shipping.js';

export const LIMIT = { minKg: 0.1, maxKg: 5, min: [15, 10, 10], side: 60, sum: 90 };
const DAY = 864e5; const SENT = 20; const PREP = 40; const SETUP = ['cpass', 'quantium', 'balance', 'pickup'];
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100; const round3 = (n) => Math.round(n * 1000) / 1000;

// Negara asal: yang biasa di atas, kemudian semua ikut abjad.
const USUAL = 'CN MY JP TH ID TW KR VN SG IN'.split(' ');
const ALL = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');
const named = new Intl.DisplayNames(['en'], { type: 'region' }); const nameOf = (c) => ({ HK: 'Hong Kong', MO: 'Macao', MM: 'Myanmar', PS: 'Palestine' })[c] || named.of(c);
const PLACES = (() => { const rest = ALL.filter((c) => !USUAL.includes(c)).map((c) => [c, nameOf(c)]).sort((a, b) => a[1].localeCompare(b[1])); return [...USUAL.map((c) => [c, nameOf(c)]), ...rest]; })();
const CODE = new Map(PLACES.flatMap(([c, n]) => [[c.toLowerCase(), c], [n.toLowerCase(), c]])); CODE.set('usa', 'US').set('uk', 'GB').set('korea', 'KR').set('korea, republic of', 'KR').set('great britain', 'GB');

const own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const num = (v, name, min, max) => { if (v === '' || v === null || v === undefined) return null; const n = typeof v === 'object' ? NaN : Number(v); if (!Number.isFinite(n) || n < min || n > max) throw new UserError(`${name} must be between ${min} and ${max}.`); return n; };
const usdOf = (a) => { for (const [v, c] of a ? [[a.value, a.currency], [a.convertedFromValue, a.convertedFromCurrency]] : []) if (c === 'USD' && v !== undefined && Number.isFinite(Number(v))) return Number(v); return null; };
const day = (iso) => nowLocal(new Date(iso)).slice(0, 10);

export function createCpass({ db, save, tools, ebay, orders, orderOf, stateOf, itemOf, live, keep, quietly }) {
  const box = () => { const c = (db.cpass ??= {}); c.items ??= {}; c.orders ??= {}; return c; }; const peek = () => db.cpass || {};
  const keyOf = (l) => itemOf(l)?.id || `E${str(l.legacyItemId, 20).replace(/\D/g, '')}`;

  // Apa yang borang CPaSS minta bagi satu barang. Yang kau dah simpan diutamakan; selainnya cadangan yang ditanda sebagai cadangan.
  function goods(key, title, it) {
    const m = own(peek().items, key) || {}; const said = it?.listing.aspects || {}; const told = Object.entries(said).find(([k, v]) => v && /country.*(?:origin|manufactur)|^made in$/i.test(k));
    const guess = it ? guessWeight(it) : guessWeight({ name: title, listing: {}, facts: {} }); const packed = it?.packedKg || m.kg || null; const whole = packed || guess.kg;
    return { key, title, name: m.name ?? cutTitle(title, 60).replace(/[^\x20-\x7e]/g, '').trim(), named: Boolean(m.name), origin: m.origin ?? CODE.get(String(told?.[1] || '').toLowerCase()) ?? '', hs: m.hs || '', hsTip: suggestHs(title), netKg: m.netKg ?? null, netTip: round3(Math.max(0.01, Math.min(whole, Math.round((whole * 1000 - 40) / 11) / 100))), kg: packed, kgTip: guess.kg, l: m.l ?? null, w: m.w ?? null, h: m.h ?? null, carry: it?.carryOk ? null : carryOf(title) };
  }
  const booked = (r) => Boolean(r.entry) && db.ledger.some((e) => e.id === r.entry);
  const lacks = (g) => [!g.origin && 'Country of origin', !g.hs && 'HS code', !g.named && 'Item name'].filter(Boolean);

  const baseRm = (kg) => rateFor(Math.max(kg, LIMIT.minKg), db.settings.shipExtraPct, 0); const estRm = (kg) => rateFor(Math.max(kg, LIMIT.minKg), db.settings.shipExtraPct, db.settings.shipFlatRm);
  function parcel(raw) {
    const o = orderOf(raw); const r = own(peek().orders, o.id) || {}; const lines = (raw.lineItems || []).map((l, i) => { const cost = usdOf(l.discountedLineItemCost || l.lineItemCost) ?? (l.deliveryCost?.shippingCost ? null : usdOf(l.total)); const q = o.lines[i].qty; return { ...o.lines[i], ...goods(keyOf(l), o.lines[i].title, itemOf(l)), unitUsd: cost === null ? null : round2(cost / q) }; });
    const one = lines.length === 1 && lines[0].qty === 1 ? lines[0] : null; const sum = lines.reduce((n, l) => n + (l.kg || l.kgTip) * l.qty, 0);
    const kg = r.kg ?? one?.kg ?? null; const size = ['l', 'w', 'h'].map((k) => r[k] ?? one?.[k] ?? null); const use = kg ?? round3(sum); const est = estRm(use);
    const quoted = r.quoteRm > 0; const steps = { ready: Boolean(r.ready), quote: quoted, label: Boolean(r.label), pickup: Boolean(r.pickup), sent: o.state === 'sent' };
    const care = [...new Map(lines.filter((l) => l.carry).map((l) => [l.carry.text, l.carry])).values()].map((c) => ({ level: c.level, text: c.text }));
    const total = size.reduce((n, x) => n + (x || 0), 0); if (use > LIMIT.maxKg) care.push({ level: 'no', text: `This is over the ${LIMIT.maxKg} kg limit for Ship via Quantium.` }); if (Math.max(...size.map(Number)) > LIMIT.side || total > LIMIT.sum) care.push({ level: 'no', text: `Too big for Ship via Quantium. The longest side can be ${LIMIT.side} cm, and length + width + height ${LIMIT.sum} cm.` });
    return { id: o.id, at: o.at, due: o.due, late: o.late, soon: o.soon, totalRm: o.totalRm, lines, one: Boolean(one), kg, kgTip: round3(sum), l: size[0], w: size[1], h: size[2], estRm: est, quoteRm: quoted ? r.quoteRm : null, diffRm: quoted && est !== null ? round2(r.quoteRm - est) : null, tracking: r.tracking || '', pickup: r.pickup || '', paid: booked(r), steps, next: ['ready', 'quote', 'label', 'pickup', 'sent'].find((k) => !steps[k]) || null, lacks: [...new Set(lines.flatMap(lacks)), ...(size.every(Boolean) ? [] : ['Parcel size']), ...(kg ? [] : ['Packed weight'])], care };
  }

  // Baki Orange Connex yang kau masukkan, tolak quote yang direkod selepas itu, berbanding order yang masih menunggu label.
  function balanceOf(rows) {
    const need = round2(rows.filter((r) => !r.quoteRm).reduce((n, r) => n + (r.estRm || 0), 0)); const b = peek().balance; if (!b) return { leftRm: null, needRm: need, at: null, short: false };
    const spent = Object.values(peek().orders || {}).filter((r) => r.quoteRm > 0 && r.quotedAt > b.at).reduce((n, r) => n + r.quoteRm, 0); const left = round2(b.rm - spent); return { leftRm: left, needRm: need, at: b.at, short: left < need };
  }
  // Beza purata antara quote sebenar dan jadual kadar. Tetapan hanya berubah bila kau menekan butang.
  function learn() {
    const q = Object.values(peek().orders || {}).filter((r) => r.quoteRm > 0 && r.quoteKg > 0 && baseRm(r.quoteKg)).sort((a, b) => b.quotedAt.localeCompare(a.quotedAt)).slice(0, 10); if (q.length < 2) return null;
    const flat = round2(Math.max(0, q.reduce((n, r) => n + r.quoteRm - baseRm(r.quoteKg), 0) / q.length)); return Math.abs(flat - db.settings.shipFlatRm) < 0.5 ? null : { n: q.length, flatRm: flat, nowRm: db.settings.shipFlatRm };
  }
  const waiting = async () => (await orders()).filter((o) => stateOf(o) === 'ship').map(parcel).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
  const brief = (list) => { const rows = list.filter((o) => stateOf(o) === 'ship').map(parcel); return { short: balanceOf(rows).short, refuse: live().filter((i) => !i.carryOk && carryOf(i.listing.title)?.level === 'no').length }; };

  async function board() {
    const rows = await waiting(); const done = db.settings.guide || []; const mine = live().map((it) => ({ it, g: goods(it.id, it.listing.title, it) })); const todo = mine.filter(({ g }) => lacks(g).length);
    return { rows, balance: balanceOf(rows), learn: learn(), places: PLACES, limit: LIMIT, today: nowLocal().slice(0, 10), setup: GUIDE.setup.filter((x) => SETUP.includes(x.id)).map((x) => ({ id: x.id, title: x.title, text: x.text, link: x.link || null, done: done.includes(x.id) })),
      prep: todo.slice(0, PREP).map(({ it, g }) => ({ ...g, img: it.listing.images[0] || it.ebayResults[0]?.image || null, lacks: lacks(g) })), prepMore: Math.max(0, todo.length - PREP), prepDone: mine.length - todo.length,
      refuse: mine.filter(({ g }) => g.carry).map(({ it, g }) => ({ id: it.id, title: it.listing.title, ...g.carry })).sort((a, b) => (b.level === 'no') - (a.level === 'no')) };
  }
  // Tracking yang CPaSS dah hantar ke eBay. Dibaca terus dan disimpan dalam memori sahaja.
  async function sent() {
    const rows = (await orders()).filter((o) => stateOf(o) === 'sent' && Date.now() - Date.parse(o.creationDate) < 60 * DAY).sort((a, b) => b.creationDate.localeCompare(a.creationDate)).slice(0, SENT); const queue = rows.map((o, i) => [o, i]); const out = [];
    await Promise.all(Array.from({ length: 4 }, async () => { for (let x; (x = queue.shift());) {
      const [o, i] = x; const got = await quietly(() => keep('track:' + o.orderId, () => ebay.shipments(o.orderId)));
      const r = own(peek().orders, o.orderId) || {}; out[i] = { id: str(o.orderId, 60), quoteRm: r.quoteRm > 0 ? r.quoteRm : null, paid: booked(r), title: str(o.lineItems?.[0]?.title, 200), more: Math.max(0, (o.lineItems?.length || 0) - 1), error: got.error || null, parcels: (got.value || []).map((f) => ({ no: str(f.shipmentTrackingNumber, 60), carrier: str(f.shippingCarrierCode, 40), at: f.shippedDate || null })).filter((f) => f.no) };
    } }));
    return { rows: out };
  }

  // ---- Simpan
  const SIZES = [['l', 'Length'], ['w', 'Width'], ['h', 'Height']];
  function readGoods(b) {
    const name = str(b.name, 100).replace(/[‘’]/g, '\'').replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' '); if (/[^\x20-\x7e]/.test(name)) throw new UserError('Write the item name in English, with plain letters and numbers.'); if (name && name.length < 3) throw new UserError('Write what the item is, such as "Rubber watch strap".');
    const origin = str(b.origin, 2).toUpperCase(); if (origin && !ALL.includes(origin)) throw new UserError('Choose the country from the list.');
    const hs = str(b.hs, 20).replace(/[\s.-]/g, ''); if (hs && !/^\d{6,10}$/.test(hs)) throw new UserError('An HS code has 6 to 10 digits.');
    return { name, origin, hs: hs && [hs.slice(0, 4), hs.slice(4, 6), hs.slice(6)].filter(Boolean).join('.'), netKg: num(b.netKg, 'Net weight', 0.001, 30) };
  }
  const readBox = (b) => ({ kg: num(b.kg, 'Packed weight', 0.001, 30), ...Object.fromEntries(SIZES.map(([k, name]) => [k, num(b[k], name, 1, 200)])) });
  const put = (key, x) => { const all = box().items; const was = own(all, key) || {}; all[key] = Object.fromEntries(Object.entries({ ...was, ...x }).filter(([, v]) => v !== null && v !== '')); };
  const weigh = (key, kg) => { const it = db.items.find((i) => i.id === key); if (it) { if (kg) it.packedKg = kg; } else put(key, { kg }); }; // berat sebenar juga membetulkan kos pos produk tu
  // Order lama dan produk yang dah dipadam dibuang, supaya fail kekal kecil.
  function tidy(list) {
    const c = box(); const ids = new Set(list.map((o) => o.orderId)); const have = new Set(db.items.map((i) => i.id)); const seen = new Set(list.flatMap((o) => (o.lineItems || []).map(keyOf)));
    for (const [k, r] of Object.entries(c.orders)) if (!ids.has(k) && !(Date.now() - Date.parse(r.at) < 120 * DAY)) delete c.orders[k]; for (const k of Object.keys(c.items)) if (!have.has(k) && !seen.has(k)) delete c.items[k];
  }
  async function pick(id) { const list = await orders(); const o = list.find((x) => x.orderId === str(id, 60)); if (!o) throw new UserError('Order not found. Refresh the page.', 404); tidy(list); const all = box().orders; const r = own(all, o.orderId) || (all[o.orderId] = { at: new Date().toISOString() }); return { o, r }; }

  async function route(m, p, b) {
    const get = m === 'GET'; const post = m === 'POST';
    if (p === '/api/desk/cpass' && get) return board();
    if (p === '/api/desk/cpass/sent' && get) return sent();
    if (!post) throw new UserError('Not found.', 404);
    if (p === '/api/desk/cpass/parcel') {
      const list = Array.isArray(b.lines) ? b.lines.slice(0, 40).map((x) => ({ key: str(x?.key, 30), ...readGoods(x || {}) })) : []; const size = readBox(b); const { o, r } = await pick(b.id); const keys = (o.lineItems || []).map(keyOf); if (list.some((x) => !keys.includes(x.key))) throw new UserError('That item isn\'t in this order. Refresh the page.', 409);
      for (const { key, ...x } of list) put(key, x); for (const [k, v] of Object.entries(size)) if (v === null) delete r[k]; else r[k] = v;
      if (keys.length === 1 && (Number(o.lineItems[0].quantity) || 1) === 1) { weigh(keys[0], size.kg); put(keys[0], { l: size.l, w: size.w, h: size.h }); }
      save(); return board();
    }
    if (p === '/api/desk/cpass/item') {
      const key = str(b.key, 30); const it = live().find((i) => i.id === key); if (!it) throw new UserError('That listing isn\'t live on eBay.', 404); const x = readGoods(b); const size = readBox(b);
      weigh(key, size.kg); put(key, { ...x, l: size.l, w: size.w, h: size.h }); save(); return board();
    }
    if (p === '/api/desk/cpass/step') {
      const quote = 'quoteRm' in b ? num(b.quoteRm, 'Quote', 0.01, 10000) : undefined; const tracking = 'tracking' in b ? str(b.tracking, 60).replace(/[\s-]/g, '').toUpperCase() : undefined; const pickup = 'pickup' in b ? str(b.pickup, 10) : undefined;
      if (tracking && !/^[A-Z0-9]{6,50}$/.test(tracking)) throw new UserError('Tracking numbers only have letters and numbers. Check it again.'); if (pickup && !(/^\d{4}-\d\d-\d\d$/.test(pickup) && Number.isFinite(Date.parse(pickup)))) throw new UserError('Choose a valid pickup date.');
      const { o, r } = await pick(b.id); for (const k of ['ready', 'label']) if (k in b) r[k] = b[k] === true;
      if (quote === null) { delete r.quoteRm; delete r.quotedAt; delete r.quoteKg; } else if (quote !== undefined) { const x = parcel(o); Object.assign(r, { quoteRm: round2(quote), quotedAt: r.quoteRm > 0 ? r.quotedAt : new Date().toISOString(), quoteKg: x.kg ?? x.kgTip, ready: true }); }
      if (tracking !== undefined) { if (tracking) Object.assign(r, { tracking, label: true }); else delete r.tracking; } if (pickup !== undefined) { if (pickup) Object.assign(r, { pickup, label: true }); else delete r.pickup; }
      save(); return board();
    }
    if (p === '/api/desk/cpass/balance') { const rm = num(b.rm, 'Balance', 0, 1e6); if (rm === null) throw new UserError('Enter the balance you see in Orange Connex.'); box().balance = { rm: round2(rm), at: new Date().toISOString() }; save(); return board(); }
    if (p === '/api/desk/cpass/extra') { const x = learn(); if (!x) throw new UserError('The setting already matches your quotes.', 409); db.settings = { ...db.settings, shipFlatRm: Math.min(100, x.flatRm) }; save(); return board(); }
    if (p === '/api/desk/cpass/expense') {
      const { o, r } = await pick(b.id); if (!(r.quoteRm > 0)) throw new UserError('Enter the quote first.'); if (booked(r)) throw new UserError('This is already in Money.', 409);
      r.entry = tools.spend({ amountRm: r.quoteRm, category: 'postage', at: `${day(r.quotedAt)}T${nowLocal(new Date(r.quotedAt)).slice(11, 16)}`, note: `CPaSS label for eBay order ${o.orderId}` }).id; save(); return board();
    }
    throw new UserError('Not found.', 404);
  }
  // Kau dah tanya Orange Connex dan mereka terima barang ni. Tak menyentuh listing, jadi kelulusan kekal.
  function allow(b) { const it = db.items.find((i) => i.id === str(b.id, 30)); if (!it) throw new UserError('Product not found.', 404); if (b.on === true) it.carryOk = true; else delete it.carryOk; save(); return { ok: true }; }
  return { route, brief, allow };
}
