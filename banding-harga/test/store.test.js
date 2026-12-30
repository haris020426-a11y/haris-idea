import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createApp } from '../server.js';
import { openStore } from '../lib/store.js';
import { createSeal } from '../lib/seal.js';
import { zip } from '../lib/zip.js';
import { requestJson } from '../lib/http.js';
import { fetchImage, isPublic } from '../lib/fetchimage.js';
import { createEbay } from '../lib/ebay.js';
import { createSite } from '../lib/site.js';
import { guessWeight, weighed } from '../lib/weights.js';
import { checkSafety, twins } from '../lib/safety.js';
import { web } from '../public/ui.js';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')); const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);

test('simpanan: token dan key disulitkan, versi lama masih dibaca, kunci lain tak boleh membukanya', (t) => {
  const dir = tmp(t); const file = path.join(dir, 'db.json'); fs.writeFileSync(file, JSON.stringify({ tokens: { ebay: { access: 'token-lama', refresh: 'r1' } }, keys: { EBAY_CLIENT_SECRET: 'PRD-rahsia' }, settings: { marginMin: 33 } }));
  const a = openStore(dir); assert.equal(a.db.tokens.ebay.access, 'token-lama'); const raw = fs.readFileSync(file, 'utf8'); assert.doesNotMatch(raw, /token-lama|PRD-rahsia/); assert.deepEqual(read(file).tokens, {}); assert.equal(openStore(dir).db.keys.EBAY_CLIENT_SECRET, 'PRD-rahsia'); assert.equal(openStore(dir).db.settings.marginMin, 33);
  // Proses versi lama menulis token terbuka semula: yang terbuka diguna, kemudian disulitkan.
  const old = read(file); old.tokens = { ebay: { access: 'token-baru', refresh: 'r2' } }; fs.writeFileSync(file, JSON.stringify(old)); a.refresh(); assert.equal(a.db.tokens.ebay.access, 'token-baru'); a.save(); assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /token-baru/); delete a.db.tokens.ebay; a.db.keys = {}; a.save(); assert.equal(read(file).vault, undefined); assert.equal(openStore(dir).db.tokens.ebay, undefined);
  a.db.tokens.ebay = { access: 'x' }; a.save(); fs.writeFileSync(path.join(dir, 'session.key'), ''); const b = openStore(dir); assert.match(b.sessionKey, /^[0-9a-f]{64}$/); assert.deepEqual(b.db.tokens, {}, 'kunci hilang = kena sambung semula, app tetap hidup');
  const s = createSeal('b'.repeat(64)); const x = s.seal('rahsia'); assert.notEqual(x, s.seal('rahsia')); assert.equal(s.unseal(x), 'rahsia'); assert.equal(createSeal('c'.repeat(64)).unseal(x), null); assert.equal(s.unseal(x.slice(0, -2) + 'AA'), null); assert.equal(s.unseal(''), null);
});

test('simpanan: fail rosak, kosong atau hilang dipulihkan daripada backup', (t) => {
  for (const break_ of [(f) => fs.writeFileSync(f, '{"items":[{"id":'), (f) => fs.writeFileSync(f, ''), (f) => fs.rmSync(f), (f) => fs.writeFileSync(f, '[]'), (f) => fs.writeFileSync(f, '{"items":{}}')]) {
    const dir = tmp(t); const file = path.join(dir, 'db.json'); const a = openStore(dir); a.db.ledger.push({ id: 'TX1' }); a.db.tokens.ebay = { access: 'rahsia' }; a.save(); const day = fs.readdirSync(path.join(dir, 'backups'))[0]; fs.writeFileSync(path.join(dir, 'backups', day), gzipSync(fs.readFileSync(file))); fs.writeFileSync(path.join(dir, 'backups', 'db-2099-01-01.json.gz'), 'rosak'); break_(file);
    const b = openStore(dir); assert.deepEqual(b.db.ledger, [{ id: 'TX1' }]); assert.equal(b.db.tokens.ebay.access, 'rahsia'); assert.equal(b.backups().rescued.from, day.slice(3, 13)); assert.ok(read(file).ledger.length);
  }
  const dir = tmp(t); fs.writeFileSync(path.join(dir, 'db.json'), '{x'); const c = openStore(dir); assert.equal(c.db.rescued.from, null); assert.ok(fs.readdirSync(dir).some((n) => n.startsWith('db.broken-')), 'yang rosak disimpan');
});

