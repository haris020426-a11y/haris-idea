// Anggaran berat barang yang dah dibungkus, supaya kau tak perlu timbang dan taip satu demi satu.
// Semua angka dalam gram tanpa bungkusan: [paling ringan, biasa, paling berat].
// src = diambil dari berat yang diterbitkan kedai atau pengeluar (disemak 30 Dis 2026). Yang tiada src ialah anggaran biasa.

import { memo } from './memo.js';
const near = (words) => new RegExp(`(?<![a-z])(?:${words})(?:s|es)?(?![a-z])`, 'i');
const R = (words, low, typ, high, label, o = {}) => ({ re: near(words), low, typ, high, label, ...o });
const one = { n: () => 1 }; // berat dah dikira untuk satu pasang atau satu set
const src = { src: true };

// ---- Bilangan ----
const span = (t) => { const v = /(?<![a-z])vol(?:ume)?s?\.?\s*(\d{1,3})\s*(?:-|–|to)\s*(\d{1,3})(?!\d)/i.exec(t); return v && Number(v[2]) > Number(v[1]) ? Math.min(200, Number(v[2]) - Number(v[1]) + 1) : 0; }; // Vol 1-15 = 15 jilid
const NOT_COUNT = '(?![\\d\\w.]|\\s?(?:ft|feet|foot|inch|in|cm|mm|m|yards?)(?![a-z])|\\s?["”\'])'; // "12 inch x 80 ft" ialah ukuran
const COUNTS = [
  /^\s*(\d{1,2})\s?(?:[x×]|cans?|tins?|bottles?|boxes|bags?|tubs?)(?=\s)/i, /^\s*(\d{1,2})\s?[x×]\s?(?=\d+(?:\.\d+)?\s?(?:g|gm|ml)(?![a-z]))/i,
  /(?<![\w.])(\d{1,2})\s*(?:pcs|pc|pieces?|pairs?|packs?|sets?|pasang|keping|helai|biji|units?|in\s*1\s*pack)(?![a-z])/i,
  /(?:set|pack|box|bundle)\s*of\s*(\d{1,2})(?!\d)/i, new RegExp(`(?<![\\w.])x\\s?(\\d{1,2})${NOT_COUNT}`, 'i'),
];
export const count = memo((t) => { const v = span(t); if (v) return v; for (const re of COUNTS) { const m = re.exec(t); if (m) return Math.max(1, Math.min(50, Number(m[1]))); } return 1; });
const nth = (re, max) => (t) => { const m = re.exec(t); return m ? Math.min(max, Number(m[1])) : 0; };
const pens = (t) => nth(/(?<![\w.])(\d{1,3})\s*(?:pens?|markers?|colou?rs?|shades?)(?![a-z])/i, 100)(t) || count(t);
const books = (t) => span(t) || nth(/(?<![\w.])(\d{1,2})[\s-]*(?:books?|volumes?|vols?)(?![a-z])/i, 60)(t) || count(t);
const bricks = nth(/(?<![\w.])(\d{3,4})\s*(?:pcs|pieces?)(?![a-z])/i, 5000);
const plates = nth(/(?<![\w.])(\d{1,2})[\s-]*(?:pcs|pc|pieces?)(?![a-z])/i, 60);

// ---- Syarat tambahan ----
export const BIKE = /^(?!.*(?:motor|honda|yamaha|suzuki|kawasaki|toyota|nissan|proton)).*(?<![a-z])(?:bmx|mtb|bicycle|bike|cycling)(?![a-z])/i;
export const MOTO = /(?<![a-z])(?:motorcycle|motorbike|yamaha|kawasaki|suzuki|honda (?:c\d|cb|ct|ex|wave|cub)|vespa|modenas)/i;
const TINY = /1[:/]64(?!\d)|hot ?wheels|matchbox|mini ?gt|kaido|pop ?race|tomica/i;
// Set tayar dan rim kecil untuk kereta 1:64. Kereta 1:64 yang bertayar getah bukan set tayar.
const RIMS = { test: (t) => /(?<!hot )(?<![a-z])(?:wheels|tires?|tyres?|rims?|axles?)(?![a-z])/i.test(t) || /carrubber wheels/i.test(t) };
const isRims = { test: (t) => !BIKE.test(t) && (/(?<!\d)\d{1,2}\s*sets?(?![a-z])/i.test(t) || (/rubber|spoke|r\/r|gasser|axle/i.test(t) && !/die-?cast|mini ?gt|kaido|inno ?64|tarmac|tomica|premium/i.test(t))) && (TINY.test(t) || /rubber|spoke|real rid|r\/r|gasser|jdm/i.test(t)) };

