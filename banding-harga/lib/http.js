export async function requestJson(label, url, opts = {}) {
  let res;
  try {
    // Node hantar "Accept-Language: *" kalau tak diisi, dan eBay tolak nilai tu masa simpan barang.
    res = await fetch(url, { signal: AbortSignal.timeout(30000), ...opts, headers: { 'Accept-Language': 'en-US', ...opts.headers } });
  } catch (e) {
    throw new Error(`${label}: no response (${e.name === 'TimeoutError' ? 'timed out' : 'connection failed'})`);
  }
  const text = await res.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { /* bukan JSON */ }
  if (!res.ok) {
    const msg = body.errors?.map((x) => x.longMessage || x.message).join('; ') || body.error_description || body.message || `HTTP ${res.status}`;
    throw Object.assign(new Error(`${label}: ${msg}`), { status: res.status, body });
  }
  return body;
}
