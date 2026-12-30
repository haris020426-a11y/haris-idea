// Below target: barang yang AI dah cari tapi tak lepas peraturan. Harga, margin dan untungnya kau yang tentukan.
import { bones, HOWTO, ofRow, pushTag, recall, remember, saleLine, SHOP, shopList, shopPrice, sortBox, sortBy, web } from './ui.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const ceil2 = (n) => Math.ceil(n * 100 - 1e-9) / 100;
// Kiraan yang sama dengan server (lib/pricing.js), supaya angka berubah serta-merta semasa kau menaip.
export function sumsOf(row, goal, k) {
  if (!(row.costRm > 0) || row.shipRm == null) return null;
  const spend = row.costRm + k.postRm + row.shipRm; const at = (rm, off = 0) => (k.keep - off > 0 ? ceil2((rm + k.fixedRm) / (k.keep - off) / k.rate) : null); const v = goal.value;
  const price = goal.way === 'price' ? v : goal.way === 'market' ? round2(row.avg || row.totalUsd) : goal.way === 'profit' ? at(spend + v) : goal.way === 'roi' ? at(spend * (1 + v / 100)) : at(spend, v / 100);
  if (!(price > 0)) return null; const sale = price * k.rate; const profit = sale * k.keep - k.fixedRm - spend;
  return { price, spendRm: round2(spend), profitRm: round2(profit), marginPct: round2((profit / sale) * 100), roiPct: round2((profit / spend) * 100), vsEbay: round2((price / (row.avg || row.totalUsd) - 1) * 100) };
}
// Harga Shopee paling tinggi yang masih beri sasaran tu pada harga eBay sekarang.
export function buyBelow(row, goal, k) {
  if (row.shipRm == null) return null; const sale = (row.avg || row.totalUsd) * k.rate; const net = sale * k.keep - k.fixedRm; const v = goal.value;
  const spend = goal.way === 'roi' ? net / (1 + v / 100) : goal.way === 'margin' ? net - (sale * v) / 100 : goal.way === 'profit' ? net - v : net;
  return Math.floor((spend - k.postRm - row.shipRm) * 100) / 100;
}

const WAY = { market: 'The average eBay price', roi: 'ROI (%)', margin: 'Margin (%)', profit: 'Profit per sale (RM)' };
const s = (n, one, many = one + 's') => `${n.toLocaleString('en-MY')} ${n === 1 ? one : many}`;
const NUM = 'type="number" step="any" inputmode="decimal"';
const KEYS = ['profit', 'roi', 'push', 'last', 'recent', 'speed', 'most', 'low', 'high'];

