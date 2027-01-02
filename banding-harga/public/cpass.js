// CPaSS shipping: sediakan setiap butiran borang CPaSS untuk disalin, dan jejak langkah, kos serta baki.
// Quote, label dan pickup tetap ditekan oleh kau di CPaSS, sebab CPaSS tiada sambungan untuk app luar.
import { bones, web } from './ui.js';
const SITE = 'https://cpass.ebay.com/my/'; const TRACK = 'https://globalshipping.orangeconnex.asia/my/trackingPage?trackingnumber=';
const NEXT = { ready: 'Sync in CPaSS', quote: 'Get a quote', label: 'Print the label', pickup: 'Book the pickup', sent: 'Waiting for tracking on eBay' };
const KEEP = ['name', 'origin', 'hs', 'netKg']; const BOX = ['l', 'w', 'h', 'kg'];
const out = (url, text, cls = 'btn') => `<a class="${cls}" href="${url}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`;

export function createCpassPage({ $, esc, money, api, run, refresh, toast, confirmBox, getState, when, pic, tile, s, here, show, apply, tell, shipBox }) {
  const main = $('#main'); const typed = {}; let open = ''; let prep = ''; let trip = null; let tripFail = ''; let tripAt = 0;
  // Yang sedang ditaip kekal walaupun halaman dilukis semula, sehingga disimpan.
  const val = (form, name, v) => typed[form]?.[name] ?? v ?? ''; const near = (c) => `<span class="tag late">${c.level === 'no' ? '! Carrier may refuse' : '! Ask the carrier'}</span>`;
  const list = () => { const p = getState().policy?.carrier; return p ? ` <a href="${esc(web(p.url))}" target="_blank" rel="noopener noreferrer">${esc(p.name)} ↗</a>` : ''; };
  const field = (form, name, label, v, attrs, hint = '', wide = '') => `<div class="copy ${wide}"><label>${label}<input name="${name}" value="${esc(val(form, name, v))}" autocomplete="off" ${attrs}></label><button type="button" data-cpass-copy="${name}" aria-label="Copy ${label.toLowerCase()}">Copy</button>${hint ? `<small>${hint}</small>` : ''}</div>`;
  const fixed = (label, v) => `<div class="copy"><label>${label}<input value="${esc(v)}" readonly></label><button type="button" data-clip="${esc(v)}" aria-label="Copy ${label.toLowerCase()}">Copy</button></div>`;
  const NUM = 'type="number" inputmode="decimal"';

  // Butiran kastam satu barang. Dipakai oleh borang order dan borang produk.
  function goods(d, form, g, i) {
    const pick = val(form, `origin.${i}`, g.origin); const opt = ([c, n]) => `<option value="${c}" ${c === pick ? 'selected' : ''}>${esc(n)}</option>`;
    return `${field(form, `name.${i}`, 'Item name in English', g.name, 'maxlength="100"', g.named ? '' : 'Taken from your listing title. Keep only what the item is, such as "Rubber watch strap".', 'wide')}
      ${g.qty ? fixed('Quantity', String(g.qty)) + (g.unitUsd === null ? '<div class="copy"><p class="mute">eBay didn\'t give the price in US$. Copy it from the order.</p></div>' : fixed('Price for one (US$)', g.unitUsd.toFixed(2))) : ''}
      <div class="copy"><label>Country of origin<select name="origin.${i}"><option value="">Choose the country</option><optgroup label="Common">${d.places.slice(0, 10).map(opt).join('')}</optgroup><optgroup label="All countries">${d.places.slice(10).map(opt).join('')}</optgroup></select></label><button type="button" data-cpass-copy="origin.${i}" aria-label="Copy country">Copy</button><small>Where it was made, from the box or the item. Put the real one, even when it isn't Malaysia.</small></div>
      ${field(form, `hs.${i}`, 'HS code', g.hs, 'maxlength="14" inputmode="decimal" placeholder="e.g. 8714.99"', `${g.hsTip ? `Suggested: <button type="button" class="link" data-cpass-hs="${g.hsTip.code}" data-into="hs.${i}">Use ${g.hsTip.code}</button>, ${esc(g.hsTip.label.toLowerCase())}. ` : ''}To check it, press the compass icon beside HS code in CPaSS.`)}
      ${field(form, `netKg.${i}`, 'Net weight of one (kg)', g.netKg, `${NUM} step="0.001" min="0.001" max="30" placeholder="about ${g.netTip}"`, 'The item without the packing.')}`;
  }
  const boxes = (form, x) => `${[['l', 'Length (cm)'], ['w', 'Width (cm)'], ['h', 'Height (cm)']].map(([k, n]) => field(form, k, n, x[k], `${NUM} step="0.1" min="1" max="200"`)).join('')}${field(form, 'kg', 'Packed weight (kg)', x.kg, `${NUM} step="0.001" min="0.001" max="30" placeholder="about ${x.kgTip}"`, x.kg ? '' : 'Weigh the finished parcel.')}`;
  const warn = (care) => care.map((c) => `<p class="hint">${esc(c.text)}${/Orange Connex/.test(c.text) ? list() : ''}</p>`).join('');

  // ---- Satu order
  function sheet(d, r) {
    const f = 'o' + r.id; const extra = getState().ebay.extra; const done = (k) => `<span class="num">${r.steps[k] ? '✓' : ''}</span>`; const n = { ready: 1, quote: 2, label: 3, pickup: 4, sent: 5 };
    const step = (k, title, body) => `<li class="${r.steps[k] ? 'done' : ''}">${r.steps[k] ? done(k) : `<span class="num">${n[k]}</span>`}<div><h4>${title}</h4>${body}</div></li>`; const diff = r.diffRm;
    return `<div class="actions top"><button data-cpass-back>← All parcels</button>${out(`${SITE}order/paid`, 'Open CPaSS')}${out(`https://www.ebay.com/mesh/ord/details?orderid=${encodeURIComponent(r.id)}`, 'Open the eBay order')}</div>
      ${warn(r.care)}<div class="board"><section><div class="bar"><h3>Copy these into CPaSS</h3><button data-cpass-all="${esc(r.id)}">Copy all</button></div><p class="mute">Order ${esc(r.id)}${r.due ? `, ship by <b class="when">${when(r.due)}</b>` : ''}. The buyer's name and address reach CPaSS straight from eBay, so they aren't shown here.</p>
        <form data-cpass-form="${esc(r.id)}" data-key="${esc(f)}">${r.lines.map((l, i) => `<h4 class="line-head">${pic(l.img)}<span>${esc(l.title)}</span></h4><div class="grid">${goods(d, f, l, i)}</div>`).join('')}
        <h4>The finished parcel</h4><div class="grid four">${boxes(f, r)}</div><p class="mute">Ship via Quantium takes parcels up to ${d.limit.maxKg} kg, with the longest side up to ${d.limit.side} cm and length + width + height up to ${d.limit.sum} cm. The smallest you can enter is ${d.limit.min.join(' × ')} cm and ${d.limit.minKg} kg.</p>
        <div class="actions"><button class="primary">Save details</button></div><p class="mute">Saved details are filled in again the next time this item sells.</p></form></section>
      <section><h3>Steps</h3><ol class="setup">
        ${step('ready', 'Bring the order into CPaSS', `<p>Press Sync in CPaSS, open the order and choose Ready to ship.</p><label class="check"><input type="checkbox" data-cpass-tick="ready" ${r.steps.ready ? 'checked' : ''}><span>It's in Ready to ship</span></label>`)}
        ${step('quote', 'Get the quote', `<p>Choose Ship via Quantium, paste the details and press Quote. ${r.estRm === null ? 'This is too heavy for the app\'s rate table.' : `The app expects about <strong>${money(r.estRm)}</strong>${r.kg ? '' : ', based on a guessed weight'}.`}</p>${stepForm(r, 'quoteRm', 'CPaSS price (RM)', r.quoteRm, `${NUM} step="0.01" min="0.01" max="10000"`)}${diff === null ? '' : `<p class="${diff > 1 ? 'bad' : 'good'}">${Math.abs(diff) < 0.005 ? 'Same as the app expected.' : `${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than the app expected.`}</p>`}${book(r)}`)}
        ${step('label', 'Print the label', `<p>Get the tracking number in CPaSS, print the label and stick it on the parcel.</p>${stepForm(r, 'tracking', 'Tracking number', r.tracking, 'maxlength="60" autocapitalize="characters"')}${r.tracking ? out(TRACK + encodeURIComponent(r.tracking), 'Track this parcel') : `<label class="check"><input type="checkbox" data-cpass-tick="label" ${r.steps.label ? 'checked' : ''}><span>The label is on the parcel</span></label>`}`)}
        ${step('pickup', 'Book the pickup', `<p>Request a pickup in CPaSS, or drop the parcel off.</p>${stepForm(r, 'pickup', 'Pickup date', r.pickup, 'type="date"')}`)}
        ${step('sent', 'Tracking on eBay', `<p>Press Upload tracking in CPaSS on the same day. This ticks itself when eBay shows the order as shipped.</p><div class="actions"><button data-cpass-look>Check eBay now</button>${extra && r.tracking ? `<button data-cpass-ship="${esc(r.id)}">Send it from here instead</button>` : ''}</div>`)}</ol></section></div>`;
  }
  const stepForm = (r, name, label, v, attrs) => `<form class="actions" data-cpass-step="${name}" data-key="s${esc(r.id)}"><label class="inline">${label}<input name="${name}" value="${esc(val('s' + r.id, name, v))}" autocomplete="off" ${attrs}></label><button>${v ? 'Change' : 'Save'}</button></form>`;
  const book = (r) => (!r.quoteRm ? '' : r.paid ? '<p class="mute">✓ In Money as postage.</p>' : `<button class="link" data-cpass-book="${esc(r.id)}" data-rm="${r.quoteRm}">Add ${money(r.quoteRm)} to Money as postage</button>`);

  const ticked = (x) => (getState().settings.guide || []).includes(x.id);
  // ---- Senarai
  function draw(d) {
    const r = open && d.rows.find((x) => x.id === open); if (r) return sheet(d, r); open = '';
    const b = d.balance; const left = d.setup.filter((x) => !ticked(x)).length; const quoted = d.rows.filter((x) => x.quoteRm).length; const late = d.rows.filter((x) => x.late).length;
    return `<div class="actions top">${out(`${SITE}login`, 'Open CPaSS', 'btn primary')}${out(`${SITE}order/paid`, 'Awaiting shipment')}${out(`${SITE}order/readytoship`, 'Ready to ship')}${out(`${SITE}order/labelprinted`, 'Labels printed')}</div>
      <section class="tiles small">${tile('To ship', d.rows.length, late ? `${late} past the date` : d.rows[0]?.due ? `Next by ${when(d.rows[0].due)}` : 'Nothing waiting', late ? 'bad' : '')}${tile('Labels to pay', money(b.needRm), d.rows.length ? `${s(d.rows.length - quoted, 'parcel')} without a quote` : 'Expected cost')}${tile('Orange Connex balance', b.leftRm === null ? '–' : money(b.leftRm), b.leftRm === null ? 'Enter it below' : b.short ? 'Top up before you ship' : 'Covers what\'s waiting', b.short ? 'bad' : '')}</section>
      ${left ? setup(d, left) : ''}
      <section><h3>Parcels to send</h3>${d.rows.length ? d.rows.map(line).join('') : '<p class="mute empty">No orders are waiting to be shipped.</p>'}<p class="mute">CPaSS has no connection for other apps, so you press Quote, print the label and book the pickup there. This page prepares every detail and keeps track.</p></section>
      ${d.refuse.length ? refuse(d) : ''}
      <div class="cols"><section><h3>Orange Connex balance</h3><p>${b.leftRm === null ? 'Labels are paid from this balance. Enter what CPaSS shows and the app takes away each quote you save.' : `You entered it on ${when(b.at)}. Each quote you saved after that has been taken away.`}</p><form class="actions" data-cpass-balance data-key="balance"><label class="inline">Balance now (RM)<input name="rm" ${NUM} step="0.01" min="0" max="1000000" required value="${esc(val('balance', 'rm', ''))}"></label><button>Save</button></form>${d.learn ? `<p class="hint">Your last ${d.learn.n} quotes point to an extra of ${money(d.learn.flatRm)} per parcel. The app now uses ${money(d.learn.nowRm)}. Changing it updates the shipping cost and profit on every product. <button class="link" data-cpass-extra>Use ${money(d.learn.flatRm)}</button></p>` : ''}</section>
      <section id="cpass-trip">${trips()}</section></div>
      ${ready(d)}${left ? '' : setup(d, 0)}`;
  }
  const line = (r) => `<div class="line order"><span><span class="tags"><span class="tag ${r.next === 'sent' ? 'quiet' : ''}">${NEXT[r.next] || 'Done'}</span>${r.late ? '<span class="tag late">! Late</span>' : r.soon ? '<span class="tag late">Due soon</span>' : ''}${r.care.length ? near(r.care[0]) : ''}</span>${r.lines.map((l) => `<strong>${esc(l.title)}</strong>`).join('')}<small>${s(r.lines.reduce((n, l) => n + l.qty, 0), 'unit')} · ${esc(r.id)}${r.due ? ` · ship by <b class="when">${when(r.due)}</b>` : ''}</small>${r.lacks.length && !r.steps.quote ? `<small>Still to fill in: ${r.lacks.join(', ').toLowerCase().replace('hs code', 'HS code')}</small>` : ''}</span>
    <span class="end-col"><span class="amount"><strong>${r.quoteRm ? money(r.quoteRm) : r.estRm === null ? '–' : money(r.estRm)}</strong><small>${r.quoteRm ? 'CPaSS quote' : 'expected cost'}</small></span><button class="${r.next === 'sent' ? '' : 'primary'}" data-cpass-open="${esc(r.id)}">${r.next === 'ready' ? 'Prepare' : 'Continue'}</button></span></div>`;
  const setup = (d, left) => { const ticks = `<ul class="ticks">${d.setup.map((x) => `<li><label class="check"><input type="checkbox" data-guide="${x.id}" ${ticked(x) ? 'checked' : ''}><span><strong>${esc(x.title)}</strong><small>${esc(x.text)}${x.link ? ` <a href="${esc(web(x.link))}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ''}</small></span></label></li>`).join('')}</ul>`; return left ? `<section><div class="bar"><h3>Set up CPaSS once</h3><span class="mute">${d.setup.length - left} of ${d.setup.length} done</span></div>${ticks}</section>` : `<section><details><summary>CPaSS setup, all done</summary>${ticks}</details></section>`; };
  const refuse = (d) => `<section><h3>Live listings to check with the carrier</h3><p>CPaSS parcels go with Orange Connex, and these look like items on its list of things it doesn't carry. Ask before the next one sells. If a parcel is stopped or lost, Orange Connex says it isn't responsible for items on that list.${list()}</p>${d.refuse.map((x) => `<div class="line order"><span><span class="tags">${near(x)}</span><button class="link plan-name" data-open="${x.id}">${esc(x.title)}</button><small>${esc(x.text)}</small></span><button data-cpass-allow="${x.id}">They accept it</button></div>`).join('')}<p class="mute">The app goes by the words in the title, so it can be wrong. The list was read on 2 January 2027.</p></section>`;
  function ready(d) {
    return `<section><div class="bar"><h3>Customs details for your live listings</h3><span class="mute">${d.prepDone} of ${d.prepDone + d.prep.length + d.prepMore} ready</span></div>${d.prep.length ? '<p>Fill these in now and the next order takes a minute.</p>' : `<p class="mute empty">${d.prepDone ? 'Every live listing is ready.' : 'No live eBay listings yet.'}</p>`}${d.prep.map((g) => { const f = 'p' + g.key; return prep === g.key ? `<form class="prep" data-cpass-item="${g.key}" data-key="${f}"><h4 class="line-head">${pic(g.img)}<span>${esc(g.title)}</span></h4><div class="grid">${goods(d, f, g, 0)}</div><div class="grid four">${boxes(f, g)}</div><div class="actions"><button class="primary">Save details</button><button type="button" data-cpass-prep="">Cancel</button></div></form>` : `<div class="line"><span><strong>${esc(g.title)}</strong><small>Still to fill in: ${g.lacks.join(', ').toLowerCase().replace('hs code', 'HS code')}</small></span><button data-cpass-prep="${g.key}">Fill in</button></div>`; }).join('')}${d.prepMore ? `<p class="mute">${s(d.prepMore, 'more listing')} after these.</p>` : ''}</section>`;
  }

  // ---- Dalam perjalanan: tracking dibaca terus dari eBay, selepas halaman muncul.
  function trips() {
    const top = '<h3>On the way</h3>'; if (!trip) return top + (tripFail ? `<p class="hint">${esc(tripFail)}</p>` : bones(2));
    return `${top}${trip.length ? trip.map((r) => `<div class="line order"><span><strong>${esc(r.title)}${r.more ? ` and ${r.more} more` : ''}</strong><small>${esc(r.id)}${r.parcels[0]?.at ? ` · sent ${when(r.parcels[0].at)}` : ''}</small>${r.quoteRm && !r.paid ? book(r) : ''}</span>${r.parcels.length ? r.parcels.map((p) => (/^E[A-Z]\d|^OC|speedpak|orange|quantium/i.test(p.no + ' ' + p.carrier) ? out(TRACK + encodeURIComponent(p.no), 'Track') : `<small>${esc(p.carrier)} ${esc(p.no)}</small>`)).join('') : `<small>${r.error ? 'eBay didn\'t answer' : 'No tracking on eBay'}</small>`}</div>`).join('') : '<p class="mute empty">Nothing shipped in the last 60 days.</p>'}`;
  }
  async function after(force) {
    if (!getState().ebay.connected || (!force && Date.now() - tripAt < 6e4)) return; tripAt = Date.now();
    try { trip = (await api('GET', '/desk/cpass/sent')).rows; tripFail = ''; } catch (e) { tripFail = e.message; } const box = $('#cpass-trip'); if (box && !box.contains(document.activeElement)) box.innerHTML = trips();
  }

  // ---- Tindakan
  const row = (id) => tell().rows.find((r) => r.id === id);
  const post = async (path, body, done) => { const d = await api('POST', `/desk/cpass/${path}`, body); apply(d); done?.(); show(); return d; };
  const read = (form, i) => Object.fromEntries(KEEP.map((k) => [k, form.elements[`${k}.${i}`].value])); const size = (form) => Object.fromEntries(BOX.map((k) => [k, form.elements[k].value]));
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); } catch { throw new Error('Couldn\'t copy. Select the text and copy it yourself.'); } toast('Copied.'); };
  const textOf = (el) => (el.tagName === 'SELECT' ? (el.value ? el.selectedOptions[0].textContent : '') : el.value.trim());
  main.addEventListener('input', (e) => { const f = e.target.form?.dataset?.key; if (f && e.target.name) (typed[f] ??= {})[e.target.name] = e.target.value; });
  main.addEventListener('change', (e) => { const k = e.target.dataset?.cpassTick; if (k) run(() => post('step', { id: open, [k]: e.target.checked })); });
  function submit(f, btn) {
    const d = f.dataset; const wipe = () => { delete typed[d.key]; };
    if (d.cpassForm) { const r = row(d.cpassForm); run(async () => { await post('parcel', { id: r.id, lines: r.lines.map((l, i) => ({ key: l.key, ...read(f, i) })), ...size(f) }, wipe); toast('Details saved.'); }, btn); return true; }
    if (d.cpassItem) { run(async () => { await post('item', { key: d.cpassItem, ...read(f, 0), ...size(f) }, () => { wipe(); prep = ''; }); toast('Details saved.'); }, btn); return true; }
    if (d.cpassStep) { const k = d.cpassStep; const v = f.elements[k].value.trim(); run(async () => { if (!v && !f.elements[k].defaultValue) throw new Error('Fill this in first.'); await post('step', { id: open, [k]: f.elements[k].value }, () => { if (typed[d.key]) delete typed[d.key][k]; }); toast(v ? 'Saved.' : 'Removed.'); }, btn); return true; }
    if ('cpassBalance' in d) { run(async () => { await post('balance', { rm: f.rm.value }, wipe); toast('Balance saved.'); }, btn); return true; }
    return false;
  }
  function click(b) {
    const d = b.dataset;
    if (d.cpassOpen) run(async () => { const id = d.cpassOpen; if (!tell()?.rows.some((r) => r.id === id)) apply(await api('GET', '/desk/cpass')); open = id; if (here()) show(); else location.hash = '#cpass'; scrollTo(0, 0); }, b);
    else if ('cpassBack' in d) { open = ''; show(); scrollTo(0, 0); }
    else if (d.cpassCopy) run(async () => { const t = textOf(b.form.elements[d.cpassCopy]); if (!t) throw new Error('Fill this in first.'); await copy(t); });
    else if (d.cpassHs) { const box = b.form.elements[d.into]; box.value = d.cpassHs; box.dispatchEvent(new Event('input', { bubbles: true })); }
    else if (d.cpassAll) run(async () => { const f = main.querySelector('[data-cpass-form]'); const r = row(d.cpassAll); const v = (k, unit = '') => { const t = textOf(f.elements[k]); return t ? t + unit : '(not filled in)'; }; await copy([...r.lines.flatMap((l, i) => [`Item name: ${v(`name.${i}`)}`, `Quantity: ${l.qty}`, `Price for one: US$${l.unitUsd === null ? ' (see the order)' : l.unitUsd.toFixed(2)}`, `Country of origin: ${v(`origin.${i}`)}`, `HS code: ${v(`hs.${i}`)}`, `Net weight of one: ${v(`netKg.${i}`, ' kg')}`, '']), `Length: ${v('l', ' cm')}`, `Width: ${v('w', ' cm')}`, `Height: ${v('h', ' cm')}`, `Packed weight: ${v('kg', ' kg')}`].join('\n')); });
    else if ('cpassPrep' in d) { delete typed['p' + prep]; prep = d.cpassPrep; show(); main.querySelector('.prep input')?.focus(); }
    else if (d.cpassAllow) run(async () => { const on = d.on !== 'no'; await api('POST', '/desk/cpass/allow', { id: d.cpassAllow, on }); if (here()) { apply(await api('GET', '/desk/cpass')); show(); } else await refresh(); toast(on ? 'The app won\'t warn you about this item again.' : 'The warning is back on.'); }, b);
    else if ('cpassExtra' in d) run(async () => { const x = tell().learn; await post('extra'); toast(`Extra per parcel is now ${money(x.flatRm)}. You can change it in Settings.`); }, b);
    else if (d.cpassBook) confirmBox('Add this to Money?', `${money(Number(d.rm))} goes in as a postage expense for order ${d.cpassBook}. Skip this if you already recorded the top-up of your Orange Connex balance as an expense.`, 'Add expense', async () => { await post('expense', { id: d.cpassBook }); await after(true); toast('Added to Money.'); });
    else if ('cpassLook' in d) run(async () => { await api('POST', '/desk/refresh'); const d2 = await api('GET', '/desk/cpass'); apply(d2); const gone = !d2.rows.some((r) => r.id === open); show(); after(true); toast(gone ? 'eBay shows this order as shipped.' : 'eBay doesn\'t show tracking yet.'); }, b);
    else if (d.cpassShip) shipBox(d.cpassShip, row(d.cpassShip).tracking);
    else return false;
    return true;
  }
  return { draw, after: () => { after(); }, submit, click, leave: () => { open = ''; prep = ''; } };
}
