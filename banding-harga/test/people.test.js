import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';

const H = { 'X-App': 'banding-harga', 'Content-Type': 'application/json' }; const PW = 'kata-laluan-pemilik'; const KEYS = { EBAY_CLIENT_ID: 'Saya-App-PRD-1', EBAY_CLIENT_SECRET: 'PRD-rahsia-besar', EBAY_RUNAME: 'Saya-App-abc-xyz' };
async function start(t, dir, extra = {}) {
  if (!dir) { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); }
  const app = createApp({ env: { APP_PASSWORD: PW, ANTHROPIC_API_KEY: 'sk-pemilik', PUBLISH_LIVE: 'ya', EBAY_PAYMENT_POLICY_ID: 'polisi-pemilik', ...KEYS }, dataDir: dir, hosted: true, ...extra });
  await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); });
  const raw = (m, p, body, h = {}) => fetch(`http://127.0.0.1:${app.address().port}${p}`, { method: m, redirect: 'manual', headers: { ...H, ...h }, body: body instanceof Buffer ? body : body && JSON.stringify(body) });
  const as = (cookie) => async (m, p, b) => { const r = await raw(m, p, b, { Cookie: cookie }); return { status: r.status, body: await r.json().catch(() => null) }; };
  const enter = async (p, b) => { const r = await raw('POST', p, b); return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], body: await r.json() }; };
  return { dir, raw, as, enter, owner: as((await enter('/api/login', { password: PW })).cookie) };
}
const join = async (s, user) => { const { code } = (await s.owner('POST', '/api/people', { name: user.toUpperCase(), user })).body; const r = await s.enter('/api/setup', { code, password: `kata-laluan-${user}` }); assert.equal(r.status, 200); return { code, cookie: r.cookie, call: s.as(r.cookie) }; };

test('akaun rakan: rekod, gambar, tetapan dan sesi tak bercampur', async (t) => {
  const s = await start(t); const a = await join(s, 'ali'); const b = await join(s, 'siti');
  for (const [who, name] of [[s.owner, 'Barang pemilik'], [a.call, 'Barang ali'], [b.call, 'Barang siti']]) assert.equal((await who('POST', '/api/items', { name })).status, 200);
  for (const [who, name] of [[s.owner, 'Barang pemilik'], [a.call, 'Barang ali'], [b.call, 'Barang siti']]) assert.deepEqual((await who('GET', '/api/state')).body.items.map((i) => i.name), [name]);
  const id = (await s.owner('GET', '/api/state')).body.items[0].id; assert.equal((await a.call('DELETE', `/api/items/${id}`)).status, 404);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]); const { url } = (await a.call('POST', '/api/images', png)).body;
  assert.equal((await s.raw('GET', url, null, { Cookie: a.cookie })).status, 200); assert.equal((await b.call('GET', url)).status, 404); assert.equal((await s.owner('GET', url)).status, 404); assert.equal((await s.raw('GET', url)).status, 401);
  await a.call('POST', '/api/settings', { marginMin: 12 }); assert.notEqual((await s.owner('GET', '/api/state')).body.settings.marginMin, 12);
  // Sesi satu akaun tak boleh ditukar menjadi akaun lain.
  const [, , rest] = /^__Host-sid=(m\w+)\.(.+)$/.exec(a.cookie); const idB = /^__Host-sid=(m\w+)/.exec(b.cookie)[1];
  for (const c of [`__Host-sid=${rest}`, `__Host-sid=${idB}.${rest}`, `__Host-sid=m000000000000.${rest}`, `sid=${rest}`, a.cookie.replace('__Host-', '')]) assert.equal((await s.as(c)('GET', '/api/state')).status, 401, c);
});

test('sapaan: pemilik nampak Admin Haris, rakan nampak username sendiri, orang luar tak nampak nama', async (t) => {
  const s = await start(t); const a = await join(s, 'ali'); const hello = async (who) => (await who('GET', '/api/state')).body.hello;
  assert.equal(await hello(s.owner), 'Admin Haris'); assert.equal(await hello(a.call), 'ali'); assert.equal((await s.raw('GET', '/api/state')).status, 401);
  const page = await (await s.raw('GET', '/')).text(); assert.ok(page.indexOf('id="hello"') > 0 && page.indexOf('id="hello"') < page.indexOf('id="mode"')); for (const f of ['/', '/app.js']) assert.doesNotMatch(await (await s.raw('GET', f)).text(), /Admin Haris/);
});

