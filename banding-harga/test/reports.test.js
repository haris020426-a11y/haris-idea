import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { createReports, MAX, TOPICS } from '../lib/reports.js';
import { format, instructions } from '../public/reports.js';

async function start(t, opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); const app = createApp({ env: {}, dataDir, ...opts });
  await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const send = async (m, p, b, headers) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method: m, headers, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  return { dataDir, me: (m, p, b) => send(m, p, b, { 'X-App': 'banding-harga' }), ai: (key, b, p = '/team/reports', m = 'POST') => send(m, p, b, key ? { Authorization: `Bearer ${key}` } : {}) };
}
const R = { title: 'Batik sells at US$32', by: 'Product researcher', topic: 'product', body: '# Finding\nSell at US$32.', links: ['https://www.ebay.com/itm/1', 'javascript:alert(1)', 'bukan pautan'] };

test('staff AI: kunci hanya boleh menambah laporan', async (t) => {
  const { me, ai, dataDir } = await start(t);
  assert.equal((await ai('team_' + 'x'.repeat(43), R)).status, 401, 'tiada kunci dicipta lagi'); assert.equal((await ai('', R)).status, 401);
  const { key } = (await me('POST', '/team/key')).body; assert.match(key, /^team_[\w-]{43}$/);
  assert.ok(!fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8').includes(key), 'kunci tak disimpan, hanya hash');
  let r = await ai(key, R); assert.equal(r.status, 200); assert.deepEqual([r.body.ok, r.body.repeat], [true, false]);
  r = await ai(key, R); assert.equal(r.body.repeat, true, 'hantar semula tak jadi dua');
  const s = (await me('GET', '/state')).body.reports; assert.deepEqual([s.total, s.unread], [1, 1]); assert.ok(s.key.used); assert.ok(!JSON.stringify(s).includes(key));
  const row = (await me('GET', '/reports')).body.rows[0]; assert.deepEqual(row.links, ['https://www.ebay.com/itm/1']); assert.equal(row.source, 'team'); assert.equal(row.mark, undefined);
  assert.equal((await ai(key, undefined, '/team/reports', 'GET')).status, 405);
  for (const [m, p] of [['POST', '/items'], ['POST', '/settings'], ['POST', '/live'], ['POST', '/team/key'], ['DELETE', '/team/key'], ['DELETE', `/reports/${row.id}`], ['POST', '/reports']]) assert.equal((await ai(key, m === 'DELETE' ? undefined : { on: true }, p, m)).status, 403, `${m} ${p}`);
  const next = (await me('POST', '/team/key')).body.key; assert.equal((await ai(key, { ...R, title: 'lain' })).status, 401, 'kunci lama mati'); assert.equal((await ai(next, { ...R, title: 'lain' })).status, 200);
  await me('DELETE', '/team/key'); assert.equal((await ai(next, { ...R, title: 'tiga' })).status, 401); assert.equal((await me('GET', '/state')).body.reports.total, 2);
});

test('app di internet: kunci pasukan tak membuka apa-apa yang lain', async (t) => {
  const pw = 'kata-laluan-ujian'; const { ai, dataDir } = await start(t, { env: { APP_PASSWORD: pw }, hosted: true });
  const db = JSON.parse(fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8')); assert.equal(db.team, undefined);
  for (const p of ['/state', '/reports', '/export.csv']) assert.equal((await ai('team_' + 'x'.repeat(43), undefined, p, 'GET')).status, 401, p);
  for (let i = 0; i < 20; i++) assert.equal((await ai('team_' + 'y'.repeat(43), R)).status, 401); assert.equal((await ai('team_' + 'y'.repeat(43), R)).status, 429, 'meneka kunci dihadkan');
});

test('laporan: baca, tulis sendiri, padam dan had', async (t) => {
  const { me } = await start(t);
  assert.equal((await me('POST', '/reports', { title: ' ', body: 'x' })).status, 400); assert.equal((await me('POST', '/reports', { title: 'x', body: '' })).status, 400); assert.equal((await me('POST', '/reports', { title: 'x', body: 'y'.repeat(30001) })).status, 400);
  const { id } = (await me('POST', '/reports', { title: 'Nota', body: 'isi', topic: 'constructor' })).body; let s = (await me('GET', '/state')).body.reports; assert.equal(s.unread, 0);
  assert.equal((await me('GET', '/reports')).body.rows[0].topic, 'other'); await me('PATCH', `/reports/${id}`, { read: false }); s = (await me('GET', '/state')).body.reports; assert.equal(s.unread, 1);
  assert.equal((await me('DELETE', `/reports/${id}`)).status, 200); assert.equal((await me('DELETE', `/reports/${id}`)).status, 404); assert.equal((await me('GET', '/reports')).body.rows.length, 0);
  const db = { reports: Array.from({ length: MAX }, (_, i) => ({ id: String(i), read: true })), team: { hash: '0'.repeat(64) } }; const full = createReports({ db, save() {} }); assert.throws(() => full.receive(R), /500 reports/); assert.equal(db.reports.length, MAX, 'laporan lama tak dibuang senyap-senyap');
  const busy = createReports({ db: { team: null }, save() {} }); assert.throws(() => busy.enter('Bearer x', ''), /wrong or was turned off/);
});

test('paparan laporan: HTML dan pautan jahat tak dijalankan', () => {
  const h = format('# Tajuk <img src=x onerror=alert(1)>\nBaris **tebal** "a"\n\n- satu\n- dua https://www.ebay.com/itm/1?a=1&b="onclick=x\n\n1. A\n2) B\n\n| Item | Harga |\n|---|---:|\n| Batik <b>x</b> | US$32 |\n| Tudung |\n\n---\njavascript:alert(1) [klik](javascript:alert(2))\n<script>alert(3)</script>');
  assert.doesNotMatch(h, /<(img|script|b)\b|href="javascript|onclick=x"/i); assert.match(h, /<h4>Tajuk &#60;img/); assert.match(h, /<strong>tebal<\/strong>/); assert.match(h, /<ul><li>satu<\/li><li>dua <a href="https:\/\/www\.ebay\.com\/itm\/1\?a=1&#38;b=" /);
  assert.match(h, /<ol><li>A<\/li><li>B<\/li><\/ol>/); assert.match(h, /<th>Item<\/th><th>Harga<\/th>/); assert.match(h, /<td>Tudung<\/td><td><\/td>/); assert.equal((h.match(/<table>/g) || []).length, 1);
  for (const x of ['', '|', '#', '- ', '| a | b |', '**', '\n\n\n', '#tanpa ruang', 'a\n| x | y |\n|--|--|']) assert.equal(typeof format(x), 'string', x);
  const how = instructions('https://saurusshop.com/api/team/reports', TOPICS); assert.match(how, /YOUR_TEAM_KEY/); for (const k of Object.keys(TOPICS)) assert.ok(how.includes(k));
});

test('laporan: key yang betul tetap lalu walaupun orang lain sedang meneka', async (t) => {
  const { ai, me } = await start(t); const { key } = (await me('POST', '/team/key')).body; let last = 0; for (let i = 0; i < 25; i++) last = (await ai('team_' + 'y'.repeat(43), R)).status; assert.equal(last, 429); assert.equal((await ai(key, R)).status, 200);
});
