// Kos pos eBay SpeedPAK (Orange Connex) dan anggaran berat barang. Dikongsi oleh server PC dan versi phone.

// Kadar Malaysia ke US, SpeedPAK via Quantium (ePAC), disemak satu demi satu di kalkulator rasmi Orange Connex.
// Dicaj ikut berat sebenar, dibundarkan ke atas ke band seterusnya.
export const RATES = {
  checked: '2026-12-28', service: 'eBay SpeedPAK via Quantium', maxKg: 5,
  link: 'https://globalshipping.orangeconnex.asia/my/serviceAndRate/rateCalculator',
  bands: [[0.05, 32.56], [0.1, 32.67], [0.2, 35.89], [0.3, 39.89], [0.4, 43.78], [0.5, 49.89], [0.6, 52.78], [0.7, 55.67], [0.8, 58.56], [0.9, 61.44], [1, 65.11],
    [1.1, 68], [1.2, 70.89], [1.3, 73.78], [1.4, 76.67], [1.5, 80.67], [1.6, 83.44], [1.7, 86.33], [1.8, 89.22], [1.9, 90.56], [2, 95.33],
    [2.5, 111], [3, 126.22], [3.5, 141.44], [4, 156.78], [4.5, 172.11], [5, 189.67]],
};
export function rateFor(kg, extraPct = 0, flatRm = 0) {
  const b = kg > 0 && RATES.bands.find(([max]) => kg <= max + 1e-9);
  return b ? Math.round(b[1] * (100 + (extraPct || 0)) + (flatRm || 0) * 100) / 100 : null;
}

