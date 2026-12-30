// Siapa yang sedang log masuk, dari peranti mana, dan had cubaan kata laluan.
//   access.json { sessions, known, dead, tries, events, bad }
// Setiap log masuk dapat token rawak sendiri. Hanya hash token disimpan, jadi isi fail ni tak boleh dipakai untuk masuk.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UserError } from './core.js';
import { writeSafe } from './store.js';

const DAY = 864e5; const WINDOW = 15 * 60000;
const IDLE = 30 * DAY; const LIFE = 180 * DAY; const KNOWN = 365 * DAY; const MAX = 20;
const OLD_ENDS = Date.UTC(2027, 1, 5); // kuki gaya lama hidup paling lama 30 hari, jadi selepas tarikh ni tiada lagi yang sah
const LIMIT = { device: 10, deviceDay: 60, address: 10, area: 40, all: 200, allDay: 1000, codeDay: 20 };
const ID = '(?:(m[0-9a-f]{12})\\.)?'; const TOKEN = new RegExp(`^${ID}([\\w-]{43})$`); const OLD = new RegExp(`^${ID}(\\d{13})\\.([a-f0-9]{64})$`);

export function cookies(req) { const out = {}; for (const part of (req.headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] ??= part.slice(i + 1).trim(); } return out; }
const ticket = (req) => { const c = cookies(req); return c['__Host-sid'] ?? c.sid ?? ''; };
export const memberOf = (req) => /^(m[0-9a-f]{12})\./.exec(ticket(req))?.[1] || null;

