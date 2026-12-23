const $ = (s) => document.querySelector(s);
const main = $('#main');
const dialog = $('#dialog');
let state = null;
let tab = 'barang';
let openId = null;
let heroId = null;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n, cur) => (n === null || n === undefined ? '–' : (cur === 'USD' ? 'US$' : 'RM') + Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const PLATFORM = { ebay: 'eBay', shopee: 'Shopee' };
const STATUS = { draft: 'Draf', pending: 'Tunggu kelulusan', publishing: 'Sedang publish', published: 'Dah publish', simulated: 'Simulasi berjaya', failed: 'Gagal publish' };

async function api(method, path, body) {
  let r;
  try { r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }, body: body && JSON.stringify(body) }); } catch { throw new Error('Server app tak dapat dihubungi. Pastikan mula.bat masih terbuka.'); }
  const d = await r.json();
  if (r.status === 401 && path !== '/login') { login(); throw new Error('Log masuk dulu.'); }
  if (!r.ok) throw new Error(d.error);
  return d;
}
let timer;
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, 6000); }
async function run(fn, btn) {
  if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { toast(e.message); } finally { if (btn) btn.disabled = false; }
}
async function refresh() { state = await api('GET', '/state'); render(); }

function login() {
  $('#nav').hidden = true; $('#mode').hidden = true; $('#badge').hidden = true;
  main.innerHTML = `<section><h2>Log masuk</h2><form id="login"><label>Kata laluan app<input type="password" name="password" autocomplete="current-password" required></label><div class="actions"><button class="primary">Log masuk</button></div></form></section>`;
  $('#login').onsubmit = (e) => { e.preventDefault(); run(async () => { await api('POST', '/login', { password: e.target.password.value }); await refresh(); }); };
}

