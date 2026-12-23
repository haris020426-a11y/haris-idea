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
  const base = { currency, market: market === null ? null : round2(market), ebayMedianUsd: ebayMedianUsd === null ? null : round2(ebayMedianUsd) };
  if (cost === null) return { ...base, ready: false };

  const totalCostRm = cost + (item.shippingRm || 0) + (item.otherRm || 0);
  const mid = (s.marginMin + s.marginMax) / 2;
  const options = [s.marginMin, mid, s.marginMax].map((m) => {
    const price = priceForMargin(m, totalCostRm, target, s);
    return price === null ? null : { targetMargin: m, price, ...profitAt(price, totalCostRm, target, s) };
  });
  const result = { ...base, ready: true, costRm: round2(cost), costFrom, totalCostRm: round2(totalCostRm), options };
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
