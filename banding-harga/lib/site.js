// Fail paparan (public) dalam memori: dibaca, dimampatkan dan dicap sekali sahaja.
// Halaman utama menunjuk ke /v/<cap>/…, jadi browser boleh simpan setiap fail selama-lamanya. Bila apa-apa fail berubah, cap berubah
// dan browser ambil yang baru. Tanpa ini, setiap kali app dibuka browser terpaksa bertanya tentang lebih 25 fail satu demi satu.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const sha = (x) => crypto.createHash('sha1').update(x).digest('hex');
const FIXED = ['index.html', 'sw.js', 'offline.html', 'offline.js', 'offline.css', 'app.webmanifest']; // alamatnya mesti kekal

export function createSite(dir) {
  let files = null; let build = ''; let look = ''; let at = 0;
  const names = () => fs.readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && TYPES[path.extname(f.name)]).map((f) => f.name).sort();
  const stamp = () => names().map((n) => { const s = fs.statSync(path.join(dir, n)); return `${n}:${s.size}:${s.mtimeMs}`; }).join('|');
  function load() {
    const seen = stamp(); const next = new Map();
    for (const n of names()) next.set(n, { body: fs.readFileSync(path.join(dir, n)), type: TYPES[path.extname(n)] });
    build = sha([...next].map(([n, f]) => n + sha(f.body)).join()).slice(0, 12);
    const page = next.get('index.html');
    if (page) { // semua modul diminta serentak, bukan menunggu satu fail menyebut fail yang seterusnya
      const used = new Set(['app.js']); const all = (n) => { for (const [, m] of String(next.get(n)?.body || '').matchAll(/^import [^;]*?from '\.\/([\w-]+\.js)';/gm)) if (!used.has(m) && next.has(m)) { used.add(m); all(m); } }; all('app.js');
      page.body = Buffer.from(String(page.body).replace(/(href|src)="\/([\w.-]+)"/g, (t, k, n) => (next.has(n) && !FIXED.includes(n) ? `${k}="/v/${build}/${n}"` : t)).replace('</head>', () => `${[...used].map((n) => `<link rel="modulepreload" href="/v/${build}/${n}">`).join('\n')}\n</head>`));
    }
    for (const f of next.values()) f.tag = `W/"${sha(f.body)}"`;
    files = next; look = seen;
  }
  function fresh() { const now = Date.now(); if (files && now - at < 2000) return; at = now; if (!files || stamp() !== look) load(); }

  return {
    // null = tiada fail macam tu. Nama dicari dalam senarai, bukan dalam cakera, jadi tiada alamat yang boleh keluar dari folder public.
    find(pathname, gzip) {
      fresh(); const m = /^\/(?:v\/([0-9a-f]{12})\/)?([\w.-]*)$/.exec(pathname); const f = m && files.get(m[2] || 'index.html'); if (!f) return null;
      const small = gzip && f.body.length > 1400 && !f.type.startsWith('image/png'); if (small) f.zip ??= gzipSync(f.body, { level: 9 });
      return { body: small ? f.zip : f.body, tag: f.tag, headers: { 'Content-Type': f.type, 'Cache-Control': m[1] === build ? 'public, max-age=31536000, immutable' : 'no-cache', ETag: f.tag, ...(small && { 'Content-Encoding': 'gzip' }), Vary: 'Accept-Encoding' } };
    },
    build: () => { fresh(); return build; },
  };
}