function render() {
  const pending = state.items.filter((i) => i.status === 'pending').length;
  $('#nav').hidden = false;
  $('#nav').innerHTML = [['barang', 'Barang'], ['lulus', `Kelulusan${pending ? ` (${pending})` : ''}`], ['tetapan', 'Tetapan']].map(([k, l]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}>${l}</button>`).join('');
  const mode = $('#mode');
  mode.hidden = false;
  $('#badge').hidden = false; $('#badge').className = state.live ? 'live' : ''; $('#badge').textContent = state.live ? 'Sebenar' : 'Simulasi';
  mode.textContent = (state.live ? 'Mod sebenar: barang yang diluluskan akan terus naik di platform.' : 'Mod simulasi: kelulusan tak akan publish apa-apa.') + (state.ebay.hasKeys ? '' : ' Harga eBay ialah data contoh sampai API key diisi.');
  const it = state.items.find((i) => i.id === openId);
  if (tab === 'barang') it ? detail(it) : list(); else if (tab === 'lulus') approvals(); else settings();
}

function row(it) {
  const a = it.analysis; const p = a.chosen || a.recommended; const price = a.chosen ? it.listing.price : a.recommended?.price;
  return `<button class="row" data-open="${it.id}"><span><strong>${esc(it.name)}</strong><small>Jual di ${PLATFORM[it.target]} · <span class="${it.status === 'failed' ? 'bad' : ''}">${STATUS[it.status]}</span></small></span><span>${p ? `<strong>${money(price, a.currency)}</strong><small>margin ${p.marginPct}%</small>` : '<small>Belum ada harga</small>'}</span></button>`;
}

const BOX = '<svg viewBox="0 0 240 200" role="img" aria-label="Belum ada gambar"><path d="M120 20 210 60v84l-90 42-90-42V60z" fill="#d9dee1"/><path d="M120 100 210 60v84l-90 42z" fill="#b4bcc1"/><path d="M120 20 210 60l-90 40L30 60z" fill="#f3f5f6"/><path d="m75 40 90 40v26l-16 7V87L59 47z" fill="#f5700c"/></svg>';
const pic = (it) => (it?.listing.images[0] ? `<img src="${esc(it.listing.images[0])}" alt="${esc(it.name)}">` : BOX);

function hero(it, inside) {
  if (!it) return `<div class="hero"><div><h2>Banding dulu, baru jual</h2><p>Bandingkan harga eBay dan Shopee, pilih margin, kemudian luluskan sendiri sebelum publish.</p><button class="primary" data-add>Tambah barang</button></div><figure class="stage">${BOX}<figcaption>Barang pertama kau di sini</figcaption></figure></div>`;
  const a = it.analysis; const l = it.listing; const p = a.chosen || a.recommended; const price = a.chosen ? l.price : a.recommended?.price;
  const many = state.items.length > 1; const next = state.items[(state.items.indexOf(it) + 1) % state.items.length];
  const locked = ['published', 'publishing'].includes(it.status);
  const market = a.market && p ? (a.market > price ? `<div class="was"><span class="mute">Pasaran</span> <s>${money(a.market, a.currency)}</s></div>` : `<div class="mute">Pasaran ${money(a.market, a.currency)}</div>${a.market < price ? '<div class="bad">Lebih mahal daripada pasaran</div>' : ''}`) : '';
  return `<div class="hero"><div>${many ? '<div class="arrows"><button class="round" data-step="-1" aria-label="Barang sebelum">‹</button><button class="round" data-step="1" aria-label="Barang seterusnya">›</button></div>' : ''}
    <h2>${esc(it.name)}</h2><p>Jual di ${PLATFORM[it.target]} · ${STATUS[it.status]}${it.listingUrl ? ` · <a href="${esc(it.listingUrl)}" target="_blank" rel="noopener noreferrer">Buka listing</a>` : ''}</p>
    ${inside ? '<button data-back>‹ Semua barang</button>' : `<button class="primary" data-open="${it.id}">Buka barang ›</button>`}</div>
    <figure class="stage">${pic(it)}<figcaption>${p ? `Untung ${money(p.profitRm)}, margin ${p.marginPct}%` : 'Isi kos untuk kira untung'}</figcaption></figure>
    <div class="side">${p ? `<div class="mute">${a.chosen ? 'Harga dipilih' : 'Harga cadangan'}</div><div class="price">${money(price, a.currency)}</div>${market}` : ''}
    ${inside && a.options?.length ? `<p class="mute">Pilih margin:</p><div class="sizes">${a.options.map((o) => `<button data-price="${o.price}" aria-pressed="${o.price === l.price}" ${locked ? 'disabled' : ''}>${o.targetMargin}%</button>`).join('')}</div>` : ''}
    ${many ? `<button class="next" data-step="1" aria-label="Seterusnya: ${esc(next.name)}">${pic(next)}</button>` : ''}</div></div>`;
}

function list() {
  const shown = state.items.find((i) => i.id === heroId) || state.items[0];
  main.innerHTML = `${hero(shown, false)}<section><h2>Tambah barang</h2><form id="add" class="grid">
    <label class="wide">Nama barang<input name="name" required maxlength="200" placeholder="Contoh: stainless steel lunch box"></label>
    <label>Nak jual di<select name="target"><option value="shopee">Shopee</option><option value="ebay">eBay</option></select></label>
    <label>Harga Shopee (RM)<input name="shopeePrice" type="number" step="0.01" min="0" inputmode="decimal"></label>
    <label class="wide">Link Shopee<input name="shopeeUrl" type="url" placeholder="https://shopee.com.my/..."></label>
    <label class="wide">Pautan gambar (pilihan)<input name="image" type="url" placeholder="https://..."></label>
    <div class="actions wide"><button class="primary">Tambah dan cari di eBay</button></div></form></section>
    <h2>Barang</h2>${state.items.map(row).join('') || '<p class="mute">Belum ada barang. Tambah satu di atas untuk mula banding harga.</p>'}`;
  $('#add').onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const { image, ...body } = Object.fromEntries(new FormData(e.target));
      const it = await api('POST', '/items', { ...body, listing: { images: [image] } });
      openId = it.id;
      try { await api('POST', `/items/${it.id}/search`, {}); } finally { await refresh(); }
    }, e.submitter);
  };
}

const field = (label, name, value, attrs = '', hint = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const NUM = 'type="number" step="any" min="0" inputmode="decimal"';

function verdict(a) {
  if (!a.ready) return '<p class="note">Isi modal, atau lengkapkan harga platform sumber, untuk dapat cadangan harga.</p>';
  if (a.verdict === 'impossible') return '<p class="note">Yuran dan margin melebihi 100%. Semak Tetapan.</p>';
  if (a.verdict === 'above-market') return `<p class="note">Untuk dapat margin ${state.settings.marginMin}%, harga kau mesti lebih mahal daripada pasaran (${money(a.market, a.currency)}). Barang ni susah nak laku pada margin tu.</p>`;
  if (a.verdict === 'no-market') return '<p class="mute">Belum ada harga pasaran untuk platform ni, jadi cadangan guna margin tengah.</p>';
  return `<p class="good">Harga pasaran ${money(a.market, a.currency)} masih beri margin ${a.atMarket.marginPct}%.</p>`;
}

function detail(it) {
  const a = it.analysis; const l = it.listing; const done = ['published', 'publishing'].includes(it.status);
  const opts = a.options?.length ? `<div class="prices"><button type="button" class="best" data-price="${a.recommended.price}">Cadangan<b>${money(a.recommended.price, a.currency)}</b><small>margin ${a.recommended.marginPct}% · untung ${money(a.recommended.profitRm)}</small></button>${a.options.map((o) => `<button type="button" data-price="${o.price}">Margin ${o.targetMargin}%<b>${money(o.price, a.currency)}</b><small>untung ${money(o.profitRm)}</small></button>`).join('')}</div>` : '';
  main.innerHTML = `${hero(it, true)}
  ${it.error ? `<p class="note">${esc(it.error)}</p>` : ''}
  <section><h3>Harga eBay sekarang</h3>${it.ebaySource === 'demo' ? '<p class="note">Data contoh, bukan harga sebenar.</p>' : ''}
    ${it.ebayResults.length ? `<table><thead><tr><th>Listing</th><th>Harga + pos</th></tr></thead><tbody>${it.ebayResults.slice(0, 8).map((r) => `<tr><td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>` : esc(r.title)}</td><td>${money(r.totalUsd, 'USD')}<br><small>${money(r.totalUsd * state.settings.usdMyr)}</small></td></tr>`).join('')}</tbody></table><p>Harga tengah: <strong>${money(a.ebayMedianUsd, 'USD')}</strong> <span class="mute">daripada ${it.ebayResults.length} listing. Ini harga diminta, bukan harga terjual.</span></p>` : '<p class="mute">Tiada hasil lagi.</p>'}
    ${done ? '' : `<form id="search" class="actions"><label class="grow">Kata carian<input name="q" value="${esc(it.ebayQuery || it.name)}"></label><button class="end">Cari di eBay</button></form>`}</section>
  <form id="edit"><fieldset ${done ? 'disabled' : ''}>
  <section><h3>Kos dan sasaran</h3><div class="grid">
    <label>Nak jual di<select name="target"><option value="shopee" ${it.target === 'shopee' ? 'selected' : ''}>Shopee</option><option value="ebay" ${it.target === 'ebay' ? 'selected' : ''}>eBay</option></select></label>
    ${field('Harga Shopee (RM)', 'shopeePrice', it.shopeePrice, NUM)}
    ${field('Modal (RM)', 'costRm', it.costRm, NUM, `Kosong = guna ${it.target === 'ebay' ? 'harga Shopee' : 'harga tengah eBay'}`)}
    ${field('Kos hantar yang kau bayar (RM)', 'shippingRm', it.shippingRm, NUM)}
    ${field('Kos lain (RM)', 'otherRm', it.otherRm, NUM, 'Cukai import, kotak, iklan')}
    ${field('Link Shopee', 'shopeeUrl', it.shopeeUrl, 'type="url"')}</div>
    ${it.shopeeUrl ? `<p><a href="${esc(it.shopeeUrl)}" target="_blank" rel="noopener noreferrer">Buka barang di Shopee</a></p>` : ''}
    <div class="actions"><button name="do" value="save">Simpan dan kira semula</button></div></section>
  <section><h3>Cadangan harga jual di ${PLATFORM[it.target]}</h3>${a.ready ? `<p class="mute">Jumlah kos ${money(a.totalCostRm)}, ikut ${a.costFrom}. Yuran platform dah ditolak.</p>` : ''}${verdict(a)}${opts}</section>
  <section><h3>Listing</h3>${it.target === 'ebay' ? '<p class="note">eBay tak benarkan barang yang baru dibeli dari Shopee selepas ada order dan dihantar terus ke pembeli. Guna stok sendiri atau supplier borong.</p>' : ''}<div class="grid">
    <label class="wide">Tajuk<input name="l.title" value="${esc(l.title)}" maxlength="${it.target === 'ebay' ? 80 : 120}"></label>
    <label class="wide">Penerangan<textarea name="l.description">${esc(l.description)}</textarea></label>
    ${field(`Harga jual (${a.currency})`, 'l.price', l.price, NUM)}
    ${field('Stok', 'l.stock', l.stock, 'type="number" min="1" step="1"')}
    ${field('Berat (kg)', 'l.weightKg', l.weightKg, NUM)}
    ${it.target === 'ebay' ? field('Jenama', 'l.brand', l.brand, '', 'Kosong = Unbranded') : ''}
    ${field('ID kategori', 'l.categoryId', l.categoryId, 'inputmode="numeric"', 'Kosong = platform cadangkan')}
    <label class="wide">Pautan gambar, satu setiap baris<textarea name="l.images">${esc(l.images.join('\n'))}</textarea><small>Guna gambar sendiri atau yang kau ada kebenaran.</small></label></div>
    ${a.chosen ? `<p>Pada harga tersimpan ${money(l.price, a.currency)}: untung <strong class="${a.chosen.profitRm > 0 ? 'good' : 'bad'}">${money(a.chosen.profitRm)}</strong>, margin ${a.chosen.marginPct}%.</p>` : ''}
    <div class="actions"><button name="do" value="submit" class="primary">Hantar untuk kelulusan</button><button name="do" value="save">Simpan draf</button></div></section></fieldset></form>
  <p><button class="danger" data-del="${it.id}">Padam barang</button></p>`;
  if (done) return;
  $('#search').onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value; run(async () => { await saveForm(it.id); await api('POST', `/items/${it.id}/search`, { q }); await refresh(); }, e.submitter); };
  $('#edit').onsubmit = (e) => {
    e.preventDefault();
    const submit = e.submitter?.value === 'submit';
    run(async () => {
      await saveForm(it.id);
      if (submit) { try { await api('POST', `/items/${it.id}/submit`); tab = 'lulus'; } finally { await refresh(); } scrollTo(0, 0); } else { await refresh(); toast('Disimpan.'); }
    }, e.submitter);
  };
}