test('akaun rakan: guna key eBay pemilik tanpa melihatnya, tapi bukan key berbayar atau mod live', async (t) => {
  const s = await start(t); const a = await join(s, 'ali'); const st = (await a.call('GET', '/api/state')).body;
  assert.equal(st.ebay.canConnect, true); assert.equal(st.ebay.connected, false); assert.equal(st.live, false, 'live pemilik tak diwarisi'); assert.equal(st.reader.hasKey, false); assert.equal(st.people, null); assert.deepEqual(st.me, { name: 'ALI', user: 'ali' });
  assert.doesNotMatch(JSON.stringify(st), /rahsia|sk-pemilik|polisi-pemilik|noticeToken/); assert.doesNotMatch(fs.readFileSync(path.join(s.dir, 'people', fs.readdirSync(path.join(s.dir, 'people'))[0], 'db.json'), 'utf8'), /PRD-/);
  for (const [m, p] of [['POST', '/api/keys/ebay'], ['DELETE', '/api/keys/ebay'], ['DELETE', '/api/keys/affiliate']]) assert.equal((await a.call(m, p, { EBAY_CLIENT_ID: 'x' })).status, 403);
  for (const [m, p] of [['POST', '/api/people'], ['POST', '/api/people/m000000000000/link']]) assert.ok((await a.call(m, p, { name: 'X', user: 'xyz' })).status >= 400);
  const u = new URL((await a.call('GET', '/api/connect/ebay')).body.url); assert.equal(u.searchParams.get('client_id'), KEYS.EBAY_CLIENT_ID); assert.equal(u.searchParams.get('prompt'), 'login', 'eBay mesti tanya akaun mana');
  assert.equal(new URL((await s.owner('GET', '/api/connect/ebay')).body.url).searchParams.get('prompt'), null);
  // Login eBay rakan masuk ke akaun rakan sahaja.
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); globalThis.fetch = async (to, o) => (/oauth2\/token/.test(String(to)) ? Response.json({ access_token: 'token-ali', refresh_token: 'r', expires_in: 7200 }) : real(to, o));
  const back = `https://saurusshop.com/?code=c&state=${u.searchParams.get('state')}`; assert.equal((await s.owner('POST', '/api/connect/ebay', { url: back })).status, 400, 'pautan rakan tak masuk ke akaun pemilik');
  assert.equal((await a.call('POST', '/api/connect/ebay', { url: back })).status, 200); assert.equal((await a.call('GET', '/api/state')).body.ebay.connected, true);
  const o = (await s.owner('GET', '/api/state')).body; assert.equal(o.ebay.connected, false); assert.equal(o.people.rows[0].ebay, true); assert.doesNotMatch(fs.readFileSync(path.join(s.dir, 'db.json'), 'utf8'), /token-ali/);
});

test('akaun rakan: log masuk, link sekali guna, matikan, dan padam', async (t) => {
  const s = await start(t); const a = await join(s, 'ali'); assert.equal((await s.enter('/api/setup', { code: a.code, password: 'penceroboh-panjang' })).status, 410);
  assert.equal((await s.enter('/api/login', { user: 'Ali', password: 'kata-laluan-ali' })).status, 200); for (const b of [{ user: 'ali', password: PW }, { user: '', password: 'kata-laluan-ali' }, { user: 'tiada', password: PW }]) assert.equal((await s.enter('/api/login', b)).status, 401);
  assert.equal((await s.owner('POST', '/api/people', { name: 'Lain', user: 'ALI' })).status, 400); assert.equal((await s.owner('POST', '/api/people', { name: 'Lain', user: 'a b' })).status, 400);
  const id = (await s.owner('GET', '/api/state')).body.people.rows[0].id; assert.equal((await s.owner('DELETE', `/api/people/${id}`)).status, 409);
  const { code } = (await s.owner('POST', `/api/people/${id}/link`)).body; assert.equal((await a.call('GET', '/api/state')).status, 200, 'link baru tak menendang keluar sebelum digunakan');
  const again = await s.enter('/api/setup', { code, password: 'kata-laluan-baharu' }); assert.equal((await a.call('GET', '/api/state')).status, 401); const now = s.as(again.cookie); assert.equal((await now('GET', '/api/state')).status, 200);
  await s.owner('POST', `/api/people/${id}/off`); assert.equal((await now('GET', '/api/state')).status, 401); assert.equal((await s.enter('/api/login', { user: 'ali', password: 'kata-laluan-baharu' })).status, 401);
  await s.owner('POST', `/api/people/${id}/on`); assert.equal((await now('GET', '/api/state')).status, 200);
  await s.owner('POST', `/api/people/${id}/off`); assert.equal((await s.owner('DELETE', `/api/people/${id}`)).status, 200); assert.equal(fs.existsSync(path.join(s.dir, 'people', id)), false); assert.equal((await now('GET', '/api/state')).status, 401);
  for (let i = 0; i < 5; i++) assert.equal((await s.owner('POST', '/api/people', { name: 'X', user: 'orang' + i })).status, 200); assert.equal((await s.owner('POST', '/api/people', { name: 'X', user: 'orang6' })).status, 409);
});

