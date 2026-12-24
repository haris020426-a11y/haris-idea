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
  lowStock: 3,
  listingNote: '',
  live: false,
  ebay: { payment: '', returns: '', fulfillment: '', location: '' },
};

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const ceil2 = (n) => Math.ceil(n * 100 - 1e-9) / 100;

export function median(nums) {
  const s = nums.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function channel(target, s) {
  return target === 'ebay'
    ? { rate: s.usdMyr, feePct: s.ebayFeePct + s.ebayFxPct, fixedRm: s.ebayFixedUsd * s.usdMyr, currency: 'USD' }
    : { rate: 1, feePct: s.shopeeFeePct, fixedRm: s.shopeeFixedRm, currency: 'RM' };
}

export function profitAt(price, totalCostRm, target, s) {
  const c = channel(target, s);
  const revenueRm = price * c.rate;
  const feesRm = (revenueRm * c.feePct) / 100 + c.fixedRm;
  const profitRm = revenueRm - feesRm - totalCostRm;
  return { revenueRm: round2(revenueRm), feesRm: round2(feesRm), profitRm: round2(profitRm), marginPct: round2((profitRm / revenueRm) * 100) };
}

export function priceForMargin(marginPct, totalCostRm, target, s) {
  const c = channel(target, s);
  const keep = 1 - (c.feePct + marginPct) / 100;
  if (keep <= 0) return null; // yuran + margin melebihi 100%
  return ceil2((totalCostRm + c.fixedRm) / keep / c.rate);
}

// Bantu buat keputusan: patut teruskan atau tak, dan kenapa.
export function decide(item, a, s) {
  const other = item.target === 'ebay' ? 'eBay' : 'Shopee';
  const warn = [];
  if (a.ready && item.shippingRm == null) warn.push('Shipping cost is blank, so the real profit will be lower than shown.');
  if (item.target === 'ebay' && a.ebay && a.ebay.count < 3) warn.push(`Only ${a.ebay.count} eBay price${a.ebay.count === 1 ? '' : 's'}. Add a few more for a fairer comparison.`);
  if (item.target === 'ebay' && a.ready && item.costRm == null) warn.push('Your cost is set to the Shopee price. If you buy from a supplier, enter that cost instead.');
  const out = (level, title, text) => ({ level, title, text, warn });
  if (!a.ready) return out('wait', 'Add your cost to see the profit', item.target === 'ebay' ? 'Pick a Shopee price above, or enter what the product costs you.' : 'Enter what the product costs you, or check eBay prices above.');
  if (a.verdict === 'impossible') return out('no', 'Fees and margin are over 100%', 'Check the fees and margin in Settings.');
  if (a.market === null) return out('wait', `Check ${other} prices first`, 'The suggested price below only covers your cost and margin. It isn\'t compared with other sellers yet.');
  if (item.target === 'ebay' && item.ebaySource === 'demo') return out('wait', 'These are sample eBay prices', 'Good for trying the app, not for deciding. Add real prices before you proceed.');
  const m = a.atMarket;
  if (m.profitRm <= 0) return out('no', 'You would lose money', `At the typical ${other} price you lose RM${Math.abs(m.profitRm).toFixed(2)} per unit.`);
  if (m.marginPct < s.marginMin) return out('thin', 'Profit is thin', `At the typical ${other} price your margin is ${m.marginPct}%, below your ${s.marginMin}% target.`);
  return out('go', 'Worth selling', `At the typical ${other} price you make RM${m.profitRm.toFixed(2)} per unit, a ${m.marginPct}% margin.`);
}

export function analyse(item, s) {
  const target = item.target;
  const { currency } = channel(target, s);
  const ebayMedianUsd = median((item.ebayResults || []).map((r) => r.totalUsd));
  const shopeeRm = item.shopeePrice > 0 ? item.shopeePrice : null;

  let cost = item.costRm > 0 ? item.costRm : null;
  let costFrom = 'the cost you entered';
  if (cost === null) {
    if (target === 'ebay') { cost = shopeeRm; costFrom = 'the Shopee price'; }
    else { cost = ebayMedianUsd === null ? null : ebayMedianUsd * s.usdMyr; costFrom = 'the eBay median price'; }
  }
  const market = target === 'ebay' ? ebayMedianUsd : shopeeRm;
  const totals = (item.ebayResults || []).map((r) => r.totalUsd).filter((n) => n > 0);
  const ebay = totals.length ? { low: Math.min(...totals), high: Math.max(...totals), count: totals.length } : null;
  const base = { ebay, currency, market: market === null ? null : round2(market), ebayMedianUsd: ebayMedianUsd === null ? null : round2(ebayMedianUsd) };
  if (cost === null) return { ...base, ready: false };

  const totalCostRm = cost + (item.shippingRm || 0) + (item.otherRm || 0);
  const mid = (s.marginMin + s.marginMax) / 2;
  const options = [s.marginMin, mid, s.marginMax].map((m) => {
    const price = priceForMargin(m, totalCostRm, target, s);
    return price === null ? null : { targetMargin: m, price, ...profitAt(price, totalCostRm, target, s) };
  });
  const result = { ...base, ready: true, costRm: round2(cost), costFrom, totalCostRm: round2(totalCostRm), breakEven: priceForMargin(0, totalCostRm, target, s), options };
  if (options.some((o) => o === null)) return { ...result, options: [], verdict: 'impossible' };

  const [low, middle, high] = options;
  let recommended = middle.price;
  let verdict = 'no-market';
  if (market !== null) {
    if (market < low.price) { recommended = low.price; verdict = 'above-market'; }
    else { recommended = Math.min(Math.max(round2(market * 0.98), low.price), high.price); verdict = 'ok'; }
    result.atMarket = profitAt(market, totalCostRm, target, s);
  }
  result.recommended = { price: recommended, ...profitAt(recommended, totalCostRm, target, s) };
  result.verdict = verdict;
  if (item.listing?.price > 0) result.chosen = profitAt(item.listing.price, totalCostRm, target, s);
  return result;
}
