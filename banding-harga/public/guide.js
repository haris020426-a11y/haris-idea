// Seller guide: kesihatan akaun sekarang, persediaan, langkah setiap order, dan apa nak buat bila ada masalah.
import { bones, web } from './ui.js';
export function createGuide({ $, head, esc, api, run, refresh, getState }) {
  const main = $('#main'); let guide = null; let health = null; let trouble = ''; let tried = 0;
  const rule = (k) => { const p = k && getState().policy[k]; return p ? ` <a href="${esc(web(p.url))}" target="_blank" rel="noopener noreferrer">${esc(p.name)} ↗</a>` : ''; };
  const plain = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const day = (s) => new Date(s.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
  const auto = { policies: (s) => ['payment', 'returns', 'fulfillment', 'location'].every((k) => s.settings.ebay?.[k]), duty: (s) => s.settings.usDutyPct != null };
  const isDone = (x) => { const s = getState(); return x.auto ? auto[x.auto](s) : (s.settings.guide || []).includes(x.id); };

  function now() {
    const s = getState(); const h = health; const bad = s.items.filter((i) => i.safety?.full && (i.safety.level === 'stop' || (i.safety.level === 'care' && i.status !== 'published')));
    const row = (tone, text, button = '') => `<div class="line"><span class="state ${tone}"><b aria-hidden="true">${tone === 'ok' ? '✓' : tone === 'stop' ? '✕' : '!'}</b><span>${text}</span></span>${button}</div>`;
    const orders = !s.ebay?.connected ? row('care', 'Connect eBay in Settings to see orders that need shipping.', '<button data-tab="tetapan">Settings</button>')
      : trouble ? row('care', esc(trouble), '<button data-health>Try again</button>') : !h ? '<p class="mute">Checking eBay…</p>'
        : `${h.ship.length ? h.ship.map((o) => row(o.late ? 'stop' : 'care', `<strong>${esc(o.title)}${o.more ? ` and ${o.more} more` : ''}</strong><small>Order ${esc(o.orderId)} · ${o.day ? `${o.late ? 'was due' : 'ship by'} ${day(o.day)}` : 'check the date on eBay'}</small>`)).join('') : row('ok', 'No orders waiting to be shipped.')}
          ${row(!h.cancelled ? 'ok' : h.pct > 2 ? 'stop' : 'care', `${h.cancelled ? `You cancelled ${h.cancelled} of ${plain(h.orders, 'order')} in the last 90 days (${h.pct}%).` : 'You haven\'t cancelled any orders in the last 90 days.'}<small>eBay's limit is 2% of sales with a defect, and no more than 2 cases closed against you.${rule('standards')}</small>`)}`;
    const list = bad.map((i) => row(i.safety.level, `<strong>${esc(i.name)}</strong><small>${esc((i.safety.stop[0] || i.safety.care[0]).text)}</small>`, `<button data-open="${i.id}">Open</button>`)).join('') || row('ok', 'No listing in this app has a problem the check can see.');
    return `<section id="now"><div class="bar"><h3>Your account now</h3>${s.ebay?.connected ? '<button data-health>Check again</button>' : ''}</div>${orders}${list}
      <p class="mute">Your official score is on eBay's <a href="https://www.ebay.com/sh/performance" target="_blank" rel="noopener noreferrer">Seller Hub performance page ↗</a>. eBay updates it on the 20th of each month.</p></section>`;
  }
  function draw() {
    head('Seller guide'); if (!guide) { main.innerHTML = bones(4); return; }
    const done = guide.setup.filter(isDone).length;
    main.innerHTML = `<p class="lead">Stay within eBay's rules and ship on time. That is what keeps an account open. No app can promise you will never be restricted, because eBay makes that decision.</p>${now()}
      <section><div class="bar"><h3>Set up once</h3><span class="mute">${done} of ${guide.setup.length} done</span></div><ul class="ticks">${guide.setup.map((x) => `<li><label class="check"><input type="checkbox" data-guide="${x.id}" ${isDone(x) ? 'checked' : ''} ${x.auto ? 'disabled' : ''}><span><strong>${esc(x.title)}</strong><small>${esc(x.text)}${x.link ? ` <a href="${esc(web(x.link))}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ''}${x.auto && !isDone(x) ? ' This ticks itself when it\'s done in Settings.' : ''}</small></span></label></li>`).join('')}</ul></section>
      <div class="cols"><section><h3>For every order</h3><ol class="todo">${guide.order.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section>
      <section><h3>Never do these</h3><ul class="todo">${guide.never.map((x) => `<li>${esc(x.text)}${rule(x.policy)}</li>`).join('')}</ul></section></div>
      <div class="cols"><section><h3>When something goes wrong</h3>${guide.trouble.map((t) => `<details><summary>${esc(t.q)}</summary><ol class="todo">${t.a.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></details>`).join('')}</section>
      <section><h3>While your account is new</h3><ul class="todo">${guide.pace.map((x) => `<li>${esc(x.text)}${rule(x.policy)}</li>`).join('')}</ul></section></div>
      <p class="mute">The rules come from eBay's own help pages, read on 29 December 2026. eBay can change them, so open the link when you are unsure.</p>`;
  }
  async function check(force) {
    if (!getState().ebay?.connected || (!force && Date.now() - tried < 6e5)) return;
    tried = Date.now(); try { health = (await api('GET', '/ebay/orders')).health; trouble = ''; } catch (e) { trouble = e.message; }
    if ($('#now')) $('#now').outerHTML = now();
  }
  function view() { draw(); run(async () => { if (!guide) { guide = await api('GET', '/guide'); if (main.isConnected && $('#title').textContent === 'Seller guide') draw(); } await check(); }); }
  main.addEventListener('change', (e) => { const id = e.target.dataset?.guide; if (!id) return; run(async () => { try { await api('POST', '/guide', { step: id, done: e.target.checked }); } finally { await refresh(); main.querySelector(`[data-guide="${id}"]`)?.focus(); } }); });
  function click(b) {
    if ('health' in b.dataset) { run(() => check(true), b); return true; }
    return false;
  }
  return { views: { panduan: view }, click };
}
