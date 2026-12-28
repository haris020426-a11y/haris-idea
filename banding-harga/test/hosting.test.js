import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';

const H = { 'X-App': 'banding-harga', 'Content-Type': 'application/json' };
async function run(t, dataDir, env) {
  const app = createApp({ env, dataDir, hosted: true });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); });
  return (m, p, body, headers = {}) => fetch(`http://127.0.0.1:${app.address().port}${p}`, { method: m, redirect: 'manual', headers: { ...H, ...headers }, body: body && JSON.stringify(body) });
}
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('di internet: terkunci tanpa kata laluan yang cukup panjang', async (t) => {
  for (const env of [{}, { APP_PASSWORD: 'pendek' }]) {
    const call = await run(t, tmp(t), env);
    for (const p of ['/', '/api/state', '/api/export.csv']) assert.equal((await call('GET', p)).status, 503);
    assert.equal((await call('POST', '/api/login', { password: env.APP_PASSWORD || '' })).status, 503);
  }
});

test('di internet: log masuk kekal selepas restart, dan dua proses kongsi rekod', async (t) => {
  const dir = tmp(t); const env = { APP_PASSWORD: 'ujian-sahaja-panjang' };
  const a = await run(t, dir, env);
  assert.equal((await a('GET', '/api/state')).status, 401);
  const r = await a('POST', '/api/login', { password: env.APP_PASSWORD });
  const cookie = r.headers.get('set-cookie');
  assert.match(cookie, /; Secure$/);
  const h = { Cookie: cookie.split(';')[0] };
  const b = await run(t, dir, env);
  assert.equal((await a('POST', '/api/items', { name: 'Dari proses pertama' }, h)).status, 200);
  assert.equal((await b('POST', '/api/items', { name: 'Dari proses kedua' }, h)).status, 200);
  assert.equal((await (await a('GET', '/api/state', null, h)).json()).items.length, 2);
  const c = await run(t, dir, { APP_PASSWORD: 'kata-laluan-yang-lain' });
  assert.equal((await c('GET', '/api/state', null, h)).status, 401);
  assert.equal((await a('GET', '/api/state', null, { Cookie: `sid=9999999999999.${'0'.repeat(64)}` })).status, 401);
  assert.equal((await a('GET', '/', null, { 'X-Forwarded-Proto': 'http' })).status, 308);
});

test('di internet: 10 kali salah, alamat tu sahaja disekat', async (t) => {
  const call = await run(t, tmp(t), { APP_PASSWORD: 'ujian-sahaja-panjang' });
  const go = (password, ip) => call('POST', '/api/login', { password }, { 'X-Forwarded-For': ip });
  for (let i = 0; i < 10; i++) assert.equal((await go('salah', '1.1.1.1')).status, 401);
  assert.equal((await go('ujian-sahaja-panjang', '1.1.1.1')).status, 429);
  assert.equal((await go('ujian-sahaja-panjang', '2.2.2.2')).status, 200);
});

