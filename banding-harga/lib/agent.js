// AI harian: cari barang yang laku dari Malaysia, semak harga Shopee, kira untung, tetapkan harga dan sediakan draf.
// Ia tak pernah menghantar apa-apa untuk dipublish. Kelulusan tetap di tangan pemilik.
import { UserError, str } from './core.js';
import { averageOf, pickPrice } from './average.js';
import { CATS, alikeTo, closest, daysAgo, shopWords, timesFor, unitsIn } from './sold.js';
import { carryOf } from './carry.js';
import { checkKind } from './safety.js';
import { nowLocal } from './ledger.js';
import { GOAL, WAYS, priceBy, priceForMargin, profitAt } from './pricing.js';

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
// watch = berapa barang yang disemak kiraan terjualnya setiap hari, supaya app tahu yang mana baru laku.
const LIGHT = { take: 40, pages: 24, watch: 120, mend: 100 }; const FULLY = { take: 100, pages: PAGES, watch: 1600, mend: 1000 }; const WITH_TEAM = 1200;
// Barang yang tak lepas peraturan disimpan di Below target, bukan dibuang: kau boleh tetapkan harga dan untungnya sendiri.
export const HELD = ['profit', 'check', 'cost', 'weight', 'dear', 'wait'];
export const LOW = 1500; // paling banyak disimpan; yang paling lama dan tak pernah kau ubah keluar dulu
const BASIC = ['id', 'ref', 'title', 'url', 'img', 'priceUsd', 'shippingUsd', 'totalUsd', 'sold', 'monthly', 'listed', 'g', 'cat'];
const TOP = { roi: 1000, margin: 90, profit: 10000, price: 100000 }; const NAMES = { roi: 'ROI', margin: 'Margin', profit: 'Profit', price: 'Selling price' };
const LIMITS = { hour: [0, 23, 'Time'], maxCost: [1, 10000, 'Highest Shopee price'], minProfit: [1, 10000, 'Lowest profit'], minRoi: [1, 1000, 'Lowest ROI'], perDay: [1, 100, 'Listings a day'] };

// Barang yang dipegang satu akaun: draf dan listing eBay (items), dan yang masih menunggu harga Shopee (waiting).
export function goodsOf(db, today = nowLocal().slice(0, 10)) {
  const items = (db.items || []).filter((i) => i.decision === 'proceed' && i.target === 'ebay').flatMap((i) => [{ id: i.fromSold?.live ? /\/itm\/(\d{9,15})/.exec(i.ebayResults?.[0]?.url || '')?.[1] : null, title: i.name }, { id: null, title: i.listing?.title }]);
  return { items: items.filter((x) => x.title), waiting: (db.agent?.ask || []).filter((r) => daysAgo(r.day, today) <= 7).map((r) => ({ id: r.id, title: r.title })) };
}

