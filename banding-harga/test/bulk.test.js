import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { analyse, DEFAULT_SETTINGS, priceForRoi, profitAt } from '../lib/pricing.js';
import { DAILY } from '../lib/photos.js';
import { fromBox, plan, toBox } from '../public/bulk.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 1)]);
async function start(t, opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); const app = createApp({ env: { PUBLISH_LIVE: 'ya' }, dataDir, ...opts });
  await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${app.address().port}/api`; const real = fetch;
  return Object.assign(async (m, p, b) => { const r = await real(base + p, { method: m, headers: { 'X-App': 'banding-harga' }, body: Buffer.isBuffer(b) ? b : b && JSON.stringify(b) }); return { status: r.status, body: await r.json() }; }, { dataDir });
}
const fake = (over = {}) => ({ hasKeys: false, canConnect: true, connected: true, sent: [], async publish(it, o) { this.sent.push([it.id, o.startAt]); return { listingId: '77', url: 'https://www.ebay.com/itm/77' }; }, async withdraw() {}, ...over });
const make = async (call, name = 'Kotak bekal', image = 'https://contoh.test/a.jpg') => {
  const it = (await call('POST', '/items', { name, target: 'ebay', costRm: 20, packedKg: 0.3 })).body; await call('POST', `/items/${it.id}/proceed`);
  await call('PATCH', `/items/${it.id}`, { listing: { title: name, description: 'Kotak keluli', price: 40, stock: 1, images: [image] } });
  return (await call('PATCH', `/items/${it.id}`, { vouch: { stock: true, photos: true, real: true } })).body;
};
const inDays = (d) => new Date(Date.now() + d * 864e5).toISOString();

test('ROI: untung dibanding dengan duit yang dikeluarkan', () => {
  const s = { ...DEFAULT_SETTINGS }; const price = priceForRoi(50, 80, 'ebay', s); const p = profitAt(price, 80, 'ebay', s);
  assert.ok(Math.abs(p.roiPct - 50) < 0.1); assert.ok(Math.abs(p.profitRm - 40) < 0.1); assert.equal(profitAt(10, 0, 'ebay', s).roiPct, null);
  const it = { target: 'ebay', name: 'x', costRm: 50, shippingRm: 30, otherRm: null, ebayResults: [{ totalUsd: 200 }], listing: { price: null } };
  const auto = analyse(it, s); const roi = analyse(it, { ...s, goalKind: 'roi', goalPct: 50 }); const margin = analyse(it, { ...s, goalKind: 'margin', goalPct: 40 });
  assert.equal(auto.general, undefined); assert.equal(roi.recommended.price, price, 'General ikut angka kau, bukan pasaran'); assert.ok(Math.abs(margin.recommended.marginPct - 40) < 0.1);
  assert.equal(analyse({ ...it, ebayResults: [{ totalUsd: 5 }] }, { ...s, goalKind: 'roi', goalPct: 50 }).verdict, 'above-market');
  assert.ok(analyse(it, { ...s, goalKind: 'roi', goalPct: 1, minProfitRm: 100 }).recommended.profitRm >= 99.9, 'untung minimum masih dijaga');
});

test('General: simpan sahaja tak ubah listing, Save and update ubah yang belum live', async (t) => {
  const call = await start(t, { ebay: fake() }); const a = await make(call, 'A barang'); const b = await make(call, 'B barang');
  await call('POST', `/items/${b.id}/submit`); await call('POST', `/items/${b.id}/approve`, { hash: b.hash });
  for (const bad of [{ goalKind: 'roi', goalPct: '' }, { goalKind: 'x', goalPct: 5 }, { goalKind: 'margin', goalPct: 85 }]) assert.equal((await call('POST', '/settings', bad)).status, 400);
  await call('POST', '/settings', { goalKind: 'roi', goalPct: 60 }); let s = (await call('GET', '/state')).body; assert.deepEqual(s.items.map((i) => i.listing.price), [40, 40]);
  await call('POST', `/items/${a.id}/submit`); assert.equal((await call('POST', '/settings', { goalKind: 'roi', goalPct: 60, applyGoal: true })).body.changed, 1);
  s = (await call('GET', '/state')).body; const [x, y] = [a, b].map((i) => s.items.find((k) => k.id === i.id));
  assert.equal(x.status, 'draft', 'perlu diluluskan semula'); assert.ok(Math.abs(x.analysis.chosen.roiPct - 60) < 0.2); assert.equal(y.listing.price, 40, 'yang live tak disentuh');
  assert.equal((await call('POST', '/settings', { lowStock: 4 })).body.ok, true); assert.equal((await call('GET', '/state')).body.settings.goalPct, 60, 'simpan tetapan lain tak buang General');
});

test('jadual: masa setiap listing dan had eBay', () => {
  const now = Date.parse('2026-12-29T00:00:00Z');
  assert.equal(fromBox('2026-12-29T20:00'), '2026-12-29T12:00:00.000Z'); assert.equal(toBox(now), '2026-12-29T08:00');
  assert.deepEqual(plan(3, {}, now).times, [null, null, null]);
  assert.deepEqual(plan(3, { every: 2, unit: 'hours' }, now).times, [null, '2026-12-29T02:00:00.000Z', '2026-12-29T04:00:00.000Z']);
  assert.deepEqual(plan(2, { at: '2026-12-30T09:00' }, now).times, ['2026-12-30T01:00:00.000Z', '2026-12-30T01:00:00.000Z']);
  for (const x of [{ at: 'x' }, { at: '2026-12-29T08:05' }, { every: 5, unit: 'minutes' }, { every: NaN }, { every: 11, unit: 'days' }]) assert.ok(plan(3, x, now).error, JSON.stringify(x));
});

test('jadual: perlu kelulusan, dihantar ke eBay, dan boleh dibatalkan sebelum bermula', async (t) => {
  const ebay = fake(); const call = await start(t, { ebay }); const it = await make(call); const at = inDays(2);
  assert.equal((await call('POST', `/items/${it.id}/approve`, { hash: it.hash, startAt: at })).status, 409, 'belum dihantar untuk kelulusan');
  await call('POST', `/items/${it.id}/submit`);
  assert.equal((await call('POST', `/items/${it.id}/approve`, { hash: 'x', startAt: at })).status, 409);
  for (const bad of ['esok', inDays(-1), inDays(22), new Date(Date.now() + 6e4).toISOString()]) assert.equal((await call('POST', `/items/${it.id}/approve`, { hash: it.hash, startAt: bad })).status, 400, bad);
  assert.equal(ebay.sent.length, 0);
  let r = (await call('POST', `/items/${it.id}/approve`, { hash: it.hash, startAt: at })).body; assert.equal(r.status, 'published'); assert.equal(Date.parse(r.startsAt), Math.floor(Date.parse(at) / 1000) * 1000); assert.match(ebay.sent[0][1], /T\d\d:\d\d:\d\dZ$/);
  assert.match((await call('PATCH', `/items/${it.id}`, { listing: { price: 1 } })).body.error, /scheduled/);
  ebay.withdraw = async () => { throw new Error('eBay sibuk'); }; r = await call('POST', `/items/${it.id}/unschedule`); assert.equal(r.status, 502); assert.equal((await call('GET', '/state')).body.items[0].status, 'published', 'gagal batal = masih dijadualkan');
  ebay.withdraw = async () => {}; r = (await call('POST', `/items/${it.id}/unschedule`)).body; assert.deepEqual([r.status, r.startsAt, r.listingId], ['draft', null, null]);
  await call('POST', `/items/${it.id}/submit`); r = (await call('POST', `/items/${it.id}/approve`, { hash: r.hash })).body; assert.equal(r.startsAt, null); assert.equal((await call('POST', `/items/${it.id}/unschedule`)).status, 409, 'yang dah live tak ditarik balik');
});

test('unlist: listing live diturunkan, jadi draf semula, dan naik balik hanya dengan kelulusan', async (t) => {
  const labels = []; const ebay = fake(); const call = await start(t, { ebay, env: { PUBLISH_LIVE: 'ya' } }); const it = await make(call);
  assert.equal((await call('POST', `/items/${it.id}/unlist`)).status, 409, 'draf tak boleh diturunkan');
  const up = async (startAt) => { const s = (await call('POST', `/items/${it.id}/submit`)).body; return (await call('POST', `/items/${it.id}/approve`, { hash: s.hash, startAt })).body; };
  assert.equal((await up(inDays(1))).status, 'published'); assert.match((await call('POST', `/items/${it.id}/unlist`)).body.error, /Unschedule/); await call('POST', `/items/${it.id}/unschedule`);
  assert.equal((await up()).status, 'published');
  ebay.withdraw = async () => { throw new Error('eBay sibuk'); }; let r = await call('POST', `/items/${it.id}/unlist`); assert.equal(r.status, 502); r = (await call('GET', '/state')).body.items[0]; assert.deepEqual([r.status, r.listingId], ['published', '77'], 'gagal = masih live');
  ebay.withdraw = async (x, label) => { labels.push(label); }; r = (await call('POST', `/items/${it.id}/unlist`)).body;
  assert.deepEqual([r.status, r.decision, r.listingId, r.listingUrl, r.unlisted.id, r.listing.price], ['draft', 'proceed', null, null, '77', 40]); assert.deepEqual(labels, ['Unlist from eBay']);
  assert.equal((await call('POST', `/items/${it.id}/approve`, { hash: r.hash })).status, 409, 'tak naik tanpa hantar semula'); assert.equal((await call('PATCH', `/items/${it.id}`, { listing: { price: 41 } })).status, 200);
  r = await up(); assert.deepEqual([r.status, r.unlisted], ['published', null]);
});

test('eBay: masa mula dihantar dan disahkan sebelum publish', async (t) => {
  const call = await start(t, { env: { PUBLISH_LIVE: 'ya', EBAY_CLIENT_ID: 'a', EBAY_CLIENT_SECRET: 'b' } });
  const db = path.join(call.dataDir, 'db.json'); const d = JSON.parse(fs.readFileSync(db)); d.tokens.ebay = { access: 'x', refresh: 'y', expires: Date.now() + 1e9 }; Object.assign(d.settings.ebay, { payment: '1', returns: '1', fulfillment: '1', location: '1' }); fs.writeFileSync(db, JSON.stringify(d));
  const real = fetch; t.after(() => { globalThis.fetch = real; }); let keepDate = true; let offer = null; let went = 0; let status = 'UNPUBLISHED'; let stuck = false;
  globalThis.fetch = async (to, o = {}) => {
    const u = String(to); if (!u.includes('api.ebay.com')) return real(to, o);
    if (/\/publish$/.test(u)) { went++; status = 'PUBLISHED'; return Response.json({ listingId: '99' }); }
    if (/\/withdraw$/.test(u)) { if (stuck) return Response.json({ errors: [{ errorId: 25713, message: 'This Offer is not available' }] }, { status: 400 }); status = 'UNPUBLISHED'; return Response.json({ listingId: '99' }); }
    if (/\/offer(\/OF1)?$/.test(u) && o.method && o.method !== 'GET') { offer = JSON.parse(o.body); return Response.json({ offerId: 'OF1' }); }
    if (/\/offer\/OF1$/.test(u)) return Response.json({ status, marketplaceId: 'EBAY_US', pricingSummary: { price: { currency: 'USD' } }, ...(keepDate && offer.listingStartDate && { listingStartDate: offer.listingStartDate }) });
    return /category/.test(u) ? Response.json({ access_token: 'z', expires_in: 7200, categorySuggestions: [{ category: { categoryId: '1', categoryName: 'x' } }], aspects: [] }) : o.method === 'PUT' ? new Response(null, { status: 204 }) : Response.json({ access_token: 'z', expires_in: 7200 });
  };
  const it = await make(call); const go = async (startAt) => { const r = (await call('POST', `/items/${it.id}/submit`)).body; return (await call('POST', `/items/${it.id}/approve`, { hash: r.hash, startAt })).body; };
  keepDate = false; let r = await go(inDays(1)); assert.equal(r.status, 'failed'); assert.match(r.error, /didn't save the start time/); assert.equal(went, 0, 'tak naik awal kalau eBay abaikan masa');
  keepDate = true; r = await go(inDays(1)); assert.equal(r.status, 'published'); assert.match(offer.listingStartDate, /Z$/); assert.equal(went, 1);
  r = (await call('POST', `/items/${it.id}/unschedule`)).body; assert.equal(r.status, 'draft');
  r = await go(null); assert.equal(r.status, 'published'); assert.equal(offer.listingStartDate, undefined);
  // unlist: eBay yang tentukan sama ada listing betul-betul dah turun
  stuck = true; r = await call('POST', `/items/${it.id}/unlist`); assert.equal(r.status, 502); assert.match(r.body.error, /still be live/); assert.equal((await call('GET', '/state')).body.items[0].status, 'published');
  status = 'UNPUBLISHED'; r = await call('POST', `/items/${it.id}/unlist`); assert.equal(r.status, 200, 'dah ditamatkan di Seller Hub'); assert.equal(r.body.status, 'draft'); assert.equal(r.body.ebayOfferId, 'OF1');
  stuck = false; r = await go(null); assert.equal(r.status, 'published'); assert.equal((await call('POST', `/items/${it.id}/unlist`)).body.status, 'draft'); assert.equal(status, 'UNPUBLISHED');
});

test('gambar AI: semak tanda, edit, banding, dan simpan gambar asal', async (t) => {
  const real = fetch; t.after(() => { globalThis.fetch = real; }); const asked = []; let mark = { mark: 'none', name: '' }; let same = { same: true, changes: [] }; let fail = null;
  globalThis.fetch = async (to, o = {}) => {
    if (!String(to).startsWith('https://generativelanguage.googleapis.com/')) return real(to, o);
    if (fail) return Response.json({ error: { message: fail[1] } }, { status: fail[0] });
    if (!o.body) return Response.json({ name: 'x' });
    const b = JSON.parse(o.body); asked.push([b.model, o.headers['x-goog-api-key'], b.store, b.input.filter((x) => x.type === 'image').length]); const out = (c) => Response.json({ status: 'completed', steps: [{ type: 'thought' }, { type: 'model_output', content: [c] }] });
    return b.response_format.type === 'image' ? out({ type: 'image', mime_type: 'image/jpeg', data: JPG.toString('base64') }) : out({ type: 'text', text: JSON.stringify(b.response_format.schema.properties.mark ? mark : same) });
  };
  const call = await start(t, { ebay: fake() }); const url = (await call('POST', '/images', PNG)).body.url; const it = await make(call, 'Mug', url);
  const go = async (b) => { const { body } = await call('POST', `/items/${it.id}/photo`, { image: url, style: 'clean', ...b }); if (!body.job) return body; for (;;) { const r = (await call('GET', `/photo-jobs/${body.job}`)).body; if (r.state !== 'busy') return r; await new Promise((k) => setTimeout(k, 10)); } };
  assert.match((await go()).error, /Gemini API key/); assert.equal((await call('POST', '/keys/gemini', { GEMINI_API_KEY: 'kunci-rahsia' })).status, 200); assert.equal((await call('POST', '/gemini/check')).body.ok, true);
  let r = await go(); assert.equal(r.state, 'done'); assert.deepEqual(asked.map((x) => x[3]), [1, 1, 2]); assert.ok(asked.every((x) => x[1] === 'kunci-rahsia' && x[2] === false));
  let s = (await call('GET', '/state')).body; assert.deepEqual(s.items[0].listing.images, [url], 'server tak tukar draf sendiri'); assert.equal(s.items[0].photoEdits[r.url].from, url); assert.equal(s.photos.month, 1); assert.ok(!JSON.stringify(s).includes('kunci-rahsia'));
  const u = (await call('PATCH', `/items/${it.id}`, { listing: { images: [r.url] } })).body; assert.equal(u.vouch.photos, false, 'gambar baru perlu disahkan semula'); await call('PATCH', `/items/${it.id}`, { listing: { images: [url] } });
  mark = { mark: 'owner', name: 'KedaiX' }; asked.length = 0; r = await go(); assert.deepEqual(r, { state: 'held', mark: 'KedaiX' }); assert.equal(asked.length, 1, 'tak diedit dan tak dicaj selagi kau belum sahkan');
  r = await go({ own: true }); assert.equal(r.state, 'done'); s = (await call('GET', '/state')).body; assert.equal(s.items[0].photoEdits[r.url].own, true);
  mark = { mark: 'none', name: '' }; same = { same: false, changes: ['handle is a different colour'] }; r = await go(); assert.equal(r.state, 'bad'); assert.match(r.reason, /handle is a different colour/);
  fail = [400, 'API key not valid.']; assert.match((await go()).reason, /didn't accept/); fail = [429, 'quota']; assert.match((await go()).reason, /billing/); fail = null;
  assert.equal((await call('POST', `/items/${it.id}/photo`, { image: '/api/images/IMG' + 'A'.repeat(24) + '.png' })).status, 400); assert.equal((await call('GET', '/photo-jobs/PJX')).status, 404);
  const f = path.join(call.dataDir, 'images'); assert.equal(fs.readdirSync(f).length, 3); await call('DELETE', `/items/${it.id}`); assert.equal(fs.readdirSync(f).length, 0, 'gambar asal dan hasil AI dipadam bersama produk');
  assert.ok(DAILY <= 100);
});
