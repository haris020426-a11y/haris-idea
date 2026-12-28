import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createEbay } from '../lib/ebay.js';
import { orderRows } from '../lib/orders.js';
import { DEFAULT_SETTINGS } from '../lib/pricing.js';
import { openStore } from '../lib/store.js';
import { createApp } from '../server.js';

const H = { 'Content-Type': 'application/json', 'X-App': 'banding-harga' };
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
async function start(t, opts = {}) {
  const app = createApp({ env: {}, dataDir: tmp(t), ...opts });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); });
  const base = `http://127.0.0.1:${app.address().port}`;
  const call = async (method, p, body, headers = {}) => { const r = await fetch(base + p, { method, headers: { ...H, ...headers }, body: body && JSON.stringify(body) }); return { status: r.status, head: r.headers, body: await r.json().catch(() => null) }; };
  return Object.assign(call, { host: base.slice(7) });
}
const usd = (value) => ({ value: String(value), currency: 'USD' });
const order = (id, over = {}, line = {}) => ({ orderId: id, creationDate: '2026-12-20T17:30:00.000Z', orderPaymentStatus: 'PAID', cancelStatus: { cancelState: 'NONE_REQUESTED' }, totalMarketplaceFee: usd(3), buyer: { username: 'pembeli-rahsia' }, lineItems: [{ lineItemId: '1', title: 'Lunch box', quantity: 2, total: usd(20), ...line }], ...over });
const base = { items: [], ledger: [], hidden: [], settings: { ...DEFAULT_SETTINGS, usdMyr: 4, ebayFxPct: 3 } };

test('order: jumlah RM, yuran sebenar, waktu Malaysia dan padanan produk', () => {
  const items = [{ id: 'BHA', target: 'ebay', listingId: '777' }, { id: 'BHB' }];
  const { rows } = orderRows([order('O1', {}, { legacyItemId: '777' }), order('O2', {}, { sku: 'BHB' }), order('O3')], { ...base, items });
  const by = Object.fromEntries(rows.map((r) => [r.orderId, r]));
  assert.equal(by.O1.amountRm, 80); assert.equal(by.O1.feeRm, 14.4); assert.equal(by.O1.at, '2026-12-21T01:30');
  assert.equal(by.O1.itemId, 'BHA'); assert.equal(by.O2.itemId, 'BHB'); assert.equal(by.O3.itemId, null);
  assert.doesNotMatch(JSON.stringify(rows), /pembeli-rahsia/);
});

test('order: belum bayar, dibatalkan, disorok dan mata wang lain', () => {
  const list = [order('P', { orderPaymentStatus: 'PENDING' }), order('C', { cancelStatus: { cancelState: 'CANCELED' } }), order('R', { orderPaymentStatus: 'FULLY_REFUNDED' }), order('H'), order('G', {}, { total: { value: '9', currency: 'GBP' } }), order('V', {}, { total: { value: '9', currency: 'GBP', convertedFromValue: '12', convertedFromCurrency: 'USD' } })];
  const { rows, changed } = orderRows(list, { ...base, hidden: ['H/1'], ledger: [{ id: 'TX1', ebayLine: 'C/1', itemName: 'x' }] });
  assert.deepEqual(rows.map((r) => [r.orderId, r.amountRm]).sort(), [['G', null], ['V', 48]]);
  assert.deepEqual(changed.map((c) => c.id), ['TX1']);
  const two = orderRows([order('M', { lineItems: [{ lineItemId: '1', quantity: 1, total: usd(30) }, { lineItemId: '2', quantity: 1, total: usd(10) }], totalMarketplaceFee: usd(4) })], { ...base, settings: { ...base.settings, ebayFxPct: 0 } });
  assert.deepEqual(two.rows.map((r) => r.feeRm).sort((a, b) => a - b), [4, 12], 'yuran dibahagi ikut nilai');
});

test('order masuk rekod hanya bila ditekan Add, sekali sahaja', async (t) => {
  const list = [order('O1'), order('O2')];
  const call = await start(t, { ebay: { hasKeys: true, canConnect: true, connected: true, orders: async () => list } });
  const it = (await call('POST', '/api/items', { name: 'Lunch box', target: 'ebay' })).body;
  assert.equal((await call('GET', '/api/ebay/orders')).body.rows.length, 2);
  assert.equal((await call('GET', '/api/state')).body.ledgerCount, 0, 'lihat sahaja tak merekod');
  let r = await call('POST', '/api/ebay/orders', { add: [{ key: 'O1/1', itemId: it.id }] });
  assert.equal(r.body.added, 0); assert.match(r.body.failed[0].error, /Only 0 in stock/);
  await call('POST', '/api/ledger', { type: 'purchase', itemId: it.id, qty: 5, amountRm: 50, at: '2026-12-01T10:00' });
  const both = await Promise.all([1, 2].map(() => call('POST', '/api/ebay/orders', { add: [{ key: 'O1/1', itemId: it.id }] })));
  assert.equal(both[0].body.added + both[1].body.added, 1, 'tekan dua kali tak merekod dua kali');
  let s = (await call('GET', '/api/state')).body;
  assert.equal(s.items[0].stock.onHand, 3); const e = s.ledger.find((x) => x.type === 'sale');
  assert.equal(e.channel, 'ebay'); assert.equal(e.receivedAt, null); assert.equal(e.note, 'eBay order O1');
  await call('POST', '/api/ebay/orders', { hide: ['O2/1'] });
  assert.equal((await call('GET', '/api/ebay/orders')).body.rows.length, 0);
  assert.doesNotMatch(JSON.stringify(s), /pembeli-rahsia/);
});

