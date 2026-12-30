// Barang laku dari Malaysia untuk staff AI. Baca sahaja: data awam eBay, tanpa rekod, kos, untung, order atau pembeli.
// eBay cuma beri jumlah terjual sejak listing dibuat. Jadi app ingat kiraan setiap semakan, dan bezanya ialah jualan yang baru.
import { UserError, str } from './core.js';
import { CATS, rankActive } from './sold.js';

export const DAILY = 12; // setiap carian guna sampai 41 panggilan eBay, dan had harian eBay dikongsi dengan Daily AI
const HOUR = 36e5; const DAY = 864e5; const KEEP = 3000;
const PST = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles', dateStyle: 'short' }); // had eBay bermula semula ikut waktu ini

export function createScout({ db, save, ebay, now = Date.now }) {
  const cache = new Map();
  const used = () => (db.scout?.day === PST.format(now()) ? db.scout.n : 0);

  // first = kiraan paling awal dalam 30 hari, last = semakan sebelum ini. Semakan yang rapat (bawah 20 jam) tak menggerakkan last.
  function note(rows) {
    const t = now(); const seen = (db.scoutSeen ??= {}); const out = new Map();
    for (const r of rows) {
      const s = seen[r.id];
      if (!s || r.sold < s.last[1]) { seen[r.id] = { first: [t, r.sold], last: [t, r.sold], at: t }; continue; } // baru dilihat, atau kiraan eBay diset semula
      const gap = ([at, n]) => ({ since: new Date(at).toISOString(), sold: r.sold - n });
      if (t - s.first[0] > 30 * DAY) s.first = s.last;
      out.set(r.id, { lastCheck: gap(s.last), firstCheck: gap(s.first) });
      if (t - s.last[0] >= 20 * HOUR) s.last = [t, r.sold];
      s.at = t;
    }
    const ids = Object.keys(seen); if (ids.length > KEEP) for (const id of ids.sort((a, b) => seen[a].at - seen[b].at).slice(0, ids.length - KEEP)) delete seen[id];
    return out;
  }

  return {
    async find(params) {
      const q = str(params.get('q'), 100).replace(/\s+/g, ' '); const id = str(params.get('category'), 10); const cat = CATS.find((c) => String(c.id) === id);
      const page = Number(params.get('page') || 0);
      const categories = CATS.map(({ id: n, name }) => ({ id: n, name }));
      if (id && !cat) throw new UserError('Choose a category from the list.');
      if (!Number.isInteger(page) || page < 0 || page > 4) throw new UserError('Use a page from 0 to 4.');
      if (!q && !cat) return { categories, searchesLeft: DAILY - used() }; // senarai kategori sahaja, tiada panggilan eBay
      if (!ebay.hasKeys) throw new UserError('Add the eBay keys in Settings first.', 409);
      const key = `${id}|${q.toLowerCase()}|${page}`; const old = cache.get(key);
      if (old && now() - old.t < HOUR) return { ...old.body, searchesLeft: DAILY - used() };
      if (used() >= DAILY) throw new UserError(`Only ${DAILY} searches a day. They start again tomorrow afternoon, Malaysia time.`, 429);
      db.scout = { day: PST.format(now()), n: used() + 1 }; save();
      const r = await ebay.fromMalaysia({ q, category: cat?.id, words: cat?.words, page });
      const change = note(r.rows); save();
      const rows = rankActive(r.rows, now()).map((x) => ({ id: x.id, title: x.title, url: x.url, priceUsd: x.priceUsd, shippingUsd: x.shippingUsd, totalUsd: x.totalUsd, listed: x.listed, soldTotal: x.sold, soldPerMonth: x.monthly, ...(change.get(x.id) || { lastCheck: null, firstCheck: null }) }));
      const body = { checkedAt: new Date(now()).toISOString(), category: cat?.name || null, q: q || null, page, more: Boolean(r.more), missed: r.missed, rows, note: 'New fixed-price items located in Malaysia on ebay.com. soldTotal is eBay\'s estimate since the listing was created. lastCheck and firstCheck show units sold since earlier checks.' };
      cache.set(key, { t: now(), body }); if (cache.size > 30) cache.delete(cache.keys().next().value);
      return { ...body, searchesLeft: DAILY - used() };
    },
  };
}