function saveForm(id) {
  const body = { listing: {} };
  for (const [k, v] of new FormData($('#edit'))) if (k.startsWith('l.')) body.listing[k.slice(2)] = k === 'l.images' ? v.split('\n').map((s) => s.trim()).filter(Boolean) : v; else body[k] = v;
  const old = state.items.find((i) => i.id === id);
  if (body.target !== old.target) { delete body.listing.price; delete body.listing.categoryId; }
  return api('PATCH', `/items/${id}`, body);
}

function approvals() {
  const p = state.items.filter((i) => i.status === 'pending');
  main.innerHTML = `<h2>Tunggu kelulusan kau</h2>${p.map((it) => { const a = it.analysis; const l = it.listing; return `<section><h3>${esc(l.title)}</h3>
    <p><strong>${money(l.price, a.currency)}</strong> di ${PLATFORM[it.target]} · stok ${l.stock}${a.chosen ? ` · untung ${money(a.chosen.profitRm)} (${a.chosen.marginPct}%)` : ''}</p>
    ${a.chosen && a.chosen.marginPct < state.settings.marginMin ? `<p class="note">Margin di bawah ${state.settings.marginMin}%.</p>` : ''}
    <p class="desc">${esc(l.description)}</p><p class="mute">${l.images.length} gambar${l.weightKg ? ` · ${l.weightKg} kg` : ''} · kategori ${l.categoryId || 'dicadangkan platform'}</p>
    ${l.images.map((u) => `<p><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a></p>`).join('')}
    <div class="actions"><button class="primary" data-approve="${it.id}">${state.live ? 'Luluskan dan publish' : 'Luluskan (simulasi)'}</button><button data-reject="${it.id}">Pulangkan ke draf</button></div></section>`; }).join('') || '<p class="mute">Tiada barang menunggu. Buka satu barang dan tekan "Hantar untuk kelulusan".</p>'}`;
}