test('notis padam akaun: cabaran eBay dijawab tanpa log masuk, kandungan tak dipercayai', async (t) => {
  const dir = tmp(t); const pw = 'ujian-sahaja-panjang';
  const call = await start(t, { hosted: true, dataDir: dir, env: { APP_PASSWORD: pw } });
  const login = await call('POST', '/api/login', { password: pw });
  const { notice } = (await call('GET', '/api/state', null, { Cookie: login.head.get('set-cookie').split(';')[0] })).body.ebay;
  assert.match(notice.token, /^[\w-]{32,80}$/); assert.equal(notice.url, `https://${call.host}/ebay/account-deletion`);
  const r = await call('GET', '/ebay/account-deletion?challenge_code=abc');
  assert.equal(r.body.challengeResponse, crypto.createHash('sha256').update('abc' + notice.token + notice.url).digest('hex'));
  assert.match(r.head.get('content-type'), /application\/json/);
  assert.equal((await call('GET', '/ebay/account-deletion')).status, 400);
  const before = fs.readFileSync(path.join(dir, 'db.json'), 'utf8');
  assert.equal((await call('POST', '/ebay/account-deletion', { notification: { data: { username: 'x' } } })).status, 204);
  assert.equal(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'), before);
  assert.equal((await call('GET', '/api/state')).status, 401);
});

test('log masuk eBay: hanya yang dimulakan dari app diterima', async (t) => {
  let done = 0; let state;
  const ebay = { hasKeys: true, canConnect: true, connected: false, connectUrl: (s) => { state = s; return 'https://auth.ebay.com/?state=' + s; }, finishConnect: async () => { done++; } };
  const call = await start(t, { ebay });
  const back = (s) => call('POST', '/api/connect/ebay', { url: `https://contoh.test/?state=${s}&code=v%5E1.1%23x&expires_in=299` });
  assert.equal((await back('orang-lain')).status, 400);
  await call('GET', '/api/connect/ebay');
  assert.equal((await back(state)).status, 200); assert.equal(done, 1);
  assert.equal((await back(state)).status, 400, 'sekali guna');
});

test('panggilan eBay: uji key, dan order diambil halaman demi halaman', async (t) => {
  const store = openStore(tmp(t)); store.db.tokens.ebay = { access: 'tok', refresh: 'r', expires: Date.now() + 1e6 };
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); const seen = []; let mode = 'baik';
  globalThis.fetch = async (to) => {
    const u = new URL(to); seen.push(u);
    if (/oauth2\/token/.test(u.pathname)) return mode === 'salah' ? Response.json({ error: 'invalid_client', error_description: 'client authentication failed' }, { status: 401 }) : Response.json({ access_token: 'app', expires_in: 7200 });
    if (/item_summary/.test(u.pathname)) return mode === 'tiada-izin' ? Response.json({ errors: [{ message: 'Insufficient permissions' }] }, { status: 403 }) : Response.json({ itemSummaries: [] });
    return Response.json(u.searchParams.get('offset') === '0' ? { orders: [order('A')], next: 'ada' } : { orders: [order('B')] });
  };
  let secret = 's1'; const e = createEbay((k) => (k === 'EBAY_CLIENT_SECRET' ? secret : k === 'EBAY_ENV' ? '' : 'id'), store);
  assert.deepEqual(await e.check(), { ok: true, search: true });
  mode = 'tiada-izin'; assert.equal((await e.check()).search, false);
  mode = 'salah'; secret = 's2'; assert.deepEqual([(await e.check()).ok], [false], 'token lama tak diguna untuk key baru');
  assert.deepEqual((await e.orders()).map((o) => o.orderId), ['A', 'B']);
  const q = seen.at(-1).searchParams; assert.match(q.get('filter'), /^creationdate:\[\d{4}-.*Z\.\.\]$/); assert.equal(q.get('limit'), '200');
  assert.match(e.connectUrl('abc'), /sell\.fulfillment\.readonly/); assert.match(e.connectUrl('abc'), /state=abc/);
});

test('polisi: seller yang belum aktifkan Business Policies diberitahu apa nak buat, ralat lain kekal', async (t) => {
  const store = openStore(tmp(t)); store.db.tokens = { ...store.db.tokens, ebay: { access: 'x', refresh: 'y', expires: Date.now() + 1e6 } };
  const ebay = createEbay((k) => ({ EBAY_CLIENT_ID: 'a', EBAY_CLIENT_SECRET: 'b' })[k] || '', store);
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); let errors = [{ errorId: 20403, message: 'Invalid', longMessage: 'User is not eligible for Business Policy.' }];
  globalThis.fetch = async (u) => String(u).includes('_policy') ? new Response(JSON.stringify({ errors }), { status: 400 }) : new Response('{"locations":[]}');
  await assert.rejects(ebay.setup(), /bp\/policyoptin, press Get started/);
  errors = [{ errorId: 20500, message: 'System error' }]; await assert.rejects(ebay.setup(), /eBay policies: System error/);
});