// Barang khusus. Yang pertama padan menang, jadi yang lebih tepat di atas.
const RULES = [
  // 1:64. Berat set tayar dikira dari saiz: tayar 10 mm lebih kurang 0.7 g sebiji campur gandar.
  R('mouse ?pad|desk ?mat', 390, 700, 950, 'large desk mat', { also: /(?<![a-z])(?:xl|xxl|large|extended|diorama|900)/i, ...src }), // Corsair MM350 PRO XL 914 g, Trust XXL 665 g
  R('display (?:case|box)|showcase', 60, 130, 300, '1:64 display case', { also: TINY }),
  { re: RIMS, also: isRims, low: 2, typ: 4, high: 7, label: '1:64 wheel set' },
  R('mini ?gt|kaido(?: house)?|pop ?race|inno ?64|tarmac|demon king|can open hood', 110, 180, 230, 'boxed 1:64 model', src), // Target: 181 hingga 227 g berkotak
  R('1[:/]64(?!\\d)|hot ?wheels|matchbox|tomica|majorette', 35, 90, 230, '1:64 car'),
  // Basikal. kunstform.org: pedal 327-492 g, seat clamp 30 g, gyro kit 300 g, fork 780-1100 g, crank 885-1024 g + chainring 298 g
  R('rotor cup|cable guide', 15, 50, 120, 'small bicycle part'), R('end cap|end plug|bar plug', 8, 25, 60, 'pair of bar end plugs', one),
  R('gyro|rotor system', 150, 280, 350, 'BMX gyro kit', { also: /cable|kit|(?<![a-z])set(?![a-z])/i, ...one, ...src }), R('gyro|rotor system', 40, 130, 300, 'BMX gyro', one),
  R('fork stander|peg', 250, 450, 700, 'pair of BMX pegs', { also: BIKE, ...one }), R('fork', 780, 1000, 1150, 'BMX fork', { also: BIKE, ...src }), R('pedal', 327, 430, 520, 'pair of bicycle pedals', { also: BIKE, ...one, ...src }),
  R('seat (?:post )?clamp|bmx clamp', 25, 45, 90, 'bicycle seat clamp', src), R('seat ?post', 150, 320, 550, 'bicycle seat post'), R('stem', 250, 400, 650, 'bicycle stem', { also: BIKE }), R('brake lever', 80, 180, 350, 'brake lever'),
  R('brake shoe|brake pad', 40, 90, 160, 'set of bicycle brake pads', { also: BIKE, ...one }), R('disc brake|brake caliper', 250, 380, 600, 'bicycle disc brake', { also: BIKE, ...one }), R('brake cable', 30, 80, 150, 'bicycle cable', { also: BIKE }),
  R('bar end', 80, 130, 220, 'pair of bar ends', one), R('grip', 80, 120, 180, 'pair of handlebar grips', { also: BIKE, ...one }), R('crank(?: ?set)?', 885, 1250, 1900, 'bicycle crank set', { also: BIKE, ...one, ...src }),
  R('wheel ?set|mag wheel', 2200, 3200, 4500, 'pair of bicycle wheels', { also: BIKE, ...one, big: true }), R('pad set', 60, 120, 220, 'BMX pad set', { also: BIKE, ...one }), R('reflector', 30, 60, 120, 'reflector'),
  // Kereta dan motosikal. partsouq.com: MAF 68-80 g, injap VVT 242-435 g, window regulator 0.7-1.74 kg; autopartspro.co.uk: kabel klac 0.37-0.6 kg
  R('timing (?:belt )?cover|cam cover', 250, 500, 900, 'timing cover'), R('mass air ?flow(?: meter)?|maf(?: sensor)?|air ?flow meter', 68, 80, 150, 'air flow sensor', { ...one, ...src }),
  R('gasket|o-?ring|oil seal', 5, 20, 120, 'gasket'), R('vvt|oil control valve|timing valve|vtec solenoid', 120, 240, 440, 'oil control valve', src),
  R('(?:throttle|clutch|brake|speedo(?:meter)?) cable', 80, 150, 300, 'motorcycle cable', { also: MOTO }), R('clutch cable', 370, 560, 650, 'car clutch cable', src), R('(?:throttle|brake|speedo(?:meter)?) cable', 80, 250, 600, 'vehicle cable'),
  R('side marker|corner light|corner lamp|signal light|bumper light', 190, 350, 500, 'pair of marker lights', { ...one, ...src }), R('sway bar link|stabili[sz]er link|drop link', 310, 600, 1100, 'pair of sway bar links', one),
  R('coil shock spacer|coil spacer|strut spacer|lift spacer|lift kit', 300, 900, 1800, 'pair of spacers', one), R('(?:tailgate|security)(?: security)? lock', 400, 700, 1100, 'tailgate lock', one), R('window regulator', 700, 1500, 1750, 'window regulator', src), R('air duct|bumper duct|duct vent', 200, 500, 1000, 'air duct'),
  R('handle switch', 180, 300, 450, 'pair of handle switches', one), R('helmet (?:foam|liner|padding|inner)', 150, 250, 400, 'helmet lining', one), R('cap sticker|emblem sticker', 5, 12, 40, 'metal sticker'),
  // Jam. Seluruh G-Shock DW-5600 hanya 52 g, jadi tali dan bezelnya lebih ringan dari itu.
  R('keeper|strap loop|band loop', 2, 5, 15, 'watch strap loop'), R('watch buckle|strap buckle|clasp', 5, 12, 30, 'watch buckle'), R('(?:band|strap)[ a-z&,/+]{0,30}bezel|bezel[ a-z&,/+]{0,30}(?:band|strap)', 20, 35, 60, 'watch strap and bezel'), R('bezel', 8, 35, 80, 'watch bezel'),
  R('watch ?(?:band|strap)|(?:band|strap)', 15, 45, 120, 'watch strap', { also: /watch|casio|seiko|orient|g-?shock|garmin|(?:18|20|22|24) ?mm/i }), R('1[:/]6(?!\\d)', 2, 10, 60, '1:6 scale accessory', { also: /accessor|fit for|figure doll/i }),
  // Mainan
  R('smiski|sonny angel', 35, 42, 65, 'boxed mini figure', src), // 40 g sebiji dengan kotak: walmart.com, blinkbox.com.au
  R('beyblade', 180, 260, 420, 'Beyblade set', { also: /deck|(?<![a-z])set(?![a-z])|stadium/i, ...src }), R('beyblade', 60, 95, 115, 'Beyblade booster', src),
  R('building blocks?|building|brick|block set|model kit', 1, 1.5, 2, 'building block', { n: bricks, ...src }), R('mini ?figure', 3, 8, 20, 'building block figure', { also: /block|brick/i }), R('blind box|sealed box|mystery box', 60, 150, 900, 'blind box'),
  R('empty tin|tin box|tin / box', 60, 150, 300, 'empty tin'), R('puppet', 150, 280, 500, 'hand puppet'), R('string launcher|string shooter|rope launcher', 40, 100, 200, 'string launcher'), R('3d (?:printing )?pen', 50, 250, 500, '3D pen kit'),
  R('key ?chain|key ?ring|lanyard', 8, 30, 90, 'keychain'), R('miniature|diorama', 60, 200, 600, 'miniature model'), R('inflatable', 150, 350, 700, 'inflatable'),
  // Buku, alat tulis dan cetakan. thenile.co.nz dan booktopia.com.au: light novel 215-350 g; icecat: Stabilo 88 lebih kurang 7-8 g sebatang; unsharpen.com: Gelly Roll 9 g
  R('light novel', 215, 290, 360, 'light novel', { n: books, ...src }), R('white ?board marker', 12, 18, 25, 'whiteboard marker', { n: pens, add: 30 }), R('fountain pen', 20, 80, 300, 'fountain pen'),
  R('pastel|crayon|colou?r pencil', 80, 160, 350, 'art set', one), R('fine ?liner|gel pen|gelly roll|marker|highlighter|(?<!light )pen(?! (?:case|holder|cup|stand|drive|box|refill))', 6.5, 9, 14, 'pen', { n: pens, add: 30, ...src }),
  R('dvd|blu[- ]?ray|vcd|complete (?:tv )?series|tv series|(?:19|20)\\d\\d\\) \\d-?d', 70, 100, 150, 'disc'), R('name ?set|match details|iron-?on|flock|reproduction print', 5, 20, 60, 'shirt print'), R('acetate|mylar', 800, 1560, 2000, 'plastic film roll', { also: /roll/i, ...one }),
  // Rumah dan dapur. ikea.com: alas meja 0.32-0.89 kg; ebay.com dan toolusa.com: gunting 10 inci 218-340 g; bendera 3x5 kaki 82-190 g
  R('table ?cloth', 320, 680, 890, 'tablecloth', src), R('flag|bendera', 80, 130, 230, 'flag', src), R('shear', 218, 310, 400, 'tailor shears', src), R('paper (?:trimmer|cutter)', 1200, 2000, 3500, 'paper trimmer'), R('cutting (?:block|board)|chopping board', 400, 900, 1800, 'cutting board'), R('smart plug', 60, 110, 180, 'smart plug'),
  R('(?:brownie|divider|baking|cake)[ a-z0-9|&-]{0,24} pan', 430, 800, 1400, 'divided baking pan', one), R('dumpling|curry puff', 20, 40, 90, 'dumpling press'), R('bottle brush', 40, 90, 180, 'bottle brush'), R('midget|2 ?oz containers?', 10, 18, 30, 'mini container'), R('(?:lid|seal)', 30, 60, 110, 'food container lid', { also: /tupperware|container/i }),
  R('dinnerware|dinner set', 220, 290, 340, 'dinnerware piece', { n: plates, ...src }), // Corelle 12 keping: 3.7 kg berkotak
  // Kesihatan dan penjagaan diri
  R('effervescent', 60, 110, 200, 'tube of effervescent tablets'), R("tablet|capsule|caplet|softgel|\\d{2,3}['’]s", 20, 45, 110, 'box of tablets', { also: /\d\s?m?[mc]g|vitamin|mecobal|swelling|pain|joint|supplement|nerve|relief|treatment/i }),
  R('electric tooth ?brush', 100, 250, 450, 'electric toothbrush'), R('tooth ?brush', 14, 22, 35, 'toothbrush'), R('pacifier|teether', 12, 22, 60, 'pacifier'), R('shaver|trimmer|clipper|styler', 120, 270, 480, 'shaver or trimmer', { also: /electric|rechargeable|trimmer|styler|clipper|cordless/i }), R('razor', 40, 80, 160, 'razor'),
  R('reel seat', 15, 45, 90, 'reel seat'), R('root chip|dried root|longifolia', 80, 250, 1000, 'dried herbs'),
];

