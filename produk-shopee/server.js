// Dashboard produk Shopee. Hanya boleh dibuka dari komputer ini: http://localhost:4322
import http from 'node:http';
import { readFile } from 'node:fs/promises';

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/gambar.png': ['durex-close-fit-12s-putih.png', 'image/png'],
};

http.createServer(async (req, res) => {
  const file = FILES[req.url.split('?')[0]];
  try {
    if (!file) throw new Error('tiada');
    const body = await readFile(new URL(file[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end('Tidak dijumpai'); }
}).listen(4322, 'localhost', () => console.log('Dashboard: http://localhost:4322'));
