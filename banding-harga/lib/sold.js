// Barang yang terjual di eBay dalam 30 hari lepas. Datanya datang dari halaman "Sold items" yang pengguna buka dan salin sendiri:
// API jualan eBay tak dibuka kepada developer baru, dan eBay melarang robot membaca halamannya.
export const DAYS = 30;
// Penjual di Malaysia sahaja. saslc + _salic=127 ialah tapisan "Located in Malaysia" eBay (kod dari senarai pihak ketiga), jadi parseSold semak lokasi setiap barang juga.
export const soldUrl = (q) => 'https://www.ebay.com/sch/i.html?' + new URLSearchParams({ _nkw: q, LH_Sold: '1', LH_Complete: '1', LH_BIN: '1', LH_ItemCondition: '1000', _sargn: '-1', saslc: '1', _salic: '127', _sop: '13', _ipg: '240' });

// Jenis barang yang laporan eBay sebut untuk penjual Malaysia, dengan nombor kategori eBay.com.
// eBay tak benarkan kategori alat ganti dicari tanpa kata kunci, jadi ia bawa kata sendiri. Koma dalam kurungan bermaksud ATAU.
export const CATS = [['Auto parts', 6028, '(proton, perodua, honda, toyota, nissan, mitsubishi, yamaha)'], ['Home and garden', 11700], ['Health and beauty', 26395], ['Phones and accessories', 15032], ['Collectibles', 1], ['Sporting goods', 888], ['Toys and hobbies', 220], ['Baby', 2984], ['Jewellery and watches', 281], ['Crafts', 14339]].map(([name, id, words]) => ({ name, id, words }));
// Listing aktif dari API eBay: susun ikut jumlah terjual. eBay beri jumlah sejak listing dibuat, jadi purata sebulan dikira sendiri.
export function rankActive(rows, now = Date.now()) {
  const seen = new Map(); for (const r of rows) if (r.sold > 0 && !(seen.get(r.id)?.sold >= r.sold)) seen.set(r.id, r);
  return [...seen.values()].map((r) => { const d = r.listed ? (now - Date.parse(r.listed)) / 864e5 : NaN; return { ...r, monthly: d >= 30 ? Math.round(r.sold / (d / 30.4)) : null }; }).sort((a, b) => b.sold - a.sold);
}

const clean = (s) => String(s ?? '').replace(/[\s\u200b-\u200f\u2060]+/g, ' ').trim();
const MONTH = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const daysAgo = (date, today) => Math.round((Date.parse(today) - Date.parse(date)) / 864e5);

function soldDate(line) {
  const m = /^sold\b[\s:]*(?:on\s+)?(?:([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})|(\d{1,2})[\s-]+([a-z]{3,9})\.?,?[\s-]+(\d{4}))/i.exec(line);
  if (!m) return null;
  const mon = MONTH[(m[1] || m[5]).slice(0, 3).toLowerCase()]; const day = Number(m[2] || m[4]); const year = m[3] || m[6];
  return mon && day >= 1 && day <= 31 ? { date: `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`, rest: line.slice(m[0].length).trim() } : null;
}
// USD atau RM sahaja. Mata wang lain dilangkau, bukan diteka.
function money(line, usdMyr) {
  const m = /((?:au|c|ca|nz|hk|s|sg|us)\s?\$|\$|rm|myr|usd|£|€|gbp|eur|aud|cad)\s?(\d[\d,]*(?:\.\d+)?)/i.exec(line);
  if (!m) return null;
  const n = Number(m[2].replace(/,/g, '')); const cur = m[1].toLowerCase().replace(/\s/g, '');
  if (['$', 'us$', 'usd'].includes(cur)) return n;
  return ['rm', 'myr'].includes(cur) ? n / usdMyr : NaN;
}
const SHIP = /(delivery|shipping|postage)/i;
const META = /^(brand new|new( \(other\))?|new with.*|new without.*|new other.*|pre-owned|open box.*|for parts.*|refurbished.*|sponsored|new listing|opens in a new window or tab|image|picture|\d+(\.\d+)? out of 5 stars.*|view similar.*|sell one like this|shop on ebay)\.?$/i;

// Lokasi yang tertulis pada kad: true = Malaysia, false = negara lain, null = tak tertulis.
function place(line) {
  const m = /^(?:item )?(?:located in|location)\s*:?\s*(.+)$/i.exec(line) || /^from\s+(\p{Lu}[\p{L} ,.'()-]+)$/u.exec(line) || (SHIP.test(line) && /\bfrom\s+(\p{Lu}[\p{L} ,.'()-]+)$/u.exec(line));
  return m ? /\bmalaysia\b/i.test(m[1]) : null;
}