// Jenis umum. ref = isipadu (liter) untuk berat biasa itu; barang yang lebih besar dianggar lebih berat.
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
  T('mini fan|usb fan|handheld fan|kipas mini|kipas usb', 90, 220, 500, 'mini fan'), T('fan(?![- ]?(?:made|art|edit|club))|kipas', 1500, 3200, 6000, 'fan'), T('vacuum', 1000, 2800, 5500, 'vacuum'), T('iron|seterika', 700, 1200, 1900, 'iron'),
  T('lamp|lampu|led light', 150, 600, 1600, 'lamp'), T('candle|lilin', 120, 320, 700, 'candle'), T('photo frame|picture frame|bingkai', 200, 600, 1500, 'frame'),
  T('towel|tuala', 180, 420, 750, 'towel'), T('bed ?sheet|cadar|duvet cover', 700, 1300, 2200, 'bed sheet'), T('blanket|selimut|comforter', 700, 1500, 3000, 'blanket'), T('pillow ?case|cushion cover|sarung bantal', 70, 160, 320, 'pillowcase'), T('pillow|bantal|cushion', 400, 850, 1500, 'pillow'), T('curtain|langsir', 500, 1100, 2200, 'curtain'), T('rug|carpet|karpet|sejadah|prayer mat', 400, 900, 3000, 'mat'), T('yoga mat', 800, 1200, 2200, 'yoga mat'),
  T('umbrella|payung', 220, 400, 700, 'umbrella'), T('tent|khemah', 1500, 3000, 5500, 'tent'),
  T('plush|plushie|soft toy|stuffed toy|patung', 100, 280, 800, 'soft toy'), T('figure|figurine|action figure|funko', 120, 300, 900, 'figure'), T('board game|jigsaw|puzzle', 300, 850, 1600, 'game'), T('toy|mainan|diecast|die-cast|hot wheels', 50, 250, 900, 'toy'),
  T('lipstick|lip tint|lip balm|mascara|eyeliner', 10, 35, 80, 'make-up'), T('serum|toner|moisturi[sz]er|cream|krim|sunscreen|cleanser', 50, 140, 320, 'skincare'), T('perfume|minyak wangi|attar', 80, 300, 550, 'perfume'), T('soap|sabun', 80, 130, 300, 'soap'), T('shampoo|syampu', 200, 420, 900, 'shampoo'),
  T('coffee|kopi|tea|teh|snack|biscuit|biskut|chocolate|sambal|spice|rempah|kerepek|sauce|kicap', 100, 350, 1000, 'food'), T('vitamin|supplement|capsule', 60, 180, 450, 'supplement'),
  T('brake pad', 900, 1600, 2800, 'brake pads'), T('door lock|door handle', 250, 600, 1200, 'lock or handle'), T('gear knob', 120, 300, 600, 'gear knob'), T('steering wheel|stereng', 1300, 2200, 3500, 'steering wheel'), T('car mat|floor mat', 1500, 3000, 6000, 'car mats'),
  T('cordless drill|drill|gerudi', 900, 1800, 3200, 'drill'), T('screwdriver|spanner|wrench|plier|pemutar skru|playar', 80, 280, 900, 'hand tool'), T('tool ?kit|tool set', 600, 1800, 4500, 'tool set'),
  T('display (?:case|box)', 100, 300, 900, 'display case'), T('bezel', 10, 40, 120, 'watch bezel'), T('poster', 40, 100, 250, 'poster'),
  T('mou?ld', 40, 120, 350, 'craft mould'), T('pastel|crayon', 100, 250, 500, 'art set'), T('shear|scissor|gunting', 100, 250, 500, 'scissors'), T('basket|bakul', 150, 450, 1200, 'basket'), T('mini ?figure', 10, 40, 200, 'minifigure'),
  T('emblem|badge|logo', 10, 50, 150, 'badge'), T('patch|lapel pin|enamel pin|pin', 5, 20, 60, 'pin or patch'), T('magnet', 10, 40, 120, 'magnet'), T('sunglass|glasses|spectacle|eyewear', 40, 110, 220, 'glasses'), T('wig', 120, 250, 450, 'wig'), T('apron', 100, 200, 350, 'apron'), T('mask|topeng', 20, 60, 250, 'mask'),
  T('switch|sensor|relay|solenoid|valve', 30, 120, 350, 'small electrical part'), T('hose|pipe', 100, 300, 900, 'hose'), T('bearing|bushing', 20, 80, 300, 'bearing'), T('filter', 80, 250, 600, 'filter'), T('side mirror|mirror|cermin', 200, 600, 1500, 'mirror'), T('bulb|headlight|head ?lamp|tail ?light|fog light', 80, 400, 1800, 'vehicle light'), T('carburett?or', 500, 900, 1800, 'carburettor'), T('sprocket|pulley|gear set', 150, 450, 1000, 'gear or pulley'), T('screw|bolt|nut', 10, 60, 300, 'small hardware'), T('pump|pam', 200, 800, 2500, 'pump'),
  T('remote control|remote', 50, 110, 200, 'remote control'), T('battery|bateri', 20, 60, 400, 'battery'), T('calculator', 80, 150, 300, 'calculator'), T('cartridge|video game|game', 40, 110, 250, 'game'), T('magazine|majalah', 150, 350, 700, 'magazine'), T('holder|stand|rack|tray|organi[sz]er', 80, 300, 1000, 'holder or stand'), T('brush|berus', 20, 80, 250, 'brush'), T('statue|sculpture|ornament|decoration|decor', 80, 350, 1500, 'ornament'), T('incense|bakhoor|kemenyan', 60, 150, 350, 'incense'), T('grip tape|overgrip|badminton string|tali raket', 8, 30, 80, 'grip or string'),
  T('racket|racquet|raket', 80, 180, 400, 'racket'), T('football|basketball|bola', 300, 480, 700, 'ball'), T('fishing reel|mesin pancing', 200, 350, 750, 'fishing reel'), T('fishing lure|umpan', 8, 30, 100, 'lure'),
];

