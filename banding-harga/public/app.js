import { createTrack } from './track.js';

const $ = (s) => document.querySelector(s);
const main = $('#main');
const dialog = $('#dialog');
let state = null;
let tab = 'papan';
let period = 'today';
let openId = null;
let heroId = null;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n, cur) => (n === null || n === undefined ? '–' : (cur === 'USD' ? 'US$' : 'RM') + Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const PLATFORM = { ebay: 'eBay', shopee: 'Shopee' };
const STATUS = { draft: 'Draft', pending: 'Awaiting approval', publishing: 'Publishing', published: 'Published', simulated: 'Simulation passed', failed: 'Publish failed' };

async function api(method, path, body) {
  let r;
  try { r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', 'X-App': 'banding-harga' }, body: body && JSON.stringify(body) }); } catch { throw Object.assign(new Error('The app isn\'t running. Double-click mula.bat to start it.'), { offline: true }); }
  const d = await r.json();
  if (r.status === 401 && path !== '/login') { login(); throw new Error('Log in first.'); }
  if (!r.ok) throw new Error(d.error);
  return d;
}
let timer;
function toast(m) { const t = $('#toast'); if (t.matches(':popover-open')) t.hidePopover(); t.textContent = m; t.showPopover(); clearTimeout(timer); timer = setTimeout(() => t.hidePopover(), 6000); }
async function run(fn, btn) {
  if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { toast(e.message); } finally { if (btn) btn.disabled = false; }
}
async function refresh() { state = await api('GET', '/state?period=' + period); render(); }

// Server mati masa app dibuka: terangkan, dan sambung sendiri bila server hidup semula.
async function start() {
  try { await refresh(); } catch (e) {
    if (!e.offline) return toast(e.message);
    if (!$('#offline')) main.innerHTML = '<section id="offline"><h2>The app isn\'t running</h2><p>Your records are safe on this computer. To open the app, double-click <strong>mula.bat</strong> in the <strong>banding-harga</strong> folder and keep the black window open.</p><p class="empty">This page connects by itself once the app is running.</p></section>';
    setTimeout(start, 2000);
  }
}

function login() {
  $('#nav').hidden = true; $('#mode').hidden = true; $('#badge').hidden = true;
  main.innerHTML = `<section><h2>Log in</h2><form id="login"><label>App password<input type="password" name="password" autocomplete="current-password" required></label><div class="actions"><button class="primary">Log in</button></div></form></section>`;
  $('#login').onsubmit = (e) => { e.preventDefault(); run(async () => { await api('POST', '/login', { password: e.target.password.value }); await refresh(); }); };
}

