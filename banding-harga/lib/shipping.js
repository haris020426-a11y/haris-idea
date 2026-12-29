// Kos pos eBay SpeedPAK (Orange Connex). Berat dianggar di weights.js.
import { guessWeight } from './weights.js';
export { guessWeight };

// Kadar Malaysia ke US, SpeedPAK via Quantium (ePAC), disemak satu demi satu di kalkulator rasmi Orange Connex.
// Dicaj ikut berat sebenar, dibundarkan ke atas ke band seterusnya.
export const RATES = {
  checked: '2026-12-28', service: 'eBay SpeedPAK via Quantium', maxKg: 5,
  link: 'https://globalshipping.orangeconnex.asia/my/serviceAndRate/rateCalculator',
  bands: [[0.05, 32.56], [0.1, 32.67], [0.2, 35.89], [0.3, 39.89], [0.4, 43.78], [0.5, 49.89], [0.6, 52.78], [0.7, 55.67], [0.8, 58.56], [0.9, 61.44], [1, 65.11],
    [1.1, 68], [1.2, 70.89], [1.3, 73.78], [1.4, 76.67], [1.5, 80.67], [1.6, 83.44], [1.7, 86.33], [1.8, 89.22], [1.9, 90.56], [2, 95.33],
    [2.5, 111], [3, 126.22], [3.5, 141.44], [4, 156.78], [4.5, 172.11], [5, 189.67]],
};
export function rateFor(kg, extraPct = 0, flatRm = 0) {
  const b = kg > 0 && RATES.bands.find(([max]) => kg <= max + 1e-9);
  return b ? Math.round(b[1] * (100 + (extraPct || 0)) + (flatRm || 0) * 100) / 100 : null;
}

// Berat yang dipakai untuk kiraan: yang kau sahkan, atau tekaan yang ditanda jelas sebagai tekaan.
export function shipFor(it, s, others) {
  if (it.target !== 'ebay') return null;
  const guess = guessWeight(it, others); const confirmed = it.packedKg > 0; const big = !confirmed && Boolean(guess.big); // terlalu besar: SpeedPAK Quantium hadkan panjang + lebar + tinggi 90 cm
  const kg = confirmed ? it.packedKg : guess.kg; const x = s.shipExtraPct; const y = s.shipFlatRm;
  const rate = big ? null : rateFor(kg, x, y); const range = confirmed || big ? null : [rateFor(guess.low, x, y), rateFor(guess.high, x, y)];
  return { kg, confirmed, guess, rateRm: rate, over: rate === null, big, range, manual: it.shippingRm != null };
}