// Kumpulan utama kategori eBay, kalau nama barang tak memberitahu apa-apa.
const TOPS = [[/health|beauty/i, 20, 120, 500], [/jewel|watch/i, 5, 60, 250], [/stamp/i, 3, 20, 80], [/coin|paper money/i, 5, 40, 200], [/toy|hobb/i, 40, 250, 1000], [/sports? mem|trading card/i, 5, 60, 300], [/cloth|shoe|accessor/i, 80, 300, 1000], [/motor|vehicle|automotive/i, 50, 400, 1800],
  [/sporting/i, 50, 300, 1200], [/book|magazine/i, 150, 330, 900], [/cell phone/i, 20, 90, 300], [/video game/i, 60, 150, 600], [/music|movie|dvd/i, 70, 110, 300], [/craft/i, 30, 180, 700], [/baby/i, 20, 200, 900], [/pet/i, 50, 250, 1000], [/doll|bear/i, 100, 350, 900], [/home|garden/i, 80, 450, 1800], [/electronic|camera|computer/i, 60, 320, 1300], [/collectible|art|antique|pottery/i, 20, 250, 1200], [/business|industrial|instrument/i, 50, 400, 1800]];
const ANY = [50, 280, 900]; // tiada petunjuk langsung

const LIQUID = /(?<![a-z])(shampoo|syampu|serum|toner|cream|krim|lotion|losyen|perfume|minyak|oil|sauce|sos|kicap|sambal|honey|madu|juice|sunscreen|cleanser|soap|sabun|syrup|sirap|ink|paint|glue|spray|moisturi[sz]er|gel|drops?|solution|paste|toothpaste|balm|emulsion|roll-on|deodorant)(?![a-z])/i;
const VESSEL = /(?<![a-z])(bottle|botol|mug|cup|cawan|tumbler|flask|jar|container|bekas|pot|kettle|cooker|blender|thermos|jug|bag|lunch ?box|engine|motor|dispenser)s?(?![a-z])/i;
const GLASS = /(?<![a-z])(syrup|sirap|cough|oil|minyak|liniment|honey|madu|sauce|kicap)(?![a-z])/i;
const TUBE = /(?<![a-z])(cream|krim|gel|balm|ointment|salve|paste|powder|bedak|moisturi[sz]er|cleanser|lotion|liniment)(?![a-z])/i;
const NOT_WEIGHT = /(max(imum)?|up to|hingga|sampai|load|capacity|kapasiti|support|tahan|muatan|beban|hold|bear|for)\W*(of\W*)?$/i;
const G = { kg: 1000, kilogram: 1000, g: 1, gram: 1, gm: 1, oz: 28.35, ounce: 28.35, lb: 453.6, lbs: 453.6, pound: 453.6 };
const ML = /(?<![a-wyz0-9_.])(\d+(?:[.,]\d+)?)\s*(ml|l|litres?|liters?|liter)(?![a-z])/i;
const HEAVY = /(?<![a-wyz0-9_.])(\d+(?:[.,]\d+)?)\s*(kg|kilograms?|grams?|gm|g|oz|ounces?|lbs?|pounds?)(?![a-z])/gi;
const grams = (m) => Number(m[1].replace(',', '.')) * G[m[2].toLowerCase().replace(/^(kilogram|gram|ounce|pound)s$/, '$1')];
const round10 = (g) => Math.max(10, Math.ceil(g / 10 - 1e-9) * 10);
export const pack = (g) => round10(g * 1.1 + 40); // kotak, pembalut dan pita
const words = memo((s) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^\d+$/.test(w))));

