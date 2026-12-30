// Tema: rupa ruang kerja ikut pilihan setiap akaun. Warna dan bentuk ada dalam themes.css. Senarai nama yang sama disemak di lib/core.js (LOOKS).
import { remember } from './ui.js';

export const THEMES = [
  { id: 'stardust', name: 'Stardust', kind: 'Dark', shape: 'left', menu: 'Side menu', about: 'The original. Navy, champagne and a quiet field of stars.' },
  { id: 'burgundy', name: 'Burgundy', kind: 'Dark', shape: 'float', menu: 'Floating menu', about: 'Satin burgundy metal on black, with a lens crest and lit edges.' },
  { id: 'pearl', name: 'Pearl', kind: 'Light', shape: 'left', menu: 'Side menu', about: 'White, frosted glass and big clear numbers, with room to breathe.' },
  { id: 'nebula', name: 'Nebula', kind: 'Dark', shape: 'float', menu: 'Floating menu', about: 'Deep space with a ringed planet and rounded floating panels.' },
  { id: 'clear', name: 'Clear', kind: 'Light', shape: 'left', menu: 'Text menu', about: 'White, no boxes, one blue. Only what you need to read.' },
  { id: 'midnight', name: 'Midnight', kind: 'Dark', shape: 'slim', menu: 'Slim menu', about: 'Pure black with a slim menu, so your work gets the width.' },
  { id: 'broadsheet', name: 'Broadsheet', kind: 'Light', shape: 'top', menu: 'Top menu', about: 'Set like a morning newspaper, with your business on the front page.' },
  { id: 'terminal', name: 'Terminal', kind: 'Dark', shape: 'left', menu: 'Text menu', about: 'Green phosphor and square frames, like an old trading screen.' },
  { id: 'batik', name: 'Batik', kind: 'Dark', shape: 'left', menu: 'Side menu', about: 'Wine-red cloth, hand-drawn flowers and a pucuk rebung border.' },
  { id: 'pop', name: 'Pop', kind: 'Light', shape: 'left', menu: 'Side menu', about: 'Loud colour blocks, thick outlines and hard shadows.' },
  { id: 'cotton', name: 'Cotton', kind: 'Light', shape: 'float', menu: 'Floating menu', about: 'Soft, puffy and cheerful, in raspberry and powder blue.' },
  { id: 'kopitiam', name: 'Kopitiam', kind: 'Light', shape: 'top', menu: 'Top menu', about: 'A green signboard over mint wall tiles and a checkered floor.' },
];
export const known = (id) => (THEMES.some((t) => t.id === id) ? id : THEMES[0].id);

// Tukar tema pada skrin ni dan ingat untuk halaman log masuk. Warna bar phone ikut sekali.
export function wear(id) {
  const root = document.documentElement; const next = known(id); if (root.dataset.theme !== next) root.dataset.theme = next;
  remember('theme', next); const bar = getComputedStyle(root).getPropertyValue('--bar').trim(); if (bar) document.querySelector('meta[name="theme-color"]').content = bar;
}
// Tukar dengan pudar yang lembut bila browser boleh dan peranti tak minta kurang gerakan.
function change(id) { const go = () => wear(id); if (document.startViewTransition && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(go); else go(); }

const BARS = [[34, 20], [52, 30], [44, 24], [70, 38], [60, 28], [88, 46]];
// Skrin kecil yang dilukis dengan warna, huruf dan bentuk tema tu sendiri.
const mini = (t) => `<span class="pv ${t.shape}" data-theme="${t.id}"><span class="pv-rail"><b></b>${'<i></i>'.repeat(5)}</span><span class="pv-page"><span class="pv-title">Dashboard</span><span class="pv-tiles">${[['Sales', 'RM4,820'], ['Profit', 'RM1,964'], ['ROI', '46%']].map(([a, b]) => `<span><small>${a}</small><b>${b}</b></span>`).join('')}</span><span class="pv-row"><span class="pv-box"><svg viewBox="0 0 132 52" preserveAspectRatio="none">${BARS.map(([a, b], i) => `<rect class="pv-in" x="${4 + i * 22}" y="${52 - a / 2}" width="8" height="${a / 2}"/><rect class="pv-out" x="${13 + i * 22}" y="${52 - b / 2}" width="8" height="${b / 2}"/>`).join('')}</svg></span><span class="pv-box"><i></i><i></i><em>Approve</em></span></span></span></span>`;

export function createThemes({ $, head, esc, api, run, toast, getState }) {
  const main = $('#main'); let picking = 0; let chosen = null;
  const now = () => known(chosen ?? getState()?.settings.theme);
  function view() {
    head('Themes');
    main.innerHTML = `<p class="lead">Pick the look you like working in. It changes straight away, only on your account, and follows you to your other devices. Every page and button stays the same.</p><div class="looks">${THEMES.map((t) => `<button class="look" data-look="${t.id}" aria-pressed="${t.id === now()}">${mini(t).replace('<span class="pv ', '<span aria-hidden="true" class="pv ')}<span class="look-text"><strong>${esc(t.name)}</strong><span class="tags"><span class="tag push" ${t.id === now() ? '' : 'hidden'}>In use</span><span class="tag quiet">${t.kind}</span><span class="tag quiet">${t.menu}</span></span><small>${esc(t.about)}</small></span></button>`).join('')}</div>`;
  }
  const mark = () => { for (const b of main.querySelectorAll('[data-look]')) { const on = b.dataset.look === now(); b.setAttribute('aria-pressed', on); b.querySelector('.push').hidden = !on; } };
  main.addEventListener('click', (e) => {
    const b = e.target.closest('[data-look]'); if (!b || b.dataset.look === now()) return; const id = b.dataset.look; const was = now(); const mine = ++picking;
    chosen = id; change(id); mark();
    run(async () => {
      try { await api('POST', '/settings', { theme: id }); if (mine === picking) { getState().settings.theme = id; chosen = null; } toast(`${THEMES.find((t) => t.id === id).name} is on.`); }
      catch (x) { if (mine === picking) { chosen = null; change(was); mark(); } throw x; }
    });
  });
  // Selepas data sampai: ikut pilihan akaun ni, kecuali pilihan baru sedang disimpan.
  return { views: { tema: view }, follow: () => { if (chosen === null) wear(now()); }, name: () => THEMES.find((t) => t.id === now()).name };
}
