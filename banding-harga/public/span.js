// Pilih tempoh: Today, This week, This month, This year, Last 30 days atau tarikh sendiri. Setiap kad ada menu sendiri.
const NAME = { today: 'Today', week: 'This week', month: 'This month', year: 'This year', '30d': 'Last 30 days' };
const LAST = { today: 'Yesterday', week: 'Last week', month: 'Last month', year: 'Last year', '30d': '30 days before' };
const BEFORE = { today: 'yesterday by this time', week: 'last week by this point', month: 'last month by this point', year: 'last year by this point', '30d': 'in the 30 days before' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY = 864e5; const utc = (d) => Date.parse(d + 'T00:00:00Z'); const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const weekday = (d) => DAYS[new Date(utc(d)).getUTCDay()]; const short = (d) => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;

const long = (d) => `${short(d)} ${d.slice(0, 4)}`;

export const nameOf = (p) => NAME[p] || 'Custom range';
export const lastOf = (r) => LAST[r.period] || (r.days === 1 ? 'The day before' : `${r.days} days before`);
export const beforeOf = (r) => BEFORE[r.period] || (r.days === 1 ? 'the day before' : `in the ${r.days} days before`);
export const datesOf = (r) => (r.from === r.to ? `${weekday(r.from)} ${long(r.from)}` : `${r.from.slice(0, 4) === r.to.slice(0, 4) ? short(r.from) : long(r.from)} to ${long(r.to)}`);
export const labelOf = (at, r) => (r.unit === 'hour' ? at.slice(11) : r.unit === 'month' ? MONTHS[+at.slice(5, 7) - 1] + (r.from.slice(0, 4) === r.to.slice(0, 4) ? '' : ` ${at.slice(2, 4)}`) : r.period === 'week' ? `${weekday(at.slice(0, 10))} ${short(at)}` : short(at));

export function createSpans({ $, esc, getState, today }) {
  const picked = { page: 'today', money: null, profit: null, ebay: '30d' }; const TITLE = { money: 'Money in and out', profit: 'Profit and loss', ebay: 'eBay sales' };
  let card = null; let opened = 0; let changed = () => {};
  const menu = document.createElement('div'); menu.id = 'span-menu'; menu.popover = 'auto'; menu.setAttribute('role', 'menu'); document.body.append(menu);
  const of = (k) => picked[k] || picked.page;
  const pick = (k, text) => { const say = text || nameOf(of(k)); return `<button type="button" class="span-pick ${text ? 'link plain' : ''}" data-span="${k}" popovertarget="span-menu" aria-haspopup="menu" aria-label="${esc(text ? say : `${say}, ${TITLE[k]}`)}. Change period">${esc(say)}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg></button>`; };

  function place(b) {
    const r = b.getBoundingClientRect(); const box = (b.closest('section') || b).getBoundingClientRect(); const W = 232; const left = r.right > box.left + box.width * 0.6 ? r.right - W : r.left; const up = r.bottom + 300 > innerHeight && r.top > 300;
    Object.assign(menu.style, { left: `${Math.max(8, Math.min(innerWidth - W - 8, left))}px`, top: up ? 'auto' : `${r.bottom + 6}px`, bottom: up ? `${innerHeight - r.top + 6}px` : 'auto' });
  }
  function fill() {
    const now = of(card); const own = now.includes('~');
    menu.setAttribute('aria-label', `${TITLE[card]}, period`);
    menu.innerHTML = [...Object.entries(NAME), ['own', 'Custom range']].map(([k, l]) => { const on = k === 'own' ? own : k === now; return `<button type="button" class="link" role="menuitemradio" aria-checked="${on}" data-span-to="${k}" ${on ? 'autofocus' : ''}><i aria-hidden="true">${on ? '✓' : ''}</i>${l}</button>`; }).join('');
  }
  const close = () => { if (menu.matches(':popover-open')) menu.hidePopover(); };
  addEventListener('scroll', () => { if (Math.abs(scrollY - opened) > 24) close(); }, { passive: true }); addEventListener('resize', close);
  menu.addEventListener('keydown', (e) => {
    const all = [...menu.children]; const i = all.indexOf(document.activeElement); const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); all.at(to % all.length).focus(); }
  });

  // Tarikh sendiri, dengan jalan pintas untuk tempoh lepas yang biasa dicari.
  function quick() {
    const t = today(); const [y, m] = [+t.slice(0, 4), +t.slice(5, 7) - 1]; const mon = utc(t) - ((new Date(utc(t)).getUTCDay() + 6) % 7) * DAY;
    return [['Yesterday', iso(utc(t) - DAY), iso(utc(t) - DAY)], ['Last week', iso(mon - 7 * DAY), iso(mon - DAY)], ['Last month', iso(Date.UTC(y, m - 1, 1)), iso(Date.UTC(y, m, 0))], ['Last year', `${y - 1}-01-01`, `${y - 1}-12-31`]];
  }
  function ask() {
    const dialog = $('#dialog'); const t = today(); const now = of(card); const shown = (getState().cards?.[card] || getState().report); const [a, b] = now.includes('~') ? now.split('~') : card === 'ebay' ? [iso(utc(t) - 29 * DAY), t] : [shown.from, t]; const least = card === 'ebay' ? iso(utc(t) - 729 * DAY) : '';
    dialog.className = '';
    dialog.innerHTML = `<h2>Custom range</h2><p class="mute">${TITLE[card]}${least ? '. eBay keeps orders for two years.' : ''}</p><div class="chips">${quick().map(([l, x, y]) => `<button type="button" class="pill" data-span-range="${x}~${y}">${l}</button>`).join('')}</div>
      <form id="span-form"><div class="grid two"><label>From<input type="date" name="from" required max="${t}" ${least ? `min="${least}"` : ''} value="${a}"></label><label>To<input type="date" name="to" required max="${t}" ${least ? `min="${least}"` : ''} value="${b}"></label></div><div class="actions"><button class="primary">Show</button><button type="button" data-close>Cancel</button></div></form>`;
    $('#span-form').onsubmit = (e) => { e.preventDefault(); const f = e.target; const [x, y] = [f.from.value, f.to.value].sort(); dialog.close(); set(`${x}~${y}`); };
    dialog.showModal();
  }
  async function set(p) { const k = card; picked[k] = p; await changed(k); document.querySelector(`main [data-span="${k}"]`)?.focus({ preventScroll: true }); }

  function click(b) {
    const d = b.dataset;
    if (d.span) { card = d.span; if (!menu.matches(':popover-open')) { opened = scrollY; fill(); place(b); } }
    else if (d.spanTo) { close(); if (d.spanTo === 'own') ask(); else set(d.spanTo); }
    else if (d.spanRange) { $('#dialog').close(); set(d.spanRange); }
    else return false;
    return true;
  }
  return {
    of, pick, click, low: (k) => nameOf(of(k)).toLowerCase(), rep: (k) => getState().cards?.[k] || getState().report, query: () => `period=${of('page')}&money=${of('money')}&profit=${of('profit')}`,
    page: (p) => { Object.assign(picked, { page: p, money: null, profit: null, ebay: p }); }, // butang di atas halaman mengubah semua kad
    all: () => ({ ...picked }), put: (o) => { Object.assign(picked, o); }, onChange: (fn) => { changed = fn; },
  };
}