// Berat yang penjual lain tulis di eBay, contohnya "250 g". null kalau tak masuk akal.
export function gramsIn(text) { const [m, x] = [...String(text || '').matchAll(HEAVY)]; const g = m ? Math.round((grams(m) + (/^(?:lb|pound)/i.test(m[2]) && /^o/i.test(x?.[2]) ? grams(x) : 0)) * 10) / 10 : 0; /* "1 lb 2 oz" */ return g >= 1 && g <= 30000 ? g : null; }

// Bahagian utama tajuk: "Strap for Casio" ialah tali, bukan jam.
export const mainPart = (t) => { const s = t.replace(/^[^a-z0-9]*(?:(?:fits?|for|new|nos|genuine)\s+)+/i, ''); return s.split(/(?<![a-z])(?:for|untuk|with|dengan|w\/|fits?|free)(?![a-z])/i)[0] || s; };
function byRule(part, full) { for (const r of RULES) { if (!r.re.test(part) || (r.also && !r.also.test(full))) continue; const n = (r.n || count)(full); if (n) return { ...r, times: n }; } return null; }
// Kata paling akhir biasanya barang itu sendiri; frasa panjang menang kalau bertindih.
function byType(part) {
  let hit = null;
  for (const t of TYPES) for (const m of part.matchAll(t.re)) { const end = m.index + m[0].length; if (!hit || end > hit.end || (end === hit.end && m[0].length > hit.len)) hit = { t, end, len: m[0].length }; }
  if (hit?.t.label === 'book') { const c = TYPES.find((t) => t.label === 'manga or comic volume'); if (new RegExp(c.re.source, 'i').test(part)) return c; } // "Manga ... Book" tetap manga
  return hit?.t || null;
}