test('di internet: link sekali guna cipta kata laluan', async (t) => {
  const dir = tmp(t); const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const link = (code, ms = 6e4) => fs.writeFileSync(path.join(dir, 'setup.json'), JSON.stringify({ hash: sha(code), until: Date.now() + ms }));
  const call = await run(t, dir, {});
  const setup = (code, password) => call('POST', '/api/setup', { code, password });
  assert.equal((await setup('kod-satu', 'kata-laluan-panjang')).status, 503);
  link('kod-lama', -1); assert.equal((await setup('kod-lama', 'kata-laluan-panjang')).status, 503);
  link('kod-satu');
  assert.equal((await call('GET', '/')).status, 200);
  for (const p of ['/api/state', '/api/export.csv']) assert.equal((await call('GET', p)).status, 401);
  assert.equal((await call('POST', '/api/items', { name: 'x' })).status, 401);
  assert.equal((await call('POST', '/api/login', { password: '' })).status, 401);
  assert.equal((await setup('salah', 'kata-laluan-panjang')).status, 410);
  assert.equal((await setup(undefined, 'kata-laluan-panjang')).status, 410);
  assert.equal((await setup('kod-satu', 'pendek')).status, 400);
  // Serentak: seorang sahaja berjaya.
  const both = await Promise.all([setup('kod-satu', 'kata-laluan-panjang'), setup('kod-satu', 'kata-laluan-panjang')]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 410]);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'auth.json'), 'utf8'), /kata-laluan/);
  const h = { Cookie: both.find((r) => r.status === 200).headers.get('set-cookie').split(';')[0] };
  assert.equal((await call('GET', '/api/state', null, h)).status, 200);
  assert.equal((await setup('kod-satu', 'penceroboh-panjang')).status, 410);
  assert.equal((await call('POST', '/api/login', { password: 'penceroboh-panjang' })).status, 401);
  const again = await run(t, dir, {}); // selepas restart
  assert.equal((await again('GET', '/api/state', null, h)).status, 200);
  assert.equal((await again('POST', '/api/login', { password: 'kata-laluan-panjang' })).status, 200);
  // Link baru menukar kata laluan dan melog keluar peranti lama.
  link('kod-dua'); assert.equal((await setup('kod-dua', 'kata-laluan-baru-ni')).status, 200);
  assert.equal((await call('GET', '/api/state', null, h)).status, 401);
  assert.equal((await call('POST', '/api/login', { password: 'kata-laluan-panjang' })).status, 401);
});

test('di internet: tukar kata laluan dalam Settings', async (t) => {
  const dir = tmp(t); const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  fs.writeFileSync(path.join(dir, 'setup.json'), JSON.stringify({ hash: sha('kod'), until: Date.now() + 6e4 }));
  const call = await run(t, dir, {}); const cookie = (r) => ({ Cookie: r.headers.get('set-cookie').split(';')[0] });
  const a = cookie(await call('POST', '/api/setup', { code: 'kod', password: 'kata-laluan-lama' })); const login = (password) => call('POST', '/api/login', { password });
  const change = (current, password, h) => call('POST', '/api/password', { current, password }, h);
  assert.equal((await change('kata-laluan-lama', 'kata-laluan-baru', {})).status, 401, 'mesti log masuk');
  assert.equal((await change('salah', 'kata-laluan-baru', a)).status, 400); assert.equal((await change('kata-laluan-lama', 'pendek', a)).status, 400);
  assert.equal((await change('kata-laluan-lama', 'kata-laluan-lama', a)).status, 400); assert.equal((await login('kata-laluan-lama')).status, 200);
  const r = await change('kata-laluan-lama', 'kata-laluan-baru', a); assert.equal(r.status, 200);
  assert.equal((await call('GET', '/api/state', null, a)).status, 401, 'peranti lain keluar'); assert.equal((await call('GET', '/api/state', null, cookie(r))).status, 200);
  assert.equal((await login('kata-laluan-lama')).status, 401); assert.equal((await login('kata-laluan-baru')).status, 200);
  assert.equal((await call('POST', '/api/setup', { code: 'kod', password: 'penceroboh-panjang' })).status, 410, 'link lama tak hidup semula');
  for (let i = 0; i < 12; i++) await change('salah', 'kata-laluan-lain', cookie(r)); assert.equal((await change('kata-laluan-baru', 'kata-laluan-lain', cookie(r))).status, 429);
  const env = await run(t, tmp(t), { APP_PASSWORD: 'ujian-sahaja-panjang' }); const e = cookie(await env('POST', '/api/login', { password: 'ujian-sahaja-panjang' }));
  assert.equal((await change.call(null, 'x', 'kata-laluan-baru', {})).status, 401); assert.equal((await env('POST', '/api/password', { current: 'ujian-sahaja-panjang', password: 'kata-laluan-baru' }, e)).status, 400);
});
