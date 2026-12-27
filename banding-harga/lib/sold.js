// Barang yang terjual di eBay dalam 30 hari lepas. Datanya datang dari halaman "Sold items" yang pengguna buka dan salin sendiri:
// API jualan eBay tak dibuka kepada developer baru, dan eBay melarang robot membaca halamannya.
export const DAYS = 30;
export const soldUrl = (q) => 'https://www.ebay.com/sch/i.html?' + new URLSearchParams({ _nkw: q, LH_Sold: '1', LH_Complete: '1', LH_BIN: '1', LH_ItemCondition: '1000', _sop: '13', _ipg: '240' });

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

export function parseSold(text, today, usdMyr = 4) {
  const rows = []; let skipped = 0; let cur = null; let id = null; let img = null;
  const done = () => {
    if (!cur) return;
    if (cur.title && cur.price > 0) rows.push({ id: cur.id, title: cur.title.slice(0, 200), date: cur.date, img: cur.img, priceUsd: round2(cur.price), shippingUsd: round2(cur.ship || 0), totalUsd: round2(cur.price + (cur.ship || 0)) });
    else skipped++;
    cur = null;
  };
  for (const raw of String(text).split(/[\n\t]+/)) {
    let line = clean(raw); if (!line) continue;
    let m = /^@@ITM:(\d{9,15})$/.exec(line);
    if (m) { if (cur && !cur.price && !cur.title) cur.id = m[1]; else id = m[1]; continue; }
    m = /^@@IMG:(https:\/\/i\.ebayimg\.com\/\S+)$/.exec(line);
    if (m) { img = m[1].slice(0, 300); continue; }
    const s = soldDate(line);
    if (s) { done(); cur = { date: s.date, id, img, title: '' }; id = null; img = null; line = s.rest; if (!line) continue; }
    if (!cur) continue;
    line = clean(line.replace(/^new listing\s*/i, '').replace(/opens in a new window or tab\.?$/i, ''));
    if (!line || META.test(line)) continue;
    if (!cur.title) { if (/[a-z]{2}/i.test(line) && line.length >= 5) cur.title = line; continue; }
    if (cur.price === undefined) { const p = money(line, usdMyr); if (p !== null && !SHIP.test(line)) cur.price = p; else if (p !== null && !Number.isNaN(p)) cur.ship ??= p; } // julat harga: ambil yang rendah
    else if (cur.ship === undefined && SHIP.test(line)) { const p = money(line, usdMyr); cur.ship = p && !Number.isNaN(p) ? p : 0; }
  }
  done();
  const age = (r) => daysAgo(r.date, today);
  const recent = merge([], rows.filter((r) => age(r) >= -1 && age(r) <= DAYS), today);
  return { rows: recent, older: rows.filter((r) => age(r) > DAYS).length, skipped };
}

const keyOf = (r) => `${r.id || r.title.toLowerCase()}|${r.date}|${r.id ? '' : r.priceUsd}`;
// Tampal lagi minggu depan: yang baru ditambah, yang lama dari 30 hari dibuang.
export function merge(old, add, today) {
  const all = new Map(); for (const r of [...old, ...add]) all.set(keyOf(r), r);
  return [...all.values()].filter((r) => daysAgo(r.date, today) <= DAYS).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 1000);
}

const NOISE = new Set('the and for with from your new free fast shipping ship usa seller item sale best hot in of to a an on by or us set pcs pc x'.split(' '));
const tokens = (t) => new Set(t.toLowerCase().split(/[^\p{L}\p{N}.]+/u).filter((w) => w.length > 1 && !NOISE.has(w)));
const alike = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };
const mid = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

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
// Nama cadangan: perkataan yang dikongsi kebanyakan penjual, bukan tajuk seorang penjual bulat-bulat.
export function commonName(titles) {
  if (titles.length < 3) return titles[0];
  const sets = titles.map(tokens); const out = []; const used = new Set();
  for (const w of titles[0].split(/\s+/)) { const k = [...tokens(w)]; if (!k.length || k.some((x) => used.has(x))) continue; if (k.every((x) => sets.filter((s) => s.has(x)).length * 2 > titles.length)) { out.push(w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')); k.forEach((x) => used.add(x)); } }
  return out.length >= 3 ? out.join(' ') : titles[0];
}
