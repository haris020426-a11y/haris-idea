import * as backend from './backend.js';
import { createTrack } from './track.js';
import { BOX, createProducts } from './product.js';
import { createSold } from './sold.js';
import { createBooks } from './books.js';
import { createGuide } from './guide.js';
import { createReports } from './reports.js';
import { createSpans } from './span.js';
import { remember } from './ui.js';
import { createThemes, THEMES } from './themes.js';
import { createAgentPage } from './agent.js';
import { createLowPage } from './low.js';
import { createPeople } from './people.js';
import { createSecurity } from './security.js';
import { DESK_MENU, createDeskPages } from './desk.js';

const $ = (s) => document.querySelector(s);
const main = $('#main');
const dialog = $('#dialog');
let state = null;
let tab = 'papan';
let setup = null; // polisi dan lokasi eBay yang dah dimuat
let tested = null; // keputusan uji key eBay
let landed = null; // alamat selepas log masuk eBay
let shared = ''; // teks yang dikongsi dari app Shopee

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n, cur) => (n === null || n === undefined ? '–' : (cur === 'USD' ? 'US$' : 'RM') + Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const PLATFORM = { ebay: 'eBay', shopee: 'Shopee' };
const MENU = [
  ['papan', 'Dashboard', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', 'Home'],
  'Sell',
  ['barang', 'Price check', 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5', 'Check'],
  ['laku', 'Best sellers', 'M4 17l5-5 4 4 7-8M15 8h5v5', 'Sold'],
  ['ai', 'Daily AI', 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z', 'AI'],
  ['lulus', 'Approvals', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5', 'Approve'],
  ['rendah', 'Below target', 'M19 5L5 19M7.5 5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM16.5 14a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', 'Target'],
  'eBay',
  ...DESK_MENU,
  'Track',
  ['stok', 'Products and stock', 'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10', 'Stock'],
  ['duit', 'Money', 'M3 7h18v12H3zM3 11h18M7 15h4'],
  ['resit', 'Receipts', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'],
  ['dokumen', 'Documents', 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6'],
  'Team',
  ['laporan', 'Team report research', 'M5 3h10l4 4v14H5zM9 17v-4M12 17V9M15 17v-2', 'Reports'],
  'Account',
  ['panduan', 'Seller guide', 'M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4zM9 9h6M9 13h6', 'Guide'],
  ['tema', 'Themes', 'M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-1.4-1-1.6-1-2.7 0-.9.7-1.4 1.6-1.4H17a4 4 0 0 0 4-4c0-4.5-4-8-9-8zM7.5 12h.01M9.5 8h.01M14 7.5h.01M17 10.5h.01'],
  ['tetapan', 'Settings', 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4'],
];

async function api(method, path, body) {
  flying(1);
  try { return await backend.call(method, path, body); } catch (e) {
    if (e.status === 401 && path !== '/login') { login(e.message); throw Object.assign(new Error(e.message), { quiet: true }); /* skrin log masuk dah menerangkannya */ }
    throw e;
  } finally { flying(-1); }
}
// Garis nipis di atas skrin, hanya bila sesuatu ambil masa lebih 0.3 saat.
let inFlight = 0; let slow = 0;
function flying(n) { inFlight += n; if (inFlight && !slow) slow = setTimeout(() => document.body.classList.add('busy'), 300); if (!inFlight) { clearTimeout(slow); slow = 0; document.body.classList.remove('busy'); } }
// Bar atas: tajuk halaman, jam Malaysia dan butang halaman tu.
function head(title, tools = '') { $('#title').textContent = title; $('#tools').innerHTML = tools; }
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
function tick() { const p = Object.fromEntries(clock.formatToParts(new Date()).map((x) => [x.type, x.value])); $('#clock').innerHTML = `<span>${p.weekday} ${p.day} ${p.month}</span><b>${p.hour}:${p.minute}:${p.second}</b> MYT`; }
tick(); setInterval(tick, 1000);

let timer;
function toast(m) { const t = $('#toast'); if (t.matches(':popover-open')) t.hidePopover(); t.textContent = m; t.showPopover(); clearTimeout(timer); timer = setTimeout(() => t.hidePopover(), 6000); }
async function run(fn, btn) {
  if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
  try { await fn(); } catch (e) { if (!e.quiet) toast(e.message); } finally { if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); } }
}
// Jawapan lama yang lambat sampai tak boleh timpa yang baru.
let asked = 0; let applied = 0; let print = ''; let loadedAt = 0;
async function load() {
  const mine = ++asked; const next = await api('GET', `/state?${spans.query()}&open=${encodeURIComponent(products.wanted() || '')}`); if (mine < applied) return false;
  applied = mine; loadedAt = Date.now(); state = next; themes.follow(); const now = JSON.stringify(next); const same = now === print; print = now; state = next; return !same;
}
async function refresh() { await load(); render(); }
const typing = () => dialog.open || Boolean(document.activeElement?.matches('input, textarea, select'));
// Tukar halaman terus dari data yang dah ada, kemudian semak server di belakang. Lukis semula hanya kalau ada yang berubah.
async function quiet() { const was = tab + products.wanted(); if (await load() && (was !== tab + products.wanted() || !typing() || main.querySelector('.bones'))) render(); }
function visit() { if (!state) return run(refresh); render(); scrollTo(0, 0); run(quiet); }

// Setiap halaman ada alamat sendiri, supaya butang Back dan bookmark berfungsi.
const SLUG = { papan: '', barang: 'price-check', laku: 'best-sellers', ai: 'daily-ai', rendah: 'below-target', lulus: 'approvals', mesej: 'messages', order: 'orders', cpass: 'cpass', analitik: 'analytics', harga: 'price-monitor', iklan: 'marketing', bayaran: 'payouts', stok: 'stock', duit: 'money', resit: 'receipts', dokumen: 'documents', laporan: 'team-reports', panduan: 'seller-guide', tema: 'themes', tetapan: 'settings' };
let shownAt = null;
const route = () => { const id = tab === 'barang' && products.opened(); return SLUG[tab] + (id ? `/${id}` : ''); };
function read() { const [slug, id] = location.hash.slice(1).split('/'); const t = Object.keys(SLUG).find((k) => SLUG[k] === slug) || 'papan'; tab = t; products.show(t === 'barang' && /^[\w-]{1,40}$/.test(id || '') ? id : null); }
function sync() {
  const now = route(); if (now === shownAt) return; const first = shownAt === null; shownAt = now;
  main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); setTimeout(() => main.classList.remove('enter'), 480);
  if (backend.phone || location.hash.slice(1) === now) return;
  history[first ? 'replaceState' : 'pushState'](null, '', now ? `#${now}` : location.pathname);
}
addEventListener('popstate', () => { if (backend.phone || !state || setupCode() || document.body.classList.contains('locked')) return; if (dialog.open) dialog.close(); read(); shownAt = route(); render(); run(quiet); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && state && Date.now() - loadedAt > 6e4 && !typing() && !document.body.classList.contains('locked')) run(quiet); });

const BRAND = '<div class="brand"><svg class="crest" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.5"/><circle cx="24" cy="24" r="19.5" class="fine"/><path d="M24 11.5v22M17.5 35.5h13M20 33.5h8M12.5 16.5h23M24 11.5a1.6 1.6 0 1 0 0-.01M13.5 16.5l-3.6 9.5h7.2zM34.5 16.5l-3.6 9.5h7.2zM9.9 26a3.6 3 0 0 0 7.2 0M30.9 26a3.6 3 0 0 0 7.2 0"/></svg><div><strong>Price Compare</strong><small>Buy well. Sell well.</small></div></div>';
const EBAY = DESK_MENU.map((m) => m[0]);
const HIDE = ['panduan', 'tema', 'laporan', 'ai', 'rendah', ...EBAY]; // di phone, halaman ni dibuka dari Dashboard atau Settings
const BOOKS = ['resit', 'dokumen']; // di phone, dua halaman ni dibuka dari Money
const setupCode = () => (backend.phone ? '' : /^#setup=([\w-]+)$/.exec(location.hash)?.[1] || '');
// Link sekali guna: pemilik cipta kata laluan sendiri.
function createPassword(code) {
  document.body.classList.add('locked'); $('#mode').hidden = true;
  main.innerHTML = `<section class="login">${BRAND}<h2>Create your password</h2><p class="mute">Only someone with this password can open your records. Use at least 12 characters, and save it somewhere safe.</p><form id="create" class="stack"><input type="text" name="username" value="Price Compare" autocomplete="username" hidden><label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="200" required></label><label>Type it again<input type="password" name="again" autocomplete="new-password" required></label><label class="check"><input type="checkbox" id="see"> Show password</label><div class="actions"><button class="primary">Create password</button></div></form></section>`;
  const f = $('#create');
  $('#see').onchange = (e) => { for (const n of ['password', 'again']) f[n].type = e.target.checked ? 'text' : 'password'; };
  f.onsubmit = (e) => { e.preventDefault(); run(async () => {
    if (f.password.value !== f.again.value) throw new Error('The two passwords don\'t match.');
    try { await api('POST', '/setup', { code, password: f.password.value }); } catch (x) { if (x.status === 410) { history.replaceState(null, '', '/'); login(x.message); } throw x; }
    history.replaceState(null, '', '/'); const other = Boolean(state); await refresh(); remember('user', state.me?.user || ''); if (other) return location.reload(); /* akaun lain pernah dibuka di tab ni */ toast(state.me ? `Password created. Your username is ${state.me.user}. Next, connect your eBay account in Settings.` : 'Password created. Use it to log in on your other devices.');
  }, e.submitter); };
}
addEventListener('hashchange', () => { if (setupCode()) createPassword(setupCode()); });

const lastUser = () => { try { return localStorage.getItem('pc.user') || ''; } catch { return ''; } };
function login(why = '') {
  document.body.classList.add('locked'); $('#mode').hidden = true;
  main.innerHTML = `<section class="login">${BRAND}<h2>Log in</h2>${/setup link/.test(why) ? `<p class="note">${esc(why)}</p>` : ''}<form id="login" class="stack"><label>Username<input name="user" value="${esc(lastUser())}" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20"><small>Leave this empty if you own this site.</small></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label><label id="otp" hidden>Code from your authenticator app<input name="code" inputmode="numeric" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="20"></label><p class="mute" id="lost" hidden>Lost your phone? <button type="button" class="link">Use a recovery code</button></p><div class="actions"><button class="primary">Log in</button></div></form></section>`;
  $('#lost button').onclick = () => { const c = $('#otp input'); c.inputMode = 'text'; c.value = ''; $('#lost').textContent = 'Type one of the recovery codes you saved. Each works once.'; c.focus(); };
  $('#login').onsubmit = (e) => { e.preventDefault(); const f = e.target; run(async () => { const user = f.user.value.trim(); try { await api('POST', '/login', { user, password: f.password.value, code: f.code.value }); } catch (x) { if (x.step !== 'code') throw x; const again = Boolean(f.code.value); $('#otp').hidden = $('#lost').hidden = false; f.code.value = ''; f.code.focus(); if (again) throw x; return; } remember('user', user); if (state && !landed && !shared) return location.reload(); await refresh(); await land(); }); };
}

function render() {
  const pending = state.items.filter((i) => i.status === 'pending').length;
  document.body.classList.remove('locked');
  const menu = MENU.map((m) => (typeof m === 'string' ? (backend.phone && ['Team', 'eBay'].includes(m) ? '' : `<span class="group">${m}</span>`) : backend.phone && ['tema', 'ai', 'rendah', 'lulus', 'laku', 'resit', 'dokumen', 'laporan', ...EBAY].includes(m[0]) ? '' : `<button data-tab="${m[0]}" class="${BOOKS.includes(m[0]) || HIDE.includes(m[0]) ? 'far' : m[0] === 'duit' && BOOKS.includes(tab) ? 'near' : ''}" ${m[0] === tab ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${m[2]}"/></svg><span class="full">${m[1]}</span><span class="brief">${m[3] || m[1]}</span>${m[0] === 'lulus' && pending ? `<i>${pending}</i>` : desk.badge(m[0])}</button>`)).join('');
  if (menu !== drawn) { const at = document.activeElement?.closest('#nav button')?.dataset.tab; $('#nav').innerHTML = drawn = menu; if (at) $(`#nav [data-tab="${at}"]`)?.focus(); }
  $('#hello').hidden = !state.hello; $('#hello b').textContent = state.hello || '';
  const mode = $('#mode');
  mode.hidden = false;
  $('#badge').hidden = backend.phone; $('#badge').className = state.live ? 'live' : ''; $('#badge').textContent = state.live ? 'Live' : 'Simulation';
  if (backend.phone) { mode.hidden = state.saves; mode.textContent = 'Nothing you enter here will be saved. Open this page while signed in to Claude.'; }
  else mode.textContent = (state.live ? 'Live mode: approved products go straight onto the platform.' : 'Simulation mode: approving won\'t publish anything.') + (state.live || state.ebay.connected ? '' : ' Connect eBay in Settings when you are ready to sell.');
  (track.views[tab] || products.views[tab] || sold.views[tab] || books.views[tab] || guide.views[tab] || reports.views[tab] || themes.views[tab] || agent.views[tab] || low.views[tab] || desk.views[tab] || settings)();
  sync();
}
let drawn = '';

const field = (label, name, value, attrs = '', hint = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const NUM = 'type="number" step="any" min="0" inputmode="decimal"';

const KEY = { EBAY_CLIENT_ID: 'App ID (Client ID)', EBAY_CLIENT_SECRET: 'Cert ID (Client Secret)', EBAY_RUNAME: 'RuName (eBay Redirect URL name)', SHOPEE_AFFILIATE_ID: 'Affiliate App ID', SHOPEE_AFFILIATE_SECRET: 'Affiliate Secret', ANTHROPIC_API_KEY: 'Claude API key', GEMINI_API_KEY: 'Gemini API key' };
const site = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`;
const keyForm = (group, names) => `<form data-keys="${group}" class="grid">${names.map((k) => `<label>${KEY[k]}<input name="${k}" type="password" autocomplete="off" placeholder="${state.keys[k] ? 'Saved. Paste to replace.' : ''}"></label>`).join('')}<div class="actions wide"><button>Save keys</button>${names.some((k) => state.keys[k]) ? `<button type="button" class="danger" data-forget="${group}">Remove keys</button>` : ''}</div></form>`;
const copyRow = (label, value) => `<div class="line"><span><small>${label}</small><code>${esc(value)}</code></span><button type="button" data-clip="${esc(value)}">Copy</button></div>`;
const finish = (k) => `<div class="actions"><button data-connect="${k}">Log in to ${PLATFORM[k]}</button>${k === 'ebay' ? '<button class="link" data-connect="ebay" data-basic>Log in for listings only</button>' : ''}</div>${k === 'ebay' && state.ebay.notice ? '<details><summary>Didn\'t come back here after logging in?</summary>' : ''}<form data-finish="${k}" class="search"><input name="url" required autocomplete="off" aria-label="Address after logging in" placeholder="Paste the full address you land on after logging in"><button>Connect</button></form>${k === 'ebay' && state.ebay.notice ? '</details>' : ''}`;
// Kembali dari eBay: sambung terus, tanpa perlu salin alamat.
async function land() {
  if (shared) { const t = shared; shared = ''; tab = 'barang'; products.close(); render(); await products.incoming(t); return; }
  if (!landed) return;
  const url = landed; landed = null; tab = 'tetapan';
  try { await api('POST', '/connect/ebay', { url }); toast(Object.values(state.settings.ebay || {}).filter(Boolean).length >= 4 ? 'eBay account connected.' : 'eBay account connected. Now choose your policies.'); } catch (e) { toast(e.message); }
  await refresh();
}

function ebaySetup() {
  const e = state.ebay; const s = state.settings.ebay;
  const step = (n, title, done, body) => `<li class="${done ? 'done' : ''}"><span class="num" aria-hidden="true">${done ? '✓' : n}</span><div><h4>${title}</h4>${body}</div></li>`;
  const names = { payment: 'Payment policy', returns: 'Return policy', fulfillment: 'Shipping policy', location: 'Ship-from location' };
  const ready = Object.keys(names).every((k) => s[k]);
  const policies = !e.connected ? '<p class="mute">Available after you connect.</p>' : setup ? `<form id="policies" class="grid">${Object.entries(names).map(([k, l]) => `<label>${l}<select name="${k}"><option value="">${setup[k].length ? 'Choose' : 'None found on eBay'}</option>${setup[k].map((x) => `<option value="${esc(x.id)}" ${x.id === s[k] ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`).join('')}<div class="actions wide"><button>Save choices</button></div></form>
    ${['payment', 'returns', 'fulfillment'].some((k) => !setup[k].length) ? `<p class="hint">Create the missing policies in ${site('https://www.ebay.com/bp/manage', 'eBay business policies')}, then load again.</p>` : ''}
    ${setup.location.length ? '' : '<form id="location" class="grid"><p class="wide">Your account has no ship-from location yet. Add one in Malaysia:</p><label>City<input name="city" required></label><label>State<input name="state" required></label><label>Postcode<input name="postcode" required inputmode="numeric" pattern="[0-9]{5}"></label><div class="actions wide"><button>Add location to eBay</button></div></form>'}` : `<p class="mute">${ready ? 'Saved.' : 'Choose how buyers pay, return and receive items.'}</p><div class="actions"><button data-setup>${ready ? 'Change' : 'Load from eBay'}</button></div>`;
  const mine = !state.me; const n = mine ? (e.notice ? 1 : 0) : -1; const keysPage = site('https://developer.ebay.com/my/keys', 'eBay Developers');
  const result = !tested ? '' : tested.search ? '<p class="good">✓ Keys work. Automatic price checks are on.</p>' : tested.ok ? `<p class="hint">Your keys work, but price search didn\'t (${esc(tested.reason)}). eBay may need to approve your app for price search first. Listing and orders can still be connected, and you can add eBay prices yourself.</p>` : `<p class="hint">eBay refused these keys (${esc(tested.reason)}). ${tested.why ? esc(tested.why) : `Both look like Production keys, so check that the keyset isn\'t marked as disabled on eBay${n ? '. If it is, finish step 1 there' : ''}. If it is active, copy both keys again.`}</p>`;
  return `<section><h3>Connect eBay</h3><p class="mute">Turns on automatic eBay prices, listing after you approve, and eBay orders in Stock and Money.</p><ol class="setup">
    ${n > 0 ? step(1, 'Unlock your Production keys', e.hasKeys, `<p class="mute">Create a Production keyset at ${keysPage}. eBay keeps it disabled until you set up account deletion notices. Press Notifications next to the App ID, choose Marketplace Account Deletion, enter your email and paste these two:</p>${copyRow('Notification endpoint', e.notice.url)}${copyRow('Verification token', e.notice.token)}`) : ''}
    ${!mine ? '' : step(n + 1, 'Add your eBay keys', e.hasKeys, `<p class="mute">Paste the App ID and Cert ID from ${keysPage}. For the RuName, press User Tokens next to the App ID, then Get a Token from eBay via Your Application.</p>${n ? copyRow('Your auth accepted URL', location.origin + '/') : ''}${keyForm('ebay', ['EBAY_CLIENT_ID', 'EBAY_CLIENT_SECRET', 'EBAY_RUNAME'])}${e.hasKeys ? `${result}<div class="actions"><button data-test>Test keys</button></div>` : ''}`)}
    ${step(n + 2, 'Connect your seller account', e.connected, e.canConnect ? (e.connected ? `<p class="good">Connected.</p>${e.extra ? '' : '<p class="hint">Log in once more to turn on buyer messages, tracking, analytics, ads and payouts. If eBay shows an error about access, use "Log in for listings only".</p>'}` : '') + (mine ? '' : '<p class="mute">Log in with your own eBay seller account. eBay asks you to sign in, and this site never sees your eBay password.</p>') + finish('ebay') : `<p class="mute">${mine ? 'Add all three keys first.' : 'The owner of this site hasn\'t finished setting up eBay yet.'}</p>`)}
    ${step(n + 3, 'Choose policies and location', ready, policies)}
    ${step(n + 4, 'Turn on live publishing', state.live, `<p class="mute">${state.live ? 'On. Listings go to your store after you approve each one.' : 'Off. Approving only runs a simulation.'}</p><div class="actions"><button data-live="${state.live ? 'off' : 'on'}" ${state.liveFixed ? 'disabled' : ''}>${state.live ? 'Turn off' : 'Turn on'}</button></div>`)}</ol></section>`;
}

function settings() {
  const s = state.settings; const sh = state.shopee;
  head('Settings');
  main.innerHTML = `<section class="bar"><div><h3>Seller guide</h3><p class="mute">Setup steps, what to do for each order, and how to stay within eBay's rules.</p></div><button data-tab="panduan">Open guide</button></section>${backend.phone ? '' : `<section class="bar"><div><h3>Themes</h3><p class="mute">You are using ${themes.name()}. There are ${THEMES.length} looks to choose from, light and dark.</p></div><button data-tab="tema">Choose a theme</button></section>`}${people.section()}${backend.phone ? '' : security.section()}${backend.phone ? '' : `<section class="bar"><div><h3>Daily AI</h3><p class="mute">${state.agent.on ? 'On. ' : ''}Finds products every day, sets the price and prepares listings for you to approve.</p></div><button data-tab="ai">Open</button></section><section class="bar"><div><h3>Team report research</h3><p class="mute">Reports from your AI staff, and the key they use to send them.</p></div><button data-tab="laporan">Open reports</button></section>${ebaySetup()}
    ${state.me ? '' : `<section><h3>Automatic Shopee prices (optional)</h3><p class="mute">Shopee only offers price search through its ${site('https://affiliate.shopee.com.my', 'affiliate programme')}. With an affiliate account and Open API access, paste the keys here. Without them, open Shopee from the product page and type the price.</p>${keyForm('affiliate', ['SHOPEE_AFFILIATE_ID', 'SHOPEE_AFFILIATE_SECRET'])}</section>`}
    <section><h3>Read receipts with Claude</h3><p class="mute">Create an API key in the ${site('https://platform.claude.com/settings/keys', 'Claude Console')} and paste it here. This is a paid account of its own, billed by use. Each receipt photo you scan is sent to Anthropic, the company behind Claude, to be read. Nothing is saved until you check it.</p>${keyForm('claude', ['ANTHROPIC_API_KEY'])}</section>
    <section id="ai-photos"><h3>Edit photos with AI</h3><p class="mute">Uses Google's Nano Banana image model. Create an API key in ${site('https://aistudio.google.com/apikey', 'Google AI Studio')}, turn on billing there, and paste the key here. It costs about US$${state.photos.costUsd.toFixed(2)} a photo, paid to Google, up to ${state.photos.daily} photos a day. Photos you edit are sent to Google. Edited photos carry Google's invisible AI mark.</p>${state.photos.hasKey ? `<p>${state.photos.month} photo${state.photos.month === 1 ? '' : 's'} edited this month, about US$${(state.photos.month * state.photos.costUsd).toFixed(2)}.</p>` : ''}${keyForm('gemini', ['GEMINI_API_KEY'])}</section>
    <section><h3>Business details</h3><p class="mute">${state.business.name ? `Documents are made out by <strong>${esc(state.business.name)}</strong>.` : 'Shown at the top of your invoices, payslips and other documents.'}</p><div class="actions"><button data-business>${state.business.name ? 'Edit details' : 'Add business details'}</button></div></section>`}
    <form id="set"><section><h3>Margin and exchange rate</h3><div class="bar"><p class="mute">General price target: ${s.goalKind ? `${s.goalKind === 'roi' ? 'ROI' : 'margin'} ${s.goalPct}%` : 'auto, from the margins below'}</p><button type="button" data-goal>Change</button></div><div class="grid">
    ${field('Minimum margin (%)', 'marginMin', s.marginMin, NUM)}${field('Maximum margin (%)', 'marginMax', s.marginMax, NUM)}${field('Minimum profit per sale (RM)', 'minProfitRm', s.minProfitRm, NUM, 'On top of the margin. For example 100. 0 = margin only')}
    ${field('Low stock alert (units)', 'lowStock', s.lowStock, NUM, 'Warn me at or below this')}${field('US$1 = RM', 'usdMyr', s.usdMyr, NUM, s.usdMyrDate ? `Rate from ${esc(s.usdMyrDate)}` : 'Entered manually')}</div>
    ${backend.phone ? '' : '<div class="actions"><button type="button" data-rate>Get latest rate</button></div>'}</section>
    <section><h3>Platform fees</h3><p class="note">The default fees are estimates. Replace them with the actual fees on your account, because they directly change the profit shown.</p><div class="grid">
    ${field('eBay fee (%)', 'ebayFeePct', s.ebayFeePct, NUM)}${field('USD to RM conversion cost (%)', 'ebayFxPct', s.ebayFxPct, NUM)}${field('eBay fixed fee (US$)', 'ebayFixedUsd', s.ebayFixedUsd, NUM)}${field('Promoted Listings (%)', 'promoPct', s.promoPct, NUM, 'The ad rate you set on eBay, often around 5. 0 = no ads')}
    ${field('Shopee fee (%)', 'shopeeFeePct', s.shopeeFeePct, NUM)}${field('Shopee fixed fee (RM)', 'shopeeFixedRm', s.shopeeFixedRm, NUM)}</div></section>
    <section><h3>Shipping and US duty</h3><p class="mute">Shipping follows the Orange Connex rates for eBay SpeedPAK via Quantium, Malaysia to the US, checked ${esc(state.rates.checked)}. Confirm the current price on the ${site(state.rates.link, 'official calculator')}.</p><div class="grid">
    ${field('Add to SpeedPAK rates (%)', 'shipExtraPct', s.shipExtraPct, NUM, 'For a price rise or peak season. 0 = as published')}${field('Extra per parcel (RM)', 'shipFlatRm', s.shipFlatRm, NUM, 'If Quote in CPaSS costs more than the app shows, enter the difference. Some sellers see about RM5')}${field('Shopee delivery in Malaysia (RM)', 'shopeePostRm', s.shopeePostRm, NUM, 'Added once to each item priced from Shopee')}${field('US import duty (%)', 'usDutyPct', s.usDutyPct ?? '', NUM, 'Orange Connex charges you duty based on where the item was made. Copy the rate from your SpeedPAK Seller Portal. The app adds their 4.5% processing fee.')}</div></section>
    <section><h3>Text added to every listing</h3><label>For example where it ships from and your handling time<textarea name="listingNote" maxlength="1500">${esc(s.listingNote)}</textarea></label><p class="mute">Don't put a phone number, email, WhatsApp or website here. eBay doesn't allow it.</p><div class="actions"><button type="button" data-note>Fill in a suggested text</button></div></section>
    <div class="actions"><button class="primary">Save settings</button></div></form>
    ${backend.phone || state.me ? '' : `<section class="after"><h3>Shopee seller account</h3><p>${sh.connected ? '<span class="good">Connected.</span>' : sh.canConnect ? 'Keys found, account not connected yet.' : 'Only needed if you also publish to Shopee. Follow PANDUAN.md to add the keys.'}</p>${sh.canConnect ? finish('shopee') : ''}</section>`}
    ${!backend.phone && state.canChangePassword ? '<section><h3>Change password</h3><p class="mute">Use at least 12 characters. Your other devices will need to log in again with the new password.</p><form id="pass" class="stack"><input type="text" name="username" value="Price Compare" autocomplete="username" hidden><label>Current password<input type="password" name="current" autocomplete="current-password" required></label><label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="200" required></label><label>Type the new password again<input type="password" name="again" autocomplete="new-password" required></label><div class="actions"><button>Change password</button></div></form></section>' : ''}`;
  const send = (f, fn) => { f.onsubmit = (e) => { e.preventDefault(); run(() => fn(Object.fromEntries(new FormData(f))), e.submitter); }; };
  const saved = async (path, body, msg) => { await api('POST', path, body); await refresh(); toast(msg); };
  send($('#set'), (v) => saved('/settings', v, 'Settings saved.'));
  document.querySelectorAll('[data-keys]').forEach((f) => send(f, async (v) => { tested = null; await saved(`/keys/${f.dataset.keys}`, v, 'Keys saved.'); if (f.dataset.keys === 'ebay' && state.ebay.hasKeys) { tested = await api('POST', '/ebay/check'); render(); } if (f.dataset.keys === 'claude') { await api('POST', '/claude/check'); toast('Your Claude key works. You can scan receipts now.'); } if (f.dataset.keys === 'gemini') { await api('POST', '/gemini/check'); toast('Google accepted your key. You can edit photos with AI now.'); } }));
  document.querySelectorAll('[data-finish]').forEach((f) => send(f, (v) => saved(`/connect/${f.dataset.finish}`, v, 'Account connected.')));
  people.bind(); security.bind();
  if ($('#pass')) send($('#pass'), async (v) => {
    if (v.password !== v.again) throw new Error('The two new passwords don\'t match.');
    await api('POST', '/password', { current: v.current, password: v.password }); $('#pass').reset(); toast('Password changed. Use the new one on your other devices.');
  });
  if ($('#policies')) send($('#policies'), async (v) => { await api('POST', '/ebay/setup', v); setup = null; await refresh(); toast('Choices saved.'); });
  if ($('#location')) send($('#location'), async (v) => { await api('POST', '/ebay/location', v); setup = await api('GET', '/ebay/setup'); await refresh(); toast('Location added.'); });
}

function confirmBox(title, text, yes, fn) {
  dialog.className = '';
  dialog.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button class="primary" id="yes">${esc(yes)}</button><button id="no">Cancel</button></div>`;
  $('#no').onclick = () => dialog.close();
  $('#yes').onclick = (e) => run(async () => { try { await fn(); } finally { dialog.close(); await refresh(); } }, e.currentTarget);
  dialog.showModal();
}

const people = createPeople({ $, esc, api, run, refresh, toast, confirmBox, getState: () => state });
const security = createSecurity({ $, esc, api, run, refresh, toast, confirmBox, getState: () => state });
const spans = createSpans({ $, esc, getState: () => state, today: () => new Date(Date.now() + 288e5).toISOString().slice(0, 10) });
const desk = createDeskPages({ spans, $, head, esc, money, api, run, refresh, toast, confirmBox, getState: () => state, BOX, now: () => tab });
desk.onBadges(() => { for (const k of EBAY) { const b = $(`#nav [data-tab="${k}"]`); if (!b) continue; b.querySelector('i')?.remove(); b.insertAdjacentHTML('beforeend', desk.badge(k)); } });
const books = createBooks({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState: () => state, go: (t) => { tab = t; }, visit });
const track = createTrack({ spans, $, head, esc, money, api, run, refresh, toast, confirmBox, getState: () => state, books, desk });
const products = createProducts({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState: () => state, go: (t) => { tab = t; }, visit });
const agent = createAgentPage({ $, head, esc, money, api, run, refresh, toast, getState: () => state, BOX });
const low = createLowPage({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState: () => state, BOX });
const reports = createReports({ $, head, api, run, refresh, toast, confirmBox, getState: () => state });
const themes = createThemes({ $, head, esc, api, run, toast, getState: () => state });
const guide = createGuide({ $, head, esc, api, run, refresh, getState: () => state });
const sold = createSold({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState: () => state, go: (t) => { tab = t; }, open: (id) => products.show(id), BOX });

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (spans.click(b) || people.click(b) || security.click(b) || desk.click(b) || low.click(b) || agent.click(b) || reports.click(b) || guide.click(b) || books.click(b) || track.click(b) || sold.click(b) || products.click(b)) return;
  const d = b.dataset;
  if (d.period) { spans.page(d.period); for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b); run(refresh); }
  else if (d.tab) { tab = d.tab; reports.leave(); desk.leave(); if (tab === 'laku') sold.reload(); if (tab === 'resit') books.changed(); products.close(); visit(); }
  else if ('export' in d) run(backend.exportCsv, b);
  else if ('rate' in d) run(async () => { await api('POST', '/rate'); await refresh(); toast('Rate updated.'); }, b);
  else if ('setup' in d) run(async () => { setup = await api('GET', '/ebay/setup'); render(); }, b);
  else if (d.forget) confirmBox('Remove these keys?', d.forget === 'ebay' ? 'eBay will be disconnected and live publishing turned off.' : d.forget === 'claude' ? 'You can still upload receipts, but you\'ll type the details yourself.' : d.forget === 'gemini' ? 'AI photo editing will stop. Photos you already edited stay.' : 'Automatic Shopee search will stop.', 'Remove keys', async () => { await api('DELETE', `/keys/${d.forget}`); setup = tested = null; });
  else if (d.live === 'on') confirmBox('Turn on live publishing?', 'From now on, approving a listing puts it on your real store. Each listing still waits for your approval.', 'Turn on', () => api('POST', '/live', { on: true }));
  else if (d.live === 'off') run(async () => { await api('POST', '/live', { on: false }); await refresh(); }, b);
  else if ('note' in d) { const n = $('[name=listingNote]'); if (n.value.trim()) toast('There is already text here. Clear it first if you want the suggestion.'); else { n.value = 'Ships from Malaysia with tracking.\nPlease check the photos, size and details before you buy. If you have a question, send me a message on eBay and I will reply within one business day.'; toast('Check the text, then press Save settings.'); } }
  else if ('test' in d) run(async () => { tested = await api('POST', '/ebay/check'); render(); }, b);
  else if (d.clip) run(async () => { try { await navigator.clipboard.writeText(d.clip); } catch { throw new Error('Couldn\'t copy. Select the text and copy it yourself.'); } toast('Copied.'); });
  else if (d.connect === 'ebay' && state.ebay.notice) run(async () => { location.assign((await api('GET', `/connect/ebay${'basic' in d ? '?basic=1' : ''}`)).url); }, b);
  else if (d.connect) { const w = open('', '_blank'); if (w) w.opener = null; run(async () => { try { const { url } = await api('GET', `/connect/${d.connect}${'basic' in d ? '?basic=1' : ''}`); if (w) w.location = url; else location = url; } catch (x) { w?.close(); throw x; } }, b); }
});

// Tempoh satu kad berubah: eBay dibaca berasingan, yang lain datang bersama data halaman.
spans.onChange((k) => (k === 'ebay' ? desk.pickSales() : run(refresh)));

// Gambar yang tak dapat dibuka diganti dengan kotak.
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.outerHTML = BOX; }, true);

if (!backend.phone && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// Peranti lain ubah data: lukis semula, kecuali kau tengah menaip atau ada tetingkap terbuka.
const changed = (msg) => { if (msg) toast(msg); else if (!typing()) run(refresh); };
const boot = (was) => run(async () => {
  if (setupCode()) return createPassword(setupCode());
  const back = new URLSearchParams(backend.phone ? '' : location.search);
  if (back.has('state') && (back.has('code') || back.has('error'))) { landed = location.href; history.replaceState(null, '', '/'); }
  shared = [...new Set(['share_title', 'share_text', 'share_url'].map((k) => back.get(k)).filter(Boolean))].join(' ');
  if (shared) history.replaceState(null, '', '/');
  if (was?.tab) { tab = was.tab; spans.put(was.spans); products.show(was.open); }
  if (!was?.tab && !backend.phone && !landed && !shared) read();
  try { await backend.start(changed); } catch (e) { main.textContent = e.message; return; }
  await refresh(); await land();
  if (was?.q && $('#q')) $('#q').value = was.q;
});
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ tab, spans: spans.all(), open: products.opened(), q: $('#q')?.value || '' }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
