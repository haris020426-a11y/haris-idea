// Barang yang Orange Connex Malaysia (pembawa di sebalik CPaSS) senaraikan sebagai tak dibawa. Dibaca dari senarai rasminya pada 2 Jan 2027.
// no = jenis barang tu disebut dalam senarai. ask = mungkin termasuk, jadi tanya dulu. Amaran sahaja: app tak menyekat apa-apa.
import { memo } from './memo.js';
import { suggestHs } from './hs.js';
import { checkKind } from './safety.js';

const w = (s) => new RegExp(`(?<![a-z0-9])(?:${s})(?![a-z0-9])`, 'i');
const HOLDS = w('empty|holders?|racks?|cases?(?! of)|bag|box only|stands?|organi[sz]ers?|pouch|dispensers?|mou?lds?|toy|plush|poster|stickers?|keychain|sharpeners?|block|trainer|costume|makers?|jars? only|containers?|warmer|moulds?');
const WASH = w('soaps?|sabun|shampoo|tooth ?pastes?|tooth ?brush(?:es)?|cleanser|face wash|body wash');
// [tahap, corak, apa yang disebut dalam senarai, kecuali]
const RULES = [
  ['no', w('perfumes?|parfum|extrait|cologne|ed[pt]|body mist|after ?shaves?|aerosols?|spray paint|minyak wangi'), 'perfume, aftershave and aerosols', HOLDS],
  ['no', w('candles?|lilin|lighters?|table tennis balls?|ping ?pong balls?|matches|firecrackers?|fireworks?|sparklers?'), 'candles, lighters and other things that burn easily', HOLDS],
  ['no', w('knife|knives|parang|machetes?|cleavers?|swords?|daggers?|keris|pisau'), 'knives of any length', HOLDS],
  ['no', w('(?:airsoft|bb|toy|cap|gel|replica|water|air) (?:guns?|pistols?|rifles?)|pistols?(?! grips?)|revolvers?|rifles?|ammunition|bullets?'), 'anything that looks like a gun or ammunition', w('glue|heat|spray|massage|poster|stickers?|keychain')],
  ['no', w('insecticides?|pesticides?|moth ?balls?|(?:rat|roach|ant|termite) (?:killer|poison|bait)|weed ?killer'), 'chemicals', null],
  ['no', w('(?:cut|dried|live|fresh) (?:flowers?|plants?|leaves|leaf|roots?)|root chips?|(?:eurycoma )?longifolia root|potpourri'), 'plants and plant material', w('artificial|fake|silk|plastic|print')],
  ['no', w('human hair|real fur|genuine fur|cowhide|taxidermy|(?:snake|crocodile|python) ?skin'), 'furs, human hair and animal parts', w('faux|imitation|print|pattern|embossed|style')],
  ['ask', w('feathers?|(?:buffalo|cow|deer|goat|ox) (?:horn|bone)s?|sea ?shells?|corals?'), 'animal parts', w('faux|imitation|print|pattern|style|colou?r')],
  ['ask', w('straight (?:edge )?razors?|razor blades?|switch ?blades?|axes?|hatchets?'), 'knives and other blades', HOLDS],
  ['ask', w('power ?banks?|lithium|li-?ion|rechargeable|cordless|batter(?:y|ies)|bateri|bluetooth|smart ?watch(?:es)?|true wireless|tws|walkie talkies?|drones?'), 'some products with batteries', w('batter(?:y|ies) (?:not included|cover|holder|case|box|tray|terminal)|no batter(?:y|ies)|case only|strap|band')],
  ['ask', w('nail polish|solvent|thinner|glue|epoxy|adhesive liquid|paint|varnish|alcohol (?:swabs?|pads?|wipes?)|hand sanitizers?|resin liquid'), 'flammable goods and chemicals', w('brush(?:es)?|markers?|pens?|glue gun|remover tool|stickers?|set of brushes|by numbers|protection')],
  ['ask', w('banknotes?|currency notes?|paper money|duit lama|syiling|coins?'), 'money', w('album|holders?|purse|bitcoin|capsules?|pusher|pouch|necklace|pendant|toy|chocolate')],
  ['ask', w('(?:fish|dog|cat|bird|hamster|turtle|pet) (?:food|treats?|snacks?)'), 'food', HOLDS],
];
const VITAMIN = w('vitamins?|multi-?vitamins?|supplements?|minerals?|probiotics?|collagen|ginseng|glucosamine|colostrum|protein powder');
const FOOD = w('seasoning|noodles?|asam|prunes?|dried fruits?|biscuits?|cookies?(?! (?:cutters?|mou?lds?|jars?|press))');

// null kalau tiada apa dalam nama yang menyentuh senarai tu.
export const carryOf = memo((name) => {
  const t = String(name || ''); const out = (level, what) => ({ level, what, text: level === 'no' ? `Orange Connex, the carrier behind CPaSS, lists ${what} as items it doesn't carry. Ask them before you sell or ship this.` : `Orange Connex, the carrier behind CPaSS, doesn't carry ${what}. Ask them whether this one is allowed.` });
  for (const [level, re, what, unless] of RULES) if (re.test(t) && !(unless && unless.test(t))) return out(level, what);
  const seen = checkKind(t); const kinds = seen.care.map((x) => x.policy);
  if (seen.stop.some((x) => x.policy === 'fake')) return { level: 'no', what: 'copies', text: 'This title describes an unlicensed copy. Orange Connex lists copied goods as items it doesn\'t carry, eBay bans them, and customs can seize the parcel.' };
 const drug = (kinds.some((k) => k === 'drugs' || k === 'tainted') || suggestHs(t)?.code === '3004.90') && !WASH.test(t);
  if (drug && VITAMIN.test(t)) return out('no', 'medicines and food products, which can include vitamins and supplements,');
  if (drug) return out('no', 'medicines, ointments and medicated patches');
  if (kinds.includes('food') || (FOOD.test(t) && !HOLDS.test(t) && !w('cutters?|press|pan|tray|tool').test(t))) return out('no', 'food and drinks');
  return null;
});
