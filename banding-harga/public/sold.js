// Best sellers: apa yang terjual di eBay dalam 30 hari lepas, dari halaman yang kau salin sendiri.
const IDEAS = ['made in malaysia', 'batik', 'pewter', 'proton parts', 'lunch box'];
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
    if (n.nodeName === 'IMG') { const s = n.getAttribute('src') || ''; if (/^https:\/\/i\.ebayimg\.com\/images\//.test(s)) add(`@@IMG:${s}`); }
    n.childNodes.forEach(walk);
  };
  walk(new DOMParser().parseFromString(html, 'text/html').body);
  return out.join('\n');
}

export function createSold({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, go, open, BOX }) {
  const main = $('#main'); const dialog = $('#dialog');
  let list = null; let at = null; let more = false;
  const usd = (n) => money(n, 'USD');
  const current = () => list?.find((s) => s.id === at) || list?.[0] || null;
  const load = async () => { list = (await api('GET', '/sold')).searches; };

  const row = (g) => `<li><span class="mini">${g.img ? `<img src="${esc(g.img)}" alt="" loading="lazy">` : BOX}</span><span class="offer-name"><strong>${esc(g.name)}</strong><small>${g.n} sold${g.week ? `, ${g.week} in the last 7 days` : ''} · last on ${day(g.last)}</small>
    <details><summary>See the sales</summary><ul class="sales">${g.rows.slice(0, 12).map((r) => `<li>${r.id ? `<a href="https://www.ebay.com/itm/${r.id}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>` : esc(r.title)}<small>${usd(r.totalUsd)}${r.shippingUsd ? ` including ${usd(r.shippingUsd)} shipping` : ''} · ${day(r.date)}</small></li>`).join('')}</ul></details></span>
    <span class="amount"><strong>${usd(g.mid)}</strong><small>${g.low === g.high ? `about ${money(g.mid * getState().settings.usdMyr)}` : `${usd(g.low)} to ${usd(g.high)}`}</small></span>
    ${g.itemId ? `<button class="pill" data-open="${g.itemId}">Open yours</button>` : `<button class="pill" data-like="${esc(g.key)}">List similar</button>`}</li>`;
  function draw() {
    const s = current();
    main.innerHTML = `<section><h3>Find what sold on eBay</h3><form id="find"><label for="sq">What kind of product?</label><div class="search"><input id="sq" name="q" required maxlength="100" autocomplete="off" placeholder="For example steel lunch box"><button class="primary">Find sold items</button></div></form>
      <p class="mute">Ideas:</p><div class="chips">${IDEAS.map((x) => `<button class="pill" data-idea="${x}">${x}</button>`).join('')}</div>
      <p class="mute">eBay opens with new items sold recently. You copy that page and paste it here, and the app keeps only the last 30 days.</p></section>
      ${!list ? '<p class="mute">Loading…</p>' : !s ? '' : `<div class="bar"><h2>Sold in the last 30 days</h2>${list.length > 1 ? `<div class="chips tabs">${list.map((x) => `<button class="pill" data-sold="${x.id}" aria-pressed="${x === s}">${esc(x.q)}</button>`).join('')}</div>` : ''}</div>
      <section><div class="bar"><h3>${esc(s.q)}</h3>${oldSold(s) ? '<span class="tag late">! Update needed</span>' : ''}</div>
        <p>${s.count ? `<strong>${s.count} sale${s.count === 1 ? '' : 's'}</strong>, typical price ${usd(s.mid)} with shipping.` : 'No sales left within the last 30 days.'} <span class="mute">Updated ${since(s.at)}.</span></p>
        <div class="actions"><button data-again="${s.id}">Update</button><button class="danger" data-unsold="${s.id}">Remove</button></div>
        ${s.words.length ? `<p class="mute">Words these sellers use most:</p><p>${s.words.map(esc).join(', ')}</p>` : ''}
        <ul class="offers sold">${s.groups.slice(0, more ? 200 : 20).map(row).join('')}</ul>${s.groups.length > 20 && !more ? `<button data-more>Show ${s.groups.length - 20} more</button>` : ''}
        <p class="mute">Counts come only from the page you pasted, so the real number can be higher. Use this for ideas, prices and keywords. Take your own photos and write your own description, and check that you're allowed to sell the brand.</p></section>`}`;
    $('#find').onsubmit = (e) => { e.preventDefault(); ask(e.target.q.value.trim(), true); };
  }
  function view() { head('Best sellers'); draw(); if (!list) run(async () => { await load(); if (main.querySelector('#find')) draw(); }); }

  // Buka eBay, terima tampalan, tunjuk apa yang dijumpai, dan simpan hanya bila kau tekan.
  function ask(q, go) {
    if (!q) return;
    const url = getState().soldUrl.replace('QUERY', encodeURIComponent(q));
    if (go) window.open(url, '_blank', 'noopener,noreferrer');
    dialog.className = '';
    dialog.innerHTML = `<h2>Sold: ${esc(q)}</h2><ol class="todo"><li>On the eBay page, select everything and copy it. On a computer, press Ctrl+A, then Ctrl+C.</li><li>Come back here and paste it in the box.</li></ol>
      <label>Paste the eBay page here<textarea id="page" class="short" placeholder="Ctrl+V"></textarea></label><div id="found"></div>
      <div class="actions"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open eBay again ↗</a><button data-close type="button">Cancel</button></div>`;
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    const box = $('#page'); let turn = 0;
    const read = (text) => { const mine = ++turn; run(async () => {
      const r = await api('POST', '/sold/read', { text }); if (mine !== turn || !box.isConnected) return;
      $('#found').innerHTML = r.count ? `<p class="hint">Found <strong>${r.count} sale${r.count === 1 ? '' : 's'}</strong> in the last 30 days, typical price ${usd(r.mid)}.${r.older ? ` ${r.older} older left out.` : ''}${r.skipped ? ` ${r.skipped} couldn't be read.` : ''}</p><ul class="sales">${r.top.map((g) => `<li>${esc(g.name)}<small>${g.n} sold · ${usd(g.mid)}</small></li>`).join('')}</ul><button class="primary go" id="keep">Save this list</button>`
        : `<p class="note">${r.older ? `All ${r.older} sales on that page are older than 30 days.` : 'No sold items found in what you pasted. Copy the whole eBay results page, not just one part.'}</p>`;
      if ($('#keep')) $('#keep').onclick = (e) => run(async () => { at = (await api('POST', '/sold', { q, text })).id; more = false; await load(); dialog.close(); await refresh(); toast('List saved.'); }, e.currentTarget);
    }); };
    box.addEventListener('paste', (e) => {
      const html = e.clipboardData?.getData('text/html'); const text = (html && flatten(html)) || e.clipboardData?.getData('text/plain'); if (!text) return;
      e.preventDefault(); box.value = 'Page pasted.'; read(text.slice(0, 900000));
    });
    box.addEventListener('input', () => { if (box.value.length > 20) read(box.value.slice(0, 900000)); });
    dialog.showModal();
  }
  function like(g, s) {
    dialog.className = '';
    dialog.innerHTML = `<h2>List something similar?</h2><p class="mute">This adds a product with ${g.n === 1 ? 'this sold price' : `these ${Math.min(g.n, 30)} sold prices`}. Next you check the cost on Shopee, then decide. Nothing goes to eBay until you approve it.</p><form id="like"><label>Product name, in your own words<input name="name" required maxlength="200" value="${esc(g.name)}"></label><div class="actions"><button class="primary">Add and compare</button><button type="button" data-close>Cancel</button></div></form>`;
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    $('#like').onsubmit = (e) => { e.preventDefault(); run(async () => { const it = await api('POST', `/sold/${s.id}/use`, { key: g.key, name: e.target.name.value }); await load(); dialog.close(); open(it.id); go('barang'); await refresh(); scrollTo(0, 0); }, e.submitter); };
    dialog.showModal();
  }
  function click(b) {
    const d = b.dataset; const s = current();
    if (d.idea) ask(d.idea, true);
    else if (d.sold) { at = d.sold; more = false; draw(); }
    else if (d.again) ask(s.q, true);
    else if ('more' in d) { more = true; draw(); }
    else if (d.like) like(s.groups.find((g) => g.key === d.like), s);
    else if (d.unsold) confirmBox('Remove this list?', `The sold items for "${s.q}" will be removed from this app. Products you already added stay.`, 'Remove', async () => { await api('DELETE', `/sold/${d.unsold}`); at = null; await load(); });
    else return false;
    return true;
  }
  return { views: { laku: view }, click, reload: () => { list = null; } };
}
