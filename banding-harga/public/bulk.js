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

export function createBulk({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, pic, price, byHand }) {
  const main = $('#main'); const dialog = $('#dialog'); const picked = new Set();
  const items = () => getState().items;
  const finished = (it) => it.decision === 'proceed' && !it.missing.length && !it.unsaid?.length && !byHand(it);
  const ready = () => items().filter((it) => it.status === 'pending' || (finished(it) && (it.status === 'draft' || (it.status === 'simulated' && getState().live))));
  const keep = (it) => { const p = price(it); return p ? `You keep ${money(p.profitRm)} · ${p.marginPct}% margin${p.roiPct == null ? '' : ` · ROI ${p.roiPct}%`}` : ''; };
  const can = (it) => it.target === 'ebay';

  function view() {
    const list = ready(); for (const id of picked) if (!list.some((i) => i.id === id)) picked.delete(id);
    const late = items().filter(waiting).sort((a, b) => a.startsAt.localeCompare(b.startsAt)); const open = items().filter((i) => i.decision === 'proceed' && !['published', 'publishing'].includes(i.status) && !list.includes(i)).length;
    const many = list.filter(can).length;
    head('Approvals', '<button data-tab="ai">Daily AI</button>');
    main.innerHTML = `<p class="mute">Nothing goes on eBay or Shopee until you approve it here.</p>
      ${many ? `<div class="bar pick"><label class="check"><input type="checkbox" id="pick-all" ${many === picked.size ? 'checked' : ''}><span>Select all ${many}</span></label><button class="primary" data-bulk ${picked.size ? '' : 'disabled'}>${picked.size ? `Publish or schedule ${picked.size}` : 'Select listings to publish'}</button></div>` : ''}
      <div class="cards">${list.map((it) => `<div class="card"><span class="thumb">${pic(it)}</span><span class="card-body">${can(it) ? `<label class="check"><input type="checkbox" data-pick="${it.id}" ${picked.has(it.id) ? 'checked' : ''}><strong>${esc(it.listing.title)}</strong></label>` : `<strong>${esc(it.listing.title)}</strong>`}<span class="card-foot"><b>${money(it.listing.price, it.analysis.currency)}</b><small>${keep(it)}</small><small>${it.target === 'ebay' ? 'eBay' : 'Shopee'} · quantity ${it.listing.stock}</small></span><span class="actions"><button data-look="${it.id}">Review</button><button data-reject="${it.id}">Edit</button></span></span></div>`).join('')}</div>
      ${list.length ? '' : '<p>Nothing is waiting. Finish a listing and it shows up here.</p>'}${open ? `<p class="mute">${open} more listing${open > 1 ? 's' : ''} still need${open > 1 ? '' : 's'} something before you can approve.</p>` : ''}
      ${late.length ? `<h2>Scheduled on eBay</h2><section><ul class="queue">${late.map((it) => `<li><span class="mini">${pic(it)}</span><span><strong>${esc(it.listing.title)}</strong><small>${when(it.startsAt)} Malaysia time · ${newYork(it.startsAt)} in New York</small></span><button data-unschedule="${it.id}">Unschedule</button></li>`).join('')}</ul><p class="mute">eBay starts these by itself, even when this app is closed. The real start can be a few minutes off.</p></section>` : ''}`;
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
    if (e.target.id === 'pick-all') { picked.clear(); if (e.target.checked) for (const it of ready().filter(can)) picked.add(it.id); view(); $('#pick-all')?.focus(); }
    else if (e.target.dataset?.pick) { const id = e.target.dataset.pick; if (e.target.checked) picked.add(id); else picked.delete(id); view(); main.querySelector(`[data-pick="${id}"]`)?.focus(); }
  });
  function click(b) {
    const d = b.dataset;
    if ('bulk' in d) box();
    else if (d.unschedule) { const it = items().find((i) => i.id === d.unschedule); confirmBox('Unschedule this listing?', `"${it.listing.title}" won't go live on ${when(it.startsAt)}. It goes back to being a draft here.`, 'Unschedule', () => api('POST', `/items/${it.id}/unschedule`)); }
    else return false;
    return true;
  }
  return { view, click };
}
