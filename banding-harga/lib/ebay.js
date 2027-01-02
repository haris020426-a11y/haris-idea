import crypto from 'node:crypto';
import { requestJson } from './http.js';
import { toHtml } from './listing.js';
import { gramsIn } from './weights.js';

// Petunjuk berat dari listing eBay: "Item Weight" yang penjual isi, dan kategorinya.
const heft = (d) => {
  const g = gramsIn((d.localizedAspects || []).find((x) => /^(?:item )?weight$/i.test(x.name || ''))?.value); const path = String(d.categoryPath || '').split('|').map((x) => x.trim()).filter(Boolean);
  return { ...(g && { g }), ...(path.length && { cat: [path[0], path.at(-1)].map((x) => x.slice(0, 45)).join('|') }) };
};

export const SELL_SCOPES = 'https://api.ebay.com/oauth/api_scope/sell.inventory https://api.ebay.com/oauth/api_scope/sell.account.readonly https://api.ebay.com/oauth/api_scope/sell.fulfillment.readonly';
// Akses tambahan untuk mesej pembeli, hantar tracking, payout, trafik dan iklan. Login lama tak ada akses ni, jadi ia disimpan bersama token.
export const FULL_SCOPES = SELL_SCOPES + ['sell.fulfillment', 'sell.finances', 'sell.analytics.readonly', 'sell.marketing', 'commerce.message'].map((x) => ` https://api.ebay.com/oauth/api_scope/${x}`).join('');

// Kenapa key ditolak, diteka daripada bentuknya sahaja. Nilai key tak pernah keluar dari sini.
export function keyProblem(id, secret) {
  const dev = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  if (/-SBX-/i.test(id) || /^SBX-/i.test(secret)) return 'These are Sandbox keys. Copy the App ID and Cert ID from the Production column instead.';
  if (/^PRD-/i.test(id) && /-PRD-/i.test(secret)) return 'The two keys are swapped. Put the App ID in the first box and the Cert ID in the second.';
  if (dev.test(id) || dev.test(secret)) return 'One of these is the Dev ID. The app needs the App ID and the Cert ID.';
  if (!/-PRD-/i.test(id)) return 'The App ID doesn\'t look complete. A Production App ID has "-PRD-" in the middle. Copy it again.';
  if (!/^PRD-/i.test(secret)) return 'The Cert ID doesn\'t look complete. A Production Cert ID starts with "PRD-". Copy it again.';
  return null;
}

// eBay hanya beri ralat 500 kalau RuName salah, jadi kesilapan biasa ditangkap di sini.
export function runameProblem(v, id, secret) {
  const get = 'On eBay, press User Tokens next to the App ID, open "Get a Token from eBay via Your Application", and copy the RuName.';
  if (/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v)) return `That is the Dev ID, not the RuName. ${get}`;
  if (/^https?:|\//i.test(v)) return `That is a web address, not the RuName. ${get}`;
  if (v && (v === id || v === secret || /^PRD-/i.test(v))) return `That is the App ID or Cert ID, not the RuName. ${get}`;
  return null;
}

// Alamat gambar daripada eBay ada hujung "?set_id=...". Kalau hujung tu dihantar semula masa simpan barang, eBay jawab ralat 25001.
export function pictureUrl(url) {
  try { const u = new URL(url); if (/(^|\.)ebayimg\.com$/.test(u.hostname)) { u.protocol = 'https:'; u.search = ''; u.hash = ''; return u.href; } } catch { /* biar eBay yang tolak */ }
  return url;
}

