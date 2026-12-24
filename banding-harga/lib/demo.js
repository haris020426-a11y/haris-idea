// Data contoh yang stabil untuk carian sama. Bukan harga sebenar.
export function demoSearch(q) {
  let h = 7;
  for (const c of q.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const base = 15 + (h % 4500) / 100;
  return [0.82, 0.93, 1, 1.08, 1.24].map((f, i) => {
    const priceUsd = Math.round(base * f * 100) / 100;
    const shippingUsd = i % 2 ? 4.99 : 0;
    return { demo: true, title: `[SAMPLE] ${q} #${i + 1}`, url: null, priceUsd, shippingUsd, totalUsd: Math.round((priceUsd + shippingUsd) * 100) / 100 };
  });
}
