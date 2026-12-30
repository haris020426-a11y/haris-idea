// Log masuk dua langkah (RFC 6238): kod 6 angka daripada app seperti Google Authenticator, selepas kata laluan.
// otp.json { secret (disulitkan), at, last, codes }. Kalau fail ni ada tapi rosak, ia dikira MASIH hidup: kod diminta, dan hanya link baru yang boleh menutupnya.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UserError } from './core.js';
import { writeSafe } from './store.js';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; const STEP = 30000;
export function base32(buf) { let bits = 0; let v = 0; let out = ''; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += ABC[(v >>> (bits - 5)) & 31]; bits -= 5; } v &= (1 << bits) - 1; } return bits ? out + ABC[(v << (5 - bits)) & 31] : out; }
export function hotp(secret, count) {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(count)); const h = crypto.createHmac('sha1', secret).update(c).digest(); const at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0');
}

export function createOtp({ dir, sessionKey, seal, unseal, now = Date.now }) {
  const file = path.join(dir, 'otp.json'); const mark = (code) => crypto.createHmac('sha256', sessionKey).update(`recovery\n${code}`).digest('hex');
  const on = () => fs.existsSync(file); const read = () => { try { const x = JSON.parse(fs.readFileSync(file, 'utf8')); return { ...x, codes: Array.isArray(x.codes) ? x.codes : [] }; } catch { return { secret: '', codes: [], last: 0 }; } };
  // Kod sekarang, atau satu langkah sebelum dan selepas, sebab jam phone tak semestinya tepat.
  const stepOf = (secret, code, after = 0) => { const t = Math.floor(now() / STEP); for (const n of [t, t - 1, t + 1]) if (n > after && crypto.timingSafeEqual(Buffer.from(hotp(secret, n)), Buffer.from(code))) return n; return 0; };
  const tidy = (code) => String(code ?? '').replace(/[\s-]/g, '').toUpperCase().slice(0, 20);
  return {
    on, state: () => (on() ? { on: true, at: read().at || null, left: read().codes.length } : { on: false }),
    // Rahsia baru belum disimpan sehingga kod pertama betul, supaya tiada siapa terkunci oleh persediaan yang separuh jalan.
    start(user) {
      const secret = crypto.randomBytes(20); const key = base32(secret);
      return { key, link: `otpauth://totp/${encodeURIComponent(`Price Compare:${user}`)}?secret=${key}&issuer=Price%20Compare`, ticket: seal(JSON.stringify({ s: secret.toString('hex'), until: now() + 15 * 60000 })) };
    },
    finish(ticket, code) {
      let t = null; try { t = JSON.parse(unseal(ticket)); } catch { /* bukan tiket kita */ } if (!t?.s || !(t.until > now())) throw new UserError('That setup expired. Start again.', 410);
      const c = tidy(code); const step = /^\d{6}$/.test(c) ? stepOf(Buffer.from(t.s, 'hex'), c) : 0; if (!step) throw new UserError('That code doesn\'t match. Check the clock on your phone is set automatically, then enter the newest code.');
      const codes = Array.from({ length: 8 }, () => base32(crypto.randomBytes(10)).slice(0, 12)); writeSafe(file, JSON.stringify({ secret: seal(t.s), at: new Date(now()).toISOString(), last: step, codes: codes.map(mark) }), true);
      return codes.map((x) => x.replace(/(.{4})(?=.)/g, '$1-'));
    },
    // Setiap kod sekali guna sahaja, termasuk kod daripada app.
    check(code) {
      const d = read(); const c = tidy(code);
      if (/^\d{6}$/.test(c)) { const s = d.secret && unseal(d.secret); const step = s ? stepOf(Buffer.from(s, 'hex'), c, d.last || 0) : 0; if (!step) return null; writeSafe(file, JSON.stringify({ ...d, last: step }), true); return 'app'; }
      const i = d.codes.indexOf(mark(c)); if (i < 0) return null; writeSafe(file, JSON.stringify({ ...d, codes: d.codes.filter((_, n) => n !== i) }), true); return 'recovery';
    },
    off: () => fs.rmSync(file, { force: true }),
  };
}
