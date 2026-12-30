import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { checkKind, checkSafety, POLICY, VOUCH } from '../lib/safety.js';
import { GUIDE, STEPS } from '../lib/guide.js';
import { analyse, decide, DEFAULT_SETTINGS as S, profitAt } from '../lib/pricing.js';
import { rateFor } from '../lib/shipping.js';
import { orderHealth } from '../lib/orders.js';

const kinds = (t) => { const k = checkKind(t); return [k.stop.map((x) => x.policy), k.care.map((x) => x.policy)]; };
const item = (l = {}, x = {}) => ({ id: 'A', name: 'Steel lunch box', target: 'ebay', decision: 'proceed', status: 'draft', facts: { features: [], box: [] }, ebayResults: [], ...x,
  listing: { title: 'Stainless Steel Lunch Box 1.2L Leakproof Two Layer Bento Silver', description: 'Ships from Malaysia. '.repeat(12), price: 30, stock: 1, aspects: { 'Country of Origin': 'China' }, images: ['/images/a.jpg', '/images/b.jpg', '/images/c.jpg', '/images/d.jpg'], ...l } });
const stops = (l, x, y) => checkSafety(item(l, x), y).stop.map((s) => s.policy);
const cares = (l, x, y) => checkSafety(item(l, x), y).care.map((s) => s.policy);

