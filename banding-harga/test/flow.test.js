import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { cutTitle, makeDescription, nameFromLink, popularWords, toHtml } from '../lib/listing.js';
import { createEbay, pictureUrl } from '../lib/ebay.js';
import { requestJson } from '../lib/http.js';
import { openStore } from '../lib/store.js';
import { createApp } from '../server.js';

const H = { 'Content-Type': 'application/json', 'X-App': 'banding-harga' };
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
async function start(t, opts = {}) {
  const app = createApp({ env: {}, dataDir: tmp(t), ...opts });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); });
  const base = `http://127.0.0.1:${app.address().port}`;
  return async (method, p, body, headers = H) => {
    const r = await fetch(base + p, { method, headers, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
    return { status: r.status, type: r.headers.get('content-type'), body: await r.json().catch(() => null) };
  };
}
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]);

test('nama daripada pautan Shopee, tajuk dan perkataan popular', () => {
  assert.equal(nameFromLink('https://shopee.com.my/Botol-Air-Panas-1L-i.123.456?x=1'), 'Botol Air Panas 1L');
  assert.equal(nameFromLink('https://shopee.com.my/product/1/2'), '');
  assert.equal(cutTitle('satu dua tiga empat', 10), 'satu dua');
  assert.deepEqual(popularWords(['New Steel Lunch Box Leakproof', 'Leakproof Bento 500', 'Bento lunch'], 'Lunch Box'), ['Leakproof', 'Bento']);
});

