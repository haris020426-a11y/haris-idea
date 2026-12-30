import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_SETTINGS as S, analyse, priceForMargin, profitAt } from '../lib/pricing.js';
import { createApp } from '../server.js';

const H = { 'Content-Type': 'application/json', 'X-App': 'banding-harga' };
async function start(t, opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-'));
  const app = createApp({ env: {}, dataDir, ...opts });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${app.address().port}`;
  return async (method, p, body, headers = H) => {
    const r = await fetch(base + p, { method, headers, body: body && JSON.stringify(body) });
    return { status: r.status, cookie: r.headers.get('set-cookie'), body: await r.json().catch(() => null) };
  };
}
const fake = (publish) => ({ hasKeys: false, canConnect: false, connected: true, publish });
const LISTING = { title: 'Botol air', description: 'Botol air 1 liter', price: 60, stock: 2, weightKg: 0.5, images: ['https://contoh.test/a.jpg'] };

test('harga cadangan betul-betul capai margin sasaran', () => {
  for (const target of ['ebay', 'shopee']) for (const m of [30, 37.5, 45]) {
    const got = profitAt(priceForMargin(m, 50, target, S), 50, target, S).marginPct;
    assert.ok(Math.abs(got - m) < 0.1, `${target} ${m} dapat ${got}`);
  }
});

test('contoh kiraan eBay tangan: modal RM50, margin 30%', () => {
  // (50 + 1.6) / (1 - 0.18 - 0.30) / 4 = 24.807..., bundar naik
  assert.equal(priceForMargin(30, 50, 'ebay', S), 24.81);
});

test('cadangan ikut purata penjual lain di eBay, dan tak pernah di bawah margin minimum', () => {
  for (const usd of [1, 26, 30, 500]) {
    const a = analyse({ target: 'ebay', costRm: 50, shippingRm: 0, ebayResults: [{ totalUsd: usd }], listing: {} }, S);
    assert.ok(a.recommended.marginPct >= 29.99, `${usd}: ${a.recommended.marginPct}`); if (usd > 1) assert.equal(a.recommended.price, usd);
    assert.equal(a.verdict, usd === 1 ? 'above-market' : 'ok');
  }
});

test('yuran terlalu tinggi tak hasilkan harga mengarut', () => {
  const a = analyse({ target: 'shopee', costRm: 10, listing: {} }, { ...S, shopeeFeePct: 60 });
  assert.equal(a.verdict, 'impossible');
});

test('live: tak publish tanpa kelulusan, dan sekali sahaja', async (t) => {
  let calls = 0;
  const call = await start(t, { env: { PUBLISH_LIVE: 'ya' }, shopee: fake(async () => { calls++; return { listingId: '1', url: 'https://shopee.com.my/1' }; }) });
  let r = await call('POST', '/api/items', { name: 'Botol', costRm: 20, listing: LISTING });
  const u = `/api/items/${r.body.id}`;
  assert.equal((await call('POST', u + '/approve', { hash: r.body.hash })).status, 409);
  r = await call('POST', u + '/submit');
  assert.equal(r.body.status, 'pending');
  assert.equal(calls, 0);
  const old = r.body.hash;
  await call('PATCH', u, { listing: { price: 99 } });
  assert.equal((await call('POST', u + '/approve', { hash: old })).status, 409, 'edit batalkan permohonan');
  r = await call('POST', u + '/submit');
  assert.equal((await call('POST', u + '/approve', { hash: old })).status, 409, 'hash lama ditolak');
  assert.equal(calls, 0);
  const both = await Promise.all([call('POST', u + '/approve', { hash: r.body.hash }), call('POST', u + '/approve', { hash: r.body.hash })]);
  assert.deepEqual(both.map((x) => x.status).sort(), [200, 409]);
  assert.equal(calls, 1);
});

test('mod simulasi tak panggil platform', async (t) => {
  const boom = fake(() => { throw new Error('tak patut dipanggil'); });
  const call = await start(t, { shopee: boom, ebay: boom });
  let r = await call('POST', '/api/items', { name: 'Botol', listing: LISTING });
  r = await call('POST', `/api/items/${r.body.id}/submit`);
  r = await call('POST', `/api/items/${r.body.id}/approve`, { hash: r.body.hash });
  assert.equal(r.body.status, 'simulated');
});

test('data contoh eBay tak boleh dipublish live', async (t) => {
  const call = await start(t, { env: { PUBLISH_LIVE: 'ya' } });
  const r = await call('POST', '/api/items', { name: 'Botol', listing: LISTING });
  await call('POST', `/api/items/${r.body.id}/search`, {});
  assert.equal((await call('POST', `/api/items/${r.body.id}/submit`)).status, 400);
});

test('ralat platform disimpan dan perlukan kelulusan semula', async (t) => {
  const call = await start(t, { env: { PUBLISH_LIVE: 'ya' }, shopee: fake(async () => { throw new Error('kategori salah'); }) });
  let r = await call('POST', '/api/items', { name: 'Botol', listing: LISTING });
  r = await call('POST', `/api/items/${r.body.id}/submit`);
  r = await call('POST', `/api/items/${r.body.id}/approve`, { hash: r.body.hash });
  assert.equal(r.body.status, 'failed');
  assert.equal(r.body.error, 'kategori salah');
  assert.equal((await call('POST', `/api/items/${r.body.id}/approve`, { hash: r.body.hash })).status, 409);
});

test('kata laluan, header app dan pautan bahaya', async (t) => {
  const call = await start(t, { env: { APP_PASSWORD: 'ujian-sahaja' } });
  assert.equal((await call('GET', '/api/state')).status, 401);
  assert.equal((await call('POST', '/api/login', { password: 'salah' })).status, 401);
  const ok = await call('POST', '/api/login', { password: 'ujian-sahaja' });
  const h = { ...H, Cookie: ok.cookie.split(';')[0] };
  assert.equal((await call('GET', '/api/state', null, h)).status, 200);
  assert.equal((await call('POST', '/api/items', { name: 'x' }, { Cookie: h.Cookie })).status, 403);
  assert.equal((await call('POST', '/api/items', { name: 'x', shopeeUrl: 'javascript:alert(1)' }, h)).status, 400);
});
