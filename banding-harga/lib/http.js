export async function requestJson(label, url, opts = {}) {
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(30000), ...opts });
  } catch (e) {
    throw new Error(`${label}: tiada jawapan (${e.name === 'TimeoutError' ? 'masa tamat' : 'sambungan gagal'})`);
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