function settings() {
  const s = state.settings;
  const conn = (k) => { const c = state[k]; return `<h3>${PLATFORM[k]}</h3><p>${c.connected ? '<span class="good">Akaun disambung.</span>' : c.canConnect ? 'Key ada, akaun belum disambung.' : 'API key belum lengkap. Ikut PANDUAN.md.'}</p>${c.canConnect ? `<div class="actions"><button data-connect="${k}">Buka log masuk ${PLATFORM[k]}</button></div><form data-finish="${k}" class="actions"><label class="grow">Tampal URL penuh selepas log masuk<input name="url" required autocomplete="off"></label><button class="end">Sambung</button></form>` : ''}`; };
  main.innerHTML = `<h2>Tetapan</h2><form id="set"><section><h3>Margin dan kadar</h3><div class="grid">
    ${field('Margin minimum (%)', 'marginMin', s.marginMin, NUM)}${field('Margin maksimum (%)', 'marginMax', s.marginMax, NUM)}
    ${field('US$1 = RM', 'usdMyr', s.usdMyr, NUM, s.usdMyrDate ? `Kadar ${esc(s.usdMyrDate)}` : 'Diisi sendiri')}</div>
    <div class="actions"><button type="button" data-rate>Ambil kadar terkini</button></div></section>
    <section><h3>Yuran platform</h3><p class="note">Angka asal ialah anggaran. Tukar ikut yuran sebenar akaun kau, sebab ia terus ubah kiraan untung.</p><div class="grid">
    ${field('Yuran eBay (%)', 'ebayFeePct', s.ebayFeePct, NUM)}${field('Kos tukar USD ke RM (%)', 'ebayFxPct', s.ebayFxPct, NUM)}${field('Yuran tetap eBay (US$)', 'ebayFixedUsd', s.ebayFixedUsd, NUM)}
    ${field('Yuran Shopee (%)', 'shopeeFeePct', s.shopeeFeePct, NUM)}${field('Yuran tetap Shopee (RM)', 'shopeeFixedRm', s.shopeeFixedRm, NUM)}</div>
    <div class="actions"><button class="primary">Simpan tetapan</button></div></section></form>
    <section>${conn('ebay')}</section><section>${conn('shopee')}</section>`;
  $('#set').onsubmit = (e) => { e.preventDefault(); run(async () => { await api('POST', '/settings', Object.fromEntries(new FormData(e.target))); await refresh(); toast('Tetapan disimpan.'); }, e.submitter); };
  document.querySelectorAll('[data-finish]').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); run(async () => { await api('POST', `/connect/${f.dataset.finish}`, { url: f.url.value }); await refresh(); toast('Akaun disambung.'); }, e.submitter); }; });
}