// others = barang akaun lain di laman ni. light = akaun rakan. from = halaman carian pertama, berbeza bagi setiap rakan.
export function createAgent({ db, save, tools, ebay, affiliate, reader, now = nowLocal, others = () => [], light = false, from = () => 0 }) {
  const size = light ? LIGHT : FULLY;
  const a = () => { const s = (db.agent ??= {}); for (const [k, v] of Object.entries({ ...DEFAULTS, seen: {}, ask: [], low: [], runs: [] })) s[k] ??= v; return s; }; // objek yang sama setiap kali
  const today = () => now().slice(0, 10);
  let running = null;
  // Barang yang ditolak kerana untungnya ditimbang semula sebaik peraturan untung atau had harga berubah.
  const again = (...why) => { const s = a(); s.seen = Object.fromEntries(Object.entries(s.seen).filter(([, v]) => !why.includes(v.why))); };
  // Peraturan lama (ROI 50%, atau sasaran untung RM50) dibuang sekali. Sekarang: untung RM dan ROI minimum.
  if (db.agent && ('aimProfit' in db.agent || ('minRoi' in db.agent && !('minProfit' in db.agent)))) { delete db.agent.aimProfit; delete db.agent.minRoi; again('roi', 'profit', 'check', 'cost'); save(); }

  // Harga Shopee paling tinggi ikut peraturan dan anggaran berat sekarang, bukan masa barang mula masuk senarai. false = terlalu berat atau besar.
  const cap = (row) => { const n = tools.limit(row); return typeof n === 'number' ? Math.min(n, a().maxCost) : n; };
  const bad = (row) => { const k = checkKind(row.title); return k.stop.length || k.care.some((x) => !HEALTH.includes(x.policy)) || NOT_GOODS.test(row.title) ? 'rules' : row.totalUsd * db.settings.usdMyr > a().maxCost * DEAR ? 'dear' : !('limit' in row) ? null : cap(row) === false ? 'weight' : cap(row) < 1 ? 'profit' : null; };
  const drafts = () => db.items.filter((i) => i.agent && !i.agent.own && i.decision === 'proceed' && !['published', 'publishing'].includes(i.status));
  const mark = (id, why) => { a().seen[id] = { day: today(), why }; };
  const inLow = (id) => a().low.find((r) => r.id === id); const drop = (id) => { a().low = a().low.filter((r) => r.id !== id); };
  // Simpan atau kemas kini. Harga Shopee, kos dan sasaran yang kau taip sendiri tak pernah ditimpa.
  function hold(row, why, { offer, pieces = 1, kg, near, avg } = {}) {
    const old = inLow(row.id); const r = old || {}; for (const k of BASIC) if (row[k] !== undefined) r[k] = row[k];
    r.day = today(); if (!r.mine) r.why = why; if (offer && !r.mine) Object.assign(r, { offer, pieces }); if (kg > 0) r.kg = kg; if (near) { r.avg = avg > 0 ? avg : null; r.sellers = near.length + 1; }
    if (!old) a().low.push(r);
  }
  function trim() { const s = a(); if (s.low.length <= LOW) return; const keep = new Set([...s.low].sort((x, y) => Boolean(y.mine) - Boolean(x.mine) || Boolean(y.offer) - Boolean(x.offer) || y.day.localeCompare(x.day)).slice(0, LOW)); s.low = s.low.filter((r) => keep.has(r)); }
  const tidy = () => { const s = a(); for (const r of s.ask) if (daysAgo(r.day, today()) > 7) hold(r, 'wait'); trim(); s.seen = Object.fromEntries(Object.entries(s.seen).filter(([, v]) => daysAgo(v.day, today()) <= 60).slice(-3000)); s.ask = s.ask.filter((r) => daysAgo(r.day, today()) <= 7); s.runs = s.runs.slice(0, 14); };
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
    const near = await tools.rivals(row); const p = tools.priceFor({ ...row, title: title || row.title }, costRm, kg, near || []); // harga listing baru ikut purata penjual lain
    if (!p) return { no: 'weight', near };
    if (!p.fits) return { no: 'profit', profitRm: p.atTop, near, avg: p.market };
    if (!p.check?.pass) return { no: 'check', why: p.check?.notes[0]?.text || '', near, avg: p.market }; // pengiraan untung rugi kau sendiri
    const it = await tools.make(row, offer, { costRm: pieces > 1 ? costRm : null, title, kg, near, note: { at: new Date().toISOString(), costRm, pieces, auto: Boolean(offer.auto), shops: offer.from?.length || 1, sold: row.sold } });
    mark(row.id, 'made'); a().ask = a().ask.filter((r) => r.id !== row.id); drop(row.id); save();
    return { it };
  }

  async function work(log) {
    const s = a(); const skip = (row, why, x) => { log.skipped[why] = (log.skipped[why] || 0) + 1; mark(row.id, why); if (HELD.includes(why)) hold(row, why, x); if (why !== 'match') s.ask = s.ask.filter((r) => r.id !== row.id); }; // tak jumpa di Shopee: kekal dalam senarai, kau masih boleh taip harganya
    await tools.compare(light ? 30 : 150); log.repriced = tools.repriceAll();
    const held = takenBy(false); s.ask = s.ask.filter((r) => { const why = bad(r) || (held(r) ? 'taken' : null); if (why) skip(r, why); return !why; }); save(); // senarai lama ikut peraturan semasa
    const made = db.items.filter((i) => i.agent && !i.agent.own && nowLocal(new Date(i.agent.at)).slice(0, 10) === today()).length;
    const room = Math.min(s.perDay - made, FULL - drafts().length);
    // Hasil carian disimpan sementara. Kalau hosting menutup app separuh jalan, cubaan semula sambung dari situ.
    const half = s.half?.day === today() ? s.half : (s.half = { day: today(), done: {} }); const pages = (s.pages ??= Object.fromEntries(CATS.map((c) => [c.id, from()])));
    const found = await tools.gather({ take: size.take, pages, done: half.done, keep: (id, p) => { half.done[id] = p; save(); } }); log.checked = found.checked;
    try { log.sales = await tools.watch([...s.ask, ...s.low].map((r) => r.id), !light && others().length ? WITH_TEAM : size.watch); } catch (e) { log.warn = e.message; }
    if (room <= 0) { log[made >= s.perDay ? 'capped' : 'full'] = true; next(half.done); return; }
    const names = db.items.map((i) => ({ title: i.name })); const list = []; let gone = takenBy(true);
    // Bila key Shopee ada, yang dah menunggu dicari dulu. Halaman carian dah bergerak, jadi ia mungkin takkan muncul semula.
    const latest = new Map(found.rows.map((r) => [r.id, r])); const waiting = affiliate.hasKeys ? s.ask.map((r) => latest.get(r.id) || r) : [];
    // Yang disimpan di Below target dicuba semula bila peraturan berubah, kecuali yang kau dah tetapkan sendiri.
    const known = (row) => { const x = db.shopeeSeen?.[row.id]; return x && daysAgo(x.at.slice(0, 10), today()) <= 7 ? x : null; };
    const back = s.low.filter((r) => !r.mine && (affiliate.hasKeys || (r.why !== 'wait' && (!r.offer || known(r)))) && fresh(r.id) && !bad(r) && cap(r) >= 1).map((r) => latest.get(r.id) || r);
    for (const row of new Set([...waiting, ...back, ...found.rows])) {
      if (list.length >= LOOK) break;
      if (inLow(row.id)?.mine) { if (latest.has(row.id)) hold(row); continue; }
      if (!fresh(row.id) || tools.owned(row)) continue;
      const no = bad(row); if (no) { skip(row, no); continue; }
      if (closest(row.title, names, 0.6)) { skip(row, 'have'); continue; }
      if (gone(row)) { skip(row, 'taken'); continue; }
      const limit = cap(row);
      if (limit === false) { skip(row, 'weight'); continue; }
      if (limit < 1) { skip(row, 'profit'); continue; }
      names.push({ title: row.title }); list.push({ row, limit });
    }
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
      if (offer) { const r = await consider(x.row, offer, mine ? 1 : x.pieces, mine ? '' : x.title); if (r.it) log.made.push(r.it.id); else skip(x.row, r.no, { offer, pieces: mine ? 1 : x.pieces, near: r.near, avg: r.avg }); } else if (x.offers) skip(x.row, 'match');
      else if (inLow(x.row.id)?.offer) hold(x.row, inLow(x.row.id).why); // harga Shopee dah ada: kekal di Below target
      else if (a().ask.length < ASK && !a().ask.some((r) => r.id === x.row.id)) { const { row } = x; drop(row.id); a().ask.push({ ...row, limit: x.limit, find: shopWords(row.title), units: unitsIn(row.title), day: today() }); log.asked++; }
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
  // Barang yang ditolak sebelum Below target wujud cuma tinggal nombor ID. Butirannya diambil semula dari eBay, sekali sahaja.
  let mending = null;
  function mend() {
    const s = db.agent; if (!s?.seen || s.mended || mending || running || !ebay.hasKeys || !ebay.items || Date.now() - (s.mendAt || 0) < 36e5) return null;
    a(); const have = new Set([...s.low, ...s.ask].map((r) => r.id)); const seen = db.shopeeSeen || {}; const order = (id) => (seen[id] ? 0 : 1 + HELD.indexOf(s.seen[id].why));
    const ids = Object.keys(s.seen).filter((id) => HELD.includes(s.seen[id].why) && !have.has(id)).sort((x, y) => order(x) - order(y) || s.seen[y].day.localeCompare(s.seen[x].day)).slice(0, size.mend);
    s.mendAt = Date.now(); save();
    mending = (async () => {
      try {
        while (ids.length) {
          const { rows, stop } = await tools.bring(ids.splice(0, 60));
          for (const row of rows) if (!inLow(row.id) && !tools.owned(row) && bad(row) !== 'rules' && !a().ask.some((r) => r.id === row.id)) hold(row, a().seen[row.id]?.why || 'profit', { offer: seen[row.id] });
          trim(); save(); if (stop) throw stop;
        }
        a().mended = today();
      } catch { /* had eBay dicapai: sambung sejam lagi, dari yang belum siap */ }
      mending = null; save();
    })();
    return mending;
  }

  // Draf yang belum dibanding dengan penjual lain tak tunggu sampai esok. Dicuba sekali sejam.
  let comparing = null; let booted = false;
  function check() {
    if (!booted && db.agent && !running) { booted = true; tools.recheck(); }
    if (!db.agent || comparing || running || !ebay.hasKeys || Date.now() - (db.agent.compareAt || 0) < 36e5) return null;
    db.agent.compareAt = Date.now(); comparing = tools.compare(light ? 30 : 150).catch(() => {}).then(() => { comparing = null; }); return comparing;
  }

  // Below target: barang yang AI dah cari tapi tak lepas peraturan. Harga, margin dan untungnya kau yang tentukan.
  const rule = () => a().lowGoal || { way: 'market', value: 0 };
  const costOf = (r) => (r.offer?.priceRm > 0 ? Math.round(r.offer.priceRm * (r.pieces || 1) * 100) / 100 : null);
  const face = (r) => { // avg = purata penjual lain, kalau dah dibanding
    const z = tools.sizeUp(r, r.kg); const { offer, pieces, g, cat, ref, ...x } = r;
    return { ...x, ...z, costRm: costOf(r), shipRm: r.shipRm ?? z.shipRm, guess: r.shipRm == null, find: shopWords(r.title), units: unitsIn(r.title), shopee: offer ? { title: offer.title || '', url: offer.url || null, from: offer.from || null, left: offer.left || 0, auto: Boolean(offer.auto) } : null };
  };
  const lows = () => ({ rows: a().low.map(face), goal: rule(), rates: tools.rates(), maxCost: a().maxCost, minProfit: a().minProfit, minRoi: a().minRoi, most: LOW, busy: Boolean(mending), hasEbay: ebay.hasKeys });
  const amount = (v, name, max, min = 0) => { const n = v === '' || v === null || v === undefined ? NaN : Number(v); if (!Number.isFinite(n) || n < min || n > max) throw new UserError(`${name} is not valid.`); return n; };
  function goalFrom(b, ways = WAYS) {
    if (!ways.includes(b.way)) throw new UserError('Choose how to set the price.'); if (b.way === 'market') return { way: 'market', value: 0 };
    const value = amount(b.value, NAMES[b.way], TOP[b.way], { profit: -10000, price: 0, market: 0 }[b.way] ?? -90); if (b.way === 'price' && !(value > 0)) throw new UserError('Enter a selling price above 0.'); // rugi pun boleh, itu keputusan kau
    if (b.way === 'margin' && priceForMargin(value, 10, 'ebay', tools.rules()) === null) throw new UserError('That margin plus the platform fees is over 100%. Enter a lower percentage.');
    return { way: b.way, value };
  }
  const making = new Set();
  async function lowRoute(what, b) {
    const r = inLow(str(b.id, 20)); if (!r) throw new UserError('That product is no longer on the list.', 404);
    if (what === 'remove') { mark(r.id, 'skip'); drop(r.id); save(); return { ok: true }; }
    if (what === 'set') {
      if (b.text || ('price' in b && String(b.price ?? '').trim())) { const got = tools.seenOf(pickPrice(b, r.title)); db.shopeeSeen = { ...db.shopeeSeen, [r.id]: got }; Object.assign(r, { offer: got, pieces: 1, mine: true }); }
      if ('shipRm' in b) { if (b.shipRm === null || b.shipRm === '') delete r.shipRm; else { r.shipRm = amount(b.shipRm, 'Shipping cost', 10000); r.mine = true; } }
      if (b.way === '') delete r.set; else if (b.way) { r.set = goalFrom(b); r.mine = true; }
      save(); return { row: face(r) };
    }
    const costRm = costOf(r); const shipRm = r.shipRm ?? tools.sizeUp(r, r.kg).shipRm;
    if (!(costRm > 0)) throw new UserError('Add the Shopee price first.'); if (shipRm == null) throw new UserError('Enter the shipping cost first.');
    const s = tools.rules(); const spend = costRm + (s.shopeePostRm || 0) + shipRm; const price = priceBy(r.set || rule(), spend, r.avg || r.totalUsd, s); if (!(price > 0)) throw new UserError('Set a selling price first.');
    const p = profitAt(price, spend, 'ebay', s); if (!(p.profitRm > 0) && b.loss !== true) throw new UserError(`You would lose RM${Math.abs(p.profitRm).toFixed(2)} on every sale.`); // rugi pun boleh, asalkan kau sahkan
    if (tools.owned(r)) { drop(r.id); save(); throw new UserError('You already have a listing for this item.', 409); }
    if (takenBy(false)(r)) throw new UserError('Someone else on your team already has this item.', 409);
    if (making.has(r.id)) throw new UserError('This listing is already being made.', 409); making.add(r.id);
    try {
      const near = await tools.rivals(r); const it = await tools.make(r, r.offer, { near, costRm: r.pieces > 1 ? costRm : null, kg: r.kg, price, shipRm: r.shipRm, note: { at: new Date().toISOString(), costRm, pieces: r.pieces || 1, auto: Boolean(r.offer.auto), shops: r.offer.from?.length || 1, sold: r.sold, own: true } });
      mark(r.id, 'made'); drop(r.id); save(); return { made: it.id, name: it.name, price, profitRm: p.profitRm };
    } finally { making.delete(r.id); }
  }

  // Sekali sehari selepas jam yang dipilih. Kalau gagal atau terhenti, cuba lagi selepas sejam, paling banyak tiga kali.
  function due() {
    const s = db.agent; if (!s?.on || running || !ebay.hasKeys || s.lastDay === today()) return false;
    if (Number(now().slice(11, 13)) < (s.hour ?? DEFAULTS.hour)) return false;
    const t = s.tries; return !(t?.day === today() && (t.n >= 3 || Date.now() - t.at < 36e5));
  }

  const show = () => { const { on, hour, maxCost, minProfit, minRoi, perDay, ask, runs, lastDay } = a(); return { on, hour, maxCost, minProfit, minRoi, postRm: db.settings.shopeePostRm || 0, perDay, full: FULL, ask: ask.filter((r) => !bad(r)).map((r) => ({ ...r, limit: cap(r), ...tools.saleOf(r), carrier: carryOf(r.title)?.level })), low: a().low.length, compared: db.compared || null, runs, ranToday: lastDay === today(), running: Boolean(running), team: others().length > 0, hasEbay: ebay.hasKeys, hasShopee: affiliate.hasKeys, hasClaude: Boolean(reader?.hasKey) }; };
  return {
    show,
    state: () => ({ on: Boolean(db.agent?.on), waiting: drafts().length, asks: (db.agent?.ask || []).filter((r) => !bad(r)).length, low: (db.agent?.low || []).length }),
    tick: () => (due() ? run('auto') : (check(), mend())),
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
      if (p === '/api/agent/low' && m === 'GET') return lows();
      if (p === '/api/agent/low' && m === 'POST') { a().lowGoal = goalFrom(b, WAYS.filter((w) => w !== 'price')); save(); return lows(); }
      const [, what] = /^\/api\/agent\/low\/(set|make|remove)$/.exec(p) || []; if (what && m === 'POST') return lowRoute(what, b);
      const row = a().ask.find((r) => r.id === str(b.id, 20));
      if (!row) throw new UserError('That product is no longer on the list.', 404);
      if (p === '/api/agent/skip' && m === 'POST') { mark(row.id, 'skip'); a().ask = a().ask.filter((r) => r !== row); save(); return show(); }
      if (p === '/api/agent/price' && m === 'POST') {
        const got = tools.seenOf(pickPrice(b, row.title));
        const kg = b.kg ? Number(b.kg) : null; if (kg !== null && !(kg > 0 && kg <= 1000)) throw new UserError('Enter the packed weight in kg.'); // pilihan: app dah anggar beratnya
        db.shopeeSeen = { ...db.shopeeSeen, [row.id]: got };
        const r = await consider(row, got, 1, '', kg);
        if (!r.it) { mark(row.id, r.no); a().ask = a().ask.filter((x) => x.id !== row.id); if (HELD.includes(r.no)) hold(row, r.no, { offer: got, kg, near: r.near, avg: r.avg }); save(); }
        return { ...show(), result: { priceRm: got.priceRm, from: got.from || null, left: got.left || 0, ...(r.it ? { made: r.it.id, name: r.it.name } : { no: r.no, profitRm: r.profitRm ?? null, why: r.why || '' }) } };
      }
      throw new UserError('Not found.', 404);
    },
  };
}