test('simpanan: backup harian, 14 hari dan satu setiap bulan; versi proses lain tak hilang', (t) => {
  const dir = tmp(t); const safe = path.join(dir, 'backups'); fs.mkdirSync(safe); for (let i = 1; i <= 400; i++) fs.writeFileSync(path.join(safe, `db-${new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)}.json.gz`), 'x'); fs.writeFileSync(path.join(safe, 'nota.txt'), 'jangan sentuh');
  const a = openStore(dir); const left = fs.readdirSync(safe).filter((n) => n.startsWith('db-')); assert.ok(left.length >= 24 && left.length <= 27, String(left.length)); assert.ok(fs.existsSync(path.join(safe, 'nota.txt'))); const today = left.sort().at(-1); assert.ok(JSON.parse(gunzipSync(fs.readFileSync(path.join(safe, today)))).items); assert.equal(a.backups().count, left.length);
  const b = openStore(dir); b.db.ledger.push({ id: 'TX-proses-lain' }); b.save(); a.db.ledger.push({ id: 'TX-aku' }); a.save(); const clash = fs.readdirSync(safe).find((n) => n.startsWith('clash-')); assert.match(gunzipSync(fs.readFileSync(path.join(safe, clash))).toString(), /TX-proses-lain/);
});

test('simpanan: bacaan yang gagal seketika tak mengosongkan apa-apa', (t) => {
  const dir = tmp(t); const file = path.join(dir, 'db.json'); const a = openStore(dir); a.db.ledger.push({ id: 'TX1' }); a.db.sold = [1]; a.save(); fs.writeFileSync(file, '{"separuh'); a.refresh(); assert.equal(a.db.ledger.length, 1); fs.rmSync(file); a.refresh(); assert.equal(a.db.ledger.length, 1);
  a.save(); const j = read(file); delete j.sold; delete j.settings.marginMin; fs.writeFileSync(file, JSON.stringify(j)); a.refresh(); assert.equal(a.db.sold, undefined, 'medan yang dibuang proses lain'); assert.equal(typeof a.db.settings.marginMin, 'number', 'tetapan asal kekal ada');
});

test('muat turun rekod: lengkap dengan gambar, tanpa token, key atau senarai akaun', async (t) => {
  const dir = tmp(t); const app = createApp({ env: {}, dataDir: dir }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); }); const root = `http://localhost:${app.address().port}`; const H = { 'X-App': 'banding-harga' };
  const { url } = await (await fetch(root + '/api/images', { method: 'POST', headers: H, body: PNG })).json(); await fetch(root + '/api/keys/claude', { method: 'POST', headers: H, body: JSON.stringify({ ANTHROPIC_API_KEY: 'sk-sangat-rahsia' }) }); await fetch(root + '/api/items', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Bekas nasi' }) });
  const r = await fetch(root + '/api/backup.zip'); assert.equal(r.headers.get('content-type'), 'application/zip'); const z = Buffer.from(await r.arrayBuffer()); const end = z.subarray(-22); assert.equal(end.readUInt32LE(0), 0x06054b50); let at = end.readUInt32LE(16); const files = {};
  for (let i = 0; i < end.readUInt16LE(10); i++) { assert.equal(z.readUInt32LE(at), 0x02014b50); const n = z.readUInt16LE(at + 28); const size = z.readUInt32LE(at + 20); const pos = z.readUInt32LE(at + 42); const name = z.toString('utf8', at + 46, at + 46 + n); files[name] = z.subarray(pos + 30 + n, pos + 30 + n + size); at += 46 + n; }
  assert.deepEqual(Object.keys(files).sort(), ['money.csv', `photos/${url.split('/').pop()}`, 'records.json']); assert.deepEqual(files[`photos/${url.split('/').pop()}`], PNG); const rec = JSON.parse(files['records.json']); assert.equal(rec.items[0].name, 'Bekas nasi'); for (const k of ['tokens', 'keys', 'vault', 'login', 'noticeToken', 'team', 'people']) assert.equal(k in rec, false, k); assert.doesNotMatch(z.toString('latin1'), /sk-sangat-rahsia/);
  const all = []; for await (const p of zip([{ name: 'a', read: () => null }])) all.push(p); assert.equal(Buffer.concat(all).length, 22);
});

