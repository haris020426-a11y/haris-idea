// Bila sesuatu barang terakhir dibeli, dan yang mana patut dipush dulu.
// eBay tak beri tarikh jualan melalui API. Jadi ada tiga sumber: halaman "Sold items" yang kau tampal (tarikh tepat),
// kiraan terjual eBay yang naik antara dua semakan (julat masa), dan jualan kau sendiri dalam rekod.
import { daysAgo } from './sold.js';
import { nowLocal } from './ledger.js';

const dayOf = (iso) => nowLocal(new Date(iso)).slice(0, 10);

// Simpan kiraan terjual setiap kali eBay disemak. Bila ia naik, ada jualan antara semakan lepas dan sekarang.
// mine = barang yang kau simpan (draf, menunggu harga, Below target). Sejarahnya tak dibuang bila rekod penuh.
export function noteSold(log, rows, at, mine = new Set()) {
  let n = 0;
  for (const r of rows) {
    if (!r?.id || !(r.sold >= 0)) continue;
    const old = log[r.id]; const hint = { ...(r.g && { g: r.g }), ...(r.cat && { cat: r.cat }) }; // petunjuk berat
    if (!old) { log[r.id] = { n: r.sold, first: at, at, ...(r.ref ? { ref: r.ref } : {}), ...hint }; continue; }
    Object.assign(old, hint);
    if (Date.parse(at) <= Date.parse(old.at)) continue;
    if (r.sold > old.n) { old.up = [{ from: old.at, to: at, n: r.sold - old.n }, ...(old.up || [])].slice(0, 31); n++; }
    old.n = r.sold; old.at = at; if (r.ref) old.ref = r.ref;
  }
  const keys = Object.keys(log);
  if (keys.length > 4000 || keys.some((k) => Date.parse(at) - Date.parse(log[k].at) > 60 * 864e5)) {
    const keep = new Set(keys.filter((k) => Date.parse(at) - Date.parse(log[k].at) <= 60 * 864e5).sort((a, b) => mine.has(b) - mine.has(a) || log[b].at.localeCompare(log[a].at)).slice(0, 4000));
    for (const k of keys) if (!keep.has(k)) delete log[k];
  }
  return n;
}

// Semua yang diketahui tentang jualan terakhir. ids = nombor listing eBay; exact = tarikh lain yang pasti (YYYY-MM-DD).
export function saleInfo(ids, { dates = {}, log = {}, lists = [], exact = [], own = [] }, today) {
  const set = new Set(ids); const known = new Map();
  for (const d of exact) known.set(d, (known.get(d) || 0) + 1);
  if (!exact.length) for (const s of lists) for (const r of s.rows) if (r.my && r.id && set.has(r.id)) known.set(r.date, (known.get(r.date) || 0) + 1);
  for (const id of set) if (dates[id] && !known.has(dates[id])) known.set(dates[id], 1);
  const days = [...known].map(([date, n]) => ({ date, n })).sort((a, b) => b.date.localeCompare(a.date));
  const tracks = [...set].map((id) => log[id]).filter(Boolean);
  const ups = tracks.flatMap((t) => t.up || []).sort((a, b) => b.to.localeCompare(a.to));
  const up = ups[0] || null; const day = days[0]?.date || null;
  // Tarikh tepat dipilih, kecuali eBay menunjukkan jualan yang jelas lebih baru daripadanya.
  let last = null;
  if (day && !(up && dayOf(up.from) > day)) last = { date: day };
  else if (up) last = { date: dayOf(up.to), from: up.from, to: up.to, n: up.n };
  if (last) last.days = Math.max(0, daysAgo(last.date, today));
  // Berapa terjual baru-baru ni. Tarikh tepat dan kiraan yang naik boleh jadi jualan yang sama, jadi yang lebih besar dipakai, bukan dicampur.
  const within = (d) => Math.max(days.reduce((n, x) => n + (daysAgo(x.date, today) < d ? x.n : 0), 0), ups.reduce((n, x) => n + (daysAgo(dayOf(x.to), today) < d ? x.n : 0), 0));
  const watch = tracks.length ? { first: tracks.map((t) => t.first).sort()[0], at: tracks.map((t) => t.at).sort().at(-1) } : null;
  const mine = own.length ? { date: own[0].at.slice(0, 10), n: own.reduce((a, e) => a + e.qty, 0), times: own.length, days: Math.max(0, daysAgo(own[0].at.slice(0, 10), today)) } : null;
  return { last, days: days.slice(0, 12), ups: ups.slice(0, 6), recent: { week: within(7), month: within(30) }, watch, own: mine };
}

// Skor 0 hingga 100: jualan terbaru 40, laju jualan 30, ROI 30. Yang belum diketahui tak dikira, tapi tak boleh jadi "first".
export function pushRank({ sale, monthly = null, sold = 0, roi = null, stop = false }) {
  const near = [sale?.last?.days, sale?.own?.days].filter((x) => Number.isFinite(x)); const days = near.length ? Math.min(...near) : null;
  const fresh = days === null ? 0 : days <= 1 ? 40 : days <= 3 ? 35 : days <= 7 ? 28 : days <= 14 ? 18 : days <= 30 ? 8 : 0;
  const pace = Number.isFinite(monthly) ? monthly : (sold || 0) / 12; const speed = Math.min(30, 15 * Math.log10(1 + Math.max(0, pace)));
  const gain = roi === null ? 0 : Math.max(0, Math.min(30, roi * 0.3));
  const score = stop || (roi !== null && roi <= 0) ? 0 : Math.round(((fresh + speed + gain) / ((days === null ? 0 : 40) + 30 + (roi === null ? 0 : 30))) * 100 * (days === null ? 0.85 : 1));
  const level = score >= 65 && days !== null ? 'first' : score >= 40 ? 'next' : 'later';
  return { score, level, days, monthly: Number.isFinite(monthly) ? monthly : null, roi };
}
