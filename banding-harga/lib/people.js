// Akaun berasingan untuk rakan. Setiap orang dapat folder data, kata laluan, sesi dan login eBay sendiri.
// Yang dikongsi hanya API key eBay dan Shopee Affiliate pemilik (dibaca di server, tak pernah dihantar ke skrin).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { goodsOf } from './agent.js';
import { UserError, str } from './core.js';

export const MAX_PEOPLE = 5;
export const SHARED = ['EBAY_CLIENT_ID', 'EBAY_CLIENT_SECRET', 'EBAY_RUNAME', 'EBAY_ENV', 'SHOPEE_AFFILIATE_ID', 'SHOPEE_AFFILIATE_SECRET'];
const ID = /^m[0-9a-f]{12}$/; const DAYS = 7;
const PERSONAL = ['ebay', 'live', 'listingNote', 'theme']; // tetapan pemilik yang tak disalin

export function createPeople({ db, save, dataDir, open, own }) {
  const list = () => (db.people ??= []); const apps = new Map();
  const dir = (id) => { if (!ID.test(id)) throw new Error('Unknown account.'); return path.join(dataDir, 'people', id); };
  const on = (p) => Boolean(p) && !p.off;
  function app(p) { if (!apps.has(p.id)) apps.set(p.id, open(p, dir(p.id))); return apps.get(p.id); }
  const shut = (id) => { apps.get(id)?.door.stop(); apps.delete(id); };
  const find = (id) => list().find((p) => p.id === id) || (() => { throw new UserError('That account no longer exists.', 404); })();
  // Kod penuh ditunjuk sekali sahaja. Hanya hash disimpan.
  function invite(p) {
    const code = crypto.randomBytes(24).toString('base64url');
    fs.writeFileSync(path.join(dir(p.id), 'setup.json'), JSON.stringify({ hash: crypto.createHash('sha256').update(code).digest('hex'), until: Date.now() + DAYS * 864e5 }), { mode: 0o600 });
    return `${p.id}-${code}`;
  }

  return {
    // Siapa yang membuat permintaan ni. Hanya sesi yang sah dan akaun yang hidup dikira.
    from(req) { const id = /(?:^|;\s*)sid=(m[0-9a-f]{12})\./.exec(req.headers.cookie || '')?.[1]; const p = id && list().find((x) => x.id === id); if (!on(p)) return null; const a = app(p); return a.door.loggedIn(req) ? a : null; },
    byUser(name) { const p = list().find((x) => x.user === String(name ?? '').trim().toLowerCase()); return on(p) ? app(p).door : null; },
    byCode(full) { const m = /^(m[0-9a-f]{12})-([\w-]{20,})$/.exec(String(full ?? '')); const p = m && list().find((x) => x.id === m[1]); return on(p) ? { door: app(p).door, code: m[2] } : null; },
    byTeamKey(header) { for (const p of list()) if (on(p) && app(p).door.holds(header)) return app(p); return null; },
    // Barang yang dipegang akaun lain, untuk Daily AI sahaja. id = siapa yang bertanya; tanpa id, pemilik yang bertanya.
    // Akaun yang dimatikan masih dikira, sebab listingnya mungkin masih ada di eBay.
    others(id) {
      const saved = (p) => { try { return { ...goodsOf(JSON.parse(fs.readFileSync(path.join(dir(p.id), 'db.json'), 'utf8'))), waiting: [] }; } catch { return { items: [], waiting: [] }; } };
      return [...(id ? [own()] : []), ...list().filter((p) => p.id !== id).map((p) => (on(p) ? app(p).door.goods() : saved(p)))];
    },
    place: (id) => Math.max(0, list().findIndex((p) => p.id === id)),
    tick: () => Promise.all(list().filter(on).map((p) => app(p).door.tick())),
    state: () => ({ max: MAX_PEOPLE, days: DAYS, rows: list().map((p) => ({ id: p.id, name: p.name, user: p.user, off: Boolean(p.off), ...(on(p) ? app(p).door.status() : {}) })) }),
    route(m, p, b) {
      if (p === '/api/people' && m === 'POST') {
        const name = str(b.name, 40).replace(/\s+/g, ' '); const user = str(b.user, 20).toLowerCase();
        if (!name) throw new UserError('Enter a name.'); if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(user)) throw new UserError('Use 3 to 20 letters or numbers for the username, without spaces.');
        if (user === 'owner' || list().some((x) => x.user === user)) throw new UserError('That username is taken. Choose another one.'); if (list().length >= MAX_PEOPLE) throw new UserError(`You can have up to ${MAX_PEOPLE} team accounts.`, 409);
        const one = { id: 'm' + crypto.randomBytes(6).toString('hex'), name, user, at: new Date().toISOString() }; const d = dir(one.id); fs.mkdirSync(d, { recursive: true, mode: 0o700 });
        const settings = Object.fromEntries(Object.entries(db.settings).filter(([k]) => !PERSONAL.includes(k)));
        fs.writeFileSync(path.join(d, 'db.json'), JSON.stringify({ settings }), { mode: 0o600 }); const code = invite(one); list().push(one); save(); return { code };
      }
      const r = /^\/api\/people\/(m[0-9a-f]{12})(?:\/(link|off|on))?$/.exec(p); if (!r) return null; const one = find(r[1]);
      if (m === 'POST' && r[2] === 'link') { if (one.off) throw new UserError('Turn this account on first.', 409); return { code: invite(one) }; }
      if (m === 'POST' && (r[2] === 'off' || r[2] === 'on')) { one.off = r[2] === 'off'; save(); if (one.off) shut(one.id); return { ok: true }; }
      if (m === 'DELETE' && !r[2]) { // hanya akaun yang dah dimatikan, supaya tak terpadam dengan satu tekanan
        if (!one.off) throw new UserError('Turn this account off before you delete it.', 409);
        shut(one.id); db.people = list().filter((x) => x.id !== one.id); save(); fs.rmSync(dir(one.id), { recursive: true, force: true }); return { ok: true };
      }
      return null;
    },
  };
}