test('akaun rakan: kekal selepas restart, kunci staff AI masuk ke pemiliknya, dan had carian eBay', async (t) => {
  const s = await start(t); const a = await join(s, 'ali'); const { key } = (await a.call('POST', '/api/team/key')).body;
  const r = await s.raw('POST', '/api/team/reports', { title: 'Laporan', body: 'Isi' }, { Authorization: `Bearer ${key}` }); assert.equal(r.status, 200); assert.equal((await a.call('GET', '/api/reports')).body.rows.length, 1); assert.equal((await s.owner('GET', '/api/reports')).body.rows.length, 0);
  assert.equal((await s.raw('POST', '/api/team/reports', { title: 'x', body: 'x' }, { Authorization: `Bearer team_${crypto.randomBytes(32).toString('base64url')}` })).status, 401);
  const file = path.join(s.dir, 'people', fs.readdirSync(path.join(s.dir, 'people'))[0], 'db.json'); const db = JSON.parse(fs.readFileSync(file)); db.browse = { day: new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles', dateStyle: 'short' }).format(new Date()), n: 700 }; fs.writeFileSync(file, JSON.stringify(db));
  const s2 = await start(t, s.dir); const call = s2.as(a.cookie); assert.deepEqual((await call('GET', '/api/state')).body.searches, { used: 700, max: 700 });
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); globalThis.fetch = async (to, o) => { const u = String(to); if (!/ebay\.com/.test(u)) return real(to, o); assert.match(u, /oauth2\/token/, 'carian tak sampai ke eBay'); return Response.json({ access_token: 'x', expires_in: 7200 }); };
  const { id } = (await call('POST', '/api/items', { name: 'Kotak makan' })).body; const res = await call('POST', `/api/items/${id}/search`, { q: 'lunch box', where: 'ebay', source: 'ebay' }); assert.match(JSON.stringify(res.body), /700 eBay searches/);
  assert.equal((await s2.raw('GET', '/agent/wake')).status, 200);
  assert.equal((await call('POST', '/api/logout')).status, 200);
});

const item = (n, title) => ({ id: String(400000000000 + n), title, url: `https://www.ebay.com/itm/${400000000000 + n}`, img: null, priceUsd: 60, shippingUsd: 0, totalUsd: 60, sold: 90 - n, listed: null });
const GOODS = [item(1, 'Batik sarong cotton Malaysia 2m'), item(2, 'Steel lunch box 1.4L three tier'), item(3, 'Wau bulan mini Kelantan')];
const fake = (rows, seen = []) => ({ hasKeys: true, canConnect: true, connected: true, publish: async () => { throw new Error('tak boleh publish'); }, categories: async () => [], aspects: async () => [], fromMalaysia: async (o) => { seen.push(o); return { rows: o.category === 6028 ? structuredClone(rows) : [], checked: 1, missed: 0 }; } });
const work = async (call) => { await call('POST', '/api/agent/run'); for (let i = 0; i < 200; i++) { const r = (await call('GET', '/api/agent')).body; if (!r.running) return r; await new Promise((x) => setTimeout(x, 15)); } throw new Error('lama sangat'); };
const none = { hasKeys: false }; const shopee = { hasKeys: true, search: async (q) => { await new Promise((r) => setTimeout(r, 5)); return [{ title: q, url: 'https://shopee.com.my/x', image: null, priceRm: 25 }]; } };

