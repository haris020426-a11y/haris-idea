// Pusat kawalan eBay: mesej, order, stok, harga pesaing, iklan, analitik dan payout.
// App hanya mencadangkan. Apa-apa yang sampai ke pembeli atau mengubah listing perlu ditekan oleh kau.
// Mesej dan nama pembeli dibaca terus dari eBay dan tak pernah ditulis ke fail.
import { UserError, str } from './core.js';
import { PAID, amount, cancelled, toRm } from './orders.js';
import { nowLocal, slotsOf, spanDates, spanOf } from './ledger.js';
import { draftReply, plain, understand } from './reply.js';
import { offEbay } from './safety.js';
import { sellersOf } from './rivals.js';
import { averageUsd } from './pricing.js';
import { createCpass } from './cpass.js';

const ORDER = ['bad', 'lower', 'raise', 'none', 'own', 'ok']; const FRESH = 5 * 60000; const WATCH = 50; const READY = 10; const MONTH = 720; // jam
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const LEVEL = { TOP_RATED: 'Top Rated', ABOVE_STANDARD: 'Above Standard', BELOW_STANDARD: 'Below Standard' };

export function createDesk({ db, save, tools, ebay, reader, isLive }) {
  const kept = new Map(); const doing = new Set(); let checking = null;
  // Data eBay disimpan dalam memori lima minit sahaja.
  async function keep(key, get) {
    const old = kept.get(key); if (old && Date.now() - old.at < FRESH) return old.value;
    const value = await get(); kept.set(key, { at: Date.now(), value }); return value;
  }
  const forget = (...keys) => { if (keys.length) keys.forEach((k) => kept.delete(k)); else { kept.clear(); past = null; } };
  const quietly = async (get) => { try { return { value: await get() }; } catch (e) { return { error: e.message }; } };
  const once = async (key, fn) => { if (doing.has(key)) throw new UserError('That is already being sent. Wait a moment.', 409); doing.add(key); try { return await fn(); } finally { doing.delete(key); } };

  const live = () => db.items.filter((i) => i.target === 'ebay' && i.status === 'published' && i.listingId && !(i.startsAt && Date.parse(i.startsAt) > Date.now()));
  const find = (id) => live().find((i) => i.id === id) || (() => { throw new UserError('That listing isn\'t live on eBay.', 404); })();
  const need = () => { if (!ebay.connected) throw new UserError('Connect your eBay account in Settings first.', 409); };
  const more = () => { need(); if (!ebay.extra) throw new UserError('Log in to eBay again in Settings to allow this.', 409); };
  const act = () => { if (!isLive()) throw new UserError('Live publishing is off. Turn it on in Settings before you change anything on eBay.', 409); };
  const orders = () => keep('orders', () => ebay.orders());
  const talks = () => keep('talks', () => ebay.conversations());
  const talkOf = (id) => keep('talk:' + id, () => ebay.conversation(id));

  // ---- Order
  const itemOf = (l) => db.items.find((x) => x.id === l.sku || (x.listingId && x.target === 'ebay' && x.listingId === String(l.legacyItemId)));
  const stateOf = (o) => (cancelled(o) ? 'cancelled' : !PAID.includes(o.orderPaymentStatus) ? 'unpaid' : o.orderFulfillmentStatus === 'FULFILLED' ? 'sent' : 'ship');
  function orderOf(o) {
    const s = db.settings; const state = stateOf(o); const due = (o.lineItems || []).map((l) => l.lineItemFulfillmentInstructions?.shipByDate).filter((d) => Number.isFinite(Date.parse(d))).sort()[0] || null; const now = Date.now();
    let totalRm = 0; let costRm = 0; let known = true;
    const lines = (o.lineItems || []).map((l) => {
      const it = itemOf(l); const rm = amount(l, s.usdMyr); const qty = Number(l.quantity) || 1; if (rm === null) known = false; else totalRm += rm;
      const q = it ? tools.quote(it, []) : null; if (q?.ready) costRm += q.costRm * qty + (rm || 0) * ((s.usDutyPct || 0) / 100) * 1.045; else known = false;
      const have = it ? tools.stock(it.id) : null;
      return { title: str(l.title, 200), qty, itemId: it?.id || null, img: it?.listing.images[0] || it?.ebayResults[0]?.image || null, have, buy: state === 'ship' && it && have < qty ? { n: qty - have, url: it.shopeeUrl || null, rm: q?.buyRm ?? null } : null };
    });
    const real = toRm(o.totalMarketplaceFee, s.usdMyr); const feeRm = (real ?? (totalRm * s.ebayFeePct) / 100 + s.ebayFixedUsd * s.usdMyr) + (totalRm * s.ebayFxPct) / 100;
    return { id: str(o.orderId, 60), at: o.creationDate, state, lines, totalRm: round2(totalRm), profitRm: known && lines.length ? round2(totalRm - feeRm - costRm) : null, due, late: state === 'ship' && Boolean(due) && Date.parse(due) < now, soon: state === 'ship' && Boolean(due) && Date.parse(due) >= now && Date.parse(due) - now < 2 * 864e5 };
  }
  const orderList = async () => (await orders()).map(orderOf).sort((a, b) => (b.state === 'ship') - (a.state === 'ship') || (a.state === 'ship' ? String(a.due || '9').localeCompare(String(b.due || '9')) : String(b.at).localeCompare(String(a.at))));

  const cpass = createCpass({ db, save, tools, ebay, orders, orderOf, stateOf, itemOf, live, keep, quietly });

  // ---- Mesej
  // eBay tak beritahu siapa "kau" dalam perbualan. Nama kedai ada pada order; kalau tiada, ia nama yang muncul dalam semua perbualan.
  async function myName(list) {
    const shop = kept.get('orders')?.value?.find((o) => o.sellerId)?.sellerId; if (shop) return shop;
    const pairs = list.map((c) => [c.latestMessage?.senderUsername, c.latestMessage?.recipientUsername].filter(Boolean)).filter((x) => x.length === 2); if (pairs.length < 2) return null;
    const same = pairs[0].filter((n) => pairs.every((x) => x.includes(n))); return same.length === 1 ? same[0] : null;
  }
  async function talkList() {
    const [list] = await Promise.all([talks(), quietly(orders)]); const me = await myName(list);
    return list.map((c) => {
      const m = c.latestMessage || {}; const text = plain(m.messageBody); const mine = Boolean(me) && m.senderUsername === me; const with_ = me ? (mine ? m.recipientUsername : m.senderUsername) : null; const u = understand(text);
      const it = c.referenceType === 'LISTING' ? db.items.find((i) => i.listingId === String(c.referenceId)) : null; const at = m.createdDate || c.createdDate;
      // Tanpa nama kedai, app tak tahu siapa yang menulis dulu. Hanya mesej yang belum dibaca pasti daripada pembeli.
      const waiting = !mine && (Boolean(me) || Number(c.unreadCount) > 0) && !(Date.parse(db.talkDone?.[c.conversationId]) >= Date.parse(at));
      return { id: c.conversationId, waiting, who: with_ || c.conversationTitle || 'Buyer', title: it?.listing.title || c.conversationTitle || '', text: text.slice(0, 160), at: m.createdDate || c.createdDate, unread: Number(c.unreadCount) || 0, answered: mine, ...u, hours: Math.max(0, Math.round((Date.now() - Date.parse(m.createdDate || c.createdDate)) / 36e5)) };
    }).sort((a, b) => a.answered - b.answered || (b.unread > 0) - (a.unread > 0) || b.urgency - a.urgency || String(b.at).localeCompare(String(a.at)));
  }
  async function openTalk(id) {
    const list = await talks(); const c = list.find((x) => x.conversationId === id); if (!c) throw new UserError('That conversation wasn\'t found. Refresh the list.', 404);
    const got = await talkOf(id); await quietly(orders); const me = await myName(list);
    const msgs = got.map((m) => ({ me: me ? m.senderUsername === me : null, from: m.senderUsername || '', text: plain(m.messageBody).slice(0, 4000), at: m.createdDate, files: (m.messageMedia || []).length })).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const buyer = me ? got.map((m) => (m.senderUsername === me ? m.recipientUsername : m.senderUsername)).find(Boolean) : null;
    const item = c.referenceType === 'LISTING' ? db.items.find((i) => i.listingId === String(c.referenceId)) : null;
    const theirs = buyer ? (kept.get('orders')?.value || []).filter((o) => o.buyer?.username === buyer) : []; const near = theirs.find((o) => (o.lineItems || []).some((l) => String(l.legacyItemId) === String(c.referenceId))) || theirs[0];
    const order = near ? orderOf(near) : null;
    // Semua yang pembeli tulis sejak jawapan terakhir kau, bukan baris terakhir sahaja.
    const asked = msgs.slice(msgs.findLastIndex((m) => m.me === true) + 1); const said = asked.map((m) => m.text).join('\n'); const u = understand(said || msgs.findLast((m) => m.me !== true)?.text || ''); const last = msgs.at(-1)?.at || null;
    const l = item?.listing; const draft = draftReply(u.kind, { order, stock: l ? l.stock : null, duty: db.settings.usDutyPct > 0, details: Object.entries(l?.aspects || {}).filter(([k, v]) => v && !/^(?:upc|ean|isbn|mpn)$/i.test(k)), hours: last ? (Date.now() - Date.parse(last)) / 36e5 : 0, text: said });
    return { id, who: buyer || c.conversationTitle || 'Buyer', unread: Number(c.unreadCount) || 0, item: item ? { id: item.id, title: item.listing.title, price: item.listing.price, stock: item.listing.stock, details: item.listing.aspects || {} } : null, order, messages: msgs, asked, last, ...u, draft: draft.text, sure: draft.sure };
  }
  // Jawapan yang dah sedia untuk setiap pembeli yang menunggu. Kau luluskan atau edit; tiada apa dihantar di sini.
  async function replies(rows) {
    const wait = rows.filter((r) => r.waiting); const out = []; const queue = wait.slice(0, READY).map((r, i) => [r, i]);
    await Promise.all(Array.from({ length: 4 }, async () => { for (let x; (x = queue.shift());) {
      const [r, i] = x; const { value: c } = await quietly(() => openTalk(r.id));
      const base = { id: r.id, who: r.who, title: r.title, hours: r.hours, recent: r.hours <= MONTH };
      if (!c) { out[i] = { ...base, kind: r.kind, label: r.label, urgency: r.urgency, asked: [{ text: r.text, at: r.at, files: 0 }], last: r.at, order: null, draft: draftReply(r.kind, { hours: r.hours }).text, sure: false }; continue; }
      if (c.messages.at(-1)?.me) continue; // kau dah jawab di eBay
      out[i] = { ...base, kind: c.kind, label: c.label, urgency: c.urgency, asked: c.asked.slice(-4).map(({ text, at, files }) => ({ text, at, files })), last: c.last, order: c.order?.state || null, draft: c.draft, sure: c.sure };
    } }));
    return { ready: out.filter(Boolean), more: Math.max(0, wait.length - READY) };
  }

  // ---- Harga pesaing
  function advise(it) {
    const w = db.watch?.[it.id]; const q = tools.quote(it, w?.n ? [w.mid] : []); const price = it.listing.price; const row = { id: it.id, title: it.listing.title, img: it.listing.images[0] || null, url: it.listingUrl, price, profitRm: q.now?.profitRm ?? null, roiPct: q.now?.roiPct ?? null, breakEven: q.breakEven, spendRm: q.costRm, seen: w || null, gapPct: w?.n ? Math.round((price / w.mid - 1) * 100) : null };
    // Harga yang kau pilih sendiri dihormati: tak ditanda sebagai masalah, dan tak disuruh ubah lagi.
    if (it.ownPrice > 0 && it.ownPrice === price) return { ...row, level: 'own', say: !q.now ? 'You chose this price. Add your cost to see the profit.' : q.now.profitRm < 0 ? `You chose this price. It loses RM${Math.abs(q.now.profitRm).toFixed(2)} on each sale.` : `You chose this price. You keep RM${q.now.profitRm.toFixed(2)} on each sale.` };
    if (!w) return { ...row, level: 'none', say: 'Not checked yet.' };
    if (w.n < 2) return { ...row, level: 'none', say: w.n ? 'Only one similar listing was found, so there isn\'t enough to compare.' : 'No similar listings were found.' };
    if (!q.ready) return { ...row, level: 'none', say: 'Add your cost to see a safe price.' };
    if (q.now?.profitRm <= 0) return { ...row, level: 'bad', say: 'You lose money at this price.', to: q.low?.price ?? null };
    if (row.gapPct > 5) {
      const to = Math.max(q.low.price, round2(w.mid * 0.98));
      // Tak dapat ikut harga orang lain, tapi masih boleh turun sampai had untung kau.
      const least = tools.quote(it, []).low; const keep = !q.low.fits && least && least.price <= price - 0.5 ? least.price : null;
      if (keep) return { ...row, level: 'lower', to: keep, say: `Others sell for less than you can. US$${keep.toFixed(2)} is the lowest that still keeps your profit rules, so it helps but won't be the cheapest. A cheaper supplier would close the gap.` };
      return q.low.fits && to < price ? { ...row, level: 'lower', to, say: `Buyers usually pay less. US$${to.toFixed(2)} still keeps your profit rules.` } : { ...row, level: 'bad', say: 'You can\'t match the others and still keep your profit. Find a cheaper supplier, or unlist it.' };
    }
    if (row.gapPct < -30) return { ...row, level: 'raise', to: round2(w.mid * 0.85), say: 'Far below the others. You could earn more, and buyers may think it\'s a copy.' };
    return { ...row, level: 'ok', say: 'Your price is in line with the others.' };
  }
  async function look(it) {
    const { rows } = await sellersOf((q) => ebay.search(q), it.listing.title, new Set(db.items.map((i) => i.listingId && String(i.listingId)).filter(Boolean))); const was = db.watch?.[it.id];
    (db.watch ??= {})[it.id] = { at: new Date().toISOString(), n: rows.length, low: rows[0]?.totalUsd ?? null, mid: rows.length ? round2(averageUsd(rows.map((r) => r.totalUsd))) : null, top: rows.slice(0, 5).map((r) => ({ title: str(r.title, 120), url: r.url, usd: r.totalUsd })), was: was?.n ? { mid: was.mid, at: was.at } : null };
  }
  async function lookAll(list) {
    const queue = [...list].slice(0, WATCH); let stop = null; let n = 0;
    await Promise.all(Array.from({ length: 4 }, async () => { for (let it; !stop && (it = queue.shift());) { try { await look(it); n++; } catch (e) { if ([401, 403, 429].includes(e.status) || !n) stop = e; } } }));
    const ids = new Set(db.items.map((i) => i.id)); for (const id of Object.keys(db.watch || {})) if (!ids.has(id)) delete db.watch[id];
    save(); if (stop && !n) throw stop; return n;
  }
  // Sekali sehari, dan hanya membaca harga orang lain.
  function tick() {
    const day = nowLocal().slice(0, 10); if (checking || !ebay.hasKeys || !ebay.search || db.watchDay === day || !live().length) return null;
    db.watchDay = day; save(); checking = lookAll(live()).catch(() => {}).finally(() => { checking = null; }); return checking;
  }

  // ---- Stok di eBay berbanding stok di tangan
  async function stockList() {
    const rows = await keep('offers', async () => { const out = {}; const queue = live().filter((i) => i.ebayOfferId).slice(0, 200); await Promise.all(Array.from({ length: 5 }, async () => { for (let it; (it = queue.shift());) out[it.id] = await quietly(() => ebay.offer(it.ebayOfferId)); })); return out; });
    return live().map((it) => {
      const o = rows[it.id]?.value; const have = tools.stock(it.id); const n = o?.quantity ?? null; const base = { id: it.id, title: it.listing.title, img: it.listing.images[0] || null, url: it.listingUrl, have, onEbay: n, error: rows[it.id]?.error || null };
      if (!o) return { ...base, level: 'none', say: rows[it.id]?.error || 'eBay didn\'t answer for this listing.' };
      if (!o.live) return { ...base, level: 'bad', say: 'This listing has ended on eBay.' };
      if (n === 0) return { ...base, level: have ? 'care' : 'bad', say: have ? `Sold out on eBay, but you have ${have} in hand.` : 'Sold out on eBay.', to: have || null };
      if (have < n) return { ...base, level: 'care', say: have ? `eBay offers ${n}, but you only have ${have}.` : 'You don\'t have this in hand yet. Buy it before a buyer does.', to: have || null };
      return { ...base, level: 'ok', say: 'Enough stock for what eBay offers.' };
    }).sort((a, b) => ['bad', 'care', 'none', 'ok'].indexOf(a.level) - ['bad', 'care', 'none', 'ok'].indexOf(b.level));
  }

  // ---- Analitik
  const traffic = () => keep('traffic', async () => (live().length ? ebay.traffic(live().map((i) => String(i.listingId))) : {}));
  const DAY = 864e5; const KL = 8 * 36e5; const HISTORY = 729; // hari: sejauh mana eBay simpan order
  // 90 hari terakhir sentiasa segar. Yang lebih lama jarang berubah, jadi disimpan 30 minit dan hanya diambil sejauh yang diperlukan.
  let past = null;
  async function ordersFrom(ms) {
    const recent = await orders(); const line = Date.now() - 89 * DAY; if (ms >= line) return recent;
    if (!past || past.from > ms || Date.now() - past.at > 6 * FRESH) past = { from: ms, at: Date.now(), list: await ebay.orders(ms, line) };
    const seen = new Set(recent.map((o) => o.orderId)); return [...recent, ...past.list.filter((o) => !seen.has(o.orderId))];
  }
  const paidList = (list) => list.filter((o) => PAID.includes(o.orderPaymentStatus) && !cancelled(o)).map(orderOf).map((o) => ({ ...o, local: nowLocal(new Date(o.at)) }));
  const sum = (xs) => ({ orders: xs.length, salesRm: round2(xs.reduce((n, o) => n + o.totalRm, 0)), units: xs.reduce((n, o) => n + o.lines.reduce((m, l) => m + l.qty, 0), 0), profitRm: round2(xs.reduce((n, o) => n + (o.profitRm || 0), 0)), unknown: xs.filter((o) => o.profitRm === null).length });
  // Jualan eBay untuk mana-mana tempoh, berbanding tempoh sebelumnya sampai tahap yang sama.
  async function sales(text) {
    const now = nowLocal(); const r = spanOf(text, now); const today = spanOf('today', now).start; const first = today - HISTORY * DAY; const s = slotsOf(r, { rm: 0, n: 0 }); const whole = r.prev >= first;
    const list = paidList(await ordersFrom((whole ? r.prev : Math.max(r.start, first)) - KL)); const mine = []; const old = []; const limit = new Date(s.prevEnd).toISOString().slice(0, 16);
    for (const o of list) { const b = s.now(o.local); const w = s.was(o.local); if (b) { mine.push(o); b.rm = round2(b.rm + o.totalRm); b.n++; } else if (w && whole) { w.before = round2(w.before + o.totalRm); if (o.local <= limit) old.push(o); } }
    const best = new Map(); for (const o of mine) for (const l of o.lines) { const b = best.get(l.title) || { title: l.title, itemId: l.itemId, units: 0 }; b.units += l.qty; best.set(l.title, b); }
    const week = new Date(today - 6 * DAY).toISOString().slice(0, 16);
    return { ...spanDates(r), at: now, buckets: s.buckets, now: sum(mine), before: whole ? sum(old) : null, since: r.start < first ? new Date(first).toISOString().slice(0, 10) : null, best: [...best.values()].sort((a, b) => b.units - a.units).slice(0, 8), paceRm: round2((list.filter((o) => o.local >= week).reduce((n, o) => n + o.totalRm, 0) / 7) * 30) };
  }
  async function analytics() {
    const [t, lv] = ebay.extra ? await Promise.all([quietly(traffic), quietly(() => keep('level', () => ebay.standards()))]) : [{}, {}]; const p = (lv.value || []).filter((x) => x.program === 'PROGRAM_US' || x.defaultProgram).find((x) => x.cycle?.cycleType === 'CURRENT') || lv.value?.[0];
    return { extra: Boolean(ebay.extra), level: p ? LEVEL[p.standardsLevel] || p.standardsLevel : null, trafficError: t.error || null,
      listings: t.value ? live().map((i) => { const x = t.value[i.listingId] || { shown: 0, views: 0, sold: 0 }; return { id: i.id, title: i.listing.title, ...x, ...reading(x, i) }; }).sort((a, b) => b.views - a.views) : null };
  }
  function reading(x, it) {
    const days = (Date.now() - Date.parse(it.publishedAt)) / 864e5; if (days < 7 && !x.sold) return { level: 'none', say: 'New. Give it a week before you judge it.' };
    if (x.sold) return { level: 'ok', say: 'Selling. Keep it in stock.' };
    if (x.shown < 100) return { level: 'care', say: 'Few people see it. Put the words buyers search for in the title, or promote it.' };
    if (x.views < x.shown * 0.005) return { level: 'care', say: 'Seen but rarely opened. Try a clearer first photo.' };
    if (x.views >= 20) return { level: 'care', say: 'Opened but not bought. Check the price against other sellers.' };
    return { level: 'none', say: 'Too early to tell.' };
  }

  // ---- Iklan
  function adRoom(it) {
    const q = tools.quote(it, []); if (!q.now) return null; const rev = q.now.revenueRm; const spare = q.now.profitRm;
    const top = Math.floor(((spare - Math.min(spare, q.goal.min * 0.5)) / rev) * 100); // iklan tak boleh makan lebih daripada separuh untung minimum kau
    return { revenueRm: rev, profitRm: spare, most: Math.max(0, Math.min(20, top)) };
  }
  function marketing() {
    return live().map((it) => {
      const l = it.listing; const t = kept.get('traffic')?.value?.[it.listingId]; const w = advise(it); const tips = [];
      if (l.title.length < 60) tips.push(`The title uses ${l.title.length} of 80 characters. Add the size, colour or model buyers search for.`);
      if (l.images.length < 5) tips.push(`${l.images.length ? `Only ${l.images.length}` : "No"} photo${l.images.length === 1 ? "" : "s"}. Aim for at least 5 of your own.`);
      if (Object.values(l.aspects || {}).filter(Boolean).length < 5) tips.push('Few item details are filled in, so buyers who filter won\'t find it.');
      if (w.level === 'lower' || w.level === 'raise') tips.push(`${w.level === 'lower' ? 'Lower' : 'Raise'} the price to about US$${w.to.toFixed(2)}.`);
      if (t && t.views >= 20 && !t.sold) tips.push(`${t.views} people opened it and nobody bought.`);
      const room = adRoom(it); const ad = db.ads?.[it.id] || null;
      return { id: it.id, title: l.title, img: l.images[0] || null, url: it.listingUrl, price: l.price, features: (it.facts?.features || []).slice(0, 4), tips, ad, room, suggest: room ? Math.min(5, room.most) : 0 };
    }).sort((a, b) => b.tips.length - a.tips.length);
  }

  // ---- Payout
  async function payouts() {
    const cash = (a) => (a ? { value: Number(a.value), currency: a.currency } : null);
    const [f, p] = await Promise.all([quietly(() => keep('funds', () => ebay.funds())), quietly(() => keep('payouts', () => ebay.payouts()))]); if (f.error && p.error) throw new Error(f.error);
    return { error: f.error || p.error || null, funds: f.value ? { total: cash(f.value.totalFunds), available: cash(f.value.availableFunds), processing: cash(f.value.processingFunds), hold: cash(f.value.fundsOnHold) } : null,
      payouts: (p.value || []).map((x) => ({ id: str(x.payoutId, 40), at: x.payoutDate, amount: cash(x.amount), status: str(x.payoutStatus, 40), note: str(x.payoutStatusDescription, 200), n: x.transactionCount ?? null })) };
  }

  // ---- Ringkasan untuk Dashboard: angka, dan apa yang patut dibuat dulu.
  async function summary() {
    const out = { connected: Boolean(ebay.connected), extra: Boolean(ebay.extra), active: live().length, sales: null, orders: null, ship: 0, late: 0, unread: null, replies: 0, prices: 0, stock: 0, cpass: null, ads: Object.keys(db.ads || {}).length, error: null, todo: [] }; const add = (rank, text, tab) => out.todo.push({ rank, text, tab }); const s = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
    if (out.connected) {
      const [o, t, k] = await Promise.all([quietly(orderList), out.extra ? quietly(talkList) : {}, quietly(stockList)]);
      if (o.value) {
        const month = o.value.filter((x) => ['ship', 'sent'].includes(x.state) && Date.now() - Date.parse(x.at) < 30 * 864e5); const ship = o.value.filter((x) => x.state === 'ship');
        Object.assign(out, { sales: round2(month.reduce((n, x) => n + x.totalRm, 0)), orders: month.length, ship: ship.length, late: ship.filter((x) => x.late).length }); const buy = ship.filter((x) => x.lines.some((l) => l.buy)).length;
        if (out.late) add(0, `${s(out.late, 'order')} past the shipping date`, 'order'); if (buy) add(1, `${s(buy, 'order')} for items you don't have in hand yet`, 'order'); else if (ship.length && !out.late) add(3, `${s(ship.length, 'order')} to ship`, 'order');
        out.cpass = cpass.brief(await orders()); if (out.cpass.short) add(2, 'Your Orange Connex balance won\'t cover the parcels waiting', 'cpass'); if (out.cpass.refuse) add(2, `${s(out.cpass.refuse, 'live listing')} Orange Connex may refuse to carry`, 'cpass');
      }
      if (t.value) { out.unread = t.value.reduce((n, x) => n + x.unread, 0); const wait = t.value.filter((x) => x.waiting && x.hours <= MONTH); out.replies = wait.length; const hot = wait.filter((x) => x.urgency === 3).length; if (hot) add(1, `${s(hot, 'buyer')} with a problem ${hot === 1 ? 'is' : 'are'} waiting for you`, 'mesej'); else if (wait.length) add(2, `${wait.length} ${wait.length === 1 ? 'reply' : 'replies'} ready for you to approve`, 'mesej'); }
      if (k.value) { const low = k.value.filter((x) => ['bad', 'care'].includes(x.level)); out.stock = low.length; if (low.length) add(4, `${s(low.length, 'live listing')} without enough stock`, 'stok'); }
      out.error = o.error || t.error || null;
    }
    const wrong = live().map(advise).filter((x) => ['lower', 'raise', 'bad'].includes(x.level)); out.prices = wrong.length; if (wrong.length) add(5, `${s(wrong.length, 'live price')} to review`, 'harga');
    out.todo.sort((a, b) => a.rank - b.rank); return out;
  }

  async function route(m, p, b) {
    if (!p.startsWith('/api/desk')) return null; const get = m === 'GET'; const post = m === 'POST';
    if (p === '/api/desk' && get) return summary();
    if (p === '/api/desk/refresh' && post) { forget(); return { ok: true }; }
    if (p === '/api/desk/messages' && get) { more(); const rows = await talkList(); return { hasClaude: Boolean(reader?.hasKey), auto: Boolean(reader?.hasKey) && db.settings.autoReply !== false, rows, ...await replies(rows) }; }
    if (p === '/api/desk/replies/auto' && post) { db.settings.autoReply = b.on === true; save(); return { ok: true }; }
    const t = /^\/api\/desk\/messages\/([^/]{1,300})(?:\/(send|read|write|done))?$/.exec(p);
    if (t) {
      more(); let id; try { id = decodeURIComponent(t[1]); } catch { throw new UserError('Not found.', 404); }
      if (get && !t[2]) return openTalk(id);
      if (!post) throw new UserError('Not found.', 404); const all = await talks(); if (!all.some((c) => c.conversationId === id)) throw new UserError('That conversation wasn\'t found. Refresh the list.', 404);
      if (t[2] === 'read') { await ebay.markRead(id); forget('talks'); return { ok: true }; }
      // Tak perlu dijawab. Yang disimpan hanya nombor perbualan dan masa mesejnya; mesej baru akan muncul semula.
      if (t[2] === 'done') { const known = new Set(all.map((c) => c.conversationId)); db.talkDone = Object.fromEntries(Object.entries({ ...db.talkDone, [id]: str(b.last, 40) }).filter(([k]) => known.has(k))); save(); return { ok: true }; }
      if (t[2] === 'write') {
        if (!reader?.hasKey) throw new UserError('Add your Claude API key in Settings first.'); const c = await openTalk(id); const o = c.order;
        const text = await reader.reply({ messages: c.messages.slice(-12).map((x) => ({ from: x.me === null ? 'unknown' : x.me ? 'seller' : 'buyer', text: x.text.slice(0, 1500) })), facts: { item: c.item ? { title: c.item.title, priceUsd: c.item.price, details: c.item.details, inStock: c.item.stock > 0 } : null, usImportChargesIncluded: db.settings.usDutyPct > 0, order: o ? { status: o.state === 'sent' ? 'shipped' : o.state === 'ship' ? 'paid, not shipped yet' : o.state, shipBy: o.due } : null, shipsFrom: 'Malaysia' } });
        return { text, warn: offEbay(text), last: c.last };
      }
      const text = String(b.text ?? '').trim(); if (!text) throw new UserError('Write a reply first.'); if (text.length > 2000) throw new UserError('eBay allows up to 2,000 characters.');
      const off = offEbay(text); if (off) throw new UserError(`This reply contains ${off}. eBay can restrict your account for that, so take it out.`);
      return once('m' + id, async () => {
        act();
        // Kau meluluskan jawapan untuk mesej yang kau baca. Kalau ada yang lebih baru, berhenti dulu.
        if (b.last) { forget('talks', 'talk:' + id); const newest = (await talkOf(id)).map((x) => x.createdDate).filter(Boolean).sort().at(-1); if (newest !== b.last) throw new UserError('There is a newer message in this conversation. Read it before you reply.', 409); }
        await ebay.sendMessage(id, text); await quietly(() => ebay.markRead(id)); forget('talks', 'talk:' + id); return { ok: true };
      });
    }
    if (p === '/api/desk/orders' && get) { need(); return { extra: Boolean(ebay.extra), rows: await orderList() }; }
    const sh = /^\/api\/desk\/orders\/([\w-]{1,60})\/ship$/.exec(p);
    if (sh && post) {
      more(); act(); const carrier = str(b.carrier, 40); const tracking = str(b.tracking, 60).replace(/[\s-]/g, ''); if (!carrier) throw new UserError('Enter the carrier.'); if (!/^[A-Za-z0-9]{6,50}$/.test(tracking)) throw new UserError('Tracking numbers only have letters and numbers. Check it again.');
      return once('o' + sh[1], async () => {
        forget('orders'); const o = (await orders()).find((x) => x.orderId === sh[1]); if (!o) throw new UserError('Order not found.', 404); if (stateOf(o) !== 'ship') throw new UserError('This order isn\'t waiting to be shipped.', 409);
        await ebay.ship(o.orderId, { carrier, tracking, lines: o.lineItems.map((l) => ({ lineItemId: l.lineItemId, quantity: Number(l.quantity) || 1 })) }); forget('orders'); return { ok: true };
      });
    }
    if (p === '/api/desk/cpass/allow' && post) return cpass.allow(b);
    if (/^\/api\/desk\/cpass(?:\/|$)/.test(p)) { need(); return cpass.route(m, p, b); }
    if (p === '/api/desk/analytics' && get) { need(); return analytics(); }
    const sp = /^\/api\/desk\/sales\/([\w~-]{3,24})$/.exec(p); if (sp && get) { need(); return sales(sp[1]); }
    if (p === '/api/desk/prices' && get) return { hasKeys: Boolean(ebay.hasKeys), rates: tools.rates(), rows: live().map(advise).sort((x, y) => ORDER.indexOf(x.level) - ORDER.indexOf(y.level)) };
    if (p === '/api/desk/prices/check' && post) { if (!ebay.hasKeys) throw new UserError('Add your eBay keys in Settings first.'); await checking; const n = await lookAll(b.id ? [find(b.id)] : live()); return { n }; }
    if (p === '/api/desk/prices/set' && post) {
      need(); act(); const it = find(b.id); const price = round2(Number(b.price)); if (!(price >= 0.99 && price <= 100000)) throw new UserError('Enter a valid price in US$.'); if (!it.ebayOfferId) throw new UserError('This listing can only be changed in Seller Hub.', 409);
      const app = advise(it).to === price; // harga cadangan app. Selain tu, harga pilihan pemilik: tiada had untung atau ROI
      return once('p' + it.id, async () => { await ebay.setOffer({ sku: it.id, offerId: it.ebayOfferId, price }); it.listing.price = price; it.autoPrice = null; it.ownPrice = app ? null : price; save(); forget('offers'); return advise(it); });
    }
    if (p === '/api/desk/stock' && get) { need(); return { rows: await stockList() }; }
    if (p === '/api/desk/stock' && post) {
      need(); act(); const it = find(b.id); const n = Number(b.quantity); if (!Number.isInteger(n) || n < 0 || n > 9999) throw new UserError('Enter a whole number, 0 or more.'); if (!it.ebayOfferId) throw new UserError('This listing can only be changed in Seller Hub.', 409);
      return once('q' + it.id, async () => { await ebay.setOffer({ sku: it.id, offerId: it.ebayOfferId, quantity: n }); it.listing.stock = n; save(); forget('offers'); return { ok: true }; });
    }
    if (p === '/api/desk/marketing' && get) { if (ebay.extra) await quietly(traffic); return { extra: Boolean(ebay.extra), rows: marketing() }; }
    if (p === '/api/desk/ads' && post) {
      more(); act(); const it = find(b.id); const pct = Math.round(Number(b.pct) * 10) / 10; if (!(pct >= 2 && pct <= 100)) throw new UserError('eBay\'s lowest ad rate is 2%.'); const room = adRoom(it);
      if (room && room.profitRm - (room.revenueRm * pct) / 100 <= 0) throw new UserError('That ad rate would use up all your profit.');
      return once('a' + it.id, async () => { if (db.ads?.[it.id]) throw new UserError('This listing is already promoted.', 409); const campaign = await ebay.promote(String(it.listingId), pct, `Price Compare ${it.id} ${Date.now().toString(36)}`); (db.ads ??= {})[it.id] = { campaign, pct, at: new Date().toISOString() }; save(); return { ok: true }; });
    }
    if (p === '/api/desk/ads/stop' && post) { more(); const ad = db.ads && Object.hasOwn(db.ads, String(b.id)) ? db.ads[b.id] : null; if (!ad) throw new UserError('This listing isn\'t promoted from here.', 404); return once('a' + b.id, async () => { await ebay.unpromote(ad.campaign); delete db.ads[b.id]; save(); return { ok: true }; }); }
    if (p === '/api/desk/payouts' && get) { more(); return payouts(); }
    throw new UserError('Not found.', 404);
  }
  return { route, tick, forget };
}
