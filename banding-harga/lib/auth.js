// Kata laluan app. APP_PASSWORD diutamakan. Kalau tiada, app di internet guna kata laluan yang
// pemilik cipta sendiri melalui link sekali guna. Hanya hash disimpan, dalam folder data.
//   setup.json { hash, until }        hash SHA-256 bagi kod dalam link, dan tarikh luputnya
//   auth.json  { salt, hash, setup }  hash scrypt kata laluan, dan link mana yang menciptanya
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

export const MIN = 12;
const scrypt = promisify(crypto.scrypt);
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);

export function createAuth({ env, dataDir, hosted }) {
  const fromEnv = hosted && (env.APP_PASSWORD || '').length < MIN ? '' : env.APP_PASSWORD || '';
  const read = (name) => { try { return JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8')); } catch { return null; } };
  const own = () => { const a = hosted && !fromEnv ? read('auth.json') : null; return /^[a-f0-9]{128}$/.test(a?.hash) && a.salt ? a : null; };
  const link = () => { const s = hosted && !fromEnv ? read('setup.json') : null; return /^[a-f0-9]{64}$/.test(s?.hash) && Number(s.until) > Date.now() && own()?.setup !== s.hash ? s : null; };
  const write = async (password, setup, still) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = (await scrypt(password, salt, 64)).toString('hex');
    if (!still()) return false; // mungkin dah berubah sementara hash dikira
    const file = path.join(dataDir, 'auth.json'); const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ salt, hash, setup }), { mode: 0o600 });
    fs.renameSync(tmp, file);
    return true;
  };
  return {
    secret: () => fromEnv || own()?.hash || '',
    canCreate: () => Boolean(link()),
    canChange: () => Boolean(own()),
    async check(password) {
      if (fromEnv) return same(sha(password), sha(fromEnv));
      const a = own();
      return Boolean(a) && same(await scrypt(String(password ?? '').slice(0, 200), a.salt, 64), Buffer.from(a.hash, 'hex'));
    },
    validCode: (code) => { const s = link(); return Boolean(s) && same(sha(code), Buffer.from(s.hash, 'hex')); },
    create(code, password) { return write(password, sha(code).toString('hex'), () => this.validCode(code)); },
    // Kata laluan lama disemak dulu. Link yang mencipta kata laluan asal kekal dikira dah diguna.
    async change(current, password) {
      const a = own(); if (!a || !await this.check(current)) return false;
      return write(password, a.setup, () => own()?.hash === a.hash);
    },
  };
}