test('jenis barang: yang eBay larang dihalang', () => {
  for (const [t, p] of [['Relx vape pod', 'smoke'], ['Johnnie Walker Whisky 1L', 'drink'], ['Balisong stainless steel', 'knife'], ['Brass knuckles gold', 'weapon'], ['Chilli seeds 50pcs', 'plant'], ['Live plant philodendron', 'plant'], ['Antique ivory statue', 'animal'], ['Prescription medicine 10mg', 'drugs'], ['Skin bleaching cream', 'makeup'], ['WiFi jammer portable', 'device'], ['Clock hidden camera 4K', 'device'], ['Rolex replica watch', 'fake'], ['Mirror quality handbag', 'fake']]) assert.ok(kinds(t)[0].includes(p), t);
});
test('jenis barang: perkara biasa tak dihalang', () => {
  for (const t of ['Seed bead bracelet kit', 'Vintage cigarette case silver', 'Wine glass set of 4', 'Ivory colour hijab chiffon', 'Tiger print scarf', 'Seedling tray 72 cells', 'Butterfly brooch', 'Fake eyelashes 10 pairs', 'Apple slicer steel', 'Supreme quality batik sarong', 'Pocket mirror', 'Nunchaku toy foam', 'Camera strap leather', 'Clock wall vintage', 'Batik shirt men', 'Pewter mug Malaysia', 'Kris Allen CD', 'Proton Saga door handle']) assert.deepEqual(kinds(t)[0], [], t);
  for (const t of ['Batik shirt men', 'Pewter mug Malaysia', 'Wine glass set of 4', 'Tea set porcelain', 'Coffee mug', 'Battery cover for remote', 'Artificial orchid decor', 'Makeup bag', 'Fridge magnet KLCC', 'Knife sharpener', 'Honey colour scarf']) assert.deepEqual(kinds(t), [[], []], t);
  assert.deepEqual(kinds('Phone case for iPhone 15'), [[], []]); assert.ok(kinds('Nike running shoes')[1].includes('brand'));
  assert.ok(kinds('Bluetooth earphones TWS')[1].includes('device')); assert.ok(kinds('Kopi 200g')[1].includes('food')); assert.deepEqual(kinds('100% genuine Casio, not a replica')[0], []);
});
test('ubat, racun dan lampu kereta yang pernah terlepas ke dalam senarai AI', () => {
  for (const [t, p] of [["Men's Enlargement Massage 30ml", 'tainted'], ['Leech Herbal Oil 30ml', 'tainted'], ['Magic Man Tissues LONGER PERFORMANCE', 'tainted'], ['Juliet Eve Mirifica Bust Up', 'tainted'], ['Canesten V Cream 1% For Intimate Part Infection Antifungal Thrush Treatment', 'drugs'], ['YU YEE OIL Cap Limau Relief Baby Colic Stomach Wind 48ml', 'drugs'], ['1 X Namman Muay Thai Boxing Cream 100g', 'drugs'], ['1 X AGNESIA Hygiene Care 100g Antibacterial Dusting Body Powder', 'drugs'], ['Buds Soothing Organics Calming Rub Cream 30ml Baby Tummy Relief', 'drugs'], ['3 Bottle x Malaysia Leech Oil Minyak Lintah Men Enlargement', 'tainted'], ['Magic Mango Energy Herb Original Teariffic Sexual Sensation 2 Sachets', 'tainted'], ['Triple Power Leech Oil 30ML Organic For Men Penis Enlarge', 'tainted'], ['10 BOX Super Magic Man Antiseptic Tissue Longer Delayed Ejaculation (60 sachets)', 'tainted'], ['10 Boxes Antiseptic Magic Wet Tissue Longer Sex delay ejaculation - 60pcs', 'tainted'], ['100% Organic Leech Oil Triple Power Men Delay Bigger Size', 'tainted'], ['3 X 5ml 100% Gambir Sarawak Delay Gel Prolong Duration for Men\'s Enhancement', 'tainted'], ['NEW 3x 15g Bottle Lizard Control for Home & Vehicle', 'hazard'], ['Artink White Board Marker Pen White Board Ink Refill 500ml', 'hazard'], ['For Honda Accord Civic Rear Bumper CLEAR Halogen Fog Light Lamps', 'vehicle']]) assert.ok(kinds(t)[1].includes(p), t);
  for (const t of ['ACUSTOP CATAPLASMA 6 PCS / PACK [MALAYSIA]', '5 Pack ( 35 Patches ) LOCOA 40mg Transdermal Joint Pain Relief']) assert.ok(kinds(t)[0].includes('drugs'), t);
  for (const t of ['Gillette Styler 4-in-1 Men\'s Precision Beard Trimmer', 'Unisex cotton sarong', 'Time delay relay 12V']) assert.deepEqual(kinds(t), [[], []], t);
  for (const t of ['Sakura Gelly Roll Glaze Ink Pens 12', 'Artline 500A Whiteboard Marker Set 6 Colours Refillable', 'Boxing gloves 10oz', 'Oil Pastels 12 Colors Non-Toxic', 'Steel water bottle 750ml', 'Remote control holder', 'Custom rubber wheels 1/64 5 sets', 'Fountain pen ink 30ml', 'Corelle dinnerware set 12 piece']) assert.deepEqual(kinds(t), [[], []], t);
});
test('listing bersih lulus; hubungan luar dan pautan dihalang', () => {
  const ok = checkSafety(item()); assert.deepEqual([ok.level, ok.stop, ok.care, ok.tip], ['ok', [], [], []]);
  const d = (description) => stops({ description });
  for (const t of ['Email me at a.b@contoh.my', 'Call 012-345 6789', 'Hubungi +60 12 345 6789', 'WhatsApp me', 'Contact us on Telegram', 'Follow me on Instagram', 'Pay by bank transfer', 'WhatsApp: 6012']) assert.ok(d(t).includes('contact'), t);
  for (const t of ['See www.kedai.com', 'https://shopee.com.my/x', 'kedai-aku.com.my']) assert.ok(d(t).includes('link'), t);
  for (const t of ['Send me a message on eBay.', 'See https://www.ebay.com/itm/1', 'Watch shows WhatsApp messages', 'Barcode 9556001234567', 'Weight 1.2kg.Steel body', 'Model 0123456789012', 'Ready by 5 PM US time']) assert.deepEqual(d(t), [], t);
  assert.ok(stops({ aspects: { Notes: 'a@b.com' } }).includes('contact'), 'item specifics pun disemak');
  assert.deepEqual(checkSafety({ ...item(), target: 'shopee' }), null);
});
test('gambar orang lain, jenama kosong, listing berganda', () => {
  for (const u of ['https://down-my.img.susercontent.com/file/x', 'https://i.ebayimg.com/images/g/x/s-l1600.jpg', 'https://m.media-amazon.com/x.jpg', 'https://ae01.alicdn.com/x.jpg']) assert.ok(stops({ images: [u] }).includes('photo'), u);
  assert.ok(!stops({ images: ['https://gambar.contoh.my/x.jpg'] }).includes('photo'));
  const title = 'Baseus Encok Earphones Wired In Ear Black'; assert.ok(stops({ title }).includes('words')); assert.ok(!stops({ title, aspects: { Brand: 'Baseus' } }).includes('words')); assert.ok(!stops({ title: 'Ear Tips for Baseus Encok' }).includes('words'));
  assert.ok(!stops({ title: 'Apple Slicer Stainless Steel' }).length, 'perkataan biasa tak menghalang');
  assert.ok(cares({ title: 'iPhone 15 Case Clear' }).includes('words'));
  const other = { ...item(), id: 'B', status: 'published' }; assert.ok(stops({}, {}, { items: [other] }).includes('twice')); assert.ok(!stops({}, {}, { items: [{ ...other, status: 'draft' }] }).includes('twice'));
  assert.ok(cares({ title: 'Stainless Steel Lunch Box 1.2L Leakproof Two Layer Bento Blue' }, {}, { items: [other] }).includes('twice'));
});
test('stok, kuantiti, harga dan tajuk disalin', () => {
  assert.ok(cares({ stock: 4 }, {}, { stock: { moves: 1, onHand: 2 } }).includes('standards')); assert.ok(cares({ stock: 9 }).includes('limits')); assert.ok(!cares({ stock: 5 }).length);
  assert.ok(cares({ price: 10 }, {}, { market: 40 }).includes('fake')); assert.ok(!cares({ price: 30 }, {}, { market: 40 }).length);
  assert.ok(cares({}, { ebayResults: [{ title: item().listing.title.toUpperCase() }] }).includes('photo'));
  assert.ok(cares({ description: 'It relieves back pain. Malaysia' }).includes('drugs')); assert.ok(stops({ title: 'Herbal balm', description: 'Cures diabetes' }).includes('drugs'));
  assert.ok(cares({ description: 'Ships from USA' }).includes('place')); assert.ok(cares({ title: 'Pre-order lunch box' }).includes('presale'));
  for (const x of [...GUIDE.never, ...GUIDE.pace]) if (x.policy) assert.ok(POLICY[x.policy], x.policy);
});
test('FCC ID yang ditulis menutup amaran wayarles, ayat biasa tidak', () => {
  const title = 'Wireless Bluetooth Earphones In Ear Black With Charging Case'; assert.ok(cares({ title }).includes('device')); assert.ok(cares({ title, description: 'FCC ID printed on the box' }).includes('device')); assert.ok(!cares({ title, description: 'FCC ID: 2A482-CZ11' }).includes('device'));
});
test('sebelum teruskan: jenis barang sahaja, tiada janji diminta', () => {
  const r = checkSafety({ ...item({ description: 'a@b.com' }), decision: null, name: 'Vape juice' }); assert.equal(r.full, false); assert.deepEqual(r.stop.map((x) => x.policy), ['smoke']);
});

