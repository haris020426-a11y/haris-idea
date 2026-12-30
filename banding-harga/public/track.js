// Dashboard, stok dan duit.
import { stale } from './product.js';
import { oldSold } from './sold.js';
import { ofItem, pushTag, saleLine, sortBy } from './ui.js';
const TYPE = { sale: 'Sale', purchase: 'Stock bought', expense: 'Expense', income: 'Other income', adjust: 'Stock adjustment' };
const CHANNEL = { shopee: 'Shopee', ebay: 'eBay', other: 'Other' };
const PERIOD = { today: 'Today', week: 'This week', month: 'This month', year: 'This year' };
const LAST = { today: 'Yesterday', week: 'Last week', month: 'Last month', year: 'Last year' };
const BEFORE = { today: 'yesterday by this time', week: 'last week by this point', month: 'last month by this point', year: 'last year by this point' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const NS = 'http://www.w3.org/2000/svg';

export function createTrack({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, books }) {
  const main = $('#main');
  const dialog = $('#dialog');
  let filter = 'all'; let more = 8; // baris stok listing yang ditunjuk
  let charts = [];
  let orders = null; let tried = 0; let trouble = ''; // order eBay yang belum masuk rekod

  const day = (s) => `${DAYS[new Date(s + ':00Z').getUTCDay()]} ${+s.slice(8, 10)} ${MONTHS[+s.slice(5, 7) - 1]}`;
  const when = (s) => `${+s.slice(8, 10)} ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}, ${s.slice(11)}`;
  const nowKL = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'short', timeStyle: 'short' }).format(new Date()).replace(' ', 'T');
  const count = (n, one) => `${n.toLocaleString('en-MY')} ${one}${n === 1 ? '' : 's'}`;
  const signed = (n) => (n < 0 ? '−' : '') + money(Math.abs(n));
  const label = (b, p) => (p === 'today' ? b.at.slice(11) : p === 'year' ? MONTHS[+b.at.slice(5, 7) - 1] : p === 'week' ? day(b.at) : `${+b.at.slice(8, 10)} ${MONTHS[+b.at.slice(5, 7) - 1]}`);

  function niceMax(v) {
    if (v <= 4) return 4;
    const p = 10 ** Math.floor(Math.log10(v / 4));
    const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k * 4 >= v && (p >= 10 || Number.isInteger(k)));
    return (step || 10 * p) * 4;
  }
  const svg = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent?.append(n); return n; };

  function draw({ id, keys, fmt, floor, tall }) {
    const box = $('#' + id); if (!box) return;
    const { buckets, period, now } = getState().report; const line = tall && buckets.some((b) => b.before);
    const w = box.clientWidth; const h = tall ? 250 : 210; const L = 48; const R = 8; const T = 10; const B = 26;
    const max = niceMax(Math.max(...buckets.flatMap((b) => [...keys.map((k) => b[k]), line ? b.before : 0])) || floor);
    const today = buckets.findLastIndex((b) => b.at <= now);
    const band = (w - L - R) / buckets.length;
    const bw = Math.max(1.5, Math.min(24, (band * 0.72 - 2) / 2));
    const y = (v) => T + (h - T - B) * (1 - v / max);
    const root = svg('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h });
    for (let i = 0; i <= 4; i++) {
      const v = (max / 4) * i;
      svg('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), class: 'gridline' }, root);
      svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, root).textContent = max >= 10000 ? v / 1000 + 'K' : v.toLocaleString('en-MY');
    }
    const every = Math.ceil(buckets.length / Math.max(2, Math.floor((w - L - R) / (period === 'week' ? 72 : 52))));
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
    buckets.forEach((b, i) => {
      const cx = L + band * (i + 0.5);
      const g = svg('g', { class: 'band', tabindex: 0, role: 'img', 'aria-label': `${label(b, period)}: in ${fmt(b[keys[0]])}, out ${fmt(b[keys[1]])}` }, root);
      svg('rect', { x: cx - band / 2, y: T, width: band, height: h - T - B, class: 'hit' }, g);
      keys.forEach((k, j) => {
        if (!b[k]) return;
        const x = j ? cx + 1 : cx - 1 - bw; const top = Math.min(y(b[k]), y(0) - 1.5); const r = Math.min(4, bw / 2, y(0) - top);
        svg('path', { class: j ? 'out' : 'in', d: `M${x} ${y(0)}V${top + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z` }, g);
      });
      if (i % every === 0) svg('text', { x: cx, y: h - 6, 'text-anchor': 'middle', class: i === today ? 'now' : '' }, root).textContent = label(b, period);
      const show = () => {
        tip.replaceChildren();
        const head = document.createElement('div'); head.textContent = label(b, period); tip.append(head);
        keys.forEach((k, j) => { const r = document.createElement('div'); const key = document.createElement('i'); key.className = j ? 'out' : 'in'; const v = document.createElement('b'); v.textContent = fmt(b[k]); r.append(key, v, j ? ' out' : ' in'); tip.append(r); });
        if (line) { const r = document.createElement('div'); const key = document.createElement('i'); key.className = 'was'; const v = document.createElement('b'); v.textContent = fmt(b.before); r.append(key, v, ` in, ${LAST[period].toLowerCase()}`); tip.append(r); }
        tip.hidden = false;
        tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, cx - tip.offsetWidth / 2)) + 'px';
      };
      g.addEventListener('pointerenter', show); g.addEventListener('focus', show);
      g.addEventListener('pointerleave', () => { tip.hidden = true; }); g.addEventListener('blur', () => { tip.hidden = true; });
    });
    if (line) svg('path', { class: 'before', d: buckets.map((b, i) => `${i ? 'L' : 'M'}${L + band * (i + 0.5)} ${y(b.before)}`).join('') }, root);
    box.replaceChildren(root, tip);
    if (!buckets.some((b) => keys.some((k) => b[k]))) { const p = document.createElement('p'); p.className = 'nothing'; p.textContent = box.dataset.empty; box.append(p); }
  }
  let resizeTimer;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => charts.forEach(draw), 120); });

  function chartCard(id, title, keys, fmt, empty, floor, tall) {
    const { buckets, period } = getState().report;
    const used = buckets.filter((b) => keys.some((k) => b[k]));
    charts.push({ id, keys, fmt, floor, tall });
    return `<section><div class="bar"><h3>${title}</h3><span class="legend"><i class="in"></i>In <i class="out"></i>Out${tall && buckets.some((b) => b.before) ? ` <i class="was"></i>In, ${LAST[period].toLowerCase()}` : ''}</span></div><div class="chart" id="${id}" data-empty="${empty}"></div>
      ${used.length ? `<details><summary>Show as table</summary><table><thead><tr><th>${PERIOD[period]}</th><th class="n">In</th><th>Out</th></tr></thead><tbody>${used.map((b) => `<tr><td>${label(b, period)}</td><td class="n">${fmt(b[keys[0]])}</td><td>${fmt(b[keys[1]])}</td></tr>`).join('')}</tbody></table></details>` : ''}</section>`;
  }

  const tile = (name, value, sub, cls = '') => `<div><span class="mute">${name}</span><strong class="${cls}">${value}</strong><small>${sub}</small></div>`;
  const recordBtn = '<button class="primary" data-record="sale">+ Record</button>';

  function payoutRows(list) {
    return list.map((e) => `<div class="line"><span><strong>${money(e.netRm)}</strong><small>${esc(e.itemName)} · ${CHANNEL[e.channel]} · sold ${when(e.at)}</small></span>${e.receivedAt ? '<span class="tag ok">✓ Received</span>' : `<span class="end-col">${e.overdue ? '<span class="tag late">! Over 7 days</span>' : ''}<button data-received="${e.id}">Mark received</button></span>`}</div>`).join('');
  }

  // Semak order eBay sendiri bila Dashboard atau Money dibuka, paling kerap setiap 10 minit.
  async function loadOrders(force) {
    if (!getState().ebay.connected) { orders = null; tried = 0; return; }
    if (!force && Date.now() - tried < 6e5) return;
    tried = Date.now();
    try { orders = await api('GET', '/ebay/orders'); trouble = ''; } catch (e) { trouble = e.message; if (force) throw e; }
    if (!force && !dialog.open && !document.activeElement?.matches('input, textarea, select')) await refresh();
  }

  function orderSection() {
    const s = getState(); if (!s.ebay.connected) return '';
    const rows = orders?.rows || []; const matched = rows.filter((r) => r.itemId && r.amountRm !== null);
    return `<section id="orders"><div class="bar"><h3>eBay orders</h3><button data-orders>Check now</button></div>
      ${trouble ? `<p class="hint">${esc(trouble)}</p>` : ''}${(orders?.changed || []).map((c) => `<p class="hint">Order ${esc(c.orderId)} (${esc(c.title)}) was cancelled or refunded on eBay. Delete its sale below if the item came back.</p>`).join('')}
      ${rows.length ? `<p class="mute">Paid orders from the last 90 days that aren't in your records yet. Adding one takes the units out of stock and adds the sale to upcoming payouts.</p>${matched.length > 1 ? `<div class="actions"><button class="primary" data-addall>Add all ${matched.length} matched orders</button></div>` : ''}` : `<p class="mute empty">${orders ? 'All paid orders are in your records.' : trouble ? '' : 'Checking eBay…'}</p>`}
      ${rows.map((r) => `<div class="line order"><span><strong>${esc(r.title)}</strong><small>${when(r.at)} · ${count(r.qty, 'unit')} · ${r.amountRm === null ? 'not in US$ or RM, record it yourself' : `${money(r.amountRm)}, fees ${r.estimated ? 'about ' : ''}${money(r.feeRm)}`}${r.partRefund ? ' · partly refunded, check the amount' : ''}</small></span><span class="end-col"><select aria-label="Product for ${esc(r.title)}" data-for="${esc(r.key)}"><option value="">Choose a product</option>${s.items.map((i) => `<option value="${i.id}" ${i.id === r.itemId ? 'selected' : ''}>${esc(i.name)} (${i.stock.onHand} in stock)</option>`).join('')}</select><button data-add="${esc(r.key)}" ${r.amountRm === null ? 'disabled' : ''}>Add</button><button data-hide="${esc(r.key)}">Hide</button></span></div>`).join('')}</section>`;
  }
  async function addOrders(add) {
    const r = await api('POST', '/ebay/orders', { add }); orders = { rows: r.rows, changed: r.changed, health: r.health };
    await refresh();
    toast([r.added ? `${count(r.added, 'order')} added.` : '', r.failed.length > 1 ? `${r.failed.length} not added. ${r.failed[0].error}` : r.failed[0]?.error].filter(Boolean).join(' ') || 'Nothing to add.');
  }

  // Untung rugi sebenar, seperti buku kau: jualan, tolak yuran, tolak kos barang yang terjual, tolak belanja.
  const spans = () => `<div class="seg" role="group" aria-label="Period">${Object.entries(PERIOD).map(([k, l]) => `<button data-period="${k}" aria-pressed="${k === getState().report.period}">${l}</button>`).join('')}</div>`;
  function pnl(pick) {
    const { profit, period } = getState().report; if (!profit) return ''; const n = profit.now; const b = profit.before;
    const line = (name, v, cls = '') => `<div class="${cls}"><dt>${name}</dt><dd>${v}</dd></div>`; const less = (v) => (v ? '−' + money(v) : money(0));
    return `<section id="pnl"><div class="bar"><h3>Profit and loss</h3>${pick ? spans() : `<small>${PERIOD[period]}</small>`}</div><dl class="sum">${line('Sales', money(n.salesRm))}${line('Platform fees', less(n.feesRm))}${line('Cost of items sold', less(n.goodsRm))}${line('Gross profit', signed(n.grossRm), 'sub')}${n.otherRm ? line('Other income', money(n.otherRm)) : ''}${line('Expenses', less(n.costsRm))}<div class="total"><dt>Net profit</dt><dd class="${n.netRm < 0 ? 'bad' : n.netRm > 0 ? 'good' : ''}">${signed(n.netRm)}</dd></div></dl>
      <p class="mute">${n.marginPct === null ? 'No sales in this period.' : `Gross margin ${n.marginPct}%${n.roiPct === null ? '' : `, ROI ${n.roiPct}% on the items sold`}.`} Net profit ${BEFORE[period]}: ${signed(b.netRm)}. Stock you bought but haven't sold isn't counted as a loss.</p>${n.noCost ? `<p class="hint">${count(n.noCost, 'sale')} ${n.noCost === 1 ? 'has' : 'have'} no purchase cost recorded, so the real profit is lower. Record what you paid under Stock in.</p>` : ''}</section>`;
  }
  // Lima barang yang patut disiapkan dulu: baru terjual, laku, dan untungnya sihat.
  function pushFirst() {
    const all = getState().items.filter((i) => i.sale && i.decision !== 'skipped' && !['published', 'publishing'].includes(i.status) && ['first', 'next'].includes(i.sale.push.level)); if (!all.length) return '';
    return `<section id="push"><div class="bar"><h3>Push these first</h3><button class="link" data-tab="lulus">View all</button></div>${sortBy(all, 'push', ofItem).slice(0, 5).map((i) => `<div class="line"><span><strong>${esc(i.listing.title || i.name)}</strong>${saleLine(i.sale)}</span><span class="end-col">${pushTag(i.sale.push)}<button data-open="${i.id}">Open</button></span></div>`).join('')}</section>`;
  }

  function attention() {
    const s = getState(); const out = [];
    const tracked = s.items.filter((i) => i.stock.moves);
    for (const i of tracked.filter((x) => x.stock.onHand <= s.settings.lowStock)) out.push([i.stock.onHand ? `${esc(i.name)}: only ${i.stock.onHand} left` : `${esc(i.name)}: out of stock`, `<button data-record="purchase" data-item="${i.id}">Restock</button>`]);
    const late = s.report.payouts.waiting.filter((e) => e.overdue);
    if (late.length) out.push([`${count(late.length, 'payout')} waiting more than 7 days`, '<button data-tab="duit">View</button>']);
    const fresh = orders?.rows.length; if (fresh) out.push([`${count(fresh, 'eBay order')} not in your records yet`, '<button data-tab="duit">View</button>']);
    const due = (orders?.health?.ship || []); const late2 = due.filter((o) => o.late).length; const soon = due.filter((o) => o.soon).length;
    if (late2 || soon) out.unshift([late2 ? `${count(late2, 'eBay order')} past the shipping date` : `${count(soon, 'eBay order')} to ship within 2 days`, '<button data-tab="panduan">View</button>']);
    const risky = s.items.filter((i) => i.status === 'published' && i.safety?.level === 'stop').length; if (risky) out.push([`${count(risky, 'live listing')} may break an eBay rule`, '<button data-tab="panduan">View</button>']);
    if (s.agent?.waiting) out.push([`${count(s.agent.waiting, 'listing')} from your daily AI`, '<button data-tab="ai">View</button>']);
    if (s.agent?.asks) out.push([`${count(s.agent.asks, 'product')} need${s.agent.asks === 1 ? 's' : ''} a Shopee price`, '<button data-tab="ai">Check</button>']);
    if (s.reports?.unread) out.push([count(s.reports.unread, 'new team report'), '<button data-tab="laporan">View</button>']);
    const old = s.items.filter(stale).length; if (old) out.push([`${count(old, 'Shopee price')} not checked for over 7 days`, '<button data-stale>Check</button>']);
    const aged = (s.sold || []).filter(oldSold).length; if (aged) out.push([`${count(aged, 'best seller list')} not updated for over 7 days`, '<button data-tab="laku">Update</button>']);
    const wait = s.items.filter((i) => i.status === 'pending').length;
    if (wait) out.push([`${count(wait, 'listing')} awaiting your approval`, '<button data-tab="lulus">Review</button>']);
    for (const i of s.items.filter((x) => x.status === 'failed')) out.push([`${esc(i.name)}: publish failed`, `<button data-open="${i.id}">Open</button>`]);
    return `<section><h3>Needs your attention</h3>${out.length ? out.map(([t, b]) => `<div class="line"><span>${t}</span>${b}</div>`).join('') : '<div class="clear"><span aria-hidden="true">✓</span><strong>All clear</strong><p class="mute">Nothing needs your attention right now.</p><p class="mute checks"><span>✓ No low stock</span><span>✓ No late payouts</span><span>✓ No listings waiting</span></p></div>'}</section>`;
  }

  // Semua listing: modal, anggaran untung, dan sama ada jualan sebenar tally dengan anggaran.
  function planSection() {
    const p = getState().plan; if (!p?.rows.length) return '';
    const part = (g) => `${count(g.listings, 'listing')}, ${count(g.units, 'unit')}`; const t = p.sold; const gap = (n) => `<span class="${n < 0 ? 'bad' : 'good'}">${Math.abs(n) < 0.01 ? 'Exactly as estimated' : `${money(Math.abs(n))} ${n < 0 ? 'below' : 'above'} estimate`}</span>`;
    const none = p.live.noCost + p.waiting.noCost;
    const row = (r) => `<div class="line"><span><button class="link plan-name" data-open="${r.id}">${esc(r.name)}</button><small>${r.stage === 'live' ? '<span class="tag ok">Live</span>' : '<span class="tag">Not live yet</span>'} ${count(r.units, 'unit')} left${r.buyRm === null ? ' · no cost yet' : ` · capital ${money(r.buyRm)} · sells for ${money(r.sellRm)}`}${r.onHand ? ` · ${count(r.onHand, 'unit')} in hand` : ''}</small>${r.sold ? `<small>Sold ${count(r.sold.qty, 'unit')}${r.sold.realRm === null ? '' : `, profit ${signed(r.sold.realRm)}: ${gap(r.sold.gapRm)}${r.sold.paid ? '' : ', using the planned cost'}`}</small>` : ''}</span><span class="end-col"><span class="amount"><strong class="${r.profitRm < 0 ? 'bad' : ''}">${r.profitRm === null ? '–' : signed(r.profitRm)}</strong><small>est. profit each</small></span>${r.onHand || !r.units ? '' : `<button data-record="purchase" data-item="${r.id}" ${r.buyRm ? `data-amt="${r.buyRm}"` : ''}>I bought it</button>`}</span></div>`;
    return `<section id="plan"><div class="bar"><h3>Listing stock</h3><small>${count(p.rows.length, 'listing')}</small></div>
      <div class="tiles small">${tile('Capital, live', money(p.live.capitalRm), part(p.live))}${tile('Estimated profit, live', signed(p.live.profitRm), 'If every unit sells')}${tile('Capital, not live yet', money(p.waiting.capitalRm), part(p.waiting))}${tile('Estimated profit, not live yet', signed(p.waiting.profitRm), 'If you approve and sell all')}</div>
      ${t.units ? `<p>Sold ${count(t.units, 'unit')}. Profit <strong>${signed(t.realRm)}</strong>, estimate ${signed(t.planRm)}: ${gap(t.gapRm)}.</p>` : ''}
      ${p.rows.slice(0, more).map(row).join('')}
      ${p.rows.length > more ? `<div class="actions"><button data-planmore>Show ${Math.min(24, p.rows.length - more)} more</button></div>` : ''}
      <p class="mute">Capital is the item price plus delivery to you in Malaysia. Profit is after eBay fees, US duty and shipping to the buyer. After a sale it uses the real sale amount and fees, but shipping and duty stay estimated. These are plans, so they aren't in Money out until you press "I bought it".${none ? ` ${count(none, 'listing')} ${none === 1 ? 'has' : 'have'} no cost yet and ${none === 1 ? 'isn\'t' : 'aren\'t'} in the totals.` : ''}</p></section>`;
  }

  function dashboard() {
    const s = getState(); const r = s.report; const c = r.current; const p = r.previous; const before = BEFORE[r.period]; const wait = r.payouts.waiting;
    const vs = (v, f = money) => (v ? `${f(v)} ${before}` : `None ${before}`);
    const stock = s.items.filter((i) => i.stock.moves);
    const channels = Object.keys(CHANNEL).map((k) => [k, c.channels[k] || { orders: 0, sales: 0 }]);
    charts = [];
    head('Dashboard', `${spans()}${s.phone ? '' : '<button data-scan>Scan receipt</button>'}${recordBtn}`);
    main.innerHTML = `${s.ledgerCount ? '' : '<section class="start"><div><strong>Start here</strong><p class="mute">Your numbers fill in as you record what you buy and sell.</p></div><div class="actions"><button class="primary" data-record="purchase">Add stock you have</button><button data-record="sale">Record a sale</button><button data-tab="barang">Check a price</button></div></section>'}
    <section class="tiles">${tile('Money in', money(c.moneyIn), vs(p.moneyIn))}${tile('Money out', money(c.moneyOut), vs(p.moneyOut))}${tile('Net cash', signed(c.net), c.net < 0 ? 'More out than in' : 'Money in minus money out', c.net < 0 ? 'bad' : '')}${tile('Upcoming payouts', money(r.payouts.totalRm), wait.length ? `${count(wait.length, 'sale')} not paid out yet` : 'Nothing waiting')}</section>
    ${chartCard('c-money', 'Money in and out (RM)', ['moneyIn', 'moneyOut'], money, 'No money moved in this period.', 200, true)}
    <section class="tiles small">${tile('Orders', c.orders, vs(p.orders, String))}${tile('Average order', c.avgOrder === null ? '–' : money(c.avgOrder), c.orders ? 'Before fees' : 'No orders yet')}${tile('Stock in', count(c.unitsIn, 'unit'), vs(p.unitsIn, String))}${tile('Stock out', count(c.unitsOut, 'unit'), vs(p.unitsOut, String))}</section>
    ${planSection()}
    <div class="board"><div>${attention()}${pushFirst()}${chartCard('c-stock', 'Stock in and out (units)', ['unitsIn', 'unitsOut'], (v) => v.toLocaleString('en-MY'), 'No stock moved in this period.', 4)}
    <section><div class="bar"><h3>Sales by channel</h3><small>Share of sales, ${PERIOD[r.period].toLowerCase()}</small></div>${channels.map(([k, v]) => `<div class="line channel"><span class="logo ${k}">${CHANNEL[k]}</span><span>${count(v.orders, 'order')}</span><span class="amount">${money(v.sales)}</span><span class="share">${c.sales ? ((v.sales / c.sales) * 100).toFixed(1) : '0.0'}%</span></div>`).join('')}</section></div>
    <div>${pnl()}<section><div class="bar"><h3>Payouts</h3><button class="link" data-tab="duit">View all</button></div><div class="bank"><span>Waiting to reach your bank</span><strong>${money(r.payouts.totalRm)}</strong><small>${wait.length ? `${count(wait.length, 'sale')} not paid out yet` : 'Nothing waiting'}</small></div>${payoutRows(wait.slice(0, 3)) + payoutRows(r.payouts.recent.slice(0, wait.length ? 2 : 4)) || '<p class="mute empty">Sales you record show up here until the money reaches your bank.</p>'}</section>
    <section><div class="bar"><h3>Stock on hand</h3><button class="link" data-tab="stok">View all</button></div>${stock.length ? `<table><thead><tr><th>Product</th><th>Units</th></tr></thead><tbody>${stock.toSorted((a, b) => a.stock.onHand - b.stock.onHand).slice(0, 6).map((i) => `<tr><td>${esc(i.name)}</td><td>${i.stock.onHand}</td></tr>`).join('')}</tbody></table>` : '<p class="mute empty">No stock recorded yet.</p>'}</section></div></div>`;
    charts.forEach(draw); loadOrders().catch(() => {});
  }

  function entryRows(list) {
    if (!list.length) return '<p class="mute empty">No records yet.</p>';
    return list.map((e) => {
      const u = e.type === 'purchase' || e.type === 'adjust' ? e.qty : e.type === 'sale' ? -e.qty : 0;
      const amt = e.amountRm === undefined ? '' : e.type === 'sale' ? '+' + money(e.amountRm - e.feeRm) : (e.type === 'income' ? '+' : '−') + money(e.amountRm);
      return `<div class="line"><span><strong>${TYPE[e.type]}${e.itemName ? `: ${esc(e.itemName)}` : ''}</strong><small>${when(e.at)}${e.channel ? ` · ${CHANNEL[e.channel]}` : ''}${e.feeRm ? ` · fees ${money(e.feeRm)}` : ''}${e.type === 'sale' && !e.receivedAt ? ' · payout not received' : ''}${e.category ? ` · ${esc(getState().categories[e.category])}` : ''}${e.receipt ? ` · ${esc(e.receipt.seller)}, <a href="${esc(e.receipt.image)}" target="_blank" rel="noopener">receipt</a>` : ''}${e.note ? ` · ${esc(e.note)}` : ''}</small></span><span class="end-col"><span class="amount">${amt ? `<strong>${amt}</strong>` : ''}${u ? `<small>${u > 0 ? '+' : '−'}${count(Math.abs(u), 'unit')}</small>` : ''}</span><button class="danger" data-undo="${e.id}" ${e.receipt ? 'data-kept' : ''} aria-label="Delete this record">Delete</button></span></div>`;
    }).join('');
  }

  const older = (s) => (s.ledgerCount > s.ledger.length ? `<p class="mute">Only the latest ${s.ledger.length} of ${s.ledgerCount} records are listed here. Use Money, Export for Excel to see everything. Totals include every record.</p>` : '');

  function stockView() {
    const s = getState(); const value = s.items.reduce((n, i) => n + (i.stock.valueRm || 0), 0);
    const units = s.items.reduce((n, i) => n + i.stock.onHand, 0);
    head('Stock', '<button class="primary" data-record="purchase">+ Stock in</button><button data-record="sale">+ Sale</button><button data-record="adjust">Adjust count</button>');
    main.innerHTML = `<section class="tiles small two">${tile('Units on hand', units.toLocaleString('en-MY'), `Across ${count(s.items.filter((i) => i.stock.moves).length, 'product')}`)}${tile('Stock value', money(value), 'At average purchase cost')}</section>
    <section><h3>Products</h3>${s.items.length ? `<div class="scroll"><table><thead><tr><th>Product</th><th class="n">In</th><th class="n">Out</th><th class="n">On hand</th><th class="n">Avg cost</th><th>Value</th></tr></thead><tbody>${s.items.map((i) => { const k = i.stock; return `<tr><td>${esc(i.name)}${k.moves && k.onHand <= s.settings.lowStock ? ` <span class="tag late">! ${k.onHand ? 'Low' : 'Out of stock'}</span>` : ''}</td><td class="n">${k.unitsIn}</td><td class="n">${k.unitsOut}</td><td class="n"><strong>${k.onHand}</strong></td><td class="n">${money(k.avgCostRm)}</td><td>${money(k.valueRm)}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="mute empty">No products yet. Press "Stock in" and type a new product name.</p>'}</section>
    <section><h3>Stock movements</h3>${entryRows(s.ledger.filter((e) => e.itemId))}${older(s)}</section>`;
  }

  function moneyView() {
    const s = getState(); const p = s.report.payouts;
    const list = s.ledger.filter((e) => e.type !== 'adjust' && (filter === 'all' || (filter === 'in' ? ['sale', 'income'] : ['purchase', 'expense']).includes(e.type)));
    head('Money', s.phone ? '<button class="primary" data-record="sale">+ Money in</button><button data-record="expense">+ Money out</button><button data-export>Export for Excel</button>' : '<button class="primary" data-scan>Scan receipt</button><button data-documents>Create document</button><button data-record="sale">+ Money in</button><button data-record="expense">+ Money out</button><a class="btn" href="/api/export.csv" download>Export for Excel</a>');
    main.innerHTML = `${s.phone ? '' : books.nav('duit')}${orderSection()}${pnl(true)}<section><div class="bar"><h3>Upcoming payouts</h3><strong>${money(p.totalRm)}</strong></div>${payoutRows(p.waiting) || '<p class="mute empty">Nothing waiting. All recorded sales have been paid out.</p>'}</section>
    <section><div class="bar"><h3>Transactions</h3><div class="seg" role="group" aria-label="Filter">${[['all', 'All'], ['in', 'In'], ['out', 'Out']].map(([k, l]) => `<button data-filter="${k}" aria-pressed="${k === filter}">${l}</button>`).join('')}</div></div>${entryRows(list)}${older(s)}</section>`;
    loadOrders().catch(() => {});
  }

  function form(type, itemId = '', keep = {}) {
    const now = nowKL(); const s = getState(); const goods = ['sale', 'purchase', 'adjust'].includes(type);
    const money$ = { sale: 'Sale total (RM)', purchase: 'Total paid (RM)', expense: 'Amount (RM)', income: 'Amount (RM)' }[type];
    dialog.className = '';
    dialog.innerHTML = `<h2>Record</h2><form id="rec"><div class="seg wrap" role="group" aria-label="What happened">${Object.entries(TYPE).map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${k === type}">${l}</button>`).join('')}</div><div class="grid">
      ${goods ? `<label class="wide">Product<select name="itemId"><option value="">${type === 'purchase' ? 'New product (type the name below)' : 'Choose a product'}</option>${s.items.map((i) => `<option value="${i.id}" ${i.id === itemId ? 'selected' : ''}>${esc(i.name)} (${i.stock.onHand} in stock)</option>`).join('')}</select></label>` : ''}
      ${type === 'purchase' ? '<label class="wide" id="newname">New product name<input name="newName" maxlength="200"></label>' : ''}
      ${goods ? `<label>${type === 'adjust' ? 'Change in units' : 'Quantity'}<input name="qty" type="number" step="1" ${type === 'adjust' ? '' : 'min="1" value="1"'} required>${type === 'adjust' ? '<small>Use a minus for lost or damaged, e.g. -2</small>' : ''}</label>` : ''}
      ${money$ ? `<label>${money$}<input name="amountRm" type="number" step="0.01" min="0.01" inputmode="decimal" required></label>` : ''}
      ${type === 'sale' ? '<label>Sold on<select name="channel"><option value="shopee">Shopee</option><option value="ebay">eBay</option><option value="other">Other</option></select></label><label>Platform fees (RM)<input name="feeRm" type="number" step="0.01" min="0" inputmode="decimal"><small id="est"></small></label>' : ''}
      ${type === 'expense' ? `<label>Category<select name="category">${Object.entries(s.categories).map(([k, l]) => `<option value="${k}" ${k === 'other' ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}
      <label>Date and time<input name="at" type="datetime-local" max="${now}" value="${now}" required></label>
      <label class="wide">Note (optional)<input name="note" maxlength="300" placeholder="${type === 'expense' ? 'e.g. postage, packaging, ads' : ''}"></label>
      ${type === 'sale' ? '<label class="wide check"><input type="checkbox" name="received"> The money is already in my bank</label>' : ''}
      </div><div class="actions"><button class="primary">Save record</button><button type="button" data-close>Cancel</button></div></form>`;
    const f = $('#rec');
    for (const k in keep) if (f.elements[k] && k !== 'itemId') f.elements[k].value = keep[k];
    const sync = () => {
      if (type === 'purchase') $('#newname').hidden = Boolean(f.itemId.value);
      if (type !== 'sale') return;
      const amt = Number(f.amountRm.value); const t = s.settings; const ch = f.channel.value;
      const est = ch === 'shopee' ? (amt * t.shopeeFeePct) / 100 + t.shopeeFixedRm : (amt * (t.ebayFeePct + t.ebayFxPct)) / 100 + t.ebayFixedUsd * t.usdMyr;
      $('#est').innerHTML = amt > 0 && ch !== 'other' ? `<button type="button" class="link" data-est="${est.toFixed(2)}">Use estimate ${money(est)}</button>` : 'Blank = no fees';
    };
    f.oninput = sync; sync();
    f.onsubmit = (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(f)); body.type = type; body.received = Boolean(f.received?.checked);
      run(async () => { await api('POST', '/ledger', body); books?.changed(); dialog.close(); await refresh(); toast('Record saved.'); }, e.submitter);
    };
    if (!dialog.open) dialog.showModal();
  }

  function click(b) {
    const d = b.dataset;
    if (d.record) form(d.record, d.item, d.amt ? { amountRm: d.amt } : {});
    else if ('planmore' in d) { more += 24; const y = scrollY; dashboard(); scrollTo(0, y); }
    else if (d.kind) { const f = $('#rec'); const { itemId, amountRm, at, note } = Object.fromEntries(new FormData(f)); form(d.kind, itemId, Object.fromEntries(Object.entries({ amountRm, at, note }).filter(([, v]) => v))); }
    else if (d.est) $('#rec').feeRm.value = d.est;
    else if ('close' in d) dialog.close();
    else if (d.filter) { filter = d.filter; moneyView(); }
    else if (d.received) run(async () => { await api('POST', `/ledger/${d.received}/received`); await refresh(); toast('Payout marked as received.'); }, b);
    else if ('orders' in d) run(async () => { await loadOrders(true); await refresh(); toast(orders.rows.length ? `${count(orders.rows.length, 'order')} to add.` : 'No new orders.'); }, b);
    else if (d.add) { const itemId = b.parentElement.querySelector('select').value; if (itemId) run(() => addOrders([{ key: d.add, itemId }]), b); else toast('Choose which product this is first.'); }
    else if ('addall' in d) run(() => addOrders(orders.rows.filter((r) => r.itemId && r.amountRm !== null).map((r) => ({ key: r.key }))), b);
    else if (d.hide) run(async () => { await api('POST', '/ebay/orders', { hide: [d.hide] }); orders.rows = orders.rows.filter((r) => r.key !== d.hide); await refresh(); }, b);
    else if (d.undo) confirmBox('Delete this record?', `Your stock and money totals will be recalculated.${'kept' in d ? ' The receipt photo is deleted too, and tax records should be kept for 7 years.' : ''} This can't be undone.`, 'Delete', async () => { await api('DELETE', `/ledger/${d.undo}`); books?.changed(); });
    else return false;
    return true;
  }

  return { click, views: { papan: dashboard, stok: stockView, duit: moneyView } };
}
