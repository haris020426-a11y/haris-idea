import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { createAuth, weak } from '../lib/auth.js';
import { createGuard, deviceName, maskNet, netOf } from '../lib/guard.js';
import { createOtp, hotp } from '../lib/otp.js';
import { createSeal } from '../lib/seal.js';
import { correction, format, qr } from '../lib/qr.js';

const PW = 'ujian-sahaja-panjang'; const H = { 'X-App': 'banding-harga', 'Content-Type': 'application/json' }; const DAY = 864e5;
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
async function run(t, { dir = tmp(t), env = { APP_PASSWORD: PW }, ...extra } = {}) {
  const app = createApp({ env, dataDir: dir, hosted: true, ...extra }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); });
  const go = (m, p, body, h = {}) => fetch(`http://127.0.0.1:${app.address().port}${p}`, { method: m, redirect: 'manual', headers: { ...H, ...h }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const jar = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]); const enter = async (b = { password: PW }, h) => { const r = await go('POST', '/api/login', b, h); return { status: r.status, all: jar(r), head: r.headers, body: await r.json() }; };
  const as = (c) => async (m, p, b, h = {}) => { const r = await go(m, p, b, { Cookie: Array.isArray(c) ? c.join('; ') : c, ...h }); return { status: r.status, body: await r.json().catch(() => null), head: r.headers }; };
  return { app, dir, go, enter, as, jar, port: app.address().port };
}
// Pengganti req/res untuk menguji pengawal tanpa pelayan.
const ask = (cookie = '', ip = '1.1.1.1', ua = '') => ({ headers: { cookie, 'x-forwarded-for': ip, 'user-agent': ua }, socket: {} });
const reply = () => { const set = []; return { set, appendHeader: (k, v) => set.push(v), cookie: () => set.filter((c) => !/Max-Age=0/.test(c)).map((c) => c.split(';')[0]).join('; ') }; };
const KEY = 'a'.repeat(64); const oldCookie = (secret, until, who = '') => `sid=${who}${until}.${crypto.createHmac('sha256', KEY).update(`${until}\n${secret}`).digest('hex')}`;

test('sesi: kuki lama bertukar senyap-senyap tanpa log masuk semula, dan mati bila dilog keluar', (t) => {
  let now = Date.UTC(2027, 0, 2); let secret = 'cap-kata-laluan'; const dir = tmp(t); const g = createGuard({ dir, sessionKey: KEY, secret: () => secret, hosted: true, now: () => now }); const until = now + 20 * DAY; const old = oldCookie(secret, until);
  const a = reply(); assert.ok(g.open(ask(old), a)); assert.match(a.set[0], /^__Host-sid=[\w-]{43}; HttpOnly; SameSite=Strict; Path=\/; Max-Age=\d+; Secure$/); const fresh = a.set[0].split(';')[0];
  const b = reply(); g.open(ask(old), b); assert.equal(b.set[0].split(';')[0], fresh, 'permintaan serentak dapat sesi yang sama'); assert.equal(g.view(ask(fresh)).devices.length, 1); assert.ok(g.open(ask(fresh)));
  for (const bad of [old.slice(0, -1) + (old.endsWith('0') ? '1' : '0'), oldCookie('kata lain', until), oldCookie(secret, now - 1), oldCookie(secret, Date.UTC(2027, 5, 1)), oldCookie(secret, until, 'maaaaaaaaaaaa.'), 'sid=' + 'x'.repeat(43), '']) assert.equal(g.open(ask(bad), reply()), null, bad.slice(0, 30));
  const other = oldCookie(secret, until - 5); g.leave(ask(`${fresh}; ${old}`), reply()); assert.equal(g.open(ask(fresh)), null); assert.equal(g.open(ask(old)), null, 'kuki lama pun mati'); assert.ok(g.open(ask(other)), 'peranti lain tak terjejas');
  const mine = reply(); g.enter(ask(), mine); assert.equal(g.drop(ask(mine.cookie()), null), 1); assert.equal(g.open(ask(other)), null); assert.equal(g.open(ask(oldCookie(secret, until - 9))), null, 'semua kuki lama ditolak selepas ini'); assert.ok(g.open(ask(mine.cookie())));
  secret = 'kata laluan baru'; assert.equal(g.open(ask(mine.cookie())), null, 'tukar kata laluan = semua keluar');
});

