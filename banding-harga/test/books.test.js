import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { createReader } from '../lib/receipts.js';
import { makeDoc, nextNo, suggestDeductions, tidyFound } from '../lib/books.js';

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 1)]);
const GOT = { isReceipt: true, seller: 'KEDAI MAJU SDN BHD', regNo: '1234567-X', receiptNo: 'A-001', date: '2026-03-05', time: '14:20', currency: 'MYR', total: 53.9, tax: 3.05, category: 'postage', items: [{ name: 'Bubble wrap', amount: 50.85 }], unclear: [] };
const fail = (m) => { throw new Error(m); };

async function start(t, opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-'));
  const app = createApp({ env: {}, dataDir, ...opts });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); });
  const base = `http://127.0.0.1:${app.address().port}`;
  const call = async (method, p, body) => { const r = await fetch(`${base}/api${p}`, { method, headers: { 'X-App': 'banding-harga' }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  return { base, call, dataDir };
}

test('permintaan ke Claude: gambar, skema dan ralat', async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  let sent; let reply = { status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(GOT) }] } };
  globalThis.fetch = async (url, o) => { sent = { url, ...o }; return new Response(JSON.stringify(reply.body), { status: reply.status }); };
  const r = createReader((k) => (k === 'ANTHROPIC_API_KEY' ? 'kunci-ujian' : ''));
  assert.deepEqual(await r.read({ type: 'image/jpeg', data: JPG }, '2026-12-28'), GOT);
  const body = JSON.parse(sent.body);
  assert.equal(sent.url, 'https://api.anthropic.com/v1/messages'); assert.equal(sent.headers['x-api-key'], 'kunci-ujian');
  assert.equal(body.messages[0].content[0].source.data, JPG.toString('base64'));
  assert.ok(!('temperature' in body) && !('thinking' in body));
  const walk = (s) => { if (s.type === 'object') { assert.equal(s.additionalProperties, false); assert.deepEqual(s.required, Object.keys(s.properties)); Object.values(s.properties).forEach(walk); } if (s.items) walk(s.items); };
  walk(body.output_config.format.schema);
  for (const [status, b, want] of [[401, { error: { message: 'invalid x-api-key' } }, /accept your API key/], [400, { error: { message: 'Your credit balance is too low' } }, /no credit/], [529, {}, /busy/], [200, { stop_reason: 'refusal', content: [] }, /clearer photo/], [200, { stop_reason: 'schema_enforcement_failed', content: [{ type: 'text', text: '{"a' }] }, /clearer photo/]]) {
    reply = { status, body: b }; await assert.rejects(r.read({ type: 'image/jpeg', data: JPG }, '2026-12-28'), want);
  }
});

test('bacaan yang pelik ditanda, bukan diteka', () => {
  const now = '2026-12-28T10:00'; const ok = tidyFound(GOT, now, 4);
  assert.deepEqual([ok.at, ok.amountRm, ok.taxRm, ok.unclear], ['2026-03-05T14:20', 53.9, 3.05, []]);
  const odd = tidyFound({ ...GOT, date: '2027-01-02', total: null, tax: 9, category: 'constructor', items: 'x' }, now, 4);
  assert.equal(odd.at, ''); assert.equal(odd.amountRm, null); assert.equal(odd.category, 'other'); assert.deepEqual(odd.unclear.sort(), ['date', 'total']);
  assert.equal(tidyFound({ ...GOT, date: '2026-12-28', time: '23:00' }, now, 4).at, now);
  const usd = tidyFound({ ...GOT, currency: 'USD', total: 10, tax: 0 }, now, 4.2); assert.equal(usd.amountRm, 42); assert.equal(usd.foreign, 'USD 10.00'); assert.ok(usd.unclear.includes('total'));
  assert.equal(tidyFound({ ...GOT, currency: 'SGD' }, now, 4.2).amountRm, null);
  assert.ok(tidyFound(null, now, 4).unclear.length);
});

