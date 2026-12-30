// Baca maksud mesej pembeli dan sediakan jawapan. Tak perlukan AI berbayar, dan tak menghantar apa-apa.
const KINDS = [
  ['problem', 'Problem with the item', 3, /\b(broken|damaged|cracked|defective|faulty|wrong (?:item|size|colou?r|one)|not as described|missing (?:part|piece|item)s?|does(?:n'?t| not) work|not working|fake|counterfeit|stopped working)\b/i],
  ['late', 'Not received', 3, /\b(never (?:arrived|received|came)|(?:not|hasn'?t|haven'?t|didn'?t|still) (?:\w+ ){0,2}(?:arrived?|received?|got|get|come|delivered|waiting)|lost in (?:the )?(?:mail|post))\b/i],
  ['refund', 'Return or refund', 3, /\b(refund|return(?:ing)?|money back|send (?:it|this) back|open(?:ing)? a case)\b/i],
  ['cancel', 'Cancel order', 3, /\bcancel(?:led|lation|ling)?\b/i],
  ['where', 'Where is my order', 2, /\b(track(?:ing)?|where(?:'?s| is| are)|when (?:will|does|do|can|is) .{0,40}(?:ship|arriv|deliver|come|here|sent)|(?:shipped|sent|posted) yet|eta|delivery date)\b/i],
  ['discount', 'Asking for a lower price', 1, /\b(discount|best price|lowest|lower price|cheaper|deal|would you (?:take|accept)|bundle|combine[d]? shipping|coupon)\b/i],
  ['stock', 'Asking about stock', 1, /\b(in stock|available|availability|do you have|have (?:any )?more|restock)\b/i],
  ['thanks', 'Thank you', 0, /\b(thank(?:s| you)|great seller|received it|arrived safely|love it)\b/i],
];
export const plain = (html) => String(html ?? '').replace(/<(?:br|\/p|\/div|\/li)[^>]*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();

export function understand(text) {
  const k = KINDS.find(([, , , re]) => re.test(text)); return k ? { kind: k[0], label: k[1], urgency: k[2] } : { kind: 'question', label: 'Question', urgency: 1 };
}

const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/New_York' });
// Hanya guna fakta yang app tahu. Tiada janji refund, diskaun atau tarikh sampai.
export function draftReply(kind, { order = null, stock = null } = {}) {
  const sent = order?.state === 'sent'; const by = order?.state === 'ship' && order.due && !order.late ? ` by ${day(order.due)}` : '';
  const body = {
    problem: "I'm sorry the item isn't right. Could you send me a photo here in eBay messages that shows the problem? I'll look at it straight away and work out a solution with you.",
    late: sent ? "I'm sorry you're still waiting. Your order has been sent, and the tracking is on your eBay order page. International parcels from Malaysia can pause at customs. I'll check it with the carrier and update you here." : "I'm sorry for the wait. I'm checking your order now and will update you here.",
    refund: "I'm sorry it didn't work out. Could you tell me what is wrong with the item? If you want to send it back, you can open the return from your eBay order page, so eBay protects both of us. I'll answer it promptly.",
    cancel: sent ? "Your order has already been sent, so I can't cancel it now. If you don't want to keep it, you can ask for a return on your eBay order page once it arrives." : "I've seen your request to cancel. Please send it from your eBay order page too if you haven't yet, and I'll take care of it there.",
    where: sent ? "Your order is on its way. The tracking number is on your eBay order page. It ships from Malaysia, so tracking can stay quiet for a few days while it goes through customs." : order ? `I'm preparing your order now and will send it${by || ' soon'}. The tracking number will show on your eBay order page as soon as it ships.` : "I'll check this for you and reply here shortly.",
    discount: "Thanks for asking. My price already includes tracked shipping from Malaysia, so there isn't much room to go lower. If you'd like more than one, tell me how many and I'll see what I can do.",
    stock: stock > 0 ? "Yes, it's available, and you can order it straight from the listing. It ships from Malaysia with tracking." : "Let me check that for you. I'll reply here shortly.",
    thanks: "Thank you for letting me know, I'm glad it arrived. If you have a moment, your feedback on eBay really helps a small shop like mine.",
    question: "Let me check that for you. I'll reply here shortly.",
  }[kind];
  return `Hi,\n\nThank you for your message. ${body}\n\nBest regards`;
}
