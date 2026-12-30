// Sulitkan rahsia (token eBay, key API, kunci dua langkah) sebelum ditulis ke cakera, supaya salinan fail rekod atau backup sahaja tak cukup untuk masuk ke akaun eBay.
import crypto from 'node:crypto';

export function createSeal(sessionKey) {
  const key = Buffer.from(crypto.hkdfSync('sha256', Buffer.from(sessionKey, 'hex'), Buffer.alloc(0), 'price-compare vault v1', 32));
  return {
    seal(text) { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const body = Buffer.concat([c.update(String(text), 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url'); },
    // null = tak boleh dibuka: kunci lain, atau isinya diusik.
    unseal(sealed) {
      try { const b = Buffer.from(String(sealed), 'base64url'); const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12), { authTagLength: 16 }); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); } catch { return null; }
    },
  };
}
