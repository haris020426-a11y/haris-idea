import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fromShare, isShopee, shopeeKey } from '../lib/listing.js';
import { createApp } from '../server.js';

async function start(t, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); const app = createApp({ env: {}, dataDir: dir, ...opts });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  return async (method, p, body) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method, headers: { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
}
const state = async (call) => (await call('GET', '/state')).body;

test('teks dari Shopee: nama, harga dan pautan', () => {
  assert.deepEqual(fromShare('Check out Lunch Box 1.4L at 10% off! RM25.90 only. Get it on Shopee now! https://my.shp.ee/abc'), { name: 'Lunch Box 1.4L', url: 'https://my.shp.ee/abc', priceRm: 25.9 });
  assert.deepEqual(fromShare('Tengok Botol Air 1L dengan harga RM1,250.00. Dapatkannya di Shopee sekarang! https://shopee.com.my/product/1/2'), { name: 'Botol Air 1L', url: 'https://shopee.com.my/product/1/2', priceRm: 1250 });
  assert.equal(fromShare('https://shopee.com.my/Botol-Air-i.1.2').name, 'Botol Air');
  assert.deepEqual(fromShare(''), { name: '', url: '', priceRm: null });
  for (const u of ['https://shopee.evil.com/a', 'https://evil.test/shopee.com.my', 'http://shopee.com.my/a', 'https://notshopee.com.my/a']) assert.equal(isShopee(u), false, u);
  assert.equal(shopeeKey('https://shopee.com.my/a-i.1.2?x=1'), shopeeKey('https://shopee.com.my/product/1/2'));
});

test('kongsi dari Shopee tak simpan apa-apa, dan barang yang sama dikenali', async (t) => {
  const call = await start(t); const text = 'Lunch Box RM20 https://shopee.com.my/Lunch-Box-i.1.2';
  let r = await call('POST', '/share', { text });
  assert.equal(r.body.match, null); assert.equal((await state(call)).items.length, 0);
  const it = (await call('POST', '/items', { name: r.body.name, shopeePrice: r.body.priceRm, shopeeUrl: r.body.url, target: 'ebay' })).body;
  assert.equal(it.shopeePrice, 20); assert.equal(it.shopeeOffers.length, 1);
  r = await call('POST', '/share', { text: 'Nama lain RM23 https://shopee.com.my/product/1/2?share=1' });
  assert.equal(r.body.match.id, it.id); assert.equal((await state(call)).items[0].shopeePrice, 20, 'harga belum berubah');
});

test('semak semula: listing live tak disentuh, yang belum live perlu diluluskan semula', async (t) => {
  let sent = 0; const ebay = { hasKeys: false, canConnect: false, connected: true, publish: async () => { sent++; return { listingId: '1', url: 'https://www.ebay.com/itm/1' }; } };
  const call = await start(t, { ebay });
  const it = (await call('POST', '/items', { name: 'Kotak', target: 'ebay', shopeePrice: 20, packedKg: 0.1, listing: { description: 'd', price: 12, stock: 1, images: ['https://contoh.test/a.jpg'] } })).body; const u = `/items/${it.id}`;
  await call('POST', '/live', { on: true }); await call('PATCH', u, { vouch: { stock: true, photos: true, real: true } });
  let r = await call('POST', u + '/submit'); const old = r.body.hash;
  r = await call('POST', u + '/recheck', { price: 22 });
  assert.equal(r.body.status, 'draft'); assert.equal((await call('POST', u + '/approve', { hash: old })).status, 409); assert.equal(sent, 0);
  r = await call('POST', u + '/submit'); r = await call('POST', u + '/approve', { hash: r.body.hash }); assert.equal(r.body.status, 'published'); assert.equal(sent, 1);
  const listing = r.body.listing; const margin = r.body.analysis.chosen.marginPct;
  r = await call('POST', u + '/recheck', { price: 30 });
  assert.equal(r.body.status, 'published'); assert.deepEqual(r.body.listing, listing); assert.equal(sent, 1);
  assert.equal(r.body.shopeePrice, 30); assert.equal(r.body.shopeeWas.priceRm, 22); assert.ok(r.body.analysis.chosen.marginPct < margin);
  assert.equal((await call('POST', u + '/recheck', { price: '' })).status, 400);
  assert.equal((await call('PATCH', u, { listing: { price: 1 } })).status, 409);
});
