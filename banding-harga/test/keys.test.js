import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createEbay, keyProblem, runameProblem } from '../lib/ebay.js';
import { createApp } from '../server.js';
import { openStore } from '../lib/store.js';

const ID = 'Contoh-PriceCom-PRD-1abc23def-4567890a'; const CERT = 'PRD-1abc23def456-7890-abcd-ef12-3456'; const DEV = '12345678-abcd-1234-abcd-1234567890ab';

test('punca key ditolak disebut dengan tepat', () => {
  assert.equal(keyProblem(ID, CERT), null);
  assert.match(keyProblem(ID.replace('PRD', 'SBX'), CERT.replace('PRD', 'SBX')), /Sandbox/);
  assert.match(keyProblem(ID, CERT.replace('PRD', 'SBX')), /Sandbox/);
  assert.match(keyProblem(CERT, ID), /swapped/);
  assert.match(keyProblem(DEV, CERT), /Dev ID/); assert.match(keyProblem(ID, DEV), /Dev ID/);
  assert.match(keyProblem('Contoh', CERT), /App ID doesn't look complete/); assert.match(keyProblem(ID, '1abc23def456'), /Cert ID doesn't look complete/);
});

test('ujian key: punca disertakan bila login ditolak, nilai key tak pernah dipulangkan', async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async () => Response.json({ error: 'invalid_client', error_description: 'client authentication failed' }, { status: 401 });
  const run = (id, cert) => createEbay((k) => ({ EBAY_CLIENT_ID: id, EBAY_CLIENT_SECRET: cert })[k] || '', openStore(fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')))).check();
  const bad = await run(CERT, ID); assert.equal(bad.ok, false); assert.match(bad.why, /swapped/); assert.ok(!JSON.stringify(bad).includes(CERT) && !JSON.stringify(bad).includes(ID));
  assert.equal((await run(ID, CERT)).why, null);
});

test('RuName: Dev ID, alamat web dan key lain ditolak sebelum disimpan', async (t) => {
  const RU = 'Contoh_Sdn-Contoh-PriceC-abcdefgh';
  assert.equal(runameProblem(RU, ID, CERT), null); assert.match(runameProblem(DEV, ID, CERT), /Dev ID/); assert.match(runameProblem('https://saurusshop.com/', ID, CERT), /web address/); assert.match(runameProblem(ID, ID, CERT), /App ID/); assert.match(runameProblem(CERT, ID, CERT), /Cert ID/);
  const app = createApp({ env: {}, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')) }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); });
  const call = async (m, p, b) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method: m, headers: { 'X-App': 'banding-harga' }, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  assert.equal((await call('POST', '/keys/ebay', { EBAY_CLIENT_ID: ID, EBAY_CLIENT_SECRET: CERT, EBAY_RUNAME: DEV })).status, 400); assert.equal((await call('GET', '/state')).body.ebay.hasKeys, false);
  assert.equal((await call('POST', '/keys/ebay', { EBAY_CLIENT_ID: ID, EBAY_CLIENT_SECRET: CERT, EBAY_RUNAME: RU })).status, 200);
  const u = new URL((await call('GET', '/connect/ebay')).body.url); assert.equal(u.searchParams.get('redirect_uri'), RU); assert.equal(u.host, 'auth.ebay.com');
  const old = createApp({ env: { EBAY_CLIENT_ID: ID, EBAY_CLIENT_SECRET: CERT, EBAY_RUNAME: DEV }, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')) }); await new Promise((r) => old.listen(0, '127.0.0.1', r)); t.after(() => { old.closeAllConnections(); old.close(); });
  const r = await fetch(`http://127.0.0.1:${old.address().port}/api/connect/ebay`); assert.equal(r.status, 400); assert.match((await r.json()).error, /Dev ID/); // yang dah tersimpan pun ditegur
});
