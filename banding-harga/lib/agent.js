// AI harian: cari barang yang laku dari Malaysia, semak harga Shopee, kira untung, tetapkan harga dan sediakan draf.
// Ia tak pernah menghantar apa-apa untuk dipublish. Kelulusan tetap di tangan pemilik.
import { UserError, str } from './core.js';
import { averageOf, pickPrice } from './average.js';
import { CATS, alikeTo, closest, daysAgo, shopWords, timesFor, unitsIn } from './sold.js';
import { checkKind } from './safety.js';
import { nowLocal } from './ledger.js';
import { GOAL } from './pricing.js';

export const DEFAULTS = { on: false, hour: 7, maxCost: 30, ...GOAL, perDay: 100 };
const LOOK = 400; // barang yang ditimbang setiap hari
const ASK = 600; // barang yang perlu harga Shopee daripada kau
export const FULL = 500; // draf AI yang belum diluluskan; lebih dari ni, ia berhenti menambah
const DEAR = 8; // barang yang dijual lebih 8 kali had harga Shopee hampir pasti bukan barang murah
const NOT_GOODS = /(?<![a-z])(?:(?:carry|boost(?:ing)?|piloting) service|shipping upgrade|upgrade shipping|extra shipping|digital (?:code|download|item)|gift card|top-? ?up|in-?game|account for sale)(?![a-z])|^\s*\d\s*[⭐★]/iu; // perkhidmatan, bukan barang
const HEALTH = ['drugs', 'medical']; // barang kesihatan dibenarkan atas permintaan pemilik: amarannya kekal pada draf. Ubat preskripsi dan produk seks (tainted) tetap dilangkau.
const WAVE = 20; // dikerjakan sekumpulan demi sekumpulan, supaya draf yang siap terus tersimpan
const PAGES = 9; // halaman carian eBay paling jauh, 100 listing setiap halaman
// Akaun rakan berkongsi API key pemilik dan ada had carian sehari, jadi ia melihat lebih sedikit setiap kali: 10 x 41 + 120 = 530 panggilan.
const LIGHT = { take: 40, pages: 24, watch: 120 }; const FULLY = { take: 100, pages: PAGES, watch: 700 };
const LIMITS = { hour: [0, 23, 'Time'], maxCost: [1, 10000, 'Highest Shopee price'], minProfit: [1, 10000, 'Lowest profit'], minRoi: [1, 1000, 'Lowest ROI'], perDay: [1, 100, 'Listings a day'] };

// Barang yang dipegang satu akaun: draf dan listing eBay (items), dan yang masih menunggu harga Shopee (waiting).
export function goodsOf(db, today = nowLocal().slice(0, 10)) {
  const items = (db.items || []).filter((i) => i.decision === 'proceed' && i.target === 'ebay').flatMap((i) => [{ id: i.fromSold?.live ? /\/itm\/(\d{9,15})/.exec(i.ebayResults?.[0]?.url || '')?.[1] : null, title: i.name }, { id: null, title: i.listing?.title }]);
  return { items: items.filter((x) => x.title), waiting: (db.agent?.ask || []).filter((r) => daysAgo(r.day, today) <= 7).map((r) => ({ id: r.id, title: r.title })) };
}

