import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createEbay, keyProblem } from '../lib/ebay.js';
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
