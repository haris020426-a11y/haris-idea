// Aliran utama: semak harga, buat keputusan, siapkan listing, luluskan.
const PLATFORM = { ebay: 'eBay', shopee: 'Shopee' };
const STATUS = { pending: 'Awaiting approval', publishing: 'Publishing', published: 'Live', simulated: 'Simulation passed', failed: 'Publish failed' };
const LEVEL = { go: '✓', thin: '!', no: '✕', wait: '?' };
const NUM = 'type="number" step="any" min="0" inputmode="decimal"';
const BASIC = ['Brand', 'Type', 'Color', 'Material', 'Size'];
import { preparePhoto } from './photo.js';
import { bones, checkTag, ofItem, pushTag, recall, remember, saleDates, saleLine, HOWTO, SHOP, shopList, shopPrice, sortBox, sortBy, why, web } from './ui.js';
import { createBulk, fromBox, newYork, toBox, waiting, when } from './bulk.js';

const BOX = '<svg viewBox="0 0 240 200" role="img" aria-label="No photo yet"><path d="M120 20 210 60v84l-90 42-90-42V60z" fill="#d9dee1"/><path d="M120 100 210 60v84l-90 42z" fill="#b4bcc1"/><path d="M120 20 210 60l-90 40L30 60z" fill="#f3f5f6"/><path d="m75 40 90 40v26l-16 7V87L59 47z" fill="#5d676f"/></svg>';

// Harga Shopee yang dah lama tak disemak, untuk barang yang kau teruskan.
const usedOffer = (it) => it.shopeeOffers.find((o) => o.id === it.shopeeUsed);
const checkedAt = (it) => usedOffer(it)?.at || it.createdAt;
export const stale = (it) => it.decision === 'proceed' && Boolean(usedOffer(it)) && Date.now() - Date.parse(checkedAt(it)) > 7 * 864e5;
const ago = (iso) => { const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };

