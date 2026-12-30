import { shipFor } from './shipping.js';

// Margin = untung bersih / harga jual. Semua kiraan dalaman dalam RM.
export const DEFAULT_SETTINGS = {
  usdMyr: 4.0,
  usdMyrDate: null,
  ebayFeePct: 15,      // anggaran: final value fee + yuran antarabangsa
  ebayFxPct: 3,        // anggaran: kos tukar USD ke RM
  ebayFixedUsd: 0.4,   // anggaran: yuran tetap setiap order
  shopeeFeePct: 15,    // anggaran: komisen + transaksi + program
  shopeeFixedRm: 0,
  marginMin: 30,
  marginMax: 45,
  usDutyPct: null,     // duti import US; kosong = belum diisi, app akan beri amaran
  shipExtraPct: 0,     // pelarasan kalau kadar SpeedPAK naik
  shipFlatRm: 0,       // tambahan tetap setiap bungkusan, kalau Quote CPaSS lebih tinggi
  shopeePostRm: 10,    // pos dari kedai Shopee ke kau, dalam Malaysia. Dikira sekali setiap barang yang kosnya datang dari Shopee
  promoPct: 0,         // yuran Promoted Listings, kalau kau guna
  goalKind: '',        // General: 'roi' atau 'margin'; kosong = ikut julat margin di atas
  goalPct: 0,
  minProfitRm: 0,      // untung paling kurang setiap jualan; 0 = ikut margin sahaja
  lowStock: 3,
  listingNote: '',
  live: false,
  ebay: { payment: '', returns: '', fulfillment: '', location: '' },
};

// Yang AI harian jaga pada setiap jualan: untung RM minimum dan ROI minimum. Harga jual diletak serendah yang boleh selagi dua-dua cukup.
export const GOAL = { minProfit: 30, minRoi: 35 };
const DUTY_FEE = 1.045; // Orange Connex caj duti + 4.5% yuran proses (manual penjual Malaysia)
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const ceil2 = (n) => Math.ceil(n * 100 - 1e-9) / 100;

