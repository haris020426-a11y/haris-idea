// Penjual lain di eBay yang jual barang yang sama. Dipakai untuk harga listing baru dan untuk Price monitor, supaya dua-dua sentiasa tally.
import { likeness, shopWords, unitsIn } from './sold.js';

const NEAR = 0.4;
export const itemNo = (url) => /\/itm\/(?:[^/?]+\/)?(\d{9,15})/.exec(url || '')?.[1] || null;
// Bilangan dalam pek: 3 pcs, 30 sachets, x 3, pack of 12. Pek 3 tak boleh dibanding dengan harga satu.
const PACK = /(?<![\p{L}\d.])(\d{1,3})\s?(?:pcs?|pieces?|packs?|pkts?|packets?|pairs?|sets?|box(?:es)?|bottles?|tubes?|sachets?|tab(?:let)?s?|cap(?:sule)?s?|sticks?|rolls?|cans?|tins?|bags?|units?|keping|['’]s|[x×](?!\s?\d))(?![\p{L}\d])|(?:(?<![\p{L}\d])[x×]\s?|(?:pack|set|lot|box) of\s)(\d{1,3})(?![\d.]|\s?(?:mm|cm|ml|kg|g|m|in|inch|oz|l)(?![\p{L}])|\s?["”])/giu;
export const packs = (title) => [...new Set([...String(title).matchAll(PACK)].map((m) => Number(m[1] || m[2])).filter((n) => n > 1))].sort((a, b) => a - b).join();

// own = nombor listing yang tak dikira: listing kau sendiri, atau yang dah ada dalam senarai.
export function similar(title, found, own = new Set()) {
  const n = unitsIn(title); const p = packs(title); const seen = new Set(own);
  return found.filter((x) => { const id = itemNo(x.url); if (!(x.totalUsd > 0) || (id && seen.has(id)) || unitsIn(x.title) !== n || packs(x.title) !== p || likeness(title, x.title) < NEAR) return false; if (id) seen.add(id); return true; }).sort((a, b) => a.totalUsd - b.totalUsd);
}

// eBay hanya beri listing yang ada SEMUA perkataan carian. Tajuk penuh selalunya jumpa listing asal sahaja, jadi cari sekali lagi dengan lima perkataan utama.
const FILLER = new Set('for fit fits with and the of to in on a set pair pcs pc new'.split(' '));
export function searches(title) {
  const all = shopWords(title); const main = all.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w) && !FILLER.has(w.toLowerCase())).slice(0, 5);
  return main.length > 1 && main.join(' ') !== all ? [all, main.join(' ')] : [all];
}
// rows = penjual lain yang jual barang yang sama, found = berapa listing yang eBay beri sebelum ditapis.
export async function sellersOf(search, title, own) {
  let found = []; let rows = [];
  for (const q of searches(title)) {
    try { found = found.concat(await search(q)); } catch (e) { if (!rows.length) throw e; break; }
    rows = similar(title, found, own); if (rows.length >= 3) break;
  }
  return { rows, found: found.length };
}
