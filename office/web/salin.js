// Halaman eBay yang disalin jadi baris teks. Dokumen ni tak dilukis, jadi tiada skrip atau gambar dijalankan.
export function flatten(html) {
  const out = []; let size = 0;
  const add = (s) => { if (size < 900000) { out.push(s); size += s.length + 1; } };
  const walk = (n) => {
    if (n.nodeType === 3) { const t = n.data.replace(/\s+/g, ' ').trim(); if (t && t.length <= 300 && !t.startsWith('@@')) add(t); return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(n.nodeName)) return;
    if (n.nodeName === 'A') { const m = /\/itm\/(?:[^/?#]+\/)?(\d{9,15})/.exec(n.getAttribute('href') || ''); if (m) add(`@@ITM:${m[1]}`); }
    if (n.nodeName === 'IMG') { const s = [n.getAttribute('src'), n.getAttribute('data-src')].find((x) => /^https:\/\/i\.ebayimg\.com\/images\//.test(x || '')) || ''; if (/^https:\/\/i\.ebayimg\.com\/images\//.test(s)) add(`@@IMG:${s}`); }
    n.childNodes.forEach(walk);
  };
  walk(new DOMParser().parseFromString(html, 'text/html').body);
  return out.join('\n');
}