export function median(nums) {
  const s = nums.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Purata harga penjual lain. Bila ada tiga atau lebih, yang jauh sangat dari harga tengah (1.5 kali) tak dikira. Dua harga sahaja dan berbeza lebih 25%: puratanya tak bermakna, jadi guna yang lebih murah.
export function averageUsd(nums) {
  const all = nums.filter((n) => Number.isFinite(n) && n > 0); if (!all.length) return null;
  if (all.length === 2 && Math.max(...all) > Math.min(...all) * 1.25) return Math.min(...all);
  const m = median(all); const near = all.length < 3 ? all : all.filter((n) => n <= m * 1.5 && n >= m / 1.5);
  return near.reduce((a, n) => a + n, 0) / near.length;
}

export function channel(target, s) {
  return target === 'ebay'
    ? { rate: s.usdMyr, feePct: s.ebayFeePct + s.ebayFxPct + (s.promoPct || 0), fixedRm: s.ebayFixedUsd * s.usdMyr, currency: 'USD', dutyPct: (s.usDutyPct || 0) * DUTY_FEE }
    : { rate: 1, feePct: s.shopeeFeePct, fixedRm: s.shopeeFixedRm, currency: 'RM', dutyPct: 0 };
}

export function profitAt(price, totalCostRm, target, s) {
  const c = channel(target, s);
  const revenueRm = price * c.rate;
  const feesRm = (revenueRm * c.feePct) / 100 + c.fixedRm;
  const dutyRm = (revenueRm * c.dutyPct) / 100;
  const profitRm = revenueRm - feesRm - dutyRm - totalCostRm;
  // Margin = untung / harga jual. ROI = untung / duit yang kau keluarkan (barang, pos, lain-lain).
  return { revenueRm: round2(revenueRm), feesRm: round2(feesRm), dutyRm: round2(dutyRm), profitRm: round2(profitRm), marginPct: round2((profitRm / revenueRm) * 100), roiPct: totalCostRm > 0 ? round2((profitRm / totalCostRm) * 100) : null };
}

export function priceForMargin(marginPct, totalCostRm, target, s) {
  const c = channel(target, s);
  const keep = 1 - (c.feePct + c.dutyPct + marginPct) / 100;
  if (keep <= 0) return null; // yuran + margin melebihi 100%
  return ceil2((totalCostRm + c.fixedRm) / keep / c.rate);
}

export const priceForRoi = (roiPct, totalCostRm, target, s) => priceForMargin(0, totalCostRm * (1 + roiPct / 100), target, s);

// Harga paling rendah yang masih beri untung minimum dalam RM.
function priceForProfit(totalCostRm, target, s) { return s.minProfitRm > 0 ? priceForMargin(0, totalCostRm + s.minProfitRm, target, s) ?? 0 : 0; }

// Harga listing baru: purata penjual lain di eBay. ROI minimum tetap dijaga; kalau purata tu terlalu rendah untuknya, fits jadi false.
export function newPrice(a, goal, target, s) {
  if (s.goalKind || !(a.market > 0) || !a.recommended) return agentPrice(a, goal, target, s);
  const hard = Math.max(priceForRoi(goal.roi, a.totalCostRm, target, s), priceForProfit(a.totalCostRm, target, s)); const floor = Math.max(hard, priceForMargin(0, a.totalCostRm + goal.min, target, s));
  const price = Math.max(hard, a.market);
  return { price, fits: floor <= a.market, atTop: profitAt(a.market, a.totalCostRm, target, s).profitRm, check: profitCheck(price, a, target, s), ...profitAt(price, a.totalCostRm, target, s) };
}

// Harga ikut cara yang kau pilih sendiri: purata harga eBay, ROI, margin, untung RM, atau harga yang kau taip.
export const WAYS = ['market', 'roi', 'margin', 'profit', 'price'];
export function priceBy({ way, value }, totalCostRm, market, s) {
  if (way === 'price') return value;
  if (way === 'market') return market > 0 ? round2(market) : null;
  if (way === 'profit') return priceForMargin(0, totalCostRm + value, 'ebay', s);
  return (way === 'roi' ? priceForRoi : priceForMargin)(value, totalCostRm, 'ebay', s);
}

// Harga daripada AI harian: serendah yang boleh selagi untung cukup goal.min (RM) dan goal.roi (%).
// Kalau RM minimum tu memaksa harga melebihi harga biasa di eBay, ia berhenti di harga eBay. ROI minimum tak pernah dilanggar.
export function agentPrice(a, goal, target, s, cap = true) {
  if (!a.recommended) return null;
  const earn = (rm) => priceForMargin(0, a.totalCostRm + rm, target, s); const hard = Math.max(priceForRoi(goal.roi, a.totalCostRm, target, s), priceForProfit(a.totalCostRm, target, s)); const floor = Math.max(hard, earn(goal.min)); const top = a.market === null ? null : round2(a.market * 0.98);
  const want = cap && !s.goalKind ? floor : Math.max(floor, a.recommended.price);
  // Lebih 30% di bawah harga pasaran: duit terlepas, dan pembeli syak barang tiruan. Naikkan ke had tu, kecuali kau tetapkan General sendiri.
  const least = cap && top !== null && !s.goalKind ? ceil2(a.market * (1 - CHEAP / 100)) : 0;
  const price = Math.max(hard, least, cap && top !== null ? Math.min(want, top) : want);
  return { price, fits: top !== null && floor <= top, atTop: top === null ? null : profitAt(top, a.totalCostRm, target, s).profitRm, check: profitCheck(price, a, target, s), ...profitAt(price, a.totalCostRm, target, s) };
}
// Kiraan untung rugi dari "Buku Tambah Tolak Perniagaan": duit yang sampai selepas yuran, titik pulang modal,
// harga untuk untung yang dikehendaki, dan banding dengan harga pasaran. Yuran dan kadar tukaran ikut Settings.
const CHEAP = 30; const THIN = 10; const DEAR = 10; const TOO_DEAR = 25;
// Untung yang dah memadai: margin sampai sasaran, atau untung RM (okProfitRm) dan ROI (okRoi) cukup walaupun marginnya kecil. Di bawah 10% margin, satu refund pun dah rugi.
export const enough = (p, s) => p.marginPct >= s.marginMin || (s.okProfitRm > 0 && p.profitRm >= s.okProfitRm && p.marginPct >= THIN && !(p.roiPct < (s.okRoi || 0)));
export function profitCheck(price, a, target, s) {
  if (!a?.ready || !(price > 0) || !(a.breakEven > 0)) return null;
  const p = profitAt(price, a.totalCostRm, target, s); const c = channel(target, s); const cash = (n) => `${c.currency === 'USD' ? 'US$' : 'RM'}${n.toFixed(2)}`;
  const receivedRm = round2(p.revenueRm - p.feesRm - p.dutyRm); const keepPct = receivedRm > 0 ? round2((p.profitRm / receivedRm) * 100) : 0;
  const goalPct = s.marginMin; const goalPrice = goalPct < 100 ? priceForMargin(0, a.totalCostRm / (1 - goalPct / 100), target, s) : null;
  const market = a.market > 0 ? a.market : null; const marketPct = market === null ? null : round2((price / market - 1) * 100); const atMarketRm = market === null ? null : profitAt(market, a.totalCostRm, target, s).profitRm;
  const fine = enough(p, s); const notes = []; const say = (level, text) => notes.push({ level, text }); const other = target === 'ebay' ? 'eBay' : 'Shopee';
  if (p.profitRm <= 0) say('stop', `You lose RM${Math.abs(p.profitRm).toFixed(2)} on every sale. Break-even is ${cash(a.breakEven)}.`);
  else if (keepPct < THIN) say('stop', 'The profit is too thin. One refund or a higher shipping bill turns it into a loss.');
  else if (!fine && keepPct < goalPct && goalPrice) say('care', `You keep ${keepPct}% of what you receive, below your ${goalPct}% target. ${cash(goalPrice)} reaches it.`);
  if (market !== null) {
    if (a.breakEven > market) say('stop', `Break-even is above the ${other} price, so selling at the usual price loses money.`);
    else if (marketPct > TOO_DEAR) say('stop', `This is ${Math.round(marketPct)}% above the ${other} price. It is very unlikely to sell.`);
    else if (marketPct > DEAR) say('care', `This is ${Math.round(marketPct)}% above the ${other} price, so it's hard to compete.`);
    else if (marketPct < -CHEAP) say('care', `This is ${Math.round(-marketPct)}% below the ${other} price. You could earn more, and buyers may take it for a fake.`);
    if (!fine && keepPct < goalPct && goalPrice > market * 1.1) say('care', `A ${goalPct}% target isn't realistic at this ${other} price. Find a cheaper supplier or skip it.`);
  }
  const level = notes.some((n) => n.level === 'stop') ? 'stop' : notes.length ? 'care' : 'ok';
  if (level === 'ok') say('ok', market === null ? 'The profit is healthy. Add market prices to check that buyers will pay this.' : `Healthy profit, and the price is in line with ${other}.`);
  // AI harian hanya buat listing yang lulus: tak rugi, tak nipis, dan tak lebih 10% daripada harga pasaran.
  return { price, receivedRm, spentRm: a.totalCostRm, profitRm: p.profitRm, keepPct, roiPct: p.roiPct, breakEven: a.breakEven, goalPct, goalPrice, market, marketPct, atMarketRm, notes, level, pass: level !== 'stop' && !(marketPct > DEAR) };
}
// Harga Shopee paling tinggi yang masih cukup untung goal.min (RM) dan goal.roi (%) pada harga eBay sekarang, selepas pos dalam Malaysia. null = berat tak diketahui, false = terlalu berat.
export function costLimit(a, goal, s) {
  if (a.ship?.over) return false;
  if (!a.budget || !a.ship?.rateRm) return null;
  const net = profitAt(a.budget.price, 0, 'ebay', s).profitRm;
  return Math.floor((Math.min(net - Math.max(goal.min, s.minProfitRm || 0), net / (1 + goal.roi / 100)) - a.ship.rateRm - (s.shopeePostRm || 0)) * 100) / 100;
}

// Berat anggaran cukup selamat kalau kau masih untung walaupun barang tu seberat anggaran paling tinggi.
export function shipSafe(item, a, s) {
  if (item.target !== 'ebay' || item.shippingRm != null || a.ship?.confirmed) return true;
  const top = a.ship?.range?.[1]; if (!a.ship?.rateRm || !top) return false;
  const price = item.listing?.price > 0 ? item.listing.price : a.recommended?.price; if (!(price > 0)) return true;
  return profitAt(price, (a.costRm || 0) + (a.postRm || 0) + (item.otherRm || 0) + top, 'ebay', s).profitRm >= 0;
}

// Bantu buat keputusan: patut teruskan atau tak, dan kenapa.
export function decide(item, a, s) {
  const other = item.target === 'ebay' ? 'eBay' : 'Shopee';
  const warn = [];
  const ship = a.ship;
  if (a.ready && item.shippingRm == null) {
    if (!ship?.rateRm) warn.push(ship?.over ? `This looks ${ship.big ? 'too big' : 'too heavy'} for SpeedPAK via Quantium. The limit is 5 kg, and 90 cm in length + width + height. Enter the shipping cost yourself.` : 'Shipping cost is blank, so the real profit will be lower than shown.');
    else if (!ship.confirmed) warn.push(`Shipping uses an estimated weight of ${ship.kg} kg. ${shipSafe(item, a, s) ? `You still make a profit if it weighs ${ship.guess.high} kg.` : `You would lose money if it weighs ${ship.guess.high} kg, so weigh it before you list.`}`);
  }
  if (a.ready && item.target === 'ebay' && s.usDutyPct == null) warn.push('US import duty isn\'t included. Orange Connex charges it to you, so add your rate in Settings.');
  if (item.target === 'ebay' && a.ebay && a.ebay.count < 3) warn.push(`Only ${a.ebay.count} eBay price${a.ebay.count === 1 ? '' : 's'}. Add a few more for a fairer comparison.`);
  if (item.target === 'ebay' && a.ready && item.costRm == null) warn.push('Your cost is set to the Shopee price. If you buy from a supplier, enter that cost instead.');
  const out = (level, title, text) => ({ level, title, text, warn });
  if (!a.ready && a.budget) {
    const b = a.budget; const rm = (n) => `RM${n.toFixed(2)}`; const rest = b.shipping ? '' : ' Shipping isn\'t included yet.';
    if (b.most <= 0) return out('no', 'Too cheap to make a profit', `At the typical eBay price of US$${a.market.toFixed(2)}, fees and shipping leave no room for ${s.minProfitRm > 0 ? `a ${s.marginMin}% margin and RM${s.minProfitRm} profit` : `a ${s.marginMin}% margin`}.`);
    return out('wait', `Buy it for ${rm(b.most)} or less`, `At US$${b.price.toFixed(2)}, that keeps at least ${b.byProfit ? `RM${s.okProfitRm} profit and ${s.okRoi || 0}% ROI` : `a ${s.marginMin}% margin`}.${b.best > b.most * 0.3 ? ` At ${rm(b.best)} or less you keep ${s.marginMax}%.` : ''}${b.postRm > 0 ? ` ${rm(b.postRm)} delivery from Shopee is already counted.` : ''}${rest} Add your cost to check it.`);
  }
  if (!a.ready) return out('wait', 'Add your cost to see the profit', item.target === 'ebay' ? 'Pick a Shopee price above, or enter what the product costs you.' : 'Enter what the product costs you, or check eBay prices above.');
  if (a.verdict === 'impossible') return out('no', 'Fees and margin are over 100%', 'Check the fees and margin in Settings.');
  if (a.market === null) return out('wait', `Check ${other} prices first`, 'The suggested price below only covers your cost and margin. It isn\'t compared with other sellers yet.');
  if (item.target === 'ebay' && item.ebaySource === 'demo') return out('wait', 'These are sample eBay prices', 'Good for trying the app, not for deciding. Add real prices before you proceed.');
  const m = a.atMarket;
  if (m.profitRm <= 0) return out('no', 'You would lose money', `At the typical ${other} price you lose RM${Math.abs(m.profitRm).toFixed(2)} per unit.`);
  if (!enough(m, s)) return out('thin', 'Profit is thin', `At the typical ${other} price your margin is ${m.marginPct}%, below your ${s.marginMin}% target.`);
  if (m.profitRm < s.minProfitRm) return out('thin', 'Profit is small', `At the typical ${other} price you make RM${m.profitRm.toFixed(2)} per unit, below your RM${s.minProfitRm} target.`);
  return out('go', 'Worth selling', `At the typical ${other} price you make RM${m.profitRm.toFixed(2)} per unit, a ${m.marginPct}% margin.`);
}

export function analyse(item, s, others = []) {
  const target = item.target;
  const ship = shipFor(item, s, others);
  const { currency } = channel(target, s);
  const ebayUsd = averageUsd((item.ebayResults || []).map((r) => r.totalUsd));
  const shopeeRm = item.shopeePrice > 0 ? item.shopeePrice : null;
  // Kos dari Shopee belum termasuk pos ke kau. Harga pembekal yang kau taip sendiri tak ditambah.
  const postRm = target === 'ebay' && !(item.costRm > 0 && item.agent?.costRm !== item.costRm) ? s.shopeePostRm || 0 : 0;

  let cost = item.costRm > 0 ? item.costRm : null;
  let costFrom = 'the cost you entered';
  if (cost === null) {
    if (target === 'ebay') { cost = shopeeRm; costFrom = 'the Shopee price'; }
    else { cost = ebayUsd === null ? null : ebayUsd * s.usdMyr; costFrom = 'the average eBay price'; }
  }
  const market = target === 'ebay' ? ebayUsd : shopeeRm;
  const totals = (item.ebayResults || []).map((r) => r.totalUsd).filter((n) => n > 0);
  const ebay = totals.length ? { low: Math.min(...totals), high: Math.max(...totals), count: totals.length } : null;
  const base = { ship, ebay, currency, market: market === null ? null : round2(market), ebayUsd: ebayUsd === null ? null : round2(ebayUsd) };
  if (cost === null) {
    // Belum ada kos: harga ikut apa yang laku, dan berapa paling mahal kau patut beli untuk capai margin.
    if (target !== 'ebay' || !(market > 0)) return { ...base, ready: false };
    const c = channel(target, s); const price = round2(market); const spend = (item.shippingRm ?? ship?.rateRm ?? 0) + (item.otherRm || 0) + c.fixedRm + postRm;
    const most = (m) => Math.floor((Math.min(price * c.rate * (1 - (c.feePct + c.dutyPct + m) / 100), price * c.rate * (1 - (c.feePct + c.dutyPct) / 100) - (s.minProfitRm || 0)) - spend) * 100) / 100;
    // Dua cara untuk memadai: margin sampai sasaran, atau untung RM yang cukup dengan margin sekurang-kurangnya 10%.
    const net = price * c.rate * (1 - (c.feePct + c.dutyPct) / 100) - c.fixedRm; const byRoi = Math.floor((net / (1 + (s.okRoi || 0) / 100) - (spend - c.fixedRm)) * 100) / 100;
    const byMargin = most(s.marginMin); const cash = s.okProfitRm > 0 ? Math.min(most(THIN), byRoi, Math.floor((price * c.rate * (1 - (c.feePct + c.dutyPct) / 100) - Math.max(s.okProfitRm, s.minProfitRm || 0) - spend) * 100) / 100) : -Infinity;
    return { ...base, ready: false, budget: { price, most: Math.max(byMargin, cash), best: most(s.marginMax), byProfit: cash > byMargin, postRm, shipping: Boolean(item.shippingRm ?? ship?.rateRm) } };
  }

  const shipRm = item.shippingRm ?? ship?.rateRm ?? 0;
  const totalCostRm = cost + postRm + shipRm + (item.otherRm || 0);
  const mid = (s.marginMin + s.marginMax) / 2;
  const options = [s.marginMin, mid, s.marginMax].map((m) => {
    const price = priceForMargin(m, totalCostRm, target, s);
    return price === null ? null : { targetMargin: m, price, ...profitAt(price, totalCostRm, target, s) };
  });
  const result = { ...base, ready: true, costRm: round2(cost), costFrom, postRm, totalCostRm: round2(totalCostRm), shipRm: round2(shipRm), breakEven: priceForMargin(0, totalCostRm, target, s), options };
  if (options.some((o) => o === null)) return { ...result, options: [], verdict: 'impossible' };
  // General yang kau tetapkan sendiri mengatasi julat margin. Pasaran masih ditunjuk sebagai amaran.
  const goal = s.goalKind && s.goalPct > 0 ? (s.goalKind === 'roi' ? priceForRoi : priceForMargin)(s.goalPct, totalCostRm, target, s) : null;
  if (goal) result.general = { kind: s.goalKind, pct: s.goalPct, price: goal, ...profitAt(goal, totalCostRm, target, s) };

  const [low, middle, high] = options;
  const floor = Math.max(low.price, priceForProfit(totalCostRm, target, s));
  let recommended = Math.max(middle.price, floor);
  let verdict = 'no-market';
  if (market !== null) {
    if (market < floor) { recommended = floor; verdict = 'above-market'; }
    else { recommended = target === 'ebay' ? round2(market) : Math.min(Math.max(round2(market * 0.98), floor), Math.max(high.price, floor)); verdict = 'ok'; } // eBay: ikut purata penjual lain
    result.atMarket = profitAt(market, totalCostRm, target, s);
  }
  if (goal) { recommended = Math.max(goal, priceForProfit(totalCostRm, target, s)); if (market !== null) verdict = market < recommended ? 'above-market' : 'ok'; }
  result.recommended = { price: recommended, ...profitAt(recommended, totalCostRm, target, s) };
  result.verdict = verdict;
  if (item.listing?.price > 0) result.chosen = profitAt(item.listing.price, totalCostRm, target, s);
  return result;
}
