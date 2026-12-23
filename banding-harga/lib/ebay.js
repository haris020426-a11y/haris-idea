import { requestJson } from './http.js';

export const SELL_SCOPES = 'https://api.ebay.com/oauth/api_scope/sell.inventory';

export function createEbay(env, store) {
  const sandbox = env.EBAY_ENV === 'sandbox';
  const api = sandbox ? 'https://api.sandbox.ebay.com' : 'https://api.ebay.com';
  const auth = sandbox ? 'https://auth.sandbox.ebay.com' : 'https://auth.ebay.com';
  const hasKeys = Boolean(env.EBAY_CLIENT_ID && env.EBAY_CLIENT_SECRET);
  const market = 'EBAY_US'; // seluruh kiraan app dalam USD
  let appToken = null;

  const tokenCall = (params) => requestJson('eBay login', `${api}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${env.EBAY_CLIENT_ID}:${env.EBAY_CLIENT_SECRET}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(params),
  });

  async function getAppToken() {
    if (appToken && appToken.expires > Date.now()) return appToken.value;
    const t = await tokenCall({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' });
    appToken = { value: t.access_token, expires: Date.now() + (t.expires_in - 120) * 1000 };
    return appToken.value;
  }

  async function getUserToken() {
    const t = store.db.tokens.ebay;
    if (!t) throw new Error('eBay account not connected. Connect it in Settings first.');
    if (t.expires > Date.now()) return t.access;
    const r = await tokenCall({ grant_type: 'refresh_token', refresh_token: t.refresh, scope: SELL_SCOPES });
    t.access = r.access_token;
    t.expires = Date.now() + (r.expires_in - 120) * 1000;
    store.save();
    return t.access;
  }

  return {
    hasKeys,
    canConnect: hasKeys && Boolean(env.EBAY_RUNAME),
    get connected() { return Boolean(store.db.tokens.ebay); },

    async search(q) {
      const token = await getAppToken();
      const qs = new URLSearchParams({ q, limit: '30', filter: 'conditions:{NEW},buyingOptions:{FIXED_PRICE}' });
      const r = await requestJson('eBay search', `${api}/buy/browse/v1/item_summary/search?${qs}`, {
        headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': market },
      });
      return (r.itemSummaries || []).filter((x) => x.price?.currency === 'USD').map((x) => {
        const ship = Number(x.shippingOptions?.[0]?.shippingCost?.value ?? 0);
        const price = Number(x.price.value);
        return { title: x.title, url: x.itemWebUrl, priceUsd: price, shippingUsd: ship, totalUsd: Math.round((price + ship) * 100) / 100 };
      });
    },

    connectUrl() {
      return `${auth}/oauth2/authorize?` + new URLSearchParams({ client_id: env.EBAY_CLIENT_ID, redirect_uri: env.EBAY_RUNAME, response_type: 'code', scope: SELL_SCOPES });
    },

    async finishConnect(params) {
      const code = params.get('code');
      if (!code) throw new Error('That URL doesn\'t contain an eBay code.');
      const t = await tokenCall({ grant_type: 'authorization_code', code, redirect_uri: env.EBAY_RUNAME });
      store.db.tokens.ebay = { access: t.access_token, refresh: t.refresh_token, expires: Date.now() + (t.expires_in - 120) * 1000 };
      store.save();
    },

    async publish(item) {
      const need = ['EBAY_PAYMENT_POLICY_ID', 'EBAY_RETURN_POLICY_ID', 'EBAY_FULFILLMENT_POLICY_ID', 'EBAY_LOCATION_KEY'].filter((k) => !env[k]);
      if (need.length) throw new Error(`Missing from .env: ${need.join(', ')}`);
      const l = item.listing;
      const token = await getUserToken();
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Content-Language': 'en-US' };
      const inv = `${api}/sell/inventory/v1`;

      let categoryId = l.categoryId;
      if (!categoryId) {
        const r = await requestJson('eBay category', `${api}/commerce/taxonomy/v1/category_tree/0/get_category_suggestions?` + new URLSearchParams({ q: l.title }), { headers: { Authorization: `Bearer ${await getAppToken()}` } });
        categoryId = r.categorySuggestions?.[0]?.category?.categoryId;
        if (!categoryId) throw new Error('eBay couldn\'t find a category. Enter a category ID yourself.');
      }
      await requestJson('Save eBay item', `${inv}/inventory_item/${item.id}`, {
        method: 'PUT', headers,
        body: JSON.stringify({
          availability: { shipToLocationAvailability: { quantity: l.stock } },
          condition: 'NEW',
          product: { title: l.title, description: l.description, imageUrls: l.images, aspects: { Brand: [l.brand || 'Unbranded'] } },
        }),
      });
      const offer = {
        sku: item.id, marketplaceId: market, format: 'FIXED_PRICE', availableQuantity: l.stock, categoryId, listingDescription: l.description, merchantLocationKey: env.EBAY_LOCATION_KEY,
        listingPolicies: { paymentPolicyId: env.EBAY_PAYMENT_POLICY_ID, returnPolicyId: env.EBAY_RETURN_POLICY_ID, fulfillmentPolicyId: env.EBAY_FULFILLMENT_POLICY_ID },
        pricingSummary: { price: { currency: 'USD', value: l.price.toFixed(2) } },
      };
      if (item.ebayOfferId) {
        await requestJson('Update eBay offer', `${inv}/offer/${item.ebayOfferId}`, { method: 'PUT', headers, body: JSON.stringify(offer) });
      } else {
        const r = await requestJson('Create eBay offer', `${inv}/offer`, { method: 'POST', headers, body: JSON.stringify(offer) });
        item.ebayOfferId = r.offerId; // simpan supaya cubaan semula tak buat tawaran kedua
        store.save();
      }
      const p = await requestJson('Publish to eBay', `${inv}/offer/${item.ebayOfferId}/publish`, { method: 'POST', headers });
      return { listingId: String(p.listingId), url: `https://www.${sandbox ? 'sandbox.' : ''}ebay.com/itm/${p.listingId}` };
    },
  };
}

// Data contoh yang stabil untuk carian sama. Bukan harga sebenar.
export function demoSearch(q) {
  let h = 7;
  for (const c of q.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const base = 15 + (h % 4500) / 100;
  return [0.82, 0.93, 1, 1.08, 1.24].map((f, i) => {
    const priceUsd = Math.round(base * f * 100) / 100;
    const shippingUsd = i % 2 ? 4.99 : 0;
    return { title: `[SAMPLE] ${q} #${i + 1}`, url: null, priceUsd, shippingUsd, totalUsd: Math.round((priceUsd + shippingUsd) * 100) / 100 };
  });
}