test('penerangan guna fakta yang diisi sahaja, dan HTML selamat', () => {
  const it = { name: 'Lunch box', listing: { title: 'Lunch box', aspects: { Color: 'Blue', Size: '' } }, facts: { features: ['Leakproof <b>lid</b>'], box: [] } };
  const d = makeDescription(it, '');
  assert.equal(d, 'Lunch box\n\nFeatures\n• Leakproof <b>lid</b>\n\nDetails\n• Color: Blue');
  const h = toHtml(d);
  assert.match(h, /<p><b>Features<\/b><\/p><ul><li>Leakproof &#60;b&#62;lid/);
  assert.doesNotMatch(h, /<b>lid/);
});

test('aliran: semak, pilih harga, teruskan, listing siap, luluskan', async (t) => {
  const call = await start(t);
  let r = await call('POST', '/api/items', { name: 'https://shopee.com.my/Steel-Lunch-Box-i.1.2', target: 'ebay' });
  assert.equal(r.body.name, 'Steel Lunch Box');
  const u = `/api/items/${r.body.id}`;
  assert.equal(r.body.advice.level, 'wait');
  r = await call('POST', u + '/offers', { on: 'shopee', price: 20, url: 'https://shopee.com.my/Steel-Lunch-Box-i.1.2' });
  assert.equal(r.body.shopeePrice, 20);
  await call('POST', u + '/search', {});
  r = await call('GET', '/api/state');
  assert.equal(r.body.items[0].ebaySource, 'demo');
  assert.equal(r.body.items[0].advice.level, 'wait', 'data contoh bukan asas keputusan');
  for (const price of [30, 32, 34]) r = await call('POST', u + '/offers', { on: 'ebay', price, shipping: 0 });
  assert.equal(r.body.ebaySource, 'manual'); assert.equal(r.body.ebayResults.length, 3);
  assert.equal(r.body.analysis.shipRm, 52.78, 'pos dianggar ikut berat'); assert.equal(r.body.advice.level, 'thin');
  r = await call('PATCH', u, { packedKg: 0.2 }); assert.equal(r.body.analysis.shipRm, 35.89); assert.equal(r.body.advice.level, 'go');
  r = await call('POST', u + '/skip'); assert.equal(r.body.decision, 'skipped');
  r = await call('POST', u + '/proceed');
  assert.equal(r.body.status, 'draft', 'teruskan tak bermaksud publish');
  assert.equal(r.body.listing.price, r.body.analysis.recommended.price);
  r = await call('PATCH', u, { facts: { features: 'Leakproof\n' }, listing: { aspects: { Material: 'Steel' } } });
  assert.match(r.body.listing.description, /• Leakproof\n\nDetails\n• Material: Steel/);
  r = await call('PATCH', u, { listing: { description: 'Tulisan aku' } });
  r = await call('PATCH', u, { facts: { features: 'Lain' } });
  assert.equal(r.body.listing.description, 'Tulisan aku', 'tulisan sendiri tak ditimpa');
  assert.deepEqual(r.body.missing, []);
  r = await call('POST', u + '/submit');
  r = await call('POST', u + '/approve', { hash: r.body.hash });
  assert.equal(r.body.status, 'simulated');
});

test('simpan: fail yang dikunci sekejap dicuba semula, ralat lain terus dilapor', (t) => {
  const dir = tmp(t); const store = openStore(dir); const real = fs.renameSync; t.after(() => { fs.renameSync = real; });
  let n = 0; const fail = (code, times) => { n = 0; fs.renameSync = (...a) => { if (++n <= times) throw Object.assign(new Error(code), { code }); return real(...a); }; };
  fail('EPERM', 2); store.db.settings.listingNote = 'uji'; store.save(); assert.equal(n, 3); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')).settings.listingNote, 'uji');
  fail('ENOSPC', 1); assert.throws(() => store.save(), /ENOSPC/); assert.equal(n, 1); fail('EPERM', 99); assert.throws(() => store.save(), /EPERM/); assert.equal(n, 11);
});

test('publish eBay: gangguan pelayan dicuba semula, ralat lain terus dilapor, tiada tawaran dibuat bila gagal', async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  const run = async (codes) => {
    const store = openStore(tmp(t)); store.db.tokens.ebay = { access: 'tok', refresh: 'r', expires: Date.now() + 1e6 }; store.db.settings.ebay = { payment: 'P', returns: 'R', fulfillment: 'F', location: 'L' };
    const seen = []; const waits = [];
    globalThis.fetch = async (to, o = {}) => {
      seen.push(o.method || 'GET');
      if (o.method === 'PUT') { const c = codes.shift(); return c ? Response.json({ errors: [{ errorId: c === 500 ? 25001 : 25709, message: 'ralat' }] }, { status: c }) : new Response(null, { status: 204 }); }
      return /publish$/.test(to) ? Response.json({ listingId: '99' }) : Response.json({ offerId: 'OF1', marketplaceId: 'EBAY_US', pricingSummary: { price: { currency: 'USD' } } });
    };
    const it = { id: 'BH1', packedKg: 0.5, listing: { title: 'T', description: 'A', price: 9, stock: 1, categoryId: '1', images: ['https://contoh.test/a.jpg?w=1'], aspects: {} } };
    const out = await createEbay(() => '', store, { wait: async (ms) => waits.push(ms) }).publish(it).catch((e) => e.message); return { out, seen, waits };
  };
  let r = await run([500, 500]); assert.equal(r.out.listingId, '99'); assert.deepEqual(r.waits, [1500, 3000]);
  r = await run([500, 500, 500]); assert.match(r.out, /25001.*Nothing was listed/); assert.deepEqual(r.seen, ['PUT', 'PUT', 'PUT']);
  r = await run([400]); assert.match(r.out, /25709/); assert.deepEqual(r.seen, ['PUT']);
  assert.equal(pictureUrl('http://i.ebayimg.com/a.jpg?x=1'), 'https://i.ebayimg.com/a.jpg'); assert.equal(pictureUrl('https://contoh.test/a.jpg?w=1'), 'https://contoh.test/a.jpg?w=1'); assert.equal(pictureUrl('https://ebayimg.com.palsu.test/a?x=1'), 'https://ebayimg.com.palsu.test/a?x=1');
});

