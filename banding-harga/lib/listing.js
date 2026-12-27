// Jana tajuk dan penerangan daripada butiran yang kau isi sahaja. Tiada fakta direka.
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export function nameFromLink(href) {
  try {
    const m = /^\/(.+)-i\.\d+\.\d+$/.exec(decodeURIComponent(new URL(href).pathname));
    return m ? clean(m[1].replace(/-+/g, ' ')).slice(0, 200) : '';
  } catch { return ''; }
}

export const isShopee = (href) => { try { const u = new URL(href); return u.protocol === 'https:' && /(^|\.)(shopee\.(com\.my|sg|co\.id|co\.th|ph|vn|tw|my)|shp\.ee|shope\.ee)$/.test(u.hostname); } catch { return false; } };
// Barang yang sama walaupun pautannya ditulis lain.
export function shopeeKey(href) {
  if (!isShopee(href)) return '';
  const u = new URL(href); const m = /-i\.(\d+)\.(\d+)/.exec(u.pathname) || /\/product\/(\d+)\/(\d+)/.exec(u.pathname);
  return m ? `${m[1]}.${m[2]}` : u.hostname + u.pathname.replace(/\/$/, '');
}

// Baca apa yang dikongsi atau disalin dari Shopee: nama, harga dan pautan. Tekaan sahaja; pengguna sahkan dulu.
export function fromShare(text) {
  const all = clean(text).slice(0, 4000);
  const url = (all.match(/https:\/\/\S+/gi) || []).map((x) => x.replace(/[)\].,!'"]+$/, '')).find(isShopee) || '';
  const t = clean(all.replace(/https?:\/\/\S+/gi, ' ')).replace(/\b(get it (now )?on shopee|buy (it )?(now )?on shopee|dapatkan(nya)? (di|dalam|on) shopee|beli (sekarang )?di shopee)( now| sekarang)?\b[!. ]*/gi, ' ');
  const p = /\bRM\s*(\d[\d,]*(?:\.\d{1,2})?)/i.exec(t);
  const tidy = (s) => clean(s).replace(/^(check out|check this out|have a look at|tengok|lihat|jom tengok)[:!]?\s+/i, '').replace(/[\s,|:–-]*(\b(at|for|with|dengan|pada)\s+)?(\d+%\s*(off|diskaun)[!.]?)?[\s,|:–-]*(\b(at|for only|only|for|dengan harga|pada harga|harga|now)\b)?[\s,|:!–-]*$/i, '').replace(/^["'“”\s|:,-]+|["'“”\s|:,!-]+$/g, '');
  const name = (p ? tidy(t.slice(0, p.index)) : tidy(t)) || nameFromLink(url) || (p ? tidy(t.slice(p.index + p[0].length)) : '');
  return { name: name.slice(0, 200), url, priceRm: p ? Number(p[1].replace(/,/g, '')) || null : null };
}

export function cutTitle(name, max) {
  const t = clean(name);
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  return (cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : cut.slice(0, max)).trim();
}

export function makeDescription(it, note = '') {
  const { listing: l, facts = {} } = it;
  const list = (a) => a.map((x) => `• ${x}`).join('\n');
  const specs = Object.entries(l.aspects || {}).filter(([, v]) => clean(v)).map(([k, v]) => `${k}: ${clean(v)}`);
  return [
    l.title || it.name,
    facts.features?.length && `Features\n${list(facts.features)}`,
    specs.length && `Details\n${list(specs)}`,
    facts.box?.length && `In the box\n${list(facts.box)}`,
    clean(note) && String(note).trim(),
  ].filter(Boolean).join('\n\n').slice(0, 4000);
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Teks biasa jadi HTML asas yang eBay terima. Baris pendek tepat sebelum senarai jadi tajuk kecil.
export function toHtml(text) {
  return String(text).trim().split(/\n\s*\n/).map((block, n) => {
    const out = []; let items = [];
    const flush = () => { if (items.length) out.push(`<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`); items = []; };
    const lines = block.split('\n').map((s) => s.trim()).filter(Boolean);
    lines.forEach((s, i) => {
      if (/^[•*-]\s+/.test(s)) return items.push(s.replace(/^[•*-]\s+/, ''));
      flush();
      const head = (n === 0 && lines.length === 1) || /^[•*-]\s+/.test(lines[i + 1] || '');
      out.push(head ? `<p><b>${esc(s)}</b></p>` : `<p>${esc(s)}</p>`);
    });
    flush();
    return out.join('');
  }).join('');
}

const STOP = new Set('the and for with from your new free fast shipping ship usa seller item sale best hot in of to a an on by or us set pcs pc x &'.split(' '));
// Perkataan yang kerap muncul dalam tajuk eBay lain tapi belum ada dalam tajuk kau.
export function popularWords(titles, have) {
  const mine = new Set(clean(have).toLowerCase().split(/[^\p{L}\p{N}]+/u));
  const seen = new Map();
  for (const t of titles) {
    const uniq = new Map(clean(t).split(/[^\p{L}\p{N}]+/u).map((w) => [w.toLowerCase(), w]));
    for (const [k, w] of uniq) if (k.length > 2 && !/^\d+$/.test(k) && !STOP.has(k) && !mine.has(k)) seen.set(k, { w, n: (seen.get(k)?.n || 0) + 1 });
  }
  return [...seen.values()].filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 10).map((x) => x.w);
}