// others = barang akaun lain di laman ni. light = akaun rakan. from = halaman carian pertama, berbeza bagi setiap rakan.
export function createAgent({ db, save, tools, ebay, affiliate, reader, now = nowLocal, others = () => [], light = false, from = () => 0 }) {
  const size = light ? LIGHT : FULLY;
  const a = () => { const s = (db.agent ??= {}); for (const [k, v] of Object.entries({ ...DEFAULTS, seen: {}, ask: [], runs: [] })) s[k] ??= v; return s; }; // objek yang sama setiap kali
  const today = () => now().slice(0, 10);
  let running = null;
  // Barang yang ditolak kerana untungnya ditimbang semula sebaik peraturan untung atau had harga berubah.
  const again = (...why) => { const s = a(); s.seen = Object.fromEntries(Object.entries(s.seen).filter(([, v]) => !why.includes(v.why))); };
  // Peraturan lama (ROI 50%, atau sasaran untung RM50) dibuang sekali. Sekarang: untung RM dan ROI minimum.
  if (db.agent && ('aimProfit' in db.agent || ('minRoi' in db.agent && !('minProfit' in db.agent)))) { delete db.agent.aimProfit; delete db.agent.minRoi; again('roi', 'profit', 'check', 'cost'); save(); }

  // Harga Shopee paling tinggi ikut peraturan dan anggaran berat sekarang, bukan masa barang mula masuk senarai. false = terlalu berat atau besar.
  const cap = (row) => { const n = tools.limit(row); return typeof n === 'number' ? Math.min(n, a().maxCost) : n; };
  const bad = (row) => { const k = checkKind(row.title); return k.stop.length || k.care.some((x) => !HEALTH.includes(x.policy)) || NOT_GOODS.test(row.title) ? 'rules' : row.totalUsd * db.settings.usdMyr > a().maxCost * DEAR ? 'dear' : !('limit' in row) ? null : cap(row) === false ? 'weight' : cap(row) < 1 ? 'profit' : null; };
  const drafts = () => db.items.filter((i) => i.agent && i.decision === 'proceed' && !['published', 'publishing'].includes(i.status));
  const mark = (id, why) => { a().seen[id] = { day: today(), why }; };
  const tidy = () => { const s = a(); s.seen = Object.fromEntries(Object.entries(s.seen).filter(([, v]) => daysAgo(v.day, today()) <= 60).slice(-3000)); s.ask = s.ask.filter((r) => daysAgo(r.day, today()) <= 7); s.runs = s.runs.slice(0, 14); };
  // Barang yang ditolak dilihat semula selepas seminggu, sebab harga berubah. Yang dah dibuat atau kau buang, tidak.
  // Yang ditolak kerana peraturan atau had harga ditimbang setiap kali, sebab kau boleh tukar had dan semakannya percuma.
  const fresh = (id) => { const v = a().seen[id]; return !v || ['rules', 'dear', 'taken'].includes(v.why) || (!['made', 'skip'].includes(v.why) && daysAgo(v.day, today()) >= 7); };

  // Barang yang sama tak diberi kepada dua akaun. Sama = listing eBay yang sama, atau tajuk yang hampir sama.
  // all: kira juga yang masih menunggu dalam senarai orang lain. Tanpanya, hanya draf dan listing.
  const takenBy = (all) => {
    const rows = others().flatMap((g) => (all ? [...g.items, ...g.waiting] : g.items)); if (!rows.length) return () => false;
    const ids = new Set(rows.map((r) => r.id).filter(Boolean)); const like = alikeTo(rows.map((r) => r.title)); return (row) => ids.has(row.id) || like(row.title, 0.6);
  };

  // Satu tempat sahaja yang memutuskan: kos di bawah had, dan untung cukup pada harga yang masih bersaing di eBay.
  async function consider(row, offer, pieces, title, kg = null) {
    const s = a(); const costRm = Math.round(offer.priceRm * pieces * 100) / 100;
    if (takenBy(false)(row)) return { no: 'taken' }; // disemak sekali lagi di saat akhir, sebab beberapa akaun boleh bekerja serentak
    if (!(costRm < s.maxCost)) return { no: 'cost' };
    const p = tools.priceFor({ ...row, title: title || row.title }, costRm, kg);
    if (!p) return { no: 'weight' };
    if (!p.fits) return { no: 'profit', profitRm: p.atTop };
    if (!p.check?.pass) return { no: 'check', why: p.check?.notes[0]?.text || '' }; // pengiraan untung rugi kau sendiri
    const it = await tools.make(row, offer, { costRm: pieces > 1 ? costRm : null, title, kg, note: { at: new Date().toISOString(), costRm, pieces, auto: Boolean(offer.auto), shops: offer.from?.length || 1, sold: row.sold } });
    mark(row.id, 'made'); a().ask = a().ask.filter((r) => r.id !== row.id); save();
    return { it };
  }

  async function work(log) {
    const s = a(); const skip = (row, why) => { log.skipped[why] = (log.skipped[why] || 0) + 1; mark(row.id, why); if (why !== 'match') s.ask = s.ask.filter((r) => r.id !== row.id); }; // tak jumpa di Shopee: kekal dalam senarai, kau masih boleh taip harganya
    log.repriced = tools.repriceAll();
    const held = takenBy(false); s.ask = s.ask.filter((r) => { const why = bad(r) || (held(r) ? 'taken' : null); if (why) skip(r, why); return !why; }); save(); // senarai lama ikut peraturan semasa
    const made = db.items.filter((i) => i.agent && nowLocal(new Date(i.agent.at)).slice(0, 10) === today()).length;
    const room = Math.min(s.perDay - made, FULL - drafts().length);
    // Hasil carian disimpan sementara. Kalau hosting menutup app separuh jalan, cubaan semula sambung dari situ.
    const half = s.half?.day === today() ? s.half : (s.half = { day: today(), done: {} }); const pages = (s.pages ??= Object.fromEntries(CATS.map((c) => [c.id, from()])));
    const found = await tools.gather({ take: size.take, pages, done: half.done, keep: (id, p) => { half.done[id] = p; save(); } }); log.checked = found.checked;
    try { log.sales = await tools.watch(s.ask.map((r) => r.id), size.watch); } catch (e) { log.warn = e.message; }
    if (room <= 0) { log[made >= s.perDay ? 'capped' : 'full'] = true; next(half.done); return; }
    const names = db.items.map((i) => ({ title: i.name })); const list = []; let gone = takenBy(true);
    // Bila key Shopee ada, yang dah menunggu dicari dulu. Halaman carian dah bergerak, jadi ia mungkin takkan muncul semula.
    const latest = new Map(found.rows.map((r) => [r.id, r])); const waiting = affiliate.hasKeys ? s.ask.map((r) => latest.get(r.id) || r) : [];
    for (const row of new Set([...waiting, ...found.rows])) {
      if (list.length >= LOOK) break;
      if (!fresh(row.id) || tools.owned(row)) continue;
      const no = bad(row); if (no) { skip(row, no); continue; }
      if (closest(row.title, names, 0.6)) { skip(row, 'have'); continue; }
      if (gone(row)) { skip(row, 'taken'); continue; }
      const limit = cap(row);
      if (limit === false) { skip(row, 'weight'); continue; }
      if (limit < 1) { skip(row, 'profit'); continue; }
      names.push({ title: row.title }); list.push({ row, limit });
    }
    const known = (row) => { const x = db.shopeeSeen?.[row.id]; return x && daysAgo(x.at.slice(0, 10), today()) <= 7 ? x : null; };
    const jobs = list.filter((x) => !known(x.row)); let failed = null;
    const find = async (wave) => {
      const queue = wave.filter((x) => jobs.includes(x));
      await Promise.all([0, 1, 2].map(async () => { for (let x; !failed && (x = queue.shift());) { try { x.all = await affiliate.search(shopWords(x.row.title)); x.offers = x.all.slice(0, 8); } catch (e) { failed = e; } } }));
      if (failed) log.warn = failed.message;
      const ready = wave.filter((x) => x.offers?.length); let picks = null;
      if (ready.length && reader?.hasKey) {
        try { picks = new Map((await reader.match(ready.map((x) => ({ id: x.row.id, title: x.row.title, offers: x.offers.map((o) => ({ title: o.title, priceRm: o.priceRm })) })))).map((p) => [p.id, p])); log.claude = true; } catch (e) { log.warn = e.message; }
      }
      for (const x of ready) {
        const p = picks?.get(x.row.id); const o = picks ? (p?.same ? x.offers[p.offer] : null) : closest(x.row.title, x.offers, 0.45);
        if (o) Object.assign(x, { offer: { ...(averageOf(o, x.all) || o), auto: true }, pieces: picks ? p.pieces : timesFor(x.row.title, o.title), title: picks ? p.title : '' }); // purata kedai yang jual barang sama, bukan satu harga sahaja
      }
    };
    for (const [i, x] of list.entries()) {
      if (log.made.length >= room) break;
      if (affiliate.hasKeys && !failed && i % WAVE === 0) { await find(list.slice(i, i + WAVE)); gone = takenBy(true); }
      if (gone(x.row)) { skip(x.row, 'taken'); continue; }
      const mine = known(x.row); const offer = mine ? { ...mine, auto: false } : x.offer;
      if (offer) { const r = await consider(x.row, offer, mine ? 1 : x.pieces, mine ? '' : x.title); if (r.it) log.made.push(r.it.id); else skip(x.row, r.no); } else if (x.offers) skip(x.row, 'match');
      else if (a().ask.length < ASK && !a().ask.some((r) => r.id === x.row.id)) { const { row } = x; a().ask.push({ ...row, limit: x.limit, find: shopWords(row.title), units: unitsIn(row.title), day: today() }); log.asked++; }
    }
    next(half.done);
  }
  // Esok mula dari halaman carian seterusnya, supaya barang baru yang keluar, bukan yang sama setiap hari.
  function next(done) { const s = a(); for (const [id, p] of Object.entries(done)) s.pages[id] = p.more && (s.pages[id] || 0) < size.pages ? (s.pages[id] || 0) + 1 : 0; s.half = null; }

  function run(by) {
    if (running) return running;
    const log = { at: new Date().toISOString(), by, checked: 0, made: [], asked: 0, repriced: 0, skipped: {} };
    const t = a().tries; a().tries = { day: today(), n: t?.day === today() ? t.n + 1 : 1, at: Date.now() }; save(); // ditulis dulu, supaya dua proses tak buat kerja yang sama
    running = (async () => {
      try { await work(log); a().lastDay = today(); } catch (e) { log.error = e.message; }
      log.done = new Date().toISOString(); a().runs.unshift(log); tidy(); save(); running = null; return log;
    })();
    return running;
  }
  // Sekali sehari selepas jam yang dipilih. Kalau gagal atau terhenti, cuba lagi selepas sejam, paling banyak tiga kali.
  function due() {
    const s = db.agent; if (!s?.on || running || !ebay.hasKeys || s.lastDay === today()) return false;
    if (Number(now().slice(11, 13)) < (s.hour ?? DEFAULTS.hour)) return false;
    const t = s.tries; return !(t?.day === today() && (t.n >= 3 || Date.now() - t.at < 36e5));
  }

  const show = () => { const { on, hour, maxCost, minProfit, minRoi, perDay, ask, runs, lastDay } = a(); return { on, hour, maxCost, minProfit, minRoi, postRm: db.settings.shopeePostRm || 0, perDay, full: FULL, ask: ask.filter((r) => !bad(r)).map((r) => ({ ...r, limit: cap(r), ...tools.saleOf(r) })), runs, ranToday: lastDay === today(), running: Boolean(running), team: others().length > 0, hasEbay: ebay.hasKeys, hasShopee: affiliate.hasKeys, hasClaude: Boolean(reader?.hasKey) }; };
  return {
    show,
    state: () => ({ on: Boolean(db.agent?.on), waiting: drafts().length, asks: (db.agent?.ask || []).filter((r) => !bad(r)).length }),
    tick: () => (due() ? run('auto') : null),
    idle: () => running,
    async route(m, p, b) {
      if (!p.startsWith('/api/agent')) return null;
      if (p === '/api/agent' && m === 'GET') return show();
      if (p === '/api/agent' && m === 'POST') {
        const next = {};
        for (const [k, [min, max, name]] of Object.entries(LIMITS)) if (k in b) {
          const n = b[k] === '' || b[k] === null ? NaN : Number(b[k]); if (!Number.isFinite(n) || n < min || n > max || (['hour', 'perDay'].includes(k) && !Number.isInteger(n))) throw new UserError(`${name} must be from ${min} to ${max}.`);
          next[k] = n;
        }
        if ('on' in b) { if (b.on === true && !ebay.hasKeys) throw new UserError('Connect eBay in Settings first.'); next.on = b.on === true; }
        if (['maxCost', 'minProfit', 'minRoi'].some((k) => k in next && next[k] !== a()[k])) again('profit', 'check', 'cost');
        Object.assign(a(), next); save(); return show();
      }
      if (p === '/api/agent/run' && m === 'POST') {
        if (!ebay.hasKeys) throw new UserError('Connect eBay in Settings first.');
        run('you'); return show(); // siap di belakang; halaman bertanya semula
      }
      const row = a().ask.find((r) => r.id === str(b.id, 20));
      if (!row) throw new UserError('That product is no longer on the list.', 404);
      if (p === '/api/agent/skip' && m === 'POST') { mark(row.id, 'skip'); a().ask = a().ask.filter((r) => r !== row); save(); return show(); }
      if (p === '/api/agent/price' && m === 'POST') {
        const got = tools.seenOf(pickPrice(b, row.title));
        const kg = b.kg ? Number(b.kg) : null; if (kg !== null && !(kg > 0 && kg <= 1000)) throw new UserError('Enter the packed weight in kg.'); // pilihan: app dah anggar beratnya
        db.shopeeSeen = { ...db.shopeeSeen, [row.id]: got };
        const r = await consider(row, got, 1, '', kg);
        if (!r.it) { mark(row.id, r.no); a().ask = a().ask.filter((x) => x.id !== row.id); save(); }
        return { ...show(), result: { priceRm: got.priceRm, from: got.from || null, left: got.left || 0, ...(r.it ? { made: r.it.id, name: r.it.name } : { no: r.no, profitRm: r.profitRm ?? null, why: r.why || '' }) } };
      }
      throw new UserError('Not found.', 404);
    },
  };
}