// Berat biasa tanpa bungkusan dalam gram: [paling ringan, biasa, paling berat]. Anggaran sahaja.
// ref = isipadu (liter) untuk berat biasa itu; barang yang lebih besar dianggar lebih berat.
const T = (words, low, typ, high, label, ref) => ({ re: new RegExp(`(?<![a-z])(?:${words})(?:s|es)?(?![a-z])`, 'gi'), low, typ, high, label, ref });
const TYPES = [
  T('screen protector|tempered glass', 20, 60, 120, 'screen protector'), T('phone case|phone cover|casing|iphone case|airpods? case', 20, 45, 120, 'phone case'),
  T('power ?bank', 150, 280, 550, 'power bank'), T('charger|adapter|adaptor', 50, 110, 250, 'charger'), T('cable|kabel', 25, 60, 180, 'cable'),
  T('ear ?bud|ear ?phone|airpod', 25, 80, 160, 'earphones'), T('head ?phone|headset', 180, 320, 600, 'headphones'), T('bluetooth speaker|speaker', 200, 600, 2000, 'speaker'),
  T('keyboard', 400, 850, 1500, 'keyboard'), T('mouse ?pad', 80, 200, 600, 'mouse pad'), T('mouse', 70, 130, 220, 'mouse'), T('tripod', 200, 700, 1800, 'tripod'),
  T('camera lens|lens', 150, 450, 1200, 'camera lens'), T('camera|kamera', 200, 550, 1200, 'camera'),
  T('smart ?watch|watch|jam tangan', 50, 130, 300, 'watch'), T('wall clock|jam dinding', 400, 900, 1800, 'wall clock'),
  T('necklace|bracelet|earring|ring|rantai leher|gelang|cincin|anting|brooch|kerongsang', 5, 25, 80, 'jewellery'), T('key ?chain|key ?ring', 10, 35, 90, 'keychain'),
  T('sticker|decal|postcard', 5, 25, 80, 'sticker'), T('stamp|coin|banknote|syiling|duit lama', 3, 20, 80, 'collectible'), T('trading card|pokemon card|photo ?card|tcg', 3, 20, 120, 'card'),
  T('t-?shirt|tee|baju|blouse|shirt|kemeja|jersey|jersi', 130, 230, 380, 'shirt'), T('hoodie|sweater|sweatshirt', 400, 620, 950, 'hoodie'), T('jacket|jaket|coat', 450, 850, 1600, 'jacket'),
  T('jeans|pants|trouser|seluar', 250, 480, 800, 'trousers'), T('shorts|skirt|skirts', 130, 230, 400, 'shorts or skirt'), T('dress|jubah|abaya|kurung|kebaya|sari', 250, 480, 900, 'dress'),
  T('hijab|tudung|shawl|scarf|selendang', 60, 140, 260, 'scarf'), T('sarong|sarung|kain batik|batik|songket|pelikat', 200, 350, 900, 'fabric'),
  T('sock|stokin|underwear|bra|glove|sarung tangan', 30, 70, 160, 'small clothing'), T('cap|hat|topi|songkok|beanie', 60, 120, 260, 'hat'),
  T('sandal|slipper|selipar', 250, 480, 800, 'sandals'), T('shoe|sneaker|kasut|boot', 550, 950, 1700, 'shoes'),
  T('back ?pack|beg galas|school bag', 400, 800, 1500, 'backpack'), T('wallet|purse|dompet', 60, 140, 260, 'wallet'), T('hand ?bag|tote bag|sling bag|beg|bag', 200, 480, 1100, 'bag'), T('belt|tali pinggang', 120, 230, 400, 'belt'),
  T('note ?book|buku nota|journal', 120, 280, 550, 'notebook'), T('manga|komik|comics?|(?:manga|comic) books?', 120, 190, 450, 'manga or comic volume'), T('book|buku|novel', 180, 380, 900, 'book'), T('pen|pencil|marker', 10, 40, 150, 'pen'),
  T('lunch ?box|bento|bekal|food container|bekas makanan', 250, 450, 900, 'lunch box', 1.2), T('tumbler|flask|thermos|termos|water bottle|botol air|botol', 180, 350, 700, 'bottle', 0.6),
  T('mug|cup|cawan', 200, 380, 550, 'mug'), T('plate|pinggan|bowl|mangkuk', 250, 500, 1100, 'plate or bowl'), T('cutlery|spoon|fork|sudu|garfu|chopstick', 40, 140, 450, 'cutlery'),
  T('knife|pisau|cleaver|parang', 100, 280, 700, 'knife'), T('frying pan|wok|kuali|pan', 700, 1300, 2500, 'pan'), T('cooking pot|saucepan|periuk', 800, 1900, 3800, 'pot', 3),
  T('kettle|cerek', 700, 1100, 1800, 'kettle', 1.7), T('rice cooker|periuk nasi', 1800, 2900, 4800, 'rice cooker'), T('air fryer', 3500, 5200, 7500, 'air fryer'), T('blender|juicer|mixer', 900, 2600, 4500, 'blender'),
  T('mini fan|usb fan|handheld fan|kipas mini|kipas usb', 90, 220, 500, 'mini fan'), T('fan|kipas', 1500, 3200, 6000, 'fan'), T('vacuum', 1000, 2800, 5500, 'vacuum'), T('iron|seterika', 700, 1200, 1900, 'iron'),
  T('lamp|lampu|led light', 150, 600, 1600, 'lamp'), T('candle|lilin', 120, 320, 700, 'candle'), T('photo frame|picture frame|bingkai', 200, 600, 1500, 'frame'),
  T('towel|tuala', 180, 420, 750, 'towel'), T('bed ?sheet|cadar|duvet cover', 700, 1300, 2200, 'bed sheet'), T('blanket|selimut|comforter', 700, 1500, 3000, 'blanket'), T('pillow ?case|cushion cover|sarung bantal', 70, 160, 320, 'pillowcase'), T('pillow|bantal|cushion', 400, 850, 1500, 'pillow'), T('curtain|langsir', 500, 1100, 2200, 'curtain'), T('rug|carpet|karpet|sejadah|prayer mat', 400, 900, 3000, 'mat'), T('yoga mat', 800, 1200, 2200, 'yoga mat'),
  T('umbrella|payung', 220, 400, 700, 'umbrella'), T('tent|khemah', 1500, 3000, 5500, 'tent'),
  T('plush|plushie|soft toy|stuffed toy|patung', 100, 280, 800, 'soft toy'), T('figure|figurine|action figure|funko', 120, 300, 900, 'figure'), T('board game|jigsaw|puzzle', 300, 850, 1600, 'game'), T('toy|mainan|diecast|die-cast|hot wheels', 50, 250, 900, 'toy'),
  T('lipstick|lip tint|lip balm|mascara|eyeliner', 10, 35, 80, 'make-up'), T('serum|toner|moisturi[sz]er|cream|krim|sunscreen|cleanser', 50, 140, 320, 'skincare'), T('perfume|minyak wangi|attar', 80, 300, 550, 'perfume'), T('soap|sabun', 80, 130, 300, 'soap'), T('shampoo|syampu', 200, 420, 900, 'shampoo'),
  T('coffee|kopi|tea|teh|snack|biscuit|biskut|chocolate|sambal|spice|rempah|kerepek|sauce|kicap', 100, 350, 1000, 'food'), T('vitamin|supplement|capsule', 60, 180, 450, 'supplement'),
  T('brake pad', 900, 1600, 2800, 'brake pads'), T('door lock|door handle', 250, 600, 1200, 'lock or handle'), T('gear knob', 120, 300, 600, 'gear knob'), T('steering wheel|stereng', 1300, 2200, 3500, 'steering wheel'), T('car mat|floor mat', 1500, 3000, 6000, 'car mats'),
  T('cordless drill|drill|gerudi', 900, 1800, 3200, 'drill'), T('screwdriver|spanner|wrench|plier|pemutar skru|playar', 80, 280, 900, 'hand tool'), T('tool ?kit|tool set', 600, 1800, 4500, 'tool set'),
  T('1[:/]64', 20, 60, 250, '1:64 scale item'), T('display (?:case|box)', 100, 300, 900, 'display case'), T('bezel', 10, 40, 120, 'watch bezel'), T('poster', 40, 100, 250, 'poster'),
  T('seat (?:post )?clamp', 40, 80, 160, 'bicycle seat clamp'), T('seat ?post', 200, 350, 600, 'bicycle seat post'), T('(?:handle ?bar|handle|bmx|quill|mallet) stem', 250, 400, 650, 'bicycle stem'), T('gyro rotor', 100, 200, 350, 'bicycle gyro'), T('brake lever', 80, 180, 350, 'brake lever'),
  T('mou?ld', 40, 120, 350, 'craft mould'), T('pastel|crayon', 100, 250, 500, 'art set'), T('shear|scissor|gunting', 100, 250, 500, 'scissors'), T('basket|bakul', 150, 450, 1200, 'basket'), T('mini ?figure', 10, 60, 300, 'minifigure'),
  T('racket|racquet|raket', 80, 180, 400, 'racket'), T('football|basketball|bola', 300, 480, 700, 'ball'), T('fishing reel|mesin pancing', 200, 350, 750, 'fishing reel'), T('fishing lure|umpan', 8, 30, 100, 'lure'),
];
const LIQUID = /(?<![a-z])(shampoo|syampu|serum|toner|cream|krim|lotion|losyen|perfume|minyak|oil|sauce|sos|kicap|sambal|honey|madu|juice|sunscreen|cleanser|soap|sabun|syrup|sirap|ink|paint|glue|spray|moisturi[sz]er)(?![a-z])/i;
const NOT_WEIGHT = /(max(imum)?|up to|hingga|sampai|load|capacity|kapasiti|support|tahan|muatan|beban|hold|bear|for)\W*(of\W*)?$/i;
const G = { kg: 1000, kilogram: 1000, g: 1, gram: 1, gm: 1, oz: 28.35, lb: 453.6, lbs: 453.6 };
const count = (t) => {
  const v = /(?<![a-z])vol(?:ume)?s?\.?\s*(\d{1,3})\s*(?:-|–|to)\s*(\d{1,3})(?!\d)/i.exec(t); // set buku: Vol 1-15 = 15 jilid
  if (v && Number(v[2]) > Number(v[1])) return Math.min(200, Number(v[2]) - Number(v[1]) + 1);
  const m = /^\s*(\d{1,2})\s?(?:[x×]|cans?|tins?|bottles?|boxes|bags?|tubs?)(?=\s)/i.exec(t) || /(?<![\w.])(\d{1,2})\s*(?:pcs|pc|pieces?|pairs?|packs?|pasang|keping|helai|biji|units?|in\s*1\s*pack)(?![a-z])/i.exec(t) || /(?:set|pack|box|bundle)\s*of\s*(\d{1,2})(?!\d)/i.exec(t) || /(?<![\w.])x\s?(\d{1,2})(?![\d\w.])/i.exec(t);
  return m ? Math.max(1, Math.min(50, Number(m[1]))) : 1;
};
const round10 = (g) => Math.max(10, Math.ceil(g / 10 - 1e-9) * 10);
const pack = (g) => round10(g * 1.1 + 40); // kotak, pembalut dan pita
const words = (s) => new Set(String(s).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^\d+$/.test(w)));

