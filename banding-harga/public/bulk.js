import { createFinish } from './finish.js';
import { carrierOf, carrierTag, checkTag, ofItem, pushTag, recall, remember, saleLine, sortBox, sortBy, web } from './ui.js';
// Lulus dan publish banyak listing sekali gus, atau ikut jadual. Setiap listing masih melalui kelulusan yang sama.
const ZONE = { timeZone: 'Asia/Kuala_Lumpur' };
export const when = (iso) => new Date(iso).toLocaleString('en-GB', { ...ZONE, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
export const newYork = (iso) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' });
export const fromBox = (v) => new Date(`${v}:00+08:00`).toISOString(); // kotak masa diisi dalam waktu Malaysia
export const toBox = (ms) => new Date(ms + 8 * 36e5).toISOString().slice(0, 16);
export const waiting = (it) => it.status === 'published' && Date.parse(it.startsAt) > Date.now();
const UNIT = { minutes: 6e4, hours: 36e5, days: 864e5 };
const LIMIT = 21 * 864e5;

// Masa mula setiap listing. null = terus. Pulangkan ayat ralat kalau eBay takkan terima.
export function plan(n, { at, every = 0, unit = 'hours' }, now = Date.now()) {
  const start = at ? Date.parse(`${at}:00+08:00`) : now; const gap = every * UNIT[unit];
  if (!Number.isFinite(start) || !Number.isFinite(gap) || gap < 0) return { error: 'Fill in the time.' };
  if (at && start < now + 15 * 6e4) return { error: 'Choose a time at least 15 minutes from now.' };
  if (gap && gap < 15 * 6e4) return { error: 'Leave at least 15 minutes between listings.' };
  if (start + gap * (n - 1) > now + LIMIT) return { error: 'eBay only allows scheduling up to 3 weeks ahead. Choose a shorter gap or fewer listings.' };
  return { times: Array.from({ length: n }, (_, i) => (!at && !i || !at && !gap ? null : new Date(start + gap * i).toISOString())) };
}

export function createBulk({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, pic, price, byHand, addPhotos, show }) {
  const main = $('#main'); const dialog = $('#dialog'); const picked = new Set();
  const items = () => getState().items;
  const finished = (it) => it.decision === 'proceed' && !it.missing.length && !it.unsaid?.length && !byHand(it);
  const ready = () => items().filter((it) => it.status === 'pending' || (finished(it) && (it.status === 'draft' || (it.status === 'simulated' && getState().live))));
  const keep = (it) => { const p = price(it); return p ? `You keep ${money(p.profitRm)} · ${p.marginPct}% margin${p.roiPct == null ? '' : ` · ROI ${p.roiPct}%`}` : ''; };
  const can = (it) => it.target === 'ebay';
  const finish = createFinish({ $, esc, money, api, run, refresh, toast, getState, pic, keep, addPhotos });

  // Dua senarai: yang dah siap untuk diluluskan, dan yang masih perlukan sesuatu daripada kau.
  const KEYS = ['push', 'last', 'recent', 'speed', 'roi', 'profit', 'low', 'high', 'newest'];
  const noWeight = (i) => i.missing.some((m) => /packed weight/.test(m)); // anggaran app tak cukup selamat untuk barang ni
  const NEED = { all: ['All', () => true], first: ['Push first', (i) => i.sale?.push.level === 'first'], ai: ['From Daily AI', (i) => Boolean(i.agent)], photo: ['Needs photos', (i) => !i.listing.images.length], weight: ['Needs weight', noWeight], promise: ['Needs your promises', (i) => i.unsaid?.length > 0], rule: ['eBay rule problem', (i) => i.safety?.level === 'stop'], poor: ['Not worth it', (i) => i.check?.level === 'stop'] };
  let side = null; let sort = recall('lulus', 'push'); let need = 'all'; let words = ''; let shown = 24;
  const sides = () => {
    const done = ready(); const has = new Set(done);
    return { ready: done, todo: items().filter((i) => i.decision === 'proceed' && !['published', 'publishing'].includes(i.status) && !has.has(i)), late: items().filter(waiting).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) };
  };
  const match = (i) => { const t = `${i.name} ${i.listing.title}`.toLowerCase(); return words.toLowerCase().split(/\s+/).every((w) => t.includes(w)); };
  const found = (list) => sortBy(list.filter((i) => NEED[need][1](i) && match(i)), sort, ofItem);
  const lacks = (it) => [[!it.listing.images.length, 'Photos'], [noWeight(it), 'Weight'], [it.missing.some((m) => /^Fill in "/.test(m)), 'Details'], [it.unsaid?.length, 'Promises'], [it.safety?.level === 'stop', 'eBay rule']].filter(([x]) => x).map(([, t]) => `<span class="tag">${t}</span>`).join('');
  const face = (it) => (it.listing.images[0] || !it.ebayResults?.[0]?.image ? pic(it) : `<img src="${esc(web(it.ebayResults[0].image))}" alt="" loading="lazy" class="ref">`);
  function card(it, open) {
    return `<div class="card"><span class="thumb">${face(it)}</span><span class="card-body"><span class="tags">${pushTag(it.sale?.push)}${it.check?.level === 'ok' ? '' : checkTag(it.check)}${carrierTag(carrierOf(it))}</span>${!open && can(it) ? `<label class="check"><input type="checkbox" data-pick="${it.id}" ${picked.has(it.id) ? 'checked' : ''}><strong>${esc(it.listing.title)}</strong></label>` : `<strong>${esc(it.listing.title)}</strong>`}
      ${saleLine(it.sale)}${open ? `<span class="tags">${lacks(it) || `<small>${esc(it.missing[0] || '')}</small>`}</span>` : ''}
      <span class="card-foot"><b>${money(it.listing.price, it.analysis.currency)}</b><small>${keep(it)}</small>${open ? '' : `<small>${it.target === 'ebay' ? 'eBay' : 'Shopee'} · quantity ${it.listing.stock}</small>`}</span>
      <span class="actions">${open ? `<button class="primary" data-finish="${it.id}">Finish</button><button data-open="${it.id}">Open</button>` : `<button class="primary" data-approve="${it.id}">Approve</button><button data-no="${it.id}">Disapprove</button><button data-reject="${it.id}">Edit</button>`}</span></span></div>`;
  }
  function list() {
    const all = sides(); const box = $('#lulus'); if (!box) return;
    if (side === 'late') {
      box.innerHTML = `<section><ul class="queue">${all.late.map((it) => `<li><span class="mini">${pic(it)}</span><span><strong>${esc(it.listing.title)}</strong><small>${when(it.startsAt)} Malaysia time · ${newYork(it.startsAt)} in New York</small></span><button data-unschedule="${it.id}">Unschedule</button></li>`).join('')}</ul><p class="mute">eBay starts these by itself, even when this app is closed. The real start can be a few minutes off.</p></section>`; return;
    }
    const open = side === 'todo'; const rows = found(all[side]); const able = open ? [] : rows.filter(can); const on = able.filter((i) => picked.has(i.id)).length;
    box.innerHTML = `${able.length ? `<div class="bar pick"><label class="check"><input type="checkbox" id="pick-all" ${on === able.length ? 'checked' : ''}><span>Select all ${able.length}</span></label><button class="primary" data-bulk ${picked.size ? '' : 'disabled'}>${picked.size ? `Publish or schedule ${picked.size}` : 'Select listings to publish'}</button></div>` : ''}
      ${open && rows.length ? '<p class="mute">Press Finish to add what\'s missing, then go straight to the next one. When a listing is complete it moves to Ready.</p>' : ''}
      <div class="cards">${rows.slice(0, shown).map((it) => card(it, open)).join('')}</div>${rows.length > shown ? `<button data-lagi>Show ${Math.min(24, rows.length - shown)} more of ${rows.length - shown}</button>` : ''}
      ${rows.length ? '' : `<section><p class="empty">${all[side].length ? 'No listing matches. Clear the search or choose All.' : open ? 'Nothing to finish.' : all.todo.length ? 'Nothing is ready yet. Open To finish and complete a listing.' : 'Nothing is waiting. Finish a listing and it shows up here.'}</p></section>`}`;
  }
  function view() {
    const all = sides(); for (const id of picked) if (!all.ready.some((i) => i.id === id)) picked.delete(id);
    if (!side || (side !== 'ready' && !all[side].length)) side = all.ready.length || !all.todo.length ? 'ready' : 'todo';
    const kinds = Object.entries(NEED).map(([k, [name, f]]) => [k, name, side === 'late' ? 0 : all[side].filter(f).length]).filter(([k, , n]) => k === 'all' || (n && (side === 'todo' || !['photo', 'weight', 'promise', 'rule'].includes(k)))); if (!kinds.some(([k]) => k === need)) need = 'all';
    head('Approvals', '<button data-tab="ai">Daily AI</button><button data-tab="rendah">Below target</button>');
    main.innerHTML = `<div class="sift"><div class="seg" role="group" aria-label="List">${[['ready', 'Ready'], ['todo', 'To finish'], ...(all.late.length ? [['late', 'Scheduled']] : [])].map(([k, l]) => `<button data-side="${k}" aria-pressed="${k === side}">${l} ${all[k].length}</button>`).join('')}</div>
      ${side === 'late' ? '' : `<input type="search" id="seek" value="${esc(words)}" placeholder="Search listings" aria-label="Search listings" autocomplete="off">${sortBox('lulus', KEYS, sort)}`}</div>
      ${side === 'late' || kinds.length < 2 ? '' : `<div class="chips">${kinds.map(([k, name, n]) => `<button class="pill" data-need="${k}" aria-pressed="${k === need}">${name} ${n}</button>`).join('')}</div>`}<div id="lulus"></div>`;
    list();
  }

  function box() {
    const list = ready().filter((i) => picked.has(i.id)); if (!list.length) return; const live = getState().live; let stop = false; let busy = false;
    dialog.className = 'wide-dialog';
    dialog.innerHTML = `<h2>${live ? 'Approve' : 'Test'} ${list.length} listing${list.length > 1 ? 's' : ''}</h2><p class="mute">${live ? 'These go to your store on ebay.com (US). Check each one first.' : 'Simulation mode is on, so nothing will be published.'}</p>
      <form id="when"><div class="grid"><label>Start<select name="start"><option value="now">Now</option><option value="at">At a time I choose</option></select></label><label id="at" hidden>Start time (Malaysia)<input type="datetime-local" name="at" value="${toBox(Date.now() + 36e5)}" min="${toBox(Date.now() + 9e5)}" max="${toBox(Date.now() + LIMIT)}"></label>
      <label>Publish<select name="how"><option value="all">All together</option><option value="one">One by one</option></select></label><label id="gap" hidden>Time between listings<span class="pair"><input name="every" ${'type="number" min="1" step="1" inputmode="numeric"'} value="1" aria-label="How many"><select name="unit" aria-label="Minutes, hours or days"><option value="minutes">minutes</option><option value="hours" selected>hours</option><option value="days">days</option></select></span></label></div></form>
      <p class="hint" id="plan-bad" hidden></p>
      <ul class="queue">${list.map((it) => `<li data-row="${it.id}"><span class="mini">${pic(it)}</span><span><strong>${esc(it.listing.title)}</strong><small>${money(it.listing.price, 'USD')} · quantity ${it.listing.stock} · ${it.listing.images.length} photo${it.listing.images.length === 1 ? '' : 's'}</small><small>${keep(it)}</small>${price(it)?.marginPct < getState().settings.marginMin ? `<small class="bad">Margin is below your ${getState().settings.marginMin}% target.</small>` : ''}${(it.safety?.care || []).map((x) => `<small class="bad">! ${esc(x.text)}</small>`).join('')}</span><span class="when" role="status"></span></li>`).join('')}</ul>
      <div class="actions"><button class="primary go" id="yes"></button><button id="no">Not yet</button></div>`;
    const f = $('#when'); const say = (id, text, tone = '') => { const e = dialog.querySelector(`[data-row="${id}"] .when`); if (e) { e.textContent = text; e.className = `when ${tone}`; } };
    const times = () => plan(list.length, { at: f.start.value === 'at' ? f.elements.at.value || 'x' : '', every: f.how.value === 'one' ? Number(f.every.value) || NaN : 0, unit: f.unit.value });
    const draw = () => {
      $('#at').hidden = f.start.value !== 'at'; $('#gap').hidden = f.how.value !== 'one'; const p = times();
      $('#plan-bad').hidden = !p.error; $('#plan-bad').textContent = p.error || ''; $('#yes').disabled = Boolean(p.error);
      $('#yes').textContent = !live ? 'Approve (simulation)' : p.times?.some(Boolean) ? `Approve and schedule ${list.length}` : `Approve and publish ${list.length}`;
      list.forEach((it, i) => say(it.id, p.error ? '' : p.times[i] ? when(p.times[i]) : 'Now'));
    };
    f.oninput = draw; f.onsubmit = (e) => e.preventDefault(); draw();
    $('#no').onclick = () => { if (busy) { stop = true; $('#no').disabled = true; $('#no').textContent = 'Stopping…'; } else dialog.close(); };
    dialog.oncancel = (e) => { if (busy) e.preventDefault(); };
    $('#yes').onclick = () => run(async () => {
      const p = times(); if (p.error) return draw();
      busy = true; for (const e of f.elements) e.disabled = true; $('#yes').disabled = true; $('#yes').textContent = 'Keep this page open…'; $('#no').textContent = 'Stop after this one';
      let good = 0; let bad = 0; let row = 0;
      for (const [i, it] of list.entries()) {
        if (stop || row >= 3) { say(it.id, 'Not sent'); continue; } // tiga gagal berturut: mungkin masalah akaun, jangan teruskan
        say(it.id, 'Sending…');
        try {
          if (it.status !== 'pending') await api('POST', `/items/${it.id}/submit`);
          const r = await api('POST', `/items/${it.id}/approve`, { hash: it.hash, startAt: p.times[i] });
          if (r.status === 'failed') throw new Error(r.error);
          good++; row = 0; picked.delete(it.id); say(it.id, r.status === 'simulated' ? '✓ Passed' : r.startsAt ? `✓ Scheduled, ${when(r.startsAt)}` : '✓ Live', 'good');
        } catch (e) { bad++; row++; say(it.id, `✕ ${e.message}`, 'bad'); }
      }
      busy = false; await refresh(); const left = list.length - good - bad;
      $('#yes').hidden = true; $('#no').disabled = false; $('#no').textContent = 'Close';
      toast([`${good} ${!live ? 'passed' : p.times.some(Boolean) ? 'published or scheduled' : 'published'}`, bad && `${bad} not published`, left && `${left} not sent`].filter(Boolean).join(', ') + '.');
    });
    dialog.addEventListener('close', () => { dialog.oncancel = null; }, { once: true });
    dialog.showModal();
  }

  main.addEventListener('change', (e) => {
    if (e.target.id === 'pick-all') { picked.clear(); if (e.target.checked) for (const it of found(ready()).filter(can)) picked.add(it.id); list(); $('#pick-all')?.focus(); }
    else if (e.target.dataset?.pick) { const id = e.target.dataset.pick; if (e.target.checked) picked.add(id); else picked.delete(id); list(); main.querySelector(`[data-pick="${id}"]`)?.focus(); }
    else if (e.target.dataset?.sort === 'lulus') { sort = e.target.value; remember('lulus', sort); shown = 24; list(); }
  });
  main.addEventListener('input', (e) => { if (e.target.id === 'seek') { words = e.target.value.trim(); shown = 24; list(); } });
  function click(b) {
    const d = b.dataset;
    if ('bulk' in d) box();
    else if (d.side) { side = d.side; need = 'all'; shown = 24; view(); }
    else if (d.need) { need = d.need; shown = 24; view(); }
    else if ('lagi' in d) { shown += 24; list(); }
    else if (d.finish) finish.open(d.finish, found(sides().todo).map((i) => i.id), show);
    else if (d.unschedule) { const it = items().find((i) => i.id === d.unschedule); confirmBox('Unschedule this listing?', `"${it.listing.title}" won't go live on ${when(it.startsAt)}. It goes back to being a draft here.`, 'Unschedule', () => api('POST', `/items/${it.id}/unschedule`)); }
    else if (d.unlist) { const it = items().find((i) => i.id === d.unlist); confirmBox('Unlist from eBay?', `"${it.listing.title}" comes off ebay.com, so nobody can buy it. If someone already bought it, you still need to send that order. It stays here as a draft, and only goes back up if you approve it again.`, 'Unlist', async () => { await api('POST', `/items/${it.id}/unlist`); toast('Taken off ebay.com. It is a draft here now.'); }); }
    else return false;
    return true;
  }
  return { view, click };
}
