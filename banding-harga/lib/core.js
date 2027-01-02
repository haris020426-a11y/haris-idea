// Semua logik barang, listing, stok dan duit. Dikongsi oleh server PC dan versi phone.
import { GOAL, agentPrice, analyse, channel, costLimit, newPrice, decide, enough, priceForMargin, profitCheck, shipSafe } from './pricing.js';
import { noteSold, pushRank, saleInfo } from './sales.js';
import { cutTitle, fromShare, isShopee, makeDescription, nameFromLink, popularWords, shopeeKey } from './listing.js';
import { CATEGORIES, DOCS, EARN, makeDoc, nextNo, sameReceipt, suggestDeductions, tidyFound, yearOf } from './books.js';
import { TYPES as ENTRY_TYPES, nowLocal, periodOf, readSpan, report, stockOf, stocks, validAt } from './ledger.js';
import { averageName, averageOf, pickPrice } from './average.js';
import { demoSearch } from './demo.js';
import { orderHealth, orderRows } from './orders.js';
import { planOf } from './plan.js';
import { checkKind, checkSafety, POLICY, twins, VOUCH } from './safety.js';
import { weighed } from './weights.js';
import { GUIDE, STEPS } from './guide.js';
import { RATES } from './shipping.js';
import { closest, daysAgo, factsFrom, CATS, groupSold, merge, parseSold, rankActive, shopWords, soldUrl, unitsIn } from './sold.js';
import { itemNo, sellersOf, similar } from './rivals.js';

export const LOOKS = ['stardust', 'burgundy', 'pearl', 'nebula', 'clear', 'midnight', 'broadsheet', 'terminal', 'batik', 'pop', 'cotton', 'kopitiam']; // tema; sama dengan public/themes.js
const LABELS = { usdMyr: 'USD rate', ebayFeePct: 'eBay fee', ebayFxPct: 'Conversion cost', ebayFixedUsd: 'eBay fixed fee', shopeeFeePct: 'Shopee fee', shopeeFixedRm: 'Shopee fixed fee', usDutyPct: 'US import duty', shipExtraPct: 'SpeedPAK rate change', shipFlatRm: 'Extra per parcel', shopeePostRm: 'Shopee delivery in Malaysia', promoPct: 'Promoted Listings fee', minProfitRm: 'Minimum profit', marginMin: 'Minimum margin', marginMax: 'Maximum margin', lowStock: 'Low stock alert' };
const DAYS = 21; // eBay: jadual paling jauh tiga minggu
const hex = (n) => [...globalThis.crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export class UserError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

const num = (v, name, { min = 0, max = 1e7 } = {}) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new UserError(`${name} is not valid.`);
  return n;
};
export const str = (v, max) => (typeof v === 'object' ? '' : String(v ?? '').trim().slice(0, max));
const link = (v, name) => {
  const s = str(v, 2000);
  if (!s) return '';
  let u;
  try { u = new URL(s); } catch { throw new UserError(`${name} is not a valid link.`); }
  if (u.protocol !== 'https:') throw new UserError(`${name} must start with https://`);
  return u.href;
};

// Satu barang dalam senarai. Yang hanya dipakai di halaman produk (penerangan, nasihat, petua) ditinggalkan, supaya ratusan draf tetap ringan di phone.
function lite(x) {
  const { options, general, atMarket, budget, ship, ebay, ...a } = x.analysis; const { description, ...listing } = x.listing;
  return { ...x, listing, analysis: { ...a, ...(options && { options: options.map((o) => ({ price: o.price, targetMargin: o.targetMargin })) }), ...(general && { general: { price: general.price, kind: general.kind, pct: general.pct } }) },
    ebayResults: x.ebayResults.slice(0, 1), check: x.check && { level: x.check.level }, sale: { ...x.sale, days: [], ups: [] }, safety: x.safety && { level: x.safety.level, stop: x.safety.stop, care: x.safety.care, full: x.safety.full },
    aspectDefs: undefined, categoryOptions: undefined, advice: undefined, facts: undefined, specs: undefined, autoDescription: undefined, words: [], light: true };
}