// Teka berat siap bungkus. Susunan: berat yang tertulis, barang serupa yang kau dah sahkan, kemudian jenis barang.
export function guessWeight(it, others = []) {
  const name = `${it.name} ${it.listing?.title && it.listing.title !== it.name ? it.listing.title : ''}`;
  const text = [name, ...(it.facts?.features || [])].join(' . ');
  const kg = (g) => g / 1000;
  const out = (low, typ, high, sure, why) => ({ kg: kg(pack(typ)), low: kg(pack(low)), high: kg(pack(high)), sure, why });

  const spec = Object.entries(it.listing?.aspects || {}).find(([k]) => /^(item )?weight$/i.test(k));
  for (const [src, t] of [['the item weight you entered', spec?.[1]], ['the weight written in the product details', text]]) {
    if (!t) continue;
    for (const m of String(t).matchAll(/(?<![\w.])(\d+(?:[.,]\d+)?)\s*(kg|kilogram|grams?|gm|g|oz|lbs?)(?![a-z])/gi)) {
      const g = Number(m[1].replace(',', '.')) * G[m[2].toLowerCase().replace('grams', 'gram')];
      if (!(g >= 1 && g <= 60000) || (t === text && NOT_WEIGHT.test(t.slice(Math.max(0, m.index - 14), m.index)))) continue;
      const n = t === text ? count(name) : 1;
      return out(g * n, g * n, g * n * 1.25, 'good', `Based on ${src}: ${m[0].trim()}${n > 1 ? ` × ${n}` : ''}, plus packaging.`);
    }
  }

  const mine = words(it.name); let best = null;
  for (const o of others) {
    if (o.id === it.id || !(o.packedKg > 0)) continue;
    const w = words(o.name); const same = [...mine].filter((x) => w.has(x)).length; const score = same / (mine.size + w.size - same || 1);
    if (same >= 2 && score >= 0.5 && score > (best?.score || 0) && count(o.name) === count(it.name)) best = { score, o };
  }
  if (best) { const k = best.o.packedKg; return { kg: k, low: kg(round10(k * 850)), high: kg(round10(k * 1200)), sure: 'good', why: `Based on "${best.o.name.slice(0, 60)}", which you weighed at ${k} kg.` }; }

  const n = count(name); const times = n > 1 ? ` × ${n}` : '';
  const ml = /(?<![\w.])(\d+(?:[.,]\d+)?)\s*(ml|l|litres?|liters?|liter)(?![a-z])/i.exec(name);
  const litres = ml ? Number(ml[1].replace(',', '.')) / (/^ml$/i.test(ml[2]) ? 1000 : 1) : 0;
  if (litres > 0 && litres <= 20 && LIQUID.test(name)) { const g = litres * 1000; return out(g * 1.05 * n, g * 1.2 * n, g * 1.6 * n, 'fair', `Based on ${ml[0].trim()} of liquid${times} and its bottle.`); }

  // Kata paling akhir dalam nama biasanya barang itu sendiri; frasa panjang menang kalau bertindih.
  let hit = null;
  for (const t of TYPES) for (const m of String(it.name).matchAll(t.re)) {
    const end = m.index + m[0].length; const main = !/(?<![a-z])(for|untuk|with|dengan|fit|fits)(?![a-z])/i.test(it.name.slice(0, m.index));
    if (!hit || main > hit.main || (main === hit.main && (end > hit.end || (end === hit.end && m[0].length > hit.len)))) hit = { t, main, end, len: m[0].length };
  }
  const comic = hit?.t.label === 'book' && TYPES.find((t) => t.label === 'manga or comic volume' && t.re && new RegExp(t.re.source, 'i').test(it.name)); if (comic) hit.t = comic; // "Manga ... Book" tetap manga
  if (hit) {
    const { t } = hit; const k = t.ref && litres > 0 ? Math.min(3, Math.max(0.6, (litres / t.ref) ** 0.7)) : 1;
    return out(t.low * k * n, t.typ * k * n, t.high * k * n, 'rough', `Based on a typical ${t.label}${t.ref && litres > 0 ? ` of ${ml[0].trim()}` : ''}${times}. Weigh it to be sure.`);
  }
  return null;
}

// Berat yang dipakai untuk kiraan: yang kau sahkan, atau tekaan yang ditanda jelas sebagai tekaan.
export function shipFor(it, s, others) {
  if (it.target !== 'ebay') return null;
  const guess = guessWeight(it, others); const confirmed = it.packedKg > 0;
  const kg = confirmed ? it.packedKg : guess?.kg ?? null; const x = s.shipExtraPct; const y = s.shipFlatRm;
  const rate = kg === null ? null : rateFor(kg, x, y);
  return { kg, confirmed, guess, rateRm: rate, over: kg !== null && rate === null,
    range: !confirmed && guess ? [rateFor(guess.low, x, y), rateFor(guess.high, x, y)] : null, manual: it.shippingRm != null };
}
