import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { commonName, factsFrom, groupSold, merge, parseSold, soldUrl } from '../lib/sold.js';
import { createApp } from '../server.js';
import { tidyPixels } from '../public/photo.js';

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ago = (n) => { const d = new Date(Date.now() - n * 864e5); return `${NAMES[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
const card = (id, date, title, price, ship, from = 'Located in Malaysia') => `@@ITM:${id}\n@@IMG:https://i.ebayimg.com/images/g/${id}/s-l500.webp\nSold  ${date}\n@@ITM:${id}\nNew Listing\n${title}\nOpens in a new window or tab\nBrand New\n${price}\nBuy It Now\n${ship}\n${from}\nkedai_ku 99.8% positive (1.2K)\n`;

test('baca halaman terjual: nama, harga, pos, tarikh, dan buang yang lebih 30 hari', () => {
  const text = 'Shop by category\nAll Filters\n5,400+ results for batik\nShop on eBay\n$20.00\n'
    + card('111111111111', 'Dec 20, 2026', 'Batik Sarong Cotton Handmade', '$25.50', '+$5.00 delivery')
    + card('222222222222', '18 Dec 2026', 'Batik Shirt Men Large', 'RM 80.00', 'Free delivery')
    + card('333333333333', 'Dec 19, 2026', 'Batik Scarf Silk', '£9.00', 'Free delivery')
    + card('444444444444', 'Nov 2, 2026', 'Batik Old Sale Cloth', '$12.00', 'Free delivery')
    + card('555555555555', 'Dec 21, 2026', 'Batik Fabric Per Metre', '$10.00 to $15.00', '+$2.50 delivery in 5-9 days');
  const r = parseSold(text, '2026-12-28', 4);
  assert.deepEqual(r.rows.map((x) => [x.id, x.title, x.date, x.priceUsd, x.shippingUsd, x.totalUsd]), [
    ['555555555555', 'Batik Fabric Per Metre', '2026-12-21', 10, 2.5, 12.5],
    ['111111111111', 'Batik Sarong Cotton Handmade', '2026-12-20', 25.5, 5, 30.5],
    ['222222222222', 'Batik Shirt Men Large', '2026-12-18', 20, 0, 20]]);
  assert.equal(r.older, 1); assert.equal(r.skipped, 1, 'mata wang lain dilangkau');
  assert.equal(r.rows[1].img, 'https://i.ebayimg.com/images/g/111111111111/s-l500.webp');
  assert.deepEqual(parseSold('hello\n$20', '2026-12-28'), { dates: {}, rows: [], unknown: [], abroad: 0, older: 0, skipped: 0 });
});

test('teks biasa tanpa pautan pun boleh dibaca', () => {
  const r = parseSold('Sold Dec 20, 2026\nSteel Lunch Box 1.4L\nBrand New\n$25.99\nor Best Offer\n+$4.01 delivery\nLocated in\nMalaysia', '2026-12-28');
  assert.equal(r.rows.length, 1); assert.equal(r.rows[0].id, null); assert.equal(r.rows[0].totalUsd, 30);
});

test('penjual Malaysia sahaja: negara lain dibuang, yang tak pasti diasingkan', () => {
  const from = ['Located in Malaysia', 'from Malaysia', 'Item location: Kuala Lumpur, Malaysia', 'from China', 'Located in United States', 'Free delivery from Singapore', '99% positive'];
  const text = from.map((f, i) => card(`${100000000000 + i}`, 'Dec 20, 2026', `Batik kain made in Malaysia ${i}`, '$10.00', 'Free delivery', f)).join('');
  const r = parseSold(text, '2026-12-28');
  assert.deepEqual(r.rows.map((x) => x.id), ['100000000000', '100000000001', '100000000002']);
  assert.equal(r.abroad, 3); assert.deepEqual(r.unknown.map((x) => x.id), ['100000000006'], 'Malaysia dalam tajuk tak dikira');
  assert.match(soldUrl('batik'), /saslc=1&_salic=127/);
});

test('barang yang belum terjual tak dikira', () => {
  const unsold = (id) => `@@ITM:${id}\n@@IMG:https://i.ebayimg.com/images/g/z/s-l500.webp\n@@ITM:${id}\nBatik belum laku\nBrand New\n$99.00\n+$9.00 delivery\nLocated in Malaysia\n`;
  const r = parseSold(unsold('900000000001') + card('100000000001', 'Dec 20, 2026', 'Batik dah laku', '$10.00', 'or Best Offer', '99% positive') + unsold('900000000002'), '2026-12-28');
  assert.equal(r.rows.length, 0, 'lokasi barang sebelah tak dipinjam'); assert.deepEqual(r.unknown.map((x) => [x.id, x.totalUsd]), [['100000000001', 10]]);
});

test('butiran hanya dari apa yang disebut kebanyakan tajuk', () => {
  assert.deepEqual(factsFrom(['Cotton Batik Sarong 200cm Handmade', 'Cotton Batik Sarong 200cm', 'Silk Batik Sarong 200cm Handmade']), ['Brand new', 'Material: cotton', 'Size: 200cm', 'Handmade', 'Ships from Malaysia']);
  assert.deepEqual(factsFrom(['Kerepek pisang']), ['Brand new', 'Ships from Malaysia']);
});

test('gambar: latar kosong diputihkan, latar ramai benda dibiarkan', () => {
  const make = (bg) => { const d = new Uint8ClampedArray(100 * 100 * 4); for (let p = 0; p < 1e4; p++) { const x = p % 100; const y = (p / 100) | 0; const inside = x >= 30 && x < 60 && y >= 20 && y < 80; const c = inside ? [150, 30, 30] : bg(x, y); d.set([...c, 255], p * 4); } return d; };
  const plain = make((x) => [205 + (x % 3), 204, 200]); assert.deepEqual(tidyPixels(plain, 100, 100), { x: 30, y: 20, w: 30, h: 60 });
  assert.deepEqual([...plain.slice(0, 3)], [255, 255, 255]); const mid = (50 * 100 + 45) * 4; assert.ok(plain[mid] > 140 && plain[mid + 1] < 60, 'warna barang kekal');
  assert.equal(tidyPixels(make((x, y) => [(x * 37) % 255, (y * 53) % 255, 90]), 100, 100), null);
  assert.equal(tidyPixels(make(() => [30, 60, 40]), 100, 100), null, 'latar gelap tak dipotong');
});

test('kumpul barang serupa, paling laku di atas, dan tampalan baru digabung', () => {
  const row = (id, title, date, totalUsd) => ({ id, title, date, totalUsd, priceUsd: totalUsd, shippingUsd: 0 });
  const a = [row('1', 'Steel Lunch Box 1.4L Leakproof Blue', '2026-12-27', 24), row('2', 'Steel Lunch Box 1.4L Leakproof Red', '2026-12-10', 26), row('3', 'NEW Steel Lunch Box 1.4L Leakproof', '2026-12-20', 25), row('4', 'Pewter Mug Engraved', '2026-12-26', 60)];
  const g = groupSold(a, '2026-12-28');
  assert.equal(g.length, 2); assert.equal(g[0].n, 3); assert.equal(g[0].week, 1); assert.equal(g[0].mid, 25); assert.equal(g[0].name, 'Steel Lunch Box 1.4L Leakproof');
  assert.equal(commonName(['Satu Dua']), 'Satu Dua');
  const m = merge(a, [a[0], row('1', a[0].title, '2026-12-28', 24)], '2026-12-28'); assert.equal(m.length, 5);
  assert.equal(merge(a, [], '2027-01-15').length, 3, 'yang lama gugur sendiri');
  assert.match(soldUrl('lunch box'), /LH_Sold=1/);
});

test('simpan dan jadikan listing hanya bila disuruh', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); const app = createApp({ env: {}, dataDir: dir });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); });
  const call = async (method, p, body) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method, headers: { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const text = [1, 2, 3].map((n) => card(`${n}`.repeat(12), ago(n), `Steel Lunch Box 1.4L Leakproof ${['Blue', 'Red', 'Green'][n - 1]}`, `$${30 + n}.00`, 'Free delivery')).join('') + 'x'.repeat(300000);
  let r = await call('POST', '/sold/read', { text }); assert.equal(r.body.count, 3); assert.equal((await call('GET', '/sold')).body.searches.length, 0, 'baca tak menyimpan');
  assert.equal((await call('POST', '/sold', { q: 'x', text: 'kosong' })).status, 400);
  const blank = text.replaceAll('Located in Malaysia', ''); r = await call('POST', '/sold/read', { text: blank }); assert.equal(r.body.count, 0); assert.equal(r.body.unknown, 3);
  assert.equal((await call('POST', '/sold', { q: 'x', text: blank })).status, 400, 'tak pasti = tak disimpan');
  assert.equal((await call('POST', '/sold/read', { text: blank, malaysia: true })).body.count, 3);
  const { id } = (await call('POST', '/sold', { q: 'Lunch box', text })).body; await call('POST', '/sold', { q: 'lunch BOX', text });
  let s = (await call('GET', '/sold')).body.searches; assert.equal(s.length, 1); assert.equal(s[0].count, 3); assert.equal(s[0].groups[0].itemId, null);
  assert.equal((await call('GET', '/state')).body.items.length, 0);
  r = await call('POST', `/sold/${id}/use`, { key: s[0].groups[0].key, name: 'Lunch box besi aku' });
  assert.equal(r.body.name, 'Lunch box besi aku'); assert.equal(r.body.analysis.ebayMedianUsd, 32); assert.equal(r.body.status, 'draft'); assert.equal(r.body.decision, 'proceed');
  assert.deepEqual(r.body.listing.images, [], 'gambar penjual lain tak disalin'); 
  const own = r.body; assert.match(own.listing.description, /Lunch box besi aku[\s\S]*Material: steel/); assert.match(own.listing.description, /Capacity: 1.4L[\s\S]*Leakproof[\s\S]*Ships from Malaysia/);
  assert.equal(own.listing.price, 31.36, 'harga ikut median terjual'); assert.ok(own.analysis.budget.most > own.analysis.budget.best);
  assert.ok(own.missing.some((x) => /Add your cost/.test(x)), 'tanpa kos, tak boleh dihantar untuk kelulusan');
  assert.equal((await call('POST', `/items/${own.id}/submit`)).status, 400);
  let u = (await call('PATCH', `/items/${own.id}`, { costRm: 15, packedKg: 0.2 })).body; assert.equal(u.listing.price, u.analysis.recommended.price, 'harga ikut kos baru'); assert.ok(u.analysis.recommended.marginPct >= 30);
  u = (await call('PATCH', `/items/${own.id}`, { listing: { price: 40 } })).body; u = (await call('PATCH', `/items/${own.id}`, { costRm: 20 })).body; assert.equal(u.listing.price, 40, 'harga kau sendiri tak disentuh');
  const again = await call('POST', `/sold/${id}/use`, { key: s[0].groups[0].key }); assert.equal(again.body.id, own.id, 'tekan dua kali tak buat salinan');
  s = (await call('GET', '/sold')).body.searches; assert.equal(s[0].groups[0].itemId, r.body.id);
});