export function createCore({ db, save, photos, ebay, shopee, affiliate, isLive, isImage, readImage, dropImages, reader, hash }) {
  const id4 = (p) => p + hex(4);
  const market = new Map(); // hasil carian eBay, dalam memori sejam sahaja; tak disimpan ke fail
  const maxTitle = (it) => (it.target === 'ebay' ? 80 : 120);
  // Butiran kategori eBay disimpan sekali sahaja, bukan dalam setiap barang: 100 draf sehari kongsi kategori yang sama.
  const defsOf = (it) => db.aspects?.[it.listing.categoryId]?.defs || it.aspectDefs || null;
  const idIn = (url) => /\/itm\/(\d{9,15})/.exec(url || '')?.[1];
  const mySales = () => { const by = new Map(); for (const e of db.ledger) if (e.type === 'sale' && e.itemId) { if (!by.has(e.itemId)) by.set(e.itemId, []); by.get(e.itemId).push(e); } for (const a of by.values()) a.sort((x, y) => y.at.localeCompare(x.at)); return by; };
  // Bila barang ni terakhir dibeli di eBay, dan sama ada ia patut dipush dulu. ROI tanpa kos pos menipu, jadi ia dianggap belum diketahui.
  function saleOf(it, analysis, stop, sales = mySales()) {
    const f = it.fromSold; const real = it.ebayResults.filter((r) => !r.demo); const from = f?.live ? real.slice(0, 1) : real;
    const sale = saleInfo(from.map((r) => idIn(r.url)).filter(Boolean), { dates: db.soldDates, log: db.soldLog, lists: f?.live ? db.sold || [] : [], exact: real.map((r) => r.sold).filter(Boolean), own: sales.get(it.id) || [] }, nowLocal().slice(0, 10));
    const monthly = f ? (f.live ? f.monthly ?? null : f.n) : null; const p = analysis.chosen || analysis.recommended;
    return { ...sale, sold: f?.live ? f.n : null, monthly, ended: Boolean(f?.live && db.soldLog?.[idIn(from[0]?.url)]?.ended), push: pushRank({ sale, monthly, sold: f?.live ? f.n : 0, roi: it.target !== 'ebay' || analysis.shipRm > 0 || it.shippingRm != null ? p?.roiPct ?? null : null, stop }) };
  }
  // Untung dalam RM yang kau anggap memadai, dari peraturan Daily AI. Ia terpakai di semua halaman supaya jawapannya sama.
  const goal = () => ({ min: db.agent?.minProfit ?? GOAL.minProfit, roi: db.agent?.minRoi ?? GOAL.minRoi });
  const rules = (s = db.settings) => ({ ...s, okProfitRm: goal().min, okRoi: goal().roi });
  // full = semua butiran untuk halaman produk. Dalam senarai, bahagian yang berat ditinggalkan supaya halaman ringan.
  // shared = perkara yang sama untuk semua barang (stok, jualan, barang serupa), dikira sekali bagi satu senarai.
  const shared = () => ({ sales: mySales(), stock: stocks(db.ledger), pool: weighed(db.items), peers: twins(db.items) });
  const view = (it, full = true, s = shared()) => {
    const analysis = analyse(it, rules(), s.pool); const stock = s.stock(it.id); const safety = checkSafety(it, { peers: s.peers, stock, market: it.ebaySource === 'demo' ? null : analysis.market });
    const real = it.ebaySource === 'demo' ? { ...analysis, market: null } : analysis; const at = analysis.chosen ? it.listing.price : analysis.recommended?.price;
    if (analysis.ship) analysis.ship.safe = shipSafe(it, analysis, rules());
    const all = { ...it, analysis, advice: decide(it, analysis, rules()), check: profitCheck(at, real, it.target, rules()), sale: saleOf(it, analysis, safety?.level === 'stop', s.sales), hash: hash(it), stock, safety, missing: missing(it, safety, analysis), unsaid: unsaid(it) };
    if (!full) return lite(all);
    return { ...all, aspectDefs: defsOf(it), words: popularWords(it.ebayResults.filter((r) => !r.demo && (!r.manual || r.sold)).map((r) => r.title), it.listing.title) };
  };
  // Harga yang app cadangkan. Bila AI harian dihidupkan, untung minimumnya terpakai untuk semua harga eBay automatik.
  // Draf lama yang belum dibanding dengan penjual lain kekal ikut harga terendah yang cukup untung.
  const suggest = (it, a) => (a.recommended && it.target === 'ebay' && (it.agent || db.agent?.on) ? (it.agent && it.comparedAt ? newPrice(a, goal(), it.target, rules()) : agentPrice(a, goal(), it.target, rules(), Boolean(it.agent))).price : a.recommended?.price ?? null);
  const heft = (r) => { const l = db.soldLog?.[r.id]; const g = r.g || l?.g; const cat = r.cat || l?.cat; return { ...(g && { g }), ...(cat && { cat }) }; }; // petunjuk berat dari eBay
  const blankOf = (r, priceRm = null) => ({ target: 'ebay', name: r.title, fromSold: heft(r), facts: { features: [], box: [] }, listing: { title: '', price: null, aspects: {} }, ebayResults: [{ totalUsd: r.totalUsd }], shopeePrice: priceRm, costRm: null, packedKg: null, shippingRm: null, otherRm: null });
  // Satu baris Best sellers: tarikh terjual dari halaman yang kau tampal, harga Shopee, dan untung pada harga eBay tu.
  const seenOf = (g) => ({ priceRm: g.priceRm, at: new Date().toISOString(), ...(g.from && { from: g.from, left: g.left || 0, title: averageName(g.from) }), ...(g.url && { url: g.url }) });
  const shopeeOf = (r) => db.shopeeSeen?.[r.id] || (r.auto?.priceRm > 0 ? { ...r.auto, auto: true } : null);
  const dress = ({ auto, ...r }) => {
    const shop = shopeeOf({ ...r, auto });
    const a = analyse(blankOf(r, shop?.priceRm ?? null), rules(), db.items); const m = a.atMarket;
    const calc = m ? { profitRm: m.profitRm, marginPct: m.marginPct, roiPct: m.roiPct, level: m.profitRm <= 0 ? 'no' : !enough(m, rules()) || m.profitRm < db.settings.minProfitRm ? 'thin' : 'go' } : { byProfit: Boolean(a.budget?.byProfit), most: a.budget?.most ?? null, best: a.budget?.best ?? null };
    const kind = checkKind(r.title); const risk = kind.stop[0] ? { level: 'stop', text: kind.stop[0].text } : kind.care[0] ? { level: 'care', text: kind.care[0].text } : null;
    const sale = saleInfo([r.id], { dates: db.soldDates, log: db.soldLog, lists: db.sold || [] }, nowLocal().slice(0, 10));
    return { ...r, risk, last: db.soldDates?.[r.id] || null, sale, push: pushRank({ sale, monthly: r.monthly, sold: r.sold, roi: a.shipRm > 0 ? m?.roiPct ?? null : null, stop: risk?.level === 'stop' || a.budget?.most <= 0 }), find: shopWords(r.title), units: unitsIn(r.title), shopee: shop, looked: Boolean(auto), calc: { ...calc, postRm: a.postRm ?? a.budget?.postRm ?? 0, okRm: goal().min, okRoi: goal().roi, kg: a.ship?.rateRm ? a.ship.kg : null, shipRm: a.ship?.rateRm ?? null, over: a.ship?.over ? a.ship.kg : null, big: Boolean(a.ship?.big), rough: a.ship?.guess?.sure === 'low' } };
  };
  const dressed = (s) => ({ ...s, rows: s.rows.map(dress), auto: affiliate.hasKeys });
  const inMarket = (id) => { for (const s of [...market.values()].reverse()) { const r = s.rows.find((x) => x.id === id); if (r) return r; } throw new UserError('That result has expired. Search again.', 409); };
  const keepDates = (dates) => {
    const today = nowLocal().slice(0, 10); const all = { ...db.soldDates }; let n = 0;
    for (const [id, d] of Object.entries(dates)) if (!(all[id] >= d)) { all[id] = d; n++; }
    db.soldDates = Object.fromEntries(Object.entries(all).filter(([, d]) => daysAgo(d, today) <= 120).sort((x, y) => y[1].localeCompare(x[1])).slice(0, 3000)); return n;
  };
  // Penerangan ikut butiran secara automatik, selagi kau belum ubah sendiri.
  const describe = (it, force) => {
    const l = it.listing;
    if (!force && l.description && l.description !== it.autoDescription) return;
    l.description = it.autoDescription = makeDescription(it, db.settings.listingNote);
  };
  const setSource = (it) => { const r = it.ebayResults; it.ebaySource = !r.length ? null : r.some((x) => x.demo) ? 'demo' : r.some((x) => !x.manual) ? 'live' : 'manual'; };
  const useOffer = (it, id) => { const o = it.shopeeOffers.find((x) => x.id === id); it.shopeeUsed = o?.id || null; it.shopeePrice = o?.priceRm ?? null; it.shopeeUrl = o?.url || it.shopeeUrl; };
  // Harga cadangan ikut kos yang terbaru, selagi kau belum ubah harga tu sendiri.
  const reprice = (it) => {
    if (it.autoPrice == null) return;
    if (it.listing.price !== it.autoPrice) { it.autoPrice = null; return; }
    const a = analyse(it, rules(), db.items); const p = suggest(it, a) ?? a.budget?.price;
    if (p > 0) it.listing.price = it.autoPrice = p;
  };
  // Butiran barang diambil dari listing eBay yang laku tu, supaya kau tak perlu taip. Yang kau dah isi tak disentuh.
  // Nombor siri, negara asal, tarikh luput dan berat tak disalin: itu mesti datang dari barang kau sendiri.
  const NOT_MINE = /^(?:upc|ean|isbn|gtin|mpn|manufacturer part number|.*warranty.*|.*country.*|california.*|.*expir.*|.*weight.*|unit (?:quantity|type)|custom bundle|bundle description|.*modif.*|.*personali[sz].*|signed.*|autograph.*|certification.*|.*grade.*|seller.*)$/i;
  function fillSpecs(it) {
    if (!it.specs?.length) return; const have = new Map(it.specs.map((x) => [x.name.toLowerCase(), x.value.replace(/\s+/g, ' ').trim()])); const l = it.listing; const put = [];
    for (const d of defsOf(it) || []) {
      if (l.aspects[d.name] || NOT_MINE.test(d.name)) continue; let v = have.get(d.name.toLowerCase()); if (!v || v.length > 50 || /^(?:does not apply|n\/?a|see description|not specified|unknown|none|-+)$/i.test(v)) continue;
      const known = d.values.find((x) => x.toLowerCase() === v.toLowerCase()); if (known) v = known; else if (d.only) continue;
      if (d.name === 'Brand' && !/^(?:unbranded|no brand)$/i.test(v) && !l.title.toLowerCase().includes(v.toLowerCase())) continue; // jenama penjual lain, bukan jenama barang
      l.aspects[d.name] = v; put.push(d.name);
    }
    if (put.length) it.specsUsed = [...new Set([...(it.specsUsed || []), ...put])];
  }
  // Teruskan = siapkan listing. Publish masih perlukan kelulusan.
  async function build(it) {
    const a = analyse(it, rules(), db.items); const l = it.listing;
    it.decision = 'proceed'; it.status = 'draft';
    l.title ||= cutTitle(it.name, maxTitle(it));
    if (!(l.price > 0) && a.recommended) l.price = suggest(it, a);
    describe(it); save();
    if (it.target === 'ebay' && ebay.hasKeys && !l.categoryId) {
      try { await setCategory(it, l.title); it.categoryError = null; } catch (e) { it.categoryError = e.message; }
      const id = idIn(it.ebayResults[0]?.url);
      if (!it.specs && it.fromSold && id && ebay.specs) { try { it.specs = await ebay.specs(it.fromSold.ref || `v1|${id}|0`); } catch { /* tiada butiran: kau isi sendiri */ } }
      fillSpecs(it); describe(it); save();
    }
  }
  const track = (rows) => noteSold((db.soldLog ??= {}), rows, new Date().toISOString(), new Set([...db.items.map((i) => idIn(i.ebayResults[0]?.url)), ...(db.agent?.ask || []).map((r) => r.id), ...(db.agent?.low || []).map((r) => r.id)]));
  // Listing aktif dari semua kategori. Satu kategori gagal tak hentikan yang lain, kecuali key ditolak atau had dicapai.
  // done = kategori yang dah siap sebelum kerja terhenti, supaya cubaan semula tak bermula dari awal.
  async function everyCategory(take, { pages = {}, done = {}, keep } = {}) {
    const parts = []; let bad = null;
    for (const c of CATS) {
      if (done[c.id]) { parts.push(done[c.id]); continue; }
      try { const p = await ebay.fromMalaysia({ category: c.id, words: c.words, take, ...(pages[c.id] ? { page: pages[c.id] } : {}) }); track(p.rows); parts.push(p); keep?.(c.id, p); } catch (e) { bad = e; if ([401, 403, 429].includes(e.status)) break; }
    }
    if (!parts.length) throw bad;
    return parts;
  }
  const madeFrom = (r) => db.items.find((i) => i.fromSold && i.ebayResults[0]?.url === r.url);
  // Draf daripada satu listing eBay yang laku. near = listing serupa, sebagai harga pasaran.
  // price dan shipRm = angka yang kau tetapkan sendiri; app tak ubah harga tu lagi.
  async function draftFrom(r, near, { q, at, shop, costRm, title, note, kg, price, shipRm }) {
    const it = newItem({ name: title || near.name, target: 'ebay' }); if (note) Object.assign(it, { agent: note, comparedAt: new Date(0).toISOString() });
    it.ebayQuery = q || r.title.split(/\s+/).slice(0, 5).join(' '); it.ebayAt = new Date(at).toISOString();
    it.ebayResults = [r, ...near.rows.filter((x) => x.id !== r.id)].slice(0, 30).map((x) => ({ id: id4('E'), title: x.title, url: x.url, image: x.img ?? x.image ?? null, priceUsd: x.priceUsd, shippingUsd: x.shippingUsd, totalUsd: x.totalUsd }));
    setSource(it); it.fromSold = { n: r.sold, live: true, monthly: r.monthly ?? null, ...(r.ref && { ref: r.ref }), ...heft(r) }; it.facts.features = factsFrom([r.title]);
    if (shop) { const o = { id: id4('S'), manual: !shop.auto, title: shop.title || 'Price you added', url: shop.url || null, priceRm: shop.priceRm, at: shop.at || new Date().toISOString(), ...(shop.from && { from: shop.from, left: shop.left || 0 }) }; it.shopeeOffers = [o]; useOffer(it, o.id); }
    if (costRm > 0) it.costRm = costRm; if (kg > 0) it.packedKg = kg; if (shipRm != null) it.shippingRm = shipRm;
    if (price > 0) { it.listing.price = price; it.autoPrice = null; } else { const first = analyse(it, rules(), db.items); it.listing.price = it.autoPrice = suggest(it, first) ?? first.budget?.price ?? null; }
    db.items.unshift(it); await build(it);
    return it;
  }
  // Apa yang AI harian boleh guna. Tiada jalan ke publish di sini.
  const tools = {
    // Untung satu listing pada harga pesaing yang dijumpai, dan harga paling rendah yang masih ikut peraturan kau.
    quote(it, totals) {
      const a = analyse({ ...it, ebayResults: totals.map((totalUsd) => ({ totalUsd })) }, rules(), db.items);
      return { ready: Boolean(a.ready), market: a.market, now: a.chosen || null, breakEven: a.breakEven ?? null, costRm: a.ready ? a.totalCostRm : null, buyRm: a.ready ? round2(a.costRm + (a.postRm || 0)) : null, low: a.ready ? agentPrice(a, goal(), 'ebay', rules(), true) : null, goal: goal() };
    },
    stock: (id) => stockOf(db.ledger, id).onHand,
    spend: (x) => addEntry({ ...x, type: 'expense' }),
    seenOf,
    async gather({ take = 100, ...opts }) {
      const parts = await everyCategory(take, opts); const rows = rankActive(parts.flatMap((x) => x.rows)); const rank = new Map(rows.map((r) => [r.id, dress(r).push.score]));
      return { checked: parts.reduce((n, x) => n + x.checked, 0), rows: rows.sort((x, y) => rank.get(y.id) - rank.get(x.id) || (y.monthly ?? 0) - (x.monthly ?? 0) || y.sold - x.sold) };
    },
    // Semak semula barang yang dah ada dalam app, untuk tahu bila ia terjual lagi. Kalau melebihi had, yang paling lama tak disemak didahulukan.
    async watch(extra = [], most = 700) {
      if (!ebay.soldNow) return 0; const today = nowLocal().slice(0, 10); const log = (db.soldLog ??= {});
      const ids = [...new Set([...db.items.filter((i) => i.fromSold?.live && i.decision !== 'skipped').map((i) => idIn(i.ebayResults[0]?.url)), ...extra])].filter((id) => id && !log[id]?.ended && !(log[id] && nowLocal(new Date(log[id].at)).slice(0, 10) === today)).sort((x, y) => (log[x]?.at || '').localeCompare(log[y]?.at || '')).slice(0, most);
      if (!ids.length) return 0; const { rows, ended } = await ebay.soldNow(ids.map((id) => ({ id, ref: log[id]?.ref }))); const n = track(rows);
      for (const id of ended) if (log[id]) log[id].ended = true;
      for (const i of db.items) if (i.fromSold?.live) Object.assign(i.fromSold, heft({ id: idIn(i.ebayResults[0]?.url) }));
      save(); return n;
    },
    owned: (r) => Boolean(madeFrom(r)),
    saleOf: (r) => { const d = dress(r); return { sale: d.sale, push: d.push, kg: d.calc.kg, rough: d.calc.rough }; },
    // Untuk Below target: pos dan berat satu barang, dan kadar yang sama dengan semua pengiraan lain.
    sizeUp(r, kg = null) { const { sale, push, calc: c } = dress(r); const s = kg > 0 ? analyse({ ...blankOf(r), packedKg: kg }, rules(), db.items).ship : null; return { sale, push, kg: kg ?? c.kg, shipRm: s ? s.rateRm ?? null : c.shipRm, rough: kg > 0 ? false : c.rough, over: c.over, big: c.big }; },
    rates() { const c = channel('ebay', rules()); return { rate: c.rate, keep: 1 - (c.feePct + c.dutyPct) / 100, fixedRm: c.fixedRm, postRm: db.settings.shopeePostRm || 0 }; },
    rules,
    async bring(ids) { let rows; let stop = null; try { rows = await ebay.items(ids); } catch (e) { rows = e.rows || []; stop = e; } track(rows); return { rows: rankActive(rows), stop }; },
    limit: (r) => costLimit(analyse(blankOf(r), rules(), db.items), goal(), rules()),
    // near = penjual lain yang jual barang yang sama. Harga pasaran ialah puratanya.
    priceFor(r, costRm, kg = null, near = []) { const b = blankOf(r, costRm); const x = analyse({ ...b, ebayResults: [...b.ebayResults, ...near], packedKg: kg }, rules(), db.items); return x.ship?.rateRm ? { ...newPrice(x, goal(), 'ebay', rules()), market: x.market } : null; },
    async rivals(r) {
      if (!ebay.search) return null; try { return (await this.sellers(r)).rows; } catch { return null; } // eBay tak menjawab: guna harga listing asal dulu, dan banding kemudian
    },
    async sellers(r) {
      const own = new Set([r.id, ...db.items.map((i) => i.listingId && String(i.listingId))].filter(Boolean)); const { rows, found } = await sellersOf((q) => ebay.search(q), r.title, own);
      return { found, rows: rows.slice(0, 20).map((x) => ({ ...x, url: itemNo(x.url) ? `https://www.ebay.com/itm/${itemNo(x.url)}` : null })) };
    },
    // Draf automatik yang belum live: ambil semula harga penjual lain seminggu sekali (esok kalau tiada yang serupa), kemudian harganya ikut purata yang baru. Hasilnya dicatat.
    // Bila app bermula: harga draf dikira semula ikut peraturan semasa, dan perbandingan yang tak sepadan lagi dibuang. Tiada panggilan ke eBay.
    recheck() {
      let cut = 0; for (const i of db.items) { if (!i.comparedAt || i.autoPrice == null || ['published', 'publishing'].includes(i.status) || i.ebayResults.length < 2) continue; const [first, ...rest] = i.ebayResults; const keep = rest.filter((x) => x.manual || similar(first.title, [x]).length); if (keep.length < rest.length) { cut += rest.length - keep.length; i.ebayResults = [first, ...keep]; } }
      if (this.repriceAll() + cut) save();
    },
    async compare(most = 150) {
      if (!ebay.search) return 0; const free = (i) => i.autoPrice != null && !['published', 'publishing'].includes(i.status) && i.ebayResults.length > 0;
      const old = db.items.filter((i) => i.target === 'ebay' && i.fromSold?.live && i.decision === 'proceed' && free(i) && !(Date.now() - Date.parse(i.comparedAt || 0) < (i.ebayResults.length > 1 ? 7 : 1) * 864e5)).slice(0, most); if (!old.length) return 0;
      const queue = [...old]; const log = { at: new Date().toISOString(), checked: 0, matched: 0, found: 0, error: null }; let stop = false;
      await Promise.all([0, 1, 2, 3].map(async () => {
        for (let i; !stop && (i = queue.shift());) {
          const first = i.ebayResults[0]; let got; try { got = await this.sellers({ id: idIn(first.url), title: first.title || i.name }); } catch (e) { log.error = e.message; if ([401, 403, 429].includes(e.status) || !log.checked) stop = true; continue; }
          log.checked++; log.found += got.found; if (got.rows.length) log.matched++; if (!free(i)) continue; // harga ditaip, atau diterbitkan, semasa menunggu eBay
          i.ebayResults = [first, ...got.rows.map((x) => ({ id: id4('E'), title: x.title, url: x.url, image: x.image, priceUsd: x.priceUsd, shippingUsd: x.shippingUsd, totalUsd: x.totalUsd }))]; i.comparedAt = new Date().toISOString();
        }
      }));
      db.compared = log; this.repriceAll(); save(); return old.length;
    },
    // Harga pasaran draf ialah listing yang laku tu sendiri, sama dengan yang dikira semasa memilih.
    make: async (r, offer, { title, near = null, ...x }) => { const it = await draftFrom(r, { name: cutTitle(title || r.title, 80), rows: near || [] }, { at: Date.now(), shop: offer, ...x }); it.comparedAt = new Date(near ? Date.now() : 0).toISOString(); if (x.price > 0) it.ownPrice = x.price; save(); return it; },
    // Kira semula semua harga automatik yang belum live. Harga yang kau taip sendiri tak disentuh.
    repriceAll() { let n = 0; for (const it of db.items) { if (it.decision !== 'proceed' || it.autoPrice == null || ['published', 'publishing'].includes(it.status)) continue; const old = it.listing.price; reprice(it); if (it.listing.price !== old) { it.status = 'draft'; n++; } } return n; },
  };
  const find = (id) => db.items.find((i) => i.id === id) || (() => { throw new UserError('Product not found.', 404); })();

  function applyInput(it, b) {
    if ('name' in b) it.name = str(b.name, 200);
    if (!it.name) throw new UserError('Enter a product name first.');
    if (b.vouch && typeof b.vouch === 'object') it.vouch = Object.fromEntries(Object.keys(VOUCH).map((k) => [k, k in b.vouch ? b.vouch[k] === true : it.vouch?.[k] === true]));
    if ('target' in b) {
      if (!['ebay', 'shopee'].includes(b.target)) throw new UserError('Invalid platform.');
      if (it.target && it.target !== b.target) { it.listing.price = null; it.listing.categoryId = ''; it.category = null; it.categoryOptions = null; it.aspectDefs = null; } // mata wang & kategori berbeza
      it.target = b.target;
    }
    if (b.facts) for (const k of ['features', 'box']) if (k in b.facts) it.facts[k] = String(b.facts[k] ?? '').split('\n').map((x) => str(x.replace(/^\s*[•*-]\s*/, ''), 200)).filter(Boolean).slice(0, 20);
    for (const [k, label] of [['costRm', 'Product cost'], ['shippingRm', 'Shipping cost'], ['otherRm', 'Other costs']]) if (k in b) it[k] = num(b[k], label);
    if ('packedKg' in b) { it.packedKg = num(b.packedKg, 'Packed weight', { max: 1000 }); if (it.packedKg === 0) throw new UserError('Packed weight must be above 0.'); }
    if (b.listing) {
      const l = b.listing;
      const t = it.listing;
      if ('title' in l) t.title = str(l.title, 200);
      if ('description' in l) t.description = str(String(l.description ?? '').replace(/\r\n/g, '\n'), 4000);
      if ('price' in l) t.price = num(l.price, 'Selling price');
      if ('stock' in l) { t.stock = num(l.stock, 'Stock', { max: 99999 }); if (t.stock !== null && !Number.isInteger(t.stock)) throw new UserError('Stock must be a whole number.'); }
      if ('weightKg' in l) t.weightKg = num(l.weightKg, 'Weight', { max: 1000 });
      if (l.aspects && typeof l.aspects === 'object') t.aspects = Object.fromEntries(Object.entries(l.aspects).slice(0, 40).map(([k, v]) => [str(k, 40), str(v, 50)]).filter(([k, v]) => k && v && !['__proto__', 'constructor'].includes(k)));
      if ('categoryId' in l) { t.categoryId = str(l.categoryId, 20); if (t.categoryId && !/^\d+$/.test(t.categoryId)) throw new UserError('Category ID must be a number.'); }
      if ('images' in l) {
        const next = (Array.isArray(l.images) ? l.images : []).filter(Boolean).slice(0, 12).map((x) => (isImage(x) ? x : link(x, 'Image link')));
        if (it.vouch?.photos && next.some((x) => !t.images.includes(x))) it.vouch = { ...it.vouch, photos: false }; // gambar baru, sahkan semula
        t.images = next;
      }
    }
    if (it.decision === 'proceed') describe(it);
  }

  // Apa yang masih kurang sebelum listing boleh diluluskan.
  function missing(it, safety = checkSafety(it, { items: db.items, stock: stockOf(db.ledger, it.id) }), a = analyse(it, rules(), db.items)) {
    const l = it.listing; const max = maxTitle(it); const out = [];
    if (!l.title) out.push('Enter a listing title.');
    if (l.title.length > max) out.push(`Title is too long (maximum ${max} characters).`);
    if (!l.description) out.push('Enter a listing description.');
    if (!(l.price > 0)) out.push('Choose or enter a selling price.');
    if (it.autoPrice != null && !(it.costRm > 0) && !(it.shopeePrice > 0)) out.push('Add your cost, so the suggested price can be checked.');
    if (!(l.stock >= 1)) out.push('Stock must be at least 1.');
    if (it.target === 'shopee' && !(l.weightKg > 0)) out.push('Enter the product weight for Shopee.');
    // Anggaran berat diterima selagi kau masih untung pada berat paling tinggi yang munasabah. Kalau tak, kau kena timbang dulu.
    if (!shipSafe(it, a, rules())) out.push(a.ship?.over ? 'Enter the shipping cost, or the packed weight. It looks over the SpeedPAK limit.' : `Confirm the packed weight. You would lose money if it weighs ${a.ship?.guess?.high} kg.`);
    if (it.target === 'ebay') for (const d of defsOf(it) || []) if (d.required && d.name !== 'Brand' && !l.aspects[d.name]) out.push(`Fill in "${d.name}". eBay requires it for this category.`);
    // Langgar polisi eBay: tak boleh diluluskan sampai dibetulkan.
    for (const x of safety?.stop || []) out.push(x.text);
    if (isLive() && !l.images.length) out.push('Add at least one image.');
    if (isLive() && it.ebaySource === 'demo') out.push('This product\'s eBay prices are sample data. Replace them with real prices first.');
    return out;
  }
  // Pengesahan yang hanya kau boleh beri, diperlukan sebelum listing sebenar.
  const unsaid = (it) => (isLive() && it.target === 'ebay' ? Object.keys(VOUCH).filter((k) => !it.vouch?.[k]) : []);
  function checkListing(x) { const it = { ...x, decision: 'proceed' }; const m = missing(it); if (m.length) throw new UserError(m[0]); if (unsaid(it).length) throw new UserError('Tick the three promises in the eBay safety check first.'); }

  // Semasa tunggu eBay menjawab, listing mungkin dah mula dipublish. Jangan ubah lagi.
  const settle = (it) => { if (['publishing', 'published'].includes(it.status)) throw new UserError('This product is being published.', 409); };

  async function setCategory(it, q, id) {
    const options = q ? await ebay.categories(q) : it.categoryOptions || [];
    const pick = id ? options.find((c) => c.id === id) || { id, name: `Category ${id}`, path: '' } : options[0];
    if (!pick) throw new UserError('eBay found no category for that. Try simpler words.');
    const kept = db.aspects?.[pick.id]; const defs = kept && Date.now() - kept.at < 30 * 864e5 ? kept.defs : await ebay.aspects(pick.id);
    settle(it);
    if (defs !== kept?.defs) db.aspects = Object.fromEntries([...Object.entries(db.aspects || {}).filter(([k]) => k !== pick.id).slice(-200), [pick.id, { at: Date.now(), defs }]]);
    it.categoryOptions = options; it.aspectDefs = null; it.category = pick; it.status = 'draft'; it.listing.categoryId = pick.id;
  }

  function newItem(b) {
    const it = { id: 'BH' + hex(6), createdAt: new Date().toISOString(), status: 'draft', ebayResults: [], ebaySource: null,
      decision: null, facts: { features: [], box: [] }, autoDescription: '', shopeeOffers: [], shopeeUsed: null,
      shopeeUrl: '', shopeePrice: null, costRm: null, packedKg: null, shippingRm: null, otherRm: null,
      listing: { title: '', description: '', price: null, stock: 1, weightKg: null, aspects: {}, categoryId: '', images: [] } };
    // Pautan Shopee boleh ditampal terus dalam kotak nama.
    let name = str(b.name, 2000); let url = link(b.shopeeUrl, 'Shopee link');
    if (/^https?:\/\//i.test(name)) {
      const u = link(name, 'Link');
      if (!isShopee(u)) throw new UserError('Type the product name, or paste a Shopee product link.');
      url ||= u; name = nameFromLink(u);
      if (!name) throw new UserError('That link doesn\'t contain the product name. Type the name first, then add the link under Shopee.');
    }
    applyInput(it, { target: 'shopee', ...b, name });
    it.shopeeUrl = url;
    const price = num(b.shopeePrice, 'Shopee price');
    if (price > 0) { it.shopeeOffers.push({ id: id4('S'), title: it.name, url: url || null, priceRm: price, manual: true, at: new Date().toISOString() }); useOffer(it, it.shopeeOffers[0].id); }
    it.listing.title ||= cutTitle(it.name, maxTitle(it));
    return it;
  }

  function addEntry(b, extra) {
    const now = nowLocal();
    const type = b.type;
    if (!ENTRY_TYPES.includes(type)) throw new UserError('Choose what to record.');
    const at = str(b.at, 16) || now;
    if (!validAt(at)) throw new UserError('Date is not valid.');
    if (at > now) throw new UserError('Date can\'t be in the future.');
    const e = { id: 'TX' + hex(6), type, at, note: str(b.note, 300), savedAt: Date.now(), ...extra };
    let created = null;
    if (['sale', 'purchase', 'adjust'].includes(type)) {
      if (type === 'purchase' && !b.itemId && str(b.newName, 200)) created = newItem({ name: b.newName, target: 'ebay' });
      if (!created && !b.itemId) throw new UserError('Choose a product.');
      const it = created || find(b.itemId);
      e.itemId = it.id; e.itemName = it.name;
      e.qty = num(b.qty, 'Quantity', { min: type === 'adjust' ? -99999 : 1, max: 99999 });
      if (!Number.isInteger(e.qty) || e.qty === 0) throw new UserError('Quantity must be a whole number and not 0.');
      const left = stockOf(db.ledger, it.id).onHand;
      const change = type === 'sale' ? -e.qty : e.qty;
      if (left + change < 0) throw new UserError(`Only ${left} in stock for ${it.name}. Record the stock you bought first.`);
    }
    if (type !== 'adjust') {
      e.amountRm = num(b.amountRm, 'Amount');
      if (!(e.amountRm > 0)) throw new UserError('Enter an amount above RM0.');
    }
    if (type === 'expense' && b.category) { if (!Object.hasOwn(CATEGORIES, b.category)) throw new UserError('Choose a category from the list.'); e.category = b.category; }
    if (b.receipt) {
      if (!['expense', 'purchase'].includes(type)) throw new UserError('Receipts can only be kept with money you spent.');
      const r = b.receipt; const image = str(r.image, 100);
      if (!isImage(image) || !readImage(image)) throw new UserError('The receipt photo is missing. Upload it again.');
      if (db.ledger.some((x) => x.receipt?.image === image)) throw new UserError('This receipt photo is already saved with another record.', 409);
      e.receipt = { image, seller: str(r.seller, 120), regNo: str(r.regNo, 60), no: str(r.no, 60), taxRm: num(r.taxRm, 'Tax') ?? 0, items: (Array.isArray(r.items) ? r.items : []).slice(0, 60).map((x) => ({ name: str(x?.name, 120), amount: num(x?.amount, 'Item amount', { min: -1e7 }) })).filter((x) => x.name) };
      if (!e.receipt.seller) throw new UserError('Enter the seller\'s name.');
      if (e.receipt.taxRm > e.amountRm) throw new UserError('Tax can\'t be higher than the total.');
    }
    if (type === 'sale') {
      if (!['shopee', 'ebay', 'other'].includes(b.channel)) throw new UserError('Choose where it was sold.');
      e.channel = b.channel;
      e.feeRm = num(b.feeRm, 'Fees') ?? 0;
      if (e.feeRm > e.amountRm) throw new UserError('Fees can\'t be higher than the sale amount.');
      e.receivedAt = b.received ? at : null;
    }
    if (created) db.items.unshift(created);
    db.ledger.push(e); save();
    return e;
  }

  const docs = () => (db.docs ||= []);
  const findDoc = (id) => docs().find((d) => d.id === id) || (() => { throw new UserError('Document not found.', 404); })();
  // Invois dan resit yang dibuat daripadanya ialah duit yang sama, jadi hanya boleh direkod sekali.
  const paidBy = (d) => { const ids = new Set(docs().filter((x) => x === d || x.fromId === d.id || x.id === d.fromId || (d.fromId && x.fromId === d.fromId)).filter((x) => x === d || (DOCS[x.type].money && DOCS[x.type].money === DOCS[d.type].money)).map((x) => x.entryId).filter(Boolean)); return db.ledger.find((e) => ids.has(e.id)) || null; };
  const viewDoc = (d) => { const e = DOCS[d.type].money ? paidBy(d) : null; return { ...d, paid: e ? { at: e.at, own: e.id === d.entryId } : null }; };

  // Money dan Profit and loss boleh ada tempoh sendiri. Kalau sama dengan tempoh halaman, tak dihantar dua kali.
  const cardsOf = (page, picks, now) => Object.fromEntries(['money', 'profit'].map((k) => [k, picks[k] ? readSpan(picks[k], now) : page]).filter(([, p]) => p !== page).map(([k, p]) => [k, periodOf(db.ledger, p, now)]));
  const state = (period, open = null, picks = {}) => { const now = nowLocal(); const page = readSpan(period, now); const s = shared(); const items = db.items.map((it) => view(it, open === null || it.id === open, s)); return {
    items, plan: planOf(items, db.ledger, s.stock),
    categories: CATEGORIES, business: db.business || {},
    report: report(db.ledger, page, now), cards: cardsOf(page, picks, now),
    ledger: db.ledger.toSorted((a, b) => b.at.localeCompare(a.at)).slice(0, 200), ledgerCount: db.ledger.length,
    settings: db.settings, policy: POLICY, vouch: VOUCH, rates: { checked: RATES.checked, link: RATES.link, maxKg: RATES.maxKg }, soldUrl: soldUrl('QUERY'), cats: CATS, sold: (db.sold || []).map((s) => ({ id: s.id, q: s.q, at: s.at })), live: isLive(),
  }; };

  async function route(m, p, b) {
    if (p === '/api/settings' && m === 'POST') {
      const next = { ...db.settings };
      for (const k of ['usdMyr', 'ebayFeePct', 'ebayFxPct', 'ebayFixedUsd', 'shopeeFeePct', 'shopeeFixedRm', 'usDutyPct', 'shipExtraPct', 'shipFlatRm', 'shopeePostRm', 'promoPct', 'minProfitRm', 'marginMin', 'marginMax', 'lowStock']) {
        if (k === 'usDutyPct' && k in b) next[k] = num(b[k], LABELS[k], { max: 100 }); // boleh dibiarkan kosong
        else if (k in b) { const v = num(b[k], LABELS[k], { max: k === 'minProfitRm' ? 10000 : 100 }); if (v === null) throw new UserError('Fill in every setting.'); next[k] = v; }
      }
      if ('theme' in b) { if (!LOOKS.includes(b.theme)) throw new UserError('Choose one of the themes on the page.'); next.theme = b.theme; }
      if ('listingNote' in b) next.listingNote = String(b.listingNote ?? '').replace(/\r\n/g, '\n').trim().slice(0, 1500);
      if (!(next.usdMyr > 0)) throw new UserError('The USD rate must be above 0.');
      if ('goalKind' in b) {
        if (!['', 'roi', 'margin'].includes(b.goalKind)) throw new UserError('Choose ROI or margin.');
        const pct = b.goalKind ? num(b.goalPct, 'General percentage', { max: b.goalKind === 'roi' ? 1000 : 90 }) : 0;
        if (b.goalKind && !(pct > 0)) throw new UserError('Enter a percentage above 0.');
        if (b.goalKind === 'margin' && priceForMargin(pct, 10, 'ebay', next) === null) throw new UserError('That margin plus the platform fees is over 100%. Enter a lower percentage.');
        Object.assign(next, { goalKind: b.goalKind, goalPct: pct });
      }
      if (next.marginMin > next.marginMax) throw new UserError('Minimum margin can\'t be higher than the maximum.');
      if (next.usdMyr !== db.settings.usdMyr) next.usdMyrDate = null;
      db.settings = next;
      // Hanya kalau kau pilih: tukar harga listing yang belum live. Semuanya perlu diluluskan semula.
      let changed = 0;
      if (b.applyGoal === true) for (const it of db.items) {
        if (it.decision !== 'proceed' || ['published', 'publishing'].includes(it.status)) continue;
        const p = suggest(it, analyse(it, next, db.items)); if (!(p > 0) || p === it.listing.price) continue;
        if (it.autoPrice != null) it.autoPrice = p;
        it.listing.price = p; it.status = 'draft'; it.error = null; changed++;
      }
      save();
      return { ok: true, changed };
    }
    // Kalkulator untung rugi: kira sahaja, tiada apa disimpan. Yuran, kadar dan sasaran ikut Settings.
    if (p === '/api/calc' && m === 'POST') {
      const v = Object.fromEntries([['price', 'Selling price'], ['costRm', 'Product cost'], ['shippingRm', 'Shipping cost'], ['otherRm', 'Other costs'], ['market', 'eBay price']].map(([k, label]) => [k, num(b[k], label)]));
      if (!(v.costRm > 0)) return { need: 'cost' };
      const a = analyse({ target: 'ebay', name: '', facts: { features: [], box: [] }, listing: { title: '', price: v.price, aspects: {} }, ebayResults: v.market > 0 ? [{ totalUsd: v.market }] : [], shopeePrice: null, costRm: v.costRm, packedKg: null, shippingRm: v.shippingRm ?? 0, otherRm: v.otherRm }, db.settings);
      const own = v.price > 0; const price = own ? v.price : a.recommended?.price; const check = profitCheck(price, a, 'ebay', rules());
      if (!check) throw new UserError('Check the fees and margin in Settings.');
      return { ...check, own };
    }
    // Langkah persediaan yang kau dah siapkan, ditanda sendiri dalam Seller guide.
    if (p === '/api/guide' && m === 'GET') return GUIDE;
    if (p === '/api/guide' && m === 'POST') {
      if (!STEPS.includes(b.step)) throw new UserError('Step not found.', 404);
      const done = new Set(db.settings.guide || []); if (b.done === true) done.add(b.step); else done.delete(b.step);
      db.settings = { ...db.settings, guide: [...done] }; save();
      return { ok: true };
    }
    // Dari Shopee: baca sahaja. Tiada apa disimpan sehingga pengguna sahkan.
    if (p === '/api/share' && m === 'POST') {
      const s = fromShare(str(b.text, 5000)); const key = shopeeKey(s.url); const name = s.name.toLowerCase();
      const same = db.items.find((i) => key && [i.shopeeUrl, ...i.shopeeOffers.map((o) => o.url)].some((u) => u && shopeeKey(u) === key)) || db.items.find((i) => name && i.name.toLowerCase() === name);
      return { ...s, match: same ? { id: same.id, name: same.name, priceRm: same.shopeePrice } : null };
    }
    // Listing aktif dari Malaysia yang paling banyak terjual, terus dari API eBay. Tiada apa disimpan sebelum kau pilih satu.
    if (p === '/api/market' && m === 'POST') {
      if (!ebay.hasKeys) throw new UserError('Connect eBay in Settings first.');
      const q = str(b.q, 100); const cat = CATS.find((c) => c.id === Number(b.category)); const every = b.all === true;
      if (!q && !cat && !every) throw new UserError('Enter a product or choose a category.');
      const key = every ? '*' : `${cat?.id || ''}|${q.toLowerCase()}`; const old = market.get(key);
      if (old && Date.now() - old.at < 36e5 && b.fresh !== true) return dressed(old);
      const parts = [];
      if (every) parts.push(...await everyCategory(15));
      else { parts.push(await ebay.fromMalaysia({ q, category: cat?.id, words: cat?.words })); track(parts[0].rows); }
      save();
      const sum = (k) => parts.reduce((a, x) => a + x[k], 0);
      const r = { name: every ? 'All categories' : [q, cat?.name].filter(Boolean).join(', '), at: Date.now(), checked: sum('checked'), missed: sum('missed'), rows: rankActive(parts.flatMap((x) => x.rows)).slice(0, 60) };
      market.delete(key); market.set(key, r); if (market.size > 30) market.delete(market.keys().next().value);
      return dressed(r);
    }
    // Harga Shopee yang kau nampak sendiri. Kosongkan untuk buang.
    if (p === '/api/market/price' && m === 'POST') {
      const r = inMarket(str(b.id, 20)); const got = b.text || String(b.price ?? '').trim() ? seenOf(pickPrice(b, r.title)) : null; const seen = { ...db.shopeeSeen }; delete seen[r.id];
      if (got) seen[r.id] = got; else delete r.auto;
      db.shopeeSeen = Object.fromEntries(Object.entries(seen).slice(-500)); save();
      return dress(r);
    }
    // Harga Shopee secara automatik, melalui API Affiliate rasmi.
    if (p === '/api/market/shopee' && m === 'POST') {
      if (!affiliate.hasKeys) throw new UserError('Add your Shopee Affiliate keys in Settings to compare automatically.');
      const r = inMarket(str(b.id, 20));
      if (!r.auto) { const f = closest(r.title, await affiliate.search(shopWords(r.title))); r.auto = f ? { priceRm: f.priceRm, title: f.title, url: f.url, at: new Date().toISOString() } : { none: true }; }
      return dress(r);
    }
    if (p === '/api/market/use' && m === 'POST') {
      const found = [...market.values()].reverse().find((s) => s.rows.some((r) => r.id === b.id)); const r = found?.rows.find((x) => x.id === b.id);
      if (!r) throw new UserError('That result has expired. Search again.', 409);
      const same = madeFrom(r); if (same) return view(same); // ditekan dua kali = buka yang sama
      const near = groupSold(found.rows.map((x) => ({ ...x, date: nowLocal().slice(0, 10) })), nowLocal().slice(0, 10)).find((g) => g.rows.some((x) => x.id === r.id));
      const it = await draftFrom(r, near, { q: str(b.q, 100), at: found.at, shop: shopeeOf(r) });
      return view(it);
    }
    // Barang terjual 30 hari: dibaca dari halaman yang pengguna tampal. /read tak simpan apa-apa.
    if (p.startsWith('/api/sold')) {
      const today = nowLocal().slice(0, 10); db.sold ||= [];
      const madeFrom = (g) => { const ids = new Set(g.rows.map((r) => r.id).filter(Boolean).map((x) => `https://www.ebay.com/itm/${x}`)); return db.items.find((i) => i.ebayResults.some((r) => r.sold && (ids.has(r.url) || (!r.url && g.rows.some((x) => !x.id && x.title === r.title))))); };
      const mid = (g) => { const a = g.flatMap((x) => x.rows.map((r) => r.totalUsd)).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
      if (p === '/api/sold' && m === 'GET') return { searches: db.sold.map((s) => {
        const rows = s.rows.filter((r) => r.my && daysAgo(r.date, today) <= 30); const groups = groupSold(rows, today);
        for (const g of groups) g.itemId = madeFrom(g)?.id || null;
        return { id: s.id, q: s.q, at: s.at, unchecked: s.rows.some((r) => !r.my), count: rows.length, mid: mid(groups), words: popularWords(rows.map((r) => r.title), s.q), groups };
      }) };
      if ((p === '/api/sold' || p === '/api/sold/read') && m === 'POST') {
        const r = parseSold(String(b.text ?? '').slice(0, 1e6), today, db.settings.usdMyr); const blank = r.unknown.length;
        if (b.malaysia === true) r.rows = merge(r.rows, r.unknown.map((x) => ({ ...x, my: true })), today); // pengguna sahkan halaman tu ditapis ke Malaysia
        if (p.endsWith('/read')) { const g = groupSold(r.rows, today); return { dates: r.dates, count: r.rows.length, unknown: blank, abroad: r.abroad, older: r.older, skipped: r.skipped, mid: mid(g), top: g.slice(0, 5).map(({ name, n, mid: x }) => ({ name, n, mid: x })) }; }
        if (b.datesOnly === true) { if (!Object.keys(r.dates).length) throw new UserError('No sold dates were found in that page.'); const n = keepDates(r.dates); save(); return { n }; }
        const q = str(b.q, 100); if (!q) throw new UserError('Enter what you searched for.');
        if (!r.rows.length) throw new UserError('No items sold by sellers in Malaysia in the last 30 days were found in that page.');
        let s = db.sold.find((x) => x.q.toLowerCase() === q.toLowerCase());
        if (!s) { if (db.sold.length >= 30) throw new UserError('You can keep up to 30 lists. Remove one first.'); s = { id: id4('Q'), q, rows: [] }; }
        keepDates(r.dates); s.rows = merge(s.rows.filter((x) => x.my), r.rows, today); s.at = new Date().toISOString();
        db.sold = [s, ...db.sold.filter((x) => x !== s)]; save();
        return { id: s.id };
      }
      const [, sid, use] = /^\/api\/sold\/(\w+)(\/use)?$/.exec(p) || []; const s = db.sold.find((x) => x.id === sid);
      if (!s) throw new UserError('List not found.', 404);
      if (!use && m === 'DELETE') { db.sold = db.sold.filter((x) => x !== s); save(); return { ok: true }; }
      if (use && m === 'POST') {
        const g = groupSold(s.rows.filter((r) => r.my && daysAgo(r.date, today) <= 30), today).find((x) => x.key === b.key);
        if (!g) throw new UserError('That list has changed. Open it again.', 409);
        const old = madeFrom(g); if (old) return view(old); // ditekan dua kali = buka yang sama
        const it = newItem({ name: str(b.name, 200) || g.name, target: 'ebay' });
        it.ebayQuery = s.q; it.ebayAt = s.at;
        it.ebayResults = g.rows.slice(0, 30).map((r) => ({ id: id4('E'), manual: true, sold: r.date, title: r.title, url: r.id ? `https://www.ebay.com/itm/${r.id}` : null, image: r.img, priceUsd: r.priceUsd, shippingUsd: r.shippingUsd, totalUsd: r.totalUsd }));
        setSource(it); it.fromSold = { n: g.n, last: g.last }; it.facts.features = factsFrom(g.rows.map((r) => r.title));
        it.listing.price = it.autoPrice = analyse(it, rules(), db.items).budget?.price ?? null;
        db.items.unshift(it); await build(it); // tajuk, penerangan dan harga siap; publish tetap tunggu kelulusan
        return view(it);
      }
      throw new UserError('Not found.', 404);
    }
    if (p === '/api/items' && m === 'POST') {
      const it = newItem(b);
      db.items.unshift(it); save();
      return view(it);
    }

    // Order eBay: ditunjuk dulu, dan hanya masuk rekod bila kau tekan Add.
    if (p === '/api/ebay/orders') {
      if (!ebay.connected) throw new UserError('Connect your eBay account first.');
      if (m === 'POST' && Array.isArray(b.hide)) {
        db.hidden = [...new Set([...(db.hidden || []), ...b.hide.map((x) => str(x, 80))])].slice(-2000); save();
        return { ok: true };
      }
      const orders = await ebay.orders();
      const now = () => ({ ...orderRows(orders, { ...db, hidden: db.hidden || [] }), health: orderHealth(orders) });
      if (m === 'GET') return now();
      let added = 0; const failed = [];
      for (const w of (Array.isArray(b.add) ? b.add : []).slice(0, 200)) {
        const r = now().rows.find((x) => x.key === w?.key); if (!r) continue; // dah direkod atau dibatalkan
        try {
          if (r.amountRm === null) throw new UserError('This order isn\'t in US$ or RM. Record it yourself.');
          addEntry({ type: 'sale', itemId: str(w.itemId, 20) || r.itemId, qty: r.qty, amountRm: r.amountRm, feeRm: r.feeRm, channel: 'ebay', at: r.at, note: `eBay order ${r.orderId}` }, { ebayLine: r.key }); added++;
        } catch (e) { if (!(e instanceof UserError)) throw e; failed.push({ key: r.key, error: e.message }); }
      }
      return { added, failed, ...now() };
    }

    if (p === '/api/ledger' && m === 'POST') return addEntry(b);

    // Resit: gambar dibaca dulu, pengguna semak, baru disimpan sebagai rekod.
    if (p === '/api/receipts/read' && m === 'POST') {
      const image = isImage(str(b.image, 100)) && readImage(b.image);
      if (!image) throw new UserError('Upload the receipt photo first.');
      if (!reader?.hasKey) throw new UserError('Add your Claude API key in Settings to read receipts automatically.');
      let got; try { got = await reader.read(image, nowLocal().slice(0, 10)); } catch (e) { throw new UserError(e.message); }
      const found = tidyFound(got, nowLocal(), db.settings.usdMyr);
      return { ...found, same: sameReceipt(db.ledger, found) };
    }
    if (p === '/api/receipts/discard' && m === 'POST') {
      const image = str(b.image, 100); const used = db.ledger.some((e) => e.receipt?.image === image) || db.items.some((i) => i.listing.images.includes(image)) || db.business?.logo === image || docs().some((d) => d.business.logo === image);
      if (isImage(image) && !used) dropImages([image]);
      return { ok: true };
    }
    const yr = /^\/api\/receipts\/(\d{4})$/.exec(p);
    if (yr && m === 'GET') return yearOf(db.ledger, yr[1]);

    if (p === '/api/business' && m === 'POST') {
      const logo = str(b.logo, 100); if (logo && !(isImage(logo) && readImage(logo))) throw new UserError('Upload the logo again.');
      db.business = { name: str(b.name, 160), regNo: str(b.regNo, 60), address: str(b.address, 400), phone: str(b.phone, 60), email: str(b.email, 160), sstNo: str(b.sstNo, 60), payTo: str(b.payTo, 300), logo };
      save(); return { ok: true };
    }
    if (p === '/api/docs/estimate' && m === 'POST') {
      const pay = Object.fromEntries(EARN.map((k) => [k, num(b[k], 'Pay') ?? 0]));
      if (!pay.basic) throw new UserError('Enter the basic salary first.');
      return suggestDeductions(pay);
    }
    if (p === '/api/docs' && m === 'GET') return { docs: docs().map(viewDoc).reverse() };
    if (p === '/api/docs' && m === 'POST') {
      if (!db.business?.name) throw new UserError('Fill in your business details in Settings first.');
      const d = makeDoc(b, (msg) => { throw new UserError(msg); });
      if (docs().some((x) => x.id === b.fromId)) d.fromId = b.fromId;
      const saved = { id: id4('DC'), no: nextNo(docs(), d.type, d.date), ...d, business: { ...db.business }, savedAt: Date.now() }; // butiran bisnes dibekukan pada hari dokumen dibuat
      docs().push(saved); save(); return viewDoc(saved);
    }
    const dc = /^\/api\/docs\/(DC[0-9A-F]+)\/(void|record)$/.exec(p);
    if (dc && m === 'POST') {
      const d = findDoc(dc[1]); const kind = DOCS[d.type].money;
      if (d.void) throw new UserError('This document is cancelled.', 409);
      if (dc[2] === 'void') { if (viewDoc(d).paid?.own) throw new UserError('Delete its money record first, then cancel the document.', 409); d.void = nowLocal(); save(); return viewDoc(d); }
      if (!kind) throw new UserError('This document has no payment to record.');
      if (paidBy(d)) throw new UserError('This payment is already in your records.', 409);
      const e = addEntry({ type: kind, amountRm: d.totalRm, at: b.at, category: kind === 'expense' ? (d.type === 'payslip' ? 'salary' : b.category || 'other') : undefined, note: `${d.no} ${d.party.name}` });
      d.entryId = e.id; save(); return viewDoc(d);
    }
    const tx = /^\/api\/ledger\/(TX[0-9A-F]{12})(\/received)?$/.exec(p);
    if (tx) {
      const e = db.ledger.find((x) => x.id === tx[1]);
      if (!e) throw new UserError('Record not found.', 404);
      if (tx[2] && m === 'POST') {
        if (e.type !== 'sale' || e.receivedAt) throw new UserError('This payout is already received.', 409);
        e.receivedAt = nowLocal(); save();
        return e;
      }
      if (!tx[2] && m === 'DELETE') {
        const rest = db.ledger.filter((x) => x !== e);
        if (e.itemId && stockOf(rest, e.itemId).onHand < 0) throw new UserError('Deleting this would make stock negative. Delete the sales recorded after it first.', 409);
        db.ledger = rest; save();
        if (e.receipt) dropImages([e.receipt.image]);
        return { ok: true };
      }
    }

    const r = /^\/api\/items\/(BH[0-9A-F]{12})(?:\/(search|shopee|recheck|offers|use|category|describe|proceed|skip|submit|reject|approve|photo|unschedule|unlist)(?:\/([ES][0-9A-F]+))?)?$/.exec(p);
    if (!r) throw new UserError('Not found.', 404);
    const it = find(r[1]);
    const action = r[2]; const rowId = r[3];
    if (!action && m === 'GET') return view(it);
    if (it.status === 'publishing') throw new UserError('This product is being published.', 409);

    if (!action && m === 'DELETE') {
      if (db.ledger.some((e) => e.itemId === it.id)) throw new UserError('This product has stock records, so it can\'t be deleted. Delete those records first.', 409);
      db.items.splice(db.items.indexOf(it), 1); save();
      dropImages([...new Set([...it.listing.images, ...Object.entries(it.photoEdits || {}).flatMap(([k, v]) => [k, v.from])])]); return { ok: true };
    }
    // Harga Shopee sekarang. Boleh juga untuk listing yang dah live: listing dan harga jual tak disentuh.
    if (action === 'recheck' && m === 'POST') {
      const url = link(b.url, 'Link'); const { priceRm: price, from = null, left = 0 } = pickPrice(b, it.name);
      const used = it.shopeeOffers.find((x) => x.id === it.shopeeUsed); const at = new Date().toISOString();
      if (used) { it.shopeeWas = { priceRm: used.priceRm, at: used.at || it.createdAt }; Object.assign(used, { priceRm: price, at, from, left }); if (from) used.title = averageName(from); if (url) used.url = url; useOffer(it, used.id); }
      else { const o = { id: id4('S'), manual: true, title: from ? averageName(from) : it.name, url: url || it.shopeeUrl || null, priceRm: price, at, from, left }; it.shopeeOffers.unshift(o); useOffer(it, o.id); }
      if (it.status !== 'published') { it.status = 'draft'; reprice(it); } // kos berubah: semak dan luluskan semula
      save();
      return view(it);
    }
    // Batalkan jadual sebelum listing bermula. Listing yang dah bermula tak disentuh.
    if (action === 'unschedule' && m === 'POST') {
      if (it.status !== 'published' || !it.startsAt) throw new UserError('This listing isn\'t scheduled.', 409);
      if (Date.parse(it.startsAt) <= Date.now()) throw new UserError('This listing has already started. End it in eBay Seller Hub.', 409);
      Object.assign(it, { status: 'publishing', leaving: true }); save();
      try { await ebay.withdraw(it); } catch (e) { Object.assign(it, { status: 'published', leaving: false }); save(); throw new UserError(`${e.message}. It is still scheduled. You can also cancel it in eBay Seller Hub, under Scheduled.`, 502); }
      Object.assign(it, { status: 'draft', leaving: false, startsAt: null, publishedAt: null, approvedAt: null, listingId: null, listingUrl: null }); save();
      return view(it);
    }
    // Turunkan listing yang dah live. Ia balik jadi draf di sini, dan naik semula hanya kalau kau luluskan lagi.
    if (action === 'unlist' && m === 'POST') {
      if (it.status !== 'published') throw new UserError('This product isn\'t live.', 409);
      if (it.startsAt && Date.parse(it.startsAt) > Date.now()) throw new UserError('This listing hasn\'t started yet. Unschedule it instead.', 409);
      if (it.target !== 'ebay') throw new UserError('Take this one down in Shopee Seller Centre.', 409);
      Object.assign(it, { status: 'publishing', leaving: true }); save();
      try { await ebay.withdraw(it, 'Unlist from eBay'); } catch (e) { Object.assign(it, { status: 'published', leaving: false }); save(); throw new UserError(`${e.message}. The listing may still be live. Try again, or end it in eBay Seller Hub.`, 502); }
      Object.assign(it, { status: 'draft', leaving: false, unlisted: { at: new Date().toISOString(), id: it.listingId, url: it.listingUrl }, startsAt: null, publishedAt: null, approvedAt: null, listingId: null, listingUrl: null }); save();
      return view(it);
    }
    if (it.status === 'published') throw new UserError(it.startsAt && Date.parse(it.startsAt) > Date.now() ? 'This listing is scheduled. Cancel the schedule before you change it.' : it.target === 'ebay' ? 'This product is live. Unlist it before you change it, or edit it on eBay.' : 'This product is already published. Edit it on the platform.', 409);

    // Kemas gambar dengan AI. Gambar siap dipulangkan kepada halaman, yang memasukkannya ke dalam draf.
    if (action === 'photo' && m === 'POST') {
      if (!photos.hasKey) throw new UserError('Add your Gemini API key in Settings first.');
      if (!isImage(b.image) || !readImage(b.image) || !it.listing.images.includes(b.image)) throw new UserError('Upload this photo first. Photos added by link can\'t be edited.');
      const style = Object.hasOwn(photos.state().styles, b.style) ? b.style : 'clean'; const from = it.photoEdits?.[b.image]?.from || b.image; const own = b.own === true;
      const id = photos.start(from, style, own, (url) => { const x = db.items.find((i) => i.id === it.id); if (!x) { dropImages([url]); return; } x.photoEdits = { ...x.photoEdits, [url]: { from, style, ...(own && { own: true }) } }; save(); });
      if (!id) throw new UserError('Too many photos are being edited. Wait for them to finish.', 429);
      return { job: id };
    }

    if (!action && m === 'PATCH') {
      const copy = structuredClone(it);
      applyInput(copy, b); reprice(copy);
      Object.assign(it, copy, { status: 'draft', error: null }); // apa-apa perubahan perlukan kelulusan baru
      save();
      return view(it);
    }
    if (action === 'search' && m === 'POST') {
      const q = str(b.q || it.name, 200);
      const results = ebay.hasKeys ? await ebay.search(q) : demoSearch(q);
      settle(it);
      Object.assign(it, { ebayResults: [...it.ebayResults.filter((x) => x.manual), ...results.map((x) => ({ id: id4('E'), ...x }))], ebayQuery: q, ebayAt: new Date().toISOString(), status: 'draft', error: null });
      setSource(it); save();
      return view(it);
    }
    if (action === 'shopee' && m === 'POST') {
      if (!affiliate.hasKeys) throw new UserError('Add your Shopee Affiliate keys in Settings to search automatically.');
      const found = await affiliate.search(str(b.q || it.name, 200));
      settle(it);
      it.shopeeOffers = [...it.shopeeOffers.filter((x) => x.manual || x.id === it.shopeeUsed), ...found.map((x) => ({ id: id4('S'), at: new Date().toISOString(), ...x }))];
      // Purata kedai yang jual barang yang sama, kalau ada sekurang-kurangnya dua.
      const same = closest(it.name, found, 0.45); const avg = same && averageOf(same, found);
      if (avg) { const o = { id: id4('S'), manual: false, at: new Date().toISOString(), ...avg }; it.shopeeOffers.unshift(o); if (!it.shopeeUsed) { useOffer(it, o.id); reprice(it); } }
      it.status = 'draft'; save();
      return view(it);
    }
    if (action === 'offers' && m === 'POST') {
      const url = link(b.url, 'Link') || null; const got = b.on === 'ebay' ? null : pickPrice(b, it.name); const price = got ? got.priceRm : num(b.price, 'Price');
      if (!(price > 0)) throw new UserError('Enter the price you saw.');
      const title = str(b.title, 200);
      if (b.on === 'ebay') {
        const ship = num(b.shipping, 'Shipping') ?? 0;
        it.ebayResults = [{ id: id4('E'), manual: true, title: title || 'Price you added', url, priceUsd: price, shippingUsd: ship, totalUsd: Math.round((price + ship) * 100) / 100 }, ...it.ebayResults.filter((x) => !x.demo)];
        setSource(it);
      } else {
        const o = { id: id4('S'), manual: true, title: got.from ? averageName(got.from) : title || (url && nameFromLink(url)) || 'Price you added', url: url || got.url || null, priceRm: price, at: new Date().toISOString(), ...(got.from && { from: got.from, left: got.left }) };
        it.shopeeOffers.unshift(o);
        if (!it.shopeeUsed || got.from) useOffer(it, o.id); // purata lebih kukuh daripada satu harga
      }
      reprice(it);
      it.status = 'draft'; save();
      return view(it);
    }
    if (action === 'offers' && rowId && m === 'DELETE') {
      it.ebayResults = it.ebayResults.filter((x) => x.id !== rowId); setSource(it);
      it.shopeeOffers = it.shopeeOffers.filter((x) => x.id !== rowId);
      if (it.shopeeUsed === rowId) useOffer(it, null);
      reprice(it);
      it.status = 'draft'; save();
      return view(it);
    }
    if (action === 'use' && rowId && m === 'POST') { useOffer(it, rowId); reprice(it); it.status = 'draft'; save(); return view(it); }
    if (action === 'category' && m === 'POST') {
      if (!ebay.hasKeys) throw new UserError('Add your eBay keys in Settings to look up categories.');
      await setCategory(it, str(b.q, 200), str(b.id, 20)); it.status = 'draft'; fillSpecs(it); describe(it); save();
      return view(it);
    }
    if (action === 'describe' && m === 'POST') { describe(it, true); it.status = 'draft'; save(); return view(it); }
    if (action === 'skip' && m === 'POST') { Object.assign(it, { decision: 'skipped', status: 'draft' }); save(); return view(it); }
    if (action === 'proceed' && m === 'POST') {
      await build(it);
      return view(it);
    }
    if (action === 'submit' && m === 'POST') { checkListing(it); it.status = 'pending'; it.decision = 'proceed'; it.error = null; save(); return view(it); }
    if (action === 'reject' && m === 'POST') { it.status = 'draft'; save(); return view(it); }
    if (action === 'approve' && m === 'POST') {
      // Satu-satunya jalan ke publish: mesti menunggu kelulusan, dan sama dengan apa yang kau nampak.
      if (it.status !== 'pending') throw new UserError('This product hasn\'t been submitted for approval.', 409);
      if (b.hash !== hash(it)) throw new UserError('The listing changed since you opened it. Review it again.', 409);
      checkListing(it);
      let startAt = null;
      if (b.startAt) {
        const t = Date.parse(String(b.startAt)); const ahead = t - Date.now();
        if (it.target !== 'ebay') throw new UserError('Only eBay listings can be scheduled.');
        if (!Number.isFinite(t)) throw new UserError('Choose a valid start time.');
        if (ahead < 5 * 60000) throw new UserError('Choose a start time at least 15 minutes from now.');
        if (ahead > DAYS * 864e5) throw new UserError('eBay only allows scheduling up to 3 weeks ahead.');
        startAt = new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
      }
      it.approvedAt = new Date().toISOString();
      if (!isLive()) { it.status = 'simulated'; save(); return view(it); }
      it.status = 'publishing'; save();
      try {
        const out = await (it.target === 'ebay' ? ebay.publish(it, { startAt, kg: it.shippingRm == null ? analyse(it, rules(), db.items).ship?.kg : null }) : shopee.publish(it));
        Object.assign(it, { status: 'published', startsAt: startAt, publishedAt: new Date().toISOString(), listingId: out.listingId, listingUrl: out.url, unlisted: null, error: null });
      } catch (e) {
        Object.assign(it, { status: 'failed', error: e.message });
      }
      save();
      return view(it);
    }
    throw new UserError('Not found.', 404);
  }
  return { state, route, tools };
}
