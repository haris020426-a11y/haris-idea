// Kod QR (ISO/IEC 18004) tanpa pustaka luar: mod byte, tahap pembetulan M, versi 1 hingga 6. Cukup untuk pautan sehingga 106 aksara.
const EC = [null, [10, [16]], [16, [28]], [26, [44]], [18, [32, 32]], [24, [43, 43]], [16, [27, 27, 27, 27]]]; // [kod pembetulan setiap blok, data setiap blok]
const EXP = new Uint8Array(512); const LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 0x11d : x << 1; }
const times = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
export function correction(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const next = new Array(g.length + 1).fill(0); g.forEach((v, j) => { next[j] ^= v; next[j + 1] ^= times(v, EXP[i]); }); g = next; }
  const r = [...data, ...new Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const f = r[i]; if (f) g.forEach((v, j) => { r[i + j] ^= times(v, f); }); } return r.slice(data.length);
}
const MASK = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => ((r * c) % 2) + ((r * c) % 3), (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2];
export function format(mask) { const d = mask; /* tahap M = 00 */ let v = d << 10; for (let i = 14; i >= 10; i--) if ((v >> i) & 1) v ^= 0x537 << (i - 10); return ((d << 10) | v) ^ 0x5412; }

export function qr(text) {
  const bytes = Buffer.from(text, 'utf8'); const v = EC.findIndex((e, i) => i && e[1].reduce((a, b) => a + b, 0) * 8 >= 12 + bytes.length * 8); if (v < 1) throw new Error('Too long for this QR code.');
  const [n, blocks] = EC[v]; const room = blocks.reduce((a, b) => a + b, 0); let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + [...bytes].map((b) => b.toString(2).padStart(8, '0')).join('');
  bits += '0'.repeat(Math.min(4, room * 8 - bits.length)); bits += '0'.repeat((8 - (bits.length % 8)) % 8); const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2)); for (let i = 0; data.length < room; i++) data.push(i % 2 ? 0x11 : 0xec);
  let at = 0; const parts = blocks.map((k) => data.slice(at, at += k)); const fix = parts.map((p) => correction(p, n)); const all = [];
  for (const set of [parts, fix]) for (let i = 0; i < Math.max(...set.map((p) => p.length)); i++) for (const p of set) if (i < p.length) all.push(p[i]);
  const size = 17 + v * 4; const m = Array.from({ length: size }, () => new Array(size).fill(null)); const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (r, c, on) => { if (r >= 0 && c >= 0 && r < size && c < size) { m[r][c] = on ? 1 : 0; fixed[r][c] = true; } };
  for (const [r, c] of [[0, 0], [0, size - 7], [size - 7, 0]]) for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { const d = Math.max(Math.abs(y - 3), Math.abs(x - 3)); set(r + y, c + x, d === 3 || d < 2); }
  for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  if (v > 1) for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) set(size - 7 + y, size - 7 + x, Math.max(Math.abs(y), Math.abs(x)) !== 1);
  const stamp = (mask) => { // maklumat format, dua salinan
    const f = format(mask); const bit = (i) => (f >> i) & 1; for (let i = 0; i < 15; i++) { const [r, c] = i < 6 ? [i, 8] : i < 8 ? [i + 1, 8] : i === 8 ? [8, 7] : [8, 14 - i]; set(r, c, bit(i)); if (i < 8) set(8, size - 1 - i, bit(i)); else set(size - 15 + i, 8, bit(i)); } set(size - 8, 8, 1);
  };
  stamp(0); const stream = all.flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1)); let k = 0; let up = true;
  for (let c = size - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < size; i++) { const r = up ? size - 1 - i : i; for (const x of [c, c - 1]) if (!fixed[r][x]) m[r][x] = stream[k++] || 0; } up = !up; }
  const plain = m.map((r) => [...r]); let best = null;
  for (let mask = 0; mask < 8; mask++) {
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (!fixed[r][c]) m[r][c] = plain[r][c] ^ (MASK[mask](r, c) === 0 ? 1 : 0); stamp(mask);
    const score = penalty(m); if (!best || score < best.score) best = { score, m: m.map((r) => [...r]) };
  }
  return best.m;
}
function penalty(m) {
  const n = m.length; let s = 0; let dark = 0;
  for (const g of [m, m[0].map((_, c) => m.map((r) => r[c]))]) for (const row of g) { const t = row.join(''); for (const run of t.match(/0{5,}|1{5,}/g) || []) s += run.length - 2; for (let i = 0; i + 11 <= n; i++) if (['10111010000', '00001011101'].includes(t.slice(i, i + 11))) s += 40; }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { dark += m[r][c]; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) s += 3; }
  return s + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
}
// Satu laluan SVG, dengan jalur putih 4 petak di sekeliling seperti yang piawaian minta.
export function qrPath(text) { const m = qr(text); return { size: m.length + 8, d: m.flatMap((row, r) => row.map((v, c) => (v ? `M${c + 4} ${r + 4}h1v1h-1z` : ''))).join('') }; }
