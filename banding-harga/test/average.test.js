import test from 'node:test';
import assert from 'node:assert/strict';
import { averageOf, averageTyped, parseShopee, pickPrice, readShopee } from '../lib/average.js';

// Susun atur sebenar halaman carian Shopee, disalin 29 Disember 2026.
const card = (title, now, was, sold, extra = '') => `${title}\nRM\n${now}\n${was ? `RM\n${was}\n-15%\n` : ''}${extra}4.9\n${sold ? `${sold} sold\n` : ''}Tomorrow\nSelangor\nFind Similar\n`;
export const PAGE = `SHOPS RELATED TO "DUREX CLOSE FIT 12"\nMore Shops\nBIG Pharmacy\n\n4.9\n274.1k Followers\nVisit Shop\n-13%\nDurex Condom 3s (Love/ Together/ Close/ Comfort)\nRM\n8.04\n10k+ sold\nAd\nSearch result for 'durex close fit 12'\nSort by\nRelevance\nLatest\nTop Sales\nPrice\n1/2\n`
  + card("[Authentic] Durex Condom Close Fit 12's Kondom", '27.97', '32.90', '100k+', 'Shopee Lagi Murah\n') + card('Durex Close Fit Condoms, 12 Pack, Natural Feel, Latex, 3 Pack', '25.90', '26.00', '429')
  + card('[Bundle of 3] Durex Close Fit Condoms (Tighter) | Pack of 12 For Men | 49mm', '63.75', '98.70', '10k+') + card("Durex Close Fit Condoms (12's)", '41.90', '66.50', '').replace('4.9', '5.0 Shop Rating') + card("Durex Close Fit Condoms (12's)", '41.90', '66.50', '200')
  + card('DUREX Close Fit / Extra Safe / Love / Together Easy-On / Comfort XL (3s / 12s / 18s)', '27.19', '30.63', '20k+') + card("Durex Close Fit Condoms (12's)", '29.61', '32.90', '100k+') + card("Durex Close Fit Condoms, Heightened Sensation, 12's", '26.90', '49.90', '153') + '1\n2\n';

test('halaman Shopee yang disalin: tajuk, harga sekarang dan jumlah terjual', () => {
  const r = parseShopee(PAGE); assert.equal(r.length, 8, 'iklan kedai di atas tak dikira');
  assert.deepEqual(r[0], { title: "[Authentic] Durex Condom Close Fit 12's Kondom", priceRm: 27.97, sold: 100000 }); assert.equal(r.at(-1).sold, 153);
  assert.deepEqual(parseShopee('Bekas makanan keluli\nRM12.90 - RM20.00\n5 sold\nBekas makanan plastik\nRM1,234.50\n1.2k+ sold'), [{ title: 'Bekas makanan plastik', priceRm: 1234.5, sold: 1200 }], 'harga ikut pilihan tak diteka');
  assert.deepEqual(parseShopee('tiada harga di sini'), []);
});

test('purata macam Durex: barang sama sahaja, harga yang terlalu tinggi ditolak', () => {
  const { offer } = readShopee(PAGE, 'Durex Close Fit Condoms 12s'); assert.deepEqual(offer.from.map((x) => x.priceRm).sort(), [26.9, 27.97, 29.61]); assert.equal(offer.priceRm, 28.16); assert.equal(offer.left, 1);
  assert.equal(readShopee(PAGE, 'Batik sarong cotton').offer, null, 'barang lain: jangan teka');
});

test('bilangan berlainan tak dicampur, tapi ukuran bukan bilangan', () => {
  const o = { title: 'Gel pen blue 12 pcs', priceRm: 10 }; assert.equal(averageOf(o, [o, { title: 'Gel pen blue 6 pcs', priceRm: 9 }]), null);
  assert.equal(averageOf(o, [o, { title: 'Gel pen blue 12pcs 0.5mm', priceRm: 11 }]).priceRm, 10.5);
  assert.deepEqual([averageTyped([27.97, 29.61, 26.9]).priceRm, averageTyped([27.97, 29.61, 26.9, 41.9]).from.length, averageTyped([10, 30])], [28.16, 3, null]);
});

test('taip atau tampal: satu kotak untuk semua', () => {
  assert.equal(pickPrice({ price: 'RM27.97, RM29.61, RM26.90' }, 'x').priceRm, 28.16); assert.equal(pickPrice({ price: '1,234.50' }, 'x').priceRm, 1234.5); assert.equal(pickPrice({ price: 25 }, 'x').from, undefined);
  for (const price of ['', 'abc', '-5', '0']) assert.throws(() => pickPrice({ price }, 'x'), /Enter the price/); assert.throws(() => pickPrice({ price: '10 30' }, 'x'), /too far apart/);
  assert.throws(() => pickPrice({ text: 'halaman kosong' }, 'x'), /No Shopee prices/); assert.throws(() => pickPrice({ text: PAGE }, 'Batik sarong cotton'), /none clearly match/);
  assert.equal(pickPrice({ text: PAGE }, 'Durex Close Fit Condoms 12s').priceRm, 28.16);
  assert.equal(pickPrice({ text: 'Steel lunch box round\nRM10.00\n5 sold\n' }, '3 x Steel lunch box round').priceRm, 30, 'eBay jual tiga, Shopee satu');
});
