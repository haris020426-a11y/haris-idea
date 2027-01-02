// Daily AI: draf yang disediakan setiap hari, barang yang perlu harga Shopee, dan peraturan yang kau tetapkan.
import { bones, carrierOf, carrierTag, checkTag, HOWTO, ofItem, ofRow, pushTag, recall, remember, saleLine, SHOP, shopList, shopPrice, sortBox, sortBy, web } from './ui.js';
const NUM = 'type="number" step="any" min="0" inputmode="decimal"';
const hourName = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
const s = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const WHY = { rules: 'risky brand or eBay rule', dear: 'priced far above your Shopee limit', have: 'like something you already have', taken: 'already with someone else on your team', weight: 'too heavy or too big to ship', cost: 'too expensive on Shopee', profit: 'profit too low', roi: 'ROI too low', check: 'failed your profit check', match: 'no sure match on Shopee' };

const KEPT = ['profit', 'roi', 'check', 'cost', 'weight', 'dear']; // disimpan di halaman Below target

export function createAgentPage({ $, head, esc, money, api, run, refresh, toast, getState, BOX }) {
  const main = $('#main'); let data = null; let timer = 0;
  const STEP = 24; const shown = { ai: STEP, ask: STEP }; const sort = { ai: recall('ai', 'push'), ask: recall('ask', 'push') };
  const KEYS = { ai: ['push', 'last', 'recent', 'speed', 'roi', 'profit', 'low', 'high', 'newest'], ask: ['push', 'last', 'recent', 'speed', 'most', 'limit', 'high'] };
  const when = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  // Hasil banding harga draf dengan penjual lain. Kalau eBay tak menjawab, ditunjuk sebabnya.
  const compared = (c) => (!c ? '' : c.error && !c.checked ? `<p class="note">Prices couldn't be compared with other eBay sellers. ${esc(c.error)}. The app tries again in an hour.</p>` : `<p class="mute">Compared ${c.checked} listing${c.checked === 1 ? '' : 's'} with other eBay sellers. ${c.matched} had similar listings and use the average price.${c.checked > c.matched ? ' The rest use the price of the listing the AI found.' : ''}</p>`);
  const drafts = () => getState().items.filter((i) => i.agent && !i.agent.own && i.decision === 'proceed' && !['published', 'publishing'].includes(i.status));
  const pic = (src) => `<span class="mini">${src ? `<img src="${esc(web(src))}" alt="" loading="lazy">` : BOX}</span>`;

  function todo(it) {
    const n = (it.missing?.length || 0) + (it.unsaid?.length || 0);
    return n ? `<small>${s(n, 'thing')} left: ${esc([...(it.missing || []), ...(it.unsaid?.length ? ['Tick the three promises.'] : [])].slice(0, 3).join(' '))}</small>` : '<small class="good">Ready for your approval</small>';
  }
  const draft = (it) => {
    const p = it.analysis.chosen; const n = it.agent; const low = p && (p.profitRm < data.minProfit || p.roiPct < data.minRoi); const over = it.analysis.market && it.listing.price > it.analysis.market;
    return `<li>${pic(it.listing.images[0] || it.ebayResults[0]?.image)}<span class="offer-name"><span class="tags">${pushTag(it.sale?.push)}${it.check?.level === 'ok' ? '' : checkTag(it.check)}${carrierTag(carrierOf(it))}</span><strong>${esc(it.listing.title)}</strong><small>Shopee ${money(n.costRm)}${n.pieces > 1 ? ` for ${n.pieces}` : ''}${n.shops > 1 ? `, average of ${n.shops} shops` : n.auto ? ', found automatically' : ', price you added'} · about ${Number(n.sold).toLocaleString('en-MY')} sold on eBay</small>
      ${p ? `<small>You keep <b class="${low ? 'bad' : 'good'}">${money(p.profitRm)}</b> · ROI ${p.roiPct}% · ${p.marginPct}% margin</small>` : ''}${shopList(it.shopeeOffers.find((o) => o.id === it.shopeeUsed), esc, money)}${saleLine(it.sale)}${over ? '<small class="bad">This price is above what the item sells for on eBay now.</small>' : ''}${todo(it)}</span>
      <span class="amount"><strong>${money(it.listing.price, 'USD')}</strong><small>about ${money(it.listing.price * getState().settings.usdMyr)}</small></span><span class="verdicts">${it.missing?.length || it.unsaid?.length ? `<button class="pill" data-finish="${it.id}">Finish</button>` : `<button class="pill primary" data-approve="${it.id}">Approve</button>`}<button class="link" data-no="${it.id}">Disapprove</button></span></li>`;
  };
  const ask = (r) => `<li>${pic(r.img)}<span class="offer-name"><span class="tags">${pushTag(r.push)}${carrierTag(r.carrier)}</span><strong>${esc(r.title)}</strong>${saleLine(r.sale)}<small>About ${r.sold.toLocaleString('en-MY')} sold${r.monthly ? `, ${r.monthly} a month` : ''} · <a href="${esc(web(r.url))}" target="_blank" rel="noopener noreferrer">See on eBay ↗</a></small><small>Works at <strong>${money(r.limit)}</strong> or less on Shopee.${r.kg ? ` About ${r.kg} kg packed${r.rough ? ', a rough guess' : ''}.` : ''}${r.units > 1 ? ` eBay sells ${r.units} together, so enter the price for ${r.units}.` : ''}</small></span>
    <span class="amount"><strong>${money(r.totalUsd, 'USD')}</strong><small>about ${money(r.totalUsd * getState().settings.usdMyr)}</small></span>
    <form class="vsf" data-ask="${esc(r.id)}"><a class="btn" href="https://shopee.com.my/search?keyword=${encodeURIComponent(r.find)}" target="_blank" rel="noopener noreferrer">Find on Shopee ↗</a><input name="price" ${SHOP} required placeholder="Paste page or RM" aria-label="Shopee page or prices in RM for ${esc(r.title)}"><button>Check</button><button type="button" class="link" data-ai-skip="${esc(r.id)}">Not this one</button></form></li>`;
  function past(r) {
    const say = (kept) => Object.entries(r.skipped || {}).filter(([k]) => KEPT.includes(k) === kept).map(([k, n]) => `${n} ${WHY[k] || k}`).join(', '); const no = say(false); const low = say(true);
    return `<div class="line"><span><strong>${when(r.at)}</strong>${r.error ? `<small class="bad">Stopped: ${esc(r.error)}</small>` : `<small>${r.full ? `No new listings: ${data.full} are still waiting for you.` : r.capped ? 'No new listings: the daily limit was already reached.' : `Checked ${s(r.checked, 'eBay listing')}. Made ${s(r.made.length, 'listing')}.`}${r.asked ? ` ${s(r.asked, 'product')} need${r.asked === 1 ? 's' : ''} a Shopee price.` : ''}${r.repriced ? ` Updated ${s(r.repriced, 'price')}.` : ''}${r.sales ? ` Saw new eBay sales on ${s(r.sales, 'item')}.` : ''}</small>${low ? `<small>Below target: ${esc(low)}.</small>` : ''}${no ? `<small>Left out: ${esc(no)}.</small>` : ''}${r.warn ? `<small class="bad">${esc(r.warn)}</small>` : ''}`}</span></div>`;
  }

  const more = (k, n) => (n > shown[k] ? `<button data-ai-more="${k}">Show ${Math.min(STEP, n - shown[k])} more of ${n - shown[k]}</button>` : '');
  const listOf = (k) => { const all = sortBy(k === 'ai' ? drafts() : data.ask, sort[k], k === 'ai' ? ofItem : ofRow); return `<ul class="offers sold">${all.slice(0, shown[k]).map(k === 'ai' ? draft : ask).join('')}</ul>${more(k, all.length)}`; };
  function draw() {
    const st = getState(); head('Daily AI', data ? `<button data-tab="rendah">Below target${data.low ? ` (${data.low.toLocaleString('en-MY')})` : ''}</button><button data-ai-run ${data.running || !data.hasEbay ? 'disabled' : ''}>${data.running ? 'Working…' : 'Run now'}</button>` : '');
    if (!data) { main.innerHTML = bones(4); return; }
    const d = data; const mine = drafts();
    const next = !d.on ? '' : d.running ? 'Working now. This can take a few minutes.' : d.ranToday ? `Done for today. Next check tomorrow after ${hourName(d.hour)}.` : `Next check after ${hourName(d.hour)}.`;
    main.innerHTML = `<section><div class="bar"><h3>${d.on ? '<span class="tag ok">✓ On</span>' : '<span class="tag">Off</span>'} Finds products and sets prices every day</h3><button class="${d.on ? '' : 'primary'}" data-ai-on="${d.on ? 'off' : 'on'}" ${d.hasEbay ? '' : 'disabled'}>${d.on ? 'Turn off' : 'Turn on'}</button></div>
        <p>It looks for items selling well from Malaysia, keeps those under <strong>${money(d.maxCost)}</strong> on Shopee${d.postRm > 0 ? `, adds ${money(d.postRm)} for delivery in Malaysia` : ''}, and prices each one at the average of other eBay sellers, as long as that keeps <strong>${money(d.minProfit)}</strong> profit and <strong>${d.minRoi}% ROI</strong> after fees and shipping. Up to <strong>${d.perDay}</strong> listings a day. It never publishes. You approve every listing. Products that don't fit your rules are kept in <button class="link" data-tab="rendah">Below target</button>, where you can set your own price.${d.team ? ' It leaves out items that someone else on your team already has.' : ''}</p>
        ${next ? `<p class="mute" role="status">${next}</p>` : ''}${compared(d.compared)}
        ${d.hasEbay ? '' : '<p class="note">Connect eBay in <button class="link" data-tab="tetapan">Settings</button> first.</p>'}
        ${st.settings.usDutyPct == null ? '<p class="note">US import duty isn\'t in these numbers yet, so your real ROI will be lower. <button class="link" data-tab="tetapan">Add your rate</button></p>' : ''}
        ${d.hasShopee ? '' : '<p class="hint">Shopee only allows automatic price search with its affiliate keys. Until you <button class="link" data-tab="tetapan">add them</button>, the AI lists what to check and you paste the Shopee page.</p>'}
        ${d.hasShopee && !d.hasClaude ? '<p class="hint">Products are matched by name only. <button class="link" data-tab="tetapan">Add a Claude API key</button> to have Claude compare size, amount and version too.</p>' : ''}</section>
      <section><div class="bar"><h3>Listings waiting for you${mine.length ? ` (${mine.length})` : ''}</h3>${mine.length > 1 ? sortBox('ai', KEYS.ai, sort.ai) : ''}</div>${mine.length ? `<div id="ai-list">${listOf('ai')}</div><p class="mute">Buy the item and check it before you approve. eBay doesn't allow shipping straight from a Shopee seller to your buyer, and the photos must be yours. Shopee shows the lowest price for a listing, so check it's for the right size.</p>` : '<p class="mute">Nothing here yet. New listings show up after the next check.</p>'}</section>
      ${d.ask.length ? `<section><div class="bar"><h3>Needs a Shopee price (${d.ask.length})</h3>${d.ask.length > 1 ? sortBox('ask', KEYS.ask, sort.ask) : ''}</div><p class="mute">${HOWTO} If the item fits your rules, the listing is made straight away.</p><div id="ask-list">${listOf('ask')}</div></section>` : ''}
      <section><h3>Rules</h3><form id="ai-rules" class="grid"><label>Shopee price below (RM)<input name="maxCost" ${NUM} required value="${d.maxCost}"></label><label>Lowest profit (RM)<input name="minProfit" ${NUM} required value="${d.minProfit}"></label><label>Lowest ROI (%)<input name="minRoi" ${NUM} required value="${d.minRoi}"></label><label>Most listings a day<input name="perDay" type="number" min="1" max="100" step="1" required value="${d.perDay}"></label><label>Check after<select name="hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === d.hour ? 'selected' : ''}>${hourName(h)}</option>`).join('')}</select></label><div class="actions wide"><button>Save rules</button></div></form><p class="mute">While this is on, the lowest ROI applies to every price the app sets. Prices you typed yourself stay as they are.</p></section>
      ${d.runs.length ? `<section><h3>Past checks</h3>${d.runs.slice(0, 7).map(past).join('')}</section>` : ''}`;
    $('#ai-rules').onsubmit = (e) => { e.preventDefault(); const f = e.target; run(async () => { data = await api('POST', '/agent', Object.fromEntries(['maxCost', 'minProfit', 'minRoi', 'perDay', 'hour'].map((k) => [k, f[k].value]))); await refresh(); toast('Rules saved. They apply from the next check.'); }, e.submitter); };
    clearTimeout(timer); if (d.running) timer = setTimeout(poll, 3000);
  }
  const here = () => Boolean(main.querySelector('#ai-rules'));
  async function poll() {
    if (!here()) return;
    try { const was = data.running; const next = await api('GET', '/agent'); if (!here()) return; data = next; if (was && !next.running) { await refresh(); const r = next.runs[0]; toast(r?.error ? `Stopped: ${r.error}` : `Done. ${s(r.made.length, 'listing')} made.${r.asked ? ` ${s(r.asked, 'product')} need${r.asked === 1 ? 's' : ''} a Shopee price.` : ''}`); } else timer = setTimeout(poll, 3000); } catch { if (here()) timer = setTimeout(poll, 8000); }
  }
  main.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-ask]'); if (!f) return; e.preventDefault(); e.stopImmediatePropagation();
    run(async () => {
      const { result: r, ...next } = await api('POST', '/agent/price', { id: f.dataset.ask, ...shopPrice(f) }); data = next; await refresh();
      toast((r.from?.length > 1 ? `Average ${money(r.priceRm)} from ${r.from.length} shops. ` : r.from ? `Shopee ${money(r.priceRm)}, from one shop. ` : '') + (r.made ? 'Listing made. Add your photos to finish it.' : r.no === 'cost' ? `Moved to Below target. It isn't below ${money(data.maxCost)}.` : r.no === 'profit' ? (r.profitRm > 0 ? `Moved to Below target. At the average eBay price you would only keep ${money(r.profitRm)}.` : 'Moved to Below target. At the average eBay price you would lose money.') : r.no === 'taken' ? 'Skipped. Someone else on your team already has this item.' : r.no === 'check' ? `Moved to Below target. ${r.why}` : 'Moved to Below target. It\'s too heavy or too big for SpeedPAK.'));
    }, e.submitter);
  }, true);
  main.addEventListener('change', (e) => { const k = e.target.dataset?.sort; if (k !== 'ai' && k !== 'ask') return; sort[k] = e.target.value; remember(k, sort[k]); shown[k] = STEP; $(`#${k}-list`).innerHTML = listOf(k); });
  function view() { draw(); run(async () => { data = await api('GET', '/agent'); if (getState() && main.isConnected && document.querySelector('[data-tab="ai"][aria-current]')) draw(); }); }
  function click(b) {
    const d = b.dataset;
    if (d.aiMore) { shown[d.aiMore] += STEP; $(`#${d.aiMore}-list`).innerHTML = listOf(d.aiMore); }
    else if ('aiRun' in d) run(async () => { data = await api('POST', '/agent/run'); draw(); }, b);
    else if (d.aiOn) run(async () => { data = await api('POST', '/agent', { on: d.aiOn === 'on' }); await refresh(); toast(data.on ? 'Daily AI is on. It only makes drafts.' : 'Daily AI is off.'); }, b);
    else if (d.aiSkip) run(async () => { data = await api('POST', '/agent/skip', { id: d.aiSkip }); await refresh(); }, b);
    else return false;
    return true;
  }
  return { views: { ai: view }, click };
}
