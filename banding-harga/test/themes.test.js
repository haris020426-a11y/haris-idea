import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LOOKS } from '../lib/core.js';
import { known, THEMES } from '../public/themes.js';
import { createApp } from '../server.js';

const read = (f) => fs.readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'); const base = read('style.css'); const extra = read('themes.css');
const vars = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const first = vars(/:root, \[data-theme\] \{([\s\S]*?)\n\* \{/.exec(base)[1]);
const own = Object.fromEntries([...extra.matchAll(/^\[data-theme="(\w+)"\] \{([\s\S]*?)\}\n/gm)].map((m) => [m[1], vars(m[2])]));

test('tema: dua belas nama yang sama di skrin, CSS dan server', () => {
  assert.equal(THEMES.length, 12); assert.deepEqual(THEMES.map((t) => t.id), LOOKS); assert.equal(new Set(THEMES.map((t) => t.name)).size, 12);
  assert.deepEqual(Object.keys(own).toSorted(), LOOKS.filter((x) => x !== 'stardust').toSorted());
  for (const [id, v] of Object.entries(own)) for (const k of Object.keys(v)) assert.ok(k in first, `${id}: --${k} tak wujud dalam style.css`);
  assert.equal(known('nebula'), 'nebula'); for (const x of [undefined, null, '', 'NEBULA', '<b>']) assert.equal(known(x), 'stardust');
});

test('tema: semua pemboleh ubah ada nilai, dan fail gambar tema ada di server sendiri', () => {
  for (const css of [base, extra]) for (const [, k] of css.matchAll(/var\(--([\w-]+)\)/g)) assert.ok(k in first, `--${k}`);
  for (const [, f] of (base + extra).matchAll(/url\(([^)]+)\)/g)) { assert.match(f, /^[\w-]+\.(svg|png)$/); assert.ok(fs.existsSync(new URL(`../public/${f}`, import.meta.url)), f); }
  for (const f of ['planet.svg', 'batik.svg', 'rebung.svg', 'satin.svg']) assert.doesNotMatch(read(f), /<script|style=|on\w+=|href=/i);
});

// Kontras minimum WCAG AA. Warna lut sinar dicampur dengan latar halaman dulu.
test('tema: teks, butang dan carta cukup jelas dalam setiap tema', () => {
  const hex = (h) => { h = h.slice(1); if (h.length < 5) h = [...h].map((c) => c + c).join(''); return [0, 2, 4, 6].map((i) => (h.slice(i, i + 2) ? parseInt(h.slice(i, i + 2), 16) : 255)); };
  const over = (a, b) => a.slice(0, 3).map((c, i) => (c * a[3]) / 255 + b[i] * (1 - a[3] / 255)); const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const WORDS = { ink: ['bg', 'panel', 'strip', 'field', 'chip', 'head', 'box'], hi: ['bg', 'panel'], mute: ['bg', 'panel', 'strip', 'head', 'chip'], link: ['bg', 'panel', 'strip'], good: ['bg', 'panel'], bad: ['bg', 'panel', 'chip'], warn: ['bg', 'panel', 'note'], hint: ['field'], seal: ['accent', 'accent-hi', 'ivory'], 'ok-ink': ['ok'], 'care-ink': ['care'], 'stop-ink': ['stop'] };
  const MARKS = { focus: ['bg', 'panel'], icon: ['panel'], in: ['panel', 'bg'], out: ['panel', 'bg'] };
  for (const { id } of THEMES) {
    const v = { ...first, ...own[id] }; const get = (k) => { let x = v[k]; while (/^var\(/.test(x)) x = v[/--([\w-]+)/.exec(x)[1]]; return hex(x); }; const solid = (k) => over(get(k), get('bg'));
    for (const [list, min] of [[WORDS, 4.5], [MARKS, 3]]) for (const [f, backs] of Object.entries(list)) for (const b of backs) { const r = ratio(over(get(f), solid(b)), solid(b)); assert.ok(r >= min, `${id}: ${f} atas ${b} hanya ${r.toFixed(2)}`); }
  }
  // Menu Kopitiam ada warna teks sendiri. Logam Burgundy bergradien, jadi teks disemak pada bahagian yang paling cerah.
  const menu = vars(/^html\[data-theme="kopitiam"\] :is\([^{]*\{([^}]*)\}/m.exec(extra)[1]); const metal = own.burgundy;
  for (const [name, f, b] of [...['ink', 'mute'].map((k) => ['kopitiam', menu[k], '#0f4a35']), ...['#4e1b29', '#561e2d', '#752c3f'].flatMap((b) => ['ink', 'mute'].map((k) => ['burgundy', metal[k], b])), ['burgundy', '#ffffff', '#8c3a50'], ['burgundy', metal.seal, '#e6a3b1'], ['pearl', '#ffffff', '#d70015'], ['pearl', '#1d1d1f', '#e8e8ed'], ['pearl', '#0066cc', '#fbfbfd']]) {
    assert.ok(extra.includes(b), `${name}: ${b} tak diguna lagi`); const r = ratio(hex(f), hex(b)); assert.ok(r >= 4.5, `${name}: ${f} atas ${b} hanya ${r.toFixed(2)}`);
  }
});

test('tema: disimpan ikut akaun, nama lain ditolak, dan rakan baru mula dengan yang asal', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); const PW = 'kata-laluan-pemilik';
  const app = createApp({ env: { APP_PASSWORD: PW }, dataDir: dir, hosted: true }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); });
  const raw = (m, p, b, cookie = '') => fetch(`http://127.0.0.1:${app.address().port}${p}`, { method: m, headers: { 'X-App': 'banding-harga', 'Content-Type': 'application/json', Cookie: cookie }, body: b && JSON.stringify(b) });
  const enter = async (p, b) => { const cookie = (await raw('POST', p, b)).headers.get('set-cookie').split(';')[0]; return async (m, q, x) => { const r = await raw(m, q, x, cookie); return { status: r.status, body: await r.json() }; }; };
  const owner = await enter('/api/login', { password: PW }); const theme = async (who) => (await who('GET', '/api/state')).body.settings.theme;
  assert.equal(await theme(owner), undefined); const before = (await owner('GET', '/api/state')).body.settings;
  assert.equal((await owner('POST', '/api/settings', { theme: 'nebula' })).status, 200); assert.deepEqual((await owner('GET', '/api/state')).body.settings, { ...before, theme: 'nebula' });
  for (const x of ['', 'x', null, 5, '../batik', ['pop']]) { const r = await owner('POST', '/api/settings', { theme: x }); assert.equal(r.status, 400, String(x)); } assert.equal(await theme(owner), 'nebula');
  await owner('POST', '/api/settings', { marginMin: 20 }); assert.equal(await theme(owner), 'nebula');
  const { code } = (await owner('POST', '/api/people', { name: 'Ali', user: 'ali' })).body; const ali = await enter('/api/setup', { code, password: 'kata-laluan-ali-1' });
  assert.equal(await theme(ali), undefined); await ali('POST', '/api/settings', { theme: 'kopitiam' }); assert.deepEqual([await theme(owner), await theme(ali)], ['nebula', 'kopitiam']);
  assert.equal((await raw('POST', '/api/settings', { theme: 'pop' })).status, 401);
  const svg = await raw('GET', '/batik.svg'); assert.equal(svg.headers.get('content-type'), 'image/svg+xml'); const page = await (await raw('GET', '/')).text(); assert.ok(page.indexOf('/themes.css') < page.indexOf('/theme.js') && page.indexOf('/theme.js') < page.indexOf('<body>'));
});
