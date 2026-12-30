import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { openStore } from './lib/store.js';
import { UserError, createCore, str } from './lib/core.js';
import { createAuth, weak } from './lib/auth.js';
import { createGuard } from './lib/guard.js';
import { createOtp } from './lib/otp.js';
import { qrPath } from './lib/qr.js';
import { zip } from './lib/zip.js';
import { createAffiliate } from './lib/affiliate.js';
import { createReader } from './lib/receipts.js';
import { createReports } from './lib/reports.js';
import { createAgent, goodsOf } from './lib/agent.js';
import { createDesk } from './lib/desk.js';
import { SHARED, createPeople } from './lib/people.js';
import { createPhotos } from './lib/photos.js';
import { createEbay, runameProblem } from './lib/ebay.js';
import { createShopee } from './lib/shopee.js';
import { requestJson } from './lib/http.js';
import { createScout } from './lib/scout.js';
import { createSite } from './lib/site.js';
import { nowLocal, toCsv } from './lib/ledger.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const site = createSite(PUBLIC);
const KEYS = {
  ebay: ['EBAY_CLIENT_ID', 'EBAY_CLIENT_SECRET', 'EBAY_RUNAME'],
  affiliate: ['SHOPEE_AFFILIATE_ID', 'SHOPEE_AFFILIATE_SECRET'],
  claude: ['ANTHROPIC_API_KEY'],
  gemini: ['GEMINI_API_KEY'],
};
const LOCKED = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Price Compare is locked</title><h1>Price Compare is locked</h1><p>The owner still needs to create a password with a setup link.</p></html>';
const SHARE = 700; // carian eBay sehari bagi setiap akaun rakan
const PHOTOS = 1e9; // ruang gambar bagi setiap akaun rakan
const NOTICE = '/ebay/account-deletion';
const TEAM = ['/api/team/reports', '/api/team/best-sellers']; // dibuka dengan kunci pasukan, bukan log masuk
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
const pack = promisify(gzip); const zips = (req) => /\bgzip\b/.test(req.headers['accept-encoding'] || '');
// Jawapan dimampatkan supaya halaman cepat sampai, terutama dengan ratusan draf.
// Had pelayan: sambungan yang sengaja lambat diputuskan, supaya ia tak memenuhkan app.
const LIMITS = { headersTimeout: 20000, requestTimeout: 120000, keepAliveTimeout: 65000 };
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
// Ralat kod atau pelayan sendiri. Butirannya untuk log sahaja, bukan untuk skrin.
const broken = (e) => !(e instanceof Error) || typeof e.code === 'string' || [TypeError, RangeError, ReferenceError, SyntaxError, URIError].some((x) => e instanceof x);
const laDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles', dateStyle: 'short' }); // hari kuota eBay
async function send(req, res, code, headers, body) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
  if (buf.length < 1400 || !zips(req)) { res.writeHead(code, headers); return res.end(buf); }
  const small = await pack(buf, { level: 5 }); res.writeHead(code, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }); res.end(small);
}

export const listingHash = (item, live) => crypto.createHash('sha256').update(JSON.stringify([item.id, item.target, live, item.listing])).digest('hex');

