// Semakan keselamatan eBay: tunjuk apa yang boleh buat listing dibuang atau akaun disekat, sebelum kau luluskan.
// Setiap peraturan ikut halaman polisi eBay sendiri (disemak 29 Dis 2026). Ini semakan perkataan, bukan jaminan daripada eBay.
import { memo } from './memo.js';
import { carryOf } from './carry.js';
const HELP = 'https://www.ebay.com/help/';
const P = (path, name) => ({ name, url: HELP + path });
export const POLICY = {
  carrier: { name: 'Orange Connex list', url: 'https://globalshipping.orangeconnex.asia/my/prohibitedGuide' }, // bukan peraturan eBay: senarai pembawa di sebalik CPaSS, dibaca 2 Jan 2027
  fake: P('policies/prohibited-restricted-items/counterfeit-item-policy?id=4276', 'Counterfeit policy'),
  brand: P('policies/listing-policies/selling-policies/intellectual-property-vero-program?id=4349', 'Intellectual property policy'),
  photo: P('policies/listing-policies/images-text-policy?id=4240', 'Images, videos and text policy'),
  contact: P('policies/payment-policies/offers-buy-sell-outside-ebay-policy?id=4272', 'Selling outside eBay policy'),
  link: P('policies/listing-policies/links-policy?id=4248', 'Links policy'),
  words: P('policies/listing-policies/search-browse-manipulation-policy?id=4243', 'Search manipulation policy'),
  twice: P('policies/listing-policies/duplicate-listings-policy?id=4255', 'Duplicate listings policy'),
  presale: P('policies/listing-policies/presale-listings-policy?id=4252', 'Presale policy'),
  place: P('policies/listing-policies/item-location-misrepresentation-policy?id=4244', 'Item location policy'),
  drop: P('selling/posting-items/setting-postage-options/drop-shipping?id=4176', 'Dropshipping rules'),
  standards: P('policies/selling-policies/seller-standards-policy?id=4347', 'Seller standards policy'),
  limits: P('selling/listings/selling-limits?id=4107', 'Selling limits'),
  accounts: P('policies/identity-policies/multiple-accounts-policy?id=4232', 'Multiple accounts policy'),
  drugs: P('policies/prohibited-restricted-items/prescription-overthecounter-drugs-policy?id=5048', 'Drugs and supplements policy'),
  tainted: P('policies/prohibited-restricted-items/prescription-overthecounter-drugs-policy?id=5048', 'Drugs and supplements policy'),
  makeup: P('policies/prohibited-restricted-items/cosmetics-policy?id=4290', 'Cosmetics and perfume policy'),
  food: P('policies/prohibited-restricted-items/food-policy?id=4295', 'Food policy'),
  animal: P('policies/prohibited-restricted-items/animal-products-policy?id=5046', 'Animal products policy'),
  plant: P('policies/prohibited-restricted-items/plants-seeds-policy?id=4287', 'Plants and seeds policy'),
  smoke: P('policies/prohibited-restricted-items/tobacco-policy?id=4273', 'Tobacco and e-cigarettes policy'),
  drink: P('policies/prohibited-restricted-items/alcohol-policy?id=4274', 'Alcohol policy'),
  knife: P('policies/prohibited-restricted-items/knives-policy?id=5047', 'Knives policy'),
  weapon: P('policies/prohibited-restricted-items/weapons-policy?id=5050', 'Weapons policy'),
  device: P('policies/prohibited-restricted-items/electrical-electronic-equipment-policy?id=4302', 'Electronic equipment policy'),
  medical: P('policies/prohibited-restricted-items/medical-devices-policy?id=4322', 'Medical devices policy'),
  vehicle: P('policies/prohibited-restricted-items/vehicle-parts-accessories-policy?id=4293', 'Vehicles and parts policy'),
  hazard: P('policies/prohibited-restricted-items/hazardous-restricted-regulated-materials-policy?id=4335', 'Hazardous materials policy'),
};

// Tiga perkara yang app tak boleh nampak. Kau sahkan sendiri untuk setiap listing.
export const VOUCH = {
  stock: 'I have this item now, or a wholesale supplier ships it for me. I won\'t buy it from Shopee or another shop to send straight to the buyer.',
  photos: 'The photos and wording are my own, or I have written permission to use them.',
  real: 'The item is genuine, and every detail matches what the buyer will get.',
};

