import crypto from 'node:crypto';
import { requestJson } from './http.js';

// Carian harga Shopee melalui Shopee Affiliate Open API (pilihan, perlukan akaun affiliate).
export function createAffiliate(cfg) {
  return {
    get hasKeys() { return Boolean(cfg('SHOPEE_AFFILIATE_ID') && cfg('SHOPEE_AFFILIATE_SECRET')); },
    async search(q) {
      const id = cfg('SHOPEE_AFFILIATE_ID');
      const body = JSON.stringify({ query: `{productOfferV2(keyword:${JSON.stringify(q)},page:1,limit:20){nodes{productName priceMin imageUrl productLink}}}` });
      const ts = Math.floor(Date.now() / 1000);
      const signature = crypto.createHash('sha256').update(`${id}${ts}${body}${cfg('SHOPEE_AFFILIATE_SECRET')}`).digest('hex');
      const r = await requestJson('Shopee search', 'https://open-api.affiliate.shopee.com.my/graphql', {
        method: 'POST', body,
        headers: { 'Content-Type': 'application/json', Authorization: `SHA256 Credential=${id}, Timestamp=${ts}, Signature=${signature}` },
      });
      if (r.errors?.length) throw new Error(`Shopee search: ${r.errors[0].message}`);
      const https = (u) => (/^https:\/\//.test(u || '') ? u : null);
      return (r.data?.productOfferV2?.nodes || []).map((n) => ({ title: String(n.productName), url: https(n.productLink), image: https(n.imageUrl), priceRm: Number(n.priceMin) })).filter((n) => n.priceRm > 0);
    },
  };
}