export function createApp({ env = process.env, dataDir = env.DATA_DIR || path.join(ROOT, 'data'), ebay, shopee, affiliate, reader, photos, hosted = false, member = null, wire = {} } = {}) {
  const store = openStore(dataDir);
  const { db, save } = store;
  // .env diutamakan, kemudian key yang diisi dalam Settings. Akaun rakan guna key eBay pemilik, tapi key berbayar (Claude, Gemini) sendiri.
  const cfg = (k) => (member && SHARED.includes(k) ? member.cfg(k) : env[k] || db.keys[k] || '');
  // eBay hadkan jumlah carian sehari bagi satu API key. Setiap rakan dapat bahagian sendiri, supaya seorang tak habiskan semuanya.
  const browse = () => {
    const day = laDay.format(new Date()); if (db.browse?.day !== day) db.browse = { day, n: 0 };
    if (member && db.browse.n >= SHARE) throw Object.assign(new Error(`You have used today's ${SHARE} eBay searches. They start again tomorrow afternoon, Malaysia time.`), { status: 429 });
    db.browse.n++;
  };
  ebay ??= createEbay(cfg, store, { browse, askLogin: Boolean(member) });
  shopee ??= createShopee(cfg, store);
  affiliate ??= createAffiliate(cfg);
  reader ??= createReader(cfg);
  photos ??= createPhotos({ cfg, db, save, store });
  const isLive = () => env.PUBLISH_LIVE === 'ya' || db.settings.live === true;
  const core = createCore({ db, save, photos, ebay, shopee, affiliate, isLive, reader, isImage: store.isImage, readImage: store.readImage, dropImages: store.dropImages, hash: (it) => listingHash(it, isLive()) });
  const auth = createAuth({ env, dataDir, hosted });
  const guard = createGuard({ dir: dataDir, sessionKey: store.sessionKey, secret: auth.secret, hosted, member: member?.id || null });
  const otp = createOtp({ dir: dataDir, sessionKey: store.sessionKey, seal: store.seal, unseal: store.unseal });
  const reports = createReports({ db, save });
  const scout = createScout({ db, save, ebay });
  const agent = createAgent({ db, save, tools: core.tools, ebay, affiliate, reader, others: () => (member ? member.others() : people?.others() || []), light: Boolean(member), from: () => (member ? member.place() * 5 : 0) });
  const goods = () => { if (!busy) store.refresh(); return goodsOf(db); };
  const desk = createDesk({ db, save, tools: core.tools, ebay, reader, isLive });
  const tick = async () => { for (const r of await Promise.allSettled([(async () => agent.tick())(), (async () => desk.tick())()])) if (r.status === 'rejected') console.error('Background work:', r.reason); };
  const people = member || !hosted ? null : createPeople({ db, save, dataDir, own: goods, open: (p, dir) => createApp({ env: {}, dataDir: dir, hosted, member: { id: p.id, get name() { return p.name; }, user: p.user, cfg, others: () => people.others(p.id), place: () => people.place(p.id) }, ...wire[p.user] }) });
  const clock = setInterval(tick, 10 * 60000).unref(); // di PC. Di hosting, app ditidurkan bila tiada pelawat, jadi setiap permintaan pun menyemak
  if (hosted && !member && !db.noticeToken) { db.noticeToken = crypto.randomBytes(24).toString('hex'); save(); } // eBay: 32 hingga 80 aksara
  const noticeUrl = (req) => `https://${req.headers.host}${NOTICE}`;
  let busy = 0; let packing = false;

  async function readRaw(req, max) {
    let size = 0; const parts = [];
    for await (const c of req) { size += c.length; if (size > max) throw new UserError('Request is too large.', 413); parts.push(c); }
    return Buffer.concat(parts);
  }
  async function readBody(req, max = 200000) {
    const raw = await readRaw(req, max);
    let b = null; try { b = raw.length ? JSON.parse(raw.toString('utf8')) : {}; } catch { /* bukan JSON */ }
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new UserError('Invalid data.'); return b;
  }

  // Log masuk kekal walaupun server restart. Tukar kata laluan = semua peranti lain kena log masuk semula.
  const loggedIn = (req, res) => (auth.secret() ? Boolean(guard.open(req, res)) : !hosted);
  const welcome = (res, req, how) => { guard.enter(req, res, how); return { ok: true }; };
  // Perkara yang menyentuh keselamatan minta kata laluan sekali lagi, walaupun dah log masuk.
  async function confirm(req, password) { const undo = guard.knock(req, 'confirm'); if (!await auth.check(password)) { guard.failed(req); throw new UserError('That password is wrong.'); } undo(); }

  async function security(m, p, b, req) {
    const local = !auth.secret();
    if (p === '/api/security' && m === 'GET') return { local, ...(local ? {} : guard.view(req)), canChange: auth.canChange(), otp: otp.state(), backups: store.backups(), photos: { bytes: store.usage(), max: member ? PHOTOS : null }, ...(!member && hosted && { hops: guard.address(req).hops }) };
    if (m !== 'POST' || local) return null;
    if (p === '/api/security/logout') return { gone: guard.drop(req, b.others === true ? null : str(b.id, 20) || '-') };
    if (p === '/api/security/mine') { guard.mine(); return { ok: true }; }
    if (p === '/api/security/otp/start') { if (otp.on()) throw new UserError('Two-step login is already on.', 409); await confirm(req, b.password); const s = otp.start(member ? member.user : 'owner'); return { ...s, qr: qrPath(s.link) }; }
    if (p === '/api/security/otp/on') { if (otp.on()) throw new UserError('Two-step login is already on.', 409); const codes = otp.finish(str(b.ticket, 2000), b.code); guard.note('otp-on', req); return { codes }; }
    if (p === '/api/security/otp/off') {
      if (!otp.on()) return { ok: true }; await confirm(req, b.password); const undo = guard.knock(req, 'code'); if (!otp.check(b.code)) { guard.failed(req); throw new UserError('That code is wrong or was already used.'); }
      undo(); otp.off(); guard.note('otp-off', req); return { ok: true };
    }
    return null;
  }

  async function api(req, res, url) {
    const m = req.method;
    const p = url.pathname;
    if (TEAM.includes(p)) { // staff AI: guna kunci pasukan. Boleh menambah laporan dan membaca barang laku eBay sahaja.
      reports.enter(req.headers.authorization, guard.address(req).near);
      if (p === '/api/team/best-sellers') { if (m !== 'GET') throw new UserError('Read best sellers with GET.', 405); return scout.find(url.searchParams); }
      if (m !== 'POST') throw new UserError('Send reports with POST.', 405);
      return reports.receive(await readBody(req));
    }
    if (m !== 'GET' && (req.headers['x-app'] !== 'banding-harga' || !['same-origin', undefined].includes(req.headers['sec-fetch-site']))) throw new UserError('Request refused.', 403); // sekat laman lain daripada klik bagi pihak kau
    if (p === '/api/images' && m === 'POST') {
      if (!loggedIn(req, res)) throw new UserError('Log in first.', 401);
      if (member && store.usage() > PHOTOS) throw new UserError('Your photo space is full. Delete old products or receipts first.', 413);
      const url = store.saveImage(await readRaw(req, 10e6));
      if (!url) throw new UserError('Use a JPG, PNG or WebP photo.');
      return { url };
    }
    const b = m === 'GET' ? {} : await readBody(req, p.startsWith('/api/sold') && loggedIn(req, res) ? 2e6 : undefined); // halaman eBay yang ditampal lebih besar

    if ((p === '/api/login' || p === '/api/setup') && m === 'POST') {
      const undo = guard.knock(req); const fresh = !guard.knows(req); // cubaan dikira dulu, supaya cubaan serentak pun terhad
      if (p === '/api/setup') {
        const to = people?.byCode(b.code) || { door: { auth, welcome, otp, guard }, code: b.code }; const { auth: lock } = to.door;
        const gone = () => new UserError('This setup link has expired or was already used. Ask for a new one.', 410);
        if (!lock.validCode(to.code)) { guard.failed(req); throw gone(); }
        const bad = weak(b.password); if (bad) { undo(); throw new UserError(bad); }
        if (!await lock.create(to.code, b.password)) throw gone();
        undo(); to.door.otp.off(); const out = to.door.welcome(res, req, { how: 'link', fresh }); guard.trust(req, res); return out;
      }
      const user = str(b.user, 60).toLowerCase(); const door = user && user !== 'owner' ? people?.byUser(user) : { auth, welcome, otp, guard };
      const right = await (door || { auth }).auth.check(b.password); // nama yang tak wujud pun ambil masa yang sama
      if (!door || !right) { (door?.guard || guard).failed(req); throw new UserError(people?.state().rows.length ? 'Wrong username or password.' : 'Wrong password.', 401); }
      if (door.otp.on()) { // kata laluan betul, tapi belum cukup
        const ask = (why) => Object.assign(new UserError(why, 401), { step: 'code' }); if (!str(b.code, 40)) { undo(); throw ask('Enter the code from your authenticator app.'); }
        const back = guard.knock(req, 'code'); const used = door.otp.check(b.code); if (!used) { door.guard.failed(req); throw ask('That code is wrong or was already used. Enter the newest one.'); }
        back(); if (used === 'recovery') door.guard.note('recovery', req);
      }
      undo(); const out = door.welcome(res, req, { fresh }); guard.trust(req, res); return out;
    }
    if (!loggedIn(req, res)) throw new UserError(auth.secret() ? 'Log in first.' : 'Open your setup link to create a password.', 401);

    if (p === '/api/password' && m === 'POST') {
      if (!auth.canChange()) throw new UserError('This password is set in the hosting settings (APP_PASSWORD). Change it there.');
      const undo = guard.knock(req, 'confirm'); const bad = weak(b.password) || (b.password === b.current ? 'Choose a password that is different from the current one.' : null); if (bad) { undo(); throw new UserError(bad); }
      if (!await auth.change(b.current, b.password)) { guard.failed(req); throw new UserError('The current password is wrong.'); }
      undo(); return welcome(res, req, { how: 'password' }); // peranti ni kekal masuk, yang lain kena log masuk semula
    }
    if (p === '/api/logout' && m === 'POST') { guard.leave(req, res); return { ok: true }; }
    if (p.startsWith('/api/security')) { const out = await security(m, p, b, req); if (out) return out; throw new UserError('Not found.', 404); }
    if (member && /^\/api\/keys\/(ebay|affiliate)$/.test(p)) throw new UserError('The owner of this site looks after these keys.', 403);
    if (people && p.startsWith('/api/people')) { const out = people.route(m, p, b); if (out) return out; throw new UserError('Not found.', 404); }
    if (p === '/api/state' && m === 'GET') {
      return {
        ...core.state(url.searchParams.get('period'), url.searchParams.get('open'), Object.fromEntries(url.searchParams)), reports: reports.state(), agent: agent.state(), liveFixed: env.PUBLISH_LIVE === 'ya', hasPassword: Boolean(auth.secret()), alerts: auth.secret() ? guard.news(req) : 0, me: member ? { name: member.name, user: member.user } : null, hello: member ? member.user : 'Admin Haris', people: people?.state() || null, searches: { used: db.browse?.day === laDay.format(new Date()) ? db.browse.n : 0, max: member ? SHARE : null }, canChangePassword: auth.canChange(),
        keys: Object.fromEntries(Object.values(KEYS).flat().map((k) => [k, Boolean(cfg(k))])), affiliate: { hasKeys: affiliate.hasKeys }, reader: { hasKey: reader.hasKey }, photos: photos.state(),
        ebay: { hasKeys: ebay.hasKeys, canConnect: ebay.canConnect, connected: ebay.connected, extra: Boolean(ebay.extra), notice: member ? {} : hosted ? { url: noticeUrl(req), token: db.noticeToken } : null },
        shopee: { hasKeys: shopee.hasKeys, canConnect: shopee.canConnect, connected: shopee.connected },
      };
    }
    if (p === '/api/rate' && m === 'POST') {
      const r = await requestJson('Exchange rate', 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=MYR');
      if (!(r.rates?.MYR > 0)) throw new Error('Exchange rate: incomplete response');
      db.settings.usdMyr = r.rates.MYR; db.settings.usdMyrDate = r.date; save();
      return { ok: true };
    }
    const conn = /^\/api\/connect\/(ebay|shopee)$/.exec(p);
    if (conn) {
      const c = conn[1] === 'ebay' ? ebay : shopee;
      if (!c.canConnect) throw new UserError('API keys are incomplete in the .env file.');
      if (m === 'GET') {
        const wrong = c === ebay && runameProblem(cfg('EBAY_RUNAME'), cfg('EBAY_CLIENT_ID'), cfg('EBAY_CLIENT_SECRET')); if (wrong) throw new UserError(wrong);
        const state = crypto.randomBytes(16).toString('hex');
        if (c === ebay) { db.login = { state, until: Date.now() + 30 * 60000, full: url.searchParams.get('basic') !== '1' }; save(); }
        return { url: c.connectUrl(state, c === ebay && db.login.full) };
      }
      let params; let full = false;
      try { params = new URL(str(b.url, 8000)).searchParams; } catch { throw new UserError('Paste the full URL from the address bar.'); }
      if (c === ebay && params.has('state')) { // pautan orang lain tak boleh sambungkan akaun mereka ke app kau
        const ok = db.login && db.login.until > Date.now() && db.login.state === params.get('state'); full = db.login?.full === true;
        delete db.login; save();
        if (!ok) throw new UserError('That eBay login has expired. Press Log in to eBay again.');
      }
      if (c === ebay && !params.get('code')) throw new UserError(`eBay didn't finish the login${params.get('error') ? ` (${str(params.get('error'), 60)})` : ''}. Try again, or use "Log in for listings only" in Settings.`);
      await c.finishConnect(params, full); desk.forget();
      return { ok: true };
    }
    const keys = /^\/api\/keys\/(ebay|affiliate|claude|gemini)$/.exec(p);
    if (keys && m === 'POST') {
      const got = KEYS[keys[1]].map((k) => [k, str(b[k], 500)]).filter(([, v]) => v);
      if (!got.length) throw new UserError('Paste at least one key.');
      if (got.some(([, v]) => /\s/.test(v))) throw new UserError('Keys can\'t contain spaces.');
      const next = Object.fromEntries(got); const wrong = next.EBAY_RUNAME && runameProblem(next.EBAY_RUNAME, next.EBAY_CLIENT_ID || cfg('EBAY_CLIENT_ID'), next.EBAY_CLIENT_SECRET || cfg('EBAY_CLIENT_SECRET'));
      if (wrong) throw new UserError(wrong); // tiada apa disimpan
      Object.assign(db.keys, next); save();
      return { ok: true };
    }
    if (keys && m === 'DELETE') {
      for (const k of KEYS[keys[1]]) delete db.keys[k];
      if (keys[1] === 'ebay') { delete db.tokens.ebay; db.settings.live = false; }
      save(); return { ok: true };
    }
    if (p === '/api/claude/check' && m === 'POST') {
      if (!reader.hasKey) throw new UserError('Save your Claude API key first.');
      return reader.check();
    }
    if (p === '/api/gemini/check' && m === 'POST') {
      if (!photos.hasKey) throw new UserError('Save your Gemini API key first.');
      return photos.check();
    }
    if (p.startsWith('/api/photo-jobs/') && m === 'GET') {
      const job = photos.job(p.slice(16)); if (!job) throw new UserError('That photo edit is gone. Try again.', 404);
      return job;
    }
    if (p === '/api/live' && m === 'POST') {
      if (b.on === true && !ebay.connected && !shopee.connected) throw new UserError('Connect your eBay account first.');
      db.settings.live = b.on === true; save();
      return { ok: true };
    }
    if (p === '/api/ebay/check' && m === 'POST') {
      if (!ebay.hasKeys) throw new UserError('Save your App ID and Cert ID first.');
      return ebay.check();
    }
    if (p === '/api/ebay/setup') {
      if (!ebay.connected) throw new UserError('Connect your eBay account first.');
      if (m === 'GET') return ebay.setup();
      for (const k of ['payment', 'returns', 'fulfillment', 'location']) if (k in b) db.settings.ebay = { ...db.settings.ebay, [k]: str(b[k], 60) };
      save(); return { ok: true };
    }
    if (p === '/api/ebay/location' && m === 'POST') {
      if (!ebay.connected) throw new UserError('Connect your eBay account first.');
      const [city, state, postcode] = [str(b.city, 100), str(b.state, 100), str(b.postcode, 10)];
      if (!city || !state || !/^\d{5}$/.test(postcode)) throw new UserError('Enter the city, state and 5-digit postcode.');
      db.settings.ebay = { ...db.settings.ebay, location: await ebay.addLocation({ name: city, city, state, postcode }) }; save();
      return { ok: true };
    }
    return reports.route(m, p, b) ?? await agent.route(m, p, b) ?? await desk.route(m, p, b) ?? core.route(m, p, b);
  }

  const app = http.createServer(LIMITS, async (req, res) => {
    busy++; res.once('close', () => { busy--; });
    if (hosted) { res.setHeader('X-Robots-Tag', 'noindex, nofollow'); res.setHeader('Strict-Transport-Security', 'max-age=31536000'); }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), display-capture=()');
    res.setHeader('Content-Security-Policy', POLICY);
    const json = (code, body) => { return send(req, res, code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, JSON.stringify(body)); };
    try {
      let url; try { url = new URL(req.url, 'http://x'); decodeURIComponent(url.pathname); } catch { return await json(400, { error: 'That address isn\'t valid.' }); }
      if (busy === 1) store.refresh(); // proses lain (contohnya semasa kemas kini) mungkin dah tulis data baru
      if (hosted && req.headers['x-forwarded-proto'] === 'http') { res.writeHead(308, { Location: `https://${req.headers.host}${req.url}` }); return res.end(); }
      // eBay wajibkan alamat ini sebelum key Production aktif. App tak simpan data pembeli, jadi tiada apa
      // untuk dipadam: notis diterima sahaja, dan kandungannya tak dibaca atau dipercayai.
      if (hosted && !member && url.pathname === NOTICE) {
        if (req.method === 'POST') { await readRaw(req, 100000); res.writeHead(204); res.end(); return; }
        const code = url.searchParams.get('challenge_code');
        if (req.method !== 'GET' || !code || code.length > 500) return await json(400, { error: 'Missing challenge_code.' });
        return await json(200, { challengeResponse: crypto.createHash('sha256').update(code).update(db.noticeToken).update(noticeUrl(req)).digest('hex') });
      }
      // Rakan yang dah log masuk terus ke ruang sendiri. Dari sini, kod dan data pemilik tak disentuh lagi.
      if (people && !['/agent/wake', '/api/login', '/api/setup'].includes(url.pathname)) {
        const own = TEAM.includes(url.pathname) ? people.byTeamKey(req.headers.authorization) : people.from(req);
        if (own) return own.emit('request', req, res);
      }
      // Jadual hosting mengetuk di sini setiap jam. Ia cuma memulakan kerja harian kalau dah tiba masa, dan tak memulangkan apa-apa maklumat.
      const work = tick();
      if (url.pathname === '/agent/wake') { if (req.method !== 'GET') return await json(405, { error: 'Use GET.' }); await Promise.all([work, people?.tick()]); return json(200, { ok: true }); }
      if (hosted && !auth.secret() && !auth.canCreate()) { // di internet, terkunci terus selagi tiada kata laluan atau link
        res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(LOCKED);
      }
      const hostname = (req.headers.host || '').replace(/:\d+$/, '');
      if (!hosted && !auth.secret() && !LOCAL.has(hostname)) return await json(403, { error: 'Set APP_PASSWORD in .env to open the app from outside this PC.' });
      if (req.method === 'GET' && store.isImage(url.pathname)) {
        if (!loggedIn(req, res)) return await json(401, { error: 'Log in first.' });
        const img = store.readImage(url.pathname);
        if (!img) return await json(404, { error: 'Image not found.' });
        res.writeHead(200, { 'Content-Type': img.type, 'Cache-Control': 'private, max-age=31536000, immutable' });
        return res.end(img.data);
      }
      if (url.pathname === '/api/export.csv' && req.method === 'GET') {
        if (!loggedIn(req, res)) return await json(401, { error: 'Log in first.' });
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="price-compare-${nowLocal().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' });
        return res.end(toCsv(db.ledger));
      }
      if (url.pathname === '/api/backup.zip' && req.method === 'GET') { // semua rekod dan gambar akaun ni, tanpa token atau key
        if (!loggedIn(req, res)) return await json(401, { error: 'Log in first.' }); if (packing) return await json(429, { error: 'A download is already running. Let it finish first.' });
        packing = true; try {
          if (auth.secret()) guard.note('copy', req); res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="price-compare-${nowLocal().slice(0, 10)}.zip"`, 'Cache-Control': 'no-store' });
          await pipeline(Readable.from(zip(store.records(() => toCsv(db.ledger)))), res); return;
        } finally { packing = false; }
      }
      if (url.pathname === '/api/state' && req.method === 'GET') { // jawapan yang sama tak dihantar dua kali
        const text = JSON.stringify(await api(req, res, url)); const tag = `"${crypto.createHash('sha1').update(text).digest('hex')}"`; const head = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ETag: tag };
        if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); } return await send(req, res, 200, head, text);
      }
      if (url.pathname.startsWith('/api/')) return await json(200, await api(req, res, url));
      const file = ['GET', 'HEAD'].includes(req.method) && site.find(url.pathname, zips(req));
      if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
      if (req.headers['if-none-match'] === file.tag) { res.writeHead(304, file.headers); return res.end(); }
      res.writeHead(200, file.headers); return res.end(file.body);
    } catch (e) {
      if (res.headersSent) { res.destroy(); return; }
      if (e instanceof UserError) return json(e.status || 400, { error: e.message, ...(e.step && { step: e.step }) });
      if (broken(e)) { if (!req.aborted && !req.destroyed) console.error(`${req.method} ${String(req.url).split('?')[0]}`, e); return json(500, { error: 'Something went wrong on our side. Try again in a moment.' }); }
      return json(502, { error: e.message });
    }
  });
  // Pintu untuk server utama: log masuk, kerja harian, status, dan nama barang untuk semakan Daily AI. Nama tu tak pernah dihantar ke skrin orang lain.
  app.maxHeadersCount = 100;
  app.door = { auth, guard, otp, welcome, loggedIn, tick, goods, holds: reports.holds, stop: () => clearInterval(clock), status: () => { if (!busy) store.refresh(); return { ready: Boolean(auth.secret()), waiting: !auth.secret() && auth.canCreate(), ebay: Boolean(ebay.connected) }; } };
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT) || 4321;
  if (!LOCAL.has(host) && !process.env.APP_PASSWORD) { console.error('HOST is open to the network but APP_PASSWORD is empty. Set it in .env first.'); process.exit(1); }
  const url = `http://localhost:${port}`;
  // mula.bat guna --open: browser dibuka hanya bila server dah sedia, atau dah memang hidup.
  const open = () => { if (process.argv.includes('--open') && process.platform === 'win32') spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).unref(); };
  // Semak port dulu, sebelum data dibuka, supaya dua app tak tulis fail data yang sama.
  const probe = net.createServer();
  probe.on('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.log(`Port ${port} is already in use. If that is Price Compare, it is already running: ${url}`);
    open(); process.exitCode = 1;
  }).listen(port, host, () => probe.close(() => {
    createApp().listen(port, host, () => { console.log(`Price Compare: ${url}\nKeep this window open while you use the app.`); open(); });
  }));
}
