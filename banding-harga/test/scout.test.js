import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { createScout, DAILY } from '../lib/scout.js';
import { CATS } from '../lib/sold.js';

const row = (id, sold, x = {}) => ({ id, title: `Barang ${id}`, url: `https://www.ebay.com/itm/${id}`, img: 'https://i.ebayimg.com/x', priceUsd: 20, shippingUsd: 5, totalUsd: 25, sold, listed: null, kg: 1, ...x });
const ask = (o) => new URLSearchParams(o);

test('beza jualan: dikira dari semakan lepas, semakan rapat tak hilangkan asas, kiraan turun bermula semula', async () => {
  let t = Date.parse('2026-12-01T00:00:00Z'); let rows = [row('1', 100), row('2', 0)]; const db = {};
  const s = createScout({ db, save() {}, now: () => t, ebay: { hasKeys: true, fromMalaysia: async () => ({ rows: structuredClone(rows), missed: 0, more: false }) } }); const get = async () => Object.fromEntries((await s.find(ask({ q: 'x' }))).rows.map((r) => [r.id, r]));
  let r = await get(); assert.equal(r['1'].lastCheck, null, 'kali pertama tiada beza'); assert.equal(r['2'], undefined, 'belum terjual');
  t += 2 * 36e5; rows = [row('1', 103), row('2', 1)]; r = await get(); assert.equal(r['1'].lastCheck.sold, 3); assert.equal(r['2'].lastCheck.sold, 1, 'jualan pertama dikesan');
  t += 22 * 36e5; rows = [row('1', 110)]; r = await get(); assert.equal(r['1'].lastCheck.sold, 10, 'semakan 2 jam tadi tak jadi asas');
  t += 24 * 36e5; rows = [row('1', 114)]; r = await get(); assert.deepEqual([r['1'].lastCheck.sold, r['1'].firstCheck.sold], [4, 14]);
  t += 31 * 864e5; rows = [row('1', 120)]; r = await get(); assert.equal(r['1'].firstCheck.sold, 6, 'asas lebih 30 hari diganti');
  t += 864e5; rows = [row('1', 5)]; r = await get(); assert.equal(r['1'].lastCheck, null);
});

test('had harian, simpanan sejam dan input salah', async () => {
  let calls = 0; const s = createScout({ db: {}, save() {}, ebay: { hasKeys: true, fromMalaysia: async () => { calls++; return { rows: [row('1', 5)], missed: 0 }; } } });
  const list = await s.find(ask({})); assert.equal(list.categories.length, CATS.length); assert.equal(calls, 0);
  await assert.rejects(s.find(ask({ category: '999' })), /category/); await assert.rejects(s.find(ask({ q: 'a', page: '9' })), /page/); assert.equal(calls, 0);
  await s.find(ask({ q: 'Batik' })); assert.equal((await s.find(ask({ q: 'batik' }))).searchesLeft, DAILY - 1); assert.equal(calls, 1);
  for (let i = 1; i < DAILY; i++) await s.find(ask({ q: `q${i}` })); await assert.rejects(s.find(ask({ q: 'lebih' })), (e) => e.status === 429); assert.equal(calls, DAILY);
});

test('pintu: kunci pasukan sahaja, GET sahaja, tiada data peribadi', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); const ebay = { hasKeys: true, canConnect: false, connected: false, fromMalaysia: async () => ({ rows: [row('300000000001', 9)], missed: 0 }) };
  const app = createApp({ env: {}, dataDir, ebay }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${app.address().port}/api`; const go = async (key, m = 'GET', p = '/team/best-sellers?q=batik') => { const r = await fetch(base + p, { method: m, headers: key ? { Authorization: `Bearer ${key}` } : {} }); return { status: r.status, body: await r.json() }; };
  const { key } = await (await fetch(`${base}/team/key`, { method: 'POST', headers: { 'X-App': 'banding-harga' } })).json();
  assert.equal((await go('')).status, 401); assert.equal((await go('team_' + 'x'.repeat(43))).status, 401); assert.equal((await go(key, 'POST')).status, 405);
  const ok = await go(key); assert.equal(ok.status, 200); assert.deepEqual(Object.keys(ok.body.rows[0]).sort(), ['firstCheck', 'id', 'lastCheck', 'listed', 'priceUsd', 'shippingUsd', 'soldPerMonth', 'soldTotal', 'title', 'totalUsd', 'url']);
  assert.equal((await go(key, 'GET', '/team/reports')).status, 405, 'laporan masih tak boleh dibaca');
});