test('resit: baca tak simpan apa-apa, simpan, elak dua kali, senarai tahun, CSV dan padam', async (t) => {
  let has = false; const { call, base } = await start(t, { reader: { get hasKey() { return has; }, read: async () => GOT } });
  const { url } = (await call('POST', '/images', JPG)).body;
  assert.equal((await call('POST', '/receipts/read', { image: url })).status, 400); has = true;
  const found = (await call('POST', '/receipts/read', { image: url })).body;
  assert.equal(found.seller, GOT.seller); assert.equal(found.same, null);
  assert.equal((await call('GET', '/state')).body.ledgerCount, 0);
  const rec = { type: 'expense', category: 'postage', amountRm: 53.9, at: found.at, receipt: { image: url, seller: found.seller, no: found.receiptNo, regNo: found.regNo, taxRm: 3.05, items: found.items } };
  assert.equal((await call('POST', '/ledger', { ...rec, receipt: { ...rec.receipt, image: '/api/images/x.jpg' } })).status, 400);
  assert.equal((await call('POST', '/ledger', { ...rec, category: 'toString' })).status, 400);
  assert.equal((await call('POST', '/ledger', { ...rec, receipt: { ...rec.receipt, taxRm: 99 } })).status, 400);
  const saved = await call('POST', '/ledger', rec); assert.equal(saved.status, 200);
  assert.equal((await call('POST', '/ledger', rec)).status, 409);
  await call('POST', '/receipts/discard', { image: url }); assert.equal((await fetch(base + url)).status, 200, 'gambar yang dah disimpan tak boleh dibuang');
  assert.equal((await call('POST', '/receipts/read', { image: url })).body.same.amountRm, 53.9);
  await call('POST', '/ledger', { type: 'purchase', newName: 'Jacket', qty: 2, amountRm: 40, at: '2026-04-01T10:00' });
  const y = (await call('GET', '/receipts/2026')).body;
  assert.deepEqual(y.totals, { postage: 53.9, stock: 40 }); assert.deepEqual(y.missing, { count: 1, totalRm: 40 }); assert.equal(y.totalRm, 93.9);
  const csv = await (await fetch(`${base}/api/export.csv`)).text(); assert.match(csv, /"postage","KEDAI MAJU SDN BHD","1234567-X","A-001","3.05","Yes"/);
  assert.equal((await call('DELETE', `/ledger/${saved.body.id}`)).status, 200); assert.equal((await fetch(base + url)).status, 404);
});

test('gambar resit yang tak jadi disimpan dibuang, dan perlu log masuk untuk tengok', async (t) => {
  const { call, base } = await start(t); const { url } = (await call('POST', '/images', JPG)).body;
  await call('POST', '/receipts/discard', { image: url }); assert.equal((await fetch(base + url)).status, 404);
  const locked = await start(t, { env: { APP_PASSWORD: 'kata-laluan-ujian' } });
  for (const p of ['/receipts/2026', '/docs']) assert.equal((await locked.call('GET', p)).status, 401);
  assert.equal((await fetch(`${locked.base}/api/images/IMG${'A'.repeat(24)}.jpg`)).status, 401);
});

test('jumlah dokumen dikira di server', () => {
  const inv = makeDoc({ type: 'invoice', date: '2026-12-28', due: '2027-01-10', party: { name: 'Ali' }, lines: [{ text: 'Baju', qty: 3, price: 19.99 }, { text: '', qty: 1, price: 5 }], discountRm: 9.97, taxPct: 8, totalRm: 1 }, fail);
  assert.deepEqual([inv.lines.length, inv.subRm, inv.taxRm, inv.totalRm], [1, 59.97, 4, 54]);
  const ok = { type: 'invoice', date: '2026-12-28', party: { name: 'Ali' }, lines: [{ text: 'x', qty: 1, price: 1 }] };
  for (const bad of [{ type: 'constructor' }, { party: {} }, { lines: [] }, { date: '2026-02-30' }, { due: '2026-12-01' }, { discountRm: 5 }, { lines: [{ text: 'x', qty: -1, price: 1 }] }]) assert.throws(() => makeDoc({ ...ok, ...bad }, fail));
  const slip = makeDoc({ type: 'payslip', date: '2026-12-28', month: '2026-12', party: { name: 'Siti' }, pay: { basic: 3000, allowance: 200, unpaid: 100 }, held: { epf: 341, socso: 15, eis: 6 }, employer: { epf: 403 } }, fail);
  assert.equal(slip.totalRm, 2738); assert.throws(() => makeDoc({ ...slip, held: { epf: 9999 } }, fail));
});