function render() {
  const pending = state.items.filter((i) => i.status === 'pending').length;
  $('#nav').hidden = false;
  $('#nav').innerHTML = [['papan', 'Dashboard'], ['stok', 'Stock'], ['duit', 'Money'], ['barang', 'Products'], ['lulus', `Approvals${pending ? ` (${pending})` : ''}`], ['tetapan', 'Settings']].map(([k, l]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}>${l}</button>`).join('');
  const mode = $('#mode');
  mode.hidden = false;
  $('#badge').hidden = false; $('#badge').className = state.live ? 'live' : ''; $('#badge').textContent = state.live ? 'Live' : 'Simulation';
  mode.textContent = (state.live ? 'Live mode: approved products go straight onto the platform.' : 'Simulation mode: approving won\'t publish anything.') + (state.ebay.hasKeys ? '' : ' eBay prices are sample data until you add an API key.');
  const it = state.items.find((i) => i.id === openId);
  if (track.views[tab]) track.views[tab](); else if (tab === 'barang') it ? detail(it) : list(); else if (tab === 'lulus') approvals(); else settings();
}

function row(it) {
  const a = it.analysis; const p = a.chosen || a.recommended; const price = a.chosen ? it.listing.price : a.recommended?.price;
  return `<button class="row" data-open="${it.id}"><span><strong>${esc(it.name)}</strong><small>Sell on ${PLATFORM[it.target]} · <span class="${it.status === 'failed' ? 'bad' : ''}">${STATUS[it.status]}</span>${it.stock.moves ? ` · ${it.stock.onHand} in stock` : ''}</small></span><span>${p ? `<strong>${money(price, a.currency)}</strong><small>margin ${p.marginPct}%</small>` : '<small>No price yet</small>'}</span></button>`;
}

const BOX = '<svg viewBox="0 0 240 200" role="img" aria-label="No image yet"><path d="M120 20 210 60v84l-90 42-90-42V60z" fill="#d9dee1"/><path d="M120 100 210 60v84l-90 42z" fill="#b4bcc1"/><path d="M120 20 210 60l-90 40L30 60z" fill="#f3f5f6"/><path d="m75 40 90 40v26l-16 7V87L59 47z" fill="#f5700c"/></svg>';
const pic = (it) => (it?.listing.images[0] ? `<img src="${esc(it.listing.images[0])}" alt="${esc(it.name)}">` : BOX);

function hero(it, inside) {
  if (!it) return `<div class="hero"><div><h2>Compare first, then sell</h2><p>Compare eBay and Shopee prices, pick your margin, and approve every listing before it goes live.</p><button class="primary" data-add>Add product</button></div><figure class="stage">${BOX}<figcaption>Your first product goes here</figcaption></figure></div>`;
  const a = it.analysis; const l = it.listing; const p = a.chosen || a.recommended; const price = a.chosen ? l.price : a.recommended?.price;
  const many = state.items.length > 1; const next = state.items[(state.items.indexOf(it) + 1) % state.items.length];
  const locked = ['published', 'publishing'].includes(it.status);
  const market = a.market && p ? (a.market > price ? `<div class="was"><span class="mute">Market</span> <s>${money(a.market, a.currency)}</s></div>` : `<div class="mute">Market ${money(a.market, a.currency)}</div>${a.market < price ? '<div class="bad">Above market price</div>' : ''}`) : '';
  return `<div class="hero"><div>${many ? '<div class="arrows"><button class="round" data-step="-1" aria-label="Previous product">‹</button><button class="round" data-step="1" aria-label="Next product">›</button></div>' : ''}
    <h2>${esc(it.name)}</h2><p>Sell on ${PLATFORM[it.target]} · ${STATUS[it.status]}${it.listingUrl ? ` · <a href="${esc(it.listingUrl)}" target="_blank" rel="noopener noreferrer">View listing</a>` : ''}</p>
    ${inside ? '<button data-back>‹ All products</button>' : `<button class="primary" data-open="${it.id}">Open product ›</button>`}</div>
    <figure class="stage">${pic(it)}<figcaption>${p ? `Profit ${money(p.profitRm)}, margin ${p.marginPct}%` : 'Add costs to calculate profit'}</figcaption></figure>
    <div class="side">${p ? `<div class="mute">${a.chosen ? 'Chosen price' : 'Suggested price'}</div><div class="price">${money(price, a.currency)}</div>${market}` : ''}
    ${inside && a.options?.length ? `<p class="mute">Choose your margin:</p><div class="sizes">${a.options.map((o) => `<button data-price="${o.price}" aria-pressed="${o.price === l.price}" ${locked ? 'disabled' : ''}>${o.targetMargin}%</button>`).join('')}</div>` : ''}
    ${many ? `<button class="next" data-step="1" aria-label="Next: ${esc(next.name)}">${pic(next)}</button>` : ''}</div></div>`;
}

function list() {
  const shown = state.items.find((i) => i.id === heroId) || state.items[0];
  main.innerHTML = `${hero(shown, false)}<section><h2>Add a product</h2><form id="add" class="grid">
    <label class="wide">Product name<input name="name" required maxlength="200" placeholder="e.g. stainless steel lunch box"></label>
    <label>Sell on<select name="target"><option value="shopee">Shopee</option><option value="ebay">eBay</option></select></label>
    <label>Shopee price (RM)<input name="shopeePrice" type="number" step="0.01" min="0" inputmode="decimal"></label>
    <label class="wide">Shopee link<input name="shopeeUrl" type="url" placeholder="https://shopee.com.my/..."></label>
    <label class="wide">Image link (optional)<input name="image" type="url" placeholder="https://..."></label>
    <div class="actions wide"><button class="primary">Add and search eBay</button></div></form></section>
    <h2>Products</h2>${state.items.map(row).join('') || '<p class="mute">No products yet. Add one above to start comparing prices.</p>'}`;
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
  if (!a.ready) return '<p class="note">Enter your cost, or fill in the source platform price, to get price suggestions.</p>';
  if (a.verdict === 'impossible') return '<p class="note">Fees and margin add up to more than 100%. Check Settings.</p>';
  if (a.verdict === 'above-market') return `<p class="note">To make a ${state.settings.marginMin}% margin you would have to price above the market (${money(a.market, a.currency)}). This product will be hard to sell at that margin.</p>`;
  if (a.verdict === 'no-market') return '<p class="mute">No market price for this platform yet, so the suggestion uses the middle margin.</p>';
  return `<p class="good">At the market price of ${money(a.market, a.currency)} your margin is ${a.atMarket.marginPct}%.</p>`;
}

function detail(it) {
  const a = it.analysis; const l = it.listing; const done = ['published', 'publishing'].includes(it.status);
  const opts = a.options?.length ? `<div class="prices"><button type="button" class="best" data-price="${a.recommended.price}">Suggested<b>${money(a.recommended.price, a.currency)}</b><small>margin ${a.recommended.marginPct}% · profit ${money(a.recommended.profitRm)}</small></button>${a.options.map((o) => `<button type="button" data-price="${o.price}">Margin ${o.targetMargin}%<b>${money(o.price, a.currency)}</b><small>profit ${money(o.profitRm)}</small></button>`).join('')}</div>` : '';
  main.innerHTML = `${hero(it, true)}
  ${it.error ? `<p class="note">${esc(it.error)}</p>` : ''}
  <section><h3>Current eBay prices</h3>${it.ebaySource === 'demo' ? '<p class="note">Sample data, not real prices.</p>' : ''}
    ${it.ebayResults.length ? `<table><thead><tr><th>Listing</th><th>Price + shipping</th></tr></thead><tbody>${it.ebayResults.slice(0, 8).map((r) => `<tr><td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>` : esc(r.title)}</td><td>${money(r.totalUsd, 'USD')}<br><small>${money(r.totalUsd * state.settings.usdMyr)}</small></td></tr>`).join('')}</tbody></table><p>Median price: <strong>${money(a.ebayMedianUsd, 'USD')}</strong> <span class="mute">from ${it.ebayResults.length} listings. These are asking prices, not sold prices.</span></p>` : '<p class="mute">No results yet.</p>'}
    ${done ? '' : `<form id="search" class="actions"><label class="grow">Search terms<input name="q" value="${esc(it.ebayQuery || it.name)}"></label><button class="end">Search eBay</button></form>`}</section>
  <form id="edit"><fieldset ${done ? 'disabled' : ''}>
  <section><h3>Costs and platform</h3><div class="grid">
    <label>Sell on<select name="target"><option value="shopee" ${it.target === 'shopee' ? 'selected' : ''}>Shopee</option><option value="ebay" ${it.target === 'ebay' ? 'selected' : ''}>eBay</option></select></label>
    ${field('Shopee price (RM)', 'shopeePrice', it.shopeePrice, NUM)}
    ${field('Product cost (RM)', 'costRm', it.costRm, NUM, `Blank = use the ${it.target === 'ebay' ? 'Shopee price' : 'eBay median price'}`)}
    ${field('Shipping you pay (RM)', 'shippingRm', it.shippingRm, NUM)}
    ${field('Other costs (RM)', 'otherRm', it.otherRm, NUM, 'Import tax, packaging, ads')}
    ${field('Shopee link', 'shopeeUrl', it.shopeeUrl, 'type="url"')}</div>
    ${it.shopeeUrl ? `<p><a href="${esc(it.shopeeUrl)}" target="_blank" rel="noopener noreferrer">Open on Shopee</a></p>` : ''}
    <div class="actions"><button name="do" value="save">Save and recalculate</button></div></section>
  <section><h3>Suggested selling price on ${PLATFORM[it.target]}</h3>${a.ready ? `<p class="mute">Total cost ${money(a.totalCostRm)}, based on ${a.costFrom}. Margins are after platform fees.</p>` : ''}${verdict(a)}${opts}</section>
  <section><h3>Listing</h3>${it.target === 'ebay' ? '<p class="note">eBay doesn\'t allow buying an item from Shopee after you get an order and shipping it straight to the buyer. Use your own stock or a wholesale supplier.</p>' : ''}<div class="grid">
    <label class="wide">Title<input name="l.title" value="${esc(l.title)}" maxlength="${it.target === 'ebay' ? 80 : 120}"></label>
    <label class="wide">Description<textarea name="l.description">${esc(l.description)}</textarea></label>
    ${field(`Selling price (${a.currency})`, 'l.price', l.price, NUM)}
    ${field('Stock', 'l.stock', l.stock, 'type="number" min="1" step="1"')}
    ${field('Weight (kg)', 'l.weightKg', l.weightKg, NUM)}
    ${it.target === 'ebay' ? field('Brand', 'l.brand', l.brand, '', 'Blank = Unbranded') : ''}
    ${field('Category ID', 'l.categoryId', l.categoryId, 'inputmode="numeric"', 'Blank = platform suggests one')}
    <label class="wide">Image links, one per line<textarea name="l.images">${esc(l.images.join('\n'))}</textarea><small>Use your own photos, or ones you have permission to use.</small></label></div>
    ${a.chosen ? `<p>At the saved price of ${money(l.price, a.currency)}: profit <strong class="${a.chosen.profitRm > 0 ? 'good' : 'bad'}">${money(a.chosen.profitRm)}</strong>, margin ${a.chosen.marginPct}%.</p>` : ''}
    <div class="actions"><button name="do" value="submit" class="primary">Submit for approval</button><button name="do" value="save">Save draft</button></div></section></fieldset></form>
  <p><button class="danger" data-del="${it.id}">Delete product</button></p>`;
  if (done) return;
  $('#search').onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value; run(async () => { await saveForm(it.id); await api('POST', `/items/${it.id}/search`, { q }); await refresh(); }, e.submitter); };
  $('#edit').onsubmit = (e) => {
    e.preventDefault();
    const submit = e.submitter?.value === 'submit';
    run(async () => {
      await saveForm(it.id);
      if (submit) { try { await api('POST', `/items/${it.id}/submit`); tab = 'lulus'; } finally { await refresh(); } scrollTo(0, 0); } else { await refresh(); toast('Saved.'); }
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
  main.innerHTML = `<h2>Awaiting your approval</h2>${p.map((it) => { const a = it.analysis; const l = it.listing; return `<section><h3>${esc(l.title)}</h3>
    <p><strong>${money(l.price, a.currency)}</strong> on ${PLATFORM[it.target]} · stock ${l.stock}${a.chosen ? ` · profit ${money(a.chosen.profitRm)} (${a.chosen.marginPct}%)` : ''}</p>
    ${a.chosen && a.chosen.marginPct < state.settings.marginMin ? `<p class="note">Margin is below ${state.settings.marginMin}%.</p>` : ''}
    <p class="desc">${esc(l.description)}</p><p class="mute">${l.images.length} image${l.images.length === 1 ? '' : 's'}${l.weightKg ? ` · ${l.weightKg} kg` : ''} · category ${l.categoryId || 'suggested by platform'}</p>
    ${l.images.map((u) => `<p><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a></p>`).join('')}
    <div class="actions"><button class="primary" data-approve="${it.id}">${state.live ? 'Approve and publish' : 'Approve (simulation)'}</button><button data-reject="${it.id}">Return to draft</button></div></section>`; }).join('') || '<p class="mute">Nothing is waiting. Open a product and press "Submit for approval".</p>'}`;
}

function settings() {
  const s = state.settings;
  const conn = (k) => { const c = state[k]; return `<h3>${PLATFORM[k]}</h3><p>${c.connected ? '<span class="good">Account connected.</span>' : c.canConnect ? 'Keys found, account not connected yet.' : 'API keys are incomplete. Follow PANDUAN.md.'}</p>${c.canConnect ? `<div class="actions"><button data-connect="${k}">Open login for ${PLATFORM[k]}</button></div><form data-finish="${k}" class="actions"><label class="grow">Paste the full URL after logging in<input name="url" required autocomplete="off"></label><button class="end">Connect</button></form>` : ''}`; };
  main.innerHTML = `<h2>Settings</h2><form id="set"><section><h3>Margin and exchange rate</h3><div class="grid">
    ${field('Minimum margin (%)', 'marginMin', s.marginMin, NUM)}${field('Maximum margin (%)', 'marginMax', s.marginMax, NUM)}
    ${field('Low stock alert (units)', 'lowStock', s.lowStock, NUM, 'Warn me at or below this')}${field('US$1 = RM', 'usdMyr', s.usdMyr, NUM, s.usdMyrDate ? `Rate from ${esc(s.usdMyrDate)}` : 'Entered manually')}</div>
    <div class="actions"><button type="button" data-rate>Get latest rate</button></div></section>
    <section><h3>Platform fees</h3><p class="note">The default fees are estimates. Replace them with the actual fees on your account, because they directly change the profit shown.</p><div class="grid">
    ${field('eBay fee (%)', 'ebayFeePct', s.ebayFeePct, NUM)}${field('USD to RM conversion cost (%)', 'ebayFxPct', s.ebayFxPct, NUM)}${field('eBay fixed fee (US$)', 'ebayFixedUsd', s.ebayFixedUsd, NUM)}
    ${field('Shopee fee (%)', 'shopeeFeePct', s.shopeeFeePct, NUM)}${field('Shopee fixed fee (RM)', 'shopeeFixedRm', s.shopeeFixedRm, NUM)}</div>
    <div class="actions"><button class="primary">Save settings</button></div></section></form>
    <section>${conn('ebay')}</section><section>${conn('shopee')}</section>`;
  $('#set').onsubmit = (e) => { e.preventDefault(); run(async () => { await api('POST', '/settings', Object.fromEntries(new FormData(e.target))); await refresh(); toast('Settings saved.'); }, e.submitter); };
  document.querySelectorAll('[data-finish]').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); run(async () => { await api('POST', `/connect/${f.dataset.finish}`, { url: f.url.value }); await refresh(); toast('Account connected.'); }, e.submitter); }; });
}