export function parseSold(text, today, usdMyr = 4) {
  const rows = []; let skipped = 0; let cur = null; let id = null; let img = null; let half = '';
  const done = () => {
    if (!cur) return;
    if (cur.title && cur.price > 0) rows.push({ my: cur.my ?? null, id: cur.id, title: cur.title.slice(0, 200), date: cur.date, img: cur.img, priceUsd: round2(cur.price), shippingUsd: round2(cur.ship || 0), totalUsd: round2(cur.price + (cur.ship || 0)) });
    else skipped++;
    cur = null;
  };
  for (const raw of String(text).split(/[\n\t]+/)) {
    let line = clean(raw); if (!line) continue;
    let m = /^@@ITM:(\d{9,15})$/.exec(line);
    if (m) { if (cur && cur.price !== undefined && m[1] !== cur.id) done(); /* kad baru; kalau ia tak bertanda Sold, ia tak dikira */ if (cur && !cur.price && !cur.title) cur.id = m[1]; else id = m[1]; continue; }
    m = /^@@IMG:(https:\/\/i\.ebayimg\.com\/\S+)$/.exec(line);
    if (m) { img = m[1].slice(0, 300); continue; }
    const s = soldDate(line);
    if (s) { done(); cur = { date: s.date, id, img, title: '' }; id = null; img = null; line = s.rest; if (!line) continue; }
    if (!cur) continue;
    line = clean(line.replace(/^new listing\s*/i, '').replace(/opens in a new window or tab\.?$/i, ''));
    if (!line || META.test(line)) continue;
    if (half) { line = `${half} ${line}`; half = ''; }
    if (cur.title && /^(?:item )?(?:located in|location|from)\s*:?$/i.test(line)) { half = line; continue; } // label dan negara dalam baris berasingan
    if (cur.title) cur.my ??= place(line);
    if (!cur.title) { if (/[a-z]{2}/i.test(line) && line.length >= 5) cur.title = line; continue; }
    if (cur.price === undefined) { const p = money(line, usdMyr); if (p !== null && !SHIP.test(line)) cur.price = p; else if (p !== null && !Number.isNaN(p)) cur.ship ??= p; } // julat harga: ambil yang rendah
    else if (cur.ship === undefined && SHIP.test(line)) { const p = money(line, usdMyr); cur.ship = p && !Number.isNaN(p) ? p : 0; }
  }
  done();
  const age = (r) => daysAgo(r.date, today);
  const recent = merge([], rows.filter((r) => age(r) >= -1 && age(r) <= DAYS), today);
  // Tarikh terakhir setiap item terjual, termasuk yang lebih 30 hari. Untuk senarai Best sellers.
  const dates = {}; for (const r of rows) if (r.id && r.my !== false && age(r) >= -1 && !(dates[r.id] >= r.date)) dates[r.id] = r.date;
  return { dates, rows: recent.filter((r) => r.my), unknown: recent.filter((r) => r.my === null), abroad: recent.filter((r) => r.my === false).length, older: rows.filter((r) => age(r) > DAYS).length, skipped };
}

const keyOf = (r) => `${r.id || r.title.toLowerCase()}|${r.date}|${r.id ? '' : r.priceUsd}`;
// Tampal lagi minggu depan: yang baru ditambah, yang lama dari 30 hari dibuang.
export function merge(old, add, today) {
  const all = new Map(); for (const r of [...old, ...add]) all.set(keyOf(r), r);
  return [...all.values()].filter((r) => daysAgo(r.date, today) <= DAYS).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 1000);
}

const NOISE = new Set('the and for with from your new free fast shipping ship usa seller item sale best hot in of to a an on by or us set pcs pc x'.split(' '));
const tokens = (t) => new Set(t.toLowerCase().split(/[^\p{L}\p{N}.]+/u).filter((w) => w.length > 1 && !NOISE.has(w)));
export const likeness = (x, y) => alike(tokens(x), tokens(y));
const alike = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };
const mid = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Kata carian Shopee daripada tajuk eBay: buang emoji, "1 x", "New", "Free shipping" dan seumpamanya.
export function shopWords(title) {
  const t = clean(String(title).replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/^\s*\d+\s?[x×]\s/i, ' ').replace(/\b(brand new|new|sealed|free shipping|express shipping|fast shipping|express ship|fast dhl|dhl|fedex|shipping|limited edition|genuine|authentic|original|sale)\b/gi, ' ').replace(/[^\p{L}\p{N}.+'-]+/gu, ' ').replace(/(^|\s)[-+.']+(?=\s|$)/g, ' '));
  return t.split(' ').slice(0, 8).join(' ') || clean(title).slice(0, 80);
}
// Berapa kali harga Shopee perlu didarab: eBay jual 12 sekali gus, Shopee mungkin jual satu. Kalau dua-dua sama, sekali sahaja.
export const timesFor = (ebay, shopee) => { const n = unitsIn(ebay); return n > 1 && unitsIn(shopee) === n ? 1 : n; };
export const unitsIn = (title) => { const n = Number(/^\s*(\d{1,2})\s?(?:[x×]|cans?|tins?|bottles?|boxes|bags?|tubs?)\s/i.exec(title)?.[1]); return n > 1 ? n : 1; };
// Padanan Shopee yang paling serupa namanya. Kalau tak cukup serupa, lebih baik tiada daripada salah barang.
export function closest(title, found, least = 0.3) {
  const t = tokens(title); let best = null;
  for (const f of found) { const s = alike(t, tokens(f.title)); if (s >= least && s > (best?.s || 0)) best = { s, f }; }
  return best?.f || null;
}