test('untung: promosi, tambahan bungkusan dan sasaran RM', () => {
  assert.equal(rateFor(0.3), 39.89); assert.equal(rateFor(0.3, 0, 5), 44.89); assert.equal(rateFor(0.3, 10, 5), 48.88);
  assert.ok(Math.abs(profitAt(50, 60, 'ebay', S).profitRm - profitAt(50, 60, 'ebay', { ...S, promoPct: 5 }).profitRm - 10) < 0.02);
  const it = { target: 'ebay', name: 'x', costRm: 20, shippingRm: 40, listing: {}, ebayResults: [{ totalUsd: 40 }] };
  const a = analyse(it, S); const same = analyse(it, { ...S, promoPct: 0, minProfitRm: 0, shipFlatRm: 0 }); assert.deepEqual(a.recommended, same.recommended);
  const b = analyse(it, { ...S, minProfitRm: 100 }); assert.ok(b.recommended.profitRm >= 100 && b.recommended.profitRm < 100.1); assert.equal(decide(it, b, { ...S, minProfitRm: 100 }).title, 'Profit is small');
  const none = { ...it, costRm: null }; const m = analyse(none, { ...S, minProfitRm: 100 }).budget; assert.ok(m.most < analyse(none, S).budget.most);
});

test('order: tarikh akhir hantar dan pembatalan oleh penjual', () => {
  const now = Date.parse('2026-12-29T00:00:00Z'); const o = (id, x) => ({ orderId: id, orderPaymentStatus: 'PAID', orderFulfillmentStatus: 'NOT_STARTED', buyer: { username: 'rahsia' }, lineItems: [{ title: id, lineItemFulfillmentInstructions: { shipByDate: x } }] });
  const h = orderHealth([o('lama', '2026-12-27T00:00:00Z'), o('esok', '2026-12-30T00:00:00Z'), o('jauh', '2027-01-09T00:00:00Z'), { ...o('siap', '2026-12-01T00:00:00Z'), orderFulfillmentStatus: 'FULFILLED' }, { ...o('batal'), orderPaymentStatus: 'FULLY_REFUNDED', cancelStatus: { cancelState: 'CANCELED', cancelRequests: [{ cancelInitiator: 'SELLER' }] } }, { ...o('pembeli'), cancelStatus: { cancelState: 'CANCELED', cancelRequests: [{ cancelInitiator: 'BUYER' }] } }, { ...o('belum'), orderPaymentStatus: 'PENDING' }], now);
  assert.deepEqual(h.ship.map((x) => [x.orderId, x.late, x.soon]), [['lama', true, false], ['esok', false, true], ['jauh', false, false]]); assert.equal(h.orders, 6); assert.equal(h.cancelled, 1); assert.equal(h.pct, 16.7); assert.ok(!JSON.stringify(h).includes('rahsia'));
});

