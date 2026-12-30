// Best sellers: apa yang terjual di eBay dalam 30 hari lepas, oleh penjual di Malaysia sahaja, dari halaman yang kau salin sendiri.
import { bones, fullDay, ofRow, pushTag, recall, remember, saleDates, saleLine, HOWTO, SHOP, shopList, shopPrice, sortBox, sortBy, web } from './ui.js';
const IDEAS = ['batik', 'songket', 'pewter', 'proton parts', 'lunch box'];
const NUM = 'type="number" min="0.01" step="0.01" inputmode="decimal"';
const day = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const since = (iso) => { const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
export const oldSold = (s) => Date.now() - Date.parse(s.at) > 7 * 864e5;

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

export function createSold({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, go, open, BOX }) {
  const main = $('#main'); const dialog = $('#dialog');
  let list = null; let at = null; let more = false; let timer = 0; let hot = null;
  const HOT = ['push', 'last', 'recent', 'speed', 'most', 'roi', 'profit', 'limit', 'low', 'high', 'newest']; const PAST = ['most', 'last', 'low', 'high']; let sortHot = recall('hot', 'push'); let sortPast = recall('past', 'most');
  const ofGroup = (g) => ({ sold: g.n, days: (Date.now() - Date.parse(g.last)) / 864e5, price: g.mid });
  const usd = (n) => money(n, 'USD');
  const current = () => list?.find((s) => s.id === at) || list?.[0] || null;
  const load = async () => { list = (await api('GET', '/sold')).searches; };

  const row = (g) => `<li><span class="mini">${g.img ? `<img src="${esc(web(g.img))}" alt="" loading="lazy">` : BOX}</span><span class="offer-name"><strong>${esc(g.name)}</strong><small>${g.n} sold${g.week ? `, ${g.week} in the last 7 days` : ''} </small><small class="sale">Last sold <strong class="when">${fullDay(g.last)}</strong></small>
    <details><summary>See the sales</summary><ul class="sales">${g.rows.slice(0, 12).map((r) => `<li>${r.id ? `<a href="https://www.ebay.com/itm/${r.id}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>` : esc(r.title)}<small>${usd(r.totalUsd)}${r.shippingUsd ? ` including ${usd(r.shippingUsd)} shipping` : ''} · ${day(r.date)}</small></li>`).join('')}</ul></details></span>
    <span class="amount"><strong>${usd(g.mid)}</strong><small>${g.low === g.high ? `about ${money(g.mid * getState().settings.usdMyr)}` : `${usd(g.low)} to ${usd(g.high)}`}</small></span>
    ${g.itemId ? `<button class="pill" data-open="${g.itemId}">Open yours</button>` : `<button class="pill" data-like="${esc(g.key)}">Make listing</button>`}</li>`;
  const ready = () => getState().ebay?.hasKeys;
  // Terus dari API eBay: listing aktif dari Malaysia, paling banyak terjual di atas.
  const hotRow = (r) => { const own = getState().items.find((i) => i.fromSold && i.ebayResults[0]?.url === r.url); return `<li data-row="${esc(r.id)}"><span class="mini">${r.img ? `<img src="${esc(web(r.img))}" alt="" loading="lazy">` : BOX}</span><span class="offer-name"><span class="tags">${pushTag(r.push)}</span><strong>${esc(r.title)}</strong><small>About ${r.sold.toLocaleString('en-MY')} sold${r.monthly ? `, ${r.monthly} a month` : ''}</small>${saleLine(r.sale)}${r.sale?.last ? '' : `<small><button class="link" data-when="${esc(r.id)}">Find the exact date</button></small>`}${saleDates(r.sale)}<small><a href="${esc(web(r.url))}" target="_blank" rel="noopener noreferrer">See on eBay ↗</a></small></span>
    <span class="amount"><strong>${usd(r.totalUsd)}</strong><small>about ${money(r.totalUsd * getState().settings.usdMyr)}</small></span>${own ? `<button class="pill" data-open="${own.id}">Open yours</button>` : `<button class="pill" data-hot="${esc(r.id)}">Make listing</button>`}${versus(r)}${r.risk ? `<p class="vs risk"><span class="tag ${r.risk.level === 'stop' ? 'bad' : 'late'}">${r.risk.level === 'stop' ? '✕ Not allowed on eBay' : '! Be careful'}</span> ${esc(r.risk.text)}</p>` : ''}</li>`; };
  // Banding dengan Shopee: untung kalau harga dah ada, atau berapa paling mahal kau patut beli.
  const TAG = { go: ['ok', '✓ Worth selling'], thin: ['late', '! Thin profit'], no: ['bad', '✕ You would lose money'] };
  function versus(r) {
    const c = r.calc; const s = r.shopee; const min = getState().settings.marginMin; const look = `https://shopee.com.my/search?keyword=${encodeURIComponent(r.find)}`;
    const ship = c.shipRm ? ` Includes about ${money(c.shipRm)} shipping for about ${c.kg} kg${c.postRm > 0 ? `, and ${money(c.postRm)} delivery from Shopee` : ''}.` : c.big ? ' Shipping isn\'t included. It looks too big for SpeedPAK via Quantium.' : ` Shipping isn\'t included. At about ${c.over} kg it's over SpeedPAK's ${getState().rates.maxKg} kg limit.`;
    const many = r.units > 1 ? ` eBay sells ${r.units} together, so use the Shopee price for ${r.units}.` : '';
    if (s) return `<div class="vs"><p><span class="tag ${TAG[c.level][0]}">${TAG[c.level][1]}</span> Shopee <strong>${money(s.priceRm)}</strong>, eBay <strong>${money(r.totalUsd * getState().settings.usdMyr)}</strong>. ${c.profitRm > 0 ? `You keep <strong>${money(c.profitRm)}</strong> (ROI ${c.roiPct}%, margin ${c.marginPct}%)` : `You lose <strong>${money(-c.profitRm)}</strong>`} after fees.<small>${s.auto ? `Closest match: ${s.url ? `<a href="${esc(web(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a>` : esc(s.title)}. Check that it's the same product.` : `You added this price on ${day(s.at.slice(0, 10))}.`}${ship}${many}</small></p>${shopList(s, esc, money)}<button class="link" data-reprice="${esc(r.id)}">Change price</button></div>`;
    return `<div class="vs"><p>${c.most > 0 ? `Buy it for <strong>${money(c.most)}</strong> or less to keep ${c.byProfit ? `${money(c.okRm)} and ${c.okRoi}% ROI` : `${min}%`}.` : 'Too cheap on eBay to leave a profit after fees.'}<small>${r.looked ? 'No close match on Shopee. ' : ''}${c.most > 0 ? ship.trim() : ''}${many}</small></p><form class="vsf" data-id="${esc(r.id)}"><a class="btn" href="${esc(web(look))}" target="_blank" rel="noopener noreferrer">Find on Shopee ↗</a><input name="price" ${SHOP} required aria-label="Shopee page or prices in RM for ${esc(r.title)}" placeholder="Paste page or RM"><button>Compare</button></form></div>`;
  }
  const put = (r) => { const i = hot?.rows.findIndex((x) => x.id === r.id) ?? -1; if (i < 0) return; hot.rows[i] = r; const li = main.querySelector(`[data-row="${r.id}"]`); if (li) li.outerHTML = hotRow(r); };
  main.addEventListener('submit', (e) => { const f = e.target.closest('.vsf'); if (!f) return; e.preventDefault(); run(async () => put(await api('POST', '/market/price', { id: f.dataset.id, ...shopPrice(f) })), e.submitter); });
  // Dengan key Affiliate, harga Shopee dicari sendiri: dua serentak, 20 barang setiap kali.
  let filling = 0;
  async function fill(n = 20) {
    const mine = ++filling; const list = hot; if (!list?.auto) return; const queue = list.rows.filter((r) => !r.shopee && !r.looked).slice(0, n); let bad = null;
    const work = async () => { for (let r; !bad && mine === filling && (r = queue.shift());) try { const x = await api('POST', '/market/shopee', { id: r.id }); if (hot === list) put(x); } catch (e) { bad = e; } };
    await Promise.all([work(), work()]); if (bad && mine === filling) toast(bad.message); if (hot === list && mine === filling) rest();
  }
  const left = () => (hot?.auto ? hot.rows.filter((r) => !r.shopee && !r.looked).length : 0);
  const rest = () => { const b = main.querySelector('[data-fill]'); if (b) { b.hidden = !left(); b.textContent = `Compare ${Math.min(20, left())} more`; } };
  const hotList = () => !hot ? '' : `<section id="hot"><div class="bar"><h3>Selling from Malaysia: ${esc(hot.name)}</h3><div class="sift">${hot.rows.length > 1 ? sortBox('hot', HOT, sortHot) : ''}<button data-hot-again>Check again</button></div></div>
    ${hot.rows.length ? `<div class="helps">${hot.auto ? '' : '<p>Shopee prices fill in by themselves once you <button class="link" data-tab="tetapan">add Shopee Affiliate keys</button>. Until then: ' + HOWTO + '</p>'}${hot.body.all ? '<p>Sold dates come from eBay\'s sold items page. Press Find it on an item, or choose one category to add many dates at once.</p>' : '<p>Sold dates come from eBay\'s sold items page. Copy it once and every item on it gets its date.</p><button data-dates>Add sold dates</button>'}</div>` : ''}
    ${hot.rows.length ? `<ul class="offers sold" id="hot-list">${sortBy(hot.rows, sortHot, ofRow).map(hotRow).join('')}</ul><button data-fill hidden>Compare more</button>` : '<p class="mute">None of the listings eBay returned have sold yet. Try a broader word or another category.</p>'}
    <p class="mute">Checked ${hot.checked} active listing${hot.checked === 1 ? '' : 's'} located in Malaysia.${hot.missed ? ` ${hot.missed} couldn't be read.` : ''} Sold numbers are eBay's estimates since each listing started, so an old listing can show more. To see only the last 30 days, open the sold items page.${getState().settings.usDutyPct == null ? ' US import duty isn\'t in the profit yet. Add your rate in Settings.' : ''}</p></section>`;
  const fetchHot = (body, b) => run(async () => { hot = { ...(await api('POST', '/market', body)), body: { ...body, fresh: false } }; if (main.querySelector('#find')) { draw(); $('#hot').scrollIntoView({ block: 'start' }); fill(); } }, b);
  // Slide show: barang paling laku dari semua senarai. Tekan satu, listing terus disiapkan.
  function slides() {
    const all = new Map(); for (const s of list || []) for (const g of s.groups) if (!all.has(g.key)) all.set(g.key, { g, s });
    return [...all.values()].sort((a, b) => b.g.n - a.g.n || b.g.week - a.g.week || b.g.last.localeCompare(a.g.last)).slice(0, 15);
  }
  const slide = ({ g, s }, i, all) => `<li><button class="slide" ${g.itemId ? `data-open="${g.itemId}"` : `data-like="${esc(g.key)}" data-list="${s.id}"`}><span class="shot">${g.img ? `<img src="${esc(web(g.img.replace(/\/s-l\d+\./, '/s-l500.')))}" alt="" ${i ? 'loading="lazy"' : ''}>` : BOX}</span>
    <span class="about"><span class="tag ok">✓ ${g.n} sold</span><strong>${esc(g.name)}</strong><span class="big">${usd(g.mid)}</span><small>About ${money(g.mid * getState().settings.usdMyr)}, shipping included. Last sold ${fullDay(g.last)}.</small><span class="btn primary">${g.itemId ? 'Open your listing' : 'Make this listing'}</span></span><span class="sr">Item ${i + 1} of ${all.length}</span></button></li>`;
  function show() {
    const all = slides(); if (!all.length) return '';
    return `<section class="show" aria-label="Best sellers slide show"><div class="bar"><h3>Best sellers from Malaysia</h3><span class="mute" id="where">1 of ${all.length}</span></div><ul class="track" id="track">${all.map(slide).join('')}</ul>
      ${all.length > 1 ? '<div class="turns"><button data-turn="-1" aria-label="Previous item">‹</button><button data-play>Pause</button><button data-turn="1" aria-label="Next item">›</button></div>' : ''}</section>`;
  }
  const spot = (t) => Math.round(t.scrollLeft / t.clientWidth);
  function turn(by) { const t = $('#track'); const n = t.children.length; const i = (spot(t) + by + n) % n; t.scrollTo({ left: i * t.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }
  function play(on) {
    clearInterval(timer); timer = 0; const b = main.querySelector('[data-play]'); if (!b) return; b.textContent = on ? 'Pause' : 'Play';
    if (on) timer = setInterval(() => { const t = $('#track'); if (!t) return play(false); if (!document.hidden && !dialog.open && !t.matches(':hover, :focus-within')) turn(1); }, 5000);
  }
  main.addEventListener('error', (e) => { const h = e.target.closest?.('.shot, .mini'); if (h && main.contains(h) && main.querySelector('#find')) h.innerHTML = BOX; }, true);
  function draw() {
    const s = current();
    main.innerHTML = `${show()}<section><h3>Find what sellers in Malaysia sold on eBay</h3><form id="find"><label for="sq">What kind of product?</label><div class="search"><input id="sq" name="q" required maxlength="100" autocomplete="off" placeholder="For example steel lunch box"><button class="primary">${ready() ? 'Show best sellers' : 'Find sold items'}</button></div></form>
      <p class="mute">Or choose a category:</p><div class="chips">${ready() ? '<button class="pill" data-cat="all">All categories</button>' : ''}${(getState().cats || []).map((c) => `<button class="pill" data-cat="${c.id}">${esc(c.name)}</button>`).join('')}</div>
      <p class="mute">Ideas:</p><div class="chips">${IDEAS.map((x) => `<button class="pill" data-idea="${x}">${x}</button>`).join('')}</div>
      ${ready() ? '<p class="mute">The app asks eBay for new items located in Malaysia and puts the most sold at the top. For exact sales in the last 30 days, open the sold items page and paste it here.</p><button data-page>Open sold items on eBay</button>' : `<p class="mute">eBay opens with new items sold from Malaysia. You copy that page and paste it here, and the app keeps only sellers in Malaysia and the last 30 days.</p>${getState().phone ? '' : '<p class="note">Connect eBay in Settings and this list fills in by itself, with nothing to copy.</p>'}`}</section>${hotList()}
      ${!list ? bones(4) : !s ? '' : `<div class="bar"><h2>Sold from Malaysia in the last 30 days</h2>${list.length > 1 ? `<div class="chips tabs">${list.map((x) => `<button class="pill" data-sold="${x.id}" aria-pressed="${x === s}">${esc(x.q)}</button>`).join('')}</div>` : ''}</div>
      <section><div class="bar"><h3>${esc(s.q)}</h3>${oldSold(s) || s.unchecked ? '<span class="tag late">! Update needed</span>' : ''}</div>
        <p>${s.count ? `<strong>${s.count} sale${s.count === 1 ? '' : 's'}</strong>, typical price ${usd(s.mid)} with shipping.` : s.unchecked ? 'This list was saved before the Malaysia-only rule. Press Update to make a new one.' : 'No sales left within the last 30 days.'} <span class="mute">Updated ${since(s.at)}.</span></p>
        <div class="actions"><button data-again="${s.id}">Update</button><button class="danger" data-unsold="${s.id}">Remove</button></div>
        ${s.words.length ? `<p class="mute">Words these sellers use most:</p><p>${s.words.map(esc).join(', ')}</p>` : ''}
        ${s.groups.length > 1 ? sortBox('past', PAST, sortPast) : ''}<ul class="offers sold" id="past-list">${sortBy(s.groups, sortPast, ofGroup).slice(0, more ? 200 : 20).map(row).join('')}</ul>${s.groups.length > 20 && !more ? `<button data-more>Show ${s.groups.length - 20} more</button>` : ''}
        <p class="mute">Counts come only from the page you pasted, so the real number can be higher. Location is what the seller wrote on the item. Use this for ideas, prices and keywords. Take your own photos and write your own description, and check that you're allowed to sell the brand.</p></section>`}`;
    $('#track')?.addEventListener('scroll', (e) => { const t = e.target; $('#where').textContent = `${spot(t) + 1} of ${t.children.length}`; }, { passive: true });
    $('#track')?.addEventListener('pointerdown', () => play(false)); play(!matchMedia('(prefers-reduced-motion: reduce)').matches);
    $('#find').onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value.trim(); if (ready()) fetchHot({ q }, e.submitter); else ask(q, true); };
  }
  main.addEventListener('change', (e) => {
    const k = e.target.dataset?.sort; if (k === 'hot') { sortHot = e.target.value; remember(k, sortHot); $('#hot-list').innerHTML = sortBy(hot.rows, sortHot, ofRow).map(hotRow).join(''); }
    else if (k === 'past') { sortPast = e.target.value; remember(k, sortPast); $('#past-list').innerHTML = sortBy(current().groups, sortPast, ofGroup).slice(0, more ? 200 : 20).map(row).join(''); }
  });
  function view() { head('Best sellers'); draw(); if (!list) run(async () => { await load(); if (hot && Date.now() - hot.at < 33e5) { hot = { ...(await api('POST', '/market', hot.body)), body: hot.body }; fill(); } if (main.querySelector('#find')) draw(); }); }

  // Buka eBay, terima tampalan, tunjuk apa yang dijumpai, dan simpan hanya bila kau tekan.
  function ask(q, go, dates = false) {
    if (!q) return;
    const cat = (getState().cats || []).find((c) => c.name === q);
    const url = getState().soldUrl.replace('QUERY', cat ? '' : encodeURIComponent(q)) + (cat ? `&_sacat=${cat.id}` : '');
    if (go) window.open(url, '_blank', 'noopener,noreferrer');
    dialog.className = '';
    dialog.innerHTML = `<h2>${dates ? 'Add sold dates' : 'Sold from Malaysia'}: ${esc(q)}</h2><ol class="todo"><li>On the eBay page, check that <strong>Item location</strong> is set to Malaysia. eBay may ask you to sign in before it shows sold items.</li><li>Select the whole page and copy it. On a computer, press Ctrl+A, then Ctrl+C.</li><li>Come back here and paste it in the box.</li></ol>
      <label>Paste the eBay page here<textarea id="page" class="short" placeholder="Ctrl+V"></textarea></label><div id="found"></div>
      <div class="actions"><a class="btn" href="${esc(web(url))}" target="_blank" rel="noopener noreferrer">Open eBay again ↗</a><button data-close type="button">Cancel</button></div>`;
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    const box = $('#page'); let turn = 0;
    const read = (text, malaysia = false) => { const mine = ++turn; run(async () => {
      const r = await api('POST', '/sold/read', { text, malaysia }); if (mine !== turn || !box.isConnected) return;
      if (dates) {
        const ids = Object.keys(r.dates); const hit = (hot?.rows || []).filter((x) => r.dates[x.id]).length;
        $('#found').innerHTML = ids.length ? `<p class="hint">Found sold dates for <strong>${ids.length} item${ids.length === 1 ? '' : 's'}</strong>, ${hit ? `${hit} of them in your list` : 'but none of them is in this list'}.</p><button class="primary go" id="keep">Save dates</button>` : '<p class="note">No sold dates found in what you pasted. Copy the whole eBay sold items page.</p>';
        if ($('#keep')) $('#keep').onclick = (e) => run(async () => { await api('POST', '/sold', { datesOnly: true, text }); const again = await api('POST', '/market', hot.body); hot = { ...again, body: hot.body }; dialog.close(); draw(); rest(); toast(hit ? `Dates added to ${hit} item${hit === 1 ? '' : 's'}.` : 'Dates saved.'); }, e.currentTarget);
        return;
      }
      const unsure = r.unknown ? `<label class="check"><input type="checkbox" id="mine"${malaysia ? ' checked' : ''}> Include ${r.unknown} with no location shown. The eBay page was set to Item location: Malaysia.</label>` : '';
      $('#found').innerHTML = (r.count ? `<p class="hint">Found <strong>${r.count} sale${r.count === 1 ? '' : 's'}</strong> from Malaysia in the last 30 days, typical price ${usd(r.mid)}.${r.abroad ? ` ${r.abroad} from other countries left out.` : ''}${r.older ? ` ${r.older} older left out.` : ''}${r.skipped ? ` ${r.skipped} couldn't be read.` : ''}</p><ul class="sales">${r.top.map((g) => `<li>${esc(g.name)}<small>${g.n} sold · ${usd(g.mid)}</small></li>`).join('')}</ul>${unsure}<button class="primary go" id="keep">Save this list</button>`
        : `<p class="note">${r.unknown ? `eBay didn't show where ${r.unknown === 1 ? 'this item is' : `these ${r.unknown} items are`} located, so nothing was kept.` : r.abroad ? `All ${r.abroad} recent sales on that page are from other countries. Set Item location to Malaysia on eBay, then copy it again.` : r.older ? `All ${r.older} sales on that page are older than 30 days.` : 'No sold items found in what you pasted. Copy the whole eBay results page, not just one part.'}</p>${unsure}`);
      if ($('#mine')) $('#mine').onchange = (e) => read(text, e.target.checked);
      if ($('#keep')) $('#keep').onclick = (e) => run(async () => { at = (await api('POST', '/sold', { q, text, malaysia })).id; more = false; await load(); dialog.close(); await refresh(); toast('List saved.'); }, e.currentTarget);
    }); };
    box.addEventListener('paste', (e) => {
      const html = e.clipboardData?.getData('text/html'); const text = (html && flatten(html)) || e.clipboardData?.getData('text/plain'); if (!text) return;
      e.preventDefault(); box.value = 'Page pasted.'; read(text.slice(0, 900000));
    });
    box.addEventListener('input', () => { if (box.value.length > 20) read(box.value.slice(0, 900000)); });
    dialog.showModal();
  }
  // Satu tekan: tajuk, penerangan dan harga cadangan diisi. Tiada apa dihantar ke eBay sebelum kau luluskan.
  const make = (id, key, b) => run(async () => {
    const it = await api('POST', `/sold/${id}/use`, { key }); play(false); await load(); open(it.id); go('barang'); await refresh();
    document.querySelector('#listing')?.scrollIntoView(); toast('Listing filled in. Add your photo and check the details.');
  }, b);
  function click(b) {
    const d = b.dataset; const s = current();
    if (d.idea) { if (ready()) fetchHot({ q: d.idea }, b); else ask(d.idea, true); }
    else if (d.cat) { if (d.cat === 'all') fetchHot({ all: true }, b); else if (ready()) fetchHot({ category: Number(d.cat) }, b); else ask(getState().cats.find((c) => c.id === Number(d.cat)).name, true); }
    else if (d.when) ask(hot.rows.find((r) => r.id === d.when).find, true, true);
    else if ('dates' in d) ask(hot.body.q || getState().cats.find((c) => c.id === hot.body.category)?.name, true, true);
    else if (d.reprice) run(async () => { put(await api('POST', '/market/price', { id: d.reprice, price: '' })); main.querySelector(`[data-row="${d.reprice}"] input`)?.focus(); }, b);
    else if ('fill' in d) run(() => fill(), b);
    else if ('hotAgain' in d) fetchHot({ ...hot.body, fresh: true }, b);
    else if ('page' in d) { const q = $('#sq').value.trim() || hot?.body.q || getState().cats.find((c) => c.id === hot?.body.category)?.name; if (q) ask(q, true); else { $('#sq').focus(); toast('Enter a product first.'); } }
    else if (d.hot) run(async () => { const it = await api('POST', '/market/use', { id: d.hot, q: hot.body.q }); play(false); open(it.id); go('barang'); await refresh(); document.querySelector('#listing')?.scrollIntoView(); toast('Listing filled in. Add your photo and check the details.'); }, b);
    else if (d.sold) { at = d.sold; more = false; draw(); }
    else if (d.again) ask(s.q, true);
    else if ('more' in d) { more = true; draw(); }
    else if (d.turn) { play(false); turn(Number(d.turn)); }
    else if ('play' in d) play(!timer);
    else if (d.like) make(d.list || s.id, d.like, b);
    else if (d.unsold) confirmBox('Remove this list?', `The sold items for "${s.q}" will be removed from this app. Products you already added stay.`, 'Remove', async () => { await api('DELETE', `/sold/${d.unsold}`); at = null; await load(); });
    else return false;
    return true;
  }
  return { views: { laku: view }, click, reload: () => { list = null; } };
}
