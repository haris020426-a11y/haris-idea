import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createEbay } from '../lib/ebay.js';
import { draftReply, plain, understand } from '../lib/reply.js';
import { offEbay } from '../lib/safety.js';
import { openStore } from '../lib/store.js';
import { createApp } from '../server.js';

const H = { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }; const ID = 'BH00000000000A';
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const usd = (v) => ({ value: String(v), currency: 'USD' }); const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
const item = (o = {}) => ({ id: ID, name: 'Steel lunch box blue 1L', target: 'ebay', status: 'published', decision: 'proceed', createdAt: ago(500), publishedAt: ago(400), costRm: 20, shippingRm: 30, otherRm: null, packedKg: 0.3, shopeePrice: null, shopeeOffers: [], shopeeUrl: '', ebayResults: [], ebaySource: null, facts: { features: ['Leakproof'], box: [] }, listing: { title: 'Steel lunch box blue 1L', price: 40, stock: 2, images: [], description: '', aspects: {}, categoryId: '' }, listingId: '110000000001', listingUrl: 'https://www.ebay.com/itm/110000000001', ebayOfferId: 'OF1', ...o });
const order = (id, o = {}) => ({ orderId: id, sellerId: 'kedai', creationDate: ago(30), orderPaymentStatus: 'PAID', orderFulfillmentStatus: 'NOT_STARTED', cancelStatus: { cancelState: 'NONE_REQUESTED' }, totalMarketplaceFee: usd(6), buyer: { username: 'pembeli-rahsia' }, lineItems: [{ lineItemId: 'L1', sku: ID, legacyItemId: '110000000001', title: 'Steel lunch box blue 1L', quantity: 1, total: usd(40), lineItemFulfillmentInstructions: { shipByDate: ago(-20) } }], ...o });
const msg = (from, to, text, h) => ({ senderUsername: from, recipientUsername: to, messageBody: text, createdDate: ago(h) });
async function start(t, { live = true, extra = true, ebay = {}, items = [item()], reader } = {}) {
  const dir = tmp(t); fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ items, settings: { live, usdMyr: 4, usDutyPct: 0 } })); const log = []; const note = (k) => async (...a) => { log.push([k, ...a]); };
  const app = createApp({ env: {}, dataDir: dir, reader, ebay: { hasKeys: true, canConnect: true, connected: true, extra, orders: async () => [order('O-1'), order('O-2', { orderFulfillmentStatus: 'FULFILLED', creationDate: ago(200) })],
    conversations: async () => [{ conversationId: 'C|1', conversationType: 'FROM_MEMBERS', unreadCount: 1, referenceType: 'LISTING', referenceId: '110000000001', latestMessage: msg('pembeli-rahsia', 'kedai', 'Hi, it arrived <b>broken</b>', 2) }, { conversationId: 'C2', unreadCount: 0, latestMessage: msg('kedai', 'lain', 'Thank you', 5) }],
    conversation: async () => [msg('pembeli-rahsia', 'kedai', 'Hi, it arrived <b>broken</b>', 2)], sendMessage: note('send'), markRead: note('read'), ship: note('ship'), setOffer: note('offer'), offer: async () => ({ price: 40, quantity: 2, live: true }), promote: async (...a) => { log.push(['promote', ...a]); return 'CAMP'; }, unpromote: note('stop'),
    search: async () => [30, 32, 34].map((p, i) => ({ title: 'Steel lunch box blue 1L new', url: `https://www.ebay.com/itm/22000000000${i}`, totalUsd: p })), traffic: async () => ({ 110000000001: { shown: 900, views: 40, sold: 0 } }), standards: async () => [{ program: 'PROGRAM_US', standardsLevel: 'ABOVE_STANDARD', cycle: { cycleType: 'CURRENT' } }], funds: async () => ({ totalFunds: usd(80), availableFunds: usd(50), processingFunds: usd(10), fundsOnHold: usd(20) }), payouts: async () => [{ payoutId: 'P1', payoutDate: ago(50), amount: usd(12), payoutStatus: 'SUCCEEDED' }], ...ebay } });
  await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); });
  const call = async (method, p, body) => { const r = await fetch(`http://127.0.0.1:${app.address().port}${p}`, { method, headers: H, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  return Object.assign(call, { log, file: () => fs.readFileSync(path.join(dir, 'db.json'), 'utf8') });
}

test('mesej: maksud difahami, dan jawapan tak menjanjikan refund atau keluar dari eBay', () => {
  const kind = (x) => understand(x).kind;
  assert.deepEqual(['Where is my package?', 'I have not received it yet', 'It came damaged', 'Please cancel my order', 'I want a refund', 'Can you do a discount?', 'Is this available?', 'Thanks, great seller', 'What is the width?', 'How do I pay the import fees before receiving the item?', 'Will it fit my 2012 Sentra?', 'Do you ship to Canada?', 'Do you allow bundle to save some money?', 'Can you change the address?', 'Mese sito debolberlo', '¿Dónde está mi paquete?', 'Ok', 'Tnks so much', 'What do you think?'].map(kind), ['where', 'late', 'problem', 'cancel', 'refund', 'discount', 'stock', 'thanks', 'details', 'fees', 'fit', 'shipping', 'discount', 'address', 'refund', 'where', 'thanks', 'thanks', 'question']);
  for (const k of ['where', 'late', 'problem', 'cancel', 'refund', 'address', 'fees', 'fit', 'shipping', 'discount', 'stock', 'details', 'thanks', 'question']) for (const order of [null, { state: 'sent' }, { state: 'ship', due: ago(-20) }]) { const r = draftReply(k, { order, stock: 1, duty: true, details: [['Material', 'Cotton']] }).text; assert.equal(offEbay(r), null, k); assert.doesNotMatch(r, /undefined|null|I (?:will|'ll) refund/); }
  assert.equal(draftReply('question').sure, false, 'soalan yang tak difahami tak dianggap terjawab'); assert.equal(draftReply('fees').sure, false); assert.match(draftReply('fees', { duty: true }).text, /already covered/); assert.match(draftReply('where', { hours: 100 }).text, /late reply/); assert.doesNotMatch(draftReply('fit', { text: 'Will it fit my 2012 Sentra?' }).text, /year/, 'tak tanya benda yang pembeli dah beritahu'); assert.doesNotMatch(draftReply('thanks', { text: 'Thank you.' }).text, /arrived/);
  assert.equal(plain('Hi<br>there &amp; <b>you</b>'), 'Hi\nthere & you');
  assert.ok(offEbay('WhatsApp me at 012-3456789')); assert.ok(offEbay('see www.kedai.com')); assert.equal(offEbay('See https://www.ebay.com/itm/1 for size'), null); assert.ok(offEbay('https://ebay.com.fake.net/x'));
});

test('customer service: masalah di atas, tiada data pembeli dalam fail, hantar hanya bila ditekan', async (t) => {
  const call = await start(t); const list = (await call('GET', '/api/desk/messages')).body.rows;
  assert.deepEqual(list.map((r) => [r.who, r.kind, r.answered]), [['pembeli-rahsia', 'problem', false], ['lain', 'thanks', true]]);
  const c = (await call('GET', '/api/desk/messages/C%7C1')).body; assert.equal(c.order.id, 'O-1'); assert.match(c.draft, /photo/); assert.equal(c.messages[0].text, 'Hi, it arrived broken'); assert.equal(call.log.length, 0, 'membuka tak menghantar apa-apa');
  assert.equal((await call('POST', '/api/desk/messages/C%7C1/send', { text: 'Email me at a@b.com' })).status, 400); assert.equal((await call('POST', '/api/desk/messages/tiada/send', { text: 'Hi' })).status, 404); assert.equal(call.log.length, 0);
  assert.equal((await call('POST', '/api/desk/messages/C%7C1/send', { text: 'Hi, sorry about that.' })).status, 200); assert.deepEqual(call.log, [['send', 'C|1', 'Hi, sorry about that.'], ['read', 'C|1']]);
  assert.doesNotMatch(call.file(), /pembeli-rahsia|broken/);
  assert.equal((await call('POST', '/api/desk/messages/C%7C1/write')).status, 400, 'tiada key Claude');
});

test('Claude menulis cadangan sahaja, tanpa nama pembeli', async (t) => {
  let sent; const call = await start(t, { reader: { hasKey: true, reply: async (x) => { sent = JSON.stringify(x); return 'Hello there'; } } });
  const made = (await call('POST', '/api/desk/messages/C%7C1/write')).body; assert.equal(made.text, 'Hello there'); assert.equal(made.warn, null); assert.ok(made.last); assert.doesNotMatch(sent, /pembeli-rahsia/); assert.equal(call.log.length, 0);
});

test('order: tarikh hantar, barang yang perlu dibeli dulu, dan tracking', async (t) => {
  const call = await start(t); const r = (await call('GET', '/api/desk/orders')).body; assert.deepEqual(r.rows.map((x) => [x.id, x.state, x.soon]), [['O-1', 'ship', true], ['O-2', 'sent', false]]); assert.equal(r.rows[0].lines[0].buy.n, 1); assert.equal(typeof r.rows[0].profitRm, 'number'); assert.doesNotMatch(JSON.stringify(r), /pembeli-rahsia/);
  assert.equal((await call('POST', '/api/desk/orders/O-1/ship', { carrier: 'DHL', tracking: '??' })).status, 400); assert.equal((await call('POST', '/api/desk/orders/O-2/ship', { carrier: 'DHL', tracking: 'AB1234567' })).status, 409);
  assert.equal((await call('POST', '/api/desk/orders/O-1/ship', { carrier: 'DHL', tracking: 'AB 123-4567' })).status, 200); assert.deepEqual(call.log, [['ship', 'O-1', { carrier: 'DHL', tracking: 'AB1234567', lines: [{ lineItemId: 'L1', quantity: 1 }] }]]);
});

test('harga: cadangan ikut pasaran, harga pilihan kau tak dihalang, dan menukar hanya bila ditekan', async (t) => {
  const call = await start(t); assert.equal((await call('POST', '/api/desk/prices/check', {})).body.n, 1); let r = (await call('GET', '/api/desk/prices')).body.rows[0];
  assert.equal(r.seen.mid, 32); assert.equal(r.level, 'lower'); assert.ok(r.to < 40 && r.to > r.breakEven); assert.equal(call.log.length, 0);
  for (const price of [5, 24]) { // rugi, dan bawah ROI: dua-dua keputusan pemilik
    const s = await call('POST', '/api/desk/prices/set', { id: ID, price }); assert.equal(s.status, 200); assert.equal(s.body.level, 'own'); assert.match(s.body.say, price === 5 ? /You chose this price\. It loses RM/ : /You chose this price/); assert.equal(s.body.to, undefined);
  }
  const all = (await call('GET', '/api/desk/prices')).body; const own = all.rows[0]; assert.ok(Math.abs(24 * all.rates.rate * all.rates.keep - all.rates.fixedRm - own.spendRm - own.profitRm) < 0.02, 'untung yang ditunjuk semasa menaip sama dengan server'); assert.equal((await call('GET', '/api/desk')).body.prices, 0, 'tak ditanda sebagai masalah');
  assert.equal((await call('POST', '/api/desk/prices/set', { id: ID, price: 0.5 })).status, 400); call.log.length = 0; await call('POST', '/api/desk/prices/set', { id: ID, price: 40 }); call.log.length = 0;
  assert.equal((await call('POST', '/api/desk/prices/set', { id: ID, price: r.to })).status, 200); assert.deepEqual(call.log, [['offer', { sku: ID, offerId: 'OF1', price: r.to }]]); r = (await call('GET', '/api/state')).body.items[0]; assert.ok(r.listing.price < 40);
});

test('harga: bila tak dapat lawan, turun hanya sampai had untung', async (t) => {
  const near = (p) => async () => [p, p + 1, p + 2].map((x, i) => ({ title: 'Steel lunch box blue 1L new', url: `https://www.ebay.com/itm/22000000000${i}`, totalUsd: x }));
  const call = await start(t, { ebay: { search: near(15) } }); await call('POST', '/api/desk/prices/check', {}); const r = (await call('GET', '/api/desk/prices')).body.rows[0];
  assert.equal(r.level, 'lower'); assert.ok(r.to > 16 && r.to < 40); await call('POST', '/api/desk/prices/set', { id: ID, price: r.to }); const after = (await call('GET', '/api/desk/prices')).body.rows[0]; assert.equal(after.level, 'bad', 'tak dicadangkan turun lagi'); assert.ok(after.profitRm >= 29.9 && after.roiPct >= 34.9);
});

test('stok dan iklan: amaran, had untung, sekali sahaja', async (t) => {
  const call = await start(t); const s = (await call('GET', '/api/desk/stock')).body.rows[0]; assert.deepEqual([s.onEbay, s.have, s.level], [2, 0, 'care']);
  assert.equal((await call('POST', '/api/desk/stock', { id: ID, quantity: 1.5 })).status, 400); assert.equal((await call('POST', '/api/desk/stock', { id: ID, quantity: 1 })).status, 200);
  const m = (await call('GET', '/api/desk/marketing')).body.rows[0]; assert.ok(m.tips.some((x) => /nobody bought/.test(x))); assert.ok(m.suggest >= 2 && m.suggest <= m.room.most);
  assert.equal((await call('POST', '/api/desk/ads', { id: ID, pct: 1 })).status, 400); assert.equal((await call('POST', '/api/desk/ads', { id: ID, pct: 90 })).status, 400);
  const two = await Promise.all([1, 2].map(() => call('POST', '/api/desk/ads', { id: ID, pct: 3 }))); assert.deepEqual(two.map((x) => x.status).sort(), [200, 409]); assert.equal(call.log.filter((x) => x[0] === 'promote').length, 1);
  assert.equal((await call('POST', '/api/desk/ads/stop', { id: ID })).status, 200); assert.deepEqual(call.log.at(-1), ['stop', 'CAMP']);
});

test('analitik, payout dan ringkasan; mod simulasi dan login lama tak boleh mengubah eBay', async (t) => {
  const call = await start(t); const a = (await call('GET', '/api/desk/analytics')).body; assert.equal(a.level, 'Above Standard'); assert.equal(a.listings[0].views, 40);
  assert.equal((await call('GET', '/api/desk/payouts')).body.funds.hold.value, 20); const d = (await call('GET', '/api/desk')).body; assert.deepEqual([d.unread, d.orders, d.ship, d.active], [1, 2, 1, 1]); assert.match(d.todo[0].text, /don't have in hand|problem/);
  const sim = await start(t, { live: false }); for (const [p, b] of [['/prices/set', { id: ID, price: 39 }], ['/stock', { id: ID, quantity: 1 }], ['/ads', { id: ID, pct: 3 }], ['/orders/O-1/ship', { carrier: 'DHL', tracking: 'AB1234567' }], ['/messages/C2/send', { text: 'Hi' }]]) assert.equal((await sim('POST', '/api/desk' + p, b)).status, 409, p); assert.equal(sim.log.length, 0);
  const old = await start(t, { extra: false }); assert.equal((await old('GET', '/api/desk/messages')).status, 409); assert.equal((await old('GET', '/api/desk/orders')).status, 200); assert.equal((await old('GET', '/api/desk')).body.unread, null);
});

test('login lama kekal dengan akses lama; panggilan eBay yang baru betul bentuknya', async (t) => {
  const store = openStore(tmp(t)); store.db.tokens.ebay = { access: 'a', refresh: 'r', expires: 0 }; const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); const seen = []; let adFails = false;
  globalThis.fetch = async (to, o = {}) => {
    const u = new URL(to); const body = o.body && !(o.body instanceof URLSearchParams) ? JSON.parse(o.body) : o.body; seen.push({ m: o.method || 'GET', u, body });
    if (/oauth2\/token/.test(u.pathname)) return Response.json({ access_token: 'b', refresh_token: 'r2', expires_in: 7200 });
    if (/ad_campaign$/.test(u.pathname)) return new Response(null, { status: 201, headers: { location: 'https://api.ebay.com/sell/marketing/v1/ad_campaign/777' } });
    if (/bulk_create_ads/.test(u.pathname)) return Response.json({ responses: [adFails ? { statusCode: 400, errors: [{ message: 'Not eligible' }] } : { statusCode: 201 }] });
    if (/\/offer\//.test(u.pathname)) return Response.json({ marketplaceId: 'EBAY_US', status: 'PUBLISHED', availableQuantity: 3, listing: { listingStatus: 'ACTIVE' }, pricingSummary: { price: usd(9) } });
    if (/traffic_report/.test(u.pathname)) return Response.json({ header: { metrics: [{ key: 'LISTING_VIEWS_TOTAL' }, { key: 'LISTING_IMPRESSION_TOTAL' }, { key: 'TRANSACTION' }] }, records: [{ dimensionValues: [{ value: '11' }], metricValues: [{ value: 4 }, { value: 90 }, { value: 1 }] }] });
    return /conversation$/.test(u.pathname) ? Response.json({ conversations: [] }) : new Response(null, { status: 204 });
  };
  const e = createEbay((k) => (k === 'EBAY_ENV' ? '' : 'id'), store); assert.equal(e.extra, false); await e.conversations(); assert.doesNotMatch(seen[0].body.get('scope'), /commerce\.message/, 'akses baru tak diminta untuk token lama');
  assert.doesNotMatch(e.connectUrl('x'), /commerce\.message/); assert.match(e.connectUrl('x', true), /commerce\.message/); await e.finishConnect(new URLSearchParams({ code: 'c' }), true); assert.equal(e.extra, true); store.db.tokens.ebay.expires = 0; await e.markRead('C'); assert.match(seen.at(-2).body.get('scope'), /sell\.finances/);
  assert.deepEqual(await e.traffic(['11']), { 11: { shown: 90, views: 4, sold: 1 } }); assert.match(seen.at(-1).u.searchParams.get('filter'), /^marketplace_ids:\{EBAY_US\},listing_ids:\{11\},date_range:\[\d{8}\.\.\d{8}\]$/);
  await e.setOffer({ sku: 'S', offerId: 'O', price: 9.5 }); assert.deepEqual(seen.at(-1).body, { requests: [{ sku: 'S', offers: [{ offerId: 'O', price: { currency: 'USD', value: '9.50' } }] }] });
  assert.equal(await e.promote('11', 3, 'n'), '777'); adFails = true; await assert.rejects(e.promote('11', 3, 'n'), /Not eligible/); assert.match(seen.at(-1).u.pathname, /777\/end$/, 'kempen kosong ditamatkan');
  await e.funds(); assert.equal(seen.at(-1).u.host, 'apiz.ebay.com');
});

test('cadangan balasan: sedia terus, hantar hanya bila diluluskan, dan mesej baru menghalang jawapan lama', async (t) => {
  let talk = [msg('kedai', 'pembeli-rahsia', 'Thank you for your order', 30), msg('pembeli-rahsia', 'kedai', 'It came damaged', 3), msg('pembeli-rahsia', 'kedai', 'What now?', 2)];
  const call = await start(t, { ebay: { conversations: async () => [{ conversationId: 'C|1', unreadCount: 1, referenceType: 'LISTING', referenceId: '110000000001', latestMessage: talk.at(-1) }, { conversationId: 'C2', unreadCount: 0, latestMessage: msg('kedai', 'lain', 'Thank you', 5) }], conversation: async () => talk } });
  let d = (await call('GET', '/api/desk/messages')).body; assert.equal(d.ready.length, 1); assert.equal(d.auto, false, 'tiada key Claude'); const [r] = d.ready;
  assert.equal(r.kind, 'problem', 'semua mesej sejak jawapan terakhir dibaca'); assert.deepEqual(r.asked.map((x) => x.text), ['It came damaged', 'What now?']); assert.equal(r.sure, true); assert.match(r.draft, /photo/); assert.equal((await call('GET', '/api/desk')).body.replies, 1); assert.equal(call.log.length, 0);
  // Pembeli menulis lagi selepas kau membuka halaman: jawapan lama tak dihantar.
  talk = [...talk, msg('pembeli-rahsia', 'kedai', 'Never mind, please cancel', 0)]; const bad = await call('POST', '/api/desk/messages/C%7C1/send', { text: r.draft, last: r.last }); assert.equal(bad.status, 409); assert.match(bad.body.error, /newer message/); assert.equal(call.log.length, 0);
  d = (await call('GET', '/api/desk/messages')).body; assert.equal(d.ready[0].asked.length, 3);
  // Tak perlu dijawab: hilang dari senarai, dan muncul semula bila pembeli menulis lagi. Isi mesej tak disimpan.
  await call('POST', '/api/desk/messages/C%7C1/done', { last: d.ready[0].last }); d = (await call('GET', '/api/desk/messages')).body; assert.equal(d.ready.length, 0); assert.equal(d.rows.length, 2); assert.doesNotMatch(call.file(), /pembeli-rahsia|cancel|damaged/);
  talk = [...talk, { ...msg('pembeli-rahsia', 'kedai', 'Hello?', 0), createdDate: new Date(Date.now() + 1000).toISOString() }]; await call('POST', '/api/desk/refresh'); d = (await call('GET', '/api/desk/messages')).body; assert.equal(d.ready.length, 1);
  assert.equal((await call('POST', '/api/desk/messages/C%7C1/send', { text: d.ready[0].draft, last: d.ready[0].last })).status, 200); assert.deepEqual(call.log.map((x) => x[0]), ['send', 'read']);
});
test('cadangan balasan: nama kedai tak diketahui, jadi mesej kau sendiri tak dijawab', async (t) => {
  const one = [msg('kedai', 'lain', 'Hello sir', 5)]; const call = await start(t, { ebay: { orders: async () => [], conversations: async () => [{ conversationId: 'C2', unreadCount: 0, latestMessage: one[0] }], conversation: async () => one } });
  assert.equal((await call('GET', '/api/desk/messages')).body.ready.length, 0);
});
test('Claude automatik: boleh dimatikan', async (t) => {
  const call = await start(t, { reader: { hasKey: true, reply: async () => 'Hi' } }); assert.equal((await call('GET', '/api/desk/messages')).body.auto, true);
  await call('POST', '/api/desk/replies/auto', { on: false }); assert.equal((await call('GET', '/api/desk/messages')).body.auto, false);
});

test('jualan eBay ikut tempoh: 90 hari dari order biasa, tarikh lama diambil sampai dua tahun', async (t) => {
  const day = (d) => ago(d * 24); const asked = []; const all = [order('N1', { creationDate: ago(0) }), order('N2', { creationDate: day(20) }), order('N3', { creationDate: day(40) }), order('X1', { creationDate: day(10), orderPaymentStatus: 'FULLY_REFUNDED' }), order('T1', { creationDate: day(200) }), order('T2', { creationDate: day(400) })];
  const call = await start(t, { ebay: { orders: async (from, to) => { asked.push(from); const lo = from ?? Date.now() - 90 * 864e5; return all.filter((o) => Date.parse(o.creationDate) >= lo && Date.parse(o.creationDate) <= (to ?? Date.now())); } } });
  const get = async (p) => (await call('GET', '/api/desk/sales/' + p)).body; const d = (n) => new Date(Date.now() - n * 864e5 + 288e5).toISOString().slice(0, 10);
  const m = await get('30d'); assert.deepEqual([m.now.orders, m.now.salesRm, m.now.units, m.before.orders, m.buckets.length], [2, 320, 2, 1, 30]); assert.equal(m.buckets.at(-1).rm, 160); assert.equal(m.best[0].units, 2); assert.deepEqual(asked, [undefined], 'tempoh dekat tak minta order lama');
  assert.equal((await get('today')).now.orders, 1);
  const old = await get(`${d(210)}~${d(190)}`); assert.deepEqual([old.now.orders, old.unit, old.since, old.from], [1, 'day', null, d(210)]); assert.ok(asked.at(-1) > 0);
  const n = asked.length; await get(`${d(205)}~${d(195)}`); assert.equal(asked.length, n, 'yang dah diambil dipakai semula');
  const far = await get(`${d(900)}~${d(0)}`); assert.deepEqual([far.now.orders, far.unit, far.since, far.before], [5, 'month', d(729), null]); assert.ok(asked.at(-1) > Date.now() - 731 * 864e5, 'tak melebihi dua tahun');
  assert.ok(!JSON.stringify([m, old, far]).includes('pembeli-rahsia')); assert.equal((await call('GET', '/api/desk/sales/a%2Fb')).status, 404);
});
