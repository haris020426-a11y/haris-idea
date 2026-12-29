import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS } from './pricing.js';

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

export function openStore(dir) {
  const imageDir = path.join(dir, 'images');
  fs.mkdirSync(imageDir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, 'db.json');
  const read = () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {});
  const stamp = () => { const s = fs.statSync(file, { throwIfNoEntry: false }); return s ? `${s.ino}:${s.size}:${s.mtimeMs}` : ''; };
  let seen = '';
  const raw = read();
  const db = { items: [], ledger: [], tokens: {}, keys: {}, ...raw, settings: { ...DEFAULT_SETTINGS, ...raw.settings } };
  const save = () => {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    // Tulis penuh dulu, baru ganti, supaya data tak rosak separuh jalan.
    // Di Windows, antivirus boleh kunci fail sekejap, jadi cuba lagi sampai kira-kira setengah saat.
    for (let n = 0; ; n++) {
      try { fs.renameSync(tmp, file); break; } catch (e) { if (n >= 10 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); }
    }
    seen = stamp();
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
  const keyFile = path.join(dir, 'session.key');
  try { fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  return {
    db, save, sessionKey: fs.readFileSync(keyFile, 'utf8'),
    refresh() { if (stamp() === seen) return; const now = stamp(); Object.assign(db, read()); seen = now; },
    isImage: (url) => IMAGE.test(url),
    saveImage(buf) {
      const ext = imageType(buf);
      if (!ext) return null;
      const name = `IMG${crypto.randomBytes(12).toString('hex').toUpperCase()}.${ext}`;
      fs.writeFileSync(path.join(imageDir, name), buf);
      return `/api/images/${name}`;
    },
    readImage(url) {
      const m = IMAGE.exec(url); const f = m && path.join(imageDir, m[1]);
      return f && fs.existsSync(f) ? { data: fs.readFileSync(f), type: MIME[m[2]], name: m[1] } : null;
    },
    dropImages(urls) { for (const u of urls) { const m = IMAGE.exec(u); if (m) fs.rmSync(path.join(imageDir, m[1]), { force: true }); } },
  };
}