test('publish eBay: hanya ebay.com dalam US$, laman lain dihentikan sebelum publish', async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  for (const [marketplaceId, currency, ok] of [['EBAY_US', 'USD', true], ['EBAY_MY', 'MYR', false], ['EBAY_US', 'MYR', false], [undefined, 'USD', false]]) {
    const store = openStore(tmp(t)); store.db.tokens.ebay = { access: 'tok', refresh: 'r', expires: Date.now() + 1e6 }; store.db.settings.ebay = { payment: 'P', returns: 'R', fulfillment: 'F', location: 'L' }; let live = 0;
    globalThis.fetch = async (to, o = {}) => { if (/publish$/.test(to)) { live++; return Response.json({ listingId: '99' }); } return o.method === 'PUT' ? new Response(null, { status: 204 }) : Response.json({ offerId: 'OF1', marketplaceId, pricingSummary: { price: { currency } } }); };
    const out = await createEbay(() => '', store).publish({ id: 'BH1', listing: { title: 'T', description: 'A', price: 9, stock: 1, categoryId: '1', images: ['https://contoh.test/a.jpg'], aspects: {} } }).catch((e) => e.message);
    if (ok) { assert.equal(out.url, 'https://www.ebay.com/itm/99'); assert.equal(live, 1); } else { assert.match(out, /not ebay\.com in US\$\. Nothing was published/); assert.equal(live, 0); }
  }
  for (const d of ['lib', 'public']) for (const f of fs.readdirSync(new URL(`../${d}/`, import.meta.url)).filter((x) => /\.(js|html)$/.test(x))) assert.doesNotMatch(fs.readFileSync(new URL(`../${d}/${f}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*|\/\/ ebay\.com sahaja.*/gm, ''), /ebay\.com\.my|EBAY_MY/, f);
});

test('permintaan keluar: Accept-Language sebenar, dan header sendiri kekal', async (t) => {
  const got = []; const s = http.createServer((q, r) => { got.push([q.headers['accept-language'], q.headers.authorization]); r.end('{}'); }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => { s.closeAllConnections(); s.close(); });
  const u = `http://127.0.0.1:${s.address().port}`; await requestJson('uji', u); await requestJson('uji', u, { headers: { Authorization: 'Bearer x' } }); assert.deepEqual(got, [['en-US', undefined], ['en-US', 'Bearer x']]);
});

test('gambar: jenis disemak, disimpan dan dibuang bersama produk', async (t) => {
  const call = await start(t);
  assert.equal((await call('POST', '/api/images', Buffer.from('<svg onload=alert(1)>'.repeat(3)), H)).status, 400);
  const { url } = (await call('POST', '/api/images', JPG)).body;
  assert.equal((await call('GET', url)).type, 'image/jpeg');
  const it = (await call('POST', '/api/items', { name: 'x', listing: { images: [url] } })).body;
  assert.deepEqual(it.listing.images, [url]);
  assert.equal((await call('PATCH', `/api/items/${it.id}`, { listing: { images: ['/api/images/../db.json'] } })).status, 400);
  await call('DELETE', `/api/items/${it.id}`);
  assert.equal((await call('GET', url)).status, 404);
});

test('key tak pernah dihantar balik, dan live perlukan akaun', async (t) => {
  const call = await start(t);
  await call('POST', '/api/keys/ebay', { EBAY_CLIENT_ID: 'id-ujian', EBAY_CLIENT_SECRET: 'rahsia-ujian' });
  const s = await call('GET', '/api/state');
  assert.equal(s.body.ebay.hasKeys, true); assert.equal(s.body.ebay.canConnect, false);
  assert.doesNotMatch(JSON.stringify(s.body), /rahsia-ujian|id-ujian/);
  assert.equal((await call('POST', '/api/live', { on: true })).status, 400);
  await call('DELETE', '/api/keys/ebay');
  assert.equal((await call('GET', '/api/state')).body.ebay.hasKeys, false);
});

test('tukar ke live batalkan semakan lama', async (t) => {
  let calls = 0; const e = { hasKeys: false, canConnect: false, connected: true, publish: async () => { calls++; return { listingId: '1', url: 'https://www.ebay.com/itm/1' }; } };
  const call = await start(t, { ebay: e });
  let r = await call('POST', '/api/items', { name: 'Kotak', target: 'ebay', packedKg: 0.1, listing: { description: 'd', price: 9, stock: 1, images: ['https://contoh.test/a.jpg'] } });
  const u = `/api/items/${r.body.id}`;
  r = await call('POST', u + '/submit'); const old = r.body.hash;
  assert.equal((await call('POST', '/api/live', { on: true })).status, 200);
  assert.equal((await call('POST', u + '/approve', { hash: old })).status, 409); assert.equal(calls, 0);
  assert.equal((await call('POST', u + '/submit')).status, 400, 'tiga janji belum disahkan');
  await call('PATCH', u, { vouch: { stock: true, photos: true, real: true } }); assert.equal((await call('POST', u + '/submit')).body.status, 'pending');
  const now = (await call('GET', '/api/state')).body.items[0];
  assert.equal((await call('POST', u + '/approve', { hash: now.hash })).body.status, 'published'); assert.equal(calls, 1);
});

test('permintaan publish eBay: gambar dimuat naik dan medan wajib lengkap', async (t) => {
  const store = openStore(tmp(t)); const seen = [];
  store.db.tokens.ebay = { access: 'tok', refresh: 'r', expires: Date.now() + 1e6 };
  store.db.settings.ebay = { payment: 'P', returns: 'R', fulfillment: 'F', location: 'L' };
  const url = store.saveImage(JPG); const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (to, o = {}) => {
    seen.push({ to: String(to), method: o.method || 'GET', lang: new Headers(o.headers).get('accept-language'), body: typeof o.body === 'string' ? JSON.parse(o.body) : o.body });
    if (/create_image_from_file$/.test(to)) return new Response('{}', { status: 201, headers: { location: 'https://apim.ebay.com/commerce/media/v1_beta/image/v1abc' } });
    if (/image\/v1abc$/.test(to)) return Response.json({ imageUrl: 'https://i.ebayimg.com/00/s/x/$_1.JPG?set_id=8800005007' });
    if (/\/offer$/.test(to)) return Response.json({ offerId: 'OF1' });
    if (/\/publish$/.test(to)) return Response.json({ listingId: '99' });
    if (/\/offer\/OF1$/.test(to)) return Response.json({ marketplaceId: 'EBAY_US', pricingSummary: { price: { currency: 'USD' } } });
    return new Response(null, { status: 204 });
  };
  const it = { id: 'BH1', listing: { title: 'T', description: 'A\n\n• b', price: 12.5, stock: 2, categoryId: '123', images: [url], aspects: { Color: 'Red' } } };
  const out = await createEbay(() => '', store).publish(it, { kg: 0.3 });
  assert.equal(seen.find((x) => x.method === 'PUT').body.packageWeightAndSize.weight.value, 0.3, 'berat anggaran dihantar bila kau belum timbang');
  assert.equal(out.url, 'https://www.ebay.com/itm/99');
  assert.ok(seen[0].body.get('image').size > 0);
  assert.ok(seen.length >= 5); for (const x of seen) assert.equal(x.lang, 'en-US', `${x.method} ${x.to}: eBay tolak Accept-Language "*"`);
  const inv = seen.find((x) => x.method === 'PUT').body.product;
  assert.deepEqual(inv.imageUrls, ['https://i.ebayimg.com/00/s/x/$_1.JPG'], 'hujung ?set_id dibuang'); assert.deepEqual(inv.aspects, { Color: ['Red'], Brand: ['Unbranded'] });
  const offer = seen.find((x) => /\/offer$/.test(x.to)).body;
  assert.equal(offer.marketplaceId, 'EBAY_US'); assert.equal(offer.pricingSummary.price.currency, 'USD'); assert.equal(offer.listingDuration, 'GTC'); assert.equal(offer.merchantLocationKey, 'L'); assert.equal(offer.pricingSummary.price.value, '12.50'); assert.match(offer.listingDescription, /<ul><li>b/);
});
