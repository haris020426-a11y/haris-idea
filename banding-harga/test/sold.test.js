import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { commonName, groupSold, merge, parseSold, soldUrl } from '../lib/sold.js';
import { createApp } from '../server.js';

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ago = (n) => { const d = new Date(Date.now() - n * 864e5); return `${NAMES[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
const card = (id, date, title, price, ship) => `@@ITM:${id}\n@@IMG:https://i.ebayimg.com/images/g/${id}/s-l500.webp\nSold  ${date}\n@@ITM:${id}\nNew Listing\n${title}\nOpens in a new window or tab\nBrand New\n${price}\nBuy It Now\n${ship}\nLocated in Malaysia\nkedai_ku 99.8% positive (1.2K)\n`;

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
  assert.deepEqual(parseSold('hello\n$20', '2026-12-28'), { rows: [], older: 0, skipped: 0 });
});

test('teks biasa tanpa pautan pun boleh dibaca', () => {
  const r = parseSold('Sold Dec 20, 2026\nSteel Lunch Box 1.4L\nBrand New\n$25.99\nor Best Offer\n+$4.01 delivery', '2026-12-28');
  assert.equal(r.rows.length, 1); assert.equal(r.rows[0].id, null); assert.equal(r.rows[0].totalUsd, 30);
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
  const { id } = (await call('POST', '/sold', { q: 'Lunch box', text })).body; await call('POST', '/sold', { q: 'lunch BOX', text });
  let s = (await call('GET', '/sold')).body.searches; assert.equal(s.length, 1); assert.equal(s[0].count, 3); assert.equal(s[0].groups[0].itemId, null);
  assert.equal((await call('GET', '/state')).body.items.length, 0);
  r = await call('POST', `/sold/${id}/use`, { key: s[0].groups[0].key, name: 'Lunch box besi aku' });
  assert.equal(r.body.name, 'Lunch box besi aku'); assert.equal(r.body.analysis.ebayMedianUsd, 32); assert.equal(r.body.status, 'draft'); assert.equal(r.body.decision, null);
  assert.deepEqual(r.body.listing.images, [], 'gambar penjual lain tak disalin'); assert.equal(r.body.listing.description, '');
  s = (await call('GET', '/sold')).body.searches; assert.equal(s[0].groups[0].itemId, r.body.id);
});
