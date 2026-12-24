// Versi PC: semua permintaan pergi ke server.js.
export const phone = false;
export async function call(method, path, body) {
  let r;
  try { r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }, body: body instanceof Blob ? body : body && JSON.stringify(body) }); } catch { throw new Error('The app isn\'t running. Double-click mula.bat to start it.'); }
  const d = await r.json();
  if (!r.ok) throw Object.assign(new Error(d.error), { status: r.status });
  return d;
}
export const start = async () => {};
export const exportCsv = null;
