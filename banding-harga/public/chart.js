// Bahagian carta yang dikongsi, dan carta garis untuk satu siri dengan tempoh sebelumnya sebagai garis putus-putus.
const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent?.append(n); return n; };
export function niceMax(v) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v / 4));
  const step = [1, 1.5, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k * 4 >= v && (p >= 10 || Number.isInteger(k)));
  return (step || 10 * p) * 4;
}
// Kotak kecil di atas carta: tajuk, kemudian [kelas warna, nilai, keterangan].
export function tipOn(tip, w, x, head, rows) {
  const h = document.createElement('div'); h.textContent = head; tip.replaceChildren(h);
  for (const [cls, value, text] of rows) { const r = document.createElement('div'); const key = document.createElement('i'); key.className = cls; const v = document.createElement('b'); v.textContent = value; r.append(key, v, ` ${text}`); tip.append(r); }
  tip.hidden = false; tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, x - tip.offsetWidth / 2)) + 'px';
}
// Berapa jarak antara label bawah supaya tak bertindih.
export const everyNth = (n, width, each) => Math.ceil(n / Math.max(2, Math.floor(width / each)));

export function trend(box, { rows, now, label, each = 52, rm, last, note }) {
  const w = box.clientWidth; if (!w) return; const h = 230; const L = 58; const R = 10; const T = 12; const B = 26; const end = rows.findLastIndex((b) => b.at <= now); const old = rows.some((b) => b.before);
  const max = niceMax(Math.max(0, ...rows.slice(0, end + 1).map((b) => b.rm), ...rows.map((b) => b.before)) || 100); const band = (w - L - R) / rows.length; const x = (i) => L + band * (i + 0.5); const y = (v) => T + (h - T - B) * (1 - v / max);
  const root = svg('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h }); const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
  for (let i = 0; i <= 4; i++) { const v = (max / 4) * i; svg('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), class: 'gridline' }, root); svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, root).textContent = `RM${max >= 10000 ? v / 1000 + 'K' : v.toLocaleString('en-MY')}`; }
  const path = (list, k) => list.map((b, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(b[k]).toFixed(1)}`).join(''); const seen = rows.slice(0, end + 1);
  if (seen.length) svg('path', { class: 'wash', d: `${path(seen, 'rm')}L${x(end).toFixed(1)} ${y(0)}L${x(0).toFixed(1)} ${y(0)}z` }, root);
  if (old) svg('path', { class: 'before', d: path(rows, 'before') }, root);
  if (seen.length) { svg('path', { class: 'trend', d: path(seen, 'rm') }, root); svg('circle', { class: 'dot', cx: x(end), cy: y(seen[end].rm), r: 4 }, root); }
  const every = everyNth(rows.length, w - L - R, each);
  rows.forEach((b, i) => {
    const past = i <= end; const g = svg('g', { class: 'band line-band', tabindex: 0, role: 'img', 'aria-label': `${label(b)}: ${past ? note(b) : 'not yet'}${old ? `, ${last.toLowerCase()} ${rm(b.before)}` : ''}` }, root);
    svg('rect', { x: x(i) - band / 2, y: T, width: band, height: h - T - B, class: 'hit' }, g); svg('line', { class: 'cross', x1: x(i), x2: x(i), y1: T, y2: y(0) }, g); if (past) svg('circle', { class: 'dot', cx: x(i), cy: y(b.rm), r: 5 }, g);
    if (i % every === 0) svg('text', { x: x(i), y: h - 6, 'text-anchor': 'middle' }, root).textContent = label(b);
    const show = () => tipOn(tip, w, x(i), label(b), [...(past ? [['in', rm(b.rm), `from ${b.n} order${b.n === 1 ? '' : 's'}`]] : []), ...(old ? [['was', rm(b.before), last.toLowerCase()]] : [])]); const hide = () => { tip.hidden = true; };
    g.addEventListener('pointerenter', show); g.addEventListener('focus', show); g.addEventListener('pointerleave', hide); g.addEventListener('blur', hide);
  });
  box.replaceChildren(root, tip); if (!seen.some((b) => b.rm)) { const p = document.createElement('p'); p.className = 'nothing'; p.textContent = box.dataset.empty; box.append(p); }
}
