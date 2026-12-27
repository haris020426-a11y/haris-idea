// Sunting gambar kau sendiri secara automatik: cerahkan, putihkan latar yang memang kosong, dan letak barang di tengah.
// Barang itu sendiri tak diubah. Latar yang ramai benda dibiarkan, supaya tak nampak pelik.
const lum = (d, i) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;

export function tidyPixels(d, w, h) {
  // 1. Cerah dan kontras, dihadkan supaya warna barang tak lari.
  const hist = new Uint32Array(256); for (let i = 0; i < d.length; i += 4) hist[lum(d, i) | 0]++;
  const at = (share) => { let n = 0; for (let v = 0; v < 256; v++) { n += hist[v]; if (n >= w * h * share) return v; } return 255; };
  const lo = Math.min(at(0.005), 10); const hi = Math.max(at(0.99), 190); const k = Math.min(1.25, 255 / (hi - lo));
  if (lo > 0 || hi < 250) for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] - lo) * k; // Uint8Clamped hadkan sendiri
  // 2. Latar: hanya kalau tepi gambar hampir sewarna dan cerah.
  const edge = []; const step = Math.max(1, ((w + h) / 400) | 0);
  for (let x = 0; x < w; x += step) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += step) edge.push(y * w, y * w + w - 1);
  const mid = [0, 1, 2].map((c) => edge.map((p) => d[p * 4 + c]).sort((a, b) => a - b)[edge.length >> 1]);
  const near = (p) => Math.abs(d[p * 4] - mid[0]) + Math.abs(d[p * 4 + 1] - mid[1]) + Math.abs(d[p * 4 + 2] - mid[2]) < 54;
  if (Math.min(...mid) < 165 || Math.max(...mid) - Math.min(...mid) > 40 || edge.filter(near).length < edge.length * 0.9) return null;
  const seen = new Uint8Array(w * h); const stack = new Int32Array(w * h); let top = 0; let filled = 0;
  const push = (p) => { if (!seen[p] && near(p)) { seen[p] = 1; stack[top++] = p; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (top) { const p = stack[--top]; const x = p % w; filled++; if (x) push(p - 1); if (x < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < w * (h - 1)) push(p + w); }
  if (filled > w * h * 0.97) return null;
  let x0 = w; let y0 = h; let x1 = 0; let y1 = 0;
  for (let p = 0; p < seen.length; p++) {
    if (seen[p]) { d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = 255; continue; }
    const x = p % w; const y = (p / w) | 0;
    if ((x && seen[p - 1]) || (x < w - 1 && seen[p + 1]) || (y && seen[p - w]) || (y < h - 1 && seen[p + w])) for (let c = 0; c < 3; c++) d[p * 4 + c] = (d[p * 4 + c] + 255) / 2; // tepi lembut
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; return [c, g]; };
export async function preparePhoto(file, tidy, max = 1600) {
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error(`Couldn't open ${file.name}. Use a JPG, PNG or WebP photo.`); }
  if (Math.max(bmp.width, bmp.height) < 500) throw new Error(`${file.name} is too small. Use a photo at least 500 pixels wide or tall.`);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); let [c, g] = sheet(Math.round(bmp.width * k), Math.round(bmp.height * k));
  g.drawImage(bmp, 0, 0, c.width, c.height);
  if (tidy) {
    const data = g.getImageData(0, 0, c.width, c.height); const box = tidyPixels(data.data, c.width, c.height); g.putImageData(data, 0, 0);
    if (box) { // latar putih: potong rapat dan letak di tengah petak segi empat
      const big = Math.max(box.w, box.h); const size = Math.max(800, Math.min(1600, Math.round((big * 1.5) / 0.88))); const z = Math.min((size * 0.88) / big, 1.5);
      const [c2, g2] = sheet(size, size); g2.drawImage(c, box.x, box.y, box.w, box.h, (size - box.w * z) / 2, (size - box.h * z) / 2, box.w * z, box.h * z); c = c2;
    }
  }
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
}
