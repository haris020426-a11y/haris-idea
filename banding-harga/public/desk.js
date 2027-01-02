// Pusat kawalan eBay: mesej pembeli, order, analitik, harga pesaing, iklan dan payout. Semua tindakan ke eBay perlu ditekan.
import { trend } from './chart.js';
import { beforeOf, datesOf, labelOf, lastOf, nameOf } from './span.js';
import { bones, fullDay, web } from './ui.js';
import { createCpassPage } from './cpass.js';
const PATH = { mesej: '/desk/messages', order: '/desk/orders', analitik: '/desk/analytics', harga: '/desk/prices', iklan: '/desk/marketing', bayaran: '/desk/payouts', stok: '/desk/stock', cpass: '/desk/cpass', papan: '/desk' };
const LEVEL = { bad: ['late', '! Act now'], lower: ['late', 'Lower the price'], raise: ['late', 'Room to raise'], care: ['late', '! Check'], ok: ['ok', '✓ Good'], own: ['', 'Your choice'], none: ['', 'No advice yet'] };
const STATE = { ship: ['late', 'To ship'], sent: ['ok', '✓ Shipped'], cancelled: ['', 'Cancelled'], unpaid: ['', 'Waiting for payment'] };
const ICON = {
  mesej: 'M4 5h16v11H9l-5 4z', stok: 'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10', order: 'M3 4h3l2.5 11h10L21 7H7M9 20a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01',
  cpass: 'M2 7h12v9H2zM14 10h4l3 3v3h-7M6 19a1.5 1.5 0 1 0 0-.01M17 19a1.5 1.5 0 1 0 0-.01',
  analitik: 'M4 20V11M10 20V6M16 20v-6M3 9l6-5 5 4 7-5', harga: 'M3 4h8l10 10-7 7L4 11zM8 8.5a.6.6 0 1 0 0-.01', iklan: 'M4 10v4h3l9 5V5L7 10zM19 9.5a4 4 0 0 1 0 5', bayaran: 'M3 7h18v12H3zM3 11h18M16 15h2',
};
export const DESK_MENU = [['mesej', 'Customer service', 'Messages'], ['order', 'Orders'], ['cpass', 'CPaSS shipping', 'CPaSS'], ['analitik', 'Sales analytics', 'Analytics'], ['harga', 'Price monitor', 'Prices'], ['iklan', 'Marketing'], ['bayaran', 'Payouts']].map(([k, name, brief]) => [k, name, ICON[k], brief]);