function confirmBox(title, text, yes, fn) {
  dialog.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button class="primary" id="yes">${esc(yes)}</button><button id="no">Batal</button></div>`;
  $('#no').onclick = () => dialog.close();
  $('#yes').onclick = (e) => run(async () => { try { await fn(); } finally { dialog.close(); await refresh(); } }, e.currentTarget);
  dialog.showModal();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset; const it = state?.items.find((i) => i.id === (d.approve || d.reject || d.del));
  if (d.tab) { tab = d.tab; openId = null; run(refresh); }
  else if (d.open) { openId = d.open; render(); scrollTo(0, 0); }
  else if ('back' in d) { heroId = openId; openId = null; render(); }
  else if ('add' in d) $('#add [name=name]').focus();
  else if (d.step) {
    const n = state.items.length; const at = Math.max(0, state.items.findIndex((i) => i.id === (openId || heroId)));
    const id = state.items[(at + Number(d.step) + n) % n].id;
    if (openId) openId = id; else heroId = id;
    render();
  }
  else if (d.price) { $('[name="l.price"]').value = d.price; run(async () => { await saveForm(openId); await refresh(); toast('Harga dipilih dan disimpan.'); }); }
  else if ('rate' in d) run(async () => { await api('POST', '/rate'); await refresh(); toast('Kadar dikemas kini.'); }, b);
  else if (d.connect) { const w = open('', '_blank'); if (w) w.opener = null; run(async () => { try { const { url } = await api('GET', `/connect/${d.connect}`); if (w) w.location = url; else location = url; } catch (x) { w?.close(); throw x; } }, b); }
  else if (d.reject) run(async () => { await api('POST', `/items/${it.id}/reject`); await refresh(); }, b);
  else if (d.del) confirmBox('Padam barang?', `"${it.name}" akan dibuang dari app ni dan tak boleh dipulihkan. Listing yang dah naik di platform tak terjejas.`, 'Padam', async () => { await api('DELETE', `/items/${it.id}`); openId = null; });
  else if (d.approve) confirmBox(state.live ? 'Publish sekarang?' : 'Jalankan simulasi?', `${it.listing.title}: ${money(it.listing.price, it.analysis.currency)}, stok ${it.listing.stock}, di ${PLATFORM[it.target]}.`, state.live ? 'Ya, publish' : 'Ya, simulasi', async () => {
    const r = await api('POST', `/items/${it.id}/approve`, { hash: it.hash });
    openId = it.id; tab = 'barang';
    toast(r.status === 'published' ? 'Dah naik di platform.' : r.status === 'simulated' ? 'Simulasi berjaya. Tiada apa dipublish.' : `Gagal: ${r.error}`);
  });
});

// Gambar yang tak dapat dibuka diganti dengan kotak.
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.outerHTML = BOX; }, true);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
run(refresh);
