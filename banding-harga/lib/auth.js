// Kata laluan app. APP_PASSWORD diutamakan. Kalau tiada, app di internet guna kata laluan yang
// pemilik cipta sendiri melalui link sekali guna. Hanya hash disimpan, dalam folder data.
//   setup.json { hash, until }               hash SHA-256 bagi kod dalam link, dan tarikh luputnya
//   auth.json  { salt, hash, N, r, p, stamp, setup }  hash scrypt kata laluan, dan link mana yang menciptanya
// stamp = tanda kata laluan ini. Ia kekal walaupun hash dikira semula dengan kiraan yang lebih berat, supaya peranti yang dah masuk tak terkeluar.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { UserError } from './core.js';
import { writeSafe } from './store.js';

export const MIN = 12;
const STRONG = { N: 2 ** 15, r: 8, p: 3 }; const OLD = { N: 2 ** 14, r: 8, p: 1 }; // OWASP: 32 MB dan tiga pusingan bagi setiap tekaan
const scrypt = promisify(crypto.scrypt);
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);

// Kiraan ni sengaja berat, jadi dua sahaja serentak. Serbuan log masuk tak boleh melumpuhkan app.
let running = 0; const line = [];
async function derive(password, salt, { N, r, p }) {
  if (running >= 2) { if (line.length >= 20) throw new UserError('The app is busy. Try again in a moment.', 503); await new Promise((go) => line.push(go)); } else running++;
  try { return await scrypt(String(password ?? '').slice(0, 200), salt, 64, { N, r, p, maxmem: 256 * N * r }); } finally { const next = line.shift(); if (next) next(); else running--; }
}

const COMMON = /(?:pass ?word|kata ?laluan|qwerty|asdfgh|abc ?123|letmein|admin|welcome|iloveyou|price ?compare|saurus|hagormy|(\d)\1{4,})/gi;
// Kenapa kata laluan ni mudah diteka. null = boleh dipakai.
export function weak(password) {
  const pw = typeof password === 'string' ? password : ''; if (pw.length < MIN || pw.length > 200) return `Use a password with at least ${MIN} characters.`;
  if (new Set(pw.toLowerCase()).size < 5) return 'That password repeats the same few characters. Mix in more.';
  const rest = pw.replace(COMMON, '').replace(/0?1234\d*|9876\d*/g, ''); return rest.length < 6 ? 'That password is one of the first people guess. Add a few words only you would think of.' : null;
}

export function createAuth({ env, dataDir, hosted }) {
  const fromEnv = hosted && (env.APP_PASSWORD || '').length < MIN ? '' : env.APP_PASSWORD || '';
  const read = (name) => { try { return JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8')); } catch { return null; } };
  const own = () => { const a = hosted && !fromEnv ? read('auth.json') : null; return /^[a-f0-9]{128}$/.test(a?.hash) && a.salt ? a : null; };
  const link = () => { const s = hosted && !fromEnv ? read('setup.json') : null; return /^[a-f0-9]{64}$/.test(s?.hash) && Number(s.until) > Date.now() && own()?.setup !== s.hash ? s : null; };
  const cost = (a) => (a.N ? { N: a.N, r: a.r, p: a.p } : OLD);
  const write = async (password, setup, still, stamp) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = (await derive(password, salt, STRONG)).toString('hex');
    if (!still()) return false; // mungkin dah berubah sementara hash dikira
    writeSafe(path.join(dataDir, 'auth.json'), JSON.stringify({ salt, hash, ...STRONG, stamp: stamp || crypto.randomBytes(32).toString('hex'), setup }), true);
    return true;
  };
  return {
    // Tanda kata laluan semasa: berubah hanya bila kata laluan ditukar.
    secret: () => { if (fromEnv) return fromEnv; const a = own(); return a?.stamp || a?.hash || ''; },
    canCreate: () => Boolean(link()),
    canChange: () => Boolean(own()),
    async check(password) {
      if (fromEnv) return same(sha(password), sha(fromEnv));
      const a = own(); if (!a) { await derive(password, 'tiada', STRONG); return false; } // akaun yang tiada pun ambil masa yang sama
      const right = same(await derive(password, a.salt, cost(a)), Buffer.from(a.hash, 'hex'));
      if (right && cost(a).p < STRONG.p) await write(password, a.setup, () => own()?.hash === a.hash, a.stamp || a.hash).catch(() => {}); // hash lama dikuatkan senyap-senyap
      return right;
    },
    validCode: (code) => { const s = link(); return Boolean(s) && same(sha(code), Buffer.from(s.hash, 'hex')); },
    create(code, password) { return write(password, sha(code).toString('hex'), () => this.validCode(code)); },
    // Kata laluan lama disemak dulu. Link yang mencipta kata laluan asal kekal dikira dah diguna.
    async change(current, password) {
      if (!own() || !await this.check(current)) return false; const a = own();
      return write(password, a.setup, () => own()?.hash === a.hash);
    },
  };
}