// Jenis barang dari satu nama. Nama yang sama tak dibaca dua kali.
const read = memo((t) => { const m = mainPart(t); return byRule(m, t) || byType(m) || byRule(t, t) || byType(t); });

// Barang yang kau dah timbang, disusun ikut perkataan dalam namanya, supaya carian barang serupa tak perlu baca semuanya setiap kali.
export function weighed(items) {
  const list = []; const by = new Map();
  for (const o of items) if (o.packedKg > 0) { const w = words(o.name); const n = list.push({ o, size: w.size }) - 1; for (const x of w) { if (!by.has(x)) by.set(x, []); by.get(x).push(n); } }
  return { list, by };
}

// Teka berat siap bungkus. Susunan: berat yang tertulis, barang serupa yang kau dah timbang, isi padu cecair,
// barang khusus, jenis umum, berat dari listing eBay, kategori eBay, dan akhir sekali anggaran kasar. Sentiasa ada jawapan.
export function guessWeight(it, others = []) {
  const name = `${it.name} ${it.listing?.title && it.listing.title !== it.name ? it.listing.title : ''}`.trim(); const title = String(it.name);
  const text = [name, ...(it.facts?.features || [])].join(' . '); const kg = (g) => g / 1000;
  const out = (low, typ, high, sure, why, more) => ({ kg: kg(pack(typ)), low: kg(pack(low)), high: kg(pack(high)), sure, why, ...more });
  const n = count(name); const by = (k) => (k > 1 ? ` × ${k}` : ''); const ml = ML.exec(name); const wet = ml && (LIQUID.test(name) || (/^ml$/i.test(ml[2]) && !VESSEL.test(name))); // "2.4L" pada alat ganti ialah saiz enjin

  const spec = Object.entries(it.listing?.aspects || {}).find(([k]) => /^(item )?weight$/i.test(k));
  for (const [from, t] of [['the item weight you entered', spec?.[1]], ['the weight written in the product details', text]]) {
    if (!t) continue;
    for (const m of String(t).matchAll(HEAVY)) {
      const g = grams(m); const own = t === text; if (!(g >= 1 && g <= 60000)) continue;
      if (own && (NOT_WEIGHT.test(t.slice(Math.max(0, m.index - 14), m.index)) || (/^o/i.test(m[2]) && (ml || VESSEL.test(name))))) continue; // "2 oz container" ialah isi padu
      const k = own ? count(name) : 1; const tube = own && (g <= 60 || (g <= 250 && TUBE.test(name)));
      return tube ? out((g * 1.05 + 8) * k, (g * 1.15 + 12) * k, (g * 1.6 + 30) * k, 'good', `Based on ${from}: ${m[0].trim()}${by(k)}, plus its tube and packaging.`) : out(g * k, g * k, g * k * 1.25, 'good', `Based on ${from}: ${m[0].trim()}${by(k)}, plus packaging.`);
    }
  }

  const mine = words(title); let best = null; const pool = others.by ? others : weighed(others); const shared = new Map();
  for (const x of mine) for (const i of pool.by.get(x) || []) shared.set(i, (shared.get(i) || 0) + 1);
  for (const [i, same] of [...shared].filter(([, k]) => k >= 2).sort((a, b) => a[0] - b[0])) {
    const { o, size } = pool.list[i]; if (o.id === it.id) continue; const score = same / (mine.size + size - same || 1);
    if (score >= 0.5 && score > (best?.score || 0) && count(o.name) === count(title)) best = { score, o };
  }
  if (best) { const k = best.o.packedKg; return { kg: k, low: kg(round10(k * 850)), high: kg(round10(k * 1200)), sure: 'good', why: `Based on "${best.o.name.slice(0, 60)}", which you weighed at ${k} kg.` }; }

  const litres = ml ? Number(ml[1].replace(',', '.')) / (/^ml$/i.test(ml[2]) ? 1000 : 1) : 0;
  if (wet && litres > 0 && litres <= 20) {
    const v = litres * 1000; const [a, b] = /perfume|parfum|attar/i.test(name) ? [2.2, 90] : GLASS.test(name) && v <= 500 ? [1.3, 50] : /paste/i.test(name) ? [1.35, 20] : [1.1, v <= 20 ? 14 : 20];
    return out((v * 1.05 + 8) * n, (v * a + b) * n, (v * Math.max(1.6, a * 1.3) + Math.max(40, b * 1.4)) * n, 'fair', `Based on ${ml[0].trim()}${by(n)}, with its bottle or tube.`);
  }

  const est = (t, seen) => {
    if (!t) return null; const vol = t.ref && litres > 0 ? Math.min(3, Math.max(0.6, (litres / t.ref) ** 0.7)) : 1; const k = t.times || n; const add = k > 1 ? t.add || 0 : 0;
    return out(t.low * vol * k + add, t.typ * vol * k + add, t.high * vol * k + add, t.src && !seen ? 'fair' : 'rough', t.src && !seen ? `Based on weights shops publish: ${t.label}${by(k)}.` : `Based on a typical ${t.label}${t.ref && litres > 0 ? ` of ${ml[0].trim()}` : ''}${by(k)}${seen ? ', from its eBay category' : ''}.`, t.big && { big: true });
  };
  const typed = est(read(title));
  // Berat pada listing eBay asal. Diabaikan kalau jauh benar dari jenis barangnya: ramai penjual isi sembarangan.
  const g = it.fromSold?.g; if (g > 0 && (!typed || (pack(g) / 1000 >= typed.low / 2 && pack(g) / 1000 <= typed.high * 2))) return out(g, g, g * 1.3, 'fair', `Based on the item weight in the eBay listing: ${g >= 1000 ? `${g / 1000} kg` : `${g} g`}, plus packaging.`, typed?.big && { big: true });
  if (typed) return typed;
  const [top, leaf] = String(it.fromSold?.cat || '').split('|'); const kind = leaf && est(read(leaf), true); if (kind) return kind;
  const rough = top && TOPS.find(([re]) => re.test(top)); const [low, typ, high] = rough ? rough.slice(1) : ANY;
  return out(low * n, typ * n, high * n, 'low', `A rough guess${rough ? ` for ${top}` : ''}${by(n)}, because the name doesn't say what it weighs.`);
}
