// Best sellers: apa yang terjual di eBay dalam 30 hari lepas, oleh penjual di Malaysia sahaja, dari halaman yang kau salin sendiri.
const IDEAS = ['batik', 'songket', 'pewter', 'proton parts', 'lunch box'];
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
  const usd = (n) => money(n, 'USD');
  const current = () => list?.find((s) => s.id === at) || list?.[0] || null;
  const load = async () => { list = (await api('GET', '/sold')).searches; };

  const row = (g) => `<li><span class="mini">${g.img ? `<img src="${esc(g.img)}" alt="" loading="lazy">` : BOX}</span><span class="offer-name"><strong>${esc(g.name)}</strong><small>${g.n} sold${g.week ? `, ${g.week} in the last 7 days` : ''} · last on ${day(g.last)}</small>
    <details><summary>See the sales</summary><ul class="sales">${g.rows.slice(0, 12).map((r) => `<li>${r.id ? `<a href="https://www.ebay.com/itm/${r.id}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>` : esc(r.title)}<small>${usd(r.totalUsd)}${r.shippingUsd ? ` including ${usd(r.shippingUsd)} shipping` : ''} · ${day(r.date)}</small></li>`).join('')}</ul></details></span>
    <span class="amount"><strong>${usd(g.mid)}</strong><small>${g.low === g.high ? `about ${money(g.mid * getState().settings.usdMyr)}` : `${usd(g.low)} to ${usd(g.high)}`}</small></span>
    ${g.itemId ? `<button class="pill" data-open="${g.itemId}">Open yours</button>` : `<button class="pill" data-like="${esc(g.key)}">Make listing</button>`}</li>`;
  const ready = () => getState().ebay?.hasKeys;
  // Terus dari API eBay: listing aktif dari Malaysia, paling banyak terjual di atas.
  const hotRow = (r) => { const own = getState().items.find((i) => i.fromSold && i.ebayResults[0]?.url === r.url); return `<li><span class="mini">${r.img ? `<img src="${esc(r.img)}" alt="" loading="lazy">` : BOX}</span><span class="offer-name"><strong>${esc(r.title)}</strong><small>About ${r.sold.toLocaleString('en-MY')} sold${r.monthly ? `, ${r.monthly} a month` : ''}</small><small><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">See on eBay ↗</a></small></span>
    <span class="amount"><strong>${usd(r.totalUsd)}</strong><small>about ${money(r.totalUsd * getState().settings.usdMyr)}</small></span>${own ? `<button class="pill" data-open="${own.id}">Open yours</button>` : `<button class="pill" data-hot="${esc(r.id)}">Make listing</button>`}</li>`; };
  const hotList = () => !hot ? '' : `<section id="hot"><div class="bar"><h3>Selling from Malaysia: ${esc(hot.name)}</h3><button data-hot-again>Check again</button></div>
    ${hot.rows.length ? `<ul class="offers sold">${hot.rows.map(hotRow).join('')}</ul>` : '<p class="mute">None of the listings eBay returned have sold yet. Try a broader word or another category.</p>'}
    <p class="mute">Checked ${hot.checked} active listing${hot.checked === 1 ? '' : 's'} located in Malaysia.${hot.missed ? ` ${hot.missed} couldn't be read.` : ''} Sold numbers are eBay's estimates since each listing started, so an old listing can show more. To see only the last 30 days, open the sold items page.</p></section>`;
  const fetchHot = (body, b) => run(async () => { hot = { ...(await api('POST', '/market', body)), body: { ...body, fresh: false } }; if (main.querySelector('#find')) { draw(); $('#hot').scrollIntoView({ block: 'start' }); } }, b);
  // Slide show: barang paling laku dari semua senarai. Tekan satu, listing terus disiapkan.
  function slides() {
    const all = new Map(); for (const s of list || []) for (const g of s.groups) if (!all.has(g.key)) all.set(g.key, { g, s });
    return [...all.values()].sort((a, b) => b.g.n - a.g.n || b.g.week - a.g.week || b.g.last.localeCompare(a.g.last)).slice(0, 15);
  }
  const slide = ({ g, s }, i, all) => `<li><button class="slide" ${g.itemId ? `data-open="${g.itemId}"` : `data-like="${esc(g.key)}" data-list="${s.id}"`}><span class="shot">${g.img ? `<img src="${esc(g.img.replace(/\/s-l\d+\./, '/s-l500.'))}" alt="" ${i ? 'loading="lazy"' : ''}>` : BOX}</span>
    <span class="about"><span class="tag ok">✓ ${g.n} sold</span><strong>${esc(g.name)}</strong><span class="big">${usd(g.mid)}</span><small>About ${money(g.mid * getState().settings.usdMyr)}, shipping included. Last sold ${day(g.last)}.</small><span class="btn primary">${g.itemId ? 'Open your listing' : 'Make this listing'}</span></span><span class="sr">Item ${i + 1} of ${all.length}</span></button></li>`;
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
      ${!list ? '<p class="mute">Loading…</p>' : !s ? '' : `<div class="bar"><h2>Sold from Malaysia in the last 30 days</h2>${list.length > 1 ? `<div class="chips tabs">${list.map((x) => `<button class="pill" data-sold="${x.id}" aria-pressed="${x === s}">${esc(x.q)}</button>`).join('')}</div>` : ''}</div>
      <section><div class="bar"><h3>${esc(s.q)}</h3>${oldSold(s) || s.unchecked ? '<span class="tag late">! Update needed</span>' : ''}</div>
        <p>${s.count ? `<strong>${s.count} sale${s.count === 1 ? '' : 's'}</strong>, typical price ${usd(s.mid)} with shipping.` : s.unchecked ? 'This list was saved before the Malaysia-only rule. Press Update to make a new one.' : 'No sales left within the last 30 days.'} <span class="mute">Updated ${since(s.at)}.</span></p>
        <div class="actions"><button data-again="${s.id}">Update</button><button class="danger" data-unsold="${s.id}">Remove</button></div>
        ${s.words.length ? `<p class="mute">Words these sellers use most:</p><p>${s.words.map(esc).join(', ')}</p>` : ''}
        <ul class="offers sold">${s.groups.slice(0, more ? 200 : 20).map(row).join('')}</ul>${s.groups.length > 20 && !more ? `<button data-more>Show ${s.groups.length - 20} more</button>` : ''}
        <p class="mute">Counts come only from the page you pasted, so the real number can be higher. Location is what the seller wrote on the item. Use this for ideas, prices and keywords. Take your own photos and write your own description, and check that you're allowed to sell the brand.</p></section>`}`;
    $('#track')?.addEventListener('scroll', (e) => { const t = e.target; $('#where').textContent = `${spot(t) + 1} of ${t.children.length}`; }, { passive: true });
    $('#track')?.addEventListener('pointerdown', () => play(false)); play(!matchMedia('(prefers-reduced-motion: reduce)').matches);
    $('#find').onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value.trim(); if (ready()) fetchHot({ q }, e.submitter); else ask(q, true); };
  }
  function view() { head('Best sellers'); draw(); if (!list) run(async () => { await load(); if (main.querySelector('#find')) draw(); }); }

  // Buka eBay, terima tampalan, tunjuk apa yang dijumpai, dan simpan hanya bila kau tekan.
  function ask(q, go) {
    if (!q) return;
    const cat = (getState().cats || []).find((c) => c.name === q);
    const url = getState().soldUrl.replace('QUERY', cat ? '' : encodeURIComponent(q)) + (cat ? `&_sacat=${cat.id}` : '');
    if (go) window.open(url, '_blank', 'noopener,noreferrer');
    dialog.className = '';
    dialog.innerHTML = `<h2>Sold from Malaysia: ${esc(q)}</h2><ol class="todo"><li>On the eBay page, check that <strong>Item location</strong> is set to Malaysia. eBay may ask you to sign in before it shows sold items.</li><li>Select the whole page and copy it. On a computer, press Ctrl+A, then Ctrl+C.</li><li>Come back here and paste it in the box.</li></ol>
      <label>Paste the eBay page here<textarea id="page" class="short" placeholder="Ctrl+V"></textarea></label><div id="found"></div>
      <div class="actions"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open eBay again ↗</a><button data-close type="button">Cancel</button></div>`;
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    const box = $('#page'); let turn = 0;
    const read = (text, malaysia = false) => { const mine = ++turn; run(async () => {
      const r = await api('POST', '/sold/read', { text, malaysia }); if (mine !== turn || !box.isConnected) return;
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
