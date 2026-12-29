// Harga purata Shopee: beberapa kedai yang jual barang yang sama, bukan satu harga sahaja.
// Teksnya datang dari halaman carian yang pengguna buka dan salin sendiri. App tak membuka Shopee.
import { UserError } from './core.js';
import { closest, likeness, timesFor } from './sold.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const mid = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const FAR = 1.3; // lebih 30% dari harga tengah: hampir pasti saiz lain, atau penjual yang letak harga tinggi
const MOST = 5;
export const averageName = (from) => (from.length > 1 ? `Average of ${from.length} Shopee prices` : from[0].title);
const META = /^(?:ad|-?\d+%.*|\d(?:\.\d)?(?: shop rating)?|[\d.,]+k?\+? (?:sold|terjual).*|tomorrow|esok|today|find similar|cari serupa|(?:[<>]\s*)?\d+(?:\s*-\s*\d+)? (?:days?|hours?|hari|jam).*|shopee lagi murah|preferred\+?|mall|relevance|latest|top sales|price|visit shop|more shops|sort by|\d+\/?\d*|(?:any )?.{0,20}(?:off|cashback|vouchers?)|free shipping.*|cod|local seller|lowest price.*|low price)$/i;

const num = (s) => Number(String(s).replace(/,/g, ''));
export function parseShopee(text) {
  let lines = String(text).split(/[\n\t]+/).map((x) => x.replace(/[\s\u200b-\u200f]+/g, ' ').trim()).filter(Boolean).slice(0, 6000);
  const from = lines.findIndex((x) => /^(?:search results? for|hasil carian)/i.test(x)); if (from >= 0) lines = lines.slice(from + 1); // iklan kedai di atas tak dikira
  const out = []; let title = ''; let cur = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; let price = null; let range = false;
    if (/^RM$/i.test(l) && /^\d[\d,]*(?:\.\d{1,2})?$/.test(lines[i + 1] || '')) { price = num(lines[++i]); if (/^[-–]$/.test(lines[i + 1] || '')) range = true; }
    else { const m = /^RM\s?(\d[\d,]*(?:\.\d{1,2})?)(?:\s*[-–]\s*(?:RM\s?)?(\d[\d,.]*))?$/i.exec(l); if (m) { price = num(m[1]); range = Boolean(m[2]); } }
    if (price !== null) { if (title) { cur = { title: title.slice(0, 200), priceRm: price, sold: 0, range }; out.push(cur); title = ''; } else if (range && cur) cur.range = true; continue; } // harga kedua = harga asal
    const s = /^([\d.,]+)(k?)\+? (?:sold|terjual)/i.exec(l); if (s) { if (cur) cur.sold = num(s[1]) * (s[2] ? 1000 : 1); continue; }
    if (META.test(l) || l.length < 8) continue;
    title = l;
  }
  return out.filter((x) => x.priceRm > 0 && !x.range).map(({ range, ...x }) => x); // harga "dari – hingga" bergantung pada pilihan, jadi tak diteka
}

// Bilangan dalam tajuk, contohnya 12's, 3 Pack. Ukuran seperti 49mm bukan bilangan.
const counts = (t) => [...new Set([...String(t).matchAll(/(?<![\p{L}\d./])(\d{1,4})(?!\s?(?:mm|cm|ml|kg|g|l|m|inch|in|oz|w|v|mah|%)(?![\p{L}])|[\d./]|(?!s(?![\p{L}])|pcs|pc|x|pack|pieces|pasang|keping)\p{L})/giu)].map((m) => Number(m[1])))].sort((a, b) => a - b).join();

// Kedai lain yang jual barang yang sama dengan o, dan purata harganya. Yang jauh dari harga tengah ditolak.
export function averageOf(o, found) {
  const key = counts(o.title); const seen = new Set();
  const same = [o, ...found.filter((f) => f !== o && counts(f.title) === key && likeness(f.title, o.title) >= 0.5)].filter((f) => { const k = `${f.title.toLowerCase()}|${f.priceRm}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const m = mid(same.map((f) => f.priceRm)); const near = same.filter((f) => f.priceRm <= m * FAR && f.priceRm >= m / FAR);
  const use = near.sort((a, b) => (b.sold || 0) - (a.sold || 0)).slice(0, MOST); if (use.length < 2) return null;
  return { priceRm: round2(use.reduce((n, f) => n + f.priceRm, 0) / use.length), title: `Average of ${use.length} Shopee prices`, url: use.find((f) => f.url)?.url || null, from: use.map((f) => ({ title: f.title, priceRm: f.priceRm, url: f.url || null, sold: f.sold || null })), left: same.length - use.length };
}
// Beberapa harga yang kau taip: 27.97, 29.61, 26.90
export function averageTyped(list) {
  const m = mid(list); const use = list.filter((x) => x <= m * FAR && x >= m / FAR);
  return use.length < 2 ? null : { priceRm: round2(use.reduce((a, b) => a + b, 0) / use.length), title: `Average of ${use.length} Shopee prices`, url: null, from: use.map((x) => ({ title: 'Price you added', priceRm: x, url: null, sold: null })), left: list.length - use.length };
}
export function readShopee(text, name) {
  const found = parseShopee(text); if (!found.length) return { found: 0, offer: null };
  const o = closest(name, found, 0.3); if (!o) return { found: found.length, offer: null };
  return { found: found.length, offer: averageOf(o, found) || { ...o, title: o.title, url: null, from: [{ title: o.title, priceRm: o.priceRm, url: null, sold: o.sold || null }], left: 0 } };
}

// Satu kotak untuk semua cara: satu harga, beberapa harga (27.97 29.61 26.90), atau seluruh halaman carian Shopee yang disalin.
export function pickPrice(b, name) {
  if (b.text) {
    const r = readShopee(String(b.text).slice(0, 300000), name);
    if (!r.found) throw new UserError('No Shopee prices found in that. On the Shopee search page, press Ctrl+A, then Ctrl+C, then paste it here.');
    if (!r.offer) throw new UserError(`Found ${r.found} Shopee price${r.found > 1 ? 's' : ''}, but none clearly match this item. Type the price you see instead.`);
    const times = timesFor(name, r.offer.from[0].title);
    return { ...r.offer, priceRm: round2(r.offer.priceRm * times), times };
  }
  const list = String(b.price ?? '').replace(/rm/gi, ' ').split(/\s+|;|,(?!\d{3}(?!\d))/).filter(Boolean).map((x) => num(x));
  if (!list.length || list.length > 20 || list.some((x) => !(x > 0) || x > 1e6)) throw new UserError('Enter the price you see on Shopee.');
  if (list.length === 1) return { priceRm: list[0] };
  const avg = averageTyped(list); if (!avg) throw new UserError('Those prices are too far apart to average. Check that they are for the same size and amount.');
  return avg;
}