export function createEbay(cfg, store, { wait = (ms) => new Promise((r) => setTimeout(r, ms)), browse = () => {}, askLogin = false } = {}) {
  const sandbox = cfg('EBAY_ENV') === 'sandbox';
  const api = sandbox ? 'https://api.sandbox.ebay.com' : 'https://api.ebay.com';
  const auth = sandbox ? 'https://auth.sandbox.ebay.com' : 'https://auth.ebay.com';
  const media = sandbox ? 'https://apim.sandbox.ebay.com' : 'https://apim.ebay.com';
  const apiz = sandbox ? 'https://apiz.sandbox.ebay.com' : 'https://apiz.ebay.com';
  const hasKeys = () => Boolean(cfg('EBAY_CLIENT_ID') && cfg('EBAY_CLIENT_SECRET'));
  const market = 'EBAY_US'; // ebay.com sahaja, bukan ebay.com.my. Seluruh kiraan app pun dalam USD.
  let appToken = null; let asking = null; let renewing = null; // satu permintaan token pada satu masa, walaupun sepuluh kerja memerlukannya serentak

  const tokenCall = (params) => requestJson('eBay login', `${api}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${cfg('EBAY_CLIENT_ID')}:${cfg('EBAY_CLIENT_SECRET')}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(params),
  });

  async function getAppToken() {
    const id = `${cfg('EBAY_CLIENT_ID')}\n${cfg('EBAY_CLIENT_SECRET')}`;
    if (appToken && appToken.id === id && appToken.expires > Date.now()) return appToken.value;
    if (asking?.id !== id) {
      const one = { id }; asking = one;
      one.work = tokenCall({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }).then((t) => { appToken = { id, value: t.access_token, expires: Date.now() + (t.expires_in - 120) * 1000 }; return appToken.value; }).finally(() => { if (asking === one) asking = null; });
    }
    return asking.work;
  }

  const taxonomy = async (label, path, params) => requestJson(label, `${api}/commerce/taxonomy/v1/category_tree/0/${path}?` + new URLSearchParams(params), { headers: { Authorization: `Bearer ${await getAppToken()}` } });

  // Muat naik gambar kau ke pelayan gambar eBay. Pautan https biasa dihantar terus.
  async function hostImage(src, token) {
    if (!store.isImage(src)) return src;
    const img = store.readImage(src);
    if (!img) throw new Error('One of your photos is missing. Remove it and upload it again.');
    const form = new FormData();
    form.append('image', new Blob([img.data], { type: img.type }), img.name);
    let res;
    try { res = await fetch(`${media}/commerce/media/v1_beta/image/create_image_from_file`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Accept-Language': 'en-US' }, body: form, signal: AbortSignal.timeout(60000) }); } catch { throw new Error('eBay photo upload: no response'); }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`eBay photo upload: ${body.errors?.[0]?.longMessage || body.errors?.[0]?.message || `HTTP ${res.status}`}`);
    if (body.imageUrl) return pictureUrl(body.imageUrl);
    const id = /\/image\/([^/?]+)$/.exec(res.headers.get('location') || '')?.[1];
    const got = id && await requestJson('eBay photo upload', `${media}/commerce/media/v1_beta/image/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!got?.imageUrl) throw new Error('eBay didn\'t return a link for one of the photos.');
    return pictureUrl(got.imageUrl);
  }

  async function getUserToken() {
    const t = store.db.tokens.ebay;
    if (!t) throw new Error('eBay account not connected. Connect it in Settings first.');
    if (t.expires > Date.now()) return t.access;
    if (renewing?.key !== t.refresh) {
      const one = { key: t.refresh }; renewing = one;
      one.work = tokenCall({ grant_type: 'refresh_token', refresh_token: t.refresh, scope: t.full ? FULL_SCOPES : SELL_SCOPES }).then((r) => {
        const now = store.db.tokens.ebay; // akaun mungkin dah ditukar atau diputuskan sementara menunggu
        const fresh = { access: r.access_token, expires: Date.now() + (r.expires_in - 120) * 1000 }; Object.assign(t, fresh); if (now && now !== t && now.refresh === t.refresh) Object.assign(now, fresh); if (now) store.save(); return r.access_token;
      }).finally(() => { if (renewing === one) renewing = null; });
    }
    return renewing.work;
  }

  // Panggilan bagi pihak akaun seller.
  async function mine(label, url, { method = 'GET', body, headers } = {}) {
    try { return await requestJson(label, url, { method, headers: { Authorization: `Bearer ${await getUserToken()}`, ...(body && { 'Content-Type': 'application/json', 'Content-Language': 'en-US' }), ...headers }, ...(body && { body: JSON.stringify(body) }) }); } catch (e) {
      if (e.status === 403 && /access|permission|scope/i.test(e.message)) throw Object.assign(new Error(`${label}: eBay hasn't given this app access. Log in to eBay again in Settings.`), { status: 403 });
      throw e;
    }
  }
  const talk = `${api}/commerce/message/v1`; const ads = `${api}/sell/marketing/v1/ad_campaign`;

  return {
    get extra() { return Boolean(store.db.tokens.ebay?.full); },

    // Mesej pembeli: dibaca terus dari eBay setiap kali, tak pernah disimpan dalam app.
    async conversations() { return (await mine('eBay messages', `${talk}/conversation?conversation_type=FROM_MEMBERS&limit=50`)).conversations || []; },
    async conversation(id) { return (await mine('eBay messages', `${talk}/conversation/${encodeURIComponent(id)}?conversation_type=FROM_MEMBERS&limit=50`)).messages || []; },
    async sendMessage(id, text) { return mine('Send eBay message', `${talk}/send_message`, { method: 'POST', body: { conversationId: id, messageText: text } }); },
    async markRead(id) { await mine('eBay messages', `${talk}/update_conversation`, { method: 'POST', body: { conversationId: id, conversationType: 'FROM_MEMBERS', read: true } }); },

    async ship(orderId, { lines, carrier, tracking }) {
      await mine('Send tracking to eBay', `${api}/sell/fulfillment/v1/order/${encodeURIComponent(orderId)}/shipping_fulfillment`, { method: 'POST', body: { lineItems: lines, shippedDate: new Date().toISOString(), shippingCarrierCode: carrier, trackingNumber: tracking } });
    },
    async shipments(orderId) { return (await mine('eBay tracking', `${api}/sell/fulfillment/v1/order/${encodeURIComponent(orderId)}/shipping_fulfillment`)).fulfillments || []; },
    async funds() { return mine('eBay balance', `${apiz}/sell/finances/v1/seller_funds_summary`, { headers: { 'X-EBAY-C-MARKETPLACE-ID': market } }); },
    async payouts() { return (await mine('eBay payouts', `${apiz}/sell/finances/v1/payout?limit=20`, { headers: { 'X-EBAY-C-MARKETPLACE-ID': market } })).payouts || []; },
    async standards() { return (await mine('eBay seller level', `${api}/sell/analytics/v1/seller_standards_profile`)).standardsProfiles || []; },
    // Berapa kali listing dilihat dalam 30 hari lepas. Hari eBay ikut waktu Los Angeles.
    async traffic(ids) {
      const la = (n) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles', dateStyle: 'short' }).format(new Date(Date.now() - n * 864e5)).replaceAll('-', ''); const out = {};
      const r = await mine('eBay traffic', `${api}/sell/analytics/v1/traffic_report?` + new URLSearchParams({ dimension: 'LISTING', metric: 'LISTING_IMPRESSION_TOTAL,LISTING_VIEWS_TOTAL,TRANSACTION', filter: `marketplace_ids:{${market}},listing_ids:{${ids.slice(0, 200).join('|')}},date_range:[${la(30)}..${la(1)}]` }));
      const keys = (r.header?.metrics || []).map((x) => x.key); const at = (row, k) => Number(row.metricValues?.[keys.indexOf(k)]?.value) || 0;
      for (const row of r.records || []) out[String(row.dimensionValues?.[0]?.value)] = { shown: at(row, 'LISTING_IMPRESSION_TOTAL'), views: at(row, 'LISTING_VIEWS_TOTAL'), sold: at(row, 'TRANSACTION') };
      return out;
    },

    // Keadaan sebenar satu listing di eBay: harga, baki unit dan sama ada ia masih hidup.
    async offer(id) {
      const o = await mine('eBay listing', `${api}/sell/inventory/v1/offer/${encodeURIComponent(id)}`);
      return { price: o.pricingSummary?.price?.currency === 'USD' ? Number(o.pricingSummary.price.value) : null, quantity: Number.isFinite(o.availableQuantity) ? o.availableQuantity : null, sold: o.listing?.soldQuantity ?? null, live: o.status === 'PUBLISHED' && !/ENDED$/.test(o.listing?.listingStatus || ''), site: o.marketplaceId };
    },
    async setOffer({ sku, offerId, price = null, quantity = null }) {
      const now = await this.offer(offerId); if (now.site !== market) throw new Error('This listing isn\'t on ebay.com. Nothing was changed.');
      const r = await mine('Update eBay listing', `${api}/sell/inventory/v1/bulk_update_price_quantity`, { method: 'POST', body: { requests: [{ sku, ...(quantity !== null && { shipToLocationAvailability: { quantity } }), offers: [{ offerId, ...(quantity !== null && { availableQuantity: quantity }), ...(price !== null && { price: { currency: 'USD', value: price.toFixed(2) } }) }] }] } });
      const bad = (r.responses || []).find((x) => x.statusCode >= 400 || x.errors?.length); if (bad) throw new Error(`Update eBay listing: ${bad.errors?.[0]?.longMessage || bad.errors?.[0]?.message || `error ${bad.statusCode}`}`);
    },

    // Promoted Listings General: satu kempen bagi setiap listing, supaya ia boleh dihentikan sendiri-sendiri.
    async promote(listingId, pct, name) {
      const headers = { Authorization: `Bearer ${await getUserToken()}`, 'Content-Type': 'application/json', 'Accept-Language': 'en-US' }; const bidPercentage = pct.toFixed(1); let res;
      try { res = await fetch(ads, { method: 'POST', headers, signal: AbortSignal.timeout(30000), body: JSON.stringify({ campaignName: name, marketplaceId: market, startDate: new Date().toISOString(), fundingStrategy: { fundingModel: 'COST_PER_SALE', bidPercentage } }) }); } catch { throw new Error('Promote on eBay: no response. Check Seller Hub, Marketing, before you try again.'); }
      const body = await res.json().catch(() => ({})); if (!res.ok) throw new Error(`Promote on eBay: ${body.errors?.[0]?.longMessage || body.errors?.[0]?.message || `HTTP ${res.status}`}`);
      const id = /\/ad_campaign\/([^/?]+)$/.exec(res.headers.get('location') || '')?.[1] || body.campaignId; if (!id) throw new Error('Promote on eBay: eBay didn\'t return the campaign. Check Seller Hub, Marketing.');
      try {
        const r = await mine('Promote on eBay', `${ads}/${id}/bulk_create_ads_by_listing_id`, { method: 'POST', body: { requests: [{ listingId, bidPercentage }] } });
        const bad = (r.responses || []).find((x) => x.statusCode >= 400 || x.errors?.length); if (bad) throw new Error(`Promote on eBay: ${bad.errors?.[0]?.longMessage || bad.errors?.[0]?.message || `error ${bad.statusCode}`}`);
      } catch (e) { await this.unpromote(id).catch(() => {}); throw e; } // kempen kosong tak ditinggalkan
      return id;
    },
    async unpromote(id) { await mine('Stop promoting', `${ads}/${encodeURIComponent(id)}/end`, { method: 'POST' }); },

    get hasKeys() { return hasKeys(); },
    get canConnect() { return hasKeys() && Boolean(cfg('EBAY_RUNAME')); },
    get connected() { return Boolean(store.db.tokens.ebay); },

    async search(q) {
      const token = await getAppToken();
      const qs = new URLSearchParams({ q, limit: '30', filter: 'conditions:{NEW},buyingOptions:{FIXED_PRICE}' });
      browse(); const r = await requestJson('eBay search', `${api}/buy/browse/v1/item_summary/search?${qs}`, {
        headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': market },
      });
      return (r.itemSummaries || []).filter((x) => x.price?.currency === 'USD').map((x) => {
        const ship = Number(x.shippingOptions?.[0]?.shippingCost?.value ?? 0);
        const price = Number(x.price.value);
        return { title: x.title, url: x.itemWebUrl, image: x.thumbnailImages?.[0]?.imageUrl || x.image?.imageUrl || null, priceUsd: price, shippingUsd: ship, totalUsd: Math.round((price + ship) * 100) / 100 };
      });
    },

    // Listing aktif yang barangnya berada di Malaysia, dengan anggaran eBay berapa dah terjual. Satu panggilan carian, kemudian satu bagi setiap barang.
    async fromMalaysia({ q, category, words, take = 40, page = 0 }) {
      const token = await getAppToken();
      const get = async (path, place = market) => { browse(); return requestJson('eBay search', `${api}/buy/browse/v1/${path}`, { headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': place } }); };
      const qs = new URLSearchParams({ ...(q || words ? { q: q || words } : {}), ...(category ? { category_ids: String(category) } : {}), limit: String(take), ...(page ? { offset: String(page * take) } : {}), filter: 'itemLocationCountry:MY,conditions:{NEW},buyingOptions:{FIXED_PRICE}' });
      const list = (await get(`item_summary/search?${qs}`)).itemSummaries || [];
      const rows = []; let missed = 0; let stop = null; const queue = list.filter((x) => x.price?.currency === 'USD' && x.itemLocation?.country !== undefined && x.itemLocation.country === 'MY');
      const worker = async () => { for (let x; !stop && (x = queue.shift());) {
        try {
          const d = await get(`item/${encodeURIComponent(x.itemId)}`); const price = Number(x.price.value); const ship = Number(x.shippingOptions?.[0]?.shippingCost?.value ?? 0);
          const id = String(x.legacyItemId || d.legacyItemId || x.itemId.split('|')[1]); if (!/^\d{9,15}$/.test(id)) continue;
          rows.push({ id, ref: x.itemId, title: String(x.title).slice(0, 200), url: `https://www.ebay.com/itm/${id}`, img: x.image?.imageUrl || x.thumbnailImages?.[0]?.imageUrl || null, priceUsd: price, shippingUsd: ship, totalUsd: Math.round((price + ship) * 100) / 100, sold: Number(d.estimatedAvailabilities?.[0]?.estimatedSoldQuantity) || 0, listed: d.itemCreationDate || x.itemCreationDate || null, ...heft(d) });
        } catch (e) { missed++; if ([401, 403, 429].includes(e.status)) stop = e; }
      } };
      await Promise.all(Array.from({ length: 6 }, worker));
      if (stop && !rows.length) throw stop;
      return { rows, checked: rows.length, missed: missed + queue.length, more: list.length >= take };
    },
    // Butiran barang (warna, bahan, saiz) yang tertulis pada satu listing. Fakta sahaja, bukan ayat penjual.
    async specs(ref) {
      browse(); const d = await requestJson('eBay item', `${api}/buy/browse/v1/item/${encodeURIComponent(ref)}`, { headers: { Authorization: `Bearer ${await getAppToken()}`, 'X-EBAY-C-MARKETPLACE-ID': market } });
      return (d.localizedAspects || []).slice(0, 60).map((x) => ({ name: String(x.name || ''), value: String(x.value || '') })).filter((x) => x.name && x.value);
    },
    // Kiraan terjual sekarang untuk barang yang kau pantau, supaya app tahu bila ada jualan baru.
    async soldNow(list) {
      const token = await getAppToken(); const rows = []; const ended = []; let stop = null; const queue = [...list];
      const worker = async () => { for (let x; !stop && (x = queue.shift());) {
        try {
          browse(); const d = await requestJson('eBay item', `${api}/buy/browse/v1/item/${encodeURIComponent(x.ref || `v1|${x.id}|0`)}`, { headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': market } });
          const n = d.estimatedAvailabilities?.[0]?.estimatedSoldQuantity; if (n !== undefined) rows.push({ id: x.id, ref: x.ref, sold: Number(n) || 0, ...heft(d) });
        } catch (e) { if (e.status === 404) ended.push(x.id); else if ([401, 403, 429].includes(e.status)) stop = e; }
      } };
      await Promise.all(Array.from({ length: 6 }, worker));
      if (stop && !rows.length) throw stop;
      return { rows, ended };
    },

    // Listing penuh ikut nombor ID, untuk memulihkan barang yang app cuma simpan nombornya.
    async items(ids) {
      const token = await getAppToken(); const rows = []; let stop = null; const queue = [...ids];
      const worker = async () => { for (let id; !stop && (id = queue.shift());) {
        try {
          browse(); const d = await requestJson('eBay item', `${api}/buy/browse/v1/item/${encodeURIComponent(`v1|${id}|0`)}`, { headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': market } });
          const price = Number(d.price?.value); const ship = Number(d.shippingOptions?.[0]?.shippingCost?.value ?? 0); if (d.price?.currency !== 'USD' || !(price > 0) || !d.title) continue;
          rows.push({ id, ref: d.itemId || `v1|${id}|0`, title: String(d.title).slice(0, 200), url: `https://www.ebay.com/itm/${id}`, img: d.image?.imageUrl || null, priceUsd: price, shippingUsd: ship, totalUsd: Math.round((price + ship) * 100) / 100, sold: Number(d.estimatedAvailabilities?.[0]?.estimatedSoldQuantity) || 0, listed: d.itemCreationDate || null, ...heft(d) });
        } catch (e) { if ([401, 403, 429].includes(e.status)) stop = e; } // tamat atau dibuang: tiada apa untuk dipulihkan
      } };
      await Promise.all(Array.from({ length: 6 }, worker));
      if (stop) throw Object.assign(stop, { rows });
      return rows;
    },

    // Uji key: log masuk app dulu, kemudian satu carian. Carian perlukan kebenaran Browse API.
    async check() {
      try { await getAppToken(); } catch (e) { return { ok: false, search: false, reason: e.message, why: sandbox ? null : keyProblem(cfg('EBAY_CLIENT_ID'), cfg('EBAY_CLIENT_SECRET')) }; }
      try { await this.search('lunch box'); return { ok: true, search: true }; } catch (e) { return { ok: true, search: false, reason: e.message }; }
    },

    // Order 90 hari lepas, atau dari tarikh yang diminta. eBay simpan order sampai dua tahun. Baca sahaja.
    async orders(from, to) {
      const headers = { Authorization: `Bearer ${await getUserToken()}` };
      const filter = `creationdate:[${new Date(from ?? Date.now() - 90 * 864e5).toISOString()}..${to ? new Date(to).toISOString() : ''}]`; const most = from === undefined ? 1000 : 5000;
      const all = [];
      for (let offset = 0; ; offset += 200) {
        if (offset >= most) { if (from === undefined) break; throw new Error('There are more than 5,000 orders in this period. Pick a shorter one.'); }
        const r = await requestJson('eBay orders', `${api}/sell/fulfillment/v1/order?` + new URLSearchParams({ filter, limit: '200', offset: String(offset) }), { headers });
        all.push(...(r.orders || []));
        if (!r.next) break;
      }
      return all;
    },

    async categories(q) {
      const r = await taxonomy('eBay category', 'get_category_suggestions', { q });
      return (r.categorySuggestions || []).slice(0, 8).map((x) => ({ id: x.category.categoryId, name: x.category.categoryName, path: (x.categoryTreeNodeAncestors || []).toReversed().map((n) => n.categoryName).concat(x.category.categoryName).join(' › ') }));
    },

    async aspects(categoryId) {
      const r = await taxonomy('eBay item details', 'get_item_aspects_for_category', { category_id: categoryId });
      const all = (r.aspects || []).map((x) => ({ name: x.localizedAspectName, required: Boolean(x.aspectConstraint?.aspectRequired), only: x.aspectConstraint?.aspectMode === 'SELECTION_ONLY', values: (x.aspectValues || []).slice(0, 200).map((v) => v.localizedValue) }));
      const req = all.filter((x) => x.required);
      return [...req, ...all.filter((x) => !x.required).slice(0, Math.max(0, 10 - req.length))];
    },

    // Polisi dan lokasi yang dah ada dalam akaun seller.
    async setup() {
      const headers = { Authorization: `Bearer ${await getUserToken()}` };
      const policy = (kind) => requestJson('eBay policies', `${api}/sell/account/v1/${kind}_policy?marketplace_id=${market}`, { headers }).catch((e) => {
        // 20403: seller belum aktifkan Business Policies
        if (e.body?.errors?.some((x) => x.errorId === 20403 || /not eligible for business policy|not BP opted in/i.test(`${x.longMessage} ${x.message}`))) throw new Error('Business policies are not turned on for your eBay account yet. Open ebay.com/bp/policyoptin, press Get started, then load again.');
        throw e;
      });
      const [pay, ret, ful, loc] = await Promise.all([policy('payment'), policy('return'), policy('fulfillment'), requestJson('eBay locations', `${api}/sell/inventory/v1/location?limit=100`, { headers })]);
      const pick = (list, id) => (list || []).map((x) => ({ id: x[id], name: x.name || x[id] }));
      return { payment: pick(pay.paymentPolicies, 'paymentPolicyId'), returns: pick(ret.returnPolicies, 'returnPolicyId'), fulfillment: pick(ful.fulfillmentPolicies, 'fulfillmentPolicyId'), location: pick((loc.locations || []).filter((x) => x.merchantLocationStatus !== 'DISABLED'), 'merchantLocationKey') };
    },

    async addLocation({ name, city, state, postcode }) {
      const key = 'PC' + crypto.randomBytes(5).toString('hex').toUpperCase();
      await requestJson('eBay location', `${api}/sell/inventory/v1/location/${key}`, {
        method: 'POST', headers: { Authorization: `Bearer ${await getUserToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, merchantLocationStatus: 'ENABLED', locationTypes: ['WAREHOUSE'], location: { address: { city, stateOrProvince: state, postalCode: postcode, country: 'MY' } } }),
      });
      return key;
    },

    connectUrl(state, full = false) {
      return `${auth}/oauth2/authorize?` + new URLSearchParams({ client_id: cfg('EBAY_CLIENT_ID'), redirect_uri: cfg('EBAY_RUNAME'), response_type: 'code', scope: full ? FULL_SCOPES : SELL_SCOPES, state, ...(askLogin && { prompt: 'login' }) });
    },

    async finishConnect(params, full = false) {
      const code = params.get('code');
      if (!code) throw new Error('That URL doesn\'t contain an eBay code.');
      const t = await tokenCall({ grant_type: 'authorization_code', code, redirect_uri: cfg('EBAY_RUNAME') });
      store.db.tokens.ebay = { access: t.access_token, refresh: t.refresh_token, expires: Date.now() + (t.expires_in - 120) * 1000, full };
      store.save();
    },

    // Turunkan listing yang dijadualkan atau yang dah live, dan pastikan eBay memang dah menurunkannya. Draf di eBay kekal, jadi boleh dipublish semula.
    async withdraw(item, label = 'Cancel eBay schedule') {
      const headers = { Authorization: `Bearer ${await getUserToken()}`, 'Content-Type': 'application/json' }; const url = `${api}/sell/inventory/v1/offer/${item.ebayOfferId}`;
      let failed = null; try { await requestJson(label, `${url}/withdraw`, { method: 'POST', headers }); } catch (e) { failed = e; }
      // Dah ditamatkan di Seller Hub, atau cubaan tadi sampai tapi jawapannya hilang: eBay yang tentukan.
      let now; try { now = await requestJson('Check eBay offer', url, { headers }); } catch (e) { throw failed || e; }
      if (now.status !== 'UNPUBLISHED' && !/ENDED$/.test(now.listing?.listingStatus || '')) throw failed || new Error(`${label}: eBay still shows it as published`);
    },

    async publish(item, { startAt = null, kg = null } = {}) {
      const packed = item.packedKg > 0 ? item.packedKg : kg; // berat yang kau timbang, atau anggaran yang dipakai untuk kira kos pos
      const saved = store.db.settings.ebay;
      const use = { payment: saved.payment || cfg('EBAY_PAYMENT_POLICY_ID'), returns: saved.returns || cfg('EBAY_RETURN_POLICY_ID'), fulfillment: saved.fulfillment || cfg('EBAY_FULFILLMENT_POLICY_ID'), location: saved.location || cfg('EBAY_LOCATION_KEY') };
      if (Object.values(use).some((v) => !v)) throw new Error('Choose your eBay payment, return and shipping policies and your location in Settings first.');
      const l = item.listing;
      const token = await getUserToken();
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Content-Language': 'en-US' };
      const inv = `${api}/sell/inventory/v1`;

      let categoryId = l.categoryId;
      if (!categoryId) {
        categoryId = (await this.categories(l.title))[0]?.id;
        if (!categoryId) throw new Error('eBay couldn\'t find a category. Enter a category ID yourself.');
      }
      const imageUrls = [];
      for (let i = 0; i < l.images.length; i += 3) imageUrls.push(...await Promise.all(l.images.slice(i, i + 3).map((src) => hostImage(src, token)))); // tiga serentak, susunan kekal
      const aspects = Object.fromEntries(Object.entries(l.aspects || {}).filter(([, v]) => v).map(([k, v]) => [k, [v]]));
      aspects.Brand ??= ['Unbranded'];
      const saveItem = () => requestJson('Save eBay item', `${inv}/inventory_item/${item.id}`, {
        method: 'PUT', headers,
        body: JSON.stringify({
          availability: { shipToLocationAvailability: { quantity: l.stock } },
          condition: 'NEW',
          ...(packed > 0 && { packageWeightAndSize: { weight: { value: packed, unit: 'KILOGRAM' } } }),
          product: { title: l.title, description: l.description, imageUrls, aspects },
        }),
      });
      // Simpanan ni menggantikan rekod yang sama, jadi selamat diulang bila pelayan eBay terganggu sekejap.
      for (let n = 1; ; n++) {
        try { await saveItem(); break; } catch (e) {
          const code = e.body?.errors?.[0]?.errorId; const tag = code ? ` (eBay error ${code})` : '';
          if (!(e.status >= 500)) throw Object.assign(new Error(e.message + tag), { status: e.status, body: e.body });
          if (n === 3) throw Object.assign(new Error(`${e.message}${tag}. Tried 3 times. Nothing was listed.`), { status: e.status, body: e.body });
          await wait(n * 1500);
        }
      }
      const offer = {
        sku: item.id, marketplaceId: market, format: 'FIXED_PRICE', availableQuantity: l.stock, categoryId, listingDuration: 'GTC', listingDescription: toHtml(l.description), merchantLocationKey: use.location,
        listingPolicies: { paymentPolicyId: use.payment, returnPolicyId: use.returns, fulfillmentPolicyId: use.fulfillment },
        pricingSummary: { price: { currency: 'USD', value: l.price.toFixed(2) } },
        ...(startAt && { listingStartDate: startAt }), // eBay sendiri yang mulakan pada waktu ni, walaupun app tertutup
      };
      if (item.ebayOfferId) {
        await requestJson('Update eBay offer', `${inv}/offer/${item.ebayOfferId}`, { method: 'PUT', headers, body: JSON.stringify(offer) });
      } else {
        const r = await requestJson('Create eBay offer', `${inv}/offer`, { method: 'POST', headers, body: JSON.stringify(offer) });
        item.ebayOfferId = r.offerId; // simpan supaya cubaan semula tak buat tawaran kedua
        store.save();
      }
      // Tanya eBay sendiri tawaran ni untuk laman mana, sebelum ia boleh dilihat pembeli.
      const got = await requestJson('Check eBay site', `${inv}/offer/${item.ebayOfferId}`, { headers });
      if (got.marketplaceId !== market || got.pricingSummary?.price?.currency !== 'USD') throw new Error(`eBay has this offer on ${got.marketplaceId || 'an unknown site'}, not ebay.com in US$. Nothing was published.`);
      if (startAt ? !(Math.abs(Date.parse(got.listingStartDate) - Date.parse(startAt)) < 60000) : Date.parse(got.listingStartDate) > Date.now()) throw new Error('eBay didn\'t save the start time you chose. Nothing was published.');
      const p = await requestJson('Publish to eBay', `${inv}/offer/${item.ebayOfferId}/publish`, { method: 'POST', headers });
      return { listingId: String(p.listingId), url: `https://www.${sandbox ? 'sandbox.' : ''}ebay.com/itm/${p.listingId}` };
    },
  };
}