const w = (s, flags = 'i') => new RegExp(`(?<![a-z0-9])(?:${s})(?![a-z0-9])`, flags);
// Jenama yang biasa ditiru atau dijaga ketat. Bukan senarai rasmi eBay.
const BRANDS = ['Adidas', 'Apple', 'Anker', 'ASICS', 'Balenciaga', 'Bandai', 'Barbie', 'Smeg', 'Infinix', 'Tecno', 'Taylor Swift', 'Baseus', 'Beats', 'Birkenstock', 'Bosch', 'Bose', 'Burberry', 'Calvin Klein', 'Canon', 'Cartier', 'Casio', 'Chanel', 'Coach', 'Converse', 'Crocs', 'Disney', 'Dyson', 'Fendi', 'Fossil', 'Funko', 'G-Shock', 'Garmin', 'Gucci', 'Hello Kitty', 'Hermes', 'Honda', 'Hot Wheels', 'Hotwheels', 'Huawei', 'iPhone', 'JBL', 'Jellycat', 'Lacoste', 'Lego', 'Levi\'?s', 'Logitech', 'Louis Vuitton', 'Lululemon', 'Makita', 'Marvel', 'Michael Kors', 'Montblanc', 'New Balance', 'Nike', 'Nikon', 'Nintendo', 'Oakley', 'Omega', 'OtterBox', 'Pandora', 'Playstation', 'Pok[eé]mon', 'Pop Mart', 'Labubu', 'Prada', 'Puma', 'Ralph Lauren', 'Ray-?Ban', 'Rolex', 'Samsung', 'Sanrio', 'Seiko', 'Shimano', 'Skechers', 'Sony', 'Stanley', 'Supreme', 'Swarovski', 'Swatch', 'Tag Heuer', 'The North Face', 'Tiffany', 'Tommy Hilfiger', 'Toyota', 'Uniqlo', 'Vans', 'Versace', 'Xiaomi', 'Yamaha', 'Yeezy', 'YETI', 'Zara'];
// Nama yang juga perkataan biasa: amaran sahaja, tak pernah menyekat listing.
const COMMON = new Set(['Apple', 'Beats', 'Canon', 'Coach', 'Fossil', 'Marvel', 'Omega', 'Pandora', 'Puma', 'Stanley', 'Supreme', 'Swatch', 'Vans']);
const NAMES = BRANDS.map((b) => ({ re: w(b), sure: !COMMON.has(b), name: b.replace(/\\?'\?/, '\'').replace('[eé]', 'e').replace('-?', '-') }));
const MODEL = 'iphone|ipad|airpods?|apple watch|macbook|samsung|galaxy|xiaomi|redmi|huawei|oppo|vivo|playstation|ps[45]|nintendo|switch|honda|toyota|proton|perodua|yamaha';
const ACCESSORY = w('case|cover|casing|protector|charger|cable|strap|band|skin|holder|mount|adapter|adaptor|replacement|mat|bracket|stand');
const FITS = /(?<![a-z])(for|fits?|compatible with|untuk)(?![a-z])/i;
const PLAIN = /^(unbranded|generic|no brand|does not apply|n\/?a|none|handmade|tiada)?$/i;

