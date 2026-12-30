const MOST = 25e6; // jawapan API sebenar jauh lebih kecil; yang lebih besar daripada ini bukan jawapan yang kita minta
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export async function readLimited(res, most = MOST) {
  if (Number(res.headers.get('content-length')) > most) throw new Error('too large'); if (!res.body) return Buffer.alloc(0);
  const parts = []; let n = 0; for await (const c of res.body) { n += c.length; if (n > most) throw new Error('too large'); parts.push(c); } return Buffer.concat(parts);
}

export async function requestJson(label, url, opts = {}) {
  const reading = !opts.method || opts.method === 'GET';
  for (let turn = 0; ; turn++) {
    // Membaca sahaja yang dicuba sekali lagi bila talian putus. Yang menghantar atau mengubah tak pernah diulang di sini.
    const again = reading && turn === 0; let res; let text;
    try {
      // Node hantar "Accept-Language: *" kalau tak diisi, dan eBay tolak nilai tu masa simpan barang.
      res = await fetch(url, { signal: AbortSignal.timeout(30000), ...opts, headers: { 'Accept-Language': 'en-US', ...opts.headers } });
      if (again && [502, 503, 504].includes(res.status)) { await res.body?.cancel().catch(() => {}); await pause(400); continue; }
      text = (await readLimited(res)).toString('utf8');
    } catch (e) {
      if (again && !opts.signal && e.name !== 'TimeoutError' && e.message !== 'too large') { await pause(400); continue; }
      throw new Error(`${label}: ${e.message === 'too large' ? 'the reply was too large' : `no response (${e.name === 'TimeoutError' ? 'timed out' : 'connection failed'})`}`);
    }
    let body = {};
    try { body = text ? JSON.parse(text) || {} : {}; } catch { /* bukan JSON */ }
    if (!res.ok) {
      const msg = (Array.isArray(body.errors) && body.errors.map((x) => x.longMessage || x.message).join('; ')) || body.error_description || body.message || `HTTP ${res.status}`;
      throw Object.assign(new Error(`${label}: ${msg}`), { status: res.status, body });
    }
    return body;
  }
}
