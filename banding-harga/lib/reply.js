// Baca maksud mesej pembeli dan sediakan jawapan. Tak perlukan AI berbayar, dan tak menghantar apa-apa.
// Susunannya penting: yang paling mendesak dahulu. Perkataan Sepanyol ada sebab ramai pembeli di US menulis dalam bahasa tu.
const KINDS = [
  ['problem', 'Problem with the item', 3, /\b(broken|damaged|cracked|defective|faulty|wrong (?:item|size|colou?r|one)|not as described|missing (?:part|piece|item)s?|does(?:n'?t| not) work|not working|fake|counterfeit|stopped working|roto|rota|da[ñn]ad[oa]|defectuos[oa]|no funciona|equivocad[oa])\b/i],
  ['late', 'Not received', 3, /\b(never (?:arrived|received|came)|(?:not|hasn'?t|haven'?t|didn'?t|still) (?:\w+ ){0,2}(?:arrived?|received?|got|get|come|delivered|waiting)|lost in (?:the )?(?:mail|post)|stuck (?:in|at)|held (?:up|in|at)|no (?:me )?(?:ha |he )?(?:lleg|recib)\w*|nunca lleg\w*)\b/i],
  ['refund', 'Return or refund', 3, /\b(refund|return(?:ing)?|money back|send (?:it|this) back|open(?:ing)? a case|de[bv]ol[bv]er\w*|de[bv]oluci[oó]n|reembols\w*)\b/i],
  ['cancel', 'Cancel order', 3, /\bcancel(?:led|lation|ling|ar\w*|aci[oó]n)?\b/i],
  ['address', 'Change of address', 3, /\b(wrong address|(?:change|update|correct) (?:the |my )?(?:shipping |delivery )?address|new address|(?:have|'ve|just) moved)\b/i],
  ['fees', 'Import charges', 1, /\b(import (?:fee|charge|tax|dut)\w*|customs|duty|duties|tariffs?|extra (?:fee|charge)s?|impuestos?|aduana)\b/i],
  ['fit', 'Will it fit', 1, /\b(fits?|fitting|fitment|compatible|compatibility|work (?:with|on|in) (?:my|a|an|the)|for my (?:car|truck|bike|phone|watch|\d{4})|sirve para)\b/i],
  ['where', 'Where is my order', 2, /\b(track(?:ing)?|where(?:'?s| is| are)|when (?:will|does|do|can|is) .{0,40}(?:ship|arriv|deliver|come|here|sent)|(?:shipped|sent|posted) yet|eta|delivery date|d[oó]nde est[aá]|rastreo|cu[aá]ndo (?:llega|env[ií]a)\w*)(?![\p{L}])/iu],
  ['shipping', 'Asking about shipping', 1, /\b(how long .{0,40}(?:ship|deliver|take|arriv|get)\w*|do you ship|(?:ship|deliver|send) to|shipping (?:cost|price|time|fee)|combined? shipping)\b/i],
  ['discount', 'Asking for a lower price', 1, /\b(discount|best price|lowest|lower price|cheaper|deal|would you (?:take|accept)|bundle|coupon|save (?:some )?money|descuento)\b/i],
  ['stock', 'Asking about stock', 1, /\b(in stock|available|availability|you have|have (?:any )?more|restock|disponible)\b/i],
  ['details', 'Asking about the item', 1, /\b(size|dimensions?|measure\w*|width|wide|height|tall|length|how (?:long|big|heavy)|diameter|weight?s?|material|made (?:of|from)|colou?rs?|version|model|year)\b/i],
  ['thanks', 'Thank you', 0, /\b(thank(?:s| you)|thx|tnks|ty|great seller|received it|arrived safely|love it|gracias)\b|^\W*(?:ok(?:ay)?|great|perfect|cool|got it|good)\W*$/i],
];
export const plain = (html) => String(html ?? '').replace(/<(?:br|\/p|\/div|\/li)[^>]*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();

export function understand(text) {
  const k = KINDS.find(([, , , re]) => re.test(text)); return k ? { kind: k[0], label: k[1], urgency: k[2] } : { kind: 'question', label: 'Question', urgency: 1 };
}

const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/New_York' });
const WAIT = 'Let me check that for you. I\'ll reply here shortly.';
// Hanya guna fakta yang app tahu. Tiada janji refund, diskaun atau tarikh sampai.
// sure = jawapan ni memang menjawab soalannya. Kalau tidak, ia cuma memberi masa, dan kau patut edit dulu.
export function draftReply(kind, { order = null, stock = null, duty = false, details = [], hours = 0, text = '' } = {}) {
  const sent = order?.state === 'sent'; const by = order?.state === 'ship' && order.due && !order.late ? ` by ${day(order.due)}` : '';
  const where = sent ? "Your order is on its way. The tracking number is on your eBay order page. It ships from Malaysia, so tracking can stay quiet for a few days while it goes through customs." : order?.state === 'ship' ? `I'm preparing your order now and will send it${by || ' soon'}. The tracking number will show on your eBay order page as soon as it ships.` : null;
  const facts = details.slice(0, 6).map(([k, v]) => `${k}: ${v}`).join('\n');
  const [body, sure = true] = {
    problem: ["I'm sorry the item isn't right. Could you send me a photo here in eBay messages that shows the problem? I'll look at it straight away and work out a solution with you."],
    late: sent ? ["I'm sorry you're still waiting. Your order has been sent, and the tracking is on your eBay order page. International parcels from Malaysia can pause at customs. I'll check it with the carrier and update you here."] : ["I'm sorry for the wait. I'm checking your order now and will update you here."],
    refund: ["I'm sorry it didn't work out. Could you tell me what is wrong with the item? If you want to send it back, you can open the return from your eBay order page, so eBay protects both of us. I'll answer it promptly."],
    cancel: sent ? ["Your order has already been sent, so I can't cancel it now. If you don't want to keep it, you can ask for a return on your eBay order page once it arrives."] : ["I've seen your request to cancel. Please send it from your eBay order page too if you haven't yet, and I'll take care of it there."],
    address: sent ? ["Your order has already been sent to the address on your eBay order. The carrier may be able to redirect it, so please contact them with the tracking number on your order page."] : ["I can only ship to the address on your eBay order, because that is what protects both of us. If it's wrong, please ask to cancel from your order page, then order again with the right address."],
    fees: duty ? ["For orders to the US, import charges are already covered in the price, so you shouldn't need to pay anything extra when it arrives. If a carrier asks you to pay, message me here before you pay."] : [WAIT, false],
    fit: order ? ["I'm sorry if it isn't the right one. Could you tell me what you're using it with and send a photo here of the item? For a vehicle, please add the year, make, model and the part number on your old part. I'll compare it and work out a solution with you."] : /\b(?:19|20)\d\d\b/.test(text) ? ["Thanks for the details. I'll compare them with my item and reply here. To be certain, please also send the part number on your old part if you can see it."] : ["To make sure it fits, please tell me what you want to use it with. For a vehicle, I need the year, make and model, and the part number on your old part if you can see it. I'll compare it with mine before you order."],
    where: where ? [where] : ["I'll check this for you and reply here shortly.", false],
    shipping: where ? [where] : ["It ships from Malaysia with tracking. The listing shows the delivery estimate and any shipping cost for your address before you pay."],
    discount: ["Thanks for asking. My price already includes tracked shipping from Malaysia, so there isn't much room to go lower. If you'd like more than one, tell me how many and I'll see what I can do."],
    stock: stock > 0 ? ["Yes, it's available, and you can order it straight from the listing. It ships from Malaysia with tracking."] : [WAIT, false],
    details: facts ? [`Here are the details I have for this item:\n\n${facts}\n\nIf you need anything else, just ask and I'll check it for you.`, false] : [WAIT, false],
    thanks: /\b(receiv|arriv|feedback|love)/i.test(text) ? ["I'm glad it arrived. If you have a moment, your feedback on eBay really helps a small shop like mine."] : ["You're welcome. If anything comes up, message me here any time."],
    question: [WAIT, false],
  }[kind];
  const open = kind === 'thanks' ? '' : hours > 48 ? 'I\'m sorry for the late reply. ' : 'Thank you for your message. ';
  return { text: `Hi,\n\n${open}${body}\n\nBest regards`, sure };
}
