// Versi PC: semua permintaan pergi ke server.js.
export const phone = false;
let last = null; // jawapan /state terakhir: kalau tiada apa berubah, server jawab 304 tanpa menghantar semuanya semula
export async function call(method, path, body) {
  let r; const main = method === 'GET' && path.startsWith('/state'); const have = main && last?.path === path ? last : null;
  try { r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', 'X-App': 'banding-harga', ...(have && { 'If-None-Match': have.tag }) }, body: body instanceof Blob ? body : body && JSON.stringify(body) }); } catch { throw new Error(/^(localhost|127\.)/.test(location.hostname) ? 'The app isn\'t running. Double-click mula.bat to start it.' : 'Can\'t reach the app. Check your internet connection, then try again.'); }
  if (r.status === 304 && have) return JSON.parse(have.text);
  const text = await r.text(); let d = null; try { d = JSON.parse(text); } catch { /* halaman ralat hosting, bukan jawapan app */ }
  if (!r.ok || d === null) throw Object.assign(new Error(d?.error || 'The app is restarting. Try again in a few seconds.'), { status: r.status, step: d?.step });
  if (main && r.headers.get('etag')) last = { path, tag: r.headers.get('etag'), text }; return d;
}
export const start = async () => {};
export const exportCsv = null;