test('anggaran KWSP dan SIP', () => {
  assert.deepEqual(suggestDeductions({ basic: 1700 }), { epf: 187, eis: 3.3, employerEpf: 221, employerEis: 3.3 });
  assert.deepEqual(suggestDeductions({ basic: 3000 }), { epf: 330, eis: 5.9, employerEpf: 390, employerEis: 5.9 });
  assert.equal(suggestDeductions({ basic: 6500 }).employerEpf, 780); assert.equal(suggestDeductions({ basic: 9000 }).eis, 11.9);
  assert.equal(suggestDeductions({ basic: 3000, overtime: 500 }).epf, 330, 'kerja lebih masa tak kena KWSP');
});

test('nombor dokumen, duit direkod sekali sahaja, dan batal', async (t) => {
  assert.equal(nextNo([{ no: 'INV-2026-0009' }, { no: 'INV-2025-0050' }], 'invoice', '2026-01-01'), 'INV-2026-0010');
  const { call } = await start(t); const doc = (x) => ({ type: 'invoice', date: '2026-12-01', party: { name: 'Ali' }, lines: [{ text: 'Baju', qty: 1, price: 50 }], ...x });
  assert.equal((await call('POST', '/docs', doc())).status, 400, 'butiran bisnes dulu');
  assert.equal((await call('POST', '/business', { name: 'Kedai Ujian', regNo: '2026' })).status, 200);
  const inv = (await call('POST', '/docs', doc())).body; assert.equal(inv.no, 'INV-2026-0001'); assert.equal(inv.business.name, 'Kedai Ujian');
  const rcp = (await call('POST', '/docs', doc({ type: 'receipt', fromId: inv.id }))).body;
  const paid = await call('POST', `/docs/${inv.id}/record`, {}); assert.equal(paid.status, 200); assert.ok(paid.body.paid.own);
  assert.equal((await call('POST', `/docs/${rcp.id}/record`, {})).status, 409, 'invois dan resitnya duit yang sama');
  assert.equal((await call('POST', `/docs/${inv.id}/void`, {})).status, 409);
  const s = (await call('GET', '/state?period=year')).body; assert.equal(s.ledger[0].amountRm, 50); assert.equal(s.ledger[0].type, 'income');
  await call('DELETE', `/ledger/${s.ledger[0].id}`); assert.equal((await call('POST', `/docs/${inv.id}/void`, {})).status, 200);
  assert.equal((await call('POST', '/docs', doc())).body.no, 'INV-2026-0002', 'nombor yang dibatalkan tak diguna semula');
  const slip = (await call('POST', '/docs', { type: 'payslip', date: '2026-12-28', month: '2026-12', party: { name: 'Siti' }, pay: { basic: 2000 }, held: { epf: 220 } })).body;
  await call('POST', `/docs/${slip.id}/record`, {}); const e = (await call('GET', '/state')).body.ledger[0]; assert.deepEqual([e.type, e.category, e.amountRm], ['expense', 'salary', 1780]);
});

test('key Claude disimpan tapi tak pernah dihantar balik', async (t) => {
  const { call } = await start(t); assert.equal((await call('POST', '/claude/check')).status, 400);
  await call('POST', '/keys/claude', { ANTHROPIC_API_KEY: 'rahsia-ujian-123' }); const s = (await call('GET', '/state')).body;
  assert.equal(s.keys.ANTHROPIC_API_KEY, true); assert.equal(s.reader.hasKey, true); assert.ok(!JSON.stringify(s).includes('rahsia-ujian'));
  await call('DELETE', '/keys/claude'); assert.equal((await call('GET', '/state')).body.reader.hasKey, false);
});