test('state: jawapan sama tak dihantar dua kali, dan fail app disimpan browser dengan cap', async (t) => {
  const app = createApp({ env: {}, dataDir: tmp(t) }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); }); const root = `http://localhost:${app.address().port}`; const H = { 'X-App': 'banding-harga' };
  const a = await fetch(root + '/api/state'); const tag = a.headers.get('etag'); await a.text(); const b = await fetch(root + '/api/state', { headers: { 'If-None-Match': tag } }); assert.equal(b.status, 304); assert.equal(await b.text(), ''); await fetch(root + '/api/items', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Baru' }) }); assert.equal((await fetch(root + '/api/state', { headers: { 'If-None-Match': tag } })).status, 200);
  const page = await (await fetch(root + '/')).text(); const v = /src="(\/v\/[0-9a-f]{12}\/)app\.js"/.exec(page)[1]; assert.match(page, new RegExp(`modulepreload" href="${v}desk\\.js"`)); assert.match(page, /href="\/app\.webmanifest"/); const js = await fetch(root + v + 'app.js'); assert.match(js.headers.get('cache-control'), /immutable/); assert.equal(await js.text(), fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'));
  for (const p of ['/app.js', '/v/000000000000/app.js', '/sw.js', '/']) { const r = await fetch(root + p); assert.equal(r.status, 200, p); assert.equal(r.headers.get('cache-control'), 'no-cache', p); await r.arrayBuffer(); } assert.equal((await fetch(root + '/', { method: 'HEAD' })).status, 200); assert.equal((await fetch(root + v + 'tiada.js')).status, 404);
  const dir = tmp(t); fs.writeFileSync(path.join(dir, 'index.html'), '<head></head><script src="/app.js"></script>'); fs.writeFileSync(path.join(dir, 'app.js'), '1'); const one = createSite(dir); const was = one.build(); fs.writeFileSync(path.join(dir, 'app.js'), '22'); assert.notEqual(createSite(dir).build(), was, 'cap berubah bila fail berubah');
});

test('rangkaian: bacaan yang putus dicuba sekali lagi, yang menghantar tak pernah diulang', async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); let n = 0; const seq = (...list) => { n = 0; globalThis.fetch = async () => { const x = list[n++]; if (x instanceof Error) throw x; return x(); }; }; const ok = () => Response.json({ a: 1 }); const down = () => new Response('', { status: 503 });
  seq(new TypeError('fetch failed'), ok); assert.deepEqual(await requestJson('X', 'https://a.test'), { a: 1 }); seq(down, ok); assert.deepEqual(await requestJson('X', 'https://a.test'), { a: 1 }); seq(down, down); await assert.rejects(requestJson('X', 'https://a.test'), /HTTP 503/); assert.equal(n, 2);
  seq(() => new Response('{}', { status: 429 }), ok); await assert.rejects(requestJson('X', 'https://a.test'), /429/); assert.equal(n, 1); for (const first of [new TypeError('fetch failed'), down]) { seq(first, ok); await assert.rejects(requestJson('X', 'https://a.test', { method: 'POST' })); assert.equal(n, 1); }
  seq(() => new Response('x', { headers: { 'content-length': '99999999' } })); await assert.rejects(requestJson('X', 'https://a.test'), /too large/); seq(() => new Response('null')); assert.deepEqual(await requestJson('X', 'https://a.test'), {});
});

test('gambar dari pautan: alamat dalaman pelayan ditolak, termasuk melalui lencongan', async (t) => {
  for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.5.5', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '64:ff9b::7f00:1', 'bukan-ip']) assert.equal(isPublic(ip), false, ip); for (const ip of ['8.8.8.8', '113.210.5.6', '2404:6800:4001::1', '::ffff:8.8.8.8']) assert.equal(isPublic(ip), true, ip);
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); const asked = []; globalThis.fetch = async (u) => { asked.push(String(u)); return /pindah/.test(u) ? new Response('', { status: 302, headers: { location: 'https://dalam.test/x' } }) : new Response(PNG, { headers: { 'content-type': 'image/png' } }); }; const lookup = async (h) => [{ address: h === 'dalam.test' ? '10.0.0.5' : '8.8.8.8' }];
  assert.equal((await fetchImage('https://luar.test/a.png', { lookup })).data.length, PNG.length); for (const u of ['https://luar.test/pindah', 'https://dalam.test/a', 'http://luar.test/a', 'https://127.0.0.1/a', 'https://[::1]/a', 'https://a:b@luar.test/a', 'https://luar.test:8443/a']) await assert.rejects(fetchImage(u, { lookup }), /address/, u); assert.ok(!asked.some((u) => /dalam|127|::1|8443/.test(u)));
});