const HARD_FAKE = w('counterfeit|knock-?offs?|barang tiruan|(?:first|super|master|mirror) (?:copy|quality)|1[:.]1 (?:copy|quality|replica)|(?:aaa|triple a) (?:copy|replica)');
const SOFT_FAKE = w('replicas?|fake|dupes?|tiruan|inspired by|look-?alike|aaa quality');
const denied = (t, at) => /(?:\bnot?|\bnon|\bnever|\bbukan|n't)\W+(?:an?\W+|any\W+)?$/i.test(t.slice(Math.max(0, at - 14), at));
const said = (re, t) => { for (const m of t.matchAll(new RegExp(re.source, 'gi'))) if (!denied(t, m.index)) return m[0]; return null; };

const FCC = 'Wireless devices sold in the US need a valid FCC ID in the listing, and it must match the product. Look on the item or its manual.';
// [corak, polisi, ayat]. STOP = eBay memang tak benarkan. CARE = boleh, tapi ada syarat.
const STOP = [
  [w('vapes?|vaping|e-?cig(?:arette)?s?|e-?liquids?|vape juice|nicotine pouch(?:es)?|loose tobacco|cigarettes?(?! (?:case|box|holder|lighter|dispenser|card|poster))|cigars?(?! (?:case|box|cutter|holder|band))|rokok|shisha tobacco'), 'smoke', 'eBay doesn\'t allow cigarettes, tobacco, vapes or vape parts.'],
  [w('whisk(?:y|ey)|vodka|(?:bottle of|red|white|rice|palm) wine|brandy|cognac|soju|tuak'), 'drink', 'eBay only lets approved sellers list wine, and no other alcohol. Empty collectible bottles are allowed if you say they are empty.', /(?<![a-z])(empty|glass(?:es)?|opener|stopper|vinegar|decanter|rack|poster|sign)(?![a-z])/i],
  [w('balisong|butterfly knife|butterfly knives|switchblade|gravity knife|push (?:knife|dagger)|sword cane|belt buckle knife|automatic knife|out-the-front'), 'knife', 'eBay bans this type of knife. Kitchen knives and ordinary pocket knives are allowed.', /(?<![a-z])(trainer|comb|plastic|toy)(?![a-z])/i],
  [w('brass knuckles?|knuckle duster|nunchakus?|nunchucks?|throwing stars?|shuriken|blow ?guns?|dart guns?|tasers?|tear gas|pepper spray|flare guns?'), 'weapon', 'eBay bans this type of weapon, or doesn\'t let you send it from outside the US.', /(?<![a-z])(foam|rubber|toy|nerf|cosplay)(?![a-z])/i],
  [w('(?:vegetable|flower|fruit|herb|tree|plant|garden|orchid|chill?i|durian|papaya|tobacco) seeds?(?! beads?)|seeds? for planting|live plants?|(?:plant|stem) cuttings?|rooted cuttings?|seedlings?(?! (?:tray|pot|heat|bag|light|mat)s?)|biji benih|anak pokok'), 'plant', 'eBay doesn\'t allow plants or seeds that are located outside the US.'],
  [w('(?:real|genuine|elephant|carved|antique|walrus|hippo) ivory|ivory (?:tusk|carving|statue)|(?:elephant|tiger|rhino|bear) (?:tusk|tooth|teeth|claw|skin|bone|horn|bile|gall)s?|pangolin|(?:real|genuine) (?:tortoise|turtle) ?shell|turtle eggs?'), 'animal', 'eBay bans products from protected animals.', /(?<![a-z])(faux|imitation|resin|plastic|style|print|pattern)(?![a-z])/i],
  [w('prescription (?:drugs?|medicines?|medications?)|injectable|glutathione injection|botox|dermal fillers?|antibiotics?|viagra|cialis|sildenafil|anabolic|tramadol|codeine'), 'drugs', 'eBay doesn\'t allow prescription medicine or anything injectable.'],
  [w('acustop|lo[cq]oa|(?:es)?flurbiprofen|ketoprofen|dexamethasone|prednisolone|betamethasone|clobetasol|tretinoin|mefenamic|ponstan|amoxicillin|azithromycin|finasteride|tadalafil|metformin|meloxicam'), 'drugs', 'This medicine needs a prescription in the US, and eBay doesn\'t allow prescription medicine.'],
  [w('skin (?:bleaching|lightening)|bleaching (?:cream|soap|lotion|serum)|krim pemutih|hydroquinone'), 'makeup', 'eBay doesn\'t allow skin-bleaching products.'],
  [w('perfume decants?|decanted|repackaged perfume|used perfume'), 'makeup', 'eBay doesn\'t allow perfume or cosmetics moved into another container, or used perfume.'],
  [w('(?:signal|gps|gsm|wifi|cell ?phone) jammers?|spy cam(?:era)?s?|hidden cam(?:era)?s?|(?:clock|pen|plug|charger) (?:spy |hidden )?camera|power saver box|electricity sav(?:er|ing (?:box|device))'), 'device', 'eBay bans jammers, hidden cameras and devices that claim to cut your electricity bill.'],
  [w('contact lens(?:es)?|cpap|nebuli[sz]ers?|tens (?:unit|machine)s?|hypodermic|covid(?:-19)? (?:self )?tests?(?: kits?)?'), 'medical', 'eBay doesn\'t allow prescription medical devices, contact lenses, needles or Covid tests.', /(?<![a-z])(case|holder|travel kit|applicator|toy|doll)(?![a-z])/i],
  [/(?=.*(?<![a-z])(?:fan|home|self)[- ]?made(?![a-z]))(?=.*(?<![a-z])(?:dvds?|blu-? ?rays?|discs?|tv series|movies?|films?|season|soundtrack)(?![a-z]))|(?<![a-z])(?:bootlegs?|burned (?:dvds?|discs?|cds?)|dvd-?r|bd-?r)(?![a-z])/i, 'fake', 'eBay bans copied or self-made film, TV and music discs. Selling them can get the whole account restricted.', /(?<![a-z])(blank|empty|burner|drive|jeans|poster)(?![a-z])/i],
  [w('air ?bags?'), 'vehicle', 'eBay doesn\'t allow airbags or airbag covers.', /(?<![a-z])(packing|packaging|bubble|cushioning|shipping|inflatable|wedge)(?![a-z])/i],
];
const CARE = [
  [w('condoms?|kondom'), 'medical', 'Condoms are a medical device in the US, and the FDA can stop imported ones at the border. eBay may also want approval before you list them. The pack must be sealed, in date, and have English labels.', /(?<![a-z])(costume|toy|keychain|sticker|catheter)(?![a-z])/i],
  [w('agarwood|gaharu|(?:python|crocodile|alligator|lizard|snake) ?skin|coral|sandalwood logs?|orchid'), 'animal', 'This can come from a protected species. eBay doesn\'t allow many of these to be sent abroad, and it may need a permit. Check before you list.', /(?<![a-z])(faux|imitation|print|pattern|embossed|style|artificial|silk|fake|color|colour)(?![a-z])/i],
  [w('feathers?|(?:buffalo|cow|deer|goat|ox|camel) (?:horn|bone|skin|hide)s?|tanduk|real fur|genuine fur|cowhide|sea ?shells?|abalone|mother of pearl|bird\'?s? nest|sarang burung'), 'animal', 'Name the animal in the listing, and check that sending it to the US doesn\'t need a permit.'],
  [w('vitamins?|supplements?|herbal|jamu|ubat|medicine|medicated|paracetamol|painkillers?|capsules?|traditional remedy|pheromones?|slimming|detox'), 'drugs', 'Health products must be new, sealed and in date, with English labels and the expiry date in the item specifics. Never say it treats or cures anything. eBay bans prescription medicine and anything on the FDA\'s tainted supplements list, so check the ingredients first.', /(?<![a-z])(coffee|nespresso|dolce|organi[sz]er|time|toy|gacha|wardrobe)(?![a-z])/i],
  [w('serum|toner|moisturi[sz]er|sunscreen|cleanser|lipstick|lip tint|mascara|foundation|skincare|face mask|facial|cosmetics?|make-?up|perfume|attar|minyak wangi|whitening'), 'makeup', 'Cosmetics and perfume must be genuine, unused and in the original packaging, and allowed in the US.', /(?<![a-z])(bag|pouch|organi[sz]er|brush|mirror|box|case|disposable)(?![a-z])/i],
  [w('coffee|kopi|teh|tea(?! (?:set|pot|cup|towel|light|tray|infuser|strainer))|snacks?|biscuits?|biskut|chocolates?|sambal|spices?|rempah|kerepek|sauce|kicap|milk powder|noodles?|honey|madu|candy|gula|serunding|belacan|protein powder|milk(?! (?:frother|jug|bottle|pump))'), 'food', 'Food must be in date with the expiry date written in the description, and US import rules apply. New sellers should skip food.', /(?<![a-z])(maker|machine|grinder|mug|cup|jar|rack|container|storage|mou?ld|holder|table|dispenser|tin sign|dish|bowl|filter|plush|colou?r)(?![a-z])/i],
  [w('power ?banks?|lithium|li-?ion|batter(?:y|ies)|bateri'), 'hazard', 'Batteries have shipping limits. Check that SpeedPAK via Quantium accepts this item before you list it.', /(?<![a-z])(no batter|without batter|battery (?:not included|cover|holder|case|box))/i],
  [w('aerosol|spray paint|nail polish|lighters?|gas canister|glue|epoxy|resin liquid|solvent|flammable|magnets?|neodymium'), 'hazard', 'Liquids, flammables and strong magnets can be refused by the carrier. Check with Orange Connex before you list.', /(?<![a-z])(fridge|refrigerator|empty|remover tool)(?![a-z])/i],
  [w('bluetooth|wireless|wi-?fi|walkie talkie|tws|true wireless|transmitter|router|drone'), 'device', FCC, /(?<![a-z])(bra|case only|cover)(?![a-z])/i],
  [w('knife|knives|parang|machete|cleaver|sword|dagger|keris'), 'knife', 'Ordinary knives are allowed, but check the US and carrier rules for blades before you list.', /(?<![a-z])(sharpener|holder|block|plastic|toy|case|bag)(?![a-z])/i],
];
CARE.push(
  [w('dvds?|vcds?|blu-?rays?|\\d{1,2}[ -]?(?:discs?|bd|dvds?)|\\d{1,2}-d|season \\(?\\d{1,2}(?:-\\d{1,2})?\\)?|new sealed box set'), 'fake', 'Film and TV discs can be copies, even when they are sold as new and sealed. eBay bans copies. List one only if you have the invoice from an official distributor.', /(?<![a-z])(brakes?|clutch|rotor|golf|player|drive|rack|case|wallet|sander|sanding|cutting|grinding|cleaner|marker|empty|blank)(?![a-z])/i],
  [/\((?:19|20)\d\d(?:-(?:19|20)?\d\d)?\)\s+series/i, 'fake', 'Film and TV discs can be copies, even when they are sold as new and sealed. eBay bans copies. List one only if you have the invoice from an official distributor.'],
  [/(?<![a-z])(?:decals?|stickers?)(?![a-z]).*(?<![a-z])repro|(?<![a-z])repro(?:duction)?s?(?![a-z]).*(?<![a-z])(?:decals?|stickers?)/i, 'brand', 'Copied logos and decals can break the brand owner\'s rights. Sell them only with permission.'],
  [w('manga'), 'fake', 'Cheap English manga can be an unofficial print. Check the publisher and ISBN before you buy stock.', /(?<![a-z])(poster|stickers?|figures?|(?:t-?)?shirt|tote|keychain|pens?|style|panels?)(?![a-z])/i],
  [w('(?:repro(?:duction)?|replacement) (?:decals?|stickers?|logos?|badges?|emblems?)|(?:logos?|badges?|emblems?) (?:repro(?:duction)?)'), 'brand', 'Copied logos and decals can break the brand owner\'s rights. Sell them only with permission.'],
  [w('nasal|eye ?drops?|ophthalmic|anti-?inflammatory|multi-?vitamins?|infant drops|betadine|heat patch(?:es)?|enzymes?|chlorophyll|diaper cream|analgesics?|balm|ointment|liniment|medications?|antiseptic|pain relief|joint pain|transdermal|treatment (?:of|for)|acne|ulcers?|softgels?|caplets?|minyak (?:angin|gamat|urut)|sex|libido|gambir|tongkat ali|long ?jack|kacip fatimah|ginseng|ganoderma|lingzhi|colostrum|collagen|[\\d,]*\\d ?mg'), 'drugs', 'Health products must be new, sealed and in date, with English labels and the expiry date in the item specifics. Never say it treats or cures anything. eBay bans prescription medicine and anything on the FDA\'s tainted supplements list, so check the ingredients first.', /(?<![a-z])(plush|toy|sticker|poster|organi[sz]er)(?![a-z])/i],
  [w('\\d{2,3}(?:\'?s)? ?caps|caps for (?:renal|men|women|joint|liver|kidney)'), 'drugs', 'Health products must be new, sealed and in date, with English labels and the expiry date in the item specifics. Never say it treats or cures anything. eBay bans prescription medicine and anything on the FDA\'s tainted supplements list, so check the ingredients first.', /(?<![a-z])(bottle|valve|lens|hats?|baseball|wheel|screw|hub|toy|beer|snapback)(?![a-z])/i],
  [w('hyaluronic|brightening|(?:facial|spa|calming|soothing|body) (?:gels?|essence)|essence (?:oil|toner|serum)|parfum|extrait|cologne|fragrances?|ed[pt]|body mist|lotion|shampoo|derma?|baby powder|(?:hair|face|skin|body|hand|foot|eye|night|acne|restoring|massage|cooling) (?:cream|gel|oil|dye|tonic|treatment)|cream hair'), 'makeup', 'Cosmetics and perfume must be genuine, unused and in the original packaging, and allowed in the US.', /(?<![a-z])(bag|pouch|organi[sz]er|brush|mirror|box|case|disposable|dispenser|empty)(?![a-z])/i],
  [w('perfume|parfum|extrait|cologne|ed[pt]|body mist'), 'hazard', 'Liquids, flammables and strong magnets can be refused by the carrier. Check with Orange Connex before you list.', /(?<![a-z])(empty|bag|box only|holder|organi[sz]er|pouch)(?![a-z])/i],
  [w('energy drinks?|drink powder|nutmeg|ramen|mee goreng|instant mee|cereal|curry (?:paste|powder)|gumm(?:y|ies)|jerky|dodol|kaya spread'), 'food', 'Food must be in date with the expiry date written in the description, and US import rules apply. New sellers should skip food.', /(?<![a-z])(maker|bowl|container|storage|dispenser|plush|toy|cooker|spoon|dress|shirt)(?![a-z])/i],
  [w('insecticides?|pesticides?|pest control|gel bait|(?:rat|roach|ant|lizard|mosquito|termite) (?:killer|poison|bait|control)|weed ?killer'), 'hazard', 'Pest control products sold in the US must be registered with the EPA. Check before you list.', /(?<![a-z])(trap|racket|swatter|toy|net)(?![a-z])/i],
  [w('(?:cell|mobile|smart|android) ?phones?|dual sim'), 'device', FCC, /(?<![a-z])(cases?|covers?|holders?|stands?|mounts?|straps?|charms?|lanyards?|pouch|bags?|protectors?|glass|cables?|chargers?|lens|grip|ring|sticker|toy|tripod|clip|armband)(?![a-z])/i],
  [w('(?:light|laser|infrared) therapy|phototherapy|blood pressure (?:monitor|machine)s?|oximeters?|glucose (?:met(?:er|re)|monitor)s?|hearing aids?'), 'medical', 'Medical devices need English labels and directions, and eBay bans any that need a prescription.', /(?<![a-z])(case|pouch|bag|toy)(?![a-z])/i],
  [w('head ?lights?|head ?lamps?|tail ?(?:lights?|lamps?)|brake lights?|turn signals?|(?:corner|fog) ?(?:lights?|lamps?)|seat ?belts?|exhaust|catalytic|muffler|(?:fuel|gas|petrol) (?:tank|cap)s?'), 'vehicle', 'US rules apply to vehicle lights, seat belts, exhaust and fuel parts. Check that this part meets them before you list it.', /(?<![a-z])(camping|hiking|head ?torch|diecast|toy|model|stickers?|bicycle|cover only|keychain|running|fishing)(?![a-z])|1[:/](?:18|24|32|43|64)/i],
);
CARE.push( // dijumpai dalam senarai AI harian sebenar, 30 Dis 2026
  [w('canesten|thrush|anti-?fungal|colic|cataplasma|(?:pain|menthol|medicated|herbal) (?:plasters?|patch(?:es)?|oil)|yu yee|namman|muscle pain|(?:tummy|stomach|wind) relief|dusting (?:body )?powder|calming rub|intimate (?:part|area|wash|care)'), 'drugs', 'Health products must be new, sealed and in date, with English labels and the expiry date in the item specifics. Never say it treats or cures anything. eBay bans prescription medicine and anything on the FDA\'s tainted supplements list, so check the ingredients first.', /(?<![a-z])(plush|toy|sticker|poster|organi[sz]er)(?![a-z])/i],
  [w('sexual|sex delay|longer sex|libido|aphrodisiac|penis|ejacul\\w*|erectile|leech (?:\\w+ )?oil|minyak lintah|(?:men|male|breast)(?:[\'’]?s)? (?:enlargement|enhancement)|magic man|longer performance|bust ?up(?! bra)|delay(?:ed)? (?:gel|spray|cream|wipes?|tissues?)|men delay|ubat kuat|tahan lama'), 'tainted', 'The FDA keeps finding hidden prescription drugs in sexual enhancement products, and eBay bans anything on the FDA\'s tainted list. They can hurt the buyer. Best to skip these.'],
  [/(?=.*(?<![a-z])ink(?![a-z]))(?=.*(?<!\d)\d{3,4} ?ml(?![a-z]))/i, 'hazard', 'Liquids, flammables and strong magnets can be refused by the carrier. Check with Orange Connex before you list.'],
);
const DISEASE = /(?<![a-z])(cur(?:e|es|ing)|treat(?:s|ing)?|heal(?:s|ing)?|prevents?|reliev(?:e|es)|menyembuhkan|merawat)\W+(?:\w+\W+){0,3}(cancer|diabetes|arthritis|eczema|acne|covid|pain|hypertension|high blood pressure|gout|asthma|infections?|kencing manis|darah tinggi)(?![a-z])/i;

const MAIL = /[\w.+-]+@[\w-]+\.[a-z]{2,}/i;
const PHONE = /(?<![\w-])(?:\+?60[\s-]?|0)1\d[\s-]?\d{3,4}[\s-]?\d{4}(?![\w-])/;
const SITE = /(?:https?:\/\/|www\.)[^\s]+|(?<![\w@.-])[a-z0-9-]+\.(?:com|net|org|edu)(?:\.my)?(?![\w-])(?:\/\S*)?/gi;
const APPS = 'whats ?app|telegram|we ?chat|instagram|facebook|messenger|tik ?tok|shopee|lazada|carousell|line id';
const REACH = new RegExp(`(?<![a-z])(?:(?:contact|message|reach|dm|pm|add|chat|text|find|follow|visit|order|buy)(?: with)?(?: me| us)?(?: also)? (?:on|via|at|through|from|using|by) (?:our |my )?(?:${APPS})|(?:${APPS})(?: (?:me|us|number|no\\.?|shop|store))?\\s*[:@+]|(?:whats ?app|telegram|dm) (?:me|us)(?![a-z]))`, 'i');
const OUTSIDE = /(?<![a-z])(?:(?:outside|off) (?:of )?ebay|bank transfer|duitnow|touch ?'?n ?go e?wallet|direct payment|pay (?:me |us )?direct(?:ly)?|cheaper on my (?:website|shop|store))(?![a-z])/i;
const OTHERS = [[/(?:^|\.)(?:susercontent\.com|shopee\.[a-z.]+|shopeemobile\.com)$/, 'Shopee'], [/(?:^|\.)(?:ebayimg\.com|ebaystatic\.com)$/, 'another eBay listing'], [/(?:^|\.)(?:media-amazon\.com|ssl-images-amazon\.com|amazon\.[a-z.]+)$/, 'Amazon'], [/(?:^|\.)(?:alicdn\.com|aliexpress\.com|alibaba\.com|temu\.com|kwcdn\.com|slatic\.net|lazada\.[a-z.]+)$/, 'another marketplace']];
const photoFrom = (u) => { try { const h = new URL(u).hostname; return OTHERS.find(([re]) => re.test(h))?.[1] || null; } catch { return null; } };

// Mesej kepada pembeli: eBay larang bawa pembeli keluar dari eBay. Beri sebabnya, atau null kalau selamat.
export function offEbay(text) {
  const t = String(text ?? '');
  if (MAIL.test(t)) return 'an email address'; if (PHONE.test(t)) return 'a phone number';
  if ((t.match(SITE) || []).some((u) => !/^(?:https?:\/\/)?(?:[\w-]+\.)*ebay\.com(?:[/?#]|$)/i.test(u))) return 'a link outside eBay';
  if (REACH.test(t)) return 'an invitation to talk outside eBay'; if (OUTSIDE.test(t)) return 'an offer to pay outside eBay';
  return null;
}

const tokens = memo((s) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1)));
export function alike(a, b) { const x = tokens(a); const y = tokens(b); if (!x.size || !y.size) return 0; const n = [...x].filter((t) => y.has(t)).length; return n / (x.size + y.size - n); }
const flat = memo((s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim());

// Listing yang dah naik atau menunggu kelulusan, disusun ikut perkataan tajuk. Dibina sekali untuk satu senarai, bukan sekali untuk setiap barang.
export function twins(items) {
  const list = []; const by = new Map(); const exact = new Map(); const put = (m, k, n) => { if (!m.has(k)) m.set(k, []); m.get(k).push(n); };
  for (const o of items) {
    if (o.target !== 'ebay' || !['published', 'publishing', 'pending'].includes(o.status) || !flat(o.listing.title)) continue;
    const w = tokens(o.listing.title); const n = list.push({ o, size: w.size }) - 1; put(exact, flat(o.listing.title), n); for (const x of w) put(by, x, n);
  }
  return (it) => {
    const mine = tokens(it.listing.title); const shared = new Map(); const hit = [...(exact.get(flat(it.listing.title)) || [])];
    for (const x of mine) for (const n of by.get(x) || []) shared.set(n, (shared.get(n) || 0) + 1);
    for (const [n, k] of shared) if (k / (mine.size + list[n].size - k) >= 0.75) hit.push(n);
    return hit.sort((a, b) => a - b).map((n) => list[n].o).find((o) => o !== it && o.id !== it.id);
  };
}

// Jenis barang sahaja, dari namanya. Dipakai juga dalam Best sellers, sebelum kau beli stok.
export function checkKind(text) { const k = kindOf(text); return { stop: [...k.stop], care: [...k.care] }; }
const kindOf = memo((t) => {
  const stop = []; const care = [];
  const sort = (rules, out) => { for (const [re, policy, why, unless] of rules) if (re.test(t) && !(unless && unless.test(t)) && !out.some((x) => x.text === why)) out.push({ text: why, policy }); };
  sort(STOP, stop); sort(CARE, care);
  const brand = NAMES.find((b) => b.re.test(t)); const fits = brand && FITS.test(t.slice(0, t.search(brand.re)));
  if (said(HARD_FAKE, t)) stop.push({ text: 'Copies and fakes aren\'t allowed on eBay, even if you say so in the listing.', policy: 'fake' });
  else { const soft = said(SOFT_FAKE, t); if (soft) (brand?.sure && !fits ? stop : care).push({ text: brand?.sure && !fits ? `"${soft}" next to a brand name tells eBay the item is a copy. Copies aren't allowed.` : `"${soft}" can make eBay treat this as a copy. Take the word out unless it truly describes the item.`, policy: 'fake' }); }
  if (brand && !fits) care.push({ text: `This uses the ${brand.name} name. Sell it only if you are certain it's genuine, and keep your supplier's invoice in case eBay asks for proof.`, policy: 'brand', brand: brand.name });
  return { stop, care };
});

// Apa yang ditulis dalam tajuk, penerangan dan butiran. Bergantung pada teks sahaja, jadi teks yang tak berubah tak dibaca semula.
const readText = memo((t) => ({
  fake: Boolean(said(HARD_FAKE, t)), fcc: /(?<![a-z])fcc id\W{0,3}(?=[a-z0-9-]*\d)[a-z0-9-]{5,19}(?![a-z0-9])/i.test(t), disease: DISEASE.test(t), mail: MAIL.test(t), phone: PHONE.test(t), reach: REACH.test(t), outside: OUTSIDE.test(t),
  site: (t.match(SITE) || []).some((u) => !MAIL.test(u) && !/(?:^|\/\/|\.)ebay\.com/i.test(u)), versus: /(?<![a-z])(better than|similar to|same as|as good as|not like other|vs\.?)(?![a-z])/i.test(t),
  shop: /(?<![a-z])(shopee|lazada|carousell|temu|aliexpress)(?![a-z])/i.test(t), presale: /(?<![a-z])(pre-?orders?|pre-?sale)(?![a-z])/i.test(t), place: /(?<![a-z])(ships?|shipping|located|sent|dispatched?) (?:from|in) (?:the )?(usa?|united states|california|new york|china|uk)(?![a-z])/i.test(t),
}), 3000);

// Semak satu listing eBay. stop = tak boleh diluluskan, care = baca dulu, tip = cara nak buat lebih baik.
export function checkSafety(it, { items = [], peers = twins(items), stock = null, market = null } = {}) {
  if (it.target !== 'ebay') return null;
  const l = it.listing; const ready = it.decision === 'proceed'; const facts = [...(it.facts?.features || []), ...(it.facts?.box || [])];
  const named = ready ? l.title || it.name : it.name; const text = ready ? [l.title, l.description, ...Object.values(l.aspects || {}), ...facts].join(' \n ') : it.name;
  const { stop, care } = checkKind(named); const carrier = it.carryOk ? null : carryOf(named); if (carrier) care.push({ text: carrier.text, policy: 'carrier', level: carrier.level }); const tip = []; const add = (out, t, policy) => { if (!out.some((x) => x.text === t)) out.push({ text: t, policy }); };
  if (ready) {
    // Perkataan tiruan dalam penerangan, bukan tajuk sahaja.
    const has = readText(text);
    if (!stop.some((x) => x.policy === 'fake')) { if (has.fake) add(stop, 'Copies and fakes aren\'t allowed on eBay, even if you say so in the listing.', 'fake'); }
    const fcc = care.findIndex((x) => x.policy === 'device'); if (fcc >= 0 && has.fcc) care.splice(fcc, 1);
    if (has.disease) add(care.some((x) => ['drugs', 'makeup', 'food'].includes(x.policy)) ? stop : care, 'Remove the health claim. A listing can\'t say it treats or cures an illness.', 'drugs');
    if (has.mail) add(stop, 'Remove the email address. Buyers must contact you through eBay messages.', 'contact');
    if (has.phone) add(stop, 'Remove the phone number. Buyers must contact you through eBay messages.', 'contact');
    if (has.reach) add(stop, 'Remove the invitation to contact or buy on another app. Everything has to stay on eBay.', 'contact');
    if (has.outside) add(stop, 'Remove any mention of paying or buying outside eBay.', 'contact');
    if (has.site) add(stop, 'Remove the web address. Listings can\'t point buyers to another website, even without a clickable link.', 'link');
    for (const from of new Set((l.images || []).map(photoFrom).filter(Boolean))) add(stop, `A photo is linked from ${from}. Take your own photo. If you have written permission, save the photo and upload the file.`, 'photo');

    const same = peers(it);
    if (same) add(flat(same.listing.title) === flat(l.title) ? stop : care, `You already have "${same.listing.title.slice(0, 60)}" ${same.status === 'pending' ? 'waiting for approval' : 'on eBay'}. eBay allows one fixed-price listing per identical item. Raise the quantity there instead.`, 'twice');

    const brand = NAMES.find((b) => b.re.test(l.title)); const own = String(l.aspects?.Brand ?? '').trim(); const fits = FITS.test(l.title);
    if (brand && !fits && PLAIN.test(own)) add(brand.sure ? stop : care, `The title says ${brand.name}, but Brand is ${own ? `"${own}"` : 'blank and would be sent as "Unbranded"'}. Fill in the real brand. If it only fits ${brand.name}, write "for ${brand.name}".`, 'words');
    if (!PLAIN.test(own) && !care.some((x) => x.brand)) add(care, `Brand is set to ${own}. Sell it only if you are certain it's genuine, and keep your supplier's invoice in case eBay asks for proof.`, 'brand');
    if (ACCESSORY.test(l.title) && w(MODEL).test(l.title) && !fits) add(care, 'If this fits another brand\'s product, write "for" or "fits" before that brand in the title.', 'words');
    if (/\?/.test(l.title)) add(care, 'Take the question mark out of the title. If you aren\'t sure about a detail, leave it out.', 'words');
    if (has.versus) add(care, 'Don\'t compare your item with another product. Describe only what you are selling.', 'words');
    if (has.shop && !has.reach) add(care, 'Another marketplace is named in your listing. Take it out.', 'contact');
    if (has.presale) add(care, 'A presale listing must say "presale" in the title and description, give the shipping date, and ship within 40 business days.', 'presale');
    if (has.place) add(care, 'Your listing names another place it ships from. It must match your ship-from location in Malaysia.', 'place');
    const near = (it.ebayResults || []).find((r) => !r.demo && l.title && (flat(r.title) === flat(l.title) || alike(r.title, l.title) >= 0.85));
    if (near) add(care, 'Your title is almost the same as another seller\'s. Write it in your own words.', 'photo');

    if (it.status !== 'published' && stock?.moves && l.stock > stock.onHand) add(care, `You are listing ${l.stock}, but Stock shows ${stock.onHand}. Cancelling because you ran out counts against your account.`, 'standards');
    else if (l.stock > 5) add(care, 'List 3 to 5 at most while your account is new. List only what you can pack today.', 'limits');
    if (market > 0 && l.price > 0 && l.price < market * 0.6) add(care, `Your price is far below the usual US$${market.toFixed(2)}. Buyers and eBay may take it for a fake.`, 'fake');

    const n = (l.images || []).length; const d = clean(l.description);
    if (l.title && l.title.length < 55) add(tip, `The title uses ${l.title.length} of 80 characters. Add true details such as size, colour or material.`);
    if (d && d.length < 200) add(tip, 'The description is short. Add the size, material, what\'s in the box and any flaws, so buyers know what they get.');
    if (d && !/malaysia/i.test(d)) add(tip, 'Say that the item ships from Malaysia, so buyers expect the delivery time.');
    if (n && n < 4) add(tip, `You have ${n} photo${n === 1 ? '' : 's'}. Show the front, back, label and size too.`);
    if (!Object.keys(l.aspects || {}).some((k) => /country|origin|made in/i.test(k))) add(tip, 'Know the country where it was made. Customs needs the true one on every parcel, even when it isn\'t Malaysia.');
  }
  const vouch = Object.keys(VOUCH).filter((k) => it.vouch?.[k]);
  return { level: stop.length ? 'stop' : care.length ? 'care' : 'ok', stop, care, tip, vouch, full: ready };
}
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
