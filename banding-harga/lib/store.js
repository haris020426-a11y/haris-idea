import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { DEFAULT_SETTINGS } from './pricing.js';
import { createSeal } from './seal.js';

const IMAGE = /^\/api\/images\/(IMG[0-9A-F]{24}\.(jpg|png|webp))$/;
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export function imageType(buf) {
  if (buf.length > 12) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
    if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  }
  return null;
}

const DAILY = 14; const MONTHLY = 12; const HOUR = 36e5; // backup: 14 hari terakhir, dan yang pertama bagi setiap bulan selama setahun
const HIDE = ['tokens', 'keys', 'vault', 'login', 'noticeToken', 'team', 'people']; // tak pernah masuk ke salinan yang dimuat turun
const today = () => new Date(Date.now() + 8 * HOUR).toISOString().slice(0, 10);
const isRecord = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const isDb = (x) => isRecord(x) && ['items', 'ledger'].every((k) => x[k] === undefined || Array.isArray(x[k])) && ['settings', 'tokens', 'keys'].every((k) => x[k] === undefined || isRecord(x[k]));
const parse = (text) => { try { const x = JSON.parse(text); return isDb(x) ? x : null; } catch { return null; } };

// Tulis penuh dulu, baru ganti, supaya data tak rosak separuh jalan. Hanya akaun hosting ni boleh membacanya.
// Di Windows, antivirus boleh kunci fail sekejap, jadi cuba lagi sampai kira-kira setengah saat.
export function writeSafe(file, data, sure = false) {
  const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, data, { mode: 0o600, flush: sure });
  for (let n = 0; ; n++) {
    try { fs.renameSync(tmp, file); return; } catch (e) { if (n >= 10 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); }
  }
}
// Kunci rawak pelayan ni. Yang kosong atau separuh siap diganti, sebab kunci kosong boleh diteka.
function serverKey(dir) {
  const file = path.join(dir, 'session.key'); const good = (k) => /^[0-9a-f]{64}$/.test(k);
  try { fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  let key = fs.readFileSync(file, 'utf8').trim(); if (!good(key)) { key = crypto.randomBytes(32).toString('hex'); writeSafe(file, key, true); } return key;
}

export function openStore(dir) {
  const imageDir = path.join(dir, 'images'); const safeDir = path.join(dir, 'backups');
  for (const d of [imageDir, safeDir]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(dir, 0o700); } catch { /* sesetengah sistem fail tak menyokongnya */ }
  const file = path.join(dir, 'db.json'); const sessionKey = serverKey(dir); const { seal, unseal } = createSeal(sessionKey);
  const stamp = () => { const s = fs.statSync(file, { throwIfNoEntry: false }); return s ? `${s.ino}:${s.size}:${s.mtimeMs}` : ''; };
  let seen = '';

  // ---------- Backup ----------
  const kept = () => fs.readdirSync(safeDir).filter((n) => /^db-\d{4}-\d\d-\d\d\.json\.gz$/.test(n)).sort().reverse(); // terbaru dahulu
  const unzip = (n) => { try { return parse(gunzipSync(fs.readFileSync(path.join(safeDir, n)), { maxOutputLength: 5e8 }).toString('utf8')); } catch { return null; } };
  let backedAt = 0;
  // Salinan hari ini dikemas kini paling kerap sejam sekali. Kegagalan backup tak boleh menghalang rekod disimpan.
  function backup(text) {
    if (Date.now() - backedAt < HOUR) return; backedAt = Date.now();
    try {
      const to = path.join(safeDir, `db-${today()}.json.gz`); const was = fs.statSync(to, { throwIfNoEntry: false }); if (was && Date.now() - was.mtimeMs < HOUR) return;
      writeSafe(to, gzipSync(text), true); const all = kept(); const first = new Set(all.toReversed().filter((n, i, a) => !i || a[i - 1].slice(3, 10) !== n.slice(3, 10)).slice(-MONTHLY));
      all.forEach((n, i) => { if (i >= DAILY && !first.has(n)) fs.rmSync(path.join(safeDir, n), { force: true }); });
    } catch (e) { console.error('Backup failed:', e.message); }
  }
  // Proses lain menulis sejak kali terakhir kita baca (contohnya masa app dikemas kini). Simpan versi tu dulu sebelum ditulis ganti.
  function keepClash() {
    try { fs.writeFileSync(path.join(safeDir, `clash-${Date.now()}.json.gz`), gzipSync(fs.readFileSync(file)), { mode: 0o600 }); for (const n of fs.readdirSync(safeDir).filter((x) => x.startsWith('clash-')).sort().slice(0, -5)) fs.rmSync(path.join(safeDir, n), { force: true }); } catch { /* salinan tambahan sahaja */ }
  }

  // ---------- Baca ----------
  // Token dan key duduk dalam "vault". Yang masih terbuka (ditulis versi lama) diguna terus dan disulitkan pada simpanan seterusnya.
  function shape(raw) {
    const { vault, ...rest } = raw; let hid = {}; if (vault) { const text = unseal(vault); hid = (text && JSON.parse(text)) || {}; }
    return { items: [], ledger: [], ...rest, tokens: { ...hid.tokens, ...rest.tokens }, keys: { ...hid.keys, ...rest.keys }, settings: { ...DEFAULT_SETTINGS, ...rest.settings } };
  }
  function load() {
    let text = null; try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const got = text === null ? null : parse(text); if (got) return got;
    const all = kept(); if (text === null && !all.length) return {}; // app baru
    // Fail rosak atau hilang: simpan yang rosak ke tepi, kemudian guna backup terbaru yang masih elok.
    if (text !== null) fs.renameSync(file, path.join(dir, `db.broken-${Date.now()}.json`));
    for (const n of all) { const x = unzip(n); if (x) return { ...x, rescued: { at: new Date().toISOString(), from: n.slice(3, 13) } }; }
    return { rescued: { at: new Date().toISOString(), from: null } };
  }
  const db = shape(load());

  // ---------- Simpan ----------
  let last = { text: '', out: undefined };
  const save = () => {
    const secret = Object.keys(db.tokens).length || Object.keys(db.keys).length ? JSON.stringify({ tokens: db.tokens, keys: db.keys }) : '';
    if (secret !== last.text) last = { text: secret, out: secret ? seal(secret) : undefined };
    const text = JSON.stringify({ ...db, tokens: {}, keys: {}, vault: last.out });
    if (seen && stamp() !== seen) keepClash();
    writeSafe(file, text); seen = stamp(); backup(text);
  };
  for (const it of db.items) {
    // Produk daripada versi lama.
    it.decision ??= it.status === 'draft' ? null : 'proceed';
    it.packedKg ??= null;
    it.facts ??= { features: [], box: [] };
    it.listing.aspects ??= it.listing.brand ? { Brand: it.listing.brand } : {};
    delete it.listing.brand;
    it.ebayResults = it.ebayResults.map((r, i) => ({ id: `E${i}`, demo: it.ebaySource === 'demo' || undefined, ...r }));
    if (!it.shopeeOffers) {
      it.shopeeOffers = it.shopeePrice > 0 ? [{ id: 'S0', title: it.name, url: it.shopeeUrl || null, priceRm: it.shopeePrice, manual: true }] : [];
      it.shopeeUsed = it.shopeeOffers[0]?.id || null;
    }
    // App tertutup masa tengah publish: kita tak tahu sama ada listing dah naik.
    if (it.status === 'publishing' && it.leaving) { it.status = 'published'; it.leaving = false; } // tertutup masa menurunkan listing: tekan semula, eBay beritahu keadaan sebenar
    else if (it.status === 'publishing') {
      it.status = 'failed';
      it.error = 'The app closed while publishing. Check Seller Center or Seller Hub to see whether the listing went live before trying again.';
    }
  }
  save();

  let used = null; // jumlah saiz gambar, dikira sekali kemudian ditambah tolak
  const usage = () => (used ??= fs.readdirSync(imageDir).reduce((n, x) => n + (fs.statSync(path.join(imageDir, x), { throwIfNoEntry: false })?.size || 0), 0));
  return {
    db, save, sessionKey, seal, unseal, dir,
    // Ambil apa yang proses lain dah tulis. Kalau fail tak boleh dibaca sekarang, teruskan dengan yang ada dalam memori dan cuba lagi nanti.
    refresh() {
      const now = stamp(); if (now === seen) return; let raw = null; try { raw = parse(fs.readFileSync(file, 'utf8')); } catch { /* sedang ditulis atau dikunci */ } if (!raw) return;
      const next = shape(raw); for (const k of Object.keys(db)) if (!Object.hasOwn(next, k)) delete db[k]; Object.assign(db, next); seen = now;
    },
    backups: () => { const all = kept(); const newest = all[0] && fs.statSync(path.join(safeDir, all[0]), { throwIfNoEntry: false }); return { count: all.length, last: newest ? new Date(newest.mtimeMs).toISOString() : null, oldest: all.at(-1)?.slice(3, 13) || null, rescued: db.rescued || null }; },
    // Semua rekod untuk dimuat turun oleh pemiliknya, tanpa token, key atau kata laluan.
    *records(csv) {
      yield { name: 'records.json', read: () => Buffer.from(JSON.stringify(Object.fromEntries(Object.entries(db).filter(([k]) => !HIDE.includes(k))), null, 1)) }; yield { name: 'money.csv', read: () => Buffer.from(csv()) };
      for (const n of fs.readdirSync(imageDir)) { const f = path.join(imageDir, n); const s = IMAGE.test(`/api/images/${n}`) && fs.statSync(f, { throwIfNoEntry: false }); if (s) yield { name: `photos/${n}`, at: s.mtimeMs, read: () => { try { return fs.readFileSync(f); } catch { return null; } } }; }
    },
    usage,
    isImage: (url) => IMAGE.test(url),
    saveImage(buf) {
      const ext = imageType(buf);
      if (!ext) return null;
      const name = `IMG${crypto.randomBytes(12).toString('hex').toUpperCase()}.${ext}`; usage();
      fs.writeFileSync(path.join(imageDir, name), buf, { mode: 0o600 }); used += buf.length;
      return `/api/images/${name}`;
    },
    readImage(url) {
      const m = IMAGE.exec(url); const f = m && path.join(imageDir, m[1]);
      return f && fs.existsSync(f) ? { data: fs.readFileSync(f), type: MIME[m[2]], name: m[1] } : null;
    },
    dropImages(urls) { for (const u of urls) { const m = IMAGE.exec(u); if (m) fs.rmSync(path.join(imageDir, m[1]), { force: true }); } used = null; },
  };
}