function confirmBox(title, text, yes, fn) {
  dialog.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button class="primary" id="yes">${esc(yes)}</button><button id="no">Cancel</button></div>`;
  $('#no').onclick = () => dialog.close();
  $('#yes').onclick = (e) => run(async () => { try { await fn(); } finally { dialog.close(); await refresh(); } }, e.currentTarget);
  dialog.showModal();
}

const track = createTrack({ $, esc, money, api, run, refresh, toast, confirmBox, getState: () => state });

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (track.click(b)) return;
  const d = b.dataset; const it = state?.items.find((i) => i.id === (d.approve || d.reject || d.del));
  if (d.period) { period = d.period; run(refresh); }
  else if (d.tab) { tab = d.tab; openId = null; run(refresh); }
  else if (d.open) { tab = 'barang'; openId = d.open; render(); scrollTo(0, 0); }
  else if ('back' in d) { heroId = openId; openId = null; render(); }
  else if ('add' in d) $('#add [name=name]').focus();
  else if (d.step) {
    const n = state.items.length; const at = Math.max(0, state.items.findIndex((i) => i.id === (openId || heroId)));
    const id = state.items[(at + Number(d.step) + n) % n].id;
    if (openId) openId = id; else heroId = id;
    render();
  }
  else if (d.price) { $('[name="l.price"]').value = d.price; run(async () => { await saveForm(openId); await refresh(); toast('Price selected and saved.'); }); }
  else if ('rate' in d) run(async () => { await api('POST', '/rate'); await refresh(); toast('Rate updated.'); }, b);
  else if (d.connect) { const w = open('', '_blank'); if (w) w.opener = null; run(async () => { try { const { url } = await api('GET', `/connect/${d.connect}`); if (w) w.location = url; else location = url; } catch (x) { w?.close(); throw x; } }, b); }
  else if (d.reject) run(async () => { await api('POST', `/items/${it.id}/reject`); await refresh(); }, b);
  else if (d.del) confirmBox('Delete product?', `"${it.name}" will be removed from this app and can\'t be recovered. Listings already on the platform aren\'t affected.`, 'Delete', async () => { await api('DELETE', `/items/${it.id}`); openId = null; });
  else if (d.approve) confirmBox(state.live ? 'Publish now?' : 'Run simulation?', `${it.listing.title}: ${money(it.listing.price, it.analysis.currency)}, stock ${it.listing.stock}, on ${PLATFORM[it.target]}.`, state.live ? 'Yes, publish' : 'Yes, simulate', async () => {
    const r = await api('POST', `/items/${it.id}/approve`, { hash: it.hash });
    openId = it.id; tab = 'barang';
    toast(r.status === 'published' ? 'Now live on the platform.' : r.status === 'simulated' ? 'Simulation passed. Nothing was published.' : `Failed: ${r.error}`);
  });
});

// Gambar yang tak dapat dibuka diganti dengan kotak.
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.outerHTML = BOX; }, true);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
start();