test('eBay: sepuluh kerja serentak hanya memperbaharui login sekali', async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); let n = 0; const store = openStore(tmp(t)); store.db.tokens.ebay = { access: 'lama', refresh: 'r', expires: 0 };
  globalThis.fetch = async (u) => { if (/oauth2\/token/.test(u)) { n++; await new Promise((r) => setTimeout(r, 20)); return Response.json({ access_token: 'baru', expires_in: 7200 }); } return Response.json({ payouts: [] }); }; const e = createEbay(() => 'k', store); await Promise.all(Array.from({ length: 10 }, () => e.payouts())); assert.equal(n, 1); assert.equal(store.db.tokens.ebay.access, 'baru');
});

test('laluan pantas beri jawapan yang sama dengan laluan biasa', () => {
  const names = ['stainless steel lunch box', 'lunch box stainless 3 tier', 'Honda Wira gear knob', 'Wira gear knob honda', 'batik sarong cotton', 'sarong batik kapas', 'phone strap', 'Tiger balm 30g', 'x', '']; const items = Array.from({ length: 60 }, (_, i) => ({ id: 'BH' + i, createdAt: '2026-01-01', name: names[i % 10], target: 'ebay', status: ['pending', 'published', 'draft'][i % 3], decision: 'proceed', packedKg: i % 4 ? null : 0.1 * (1 + (i % 7)), facts: { features: [], box: [] }, ebayResults: [], listing: { title: `${names[(i * 3) % 10]} ${i % 5}`, description: i % 6 ? 'Ships from Malaysia' : 'Email me at a@b.com', aspects: {}, images: [], price: 10, stock: 1 } }));
  const pool = weighed(items); const peers = twins(items); const market = 20; for (const it of items) { assert.deepEqual(guessWeight(it, pool), guessWeight(it, items), it.name); const a = checkSafety(it, { items, market }); assert.deepEqual(checkSafety(it, { items, peers, market }), a); a?.stop?.push('diusik'); assert.deepEqual(checkSafety(it, { items, peers, market }), checkSafety(structuredClone(it), { items: structuredClone(items), market }), 'ingatan tak dikongsi'); }
});

test('pautan daripada data: hanya laman web dan halaman sendiri', () => {
  for (const u of ['https://www.ebay.com/itm/1', 'http://a.test', '/api/images/IMG1.jpg', '/_blob/x', '#settings']) assert.equal(web(u), u); for (const u of ['javascript:alert(1)', ' javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', '//jahat.test', 'blob:x', null, undefined, {}]) assert.equal(web(u), '', String(u));
  const bare = fs.readdirSync(new URL('../public', import.meta.url)).filter((n) => n.endsWith('.js')).flatMap((n) => fs.readFileSync(new URL(`../public/${n}`, import.meta.url), 'utf8').match(/(?:href|src)="\$\{esc\((?!web\()[^"]*"/g) || []); assert.deepEqual(bare, ['href="${esc(t.link)}"'], 'hanya pautan otpauth yang app sendiri buat');
});

test('butang: setiap penanda ditangkap oleh satu halaman sahaja, dan kad tema tak ditangkap oleh halaman produk', () => {
  const dir = new URL('../public/', import.meta.url); const by = {}; for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) { const s = fs.readFileSync(new URL(f, dir), 'utf8'); const i = s.search(/function click\(|addEventListener\('click'/); if (i < 0) continue; for (const m of s.slice(i).matchAll(/\bif \((?:d\.([a-zA-Z]+)|'([a-zA-Z]+)' in d)\b/g)) (by[m[1] || m[2]] ??= new Set()).add(f); }
  assert.ok(Object.keys(by).length > 40); assert.deepEqual(Object.entries(by).filter(([, f]) => f.size > 1).map(([k, f]) => `${k}: ${[...f]}`), []); assert.equal(by.look, undefined);
});
