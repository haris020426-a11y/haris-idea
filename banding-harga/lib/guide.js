// Panduan penjual: persediaan, langkah setiap order, dan apa nak buat bila ada masalah.
// Yang ada `policy` ialah peraturan eBay sendiri. Yang lain ialah amalan biasa penjual Malaysia.
export const GUIDE = {
  setup: [
    { id: 'details', title: 'Use your real details everywhere', text: 'Name, address, phone and ID must match on eBay, Payoneer and your bank. Mismatched details are a common reason for a hold on payouts.' },
    { id: 'payoneer', title: 'Open Payoneer and pass its checks', text: 'eBay pays Malaysian sellers through Payoneer. eBay offers the sign-up when you list your first item. Choose Individual unless you have a company, and have your IC and bank details ready. Approval often takes a few working days.' },
    { id: 'policies', title: 'Create your eBay policies', text: 'Payment, returns and shipping, plus where you ship from. The app needs all four before it can publish.', auto: 'policies' },
    { id: 'cpass', title: 'Open a CPaSS account and link eBay', text: 'CPaSS is eBay\'s shipping site. Your orders arrive there, and it makes the label and sends the tracking back to eBay. Choose Malaysia when you log in.', link: 'https://cpass.ebay.com/my/login' },
    { id: 'quantium', title: 'Turn on Ship via Quantium', text: 'In CPaSS, switch on eBay SpeedPAK Standard, Ship via Quantium, then accept the terms on the Orange Connex page. The shipping costs in this app are for this service.' },
    { id: 'balance', title: 'Add money to your Orange Connex balance', text: 'Labels are paid from this balance. If it\'s empty you can\'t ship, and the order goes late.' },
    { id: 'pickup', title: 'Save your pickup address', text: 'It should be the same place as your ship-from location on eBay.' },
    { id: 'duty', title: 'Add your US import duty', text: 'Orange Connex bills duty to you. Copy the rate from your SpeedPAK Seller Portal into Settings, so the profit shown is right.', auto: 'duty' },
    { id: 'first', title: 'Try one cheap item first', text: 'List one low-cost item you already have, quantity 1. You learn the label, the pickup and the payout before real money is at stake.' },
  ],
  pace: [
    { text: 'Check your monthly limit in Seller Hub. Active listings and sold items both count towards it, and eBay raises it as you sell and get feedback.', policy: 'limits' },
    { text: 'Start with a handful of listings and a quantity of 1 to 5. Add more once those orders have arrived safely.' },
    { text: 'Skip branded goods, health products, food, cosmetics and animal products until you have a sales record.' },
    { text: 'Turn off international shipping until you are used to sending to the US.' },
    { text: 'Give yourself enough handling time. An order counts as late if there is no carrier scan within the time you promised and it arrives after the latest estimated date.', policy: 'standards' },
    { text: 'Keep one account. Opening a new one to get around a limit or a restriction isn\'t allowed.', policy: 'accounts' },
  ],
  order: [
    'Take the item from your own stock and check it against the listing: right model, right colour, no damage.',
    'Remove shop receipts, price tags and anything from another store. Pack it and weigh the finished parcel.',
    'Open CPaSS shipping in this app and choose the order. It lists every detail the CPaSS form asks for, ready to copy.',
    'In CPaSS, sync your orders, open the order and choose Ready to ship.',
    'Enter the real description, value, weight and size. For origin, put the country where it was made, even when that isn\'t Malaysia. A false customs form can get the parcel held.',
    'Choose Ship via Quantium and press Quote. Type the price into CPaSS shipping here. After two quotes, the app tells you if its shipping costs need adjusting.',
    'Get the tracking number, print the label and request a pickup.',
    'Press Upload tracking, so eBay and the buyer can see it. Do it the same day.',
    'Record the sale under Money, and add the label cost from CPaSS shipping. Keep the invoice for what you paid.',
  ],
  trouble: [
    { q: 'Tracking says delivered, but the buyer didn\'t get it', a: ['Reply in eBay messages within a day, politely, with the tracking number.', 'Ask them to check with neighbours, their mailbox and the local post office.', 'If they open a case, add the tracking showing delivery to the case before the deadline.'] },
    { q: 'The parcel is stuck or delivery was attempted', a: ['Ask the buyer in eBay messages to confirm the address and contact their local post office.', 'Email Orange Connex at AP.Shipping@OrangeConnex.com with the tracking number. Their hours are Monday to Friday, 9 am to 6 pm.', 'Tell the buyer what you found, even if there is no news yet.'] },
    { q: 'The buyer wants to return it', a: ['Answer the request before its deadline. A case that eBay has to close against you is one of the two numbers that can pull your account down.', 'If the item is wrong, damaged or not as described, you pay for the return or refund.', 'If they changed their mind, follow the return policy on your listing.'] },
    { q: 'I can\'t supply the item', a: ['Tell the buyer straight away, cancel with the true reason, and refund in full.', 'This counts as a defect. eBay allows defects on up to 2% of your sales.', 'Lower the quantity on your other listings so it doesn\'t happen again.'] },
    { q: 'The buyer asks to pay or chat outside eBay', a: ['Say no, and keep everything in eBay messages. You lose eBay\'s protection outside it, and it\'s against the rules for both of you.', 'Report the message to eBay.'] },
    { q: 'eBay removed my listing', a: ['Read the notice and open Seller Help to see which rule it names.', 'Fix that problem first. Don\'t put the same listing up again unchanged.', 'If you think it\'s a mistake, reply with your supplier invoice or your original photos.'] },
    { q: 'My account is limited or suspended', a: ['Read the notice and do exactly what it asks, by its deadline.', 'Write one short, honest message: what happened, what you have changed, and what proof you attach. Useful proof is supplier invoices, tracking numbers and ID.', 'Don\'t open another account. eBay treats that as avoiding the restriction.', 'You can reach eBay from Help & Contact on ebay.com. Have the order or case number ready.'] },
  ],
  never: [
    { text: 'Sell a copy, or a brand you can\'t prove is genuine.', policy: 'fake' },
    { text: 'Use photos or wording from Shopee, Amazon, a brand\'s website, another seller or a buyer\'s feedback. Removing the background doesn\'t make a photo yours.', policy: 'photo' },
    { text: 'List an item, then buy it from Shopee or another shop to send straight to the buyer. A wholesale supplier you work with is fine.', policy: 'drop' },
    { text: 'Put a phone number, email, WhatsApp or web address in a listing or message.', policy: 'contact' },
    { text: 'List the same item twice at a fixed price, on one account or two.', policy: 'twice' },
    { text: 'Say an item ships from somewhere it doesn\'t. Tracking must match the location on the listing.', policy: 'place' },
    { text: 'Fill the title with popular words or brands that aren\'t about your item.', policy: 'words' },
    { text: 'Hide who you are, fake activity or run extra accounts to get around eBay\'s checks. If eBay finds out, every account can go.', policy: 'accounts' },
  ],
};
export const STEPS = GUIDE.setup.map((s) => s.id);