export function createProducts({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, go, visit }) {
  const main = $('#main'); const dialog = $('#dialog');
  let openId = null; let filter = 'all'; let saving = Promise.resolve(); let down = false; let photos = []; let mode = null; const work = new Map(); // kerja gambar AI, ikut alamat gambar
  for (const [t, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) document.addEventListener(t, () => { down = v; }, true);

  const items = () => getState().items;
  const current = () => items().find((i) => i.id === openId);
  const put = (it) => { const a = items(); const n = a.findIndex((i) => i.id === it.id); if (n >= 0) a[n] = it; return it; };
  const img = (src, alt = '') => `<img src="${esc(web(src))}" alt="${esc(alt)}" loading="lazy">`;
  const pic = (it) => (it?.listing.images[0] ? img(it.listing.images[0], it.name) : BOX);
  const ext = (url, text, cls = '') => `<a class="${cls}" href="${esc(web(url))}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const stage = (it) => (waiting(it) ? 'Scheduled' : it.status !== 'draft' ? STATUS[it.status] : it.decision === 'skipped' ? 'Skipped' : it.decision === 'proceed' ? (it.unlisted ? 'Unlisted' : 'Preparing listing') : 'To decide');
  const locked = (it) => ['published', 'publishing'].includes(it.status);
  const price = (it) => { const a = it.analysis; return a.chosen ? { v: it.listing.price, ...a.chosen, label: 'Your price' } : a.recommended ? { v: a.recommended.price, ...a.recommended, label: 'Suggested price' } : null; };
  const field = (label, name, value, attrs = '', hint = '') => `<label>${label}<input name="${esc(name)}" value="${esc(value)}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;

  const roi = (p) => (p?.roiPct == null ? '' : ` · ROI ${p.roiPct}%`);
  const goalText = (s) => (s.goalKind ? `${s.goalKind === 'roi' ? 'ROI' : 'Margin'} ${s.goalPct}%` : `Auto, ${s.marginMin}–${s.marginMax}% margin`);

  // ---------- Senarai ----------
  const GROUP = { all: ['All', () => true], decide: ['To decide', (i) => !i.decision], listing: ['Listing', (i) => i.decision === 'proceed' && i.status !== 'published'], live: ['Live', (i) => i.status === 'published'], check: ['Check Shopee', stale], skipped: ['Skipped', (i) => i.decision === 'skipped'] };
  function card(it) {
    const p = price(it); const a = it.analysis;
    return `<button class="card" data-open="${it.id}"><span class="thumb">${pic(it)}</span><span class="card-body"><span class="tag ${it.status === 'failed' ? 'late' : it.status === 'published' ? 'ok' : ''}">${stage(it)}</span><strong>${esc(it.name)}</strong>
      <span class="card-foot">${p ? `<b>${money(p.v, a.currency)}</b><small class="${p.profitRm > 0 ? 'good' : 'bad'}">${money(p.profitRm)} profit · ${p.marginPct}% margin${roi(p)}</small>${it.sale?.last || it.sale?.own ? saleLine(it.sale) : ''}` : '<small>Add a cost to see the profit</small>'}</span></span></button>`;
  }
  // Barang dari Shopee ditunjuk dulu. Disimpan hanya bila kau tekan.
  async function incoming(text) {
    const g = await api('POST', '/share', { text }); const m = g.match;
    dialog.className = '';
    dialog.innerHTML = `<h2>From Shopee</h2><p class="mute">Check these first. Nothing is saved until you press a button below.</p><form id="in"><div class="grid">
      ${field('Product name', 'name', g.name, 'required maxlength="200"').replace('<label>', '<label class="wide">')}
      ${field('Shopee price (RM)', 'price', g.priceRm ?? '', `${NUM}${m ? ' required' : ''}`, g.priceRm ? '' : 'Type the price you see on Shopee')}
      ${field('Shopee link', 'url', g.url, 'type="url" placeholder="https://"')}</div>
      ${m ? `<p class="hint">You already have this: ${esc(m.name)}${m.priceRm ? `, saved at ${money(m.priceRm)}` : ''}.</p>` : ''}
      <div class="actions">${m ? '<button class="primary" value="update">Update its Shopee price</button><button value="add" formnovalidate>Add as a new product</button>' : '<button class="primary" value="add">Add and compare</button>'}<button type="button" data-close>Cancel</button></div></form>`;
    $('#in').onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); run(async () => {
      if (e.submitter?.value === 'update') { await api('POST', `/items/${m.id}/recheck`, { price: v.price, url: v.url }); openId = m.id; dialog.close(); go('barang'); await refresh(); toast('Shopee price updated. Your listing hasn\'t changed.'); }
      else { await create({ name: v.name, shopeePrice: v.price, shopeeUrl: v.url, target: 'ebay' }, () => dialog.close()); }
      scrollTo(0, 0);
    }, e.submitter); };
    if (!dialog.open) dialog.showModal();
  }
  async function create(body, done) {
    const s = getState(); const it = await api('POST', '/items', body); openId = it.id; done?.(); go('barang');
    const jobs = [s.ebay.hasKeys && api('POST', `/items/${it.id}/search`, {}), s.affiliate.hasKeys && api('POST', `/items/${it.id}/shopee`, {})].filter(Boolean);
    const bad = (await Promise.allSettled(jobs)).find((r) => r.status === 'rejected');
    await refresh(); scrollTo(0, 0);
    if (bad) toast(bad.reason.message);
  }
  let order = recall('barang', 'newest'); let shown = 24;
  function cards() {
    const all = sortBy(items().filter(GROUP[filter][1]), order, ofItem); if (!all.length) return '<p class="mute">Nothing here right now.</p>';
    return `<div class="cards">${all.slice(0, shown).map(card).join('')}</div>${all.length > shown ? `<button data-cards>Show ${Math.min(24, all.length - shown)} more of ${all.length - shown}</button>` : ''}`;
  }
  main.addEventListener('change', (e) => { if (e.target.dataset?.sort !== 'barang') return; order = e.target.value; remember('barang', order); shown = 24; $('#cards').innerHTML = cards(); });
  let sums = {}; // nombor dalam kalkulator, diingat semasa app terbuka
  function home() {
    const all = items(); const s = getState();
    head('Price check');
    main.innerHTML = `<div class="hero home"><div><h2>Check the price. Decide. List it.</h2><p>Compare eBay and Shopee, see the profit you would keep, then ${s.phone ? 'get a finished listing ready to copy into eBay' : 'send a finished listing to your eBay store'}.</p>
      <form id="check"><label for="q">What do you want to sell?</label><div class="search"><input id="q" name="name" required maxlength="2000" autocomplete="off" placeholder="Name or Shopee link"><button class="primary">Check price</button></div></form>
      <div class="actions"><button data-paste>Paste from Shopee</button>${ext('https://shopee.com.my', 'Open Shopee ↗', 'btn')}</div><p class="mute">In Shopee, press Share and copy the link${s.phone ? '' : ', or choose Price Compare if you installed this app on Android'}. You confirm the details before anything is saved.</p></div>
      <figure class="stage">${pic(all.find((i) => i.listing.images[0]))}</figure></div>
      <section id="calc"><h3>Profit calculator</h3><p class="mute">Type the numbers and see the profit straight away. Nothing is saved. Fees and exchange rate come from Settings.</p><form class="grid" id="sums">${[['costRm', 'Product cost (RM)'], ['shippingRm', 'Shipping cost (RM)'], ['otherRm', 'Packaging and other (RM)'], ['price', 'Your price (US$)'], ['market', 'eBay price now (US$)']].map(([k, l]) => `<label>${l}<input name="${k}" type="number" step="any" min="0" inputmode="decimal" value="${esc(sums[k] ?? '')}"></label>`).join('')}</form><div id="answer" aria-live="polite"></div></section>
      ${all.length ? `<div class="bar"><h2>Your products</h2><div class="seg">${Object.entries(GROUP).filter(([k, [, f]]) => k !== 'check' || k === filter || all.some(f)).map(([k, [l, f]]) => `<button data-group="${k}" aria-pressed="${k === filter}">${l} ${all.filter(f).length}</button>`).join('')}</div>${all.length > 1 ? sortBox('barang', ['newest', 'push', 'last', 'roi', 'profit', 'low', 'high'], order) : ''}</div><div id="cards">${cards()}</div>`
    : `<ol class="how"><li><strong>Compare</strong>See eBay and Shopee prices next to each other.</li><li><strong>Decide</strong>The app works out fees, profit and a price for your ${s.settings.marginMin}–${s.settings.marginMax}% margin. Proceed or skip.</li><li><strong>${s.phone ? 'Copy' : 'Publish'}</strong>${s.phone ? 'It writes the listing and you add photos. Copy it into the eBay app when it looks right.' : 'It writes the listing, you add photos, and it goes to eBay only after you approve.'}</li></ol>`}`;
    const form = $('#sums'); let wait = 0; let turn = 0;
    const count = async () => {
      sums = Object.fromEntries(new FormData(form)); const mine = ++turn;
      try { const c = await api('POST', '/calc', sums); if (mine === turn && form.isConnected) $('#answer').innerHTML = c.need ? '<p class="mute">Enter the product cost to start. Leave your price empty and the app suggests one.</p>' : `${c.own ? '' : `<p class="hint">Suggested price: <strong>${money(c.price, 'USD')}</strong>, about ${money(c.price * s.settings.usdMyr)}.</p>`}${book(c)}`; } catch (e) { if (mine === turn && form.isConnected) $('#answer').innerHTML = `<p class="hint">${esc(e.message)}</p>`; }
    };
    form.oninput = () => { clearTimeout(wait); wait = setTimeout(count, 250); }; form.onsubmit = (e) => { e.preventDefault(); count(); }; count();
    $('#check').onsubmit = (e) => { e.preventDefault(); run(async () => {
      const q = e.target.q.value;
      if (/https?:\/\/|\bRM\s*\d/i.test(q)) await incoming(q); else await create({ name: q, target: 'ebay' });
    }, e.submitter); };
  }

  // ---------- Bahagian halaman produk ----------
  function hero(it) {
    const a = it.analysis; const p = price(it); const many = items().length > 1;
    const market = a.market && p ? (a.market > p.v ? `<div class="was"><span class="mute">Market</span> <s>${money(a.market, a.currency)}</s></div>` : `<div class="mute">Market ${money(a.market, a.currency)}</div>${a.market < p.v ? '<div class="bad">Above market price</div>' : ''}`) : '';
    return `<div><div class="arrows"><button class="round" data-home aria-label="Back to all products">←</button>${many ? '<button class="round" data-step="-1" aria-label="Previous product">‹</button><button class="round" data-step="1" aria-label="Next product">›</button>' : ''}</div>
      <h2>${esc(it.name)}</h2><p>${PLATFORM[it.target]} · ${stage(it)}${it.listingUrl && !waiting(it) ? ` · ${ext(it.listingUrl, 'View listing ↗')}` : ''}${it.unlisted ? ` · taken off eBay ${when(it.unlisted.at)}` : ''}</p></div>
      <figure class="stage">${pic(it)}<figcaption>${p ? `Profit ${money(p.profitRm)}, margin ${p.marginPct}%${p.roiPct == null ? '' : `, ROI ${p.roiPct}%`}` : 'Add your cost to see the profit'}</figcaption></figure>
      <div class="side">${p ? `<div class="mute">${p.label}</div><div class="price">${money(p.v, a.currency)}</div>${a.currency === 'USD' ? `<div class="mute">about ${money(p.revenueRm)}</div>` : ''}${market}` : ''}
      ${a.options?.length ? `<p class="mute">Choose your margin:</p><div class="sizes">${a.options.map((o) => `<button data-price="${o.price}" aria-pressed="${o.price === it.listing.price}" ${locked(it) ? 'disabled' : ''}>${o.targetMargin}%</button>`).join('')}${a.general ? `<button data-price="${a.general.price}" aria-pressed="${a.general.price === it.listing.price}" ${locked(it) ? 'disabled' : ''}>${a.general.kind === 'roi' ? 'ROI ' : ''}${a.general.pct}%</button>` : ''}</div>` : ''}
      <button class="goal" data-goal>General: ${goalText(getState().settings)} ✎</button></div>`;
  }
  function steps(it) {
    const done = [it.analysis.ebayUsd !== null && it.analysis.ready, it.decision === 'proceed', it.decision === 'proceed' && !it.missing.length, ['published', 'simulated'].includes(it.status)];
    const at = done.findIndex((x) => !x);
    return ['Compare', 'Decide', 'Listing', byHand(it) ? 'Copy' : 'Approve'].map((l, i) => `<li class="${done[i] ? 'done' : ''}" ${i === at ? 'aria-current="step"' : ''}><span aria-hidden="true">${done[i] ? '✓' : i + 1}</span>${l}</li>`).join('');
  }
  const offer = (it, o, kind) => {
    const used = o.id === it.shopeeUsed; const lock = locked(it);
    return `<li class="${used ? 'used' : ''}"><span class="mini">${o.image ? img(o.image) : BOX}</span><span class="offer-name">${o.url ? ext(o.url, esc(o.title)) : esc(o.title)}</span>
      <span class="amount"><strong>${kind === 'ebay' ? money(o.totalUsd, 'USD') : money(o.priceRm)}</strong><small>${kind === 'ebay' ? `${money(o.totalUsd * getState().settings.usdMyr)}${o.sold ? `<br>Sold ${o.sold.slice(8)}/${o.sold.slice(5, 7)}` : ''}` : ''}</small></span>
      ${kind === 'shopee' ? `<button class="pill" data-use="${o.id}" ${used || lock ? 'disabled' : ''}>${used ? '✓ Using' : 'Use'}</button>` : ''}<button class="x" data-drop="${o.id}" ${lock ? 'disabled' : ''} aria-label="Remove ${esc(o.title)}">×</button></li>`;
  };
  const offers = (it, list, kind) => (list.length ? `<ul class="offers">${list.slice(0, 5).map((o) => offer(it, o, kind)).join('')}</ul>${list.length > 5 ? `<details><summary>Show ${list.length - 5} more</summary><ul class="offers">${list.slice(5).map((o) => offer(it, o, kind)).join('')}</ul></details>` : ''}` : '');
  function compare(it) {
    const s = getState(); const a = it.analysis; const q = encodeURIComponent(it.ebayQuery || it.name); const lock = locked(it) ? 'disabled' : '';
    const used = it.shopeeOffers.find((o) => o.id === it.shopeeUsed);
    const ebay = `https://www.ebay.com/sch/i.html?_nkw=${q}&LH_BIN=1&LH_ItemCondition=1000`;
    return `<section class="market"><div class="bar"><h3>eBay</h3>${it.ebaySource === 'demo' ? '<span class="tag late">Sample prices</span>' : ''}</div>
        <div class="big">${a.ebayUsd === null ? '–' : money(a.ebayUsd, 'USD')}</div><p class="mute">${a.ebay ? `Average price, shipping included. ${a.ebay.count} ${it.ebayResults.every((x) => x.sold) ? 'sold item' : 'listing'}${a.ebay.count === 1 ? '' : 's'} from ${money(a.ebay.low, 'USD')} to ${money(a.ebay.high, 'USD')}.` : 'No eBay prices yet.'}</p>
        <div class="actions">${ext(ebay, 'Open on eBay ↗', 'btn')}${ext(ebay + '&LH_Sold=1&LH_Complete=1', 'See sold prices ↗', 'btn')}</div>
        ${s.ebay.hasKeys ? `<form data-search="search" class="search"><input name="q" value="${esc(it.ebayQuery || it.name)}" aria-label="eBay search words" ${lock}><button ${lock}>Search</button></form>` : ''}
        ${offers(it, it.ebayResults, 'ebay')}
        <details ${a.ebay || s.ebay.hasKeys ? '' : 'open'}><summary>Add an eBay price yourself</summary><form data-offer="ebay" class="grid"><label>Price (US$)<input name="price" ${NUM} required ${lock}></label><label>Shipping (US$)<input name="shipping" ${NUM} ${lock}></label><label class="wide">Link (optional)<input name="url" type="url" placeholder="https://" ${lock}></label><button class="wide" ${lock}>Add eBay price</button></form></details>
        ${s.ebay.hasKeys ? '' : s.phone ? (a.ebay ? '' : '<p class="mute"><button class="link" data-sample>Try it with sample prices</button></p>') : `<p class="mute">Add your eBay keys in <button class="link" data-tab="tetapan">Settings</button> to fill this in automatically${a.ebay ? '' : ', or <button class="link" data-sample>try it with sample prices</button>'}.</p>`}</section>
      <section class="market"><div class="bar"><h3>Shopee</h3></div>
        <div class="big">${used ? money(used.priceRm) : '–'}</div>${shopList(used, esc, money)}<p class="mute">${used ? `${used.from?.length > 1 ? 'The average price.' : 'The price you picked.'} It is used as your cost until you enter your own.` : it.shopeeOffers.length ? 'Press Use on the item that matches yours.' : 'No Shopee prices yet.'}</p>
        <div class="actions">${ext(`https://shopee.com.my/search?keyword=${encodeURIComponent(it.name)}`, 'Open on Shopee ↗', 'btn')}${it.shopeeUrl && !used ? ext(it.shopeeUrl, 'Open your link ↗', 'btn') : ''}</div>
        ${s.affiliate.hasKeys ? `<form data-search="shopee" class="search"><input name="q" value="${esc(it.name)}" aria-label="Shopee search words" ${lock}><button ${lock}>Search</button></form>` : ''}
        ${used ? recheck(it, used) : ''}${offers(it, it.shopeeOffers, 'shopee')}
        <details ${it.shopeeOffers.length || s.affiliate.hasKeys ? '' : 'open'}><summary>Add Shopee prices</summary><p class="mute">${HOWTO.replace('Find on Shopee', 'Open on Shopee')}</p><form data-offer="shopee" class="grid"><label>Shopee page or prices (RM)<input name="price" ${SHOP} required ${lock}></label><label>Link (optional)<input name="url" type="url" placeholder="https://shopee.com.my/…" value="${it.shopeeOffers.length ? '' : esc(it.shopeeUrl)}" ${lock}></label><button class="wide" ${lock}>Add Shopee price</button></form></details></section>`;
  }
  // Semak semula dengan Shopee. Dibenarkan juga untuk listing yang dah live, sebab listing tak berubah.
  function recheck(it, used) {
    const a = it.analysis; const w = it.shopeeWas; const min = getState().settings.marginMin; const diff = w ? Math.round((used.priceRm - w.priceRm) * 100) / 100 : 0;
    const low = it.decision === 'proceed' && a.chosen && a.chosen.marginPct < min && a.options?.[0];
    return `<div class="again"><p><strong>Checked ${ago(checkedAt(it))}${stale(it) ? ' <span class="tag late">! Check again</span>' : ''}</strong>${w ? `<small>${diff ? `${diff > 0 ? 'Up' : 'Down'} ${money(Math.abs(diff))} from ${money(w.priceRm)}` : 'Same price as last time'}</small>` : ''}</p>
      ${low ? `<p class="hint">Your margin at this selling price is ${a.chosen.marginPct}%, below your ${min}% target. ${money(low.price, a.currency)} would bring it back to ${low.targetMargin}%.${it.status === 'published' ? ` Change it on ${PLATFORM[it.target]} if you agree.` : ' Choose it above if you agree.'}</p>` : ''}
      ${used.url ? ext(used.url, 'Open this item on Shopee ↗', 'btn') : ''}<form data-recheck class="search"><input name="price" ${SHOP} required aria-label="Shopee page or prices now (RM)" placeholder="Paste page or price now (RM)"><button>Update price</button></form></div>`;
  }
  function range(it) {
    const a = it.analysis; const p = price(it); if (!a.ebay || !p || it.target !== 'ebay' || !a.breakEven) return '';
    const lo = Math.min(a.ebay.low, a.breakEven, p.v); const hi = Math.max(a.ebay.high, a.breakEven, p.v); const x = (v) => 2 + (hi > lo ? (v - lo) / (hi - lo) : 0.5) * 96;
    return `<svg class="range" height="34" role="img" aria-label="eBay range ${money(a.ebay.low, 'USD')} to ${money(a.ebay.high, 'USD')}, break-even ${money(a.breakEven, 'USD')}, your price ${money(p.v, 'USD')}"><rect x="2%" y="15" width="96%" height="4" rx="2" class="r-base"/><rect x="${x(a.ebay.low)}%" y="12" width="${Math.max(0.8, x(a.ebay.high) - x(a.ebay.low))}%" height="10" rx="5" class="r-market"/><rect x="${x(a.breakEven)}%" y="5" width="3" height="24" rx="1.5" class="r-even"/><circle cx="${x(p.v)}%" cy="17" r="9" class="r-price"/></svg>
      <p class="keys"><span><i class="r-price"></i>${p.label} ${money(p.v, 'USD')}</span><span><i class="r-market"></i>eBay listings</span><span><i class="r-even"></i>Break-even ${money(a.breakEven, 'USD')}</span></p>`;
  }
  function verdict(it) {
    const v = it.advice; const a = it.analysis; const p = price(it);
    return `<div class="verdict ${v.level}"><span class="mark" aria-hidden="true">${LEVEL[v.level]}</span><div><h3>${v.title}</h3><p>${v.text}</p></div></div>
      ${p ? `<dl class="sum"><div><dt>${p.label}</dt><dd>${money(p.v, a.currency)}</dd></div><div><dt>In ringgit</dt><dd>${money(p.revenueRm)}</dd></div><div><dt>Platform fees (estimate)</dt><dd>−${money(p.feesRm)}</dd></div>${p.dutyRm ? `<div><dt>US import duty (estimate)</dt><dd>−${money(p.dutyRm)}</dd></div>` : ''}<div><dt>Product and other costs</dt><dd>−${money(a.totalCostRm - a.shipRm - (a.postRm || 0))}</dd></div>${a.postRm > 0 ? `<div><dt>Shopee delivery in Malaysia</dt><dd>−${money(a.postRm)}</dd></div>` : ''}<div><dt>Shipping${a.ship && !a.ship.manual && a.shipRm ? `, SpeedPAK${a.ship.confirmed ? '' : ' (estimate)'}` : ''}</dt><dd>${a.shipRm ? `−${money(a.shipRm)}` : '–'}</dd></div><div class="total"><dt>You keep</dt><dd class="${p.profitRm > 0 ? 'good' : 'bad'}">${money(p.profitRm)} <small>${p.marginPct}% margin</small></dd></div>${p.roiPct == null ? '' : `<div><dt>ROI, profit for every RM100 you spend</dt><dd class="${p.roiPct > 0 ? 'good' : 'bad'}">${p.roiPct}%</dd></div>`}</dl>${range(it)}` : ''}
      ${v.warn.map((w) => `<p class="hint">${w}</p>`).join('')}
      ${it.decision === 'proceed' || locked(it) ? '' : `<div class="actions choose"><button class="primary go" data-proceed>${it.decision === 'skipped' ? 'Proceed after all' : `Proceed: build ${PLATFORM[it.target]} listing`}</button>${it.decision === 'skipped' ? '<span class="mute">You skipped this product.</span>' : '<button data-skip>Skip it</button>'}</div>`}`;
  }
  // Pengiraan untung rugi kau: apa yang sampai, apa yang keluar, titik pulang modal, dan banding dengan pasaran.
  function book(c) {
    if (!c) return '';
    const line = (name, value, tone = '') => `<div><dt>${name}</dt><dd class="${tone}">${value}</dd></div>`; const tone = c.profitRm > 0 ? 'good' : 'bad';
    return `<div class="bar"><h3>Profit and loss</h3>${checkTag(c)}</div><dl class="sum">${line('You receive, after fees', money(c.receivedRm))}${line('You spend, item and shipping', `−${money(c.spentRm)}`)}<div class="total"><dt>Profit</dt><dd class="${tone}">${money(c.profitRm)}</dd></div>${line('Kept from what you receive', `${c.keepPct}%`, tone)}${line('Return on what you spend (ROI)', `${c.roiPct}%`, tone)}${line('Break-even price', money(c.breakEven, 'USD'))}${c.goalPrice ? line(`Price to keep ${c.goalPct}%`, money(c.goalPrice, 'USD')) : ''}${c.market === null ? '' : `${line('Compared with the eBay price', `${Math.round(c.marketPct) > 0 ? '+' : Math.round(c.marketPct) < 0 ? '−' : ''}${Math.abs(Math.round(c.marketPct))}%`)}${line('Profit at the eBay price', money(c.atMarketRm), c.atMarketRm > 0 ? 'good' : 'bad')}`}</dl>
      <ul class="risks notes">${c.notes.map((n) => `<li class="state ${n.level}"><b aria-hidden="true">${{ ok: '✓', care: '!', stop: '✕' }[n.level]}</b><span>${esc(n.text)}</span></li>`).join('')}</ul>`;
  }
  function lastSold(it) {
    const s = it.sale; if (!s) return '';
    const known = s.last || s.own || s.watch;
    return `<div class="bar"><h3>When it last sold</h3>${pushTag(s.push)}</div><p>${saleLine(s)}</p>${s.monthly !== null || s.sold ? `<p class="mute">${[s.sold ? `About ${s.sold.toLocaleString('en-MY')} sold on eBay so far` : '', s.monthly !== null ? `about ${s.monthly.toLocaleString('en-MY')} a month` : ''].filter(Boolean).join(', ')}.</p>` : ''}
      <p class="mute">Priority ${s.push.score} of 100: ${why(s.push)}.</p>${saleDates(s)}${known ? '' : `<p class="mute">eBay doesn't give sale dates to apps. Open ${ext(`https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(it.ebayQuery || it.name)}&LH_Sold=1&LH_Complete=1`, 'sold items on eBay ↗')} to see them, or add the page in Best sellers.</p>`}`;
  }
  const weightHint = (it) => (it.analysis.ship?.guess ? `${it.analysis.ship.guess.kg} estimated` : '');
  const shipHint = (it) => (it.analysis.ship?.rateRm ? `${it.analysis.ship.rateRm.toFixed(2)} SpeedPAK` : '');
  // Berat dianggar oleh app, tapi kau yang sahkan. Kos pos ikut kadar Orange Connex.
  function shipping(it) {
    const h = it.analysis.ship; if (!h) return '';
    const g = h.guess; const lock = locked(it); const r = getState().rates;
    const calc = ext(r.link, 'Orange Connex calculator ↗');
    const cost = h.manual ? `<p>Using the ${money(it.shippingRm)} you entered.${h.rateRm ? ` SpeedPAK would be ${money(h.rateRm)} at ${h.kg} kg.` : ''}</p>`
      : h.rateRm ? `<p><strong>${money(h.rateRm)}</strong> to the US at ${h.kg} kg${h.range && h.range[0] !== h.range[1] ? `<small>${h.range[1] ? `Between ${money(h.range[0])} and ${money(h.range[1])}, depending on the real weight` : `From ${money(h.range[0])}, and could go over the 5 kg limit`}</small>` : ''}</p>`
        : h.over ? `<p>${h.big ? 'Too big for this service' : `Over the ${r.maxKg} kg limit for this service`}. Get a FedEx or DHL price from the ${calc} and enter it above.</p>` : '<p>Enter the packed weight to see the shipping cost.</p>';
    return `<div class="again"><h4>Shipping with SpeedPAK ${h.confirmed ? '<span class="tag ok">✓ Weight confirmed</span>' : h.safe ? '<span class="tag">Estimated weight</span>' : '<span class="tag late">! Weigh this one</span>'}</h4>${cost}
      ${h.confirmed ? '' : `<p class="mute">${esc(g.why)} Likely ${g.low} to ${g.high} kg packed.${h.manual ? '' : h.safe ? ' You don\'t need to enter a weight: you still make a profit at the heaviest end.' : ' At the heaviest end you would lose money at this price.'}</p>${lock || h.safe ? '' : `<button type="button" data-weight="${g.kg}">Confirm ${g.kg} kg</button>`}`}
      <p class="mute">Via Quantium, by actual weight. Longest side up to 60 cm, and length + width + height up to 90 cm. Rates checked ${esc(r.checked)} on the ${calc}. Peak season and other surcharges can be added to your bill.</p></div>`;
  }
  const costs = (it) => `<form id="costs"><fieldset ${locked(it) ? 'disabled' : ''}><h3>Your costs</h3><div class="grid two">
      ${field('Product cost (RM)', 'costRm', it.costRm, `${NUM} placeholder="${it.target === 'ebay' && it.shopeePrice ? `${it.shopeePrice.toFixed(2)} from Shopee` : ''}"`)}
      ${it.target === 'ebay' ? field('Packed weight (kg)', 'packedKg', it.packedKg, `${NUM} placeholder="${weightHint(it)}"`) : ''}
      ${field('Shipping you pay (RM)', 'shippingRm', it.shippingRm, `${NUM} placeholder="${shipHint(it)}"`)}
      ${field('Other costs (RM)', 'otherRm', it.otherRm, NUM, 'Packaging, tax')}
      <label>Sell on<select name="target"><option value="ebay" ${it.target === 'ebay' ? 'selected' : ''}>eBay</option><option value="shopee" ${it.target === 'shopee' ? 'selected' : ''}>Shopee</option></select></label></div></fieldset></form><div id="ship">${shipping(it)}</div>`;

  // Butiran yang diisi sendiri datang dari listing eBay yang laku, jadi kau semak dengan barang kau.
  const specNote = (it) => { const l = (it.specsUsed || []).filter((k) => it.listing.aspects[k]); return l.length ? `<p class="hint">Filled in from the eBay listing this is based on: ${l.map(esc).join(', ')}. Check them against your item.</p>` : ''; };
  function aspectFields(it) {
    const v = it.listing.aspects; const defs = it.aspectDefs || BASIC.map((name) => ({ name, values: [] }));
    return defs.map((d, i) => `<label>${esc(d.name)}${d.required && d.name !== 'Brand' ? ' <em>required</em>' : ''}${d.only ? `<select name="a.${esc(d.name)}"><option value=""></option>${d.values.map((x) => `<option ${x === v[d.name] ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : `<input name="a.${esc(d.name)}" maxlength="50" value="${esc(v[d.name])}" ${d.values.length ? `list="v${i}"` : ''} ${d.name === 'Brand' ? 'placeholder="Unbranded"' : ''}>${d.values.length ? `<datalist id="v${i}">${d.values.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`}</label>`).join('');
  }
  // Gambar AI: apa yang tengah berjalan, dan apa yang perlu kau putuskan.
  const mine = (u) => /^\/api\/images\//.test(u);
  const ai = () => getState().photos;
  const pair = (it, u) => { const e = it?.photoEdits || {}; if (e[u]) return { from: e[u].from, to: u }; const to = Object.keys(e).findLast((k) => e[k].from === u); return to ? { from: u, to } : null; };
  const photoGrid = (lock) => photos.map((u, i) => `<li class="${work.get(u)?.state === 'busy' ? 'busy' : ''}">${img(u, `Photo ${i + 1}`)}${current()?.photoEdits?.[u] ? '<span class="tag ai">AI</span>' : ''}${work.get(u)?.state === 'busy' ? '<span class="wait">Editing…</span>' : ''}${i === 0 ? '<span class="tag">Main</span>' : lock ? '' : `<button type="button" class="pill" data-main="${i}">Make main</button>`}${lock ? '' : `<button type="button" class="x" data-unphoto="${i}" aria-label="Remove photo ${i + 1}">×</button>`}</li>`).join('');
  function photoNotes(it) {
    const lock = locked(it); const s = ai(); if (lock || !s) return '';
    const say = photos.map((u, i) => { const w = work.get(u); if (!w || w.state === 'busy') return '';
      const text = w.state === 'held' ? `Photo ${i + 1} is marked ${w.mark ? `"${esc(w.mark)}"` : 'with someone\'s name or logo'}. Only edit it if you took it, or the owner said you can use it.` : `Photo ${i + 1}: ${esc(w.reason)}`;
      return `<div class="hint"><p>${text}</p><div class="actions">${w.state === 'held' ? `<button type="button" data-own="${i}">I can use it, edit it</button><button type="button" data-unphoto="${i}">Remove photo</button>` : `<button type="button" data-ai="${i}">Try again</button>`}</div></div>`; }).join('');
    const left = photos.filter((u) => mine(u) && !it.photoEdits?.[u] && !work.has(u)).length; const edited = photos.some((u) => pair(it, u));
    return `${say}<div class="actions">${s.hasKey && left ? `<button type="button" data-ai="all">Edit ${left} photo${left > 1 ? 's' : ''} with AI</button>` : ''}${edited ? '<button type="button" data-compare>Compare with originals</button>' : ''}</div>`;
  }
  // AI ditawarkan dulu kalau kunci dah ada; kalau tak, pembetulan percuma dalam browser.
  const modes = () => ({ ...(ai()?.hasKey ? Object.fromEntries(Object.entries(ai().styles).map(([k, n]) => [k, `AI: ${n.toLowerCase()}, about US$${ai().costUsd.toFixed(2)} a photo`])) : {}), basic: 'Free: brighten, and centre on white if the background is plain', none: 'Don\'t edit' });
  const modeNow = () => (mode && mode in modes() ? mode : Object.keys(modes())[0]);
  const words = (it) => (it.words.length ? `<p class="mute">Words other sellers use. Add only what is true for yours:</p><div class="chips">${it.words.map((w) => `<button type="button" class="pill" data-word="${esc(w)}">+ ${esc(w)}</button>`).join('')}</div>` : '');
  function category(it) {
    if (it.target !== 'ebay' || !getState().ebay.hasKeys) return '';
    return `<section><h3>Category</h3>${it.categoryError ? `<p class="note">${esc(it.categoryError)}</p>` : ''}<p>${it.category ? esc(it.category.path || it.category.name) : 'Not chosen yet.'}</p>
      ${it.categoryOptions?.length > 1 ? `<label>Other matches<select id="cat">${it.categoryOptions.map((c) => `<option value="${esc(c.id)}" ${c.id === it.listing.categoryId ? 'selected' : ''}>${esc(c.path)}</option>`).join('')}</select></label>` : ''}
      <form data-cat class="search"><input name="q" required value="${esc(it.listing.title)}" aria-label="Find a category"><button>Find category</button></form></section>`;
  }
  const fromSold = (it) => (locked(it) ? '' : `<p class="hint">Title, description and price are filled in from ${it.fromSold.live ? `a listing that has sold about ${it.fromSold.n}` : `${it.fromSold.n} sold item${it.fromSold.n === 1 ? '' : 's'}`}. ${photos.length ? 'Check' : 'Add your own photo, then check'} that every detail matches your item.${it.fromSold.live ? ' Put the title in your own words.' : ''}${it.analysis.budget?.most > 0 ? ` To keep your margin, buy it for ${money(it.analysis.budget.most)} or less.` : ''}</p>`);
  function editor(it) {
    const l = it.listing; const eb = it.target === 'ebay'; const lock = locked(it);
    return `${it.fromSold ? `<div id="from">${fromSold(it)}</div>` : ''}<div class="build"><div>
      <section><h3>Photos</h3><ul class="photos" id="photos">${photoGrid(lock)}</ul><div id="photo-notes">${photoNotes(it)}</div>${lock ? '' : `<label class="drop" id="drop"><input type="file" id="files" accept="image/jpeg,image/png,image/webp" multiple><strong>Add photos</strong><small>Tap to choose, or drop them here. Up to 12, at least 500 pixels wide or tall.</small></label><label>Edit new photos<select id="mode">${Object.entries(modes()).map(([k, n]) => `<option value="${k}" ${k === modeNow() ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>${ai() ? (ai().hasKey ? '<p class="mute">AI removes stamps, stickers and clutter, straightens the item and changes the background. A second check compares it with your original, and your original is always kept.</p>' : '<p class="mute">AI can also remove stamps and clutter and make a new background. <button type="button" class="link" data-tab="tetapan">Set it up in Settings</button></p>') : ''}
        ${getState().phone ? '' : '<details><summary>Add a photo by link</summary><form id="photo-link" class="search"><input name="url" type="url" required placeholder="https://" aria-label="Photo link"><button>Add</button></form></details>'}<small>Use your own photos, or ones you have permission to use.</small>`}</section>
      ${category(it)}
      <form id="edit"><fieldset ${lock ? 'disabled' : ''}>
        <section><h3>Product details</h3><p class="mute">The description is written from what you enter here.</p>${specNote(it)}<div class="grid">
          <label class="wide">Key features, one per line<textarea name="f.features" placeholder="Leakproof lid&#10;Dishwasher safe">${esc(it.facts.features.join('\n'))}</textarea></label>
          <label class="wide">What's in the box, one per line<textarea name="f.box" class="short" placeholder="1 x lunch box">${esc(it.facts.box.join('\n'))}</textarea></label>${aspectFields(it)}</div></section>
        <section><h3>Title and description</h3><label>Title <small id="count"></small><input name="l.title" value="${esc(l.title)}" maxlength="${eb ? 80 : 120}"></label><div id="words">${words(it)}</div>
          <label>Description<textarea name="l.description" class="tall" maxlength="4000">${esc(l.description)}</textarea></label><div class="actions"><button type="button" data-describe>Rewrite from my details</button></div></section>
        <section><h3>Price and stock</h3><div class="grid">${field(`Selling price (${it.analysis.currency === 'USD' ? 'US$' : 'RM'})`, 'l.price', l.price, NUM)}${field('Quantity', 'l.stock', l.stock, 'type="number" min="1" step="1"')}${eb ? '' : field('Weight (kg)', 'l.weightKg', l.weightKg, NUM)}${eb && getState().ebay.hasKeys ? '' : field('Category number', 'l.categoryId', l.categoryId, 'inputmode="numeric"', 'Blank = platform suggests one')}</div></section>
      </fieldset></form></div>
      <aside><h3>How buyers will see it</h3><div id="preview">${preview(it)}</div>${eb ? '<p class="mute">eBay doesn\'t allow buying from Shopee after an order comes in and shipping straight to the buyer. Sell your own stock, or use a wholesale supplier.</p>' : ''}</aside></div>`;
  }
  // Semakan keselamatan eBay: apa yang menghalang, apa yang perlu dibaca, dan apa yang hanya kau boleh sahkan.
  const RISK = { stop: ['bad', '✕ Fix before listing'], care: ['late', '! Read before listing'], ok: ['ok', '✓ No problems found'] };
  const rule = (k) => { const p = k && getState().policy?.[k]; return p ? ` ${ext(p.url, `${esc(p.name)} ↗`)}` : ''; };
  function safety(it) {
    const s = it.safety; if (!s) return ''; const v = getState().vouch || {}; const lock = locked(it) ? 'disabled' : '';
    const line = (tone, mark) => (x) => `<li class="state ${tone}"><b aria-hidden="true">${mark}</b><span>${esc(x.text)}${rule(x.policy)}${x.policy === 'carrier' && !getState().phone ? ` <button class="link" data-cpass-allow="${it.id}">They accept it</button>` : ''}</span></li>`;
    return `<div class="bar"><h3>${s.full ? `What eBay ${s.care.some((x) => x.policy === 'carrier') ? 'or the carrier ' : ''}may object to` : 'Is this allowed on eBay?'}</h3><span class="tag ${RISK[s.level][0]}">${RISK[s.level][1]}</span></div>
      ${s.stop.length || s.care.length || s.tip.length ? `<ul class="risks">${s.stop.map(line('stop', '✕')).join('')}${s.care.map(line('care', '!')).join('')}${s.tip.map(line('idea', '+')).join('')}</ul>` : ''}
      ${s.full ? `<h4>Only you can confirm these</h4>${Object.entries(v).map(([k, t]) => `<label class="check"><input type="checkbox" name="v.${k}" ${s.vouch.includes(k) ? 'checked' : ''} ${lock}><span>${esc(t)}${rule({ stock: 'drop', photos: 'photo', real: 'fake' }[k])}</span></label>`).join('')}` : ''}
      ${it.carryOk ? `<p class="mute">You confirmed that Orange Connex accepts this item. ${getState().phone ? '' : `<button class="link" data-cpass-allow="${it.id}" data-on="no">Undo</button>`}</p>` : ''}<p class="mute">The app checks words and numbers. It can't see whether an item is genuine, and it can't promise eBay will agree. <button class="link" data-tab="panduan">Open the seller guide</button></p>`;
  }
  function preview(it) {
    const l = it.listing;
    return `<article class="listing"><div class="listing-pic">${pic(it)}</div>${l.images.length > 1 ? `<div class="listing-more">${l.images.slice(1, 5).map((u) => img(u)).join('')}</div>` : ''}<h4>${esc(l.title) || 'Your title'}</h4><p class="listing-price">${l.price ? money(l.price, it.analysis.currency) : 'No price yet'}</p><p>New · ${l.stock || 0} available</p><div class="listing-desc">${esc(l.description) || 'Your description'}</div></article>`;
  }
  // Tiada akaun Shopee disambung: listing Shopee disalin sendiri ke Seller Centre.
  const byHand = (it) => { const s = getState(); return Boolean(s.phone || (it.target === 'shopee' && !s.shopee.connected)); };
  function dock(it) {
    const p = price(it);
    if (it.decision !== 'proceed') return '';
    if (waiting(it)) return `<span><strong>Starts ${when(it.startsAt)}</strong><small>Malaysia time · ${newYork(it.startsAt)} in New York</small></span><button data-unschedule="${it.id}">Unschedule</button>`;
    if (it.status === 'published') return `<span><strong>Live on ${PLATFORM[it.target]}</strong></span><span class="dock-act">${it.target === 'ebay' ? `<button class="danger" data-unlist="${it.id}">Unlist</button>` : ''}${it.listingUrl ? ext(it.listingUrl, 'View listing ↗', 'btn primary') : ''}</span>`;
    if (it.status === 'publishing') return '<span><strong>Publishing…</strong></span>';
    const n = it.missing.length; const say = n ? 0 : it.unsaid?.length || 0;
    if (say) return `<span><strong>${say} thing${say > 1 ? 's' : ''} to confirm</strong><small>In the eBay safety check</small></span><button class="primary" data-safe>Confirm</button>`;
    return `<span><strong>${it.status === 'simulated' ? 'Simulation passed' : n ? esc(it.missing[0]) : byHand(it) ? 'Ready to copy' : 'Ready for your approval'}</strong><small>${n > 1 ? `${n - 1} more thing${n > 2 ? 's' : ''} to finish` : it.status === 'simulated' ? 'Nothing was published' : p ? `You keep ${money(p.profitRm)} per unit, ${p.marginPct}% margin${roi(p)}` : ''}</small></span><button class="primary" data-review ${n ? 'disabled' : ''}>Review<span class="long"> and ${byHand(it) ? 'copy' : 'approve'}</span></button>`;
  }

  function detail(it) {
    photos = [...it.listing.images];
    head('Price check');
    main.innerHTML = `<div class="hero" id="hero">${hero(it)}</div><ol class="steps" id="steps" aria-label="Progress">${steps(it)}</ol>
      ${it.error ? `<p class="note">${esc(it.error)}</p>` : ''}
      <h2>Compare prices</h2><div class="cols" id="compare">${compare(it)}</div>
      <h2>Decide</h2><div class="decide"><section>${costs(it)}</section><section id="verdict">${verdict(it)}</section></div><div class="cols"><section id="book" ${it.check ? '' : 'hidden'}>${book(it.check)}</section><section id="sale">${lastSold(it)}</section></div>
      ${it.decision === 'proceed' ? `<h2 id="listing">Your ${PLATFORM[it.target]} listing</h2>${editor(it)}` : ''}
      ${it.safety ? `<h2 id="safe">eBay safety check</h2><section id="safety">${safety(it)}</section>` : ''}
      <p><button class="danger" data-del="${it.id}">Delete product</button></p><div class="dock" id="dock" ${it.decision === 'proceed' ? '' : 'hidden'}>${dock(it)}</div>`;
    counter();
  }
  const counter = () => { const t = $('[name="l.title"]'); if (t) $('#count').textContent = `${t.value.length} of ${t.maxLength}`; };

  // ---------- Simpan sendiri ----------
  // Butang tak boleh diganti masa jari masih menekan, nanti kliknya hilang.
  const idle = () => (down ? new Promise((ok) => document.addEventListener('pointerup', () => setTimeout(ok), { once: true, capture: true })) : null);
  const paintPhotos = (it) => { if (openId !== it.id || !$('#photos')) return; $('#photos').innerHTML = photoGrid(locked(it)); $('#photo-notes').innerHTML = photoNotes(it); };
  async function paint(it) {
    await idle();
    if (openId !== it.id || !$('#hero')) return;
    $('#hero').innerHTML = hero(it); $('#steps').innerHTML = steps(it); $('#verdict').innerHTML = verdict(it); $('#book').hidden = !it.check; $('#book').innerHTML = book(it.check); $('#sale').innerHTML = lastSold(it); $('#ship').innerHTML = shipping(it); $('#costs [name=shippingRm]').placeholder = shipHint(it); const wf = $('#costs [name=packedKg]'); if (wf) wf.placeholder = weightHint(it); $('#dock').innerHTML = dock(it);
    if ($('#safety')) { const on = document.activeElement?.closest?.('#safety') && document.activeElement.name; $('#safety').innerHTML = safety(it); if (on) $(`#safety [name="${on}"]`)?.focus(); }
    const again = $('.again'); if (again && usedOffer(it) && !again.contains(document.activeElement) && !$('[data-recheck]').price.value) again.outerHTML = recheck(it, usedOffer(it));
    if (!$('#edit')) return;
    $('#preview').innerHTML = preview(it); if ($('#from')) $('#from').innerHTML = fromSold(it); $('#words').innerHTML = words(it); paintPhotos(it);
    const d = $('[name="l.description"]'); if (d !== document.activeElement) d.value = it.listing.description;
    const p = $('[name="l.price"]'); if (p !== document.activeElement) p.value = it.listing.price ?? '';
    counter();
  }
  function collect() {
    const body = Object.fromEntries(new FormData($('#costs'))); const f = $('#edit');
    if (f) {
      body.listing = { aspects: {}, images: photos }; body.facts = {};
      for (const [k, v] of new FormData(f)) { const key = k.slice(2); if (k[0] === 'l') body.listing[key] = v; else if (k[0] === 'f') body.facts[key] = v; else body.listing.aspects[key] = v; }
    }
    return body;
  }
  // Semua simpanan beratur, supaya yang lama tak menimpa yang baru.
  function patch(change) {
    const id = openId;
    const job = saving.then(async () => {
      const it = items().find((i) => i.id === id); if (!it || locked(it) || openId !== id) return;
      const body = change ?? collect(); const swap = body.target && body.target !== it.target;
      if (swap && body.listing) { delete body.listing.price; delete body.listing.categoryId; delete body.listing.aspects; }
      const next = put(await api('PATCH', `/items/${id}`, body));
      if (swap) detail(next); else await paint(next);
    });
    saving = job.catch(() => {});
    return job;
  }
  // Simpan apa yang dah ditaip, buat tindakan, kemudian lukis semula tanpa melompat.
  async function act(method, path, body) {
    const id = openId; await patch();
    const it = put(await api(method, `/items/${id}/${path}`, body));
    if (openId === id) { const y = scrollY; detail(it); scrollTo(0, y); }
    return it;
  }

  async function addPhotos(files) {
    const id = openId; let bad = null; const m = modeNow(); const fresh = [];
    for (const f of files) {
      if (photos.length >= 12) { bad = 'You can add up to 12 photos.'; break; }
      try { const blob = await preparePhoto(f, m === 'basic'); const { url } = await api('POST', '/images', blob); if (openId !== id) return; photos.push(url); fresh.push(url); } catch (e) { bad = e.message; }
    }
    await patch(); if (bad) toast(bad);
    if (ai()?.styles[m]) await Promise.all(fresh.map((u) => editPhoto(id, u, m)));
  }
  // Dari tetingkap Finish: muat naik terus ke dalam draf, kemudian AI (kalau ada kunci) kemaskan di belakang.
  async function quickPhotos(it, files) {
    const m = modeNow(); const urls = []; let bad = null;
    for (const f of files) {
      if (it.listing.images.length + urls.length >= 12) { bad = 'You can add up to 12 photos.'; break; }
      try { urls.push((await api('POST', '/images', await preparePhoto(f, m === 'basic'))).url); } catch (e) { bad = e.message; }
    }
    const next = put(await api('PATCH', `/items/${it.id}`, { listing: { images: [...it.listing.images, ...urls] } })); if (bad) toast(bad);
    if (ai()?.styles[m]) for (const u of urls) editPhoto(it.id, u, m);
    return next;
  }
  // Tukar satu gambar dalam draf, walaupun kau dah buka halaman lain sementara menunggu.
  async function swap(id, from, to) {
    if (openId === id && $('#edit')) { photos = photos.map((u) => (u === from ? to : u)); await patch(); return; }
    const it = await api('GET', `/items/${id}`); if (locked(it) || !it.listing.images.includes(from)) return;
    put(await api('PATCH', `/items/${id}`, { listing: { images: it.listing.images.map((u) => (u === from ? to : u)) } }));
  }
  async function editPhoto(id, url, style, own = false) {
    const show = () => { const it = items().find((i) => i.id === id); if (it) paintPhotos(it); };
    if (work.get(url)?.state === 'busy') return;
    work.set(url, { state: 'busy' }); show();
    try {
      const { job } = await api('POST', `/items/${id}/photo`, { image: url, style, own }); let r; let miss = 0;
      do { await new Promise((ok) => setTimeout(ok, 2500)); try { r = await api('GET', `/photo-jobs/${job}`); miss = 0; } catch (e) { if (e.status || ++miss > 8) throw e; } } while (!r || r.state === 'busy');
      if (r.state !== 'done') { work.set(url, { ...r, style }); return; }
      work.delete(url); await swap(id, url, r.url);
    } catch (e) { work.set(url, { state: 'bad', reason: e.message, style }); } finally { show(); }
  }
  function compare2(it) {
    const list = photos.map((u, i) => ({ u, i, p: pair(it, u) })).filter((x) => x.p);
    dialog.className = 'wide-dialog';
    dialog.innerHTML = `<h2>Compare photos</h2><p class="mute">Check the colour, pattern, words and number of pieces. If the AI photo doesn't match your item, use the original.</p>${list.map(({ u, i, p }) => `<div class="versus"><figure>${img(p.from, `Photo ${i + 1}, original`)}<figcaption>Original</figcaption><button data-swap="${i}" data-to="${esc(p.from)}" ${u === p.from ? 'disabled' : ''}>${u === p.from ? '✓ Using this' : 'Use original'}</button></figure><figure>${img(p.to, `Photo ${i + 1}, edited by AI`)}<figcaption>AI edit</figcaption><button data-swap="${i}" data-to="${esc(p.to)}" ${u === p.to ? 'disabled' : ''}>${u === p.to ? '✓ Using this' : 'Use AI edit'}</button></figure></div>`).join('')}<div class="actions"><button id="no">Close</button></div>`;
    $('#no').onclick = () => dialog.close();
    if (!dialog.open) dialog.showModal();
  }
  // General: satu sasaran harga untuk semua barang. Setiap barang masih boleh diubah sendiri.
  function goal() {
    const s = getState().settings; const n = items().filter((i) => i.decision === 'proceed' && !locked(i) && i.analysis.ready).length;
    dialog.className = '';
    dialog.innerHTML = `<h2>General price target</h2><p class="mute">Sets the suggested price for every product. You can still change the price of any single product.</p><form id="goal" class="stack">
      <label>Set prices by<select name="goalKind"><option value="">Auto: follow eBay prices, ${s.marginMin}–${s.marginMax}% margin</option><option value="roi">ROI: profit compared with what you spend</option><option value="margin">Margin: profit compared with the selling price</option></select></label>
      <label id="pct">Percent<input name="goalPct" type="number" step="any" min="0" inputmode="decimal" value="${s.goalPct || ''}"></label><p class="mute" id="goal-say"></p>
      <div class="actions"><button class="primary" value="save">Save</button>${n ? `<button value="apply">Save and update ${n} listing${n > 1 ? 's' : ''}</button>` : ''}<button type="button" id="no">Cancel</button></div>${n ? '<p class="mute">Updating changes the price of listings that aren\'t live yet. Each one needs your approval again.</p>' : ''}</form>`;
    const f = $('#goal'); f.goalKind.value = s.goalKind || '';
    const say = () => { const v = Number(f.goalPct.value); $('#pct').hidden = !f.goalKind.value; f.goalPct.required = Boolean(f.goalKind.value); $('#goal-say').textContent = !(v > 0) || !f.goalKind.value ? '' : f.goalKind.value === 'roi' ? `Spend RM100 on the product and shipping, keep RM${v} profit after fees.` : `Sell for RM100, keep RM${v} profit after fees and costs.`; };
    f.oninput = say; say(); $('#no').onclick = () => dialog.close();
    f.onsubmit = (e) => { e.preventDefault(); run(async () => {
      if ($('#edit') && openId) await patch();
      const r = await api('POST', '/settings', { goalKind: f.goalKind.value, goalPct: f.goalPct.value, applyGoal: e.submitter?.value === 'apply' });
      dialog.close(); await refresh(); toast(r.changed ? `Saved. ${r.changed} price${r.changed > 1 ? 's' : ''} updated.` : 'General price target saved.');
    }, e.submitter); };
    dialog.showModal();
  }

  // ---------- Kelulusan ----------
  function review(it, stay = false) {
    const s = getState(); const p = price(it); const l = it.listing; const where = PLATFORM[it.target]; const copy = byHand(it);
    dialog.className = 'wide-dialog';
    dialog.innerHTML = `<h2>${copy ? 'Copy your listing' : s.live ? `Publish to ${where}?` : 'Check your listing'}</h2><div class="review"><div>${preview(it)}</div><div><dl class="sum">${it.target === 'ebay' ? '<div><dt>Site</dt><dd>ebay.com (US)</dd></div>' : ''}<div><dt>Price</dt><dd>${money(l.price, it.analysis.currency)}</dd></div><div><dt>You keep per unit</dt><dd class="${p?.profitRm > 0 ? 'good' : 'bad'}">${p ? `${money(p.profitRm)} <small>${p.marginPct}% margin${roi(p)}</small>` : '–'}</dd></div>${it.target === 'ebay' ? `<div><dt>Packed weight</dt><dd>${it.packedKg ? `${it.packedKg} kg` : 'Not entered'}</dd></div><div><dt>Shipping included</dt><dd>${money(it.analysis.shipRm || 0)}</dd></div>` : ''}<div><dt>Quantity</dt><dd>${l.stock}</dd></div><div><dt>Photos</dt><dd>${l.images.length}</dd></div><div><dt>Category</dt><dd>${esc(it.category?.id === l.categoryId ? it.category.name : l.categoryId || `${where} will suggest one`)}</dd></div>${Object.entries(l.aspects).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${p && p.marginPct < s.settings.marginMin ? `<p class="hint">Margin is below your ${s.settings.marginMin}% target.</p>` : ''}
      ${specNote(it)}${(it.safety?.care || []).map((x) => `<p class="hint">${esc(x.text)}</p>`).join('')}
      ${l.images.some((u) => it.photoEdits?.[u]) ? '<p class="hint">Some photos were edited by AI. Make sure they still look exactly like your item.</p>' : ''}
      ${copy ? `<p class="mute">Copy each part into ${where}, then add your photos there. The app doesn't publish this one for you.</p><div class="actions"><button class="primary" data-copy="title">Copy title</button><button class="primary" data-copy="description">Copy description</button>${ext(it.target === 'ebay' ? 'https://www.ebay.com/sl/sell' : 'https://seller.shopee.com.my', `Open ${where} ↗`, 'btn')}<button id="no">Close</button></div>` : `<p class="mute">${s.live ? `Approving sends this to your ${where} store and buyers can see it right away.` : 'Simulation mode is on, so approving won\'t publish anything.'}</p>
      ${it.target === 'ebay' && s.live ? `<label>Start later (optional, Malaysia time)<input type="datetime-local" id="later" min="${toBox(Date.now() + 9e5)}" max="${toBox(Date.now() + 21 * 864e5)}"><small id="later-say">Leave blank to publish now.</small></label>` : ''}
      <div class="actions"><button class="primary go" id="yes">${s.live ? `Approve and publish to ${where}` : 'Approve (simulation)'}</button><button id="no">Not yet</button></div>`}</div></div>`;
    $('#no').onclick = () => dialog.close();
    for (const b of dialog.querySelectorAll('[data-copy]')) b.onclick = () => navigator.clipboard.writeText(l[b.dataset.copy]).then(() => { b.textContent = `✓ ${b.dataset.copy === 'title' ? 'Title' : 'Description'} copied`; }, () => toast('Copying was blocked. Press and hold the text to copy it.'));
    const later = $('#later'); if (later) later.oninput = () => { $('#yes').textContent = later.value ? 'Approve and schedule on eBay' : 'Approve and publish to eBay'; $('#later-say').textContent = later.value ? `${newYork(fromBox(later.value))} in New York. eBay starts it by itself.` : 'Leave blank to publish now.'; };
    if (!copy) $('#yes').onclick = (e) => run(async () => {
      try {
        const r = await api('POST', `/items/${it.id}/approve`, { hash: it.hash, startAt: later?.value ? fromBox(later.value) : null });
        toast(waiting(r) ? `Scheduled for ${when(r.startsAt)}, Malaysia time.` : r.status === 'published' ? `Your listing is live on ${where}.` : r.status === 'simulated' ? 'Simulation passed. Nothing was published.' : `Not published: ${r.error}`);
      } finally { dialog.close(); if (!stay) { openId = it.id; go('barang'); } await refresh(); }
    }, e.currentTarget);
    dialog.showModal();
  }

  // ---------- Peristiwa ----------
  main.addEventListener('input', (e) => { if (e.target.name === 'l.title') counter(); });
  main.addEventListener('change', (e) => {
    if (e.target.id === 'files') { const f = [...e.target.files]; e.target.value = ''; run(() => addPhotos(f)); }
    else if (e.target.id === 'mode') mode = e.target.value;
    else if (e.target.id === 'cat') run(() => act('POST', 'category', { id: e.target.value }));
    else if (e.target.name?.startsWith('v.')) run(() => patch({ vouch: { [e.target.name.slice(2)]: e.target.checked } }));
    else if (e.target.closest('#costs, #edit')) run(() => patch());
  });
  for (const t of ['dragover', 'dragleave', 'drop']) main.addEventListener(t, (e) => {
    const z = e.target.closest?.('#drop'); if (!z) return;
    e.preventDefault(); z.classList.toggle('over', t === 'dragover');
    if (t === 'drop') { const f = [...e.dataTransfer.files]; run(() => addPhotos(f)); }
  });
  main.addEventListener('submit', (e) => {
    const f = e.target; const d = f.dataset;
    if (!(f.id === 'costs' || f.id === 'edit' || f.id === 'photo-link' || d.offer || d.search || 'cat' in d || 'recheck' in d)) return;
    e.preventDefault(); const v = Object.fromEntries(new FormData(f)); if (f.querySelector('[data-shop]')) { delete v.price; Object.assign(v, shopPrice(f)); }
    run(async () => {
      if (d.offer) await act('POST', 'offers', { on: d.offer, ...v });
      else if ('recheck' in d) { await act('POST', 'recheck', v); toast('Shopee price updated. Your listing hasn\'t changed.'); }
      else if (d.search) await act('POST', d.search, v);
      else if ('cat' in d) await act('POST', 'category', v);
      else if (f.id === 'photo-link') { if (photos.length >= 12) throw new Error('You can add up to 12 photos.'); photos.push(v.url); try { await patch(); f.reset(); } catch (x) { photos.pop(); throw x; } }
      else await patch();
    }, e.submitter);
  });
  const bulk = createBulk({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, pic, price, byHand, addPhotos: quickPhotos, show: (id) => { openId = id; go('barang'); visit(); } });
  function click(b) {
    if (bulk.click(b)) return true;
    if ('cards' in b.dataset) { shown += 24; $('#cards').innerHTML = cards(); return true; }
    const d = b.dataset; const it = current();
    if ('paste' in d) run(async () => {
      let t = ''; try { t = await navigator.clipboard.readText(); } catch { $('#q').focus(); throw new Error('Paste the Shopee link into the box above, then press Check price.'); }
      if (!t.trim()) throw new Error('Nothing copied yet. In Shopee, press Share, then copy the link.');
      await incoming(t);
    }, b);
    else if ('stale' in d) { filter = 'check'; openId = null; go('barang'); visit(); }
    else if (d.group) { filter = d.group; home(); }
    else if (d.open) { openId = d.open; go('barang'); visit(); }
    else if ('home' in d) { openId = null; visit(); }
    else if (d.step) { const a = items(); openId = a[(a.indexOf(it) + Number(d.step) + a.length) % a.length].id; visit(); }
    else if (d.price) run(async () => { const f = $('[name="l.price"]'); if (f) f.value = d.price; await patch(f ? undefined : { listing: { price: d.price } }); }, b);
    else if (d.weight) run(async () => { $('#costs [name=packedKg]').value = d.weight; await patch(); toast(`Packed weight set to ${d.weight} kg.`); }, b);
    else if (d.use) run(() => act('POST', `use/${d.use}`), b);
    else if (d.drop) run(() => act('DELETE', `offers/${d.drop}`), b);
    else if ('sample' in d) run(() => act('POST', 'search', {}), b);
    else if ('proceed' in d) run(async () => { await act('POST', 'proceed'); $('#listing').scrollIntoView({ behavior: 'smooth' }); }, b);
    else if ('skip' in d) run(async () => { await act('POST', 'skip'); toast('Skipped. You can find it under Skipped.'); }, b);
    else if ('describe' in d) run(() => act('POST', 'describe'), b);
    else if (d.word) { const t = $('[name="l.title"]'); const next = `${t.value.trim()} ${d.word}`.trim(); if (next.length > t.maxLength) toast('The title is full. Remove a word first.'); else { t.value = next; run(() => patch(), b); } }
    else if (d.main) { photos.unshift(...photos.splice(Number(d.main), 1)); run(() => patch()); }
    else if (d.unphoto) { photos.splice(Number(d.unphoto), 1); run(() => patch()); }
    else if ('goal' in d) goal();
    else if (d.ai || d.own) { const pick = d.ai === 'all' ? photos.filter((u) => mine(u) && !it.photoEdits?.[u] && !work.has(u)) : [photos[d.ai || d.own]]; const m = modeNow(); const style = ai().styles[m] ? m : 'clean'; run(() => Promise.all(pick.map((u) => editPhoto(it.id, u, work.get(u)?.style || style, Boolean(d.own))))); }
    else if ('compare' in d) compare2(it);
    else if (d.swap) run(async () => { await swap(it.id, photos[d.swap], d.to); compare2(current()); }, b);
    else if ('review' in d) run(async () => { const id = openId; await patch(); if (byHand(current())) return review(current()); const r = put(await api('POST', `/items/${id}/submit`)); await paint(r); review(r); }, b);
    else if ('safe' in d) { $('#safe').scrollIntoView({ behavior: 'smooth' }); $('#safety input:not(:checked)')?.focus({ preventScroll: true }); }
    // Lulus terus dari senarai: semakan yang sama keluar dulu, dan kau kekal di halaman yang sama.
    else if (d.approve) run(async () => { const r = put(await api('POST', `/items/${d.approve}/submit`)); review(r, true); }, b);
    else if (d.no) run(async () => { await api('POST', `/items/${d.no}/skip`); await refresh(); toast('Disapproved. You can find it under Price check, Skipped.'); }, b);
    else if (d.reject) run(async () => { await api('POST', `/items/${d.reject}/reject`); openId = d.reject; go('barang'); await refresh(); }, b);
    else if (d.del) confirmBox('Delete product?', `"${it.name}" and its photos will be removed from this app and can't be recovered. Listings already on the platform aren't affected.`, 'Delete', async () => { await api('DELETE', `/items/${d.del}`); openId = null; });
    else return false;
    return true;
  }
  // Senarai hanya bawa versi ringkas. Bahagian atas ditunjuk dulu, dan yang lain menyusul sebaik butiran sampai.
  const soon = (it) => { photos = [...it.listing.images]; head('Price check'); main.innerHTML = `<div class="hero" id="hero">${hero(it)}</div>${bones(6)}`; };
  const page = () => { const it = getState() && current(); if (!it) home(); else if (it.light) soon(it); else detail(it); };
  return { views: { barang: page, lulus: bulk.view }, click, incoming, close: () => { openId = null; }, show: (id) => { openId = id || null; }, wanted: () => openId, opened: () => (getState() && !current() ? null : openId) };
}
export { BOX };