// Semak satu tajuk dengan banyak tajuk sekali gus. Perkataannya dipecahkan sekali sahaja, supaya beribu semakan tetap laju.
export function alikeTo(titles) {
  const all = titles.map(tokens);
  return (title, least) => { const t = tokens(title); return all.some((x) => Math.min(t.size, x.size) >= least * Math.max(t.size, x.size) && alike(t, x) >= least); };
}

// Kumpulkan jualan barang yang sama. Paling banyak terjual di atas.
export function groupSold(rows, today) {
  const groups = [];
  for (const r of rows) {
    const t = tokens(r.title); let best = null;
    for (const g of groups) { const s = r.id && g.rows.some((x) => x.id === r.id) ? 2 : alike(t, g.t); if (s >= 0.6 && s > (best?.s || 0)) best = { g, s }; }
    if (best) best.g.rows.push(r); else groups.push({ t, rows: [r] });
  }
  return groups.map(({ rows: g }) => {
    const p = g.map((r) => r.totalUsd);
    return { key: keyOf(g[0]), name: commonName(g.map((r) => r.title)), n: g.length, week: g.filter((r) => daysAgo(r.date, today) <= 7).length, last: g[0].date, low: Math.min(...p), high: Math.max(...p), mid: round2(mid(p)), img: g.find((r) => r.img)?.img || null, rows: g };
  }).sort((a, b) => b.n - a.n || b.week - a.week || b.last.localeCompare(a.last));
}
const MATERIAL = ['stainless steel', 'steel', 'sterling silver', 'pewter', 'cotton', 'silk', 'leather', 'bamboo', 'rattan', 'wood', 'wooden', 'brass', 'copper', 'ceramic', 'porcelain', 'glass', 'silicone', 'linen', 'satin', 'polyester', 'rayon', 'plastic'];
const TRAIT = ['handmade', 'hand drawn', 'hand painted', 'hand woven', 'leakproof', 'waterproof', 'foldable', 'adjustable', 'rechargeable', 'reusable', 'microwave safe', 'dishwasher safe', 'insulated', 'wireless'];
// Butiran permulaan untuk penerangan: hanya apa yang disebut kebanyakan tajuk terjual. Pengguna mesti semak dengan barangnya sendiri.
export function factsFrom(titles) {
  const text = titles.map((t) => ` ${t.toLowerCase().replace(/[-\s]+/g, ' ')} `); const common = (f) => text.filter(f).length * 2 > titles.length;
  const has = (w) => common((t) => new RegExp(`(?<![a-z])${w}(?![a-z])`).test(t)); const cap = (s) => s[0].toUpperCase() + s.slice(1); const out = ['Brand new'];
  const m = MATERIAL.find(has); if (m) out.push(`Material: ${m === 'wooden' ? 'wood' : m}`);
  const size = /(?<![\w.])\d+(?:\.\d+)?\s?(?:ml|l|cm|mm|inch|inches|oz|kg|g)(?![a-z])/g;
  for (const v of new Set(text[0].match(size) || [])) if (common((t) => t.includes(v))) out.push(`${/(ml|l|oz)$/.test(v) ? 'Capacity' : /g$/.test(v) ? 'Weight' : 'Size'}: ${v.replace(/(\d)\s?l$/, '$1L')}`);
  for (const t of TRAIT) if (has(t)) out.push(cap(t));
  return [...out, 'Ships from Malaysia'];
}
// Nama cadangan: perkataan yang dikongsi kebanyakan penjual, bukan tajuk seorang penjual bulat-bulat.
export function commonName(titles) {
  if (titles.length < 3) return titles[0];
  const sets = titles.map(tokens); const out = []; const used = new Set();
  for (const w of titles[0].split(/\s+/)) { const k = [...tokens(w)]; if (!k.length || k.some((x) => used.has(x))) continue; if (k.every((x) => sets.filter((s) => s.has(x)).length * 2 > titles.length)) { out.push(w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')); k.forEach((x) => used.add(x)); } }
  return out.length >= 3 ? out.join(' ') : titles[0];
}
