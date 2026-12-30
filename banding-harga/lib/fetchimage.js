// Ambil gambar daripada pautan yang orang taip. Pautan tu mesti menuju ke internet awam: tanpa semakan ni, sesiapa yang ada akaun
// boleh menyuruh pelayan membuka alamat dalaman hosting.
import dns from 'node:dns/promises';
import net from 'node:net';
import { readLimited } from './http.js';

const inside = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) inside.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 96], ['64:ff9b::', 96], ['100::', 64], ['2001::', 32], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) inside.addSubnet(a, n, 'ipv6');
export function isPublic(ip) { const v = net.isIP(ip); if (!v) return false; const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); return m ? isPublic(m[1]) : !/^::ffff:/i.test(ip) && !inside.check(ip, v === 4 ? 'ipv4' : 'ipv6'); }

export async function fetchImage(src, { lookup = (h) => dns.lookup(h, { all: true }), most = 15e6 } = {}) {
  let url = src;
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(url); const host = u.hostname.replace(/^\[|\]$/g, ''); if (u.protocol !== 'https:' || u.username || (u.port && u.port !== '443')) throw new Error('address');
    const at = net.isIP(host) ? [{ address: host }] : await lookup(host); if (!at.length || !at.every((x) => isPublic(x.address))) throw new Error('address');
    const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { await res.body?.cancel().catch(() => {}); url = new URL(res.headers.get('location'), u).href; continue; }
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw new Error('not an image'); return { data: await readLimited(res, most), type: res.headers.get('content-type').split(';')[0] };
  }
  throw new Error('address');
}
