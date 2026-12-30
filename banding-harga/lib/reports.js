// Laporan kajian daripada staff AI. Kunci pasukan hanya boleh MENAMBAH laporan dan membaca barang laku eBay (scout.js):
// tak boleh membaca rekod, mengubah produk atau publish. Hanya hash kunci disimpan, dan kunci ditunjuk sekali sahaja.
import crypto from 'node:crypto';
import { UserError, str } from './core.js';

export const TOPICS = { product: 'Product idea', price: 'Prices', competitor: 'Other sellers', trend: 'Trends', rules: 'eBay rules', other: 'Other' };
export const MAX = 500;
const HOURLY = 60;
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

export function createReports({ db, save }) {
  const all = () => (db.reports ??= []);
  let sent = []; let wrong = [];

  function add(b, source) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new UserError('Send the report as a JSON object.');
    const title = str(b.title, 200).replace(/\s+/g, ' '); const raw = typeof b.body === 'string' ? b.body.replace(/\r\n/g, '\n').trim() : '';
    if (!title) throw new UserError('Give the report a title.');
    if (!raw) throw new UserError('The report is empty.');
    if (raw.length > 30000) throw new UserError('The report is too long. Keep it under 30,000 characters.');
    const links = [];
    for (const x of Array.isArray(b.links) ? b.links.slice(0, 20) : []) { try { const u = new URL(String(x)); if (/^https?:$/.test(u.protocol) && u.href.length <= 1000) links.push(u.href); } catch { /* bukan pautan */ } }
    const by = str(b.by, 60).replace(/\s+/g, ' ') || (source === 'team' ? 'AI staff' : 'You');
    const mark = sha(JSON.stringify([by, title, raw])); const same = all().find((x) => x.mark === mark);
    if (same) return { report: same, repeat: true }; // cubaan semula tak buat salinan kedua
    if (all().length >= MAX) throw new UserError(`There are already ${MAX} reports. Delete some old ones first.`, 409);
    const report = { id: 'RP' + crypto.randomBytes(6).toString('hex').toUpperCase(), at: new Date().toISOString(), by, topic: Object.hasOwn(TOPICS, b.topic) ? b.topic : 'other', title, body: raw, links, source, read: source !== 'team', mark };
    all().push(report); save(); return { report, repeat: false };
  }

  return {
    state: () => ({ total: all().length, unread: all().filter((x) => !x.read).length, topics: TOPICS, key: db.team ? { at: db.team.at, used: db.team.used || null } : null }),

    holds: (header) => { const key = /^Bearer ([\w-]{20,100})$/.exec(header || '')?.[1]; return Boolean(key && db.team) && crypto.timingSafeEqual(Buffer.from(sha(key), 'hex'), Buffer.from(db.team.hash, 'hex')); },
    // Pintu masuk staff AI. Tiada log masuk di sini, jadi kunci disemak dahulu.
    enter(header, ip) {
      const now = Date.now(); wrong = wrong.filter((x) => x.t > now - 15 * 60000);
      const key = /^Bearer ([\w-]{20,100})$/.exec(header || '')?.[1] || '';
      if (!db.team || !crypto.timingSafeEqual(Buffer.from(sha(key), 'hex'), Buffer.from(db.team.hash, 'hex'))) { // key yang betul sentiasa lalu, walaupun ada orang lain yang meneka
        if (wrong.length >= 200 || wrong.filter((x) => x.ip === ip).length >= 20) throw new UserError('Too many attempts. Try again in 15 minutes.', 429);
        wrong.push({ t: now, ip }); throw new UserError('This team key is wrong or was turned off.', 401); }
      sent = sent.filter((t) => t > now - 36e5);
      if (sent.length >= HOURLY) throw new UserError(`Only ${HOURLY} reports an hour. Try again later.`, 429);
    },
    receive(b) {
      const { report, repeat } = add(b, 'team'); sent.push(Date.now());
      if (db.team) { db.team.used = new Date().toISOString(); save(); }
      return { ok: true, id: report.id, repeat };
    },

    route(m, p, b) {
      if (p === '/api/reports' && m === 'GET') return { rows: all().map(({ mark, ...x }) => x).reverse() };
      if (p === '/api/reports' && m === 'POST') return { id: add(b, 'you').report.id };
      if (p === '/api/team/key' && m === 'POST') {
        const key = 'team_' + crypto.randomBytes(32).toString('base64url');
        db.team = { hash: sha(key), at: new Date().toISOString() }; save(); return { key };
      }
      if (p === '/api/team/key' && m === 'DELETE') { db.team = null; save(); return { ok: true }; }
      const id = /^\/api\/reports\/(RP[0-9A-F]{12})$/.exec(p)?.[1]; if (!id) return null;
      const i = all().findIndex((x) => x.id === id); if (i < 0) throw new UserError('That report no longer exists.', 404);
      if (m === 'PATCH') { all()[i].read = b.read === true; save(); return { ok: true }; }
      if (m === 'DELETE') { all().splice(i, 1); save(); return { ok: true }; }
      return null;
    },
  };
}
