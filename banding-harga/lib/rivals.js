// Penjual lain di eBay yang jual barang yang sama. Dipakai untuk harga listing baru dan untuk Price monitor, supaya dua-dua sentiasa tally.
import { likeness, unitsIn } from './sold.js';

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
