import { test } from 'node:test';
import assert from 'node:assert/strict';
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