export function createLowPage({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, BOX }) {
  const main = $('#main'); const STEP = 24; let data = null; let shown = STEP; let kind = 'all'; let words = ''; let sort = recall('below', 'profit'); const picked = new Set(); const saving = new Map(); let batch = null; let timer = 0;
  const goalOf = (r) => r.set || data.goal; const sums = (r) => sumsOf(r, goalOf(r), data.rates); const can = (r) => sums(r)?.profitRm > 0;
  const why = (r) => ({ profit: 'Low profit', check: 'Low profit', cost: `Costs over ${money(data.maxCost)}`, dear: `Likely over ${money(data.maxCost)}`, weight: 'Heavy or big', wait: 'No Shopee price' })[r.why] || 'Low profit';
  const KINDS = { all: ['All', () => true], can: ['Can be listed', can], price: ['Needs a Shopee price', (r) => !(r.costRm > 0)], loss: ['Loses money at this price', (r) => { const x = sums(r); return Boolean(x) && x.profitRm <= 0; }], ship: ['Needs a shipping cost', (r) => r.shipRm == null], mine: ['Set by you', (r) => Boolean(r.mine)] };
  const ofLow = (r) => { const x = sums(r); return { ...ofRow(r), roi: x?.roiPct ?? null, profit: x?.profitRm ?? null, price: r.avg || r.totalUsd }; };
  const found = () => sortBy(data.rows.filter((r) => KINDS[kind][1](r) && words.toLowerCase().split(/\s+/).every((w) => r.title.toLowerCase().includes(w))), sort, ofLow);
  const n1 = (v) => (v === null || v === undefined ? '' : String(Math.round(v * 100) / 100));

  // Satu ayat yang menerangkan angka pada kad.
  function said(r) {
    const x = sums(r); if (!(r.costRm > 0)) { if (r.shipRm == null) return 'Add a Shopee price and a shipping cost to see the profit.'; const g = goalOf(r); const most = buyBelow(r, g.way === 'price' ? { way: 'market', value: 0 } : g, data.rates); return most > 0 ? `${['market', 'price'].includes(g.way) ? 'You break even' : 'You reach that'} at <strong>${money(most)}</strong> or less on Shopee.` : 'At the eBay price, even a free item wouldn\'t reach that. Set a higher price or a lower target.'; }
    if (r.shipRm == null) return 'Enter the shipping cost to see the profit.'; if (!x) return 'Set a price, margin, ROI or profit.';
    const gap = Math.round(x.vsEbay); const ebay = r.avg ? 'the average eBay price' : 'the eBay price'; const where = gap > 0 ? `${gap}% above ${ebay}${gap > 10 ? ', so it may sell slowly' : ''}` : gap < 0 ? `${-gap}% below ${ebay}` : `the same as ${ebay}`;
    return x.profitRm > 0 ? `You keep <strong class="good">${money(x.profitRm)}</strong> on each sale. ${where[0].toUpperCase()}${where.slice(1)}.` : `You lose <strong class="bad">${money(Math.abs(x.profitRm))}</strong> on each sale at this price.`;
  }
  const parts = (r) => [`${money(data.rates.postRm)} delivery from Shopee`, r.shipRm == null ? (r.over ? `too ${r.big ? 'big' : 'heavy'} for SpeedPAK` : 'shipping not known') : `${money(r.shipRm)} shipping to the US${r.guess ? `, about ${r.kg} kg${r.rough ? ' (rough guess)' : ''}` : ', set by you'}`].join(' + ');
  // Kotak yang kau tetapkan tunjuk nombor kau sendiri, bukan hasil selepas harga dibundarkan.
  const boxes = (r, x) => { const v = { sell: x?.price, margin: x?.marginPct, roi: x?.roiPct, profit: x?.profitRm }; if (r.set) v[{ price: 'sell' }[r.set.way] || r.set.way] = r.set.value; return v; };
  function row(r) {
    const x = sums(r); const v = boxes(r, x); const off = r.costRm > 0 && r.shipRm != null ? '' : 'disabled'; const f = (name, label, v, extra = '') => `<label>${label}<input name="${name}" ${NUM} value="${n1(v)}" ${extra}></label>`;
    return `<li data-low="${esc(r.id)}"><span class="mini">${r.img ? `<img src="${esc(web(r.img))}" alt="" loading="lazy">` : BOX}</span><span class="offer-name"><span class="tags"><span class="tag quiet">${why(r)}</span>${pushTag(r.push)}</span>
      <label class="check"><input type="checkbox" data-low-pick="${esc(r.id)}" ${picked.has(r.id) ? 'checked' : ''} ${can(r) ? '' : 'disabled'}><strong>${esc(r.title)}</strong></label>${saleLine(r.sale)}<small>About ${r.sold.toLocaleString('en-MY')} sold in all${r.monthly ? `, ${r.monthly} a month` : ''} · <a href="${esc(web(r.url))}" target="_blank" rel="noopener noreferrer">See on eBay ↗</a> · <a href="https://shopee.com.my/search?keyword=${encodeURIComponent(r.find)}" target="_blank" rel="noopener noreferrer">Find on Shopee ↗</a></small>${r.units > 1 ? `<small>eBay sells ${r.units} together, so enter the price for ${r.units}.</small>` : ''}${r.shopee ? shopList(r.shopee, esc, money) : ''}</span>
      <span class="amount"><strong>${money(r.avg || r.totalUsd, 'USD')}</strong><small>${r.avg && r.sellers > 1 ? `average of ${r.sellers} on eBay` : 'on eBay'}</small></span>
      <form class="fix"><label>Shopee price (RM)<input name="price" ${SHOP} value="${n1(r.costRm)}" placeholder="Paste page or RM"></label>${f('ship', 'Shipping (RM)', r.shipRm, 'min="0"')}${f('sell', 'Your price (US$)', v.sell, `min="0" ${off}`)}${f('margin', 'Margin (%)', v.margin, off)}${f('roi', 'ROI (%)', v.roi, off)}${f('profit', 'Profit (RM)', v.profit, off)}
        <div class="fix-end"><p data-said>${said(r)}<small>Counts ${parts(r)}, and eBay fees.</small></p><span class="actions"><button type="button" class="primary" data-low-make="${esc(r.id)}" ${x ? '' : 'disabled'}>Make listing</button>${r.set ? `<button type="button" class="link" data-low-reset="${esc(r.id)}">Use the main setting</button>` : ''}<button type="button" class="link" data-low-remove="${esc(r.id)}">Remove</button></span></div></form></li>`;
  }

  const LEAD = { profit: 'What to earn on each sale', margin: 'Margin to keep', roi: 'ROI to keep' };
  function bar() {
    const box = $('#low-bar'); if (!box) return; const able = found().filter(can); const on = able.filter((r) => picked.has(r.id)).length;
    box.innerHTML = batch ? `<div class="bar pick"><span role="status">Making ${batch.at} of ${batch.all}…</span><button data-low-stop ${batch.stop ? 'disabled' : ''}>${batch.stop ? 'Stopping…' : 'Stop'}</button></div>`
      : able.length ? `<div class="bar pick"><label class="check"><input type="checkbox" id="low-all" ${on === able.length ? 'checked' : ''}><span>Select all ${able.length.toLocaleString('en-MY')} that can be listed</span></label><button class="primary" data-low-bulk ${picked.size ? '' : 'disabled'}>${picked.size ? `Make ${s(picked.size, 'listing')}` : 'Select products to list'}</button></div>` : '';
  }
  function list() {
    const box = $('#low-list'); if (!box) return; const rows = found(); for (const id of picked) if (!data.rows.some((r) => r.id === id && can(r))) picked.delete(id);
    box.innerHTML = rows.length ? `<ul class="offers sold low">${rows.slice(0, shown).map(row).join('')}</ul>${rows.length > shown ? `<button data-low-more>Show ${Math.min(STEP, rows.length - shown)} more of ${(rows.length - shown).toLocaleString('en-MY')}</button>` : ''}` : '<p class="empty">Nothing matches. Clear the search or choose All.</p>';
    bar();
  }
  function chips() { const box = $('#low-kinds'); if (box) box.innerHTML = Object.entries(KINDS).map(([k, [name, f]]) => [k, name, data.rows.filter(f).length]).filter(([k, , n]) => k === 'all' || n).map(([k, name, n]) => `<button class="pill" data-low-kind="${k}" aria-pressed="${k === kind}">${name} ${n.toLocaleString('en-MY')}</button>`).join(''); }
  function draw() {
    head('Below target', '<button data-tab="ai">Daily AI</button><button data-tab="lulus">Approvals</button>'); if (!data) { main.innerHTML = bones(4); return; }
    const g = data.goal; if (kind !== 'all' && !data.rows.some(KINDS[kind][1])) kind = 'all';
    main.innerHTML = `<section><h3>Set your own profit</h3><p>The daily AI found these, but they didn't fit your rules of ${money(data.minProfit)} profit, ${data.minRoi}% ROI and a Shopee price below ${money(data.maxCost)}. Nothing is thrown away. Choose how to price them, or change one product at a time. A listing only goes on eBay after you approve it.</p>
        <form id="low-goal" class="grid"><label>Price them all by<select name="way">${Object.entries(WAY).map(([k, t]) => `<option value="${k}" ${k === g.way ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label id="low-value" ${g.way === 'market' ? 'hidden' : ''}><span>${LEAD[g.way] || ''}</span><input name="value" ${NUM} min="0" value="${g.way === 'market' ? '' : n1(g.value)}"></label><div class="actions"><button>Apply to all</button></div></form><p class="mute">Products you changed yourself keep their own price.</p>
        ${data.busy ? '<p class="hint" role="status">Bringing back products the AI left out earlier. This takes a few minutes.</p>' : ''}</section>
      <section><div class="bar"><h3>${s(data.rows.length, 'product')}</h3></div>${data.rows.length ? `<div class="sift"><input type="search" id="low-seek" value="${esc(words)}" placeholder="Search products" aria-label="Search products" autocomplete="off">${sortBox('below', KEYS, sort)}</div><div class="chips" id="low-kinds"></div><p class="mute">${HOWTO}</p><div id="low-bar"></div><div id="low-list"></div>` : '<p class="mute">Nothing here yet. When the daily AI finds a product that doesn\'t fit your rules, it shows up here instead of being thrown away.</p>'}</section>`;
    const f = $('#low-goal'); f.way.onchange = () => { $('#low-value').hidden = f.way.value === 'market'; $('#low-value span').textContent = LEAD[f.way.value] || ''; if (f.way.value !== 'market' && !f.value.value) f.value.value = { roi: data.minRoi, margin: 20, profit: data.minProfit }[f.way.value]; };
    f.onsubmit = (e) => { e.preventDefault(); run(async () => { data = await api('POST', '/agent/low', { way: f.way.value, value: f.value.value }); draw(); toast('Prices updated.'); }, e.submitter); };
    chips(); list(); clearTimeout(timer); if (data.busy) timer = setTimeout(poll, 6000);
  }
  const here = () => Boolean($('#low-goal')); const typing = () => Boolean(document.activeElement?.closest?.('#main input, #main select'));
  async function poll() { if (!here()) return; try { const next = await api('GET', '/agent/low'); if (!here()) return; data.busy = next.busy; if (!typing()) { data = next; draw(); return; } } catch { /* cuba lagi */ } timer = setTimeout(poll, 6000); }

  // Taip di satu kotak, yang lain ikut. Kotak yang sedang ditaip tak disentuh.
  const rowOf = (el) => data?.rows.find((r) => r.id === el.closest('[data-low]')?.dataset.low);
  const WAYS = { sell: 'price', margin: 'margin', roi: 'roi', profit: 'profit' };
  function read(r, el) { const v = el.value.trim() === '' ? NaN : Number(el.value); if (el.name === 'price') { if (v > 0) r.costRm = v; return Number.isFinite(v); } if (el.name === 'ship') { r.shipRm = Number.isFinite(v) && v >= 0 ? v : null; r.guess = false; return true; } if (!Number.isFinite(v)) return false; r.set = { way: WAYS[el.name], value: v }; return true; }
  function fill(li, r) {
    const f = li.querySelector('form'); const x = sums(r); const off = !(r.costRm > 0 && r.shipRm != null);
    for (const [name, v] of Object.entries(boxes(r, x))) { const e = f.elements[name]; e.disabled = off; if (e !== document.activeElement) e.value = n1(v); }
    li.querySelector('[data-said]').innerHTML = `${said(r)}<small>Counts ${parts(r)}, and eBay fees.</small>`; const ok = can(r); li.querySelector('[data-low-make]').disabled = !x; const box = li.querySelector('[data-low-pick]'); box.disabled = !ok; if (!ok) { box.checked = false; picked.delete(r.id); }
  }
  main.addEventListener('input', (e) => {
    if (e.target.id === 'low-seek') { words = e.target.value.trim(); shown = STEP; list(); return; }
    const li = e.target.closest?.('[data-low]'); if (!li || !e.target.form) return; const r = rowOf(li); if (r && read(r, e.target)) fill(li, r);
  });
  function save(li, body) {
    const id = li.dataset.low; const job = (saving.get(id) || Promise.resolve()).catch(() => {}).then(() => api('POST', '/agent/low/set', { id, ...body })).then(({ row: next }) => {
      const i = data.rows.findIndex((r) => r.id === id); if (i >= 0) data.rows[i] = next; const now = main.querySelector(`[data-low="${id}"]`);
      if (now && !now.contains(document.activeElement)) now.outerHTML = row(next); else if (now) fill(now, next); chips(); bar(); return next;
    });
    saving.set(id, job); job.catch(() => {}).finally(() => { if (saving.get(id) === job) saving.delete(id); }); return job;
  }
  main.addEventListener('change', (e) => {
    const t = e.target; if (t.dataset?.sort === 'below') { sort = t.value; remember('below', sort); shown = STEP; list(); return; }
    if (t.id === 'low-all') { picked.clear(); if (t.checked) for (const r of found().filter(can)) picked.add(r.id); list(); $('#low-all')?.focus(); return; }
    if (t.dataset?.lowPick) { if (t.checked) picked.add(t.dataset.lowPick); else picked.delete(t.dataset.lowPick); bar(); return; }
    const li = t.closest?.('[data-low]'); if (!li || !t.form || t.value === 'Shopee page') return;
    const body = t.name === 'price' ? (t.value.trim() ? { price: t.value } : null) : t.name === 'ship' ? { shipRm: t.value.trim() === '' ? null : t.value } : t.value.trim() === '' ? null : { way: WAYS[t.name], value: t.value }; if (body) run(() => save(li, body)); else list();
  });
  main.addEventListener('submit', (e) => {
    const li = e.target.closest?.('[data-low]'); if (!li) return; e.preventDefault(); e.stopImmediatePropagation(); const got = shopPrice(e.target); if (!got.text) { document.activeElement?.blur(); return; } // Enter = simpan, sama macam keluar dari kotak
    run(async () => { const r = await save(li, got); toast(r.shopee?.from?.length > 1 ? `Average ${money(r.costRm)} from ${r.shopee.from.length} shops.` : `Shopee price saved: ${money(r.costRm)}.`); });
  }, true);

  async function make(id, loss) { await saving.get(id); const r = await api('POST', '/agent/low/make', { id, ...(loss && { loss }) }); data.rows = data.rows.filter((x) => x.id !== id); picked.delete(id); return r; }
  async function bulk() {
    const ids = found().filter((r) => picked.has(r.id)).map((r) => r.id).concat([...picked]).filter((id, i, a) => a.indexOf(id) === i); batch = { at: 0, all: ids.length, stop: false }; let good = 0; let bad = 0; let line = 0; let last = '';
    for (const id of ids) { if (batch.stop || line >= 3) break; batch.at++; bar(); try { await make(id); good++; line = 0; } catch (e) { bad++; line++; last = e.message; } } // tiga gagal berturut: mungkin masalah eBay, jangan teruskan
    const left = ids.length - good - bad; batch = null; await refresh(); toast([`${s(good, 'listing')} made. Finish ${good === 1 ? 'it' : 'them'} in Approvals.`, bad && `${bad} not made: ${last}`, left && `${left} not started.`].filter(Boolean).join(' '));
  }
  async function load() { const next = await api('GET', '/agent/low'); data = next; if (here() || main.querySelector('.bones')) { if (document.querySelector('[data-tab="rendah"][aria-current]') && !typing()) draw(); } }
  function view() { draw(); run(load); }
  function click(b) {
    const d = b.dataset;
    if (d.lowKind) { kind = d.lowKind; shown = STEP; chips(); list(); }
    else if ('lowMore' in d) { shown += STEP; list(); }
    else if ('lowBulk' in d) run(bulk);
    else if ('lowStop' in d) { if (batch) batch.stop = true; bar(); }
    else if (d.lowMake) run(async () => {
      await saving.get(d.lowMake); const x = sums(data.rows.find((r) => r.id === d.lowMake)); const go = async (loss) => { const r = await make(d.lowMake, loss); await refresh(); toast(`Listing made at ${money(r.price, 'USD')}. Finish it in Approvals.`); };
      if (x.profitRm > 0) await go(); else confirmBox('Make this listing at a loss?', `You lose ${money(Math.abs(x.profitRm))} on every sale at ${money(x.price, 'USD')}. It becomes a draft, and still needs your approval before it goes on eBay.`, 'Make it anyway', () => go(true));
    }, b);
    else if (d.lowReset) run(() => save(b.closest('[data-low]'), { way: '' }));
    else if (d.lowRemove) run(async () => { await api('POST', '/agent/low/remove', { id: d.lowRemove }); data.rows = data.rows.filter((r) => r.id !== d.lowRemove); picked.delete(d.lowRemove); chips(); list(); }, b);
    else return false;
    return true;
  }
  return { views: { rendah: view }, click };
}