test('Daily AI: barang yang dipegang seorang tak diberi kepada orang lain', async (t) => {
  const near = [item(1, 'Tajuk lain langsung untuk listing sama'), item(12, 'Steel lunch box 1.4L three tier new'), item(13, 'Rattan basket handmade large')]; const seen = [];
  const s = await start(t, null, { ebay: fake(GOODS), affiliate: none, wire: { ali: { ebay: fake(near, seen), affiliate: none }, siti: { ebay: fake(near), affiliate: none } } });
  assert.equal((await work(s.owner)).ask.length, 3); assert.equal((await s.owner('GET', '/api/agent')).body.team, false, 'seorang diri: tiada apa untuk disemak');
  const a = await join(s, 'ali'); let r = await work(a.call); assert.deepEqual(r.ask.map((x) => x.id), [near[2].id], 'sama nombor listing, dan sama tajuk'); assert.equal(r.runs[0].skipped.taken, 2); assert.equal(r.team, true);
  assert.doesNotMatch(JSON.stringify([r, (await a.call('GET', '/api/state')).body]), /Batik sarong|Wau bulan/, 'rakan tak nampak barang pemilik');
  assert.ok(seen.every((o) => o.take === 40), 'muat dalam had 700 sehari');
  // Pemilik buat draf: masih dipegang. Pemilik tolak barang dari senarai: bebas untuk rakan.
  const made = (await s.owner('POST', '/api/agent/price', { id: GOODS[1].id, price: 20 })).body.result.made; assert.ok(made); assert.equal((await work(a.call)).ask.length, 1);
  await s.owner('POST', '/api/agent/skip', { id: GOODS[0].id }); r = await work(a.call); assert.deepEqual(r.ask.map((x) => x.id).sort(), [near[0].id, near[2].id].sort());
  await s.owner('POST', `/api/items/${made}/skip`); r = await work(a.call); assert.equal(r.ask.length, 3, 'draf yang ditolak pun bebas semula');
  // Akaun yang dimatikan: drafnya masih dikira, senarai menunggunya tidak.
  assert.ok((await a.call('POST', '/api/agent/price', { id: near[2].id, price: 20 })).body.result.made); const id = (await s.owner('GET', '/api/state')).body.people.rows[0].id; await s.owner('POST', `/api/people/${id}/off`);
  const b = await join(s, 'siti'); r = await work(b.call); assert.deepEqual(r.ask.map((x) => x.id).sort(), [near[0].id, near[1].id].sort());
});

test('Daily AI: semua akaun berjalan serentak, tiada draf yang sama, dan setiap rakan mula dari halaman berlainan', async (t) => {
  const pa = []; const pb = []; const s = await start(t, null, { ebay: fake(GOODS), affiliate: shopee, wire: { ali: { ebay: fake(GOODS, pa), affiliate: shopee }, siti: { ebay: fake(GOODS, pb), affiliate: shopee } } });
  const a = await join(s, 'ali'); const b = await join(s, 'siti'); const all = [s.owner, a.call, b.call]; await Promise.all(all.map(work));
  const names = (await Promise.all(all.map(async (c) => (await c('GET', '/api/state')).body.items))).flat().map((i) => i.ebayResults[0].url); assert.equal(names.length, 3); assert.equal(new Set(names).size, 3, 'setiap barang pada seorang sahaja');
  assert.equal(pa[0].page || 0, 0); assert.equal(pb[0].page, 5);
});

test('Daily AI: barang dalam senarai yang sempat diambil orang lain ditolak semasa harga dimasukkan', async (t) => {
  const s = await start(t, null, { ebay: fake(GOODS), affiliate: none, wire: { ali: { ebay: fake(GOODS), affiliate: none } } }); await work(s.owner);
  const a = await join(s, 'ali'); const file = path.join(s.dir, 'people', fs.readdirSync(path.join(s.dir, 'people'))[0], 'db.json'); const db = JSON.parse(fs.readFileSync(file)); const mine = JSON.parse(fs.readFileSync(path.join(s.dir, 'db.json')));
  db.agent = { ...(db.agent || {}), ask: mine.agent.ask }; fs.writeFileSync(file, JSON.stringify(db)); assert.equal((await a.call('GET', '/api/agent')).body.ask.length, 3, 'dua orang memegang senarai yang sama');
  const [x] = mine.agent.ask; assert.ok((await a.call('POST', '/api/agent/price', { id: x.id, price: 20 })).body.result.made); const r = (await s.owner('POST', '/api/agent/price', { id: x.id, price: 20 })).body; assert.equal(r.result.no, 'taken'); assert.ok(!r.ask.some((y) => y.id === x.id));
});