export function createDeskPages({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, BOX, spans, now: tabNow, visit }) {
  const main = $('#main'); const got = {}; const fail = {}; const last = {}; const typed = {}; let talk = null; let editing = ''; let writing = false; let claudeError = ''; let sift = 'all'; let pend = '';
  const s = (n, one, many = one + 's') => `${n.toLocaleString('en-MY')} ${n === 1 ? one : many}`;
  const signed = (n) => (n < 0 ? '−' : '') + money(Math.abs(n));
  const cash = (a) => (!a ? '–' : a.currency === 'MYR' ? money(a.value) : a.currency === 'USD' ? money(a.value, 'USD') : `${a.currency} ${a.value.toFixed(2)}`);
  const when = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  const pic = (src) => `<span class="mini">${src ? `<img src="${esc(web(src))}" alt="" loading="lazy">` : BOX}</span>`;
  const tag = ([tone, text]) => `<span class="tag ${tone}">${text}</span>`;
  const tile = (name, value, sub, cls = '') => `<div><span class="mute">${name}</span><strong class="${cls}">${value}</strong><small>${sub}</small></div>`;
  const again = '<button data-desk-fresh>Refresh</button>';

  const gate = (full, what) => {
    const e = getState().ebay; if (e.connected && (e.extra || !full)) return '';
    return `<section class="start"><div><strong>${e.connected ? 'One more eBay login needed' : 'Connect eBay first'}</strong><p class="mute">${e.connected ? `Your current login only covers listings and orders. Log in once more to allow ${what}.` : 'This page reads from your eBay account.'}</p></div><div class="actions">${e.canConnect ? '<button class="primary" data-connect="ebay">Log in to eBay</button>' : '<button class="primary" data-tab="tetapan">Open Settings</button>'}</div></section>`;
  };

  // Tunjuk apa yang ada dulu, kemudian ambil yang terbaru di belakang.
  async function load(k, force) {
    if (!force && Date.now() - (last[k] || 0) < 6e4) return; last[k] = Date.now();
    try { got[k] = await api('GET', PATH[k]); fail[k] = ''; } catch (e) { fail[k] = e.message; if (force) throw e; }
  }
  const page = (k, full, what, title, draw, tools = again) => () => {
    const shut = gate(full, what); const show = () => { if (tabNow() !== k) return; main.innerHTML = fail[k] ? `<section><p class="hint">${esc(fail[k])}</p><div class="actions"><button data-desk-fresh>Try again</button></div></section>${got[k] ? draw(got[k]) : ''}` : got[k] ? draw(got[k]) : bones(4); after[k]?.(); };
    head(title, shut ? '' : tools); if (shut) { main.innerHTML = shut; return; }
    show(); const was = JSON.stringify(got[k]) + fail[k]; load(k).then(() => { if (JSON.stringify(got[k]) + fail[k] !== was && !document.activeElement?.matches('textarea, main input, main select')) show(); });
  };
  const after = {};

  // ---- Mesej
  // Cadangan Claude disimpan dalam browser ni sahaja, supaya tak ditulis (dan dibayar) semula setiap kali halaman dibuka.
  const shelf = () => 'pc.reply.' + (getState().me?.user || 'owner');
  const wrote = () => { try { return JSON.parse(localStorage.getItem(shelf())) || {}; } catch { return {}; } }; const put = (o) => { try { localStorage.setItem(shelf(), JSON.stringify(o)); } catch { mem = o; } }; let mem = {};
  const claude = (r) => { const x = wrote()[r.id] || mem[r.id]; return x?.last === r.last ? x : null; };
  const textOf = (r) => typed[r.id] ?? claude(r)?.text ?? r.draft;
  const due = (r) => got.mesej?.auto && r.recent && !claudeError && !claude(r) && !(r.id in typed);
  const waited = (h) => (h < 1 ? 'Just now' : h < 48 ? `Waiting ${s(h, 'hour')}` : `Waiting ${s(Math.round(h / 24), 'day')}`);
  function card(r) {
    const mine = claude(r); const busy = due(r); const risky = mine?.warn && !(r.id in typed); const sure = mine ? !risky : r.sure; const open = editing === r.id;
    const buttons = `<button class="${sure ? 'primary' : ''}" data-reply-ok="${esc(r.id)}" ${risky ? 'disabled' : ''}>Approve and send</button><button class="${sure ? '' : 'primary'}" data-reply-edit="${esc(r.id)}">Edit</button>`;
    return `<article class="reply" data-card="${esc(r.id)}"><div class="tags"><span class="tag ${r.urgency === 3 ? 'late' : ''}">${r.label}</span><span class="tag ${r.hours >= 24 && r.urgency ? 'late' : 'quiet'}">${waited(r.hours)}</span>${r.order ? tag(STATE[r.order]) : ''}</div>
      <p><strong>${esc(r.who)}</strong>${r.title ? `<br><small>${esc(r.title)}</small>` : ''}</p>
      <ol class="talk">${r.asked.map((m) => `<li><p>${esc(m.text)}</p>${m.files ? `<small>${s(m.files, 'attachment')}. Open eBay to see ${m.files === 1 ? 'it' : 'them'}.</small>` : ''}</li>`).join('')}${open ? '' : `<li class="me"><small>${busy ? 'Claude is writing a reply…' : mine ? 'Suggested by Claude' : 'Suggested reply'}</small>${busy ? '' : `<p>${esc(textOf(r))}</p>`}</li>`}</ol>
      ${open ? `<form class="stack" data-reply-form="${esc(r.id)}"><label>Your reply<textarea name="text" rows="8" maxlength="2000" required>${esc(textOf(r))}</textarea></label><div class="actions"><button class="primary">Send to buyer</button><button type="button" data-reply-stop>Cancel</button></div></form>`
        : `${busy ? '' : risky ? `<p class="hint">This contains ${esc(mine.warn)}, which eBay doesn't allow. Take it out before you send.</p>` : sure ? '' : '<p class="hint">The app isn\'t sure this answers the question. Edit it first, or send it to buy some time.</p>'}<div class="actions">${busy ? '' : buttons}<button class="link" data-talk="${esc(r.id)}">See conversation</button><button class="link" data-reply-done="${esc(r.id)}">No reply needed</button></div>`}</article>`;
  }
  const redraw = (id) => { const r = got.mesej?.ready.find((x) => x.id === id); const el = main.querySelector(`[data-card="${CSS.escape(id)}"]`); if (r && el) el.outerHTML = card(r); };
  // Satu demi satu, dan hanya untuk mesej yang belum ada cadangan. Kalau Claude gagal, jawapan biasa dipakai.
  async function writeAll() {
    if (writing || talk || !got.mesej) return; writing = true; // sebelum data sampai, jangan sentuh cadangan yang disimpan
    try {
      const keep = new Set((got.mesej?.ready || []).map((r) => r.id)); const all = wrote(); if (Object.keys(all).some((k) => !keep.has(k))) put(Object.fromEntries(Object.entries(all).filter(([k]) => keep.has(k))));
      for (let r; tabNow() === 'mesej' && (r = got.mesej.ready.find(due));) {
        try { const x = await api('POST', `/desk/messages/${encodeURIComponent(r.id)}/write`); const v = { last: r.last, text: x.text, warn: x.warn }; if (x.last !== r.last) { typed[r.id] = r.draft; await load('mesej', true).catch(() => {}); } else put({ ...wrote(), [r.id]: v }); } catch (e) { claudeError = e.message; }
        if (claudeError) { if (!talk && tabNow() === 'mesej' && !editing) views.mesej(); } else if (editing !== r.id) redraw(r.id);
      }
    } finally { writing = false; }
  }
  function waiting(d) {
    const about = d.auto ? `Claude writes a suggestion for each new message. This sends the conversation to Anthropic, the company behind Claude, and each one is billed to your key. <button class="link" data-reply-auto="off">Turn off</button>` : d.hasClaude ? 'These come from ready-made answers. <button class="link" data-reply-auto="on">Let Claude write them</button> to answer each question properly. That sends the conversation to Anthropic, and each one is billed to your key.' : 'These come from ready-made answers and what the app knows about the order. For replies written for each question, add a Claude API key in <button class="link" data-tab="tetapan">Settings</button>.';
    return `<section id="replies"><div class="bar"><h3>Replies to approve${d.ready.length ? ` (${d.ready.length + d.more})` : ''}</h3></div>${claudeError ? `<p class="hint">${esc(claudeError)} Ready-made answers are shown instead.</p>` : ''}${d.ready.length ? d.ready.map(card).join('') : '<p class="mute empty">No buyer is waiting for a reply.</p>'}${d.more ? `<p class="mute">${s(d.more, 'more conversation')} below. They move up here as you answer.</p>` : ''}<p class="mute">Nothing is sent until you press Approve or Send. ${about}</p></section>`;
  }
  const count = () => load('papan', true).then(() => badges()).catch(() => {}); // nombor di menu
  async function send(id, text, last) {
    try { await api('POST', `/desk/messages/${encodeURIComponent(id)}/send`, { text, last }); } catch (e) { if (/newer message/.test(e.message)) { delete typed[id]; editing = ''; await load('mesej', true).catch(() => {}); views.mesej(); } throw e; }
    delete typed[id]; editing = ''; talk = null; await load('mesej', true).catch(() => {}); views.mesej(); toast('Reply sent.'); count();
  }
  function messages(d) {
    if (talk) return thread(talk);
    const n = d.rows.reduce((x, r) => x + r.unread, 0);
    return `<section class="tiles small">${tile('Unread', n, n ? 'Problems are shown first' : 'All read')}${tile('Waiting for your reply', d.rows.filter((r) => r.waiting).length, 'Suggested replies are ready')}${tile('Problems', d.rows.filter((r) => r.waiting && r.urgency === 3).length, 'Returns, damage, not received')}</section>
      ${waiting(d)}
      <section><div class="bar"><h3>All conversations</h3></div>${d.rows.length ? d.rows.map((r) => `<div class="line"><span><span class="tags">${r.unread ? `<span class="tag push">${r.unread} new</span>` : ''}${r.answered ? '<span class="tag quiet">You replied</span>' : r.waiting ? `<span class="tag ${r.urgency === 3 ? 'late' : ''}">${r.label}</span>` : '<span class="tag quiet">No reply needed</span>'}</span><strong>${esc(r.who)}</strong><small>${esc(r.text)}</small><small>${when(r.at)}${r.title ? ` · ${esc(r.title)}` : ''}</small></span><button data-talk="${esc(r.id)}">${r.answered ? 'Open' : 'Reply'}</button></div>`).join('') : '<p class="mute empty">No messages from buyers yet.</p>'}
      <p class="mute">Messages come straight from eBay and aren't saved in this app.</p></section>`;
  }
  function thread(c) {
    const o = c.order; const text = typed[c.id] ?? (c.messages.at(-1)?.me ? '' : claude(c)?.text ?? c.draft);
    return `<div class="actions top"><button data-talk-back>← All conversations</button>${c.unread ? '<button data-talk-read>Mark as read</button>' : ''}</div><div class="board"><div><section><div class="bar"><h3>${esc(c.who)}</h3><span class="tag ${c.urgency === 3 ? 'late' : ''}">${c.label}</span></div>
      <ol class="talk">${c.messages.map((m) => `<li class="${m.me ? 'me' : ''}"><small>${m.me ? 'You' : esc(m.from || 'Buyer')} · ${when(m.at)}</small><p>${esc(m.text)}</p>${m.files ? `<small>${s(m.files, 'attachment')}. Open eBay to see ${m.files === 1 ? 'it' : 'them'}.</small>` : ''}</li>`).join('')}</ol>
      <form id="reply" class="stack"><label>Your reply<textarea name="text" rows="9" maxlength="2000" required>${esc(text)}</textarea></label><p class="mute">Suggested from what the buyer asked and the order status. Read it and change it before you send.</p><div class="actions"><button class="primary">Send to buyer</button>${getState().reader?.hasKey ? '<button type="button" data-talk-write>Write with Claude</button>' : ''}</div>${getState().reader?.hasKey ? '<p class="mute">Write with Claude sends this conversation to Anthropic, the company behind Claude. Each use is billed to your key.</p>' : '<p class="mute">Add a Claude API key in <button type="button" class="link" data-tab="tetapan">Settings</button> to have Claude write replies for each question.</p>'}</form></section></div>
      <div>${o ? `<section><h3>Their order</h3><p>${tag(STATE[o.state])}</p>${o.lines.map((l) => `<p><strong>${esc(l.title)}</strong><br><small>${s(l.qty, 'unit')}</small></p>`).join('')}<small>${money(o.totalRm)}${o.state === 'ship' && o.due ? ` · ship by ${when(o.due)}` : ''}</small></section>` : ''}${c.item ? `<section><h3>Listing</h3><p><button class="link plan-name" data-open="${c.item.id}">${esc(c.item.title)}</button></p><small>${money(c.item.price, 'USD')}</small></section>` : ''}
      <section><h3>Keep your account safe</h3><p class="mute">Reply within 24 hours. Never move the buyer to WhatsApp or take payment outside eBay. The app stops replies with links, emails or phone numbers.</p></section></div></div>`;
  }
  after.mesej = () => { const e = main.querySelector('[data-reply-form]'); if (e) e.oninput = () => { typed[e.dataset.replyForm] = e.text.value; }; writeAll(); const f = $('#reply'); if (!f) return; f.oninput = () => { typed[talk.id] = f.text.value; }; f.onsubmit = (e) => { e.preventDefault(); const { id, last } = talk; run(() => send(id, f.text.value, last), e.submitter); }; };

  // ---- Order
  function orders(d) {
    const pick = { all: () => true, ship: (r) => r.state === 'ship', sent: (r) => r.state === 'sent', cancelled: (r) => r.state === 'cancelled' }; const rows = d.rows.filter(pick[sift] || pick.all); const ship = d.rows.filter(pick.ship);
    return `<section class="tiles small">${tile('To ship', ship.length, ship.some((r) => r.late) ? `${ship.filter((r) => r.late).length} past the date` : 'On time', ship.some((r) => r.late) ? 'bad' : '')}${tile('Buy first', ship.filter((r) => r.lines.some((l) => l.buy)).length, 'Not in hand yet')}${tile('Shipped', d.rows.filter(pick.sent).length, 'Last 90 days')}</section>${d.extra ? '' : '<p class="hint">Log in to eBay again in <button class="link" data-tab="tetapan">Settings</button> to send tracking numbers from here.</p>'}
      <section><div class="bar"><h3>Orders</h3><div class="seg" role="group" aria-label="Filter">${[['all', 'All'], ['ship', 'To ship'], ['sent', 'Shipped'], ['cancelled', 'Cancelled']].map(([k, l]) => `<button data-order-sift="${k}" aria-pressed="${k === sift}">${l}</button>`).join('')}</div></div>${rows.length ? rows.slice(0, 100).map((r) => row(r, d.extra)).join('') : '<p class="mute empty">No orders here.</p>'}<p class="mute">The last 90 days from eBay. Buyer names and addresses aren't shown or saved here. Open the order on eBay to see them.</p></section>`;
  }
  const row = (r, extra) => `<div class="line order"><span><span class="tags">${tag(STATE[r.state])}${r.late ? '<span class="tag late">! Late</span>' : r.soon ? '<span class="tag late">Due soon</span>' : ''}</span>${r.lines.map((l) => `<strong>${esc(l.title)}</strong><small>${s(l.qty, 'unit')}${l.itemId ? ` · ${l.have} in hand` : ' · not matched to a product here'}</small>${l.buy ? `<small class="bad">Buy ${l.buy.n} now${l.buy.rm ? `, about ${money(l.buy.rm)} each` : ''}. ${/^https:/.test(l.buy.url || '') ? `<a href="${esc(web(l.buy.url))}" target="_blank" rel="noopener noreferrer">Open supplier ↗</a>` : ''}</small>` : ''}`).join('')}<small>${when(r.at)} · ${esc(r.id)}${r.state === 'ship' && r.due ? ` · ship by <b class="when">${when(r.due)}</b>` : ''}</small></span>
    <span class="end-col"><span class="amount"><strong>${money(r.totalRm)}</strong><small>${r.profitRm === null ? 'profit not known' : `est. profit ${signed(r.profitRm)}`}</small></span>${r.state === 'ship' ? `<button class="primary" data-cpass-open="${esc(r.id)}">Prepare parcel</button>${extra ? `<button data-ship="${esc(r.id)}">Mark shipped</button>` : ''}` : ''}<a class="btn" href="https://www.ebay.com/mesh/ord/details?orderid=${encodeURIComponent(r.id)}" target="_blank" rel="noopener noreferrer">eBay ↗</a></span></div>`;
  function shipBox(id, no = '') {
    const dialog = $('#dialog'); dialog.className = '';
    dialog.innerHTML = `<h2>Mark this order as shipped</h2><p class="mute">Do this after the parcel has left. Check the order on eBay first: if you made the label through eBay SpeedPAK, the tracking may already be there.</p><form id="ship" class="stack"><label>Carrier<input name="carrier" required maxlength="40" list="carriers" value="SpeedPAK"><datalist id="carriers"><option value="SpeedPAK"><option value="DHL"><option value="FedEx"><option value="UPS"><option value="USPS"></datalist></label><label>Tracking number<input name="tracking" required maxlength="60" autocomplete="off" autocapitalize="characters" value="${esc(no)}"></label><div class="actions"><button class="primary">Send to eBay</button><button type="button" data-desk-close>Cancel</button></div></form>`;
    $('#ship').onsubmit = (e) => { e.preventDefault(); run(async () => { await api('POST', `/desk/orders/${id}/ship`, Object.fromEntries(new FormData(e.target))); dialog.close(); const k = tabNow() === 'cpass' ? 'cpass' : 'order'; await load(k, true).catch(() => {}); views[k](); toast('Tracking sent to eBay.'); }, e.submitter); }; dialog.showModal();
  }

  // ---- Analitik
  // Jualan eBay ikut tempoh yang dipilih. Yang dah diambil disimpan, jadi tukar balik terus nampak.
  const sold = {}; const soldNow = () => (getState().ebay.connected ? sold[spans.of('ebay')] : null);
  async function loadSales() {
    const p = spans.of('ebay'); const c = sold[p]; if (!getState().ebay.connected || (c && Date.now() - c.tried < 6e4)) return false; sold[p] = { d: c?.d, tried: Date.now() };
    try { sold[p] = { d: await api('GET', `/desk/sales/${p}`), tried: Date.now() }; } catch (e) { sold[p] = { d: c?.d, tried: Date.now(), fail: e.message }; }
    return p === spans.of('ebay') && JSON.stringify(sold[p]) !== JSON.stringify(c && { ...c, tried: sold[p].tried });
  }
  function drawSales() {
    const box = $('#c-ebay'); const d = soldNow()?.d; if (!box || !d) return;
    trend(box, { rows: d.buckets, now: d.at, label: (b) => labelOf(b.at, d), each: d.period === 'week' ? 72 : 56, rm: money, last: lastOf(d), note: (b) => `${money(b.rm)}, ${s(b.n, 'order')}` });
  }
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawSales, 120); });
  const showSales = () => { if (tabNow() === 'papan') { fill('desk', boardHtml()); drawSales(); } else if (tabNow() === 'analitik') views.analitik(); };
  const pickSales = async () => { showSales(); if (await loadSales()) showSales(); };
  function salesCard(full) {
    const c = soldNow(); const d = c?.d; const n = d?.now; const old = d?.buckets.some((b) => b.before); const used = d?.buckets.filter((b) => b.n) || [];
    return `<section id="ebay-sales"><div class="bar"><h3>eBay sales (RM)</h3>${spans.pick('ebay')}</div>${c?.fail ? `<p class="hint">${esc(c.fail)}</p>` : ''}${d ? `<p class="mute span-line"><span>${datesOf(d)}</span>${old ? `<span class="legend"><i class="trace"></i>Sales <i class="was"></i>${lastOf(d)}</span>` : ''}</p>` : ''}
      <div class="chart" id="c-ebay" data-empty="No eBay sales in this period.">${d || c?.fail ? '' : bones(3)}</div>
      ${d ? `<p class="mute">${n.orders ? `${full ? '' : `Estimated profit ${signed(n.profitRm)}${n.unknown ? `, ${s(n.unknown, 'order')} without a known cost` : ''}. `}Average order ${money(n.salesRm / n.orders)}. ` : ''}Order totals before fees, straight from eBay.${d.since ? (d.since > d.to ? ' eBay only keeps orders for two years.' : ` eBay keeps orders for two years, so this starts on ${fullDay(d.since)}.`) : ''}</p>` : ''}
      ${used.length ? `<details><summary>Show as table</summary><table><thead><tr><th>${d.unit === 'hour' ? 'Time' : d.unit === 'month' ? 'Month' : 'Day'}</th><th class="n">Orders</th><th class="n">Sales</th></tr></thead><tbody>${used.map((x) => `<tr><td>${labelOf(x.at, d)}</td><td class="n">${x.n}</td><td class="n">${money(x.rm)}</td></tr>`).join('')}</tbody></table></details>` : ''}</section>`;
  }
  function analytics(d) {
    const c = soldNow(); const x = c?.d; const n = x?.now; const b = x?.before; const wait = c?.fail ? '–' : '…'; const low = spans.low('ebay');
    const vs = (now, old, f = String) => (!b ? '' : old ? `${now >= old ? '▲' : '▼'} ${Math.abs(Math.round((now / old - 1) * 100))}% on ${beforeOf(x).replace(/^in /, '')}` : `${f(0)} ${beforeOf(x)}`);
    return `<section class="tiles small">${tile(spans.pick('ebay', `Sales, ${low}`), n ? money(n.salesRm) : wait, n ? vs(n.salesRm, b?.salesRm, money) : '')}${tile('Orders', n ? n.orders : wait, n ? vs(n.orders, b?.orders) : '')}${tile('Estimated profit', n ? signed(n.profitRm) : wait, !n ? '' : n.unknown ? `${s(n.unknown, 'order')} without a known cost` : 'After fees, cost and shipping', n?.profitRm < 0 ? 'bad' : '')}${tile('This week\'s pace', x ? money(x.paceRm) : wait, 'A month at this speed')}</section>
      ${salesCard(true)}
      <div class="cols"><section><div class="bar"><h3>Best sellers</h3><small>${nameOf(spans.of('ebay'))}</small></div>${x?.best.length ? x.best.map((i) => `<div class="line"><span>${esc(i.title)}</span><strong>${s(i.units, 'unit')}</strong></div>`).join('') : `<p class="mute empty">${x ? 'No sales in this period.' : c?.fail ? 'Not available now.' : 'Checking eBay…'}</p>`}</section>
      <section><h3>Seller level</h3>${d.level ? `<p class="big">${esc(d.level)}</p><p class="mute">eBay checks this monthly. Late shipping, unsolved cases and cancelling orders bring it down.</p>` : `<p class="mute">${d.extra ? 'eBay hasn\'t rated your account yet.' : 'Log in to eBay again in Settings to see it.'}</p>`}</section></div>
      <section><h3>How each listing is doing, 30 days</h3>${d.listings ? (d.listings.length ? d.listings.map((x) => `<div class="line"><span><button class="link plan-name" data-open="${x.id}">${esc(x.title)}</button><small>Shown ${x.shown.toLocaleString('en-MY')} times · opened ${x.views.toLocaleString('en-MY')} · sold ${x.sold}</small><small>${x.say}</small></span>${tag(LEVEL[x.level])}</div>`).join('') : '<p class="mute empty">No live listings.</p>') : d.trafficError ? `<p class="hint">${esc(d.trafficError)}</p>` : '<p class="mute">Log in to eBay again in <button class="link" data-tab="tetapan">Settings</button> to see how many people view each listing.</p>'}</section>`;
  }
  after.analitik = () => { drawSales(); loadSales().then((ok) => { if (ok && tabNow() === 'analitik') views.analitik(); }); };

  // ---- Harga pesaing
  // Untung pada harga yang sedang ditaip. Maklumat sahaja: harga apa pun boleh dihantar.
  const keptAt = (r, usd) => (r.spendRm == null || !(usd > 0) || !got.harga?.rates ? null : usd * got.harga.rates.rate * got.harga.rates.keep - got.harga.rates.fixedRm - r.spendRm);
  function keeps(r, usd) { const p = keptAt(r, usd); return p === null ? '' : p >= 0 ? `At ${money(usd, 'USD')} you keep ${money(p)} on each sale, ROI ${Math.round((p / r.spendRm) * 100)}%.` : `At ${money(usd, 'USD')} you lose ${money(-p)} on each sale.`; }
  function prices(d) {
    const bad = d.rows.filter((r) => ['bad', 'lower', 'raise'].includes(r.level)).length;
    return `<section><p>Compares each live listing with similar new items on ebay.com, once a day. It suggests a price that keeps your profit rules, but you can set any price you like. Nothing changes until you press the button.</p><p class="${bad ? 'bad' : 'good'}">${d.rows.length ? (bad ? `${s(bad, 'listing')} to look at` : 'Nothing to change right now.') : ''}</p>${d.rows.length ? '' : '<p class="mute empty">No live eBay listings yet.</p>'}</section>
      ${d.rows.map((r) => `<section><div class="bar"><h3><button class="link plan-name" data-open="${r.id}">${esc(r.title)}</button></h3>${tag(LEVEL[r.level])}</div><section class="tiles small flat">${tile('Your price', money(r.price, 'USD'), r.gapPct === null ? 'Nothing to compare with' : r.gapPct === 0 ? 'Same as the others' : `${Math.abs(r.gapPct)}% ${r.gapPct > 0 ? 'above' : 'below'} the others`)}${tile('Others on average', r.seen?.mid ? money(r.seen.mid, 'USD') : '–', r.seen?.n ? `${s(r.seen.n, 'similar listing')}${r.seen.was && r.seen.was.mid !== r.seen.mid ? `, was ${money(r.seen.was.mid, 'USD')}` : ''}` : 'None found')}${tile('Cheapest', r.seen?.low ? money(r.seen.low, 'USD') : '–', 'Including shipping')}${tile('You keep', r.profitRm === null ? '–' : signed(r.profitRm), r.roiPct === null ? 'Add your cost' : `ROI ${r.roiPct}%`, r.profitRm < 0 ? 'bad' : '')}</section><p>${esc(r.say)}</p>
        ${r.seen?.top?.length ? `<details><summary>Compared with</summary><ul class="sales">${r.seen.top.map((t) => `<li><a href="${esc(web(t.url))}" target="_blank" rel="noopener noreferrer">${esc(t.title)}</a><small>${money(t.usd, 'USD')}</small></li>`).join('')}</ul></details>` : ''}
        <form class="actions" data-price-form="${r.id}"><label class="inline">New price (US$)<input name="price" type="number" step="0.01" min="0.99" inputmode="decimal" required value="${(r.to ?? r.price).toFixed(2)}" data-price-for="${r.id}"></label><button class="${r.to ? 'primary' : ''}">Change on eBay</button><button type="button" data-price-check="${r.id}">Check again</button></form><p class="mute" data-price-says>${keeps(r, r.to ?? r.price)}</p><small>${r.breakEven ? `Break-even ${money(r.breakEven, 'USD')}. ` : ''}${r.seen ? `Checked ${when(r.seen.at)}.` : ''}</small></section>`).join('')}`;
  }

  // ---- Iklan
  const post = (r) => `${r.title}\n\n${r.features.length ? r.features.map((f) => `• ${f}`).join('\n') + '\n\n' : ''}US$${r.price.toFixed(2)}, ships from Malaysia with tracking.\n${r.url}`;
  function marketing(d) {
    return `<section><p>Fix the free things first, then pay for ads. With Promoted Listings, eBay takes the ad rate from the sale, on top of its normal fees, when a buyer clicked your ad.</p>${d.extra ? '' : '<p class="hint">Log in to eBay again in <button class="link" data-tab="tetapan">Settings</button> to start ads from here.</p>'}${d.rows.length ? '' : '<p class="mute empty">No live eBay listings yet.</p>'}</section>
      ${d.rows.map((r) => { const cost = r.room ? (r.room.revenueRm * r.suggest) / 100 : 0; return `<section><div class="bar"><h3><button class="link plan-name" data-open="${r.id}">${esc(r.title)}</button></h3>${r.ad ? `<span class="tag ok">✓ Promoted at ${r.ad.pct}%</span>` : ''}</div>${r.tips.length ? `<ul class="tips">${r.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="good">✓ This listing is in good shape.</p>'}
        ${r.ad ? `<p class="mute">Promoted since ${when(r.ad.at)}.</p>` : !r.room ? '<p class="mute">Add your cost to see how much you can spend on ads.</p>' : r.room.most < 2 ? '<p class="mute">There isn\'t enough profit to pay for ads on this one.</p>' : `<p>At ${r.suggest}%, an ad sale costs ${money(cost)} and you keep about <strong>${money(r.room.profitRm - cost)}</strong>. Stay at ${r.room.most}% or less.</p>`}
        <div class="actions">${r.ad ? `<button data-ad-stop="${r.id}">Stop promoting</button>` : d.extra && r.room?.most >= 2 ? `<form data-ad-form="${r.id}" class="actions"><label class="inline">Ad rate (%)<input name="pct" type="number" step="0.1" min="2" max="${r.room.most}" inputmode="decimal" required value="${r.suggest}"></label><button class="primary">Promote on eBay</button></form>` : ''}<button data-clip="${esc(post(r))}">Copy post for social media</button></div></section>`; }).join('')}`;
  }

  // ---- Payout
  function payouts(d) {
    const f = d.funds;
    return `${d.error ? `<p class="hint">${esc(d.error)}</p>` : ''}<section class="tiles">${tile('Ready to pay out', cash(f?.available), 'Goes out on your payout schedule')}${tile('Still processing', cash(f?.processing), 'Recent sales')}${tile('On hold', cash(f?.hold), f?.hold?.value ? 'New sellers often wait until delivery is confirmed' : 'Nothing held', f?.hold?.value ? 'bad' : '')}${tile('Total with eBay', cash(f?.total), 'All of the above')}</section>
      <section><h3>Payouts</h3>${d.payouts.length ? d.payouts.map((p) => `<div class="line"><span><strong>${cash(p.amount)}</strong><small>${when(p.at)}${p.n ? ` · ${s(p.n, 'transaction')}` : ''}${p.note ? ` · ${esc(p.note)}` : ''}</small></span><span class="tag ${p.status === 'SUCCEEDED' ? 'ok' : /FAIL|REVERS/.test(p.status) ? 'late' : ''}">${p.status === 'SUCCEEDED' ? '✓ Paid' : esc(p.status.toLowerCase().replaceAll('_', ' '))}</span></div>`).join('') : '<p class="mute empty">No payouts yet.</p>'}<p class="mute">When money reaches your bank, mark the sale as received in <button class="link" data-tab="duit">Money</button> so your books match.</p></section>`;
  }

  // ---- Bahagian dalam halaman lain
  const fill = (id, html) => { const n = $(`#${id}`); if (n) n.innerHTML = html; };
  function stockPart() {
    if (getState().phone || !getState().ebay.connected) return '';
    load('stok').then(() => { if (!$('#desk-stock')?.contains(document.activeElement)) fill('desk-stock', stockRows()); }); return `<section id="desk-stock">${stockRows()}</section>`;
  }
  function stockRows() {
    const d = got.stok; const top = '<div class="bar"><h3>Live on eBay</h3><button data-desk-stock>Check now</button></div>'; if (!d) return top + (fail.stok ? `<p class="hint">${esc(fail.stok)}</p>` : bones(2));
    return `${top}${d.rows.length ? d.rows.map((r) => `<div class="line order"><span><span class="tags">${tag(LEVEL[r.level])}</span><button class="link plan-name" data-open="${r.id}">${esc(r.title)}</button><small>${r.onEbay === null ? '' : `${r.onEbay} on eBay · `}${r.have} in hand</small><small>${esc(r.say)}</small></span><form class="actions" data-stock-form="${r.id}"><label class="inline">On eBay<input name="quantity" type="number" min="0" max="9999" step="1" required value="${r.to ?? r.onEbay ?? 0}"></label><button>Update</button></form></div>`).join('') : '<p class="mute empty">No live eBay listings yet.</p>'}`;
  }
  // Atas Dashboard: empat angka, apa yang perlu dibuat dulu, dan menu sistem.
  function board() {
    if (getState().phone) return '';
    load('papan').then(() => { badges(); showSales(); }); loadSales().then((ok) => { if (ok) showSales(); }); return `<div id="desk">${boardHtml()}</div>`;
  }
  function boardHtml() {
    const d = got.papan; const e = getState().ebay; const wait = '…'; const v = (x, f = String) => (!d ? wait : x === null || x === undefined ? '–' : f(x)); const later = !e.connected ? 'Connect eBay' : 'Not available now';
    const c = soldNow(); const x = c?.d; const n = x?.now; const low = spans.low('ebay'); const hold = e.connected && !c?.fail ? wait : '–'; const shut = hold === wait ? 'Checking eBay…' : later; const vs = (y, f = String) => (!x.before ? 'Before fees' : y ? `${f(y)} ${beforeOf(x)}` : `None ${beforeOf(x)}`);
    const note = { mesej: !e.extra ? 'Needs a new eBay login' : d?.replies ? `${d.replies} to approve` : 'Suggested replies', stok: d?.stock ? `${s(d.stock, 'listing')} to check` : `${s(getState().items.length, 'product')}`, order: d?.late ? `${d.late} late` : d?.ship ? `${d.ship} to ship` : 'Ship and send tracking', cpass: d?.cpass?.short ? 'Top up your balance' : d?.cpass?.refuse ? `${d.cpass.refuse} to check with the carrier` : d?.ship ? `${s(d.ship, 'parcel')} to prepare` : 'Customs details, labels and cost', analitik: d?.sales ? `${money(d.sales)} in 30 days` : 'Sales, views and seller level', harga: d?.prices ? `${d.prices} to review` : 'Compare with other sellers', iklan: d?.ads ? `${d.ads} promoted` : 'Tips and ads', bayaran: !e.extra ? 'Needs a new eBay login' : 'Balance and payouts' };
    const hot = { mesej: d?.replies, stok: d?.stock, order: d?.late, cpass: d?.cpass?.short || d?.cpass?.refuse, harga: d?.prices };
    return `<section class="tiles">${tile(spans.pick('ebay', `eBay sales, ${low}`), n ? money(n.salesRm) : hold, n ? vs(x.before?.salesRm, money) : shut, n?.salesRm ? 'good' : '')}${tile(`Orders, ${low}`, n ? n.orders : hold, d?.ship ? `${d.ship} to ship` : n ? vs(x.before?.orders) : shut)}${tile('Active listings', v(d?.active), 'Published from this app')}${tile('Unread messages', v(d?.unread), d?.unread == null && d ? (e.connected && !e.extra ? '<button class="link" data-tab="mesej">Turn on</button>' : later) : d?.unread ? 'Waiting for you' : 'All read', d?.unread ? 'hot' : '')}</section>
      <div class="cols"><div><section><h3>Do this first</h3>${d?.error ? `<p class="hint">${esc(d.error)}</p>` : ''}${d?.todo.length ? d.todo.map((t) => `<div class="line"><span>${esc(t.text)}</span><button data-tab="${t.tab}">Open</button></div>`).join('') : `<p class="mute empty">${d ? 'Nothing urgent on eBay.' : 'Checking eBay…'}</p>`}</section>${e.connected ? salesCard() : ''}</div>
      <section><h3>eBay manager</h3><div class="sys">${[DESK_MENU[0], ['stok', 'Products and stock', ICON.stok], ...DESK_MENU.slice(1)].map(([k, name, path]) => `<button data-tab="${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span><strong>${name}</strong><small class="${hot[k] ? 'warm' : ''}">${note[k]}</small></span><i aria-hidden="true">›</i></button>`).join('')}</div></section></div>`;
  }
  const badge = (k) => { const d = got.papan; const n = k === 'mesej' ? d?.replies : k === 'order' ? d?.ship : 0; return n ? `<i>${n}</i>` : ''; };
  let badges = () => {};

  const cpass = createCpassPage({ $, esc, money, api, run, refresh, toast, confirmBox, getState, when, pic, tile, s, shipBox, here: () => tabNow() === 'cpass', show: () => { if (tabNow() === 'cpass') views.cpass(); }, tell: () => got.cpass, apply: (d) => { got.cpass = d; fail.cpass = ''; last.cpass = Date.now(); last.papan = 0; } });
  after.cpass = cpass.after;

  const views = {
    mesej: page('mesej', true, 'buyer messages, tracking, analytics, ads and payouts', 'Customer service', messages), order: page('order', false, '', 'Orders', orders), cpass: page('cpass', false, '', 'CPaSS shipping', cpass.draw),
    analitik: page('analitik', false, '', 'Sales analytics', analytics), harga: page('harga', false, '', 'Price monitor', prices, '<button data-price-all>Check all now</button>'),
    iklan: page('iklan', false, '', 'Marketing', marketing), bayaran: page('bayaran', true, 'your eBay balance, messages, tracking, analytics and ads', 'Payouts', payouts),
  };
  const again2 = async (k) => { await load(k, true).catch(() => {}); if (views[k] && tabNow() === k) views[k](); };

  main.addEventListener('input', (e) => { const id = e.target.dataset?.priceFor; const r = id && got.harga?.rows.find((x) => x.id === id); if (r) e.target.closest('section').querySelector('[data-price-says]').textContent = keeps(r, Number(e.target.value)); });
  main.addEventListener('submit', (e) => {
    const f = e.target; const d = f.dataset; if (cpass.submit(f, e.submitter)) { e.preventDefault(); return; } if (!d.priceForm && !d.stockForm && !d.adForm && !d.replyForm) return; e.preventDefault();
    if (d.replyForm) { const r = got.mesej.ready.find((x) => x.id === d.replyForm); run(() => send(r.id, f.text.value, r.last), e.submitter); }
    if (d.priceForm) { const r = got.harga.rows.find((x) => x.id === d.priceForm); const to = Number(f.price.value); confirmBox('Change this price on eBay?', `${r.title}: from ${money(r.price, 'USD')} to ${money(to, 'USD')}. ${keeps(r, to)} Buyers see the new price straight away.`, 'Change price', async () => { await api('POST', '/desk/prices/set', { id: r.id, price: to }); await again2('harga'); toast('Price changed on eBay.'); }); }
    if (d.stockForm) { const r = got.stok.rows.find((x) => x.id === d.stockForm); const n = Number(f.quantity.value); confirmBox('Change the quantity on eBay?', `${r.title}: eBay will offer ${s(n, 'unit')}.${n > r.have ? ` You have ${r.have} in hand.` : ''}`, 'Change quantity', async () => { await api('POST', '/desk/stock', { id: r.id, quantity: n }); await again2('stok'); toast('Quantity changed on eBay.'); }); }
    if (d.adForm) { const r = got.iklan.rows.find((x) => x.id === d.adForm); const pct = Number(f.pct.value); const cost = (r.room.revenueRm * pct) / 100; confirmBox('Promote this listing?', `${r.title}: eBay takes ${pct}% of the sale, about ${money(cost)}, when it sells after an ad click. You keep about ${money(r.room.profitRm - cost)}. It runs until you stop it.`, 'Start ad', async () => { await api('POST', '/desk/ads', { id: r.id, pct }); await again2('iklan'); toast('This listing is now promoted.'); }); }
  });
  function click(b) {
    const d = b.dataset;
    if ('deskFresh' in d) run(async () => { const k = tabNow(); await api('POST', '/desk/refresh'); for (const p in sold) delete sold[p]; await load(k, true); views[k]?.(); }, b);
    else if ('deskClose' in d) $('#dialog').close();
    else if ('deskStock' in d) run(async () => { await api('POST', '/desk/refresh'); await load('stok', true); fill('desk-stock', stockRows()); }, b);
    else if (d.talk) run(async () => { pend = d.talk; const c = await api('GET', `/desk/messages/${encodeURIComponent(d.talk)}`); if (pend !== d.talk || tabNow() !== 'mesej') return; talk = c; views.mesej(); scrollTo(0, 0); }, b);
    else if (d.replyOk) { const r = got.mesej.ready.find((x) => x.id === d.replyOk); const text = textOf(r); run(() => send(r.id, text, r.last), b); }
    else if (d.replyEdit) { editing = d.replyEdit; views.mesej(); const box = main.querySelector('[data-reply-form] textarea'); box?.focus(); box?.setSelectionRange(box.value.length, box.value.length); }
    else if ('replyStop' in d) { delete typed[editing]; editing = ''; views.mesej(); }
    else if (d.replyDone) run(async () => { const r = got.mesej.ready.find((x) => x.id === d.replyDone); await api('POST', `/desk/messages/${encodeURIComponent(r.id)}/done`, { last: r.last }); await load('mesej', true).catch(() => {}); views.mesej(); toast('Moved out of the list. It comes back if they write again.'); count(); }, b);
    else if (d.replyAuto) run(async () => { await api('POST', '/desk/replies/auto', { on: d.replyAuto === 'on' }); claudeError = ''; await load('mesej', true).catch(() => {}); views.mesej(); }, b);
    else if ('talkBack' in d) { talk = null; views.mesej(); }
    else if ('talkRead' in d) run(async () => { await api('POST', `/desk/messages/${encodeURIComponent(talk.id)}/read`); talk.unread = 0; await again2('mesej'); }, b);
    else if ('talkWrite' in d) run(async () => { const id = talk.id; const r = await api('POST', `/desk/messages/${encodeURIComponent(id)}/write`); typed[id] = r.text; if (talk?.id === id) views.mesej(); toast(r.warn ? `Claude's reply contains ${r.warn}. Take it out before you send.` : 'Reply written. Check it before you send.'); }, b);
    else if (d.orderSift) { sift = d.orderSift; views.order(); }
    else if (d.ship) shipBox(d.ship);
    else if (d.priceCheck || 'priceAll' in d) run(async () => { const r = await api('POST', '/desk/prices/check', { id: d.priceCheck }); await again2('harga'); toast(r.n ? `Checked ${s(r.n, 'listing')}.` : 'No live listings to check.'); }, b);
    else if (d.adStop) confirmBox('Stop promoting this listing?', 'The ad ends now. The listing stays live.', 'Stop ad', async () => { await api('POST', '/desk/ads/stop', { id: d.adStop }); await again2('iklan'); });
    else return cpass.click(b);
    return true;
  }
  return { views, click, board, drawSales, pickSales, stockPart, badge, onBadges: (fn) => { badges = fn; }, leave: () => { talk = null; editing = ''; cpass.leave(); } };
}