// Nama peranti yang manusia faham. Teks asal daripada browser tak disimpan.
export function deviceName(ua = '') {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Macintosh|Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const app = /Claude\//.test(ua) ? 'Claude app' : /Edg(?:A|iOS)?\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return app && os ? `${app} on ${os}` : app || os || 'Unknown device';
}
// Alamat ditunjuk separuh sahaja, cukup untuk kenal rangkaian sendiri.
export function maskNet(ip = '') { const v4 = /(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(ip); if (v4) return `${v4[1]}.${v4[2]}.x.x`; const v6 = ip.split(':'); return v6.length > 2 && v6[0] ? `${v6[0]}:${v6[1] || '0'}:…` : ''; }

// Kumpulan alamat untuk had cubaan. Satu talian IPv6 dapat berbilion alamat, jadi 4 kumpulan pertama dikira sebagai satu rumah.
export function netOf(ip = '') {
  const v4 = /((?:\d{1,3}\.){3})\d{1,3}$/.exec(ip); if (v4) return { home: v4[0], area: v4[1] }; if (!ip.includes(':')) return { home: ip, area: ip };
  const [left, right] = ip.toLowerCase().split('::'); const l = left ? left.split(':') : []; const r = right ? right.split(':') : []; const all = right === undefined ? l : [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r]; const first = (n) => all.slice(0, n).map((x) => parseInt(x, 16).toString(16)).join(':');
  return { home: first(4), area: first(3) };
}

export function createGuard({ dir, sessionKey, secret, hosted, member = null, now = Date.now }) {
  const file = path.join(dir, 'access.json'); const mac = (what, text) => crypto.createHmac('sha256', sessionKey).update(`${what}\n${text}`).digest();
  const mark = (what, text) => mac(what, text).toString('hex'); const base = () => mark('password', secret());
  const stamp = () => { const s = fs.statSync(file, { throwIfNoEntry: false }); return s ? `${s.ino}:${s.size}:${s.mtimeMs}` : ''; };
  let data = null; let seen = '';
  function pull() {
    const at = stamp(); if (data && at === seen) return data; let raw = {}; try { raw = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { if (data && at) return data; /* sedang ditulis: guna yang ada */ }
    const list = (k) => (Array.isArray(raw[k]) ? raw[k] : []); data = { ...raw, sessions: list('sessions'), known: list('known'), dead: list('dead'), tries: list('tries'), events: list('events'), bad: raw.bad && typeof raw.bad === 'object' ? raw.bad : {} }; seen = at; return data;
  }
  function push() { writeSafe(file, JSON.stringify(data)); seen = stamp(); }
  const quietly = (f) => { try { f(); } catch (e) { console.error('Access record not saved:', e.message); } };

  // ---------- Alamat ----------
  // Pelawat boleh menulis apa saja di depan X-Forwarded-For. Yang paling kanan ditulis oleh pelayan hosting, dan itulah alamat sebenar.
  function address(req) { const chain = hosted ? String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean) : []; const ip = chain.at(-1) || req.socket?.remoteAddress || ''; return { ip, ...netOf(ip) }; }
  const about = (req) => ({ u: deviceName(req.headers['user-agent']), n: maskNet(address(req).ip) });
  const day = () => new Date(now() + 8 * 36e5).toISOString().slice(0, 10);
  function note(what, req, extra) { const d = pull(); d.events.push({ t: now(), w: what, ...about(req), ...extra }); d.events = d.events.slice(-60); }

  // ---------- Kuki ----------
  const secure = (req) => hosted || req.headers['x-forwarded-proto'] === 'https';
  const put = (req, res, name, value, days) => res.appendHeader('Set-Cookie', `${secure(req) ? '__Host-' : ''}${name}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.round(days * 86400)}${secure(req) ? '; Secure' : ''}`);

  // ---------- Peranti yang pernah masuk ----------
  const deviceOf = (req) => { const v = cookies(req)[secure(req) ? '__Host-dev' : 'dev']; if (!/^[\w-]{43}$/.test(v || '')) return null; const h = mark('device', v); return pull().known.find((k) => k.h === h && now() - k.t < KNOWN) || null; };
  function trust(req, res) {
    const d = pull(); const old = deviceOf(req); if (old) { if (now() - old.t > DAY) { old.t = now(); quietly(push); } return; }
    const token = crypto.randomBytes(32).toString('base64url'); d.known = [...d.known.filter((k) => now() - k.t < KNOWN), { h: mark('device', token), t: now() }].slice(-60); push(); put(req, res, 'dev', token, 365);
  }

  // ---------- Had cubaan ----------
  // Dikira sebelum kata laluan disemak, supaya cubaan serentak pun terhad. Peranti yang pernah masuk ada kiraan sendiri,
  // jadi orang yang menyerang dari luar tak boleh mengunci pemilik daripada akaunnya.
  function knock(req, kind = 'password') {
    const d = pull(); const t = now(); d.tries = d.tries.filter((x) => x.t > t - DAY && x.t <= t).slice(-1500); const at = address(req); const dev = deviceOf(req)?.h.slice(0, 16);
    const mine = d.tries.filter((x) => x.k === kind); const recent = mine.filter((x) => x.t > t - WINDOW); const count = (list, f) => list.reduce((n, x) => n + (f(x) ? 1 : 0), 0);
    const one = { t, k: kind, i: crypto.randomBytes(6).toString('hex'), ...(dev ? { d: dev } : { a: mark('address', at.home).slice(0, 16), n: mark('area', at.area).slice(0, 16) }) };
    const full = dev ? count(recent, (x) => x.d === dev) >= LIMIT.device || count(mine, (x) => x.d === dev) >= LIMIT.deviceDay
      : count(recent, (x) => x.a === one.a) >= LIMIT.address || count(recent, (x) => x.n === one.n) >= LIMIT.area || count(recent, (x) => !x.d) >= LIMIT.all || count(mine, (x) => !x.d) >= (kind === 'code' ? LIMIT.codeDay : LIMIT.allDay);
    if (full) throw new UserError('Too many attempts. Try again in 15 minutes.', 429);
    d.tries.push(one); push(); return () => { const x = pull(); x.tries = x.tries.filter((y) => y.i !== one.i); quietly(push); };
  }
  function failed(req) { const d = pull(); const k = day(); d.bad[k] = (d.bad[k] || 0) + 1; for (const x of Object.keys(d.bad).sort().slice(0, -30)) delete d.bad[x]; d.lastBad = { t: now(), ...about(req) }; quietly(push); }

  // ---------- Sesi ----------
  const alive = (s) => s.b === base() && now() - s.t < LIFE && now() - s.s < IDLE;
  function add(req, token, extra) {
    const d = pull(); const s = { id: crypto.randomBytes(6).toString('hex'), h: mark('session', token), b: base(), t: now(), s: now(), ...about(req), ...extra };
    d.sessions = [...d.sessions.filter(alive), s].sort((a, b) => a.s - b.s).slice(-MAX); return s;
  }
  const give = (req, res, token) => put(req, res, 'sid', `${member ? `${member}.` : ''}${token}`, LIFE / DAY);
  // Kuki gaya lama (sebelum setiap peranti ada token sendiri) ditukar senyap-senyap, supaya tiada siapa perlu log masuk semula.
  function fromOld(req, res) {
    const v = cookies(req).sid; const m = OLD.exec(v || ''); if (!m || (m[1] || null) !== member) return null; const d = pull(); const old = mark('old', v);
    if (d.noOld || d.dead.includes(old) || !(Number(m[2]) > now()) || Number(m[2]) > OLD_ENDS || !secret()) return null;
    const sig = crypto.createHmac('sha256', sessionKey).update(`${m[2]}\n${secret()}`).digest(); if (!crypto.timingSafeEqual(Buffer.from(m[3], 'hex'), sig)) return null;
    const token = mac('upgrade', v).toString('base64url'); let s = d.sessions.find((x) => x.h === mark('session', token) && alive(x)); if (!s) { s = add(req, token, { old }); push(); }
    if (res) { give(req, res, token); if (!member) trust(req, res); } return s;
  }
  function open(req, res) {
    const c = cookies(req); const v = c['__Host-sid'] ?? (hosted ? '' : c.sid) ?? ''; const m = TOKEN.exec(v); if (!m) return v && c['__Host-sid'] ? null : fromOld(req, res);
    if ((m[1] || null) !== member) return null; const h = mark('session', m[2]); const s = pull().sessions.find((x) => x.h === h); if (!s || !alive(s)) return null;
    if (now() - s.s > 5 * 60000) { s.s = now(); Object.assign(s, about(req)); quietly(push); } return s;
  }
  const end = (d, gone) => { d.dead = [...d.dead, ...gone.map((s) => s.old).filter(Boolean)].slice(-200); d.sessions = d.sessions.filter((s) => !gone.includes(s)); };

  return {
    open, knock, failed, trust, note: (what, req, extra) => { note(what, req, extra); quietly(push); }, knows: (req) => Boolean(deviceOf(req)), address,
    enter(req, res, { fresh = false, how = 'in' } = {}) { const token = crypto.randomBytes(32).toString('base64url'); const was = open(req); if (was) end(pull(), [was]); /* peranti yang sama tak disenaraikan dua kali */ add(req, token, fresh ? { fresh: true } : {}); note(how, req, fresh ? { new: true } : {}); push(); give(req, res, token); },
    leave(req, res) {
      const d = pull(); const s = open(req); if (s) { end(d, [s]); note('out', req); } const v = cookies(req).sid; if (OLD.test(v || '')) d.dead = [...d.dead, mark('old', v)].slice(-200); push();
      put(req, res, 'sid', '', 0); res.appendHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    },
    // Keluarkan satu peranti, atau semua kecuali yang sedang dipakai.
    drop(req, id) {
      const d = pull(); const here = open(req); const gone = d.sessions.filter((s) => (id ? s.id === id : s.id !== here?.id)); if (id && !gone.length) throw new UserError('That device is already logged out.', 404);
      end(d, gone); if (!id) d.noOld = true; note(id ? 'drop' : 'others', req); push(); return gone.filter(alive).length;
    },
    mine() { const d = pull(); for (const s of d.sessions) delete s.fresh; push(); }, // "ya, itu aku"
    news(req) { const here = open(req); return pull().sessions.filter((s) => s.fresh && alive(s) && s.id !== here?.id && now() - s.t < 14 * DAY).length; },
    view(req) {
      const d = pull(); const here = open(req); const iso = (t) => new Date(t).toISOString();
      return {
        devices: d.sessions.filter(alive).sort((a, b) => b.s - a.s).map((s) => ({ id: s.id, name: s.u, net: s.n, at: iso(s.t), seen: iso(s.s), here: s.id === here?.id, fresh: Boolean(s.fresh) })),
        events: d.events.slice(-12).reverse().map((e) => ({ at: iso(e.t), what: e.w, name: e.u, net: e.n, fresh: Boolean(e.new) })),
        failed: { today: d.bad[day()] || 0, month: Object.values(d.bad).reduce((a, b) => a + b, 0), last: d.lastBad ? { at: iso(d.lastBad.t), name: d.lastBad.u, net: d.lastBad.n } : null },
      };
    },
  };
}