test('app: langgar polisi tak boleh dihantar, janji gambar luput bila gambar bertukar, panduan disimpan', async (t) => {
  let sent = 0; const ebay = { hasKeys: false, canConnect: false, connected: true, publish: async () => { sent++; return { listingId: '1', url: 'https://www.ebay.com/itm/1' }; } };
  const app = createApp({ env: { PUBLISH_LIVE: 'ya' }, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'bh-')), ebay }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); app.close(); });
  const call = async (m, p, b) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api${p}`, { method: m, headers: { 'X-App': 'banding-harga' }, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  const l = { description: 'WhatsApp me 012-3456789', price: 60, stock: 1, images: ['https://contoh.test/a.jpg'] };
  const it = (await call('POST', '/items', { name: 'Kotak bekal', target: 'ebay', costRm: 10, packedKg: 0.3, listing: l })).body; const u = `/items/${it.id}`;
  let r = await call('PATCH', u, { vouch: { stock: true, photos: true, real: true, palsu: true } }); assert.deepEqual(r.body.vouch, { stock: true, photos: true, real: true });
  r = await call('POST', u + '/submit'); assert.equal(r.status, 400); assert.match(r.body.error, /phone number/);
  r = await call('PATCH', u, { listing: { description: 'Kotak bekal keluli' } }); assert.deepEqual(r.body.unsaid, []);
  r = await call('PATCH', u, { listing: { images: ['https://contoh.test/b.jpg'] } }); assert.deepEqual(r.body.unsaid, ['photos']); r = await call('POST', u + '/submit'); assert.match(r.body.error, /promises/);
  await call('PATCH', u, { vouch: { photos: true } }); r = await call('POST', u + '/submit'); assert.equal(r.body.status, 'pending'); r = await call('POST', u + '/approve', { hash: r.body.hash }); assert.equal(r.body.status, 'published'); assert.equal(sent, 1);
  assert.equal((await call('POST', '/guide', { step: 'x', done: true })).status, 404); await call('POST', '/guide', { step: STEPS[0], done: true });
  await call('POST', '/settings', { promoPct: 5, shipFlatRm: 5, minProfitRm: 150 }); const s = (await call('GET', '/state')).body; assert.deepEqual(s.settings.guide, [STEPS[0]]); assert.equal(s.settings.minProfitRm, 150); assert.deepEqual(Object.keys(s.vouch), Object.keys(VOUCH));
  assert.equal((await call('GET', '/guide')).body.setup.length, STEPS.length); await call('POST', '/guide', { step: STEPS[0], done: false }); assert.deepEqual((await call('GET', '/state')).body.settings.guide, []);
});
test('jenis barang sebenar daripada penjual Malaysia: yang berisiko ditanda, yang biasa tidak', () => {
  for (const [name, p] of [['Spirited (2022) 1-Disc New Box Set Sealed', 'fake'], ['The Cycle (2026) 1-BD', 'fake'], ['FBI Season 8 (2025) 3 Disc Set New Sealed Box Set', 'fake'], ['Veil Manga English Vol 1-7 End Complete Set', 'fake'],
    ['3 x Counterpain Red Warm Analgesic Balm Muscle Joint Pain Relief', 'drugs'], ['ROWATINEX CAPS For Renal & Urinary Tract', 'drugs'], ['MIRACLE WHITE 120,000mg BOOSTER 60 Caps', 'drugs'], ['Gambir Sarawak Men Sex Delay', 'drugs'], ['5Pack ( 35 Patches ) LOCOA 40mg Transdermal', 'drugs'], ['Linovera For Treatment Of Ulcers And Scar Repair 30ml', 'drugs'],
    ['MYKONOS DARK SECRET 100ml Extrait de Parfum', 'makeup'], ['Taylor Swift Wonderstruck EDP Spray', 'hazard'], ['Restoria Discreet Colour 250ml Restoring Cream Hair Treatment', 'makeup'], ['Samyang Jjajang BLACK BEAN Spicy Hot Chicken Ramen', 'food'],
    ['Maul: Shadow Lord (2026) 2-D', 'fake'], ["Widow's Bay Season 1 (2026) 2 New Sealed Box Set", 'fake'], ['Fight Night: The Million Dollar Heist (2024) Series', 'fake'], ['Haro Backtrail BMX Sticker Decals White bike Old School Reproduction SET', 'brand'], ['3 x 5ml Santen Hialid 0.1 Ophthalmic Solution', 'drugs'], ['BETADINE Adult Cold Defence Nasal Spray', 'drugs'], ['Eucerin Boosting Essence Hyaluronic Acid 100ml', 'makeup'], ['TARGET MAX Lizard Killer Gel Bait', 'hazard'], ['R242 Hotwheels Real Riders', 'brand'],
    ['HONOR X9d 5G 12GB+256GB Dual SIM Unlocked Android Cell Phone', 'device'], ['CurrentBody LED Light Therapy Mask', 'medical'], ['Clear White Rear Tail Light Lamp For Honda Civic', 'vehicle'], ['Redline PL-20 Decals Stickers Reproduction SET', 'brand'], ['Funny Car Sticker Barbie Large', 'brand']]) assert.ok(kinds(name)[1].includes(p), name + ' ' + JSON.stringify(kinds(name)));
  for (const [name, p] of [['Loki (2021–2023) – Complete TV Series - Fan Made', 'fake'], ['BLU RAY Cocoon (1985) Comedy/ Drama/ Sci-Fi - Fan Made', 'fake'], ['Coloured contact lenses 2pcs', 'medical'], ['Driver airbag cover Proton Saga', 'vehicle']]) assert.ok(kinds(name)[0].includes(p), name);
  for (const name of ['Sakura Gelly Roll Glaze Colour Set 12 Pens', 'Artline 5109A Big Nib Whiteboard Marker', 'ACS Seat Post Clamp Old School', 'Contact lens case', 'Air bag packing roll', 'Baseball caps 12 caps', 'Retro tumbler mug cream 240ml', 'Rear disc brake pads 2 disc', 'Mobile phone holder car', 'Songket clutch bag', 'Batik table runner', 'Rattan basket handmade', 'Steering Shaft Extension', 'Wooden congkak board', 'GT Mallet Stem 21.1mm BMX Old School', 'Oil Pastels 12 Colors', 'Silicone Candle Mold Gothic', '3D puzzle Petronas Tower', 'Batik scarf four seasons', 'Home made style rattan tray', 'Blank DVD-R 50 pack']) assert.deepEqual(kinds(name), [[], []], name);
});