test('sesi: tamat selepas 30 hari tak dipakai dan 180 hari paling lama; token tak disimpan', (t) => {
  let now = 1.8e12; const dir = tmp(t); const make = () => createGuard({ dir, sessionKey: KEY, secret: () => 's', hosted: true, now: () => now }); const g = make(); const r = reply(); g.enter(ask('', '113.210.5.6', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Version/18.0 Safari/604.1'), r, { fresh: true }); const c = r.cookie();
  assert.ok(!fs.readFileSync(path.join(dir, 'access.json'), 'utf8').includes(c.split('=')[1])); assert.doesNotMatch(fs.readFileSync(path.join(dir, 'access.json'), 'utf8'), /113\.210\.5\.6/); assert.deepEqual((({ name, net, here, fresh }) => ({ name, net, here, fresh }))(g.view(ask(c)).devices[0]), { name: 'Safari on iPhone', net: '113.210.x.x', here: true, fresh: true });
  for (let i = 0; i < 6; i++) { now += 29 * DAY; assert.ok(make().open(ask(c)), 'dipakai setiap bulan, proses lain'); } now += 29 * DAY; assert.equal(g.open(ask(c)), null, '180 hari'); const r2 = reply(); g.enter(ask(), r2); now += 31 * DAY; assert.equal(g.open(ask(r2.cookie())), null, '30 hari senyap');
  for (let i = 0; i < 25; i++) { now += 1000; g.enter(ask(), reply()); } assert.equal(g.view(ask()).devices.length, 20); fs.writeFileSync(path.join(dir, 'access.json'), '{rosak'); assert.equal(make().open(ask(c)), null, 'fail rosak = keluar, bukan terbuka');
});

test('had cubaan: serangan dari banyak alamat tak mengunci peranti pemilik', (t) => {
  let now = 1.8e12; const g = createGuard({ dir: tmp(t), sessionKey: KEY, secret: () => 's', hosted: true, now: () => now }); const mine = reply(); g.trust(ask(), mine); const dev = mine.cookie(); assert.ok(g.knows(ask(dev))); const n = (list) => { let ok = 0; for (const r of list) try { g.knock(r); ok++; } catch (e) { assert.equal(e.status, 429); } return ok; };
  assert.equal(n(Array.from({ length: 60 }, (_, i) => ask('', `1.2.3.${i}, 203.0.113.7`))), 10, 'alamat pertama yang direka tak menolong'); assert.equal(n(Array.from({ length: 30 }, (_, i) => ask('', `2001:db8:1:2:${i}::${i}`))), 10, 'satu rumah IPv6'); assert.equal(n(Array.from({ length: 60 }, (_, i) => ask('', `198.51.100.${i}`))), 40, 'satu kawasan'); assert.equal(n(Array.from({ length: 300 }, (_, i) => ask('', `5.${i % 250}.1.${i % 200}`))), 140, '200 semuanya'); assert.equal(n([ask('', '8.8.8.8')]), 0);
  assert.equal(n(Array.from({ length: 12 }, () => ask(dev, '9.9.9.9'))), 10); now += 16 * 60000; assert.equal(n([ask('', '8.8.8.8'), ask(dev)]), 2); g.knock(ask('', '7.7.7.7'))(); assert.equal(n(Array.from({ length: 11 }, () => ask('', '7.7.7.7'))), 10, 'cubaan yang berjaya tak dikira');
  let day = 0; for (let i = 0; i < 40; i++) { now += 16 * 60000; day += n(Array.from({ length: 50 }, (_, k) => ask('', `6.${i}.${k}.1`))); } assert.ok(day <= 1000, `${day} sehari`);
});

test('nama peranti dan rangkaian', () => {
  for (const [ua, name] of [['Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/140.0 Safari/537.36 Edg/140.0', 'Edge on Windows'], ['Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537.36', 'Chrome on Android'], ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/18 Safari/605', 'Safari on Mac'], ['Mozilla/5.0 (iPhone) CriOS/140 Safari/604', 'Chrome on iPhone'], ['', 'Unknown device'], ['<script>', 'Unknown device']]) assert.equal(deviceName(ua), name);
  assert.equal(maskNet('2001:d08:1:2::5'), '2001:d08:…'); assert.equal(maskNet('::ffff:10.1.2.3'), '10.1.x.x'); assert.equal(maskNet(''), '');
  assert.deepEqual(netOf('2001:0DB8::5'), { home: '2001:db8:0:0', area: '2001:db8:0' }); assert.deepEqual(netOf('2001:db8:a:b:1:2:3:4'), { home: '2001:db8:a:b', area: '2001:db8:a' }); assert.deepEqual(netOf('::ffff:10.1.2.3'), { home: '10.1.2.3', area: '10.1.2.' }); assert.deepEqual(netOf(''), { home: '', area: '' });
});

test('kata laluan: hash lama dikuatkan selepas log masuk tanpa mengeluarkan sesiapa', async (t) => {
  const dir = tmp(t); const salt = 'ab'.repeat(16); const hash = crypto.scryptSync('kata-laluan-lama', salt, 64).toString('hex'); const file = path.join(dir, 'auth.json'); fs.writeFileSync(file, JSON.stringify({ salt, hash, setup: 'x' })); const a = createAuth({ env: {}, dataDir: dir, hosted: true });
  assert.equal(a.secret(), hash); assert.equal(await a.check('salah'), false); assert.equal(JSON.parse(fs.readFileSync(file)).N, undefined); assert.equal(await a.check('kata-laluan-lama'), true); const now = JSON.parse(fs.readFileSync(file)); assert.equal(now.N, 32768); assert.equal(now.p, 3); assert.notEqual(now.hash, hash); assert.equal(now.setup, 'x');
  assert.equal(a.secret(), hash, 'tanda kekal'); assert.equal(await a.check('kata-laluan-lama'), true); assert.equal(await a.change('kata-laluan-lama', 'kucing biru melompat'), true); assert.notEqual(a.secret(), hash); assert.equal(await a.check('kata-laluan-lama'), false); assert.equal(await a.check('kucing biru melompat'), true);
  for (const p of ['pendek', 'aaaaaaaaaaaaaa', 'password1234', '1234567890123', 'qwertyqwerty12', 'PriceCompare2026', undefined, 'x'.repeat(201)]) assert.ok(weak(p), String(p)); for (const p of ['kucing biru melompat', 'ujian-sahaja-panjang', 'T7#mkQ9!vLp2x']) assert.equal(weak(p), null, p);
});

test('dua langkah: nilai rasmi RFC, setiap kod sekali guna, fail rosak tetap terkunci', (t) => {
  const s = Buffer.from('12345678901234567890'); assert.deepEqual([0, 1, 2, 9].map((n) => hotp(s, n)), ['755224', '287082', '359152', '520489']); assert.equal(hotp(s, Math.floor(1111111109 / 30)), '081804'); assert.equal(hotp(s, Math.floor(20000000000 / 30)), '353130');
  let now = 1.8e12; const dir = tmp(t); const { seal, unseal } = createSeal(KEY); const o = createOtp({ dir, sessionKey: KEY, seal, unseal, now: () => now }); const code = (x, n = 0) => hotp(Buffer.from(JSON.parse(unseal(x)).s, 'hex'), Math.floor(now / 30000) + n);
  const a = o.start('owner'); assert.match(a.key, /^[A-Z2-7]{32}$/); assert.ok(a.link.includes(a.key)); assert.throws(() => o.finish(a.ticket, '000000'), /match/); assert.equal(o.on(), false); assert.throws(() => o.finish(seal(JSON.stringify({ s: 'aa', until: now - 1 })), code(a.ticket)), /expired/); assert.throws(() => o.finish('palsu', '123456'), /expired/);
  const codes = o.finish(a.ticket, ` ${code(a.ticket).replace(/(...)/, '$1 ')}`); assert.equal(codes.length, 8); assert.equal(o.on(), true); const raw = fs.readFileSync(path.join(dir, 'otp.json'), 'utf8'); assert.ok(!raw.includes(JSON.parse(unseal(a.ticket)).s) && !codes.some((c) => raw.includes(c.replaceAll('-', ''))));
  assert.equal(o.check(code(a.ticket)), null, 'kod persediaan dah diguna'); now += 30000; const c = code(a.ticket); assert.equal(o.check(c), 'app'); assert.equal(o.check(c), null, 'tak boleh diulang'); now += 90000; assert.equal(o.check(code(a.ticket, -2)), null); assert.equal(o.check(code(a.ticket, -1)), 'app', 'jam phone lewat sedikit'); for (const x of ['', null, undefined, {}, '12345', 'AAAA-BBBB-CCCC']) assert.equal(o.check(x), null);
  assert.equal(o.check(codes[0].toLowerCase()), 'recovery'); assert.equal(o.check(codes[0]), null); assert.equal(o.state().left, 7); fs.writeFileSync(path.join(dir, 'otp.json'), '{'); assert.equal(o.on(), true); assert.equal(o.check(code(a.ticket)), null); o.off(); assert.equal(o.on(), false);
});

// Pembaca QR yang berasingan: baca format, buang topeng, ikut laluan zigzag, semak pembetulan, kemudian ambil teks.
function readQr(m) {
  const n = m.length; const v = (n - 17) / 4; let f = 0; for (const [r, c] of [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]) f = (f << 1) | m[r][c]; let f2 = 0; for (let r = n - 1; r > n - 8; r--) f2 = (f2 << 1) | m[r][8]; for (let c = n - 8; c < n; c++) f2 = (f2 << 1) | m[8][c]; assert.equal(f, f2, 'dua salinan format sama');
  f ^= 0b101010000010010; assert.equal(f >> 13, 0, 'tahap M'); const k = (f >> 10) & 7; const flip = (i, j) => [(i + j) % 2, i % 2, j % 3, (i + j) % 3, (Math.floor(i / 2) + Math.floor(j / 3)) % 2, ((i * j) % 2) + ((i * j) % 3), (((i * j) % 2) + ((i * j) % 3)) % 2, (((i + j) % 2) + ((i * j) % 3)) % 2][k] === 0;
  const skip = (r, c) => (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9) || r === 6 || c === 6 || (v > 1 && Math.abs(r - (n - 7)) < 3 && Math.abs(c - (n - 7)) < 3);
  let bits = ''; let up = true; for (const right of Array.from({ length: (n - 1) / 2 }, (_, i) => n - 1 - 2 * i).map((x) => (x <= 6 ? x - 1 : x))) { for (let i = 0; i < n; i++) for (const c of [right, right - 1]) { const r = up ? n - 1 - i : i; if (!skip(r, c)) bits += m[r][c] ^ (flip(r, c) ? 1 : 0); } up = !up; }
  const words = bits.match(/.{8}/g).map((b) => parseInt(b, 2)); const [ec, count, size] = [null, [10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27]][v]; const blocks = Array.from({ length: count }, (_, b) => Array.from({ length: size }, (_, i) => words[i * count + b])); blocks.forEach((d, b) => assert.deepEqual(correction(d, ec), Array.from({ length: ec }, (_, i) => words[size * count + i * count + b]), 'pembetulan'));
  const data = blocks.flat().map((x) => x.toString(2).padStart(8, '0')).join(''); assert.equal(data.slice(0, 4), '0100'); const len = parseInt(data.slice(4, 12), 2); return Buffer.from(data.slice(12, 12 + len * 8).match(/.{8}/g).map((b) => parseInt(b, 2))).toString('utf8');
}
test('kod QR: nilai piawaian, dan dibaca semula oleh pembaca berasingan', () => {
  assert.deepEqual(correction([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]); assert.equal(format(0).toString(2), '101010000010010'); assert.equal(format(5).toString(2).padStart(15, '0'), '100000011001110');
  for (const text of ['Ujian', 'otpauth://totp/x?secret=ABC', 'https://saurusshop.com/ujian/panjang', 'a'.repeat(60), 'b'.repeat(84), `otpauth://totp/Price%20Compare%3Aabcdefghijklmnopqrst?secret=${'K7'.repeat(16)}&issuer=PC`]) assert.equal(readQr(qr(text)), text); assert.throws(() => qr('x'.repeat(107)));
});

test('log masuk dua langkah di laman: kata laluan sahaja tak cukup, link baru menutupnya', async (t) => {
  const s = await run(t); const first = await s.enter(); const me = s.as(first.all); assert.equal((await me('POST', '/api/security/otp/start', { password: 'salah' })).status, 400); const st = (await me('POST', '/api/security/otp/start', { password: PW })).body; assert.ok(st.qr.size > 20 && st.key);
  const secret = ((k) => { let b = ''; for (const c of k) b += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'); return Buffer.from(b.match(/.{8}/g).map((x) => parseInt(x, 2))); })(st.key); const code = (n = 0) => hotp(secret, Math.floor(Date.now() / 30000) + n);
  assert.equal((await me('POST', '/api/security/otp/on', { ticket: st.ticket, code: '000000' })).status, 400); const { codes } = (await me('POST', '/api/security/otp/on', { ticket: st.ticket, code: code(-1) })).body; assert.equal(codes.length, 8);
  const half = await s.enter(); assert.equal(half.status, 401); assert.equal(half.body.step, 'code'); assert.equal(half.all.length, 0, 'tiada kuki sebelum kod betul'); const bad = await s.enter({ password: 'salah', code: code() }); assert.equal(bad.status, 401); assert.equal(bad.body.step, undefined, 'tak membocorkan yang mana satu salah');
  assert.equal((await s.enter({ password: PW, code: '000000' })).status, 401); const now = code(); assert.equal((await s.enter({ password: PW, code: now })).status, 200); assert.equal((await s.enter({ password: PW, code: now })).status, 401, 'kod sama tak boleh diulang'); assert.equal((await s.enter({ password: PW, code: codes[0] })).status, 200); const v = (await me('GET', '/api/security')).body; assert.equal(v.otp.left, 7); assert.ok(v.events.some((e) => e.what === 'recovery')); assert.doesNotMatch(JSON.stringify(v), new RegExp(st.key));
  assert.equal((await me('POST', '/api/security/otp/off', { password: PW, code: '000000' })).status, 400); assert.equal((await me('POST', '/api/security/otp/off', { password: PW, code: codes[1] })).status, 200); assert.equal((await s.enter()).status, 200);
});

test('peranti: senarai, log keluar satu atau semua, dan tanda peranti baru', async (t) => {
  const s = await run(t); const a = await s.enter(undefined, { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36' }); const A = s.as(a.all); await A('POST', '/api/security/mine'); assert.equal((await A('GET', '/api/state')).body.alerts, 0);
  const b = await s.enter(undefined, { 'User-Agent': 'Mozilla/5.0 (iPhone) Version/18 Safari/604', 'X-Forwarded-For': '113.210.5.6' }); const B = s.as(b.all); assert.equal((await A('GET', '/api/state')).body.alerts, 1); const v = (await A('GET', '/api/security')).body; assert.deepEqual(v.devices.map((d) => [d.name, d.here]).sort(), [['Chrome on Windows', true], ['Safari on iPhone', false]]); assert.equal(v.devices.find((d) => !d.here).net, '113.210.x.x');
  assert.equal((await A('POST', '/api/security/logout', { id: v.devices.find((d) => !d.here).id })).status, 200); assert.equal((await B('GET', '/api/state')).status, 401); assert.equal((await A('POST', '/api/security/logout', { id: 'tiada' })).status, 404); assert.equal((await A('POST', '/api/security/logout', {})).status, 404, 'tanpa id tak mengeluarkan semua');
  const again = await s.enter(undefined, { Cookie: a.all.join('; ') }); assert.equal((await A('GET', '/api/state')).status, 401, 'sesi lama peranti sama diganti'); assert.equal((await s.as(again.all)('GET', '/api/security')).body.devices.length, 1); for (const p of ['/api/security', '/api/backup.zip']) assert.equal((await s.go('GET', p)).status, 401);
});

test('akaun rakan: keselamatan sendiri, dan link baru menutup dua langkah', async (t) => {
  const s = await run(t); const owner = s.as((await s.enter()).all); const { code } = (await owner('POST', '/api/people', { name: 'Ali', user: 'ali' })).body; const r = await s.go('POST', '/api/setup', { code, password: 'kucing biru melompat' }); const ali = s.as(s.jar(r)); const id = (await owner('GET', '/api/state')).body.people.rows[0].id;
  assert.equal((await ali('GET', '/api/security')).body.devices.length, 1); assert.equal((await owner('GET', '/api/security')).body.devices.length, 1); const mine = (await owner('GET', '/api/security')).body.devices[0].id; assert.equal((await ali('POST', '/api/security/logout', { id: mine })).status, 404, 'tak boleh keluarkan pemilik');
  fs.writeFileSync(path.join(s.dir, 'people', id, 'otp.json'), '{}'); assert.equal((await s.enter({ user: 'ali', password: 'kucing biru melompat' })).body.step, 'code'); assert.equal((await s.enter()).status, 200, 'pemilik tak terjejas'); const next = (await owner('POST', `/api/people/${id}/link`)).body.code; assert.equal((await s.go('POST', '/api/setup', { code: next, password: 'gajah hijau berenang' })).status, 200); assert.equal((await ali('GET', '/api/state')).status, 401); assert.equal((await s.enter({ user: 'ali', password: 'gajah hijau berenang' })).status, 200);
  assert.equal((await s.go('POST', '/api/setup', { code: next, password: 'password1234' })).status, 410);
});

test('pelayan: pengepala keselamatan, permintaan laman lain dan data pelik ditolak tanpa membocorkan ralat', async (t) => {
  const real = console.error; const log = []; console.error = (...a) => log.push(a.join(' ')); t.after(() => { console.error = real; }); const s = await run(t); const me = s.as((await s.enter()).all); const h = (await s.go('GET', '/')).headers;
  for (const [k, v] of [['strict-transport-security', /max-age=31536000/], ['x-frame-options', /DENY/], ['cross-origin-opener-policy', /same-origin/], ['cross-origin-resource-policy', /same-origin/], ['permissions-policy', /camera=\(\)/], ['content-security-policy', /default-src 'none'; script-src 'self'; style-src 'self';/], ['x-content-type-options', /nosniff/], ['referrer-policy', /no-referrer/]]) assert.match(h.get(k) || '', v, k); assert.doesNotMatch(h.get('content-security-policy'), /unsafe/);
  assert.equal((await me('POST', '/api/settings', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403); assert.equal((await me('POST', '/api/settings', {}, { 'Sec-Fetch-Site': 'same-site' })).status, 403); assert.equal((await me('POST', '/api/settings', {}, { 'Sec-Fetch-Site': 'same-origin' })).status, 200); assert.equal((await me('POST', '/api/settings', {}, { 'X-App': '' })).status, 403);
  for (const b of ['null', '[]', '5', '"x"', '{']) for (const p of ['/api/login', '/api/items', '/api/settings', '/api/security/logout']) { const r = await me('POST', p, b); assert.equal(r.status, 400, p + b); assert.equal(r.body.error, 'Invalid data.'); }
  for (const p of ['/%', '/%c0%ae/server.js', '/api/%E0%A4%A']) assert.equal((await s.go('GET', p)).status, 400, p); for (const p of ['/server.js', '/lib/auth.js', '/.env', '/data/db.json', '/..%2fserver.js', '/..%5cserver.js', '/index.html%00.js', '/v/000000000000/../../server.js', '/constructor', '/__proto__']) assert.equal((await s.go('GET', p)).status, 404, p);
  const boom = await run(t, { ebay: { hasKeys: true, connected: false, get canConnect() { throw new TypeError('rahsia dalaman C:/data'); } } }); const r = await boom.as((await boom.enter()).all)('GET', '/api/state'); assert.equal(r.status, 500); assert.doesNotMatch(r.body.error, /rahsia|data/); assert.ok(log.some((x) => /rahsia dalaman/.test(x)), 'butiran masuk log');
  assert.ok(s.app.headersTimeout <= 20000 && s.app.requestTimeout <= 120000 && s.app.maxHeadersCount === 100);
});

test('setiap kali serentak: kiraan berat dihadkan, semua permintaan tetap dijawab', async (t) => {
  const dir = tmp(t); fs.writeFileSync(path.join(dir, 'setup.json'), JSON.stringify({ hash: sha('kod-ujian-pertama'), until: Date.now() + 6e4 })); const s = await run(t, { dir, env: {} }); assert.equal((await s.go('POST', '/api/setup', { code: 'kod-ujian-pertama', password: 'password1234' })).status, 400, 'link tak terbazir oleh kata laluan lemah'); assert.equal((await s.go('POST', '/api/setup', { code: 'kod-ujian-pertama', password: 'kucing biru melompat' })).status, 200);
  const all = await Promise.all(Array.from({ length: 9 }, () => s.enter({ password: 'salah-semuanya' }))); assert.ok(all.every((r) => r.status === 401)); assert.equal((await s.go('GET', '/')).status, 200);
});
