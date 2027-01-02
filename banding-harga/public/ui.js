// Bahagian paparan yang dikongsi: tarikh jualan terakhir, tanda "push first", susunan dan tapisan senarai.
const KL = { timeZone: 'Asia/Kuala_Lumpur' };
export const fullDay = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
export const atTime = (iso) => new Date(iso).toLocaleString('en-GB', { ...KL, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
export const agoDays = (n) => (n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`);
const sold = (n) => `${n.toLocaleString('en-MY')} sold`;

// Alamat yang boleh dijadikan pautan atau gambar: laman web, gambar sendiri dan halaman sendiri sahaja. Yang lain (contohnya javascript:) dibuang.
export const web = (u) => (/^(?:https?:\/\/|\/(?!\/)|#)/i.test(String(u ?? '')) ? u : '');

// Rangka kelabu sementara data sampai, supaya halaman tak melompat.
export const bones = (n = 3) => `<div class="bones" role="status"><span class="sr">Loading</span>${'<i></i>'.repeat(n)}</div>`;

export function saleLine(s) {
  if (!s) return '';
  const out = [];
  if (s.own) out.push(`You last sold this <strong class="when">${fullDay(s.own.date)}</strong>, ${agoDays(s.own.days)}`);
  if (s.last?.from) out.push(`Last sold on eBay between <strong class="when">${atTime(s.last.from)}</strong> and <strong class="when">${atTime(s.last.to)}</strong>, ${sold(s.last.n)}`);
  else if (s.last) out.push(`Last sold on eBay <strong class="when">${fullDay(s.last.date)}</strong>, ${agoDays(s.last.days)}`);
  else if (s.watch) out.push(Date.parse(s.watch.at) - Date.parse(s.watch.first) > 6 * 36e5 ? `No eBay sale seen since <strong class="when">${atTime(s.watch.first)}</strong>` : `Watching for eBay sales since ${atTime(s.watch.first)}`);
  else if (!s.own) out.push('Last sold date not known yet');
  if (s.recent?.month) out.push(`<strong class="when">${s.recent.week.toLocaleString('en-MY')}</strong> sold in the last 7 days, ${s.recent.month.toLocaleString('en-MY')} in the last 30`);
  if (s.ended) out.push('that eBay listing has ended');
  return `<small class="sale">${out.join('. ')}.</small>`;
}
export function saleDates(s) {
  if (!s || !(s.days?.length || s.ups?.length || s.watch || s.own)) return '';
  const rows = [
    ...(s.own ? [`<li>You sold ${s.own.n} in ${s.own.times} order${s.own.times === 1 ? '' : 's'}, last on ${fullDay(s.own.date)}</li>`] : []),
    ...s.days.map((d) => `<li>${fullDay(d.date)}<small>${d.n === 1 ? '1 sale' : `${d.n} sales`}, exact date from eBay's sold items page</small></li>`),
    ...s.ups.map((u) => `<li>${atTime(u.from)} to ${atTime(u.to)}<small>${sold(u.n)}, seen from eBay's sold count</small></li>`),
  ];
  return `<details class="dates"><summary>Sale dates</summary>${rows.length ? `<ul class="sales">${rows.join('')}</ul>` : ''}${s.watch ? `<p class="mute">The app has counted this item's sales since ${atTime(s.watch.first)}. Last checked ${atTime(s.watch.at)}.</p>` : ''}</details>`;
}

// Kenapa ia diberi skor tu, dalam perkataan.
export function why(p) {
  return [p.days === null ? 'sale date not known yet' : `sold ${agoDays(p.days)}`, p.monthly === null ? null : `about ${p.monthly.toLocaleString('en-MY')} a month`, p.roi === null ? 'profit not checked yet' : `ROI ${p.roi}%`].filter(Boolean).join(', ');
}
export function pushTag(p) {
  if (!p) return '';
  const [tone, text] = { first: ['push', p.roi === null ? 'Check this first' : 'Push first'], next: ['', 'Good next'], later: ['quiet', 'Can wait'] }[p.level];
  return `<span class="tag ${tone}" title="${why(p)}">${p.level === 'first' ? '▲ ' : ''}${text} · ${p.score}</span>`;
}
export const CHECK = { ok: ['ok', '✓ Healthy profit'], care: ['late', '! Check the price'], stop: ['bad', '✕ Not worth it'] };
// Orange Connex mungkin tak bawa barang ni. Tanda saja, tak pernah menghalang.
export const carrierTag = (level) => (level ? `<span class="tag late">${level === 'no' ? '! Carrier may refuse' : '! Ask the carrier'}</span>` : '');
export const carrierOf = (it) => it.safety?.care?.find((x) => x.policy === 'carrier')?.level;
export const checkTag = (c) => (c ? `<span class="tag ${CHECK[c.level][0]}">${CHECK[c.level][1]}</span>` : '');

// Susunan. get(x) beri nombor yang sama untuk listing, barang carian dan barang yang perlu harga.
const down = (k) => (a, b) => (b[k] ?? -Infinity) - (a[k] ?? -Infinity); const up = (k) => (a, b) => (a[k] ?? Infinity) - (b[k] ?? Infinity);
export const SORTS = {
  push: ['Push first', down('score')], last: ['Recently sold', up('days')], recent: ['Most sold recently', down('recent')], speed: ['Sells fastest', down('speed')], roi: ['Highest ROI', down('roi')], profit: ['Highest profit', down('profit')],
  low: ['Price, low to high', up('price')], high: ['Price, high to low', down('price')], limit: ['Highest buying price', down('limit')], newest: ['Newest first', down('at')], most: ['Most sold', down('sold')],
};
export function sortBy(list, key, get) {
  const by = (SORTS[key] || SORTS.push)[1];
  return list.map((x, i) => ({ x, i, v: get(x) })).sort((a, b) => by(a.v, b.v) || (b.v.score ?? 0) - (a.v.score ?? 0) || a.i - b.i).map((o) => o.x);
}
// Jualan 7 hari lepas didahulukan, kemudian 30 hari. Yang belum dipantau duduk di bawah.
const lately = (s) => (s?.recent && (s.watch || s.last) ? s.recent.week * 1e6 + s.recent.month : null);
export const ofItem = (it) => { const p = it.analysis.chosen || it.analysis.recommended; const s = it.sale || {}; return { score: s.push?.score, days: s.push?.days ?? null, recent: lately(s), speed: s.monthly ?? (s.sold ? s.sold / 12 : null), sold: s.sold, roi: p?.roiPct ?? null, profit: p?.profitRm ?? null, price: it.listing.price ?? null, at: Date.parse(it.createdAt) }; };
export const ofRow = (r) => ({ score: r.push?.score, days: r.push?.days ?? null, recent: lately(r.sale), speed: r.monthly ?? r.sold / 12, sold: r.sold, roi: r.calc?.roiPct ?? null, profit: r.calc?.profitRm ?? null, price: r.totalUsd, limit: r.limit ?? r.calc?.most ?? null, at: Date.parse(r.listed || 0) });

// Pilihan susunan diingat pada peranti ni.
const box = (k) => { try { return localStorage.getItem('pc.' + k); } catch { return null; } };
export const recall = (k, or) => { const v = box(k); return v && SORTS[v] ? v : or; };
export const remember = (k, v) => { try { localStorage.setItem('pc.' + k, v); } catch { /* storan ditutup dalam sesetengah paparan */ } };
export const sortBox = (name, keys, now) => `<label class="sort">Sort by<select data-sort="${name}">${keys.map((k) => `<option value="${k}" ${k === now ? 'selected' : ''}>${SORTS[k][0]}</option>`).join('')}</select></label>`;

// Kotak harga Shopee: taip satu harga, beberapa harga, atau tampal seluruh halaman carian Shopee. Halaman yang ditampal terus dihantar.
export const SHOP = 'type="text" inputmode="decimal" autocomplete="off" data-shop';
const pages = new WeakMap();
export function shopPrice(form) { const text = pages.get(form); pages.delete(form); if (text && form.price.value === 'Shopee page') { form.price.value = ''; return { text }; } return { price: form.price.value }; }
if (typeof document !== 'undefined') document.addEventListener('paste', (e) => {
  const box = e.target.closest?.('[data-shop]'); const text = e.clipboardData?.getData('text/plain') || ''; if (!box || box.disabled || text.length < 80 || !/\bRM/i.test(text)) return;
  e.preventDefault(); pages.set(box.form, text.slice(0, 200000)); box.value = 'Shopee page'; box.form.requestSubmit();
});
// Kedai yang dikira dalam purata, supaya kau boleh semak ia barang yang sama.
export const shopList = (o, esc, money) => (o?.from?.length ? `<details class="dates"><summary>${o.from.length > 1 ? `Average of ${o.from.length} Shopee prices` : 'Shopee item used'}</summary><ul class="sales">${o.from.map((f) => `<li>${f.url ? `<a href="${esc(web(f.url))}" target="_blank" rel="noopener noreferrer">${esc(f.title)}</a>` : esc(f.title)}<small>${money(f.priceRm)}${f.sold ? `, ${f.sold.toLocaleString('en-MY')}${f.sold >= 1000 ? '+' : ''} sold` : ''}</small></li>`).join('')}</ul>${o.left ? `<p class="mute">${o.left} price${o.left > 1 ? 's' : ''} left out for being too far from the rest.</p>` : ''}</details>` : '');
export const HOWTO = 'Press Find on Shopee. On that page press Ctrl+A, then Ctrl+C, and paste it into the price box. The app averages the shops selling the same item and leaves out prices that are far off. You can also type prices, such as 27.97 29.61 26.90.';
