// Tulis fail .zip tanpa pustaka luar, satu fail demi satu, supaya ribuan gambar resit tak perlu muat dalam memori sekali gus.
import { crc32 } from 'node:zlib';

export async function* zip(files) {
  const index = []; let at = 0;
  for (const f of files) {
    const data = f.read(); if (!data) continue; const name = Buffer.from(f.name, 'utf8'); const d = new Date((f.at || Date.now()) + 8 * 36e5);
    const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1); const day = ((Math.max(1980, d.getUTCFullYear()) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
    const h = Buffer.alloc(26); h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(0, 4); h.writeUInt16LE(time, 6); h.writeUInt16LE(day, 8); h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(data.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(name.length, 22);
    if (at + data.length > 0xf0000000 || index.length >= 65000) throw new Error('Too much data for one file.');
    index.push({ h, name, at }); const top = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), h, name]); at += top.length + data.length;
    yield top; yield data;
  }
  const rows = index.map(({ h, name, at: pos }) => { const tail = Buffer.alloc(14); tail.writeUInt32LE(pos, 10); return Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), h, tail, name]); });
  const list = Buffer.concat(rows); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(index.length, 8); end.writeUInt16LE(index.length, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
  yield list; yield end;
}
