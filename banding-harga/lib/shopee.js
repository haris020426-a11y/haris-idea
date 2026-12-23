import crypto from 'node:crypto';
import { requestJson } from './http.js';

export const sign = (key, ...parts) => crypto.createHmac('sha256', key).update(parts.join('')).digest('hex');

export function createShopee(env, store) {
  const host = env.SHOPEE_HOST || 'https://partner.shopeemobile.com';
  const partnerId = Number(env.SHOPEE_PARTNER_ID);
  const key = env.SHOPEE_PARTNER_KEY;
  const hasKeys = Boolean(partnerId && key);
  const now = () => Math.floor(Date.now() / 1000);

  const publicUrl = (path, extra = {}) => {
    const ts = now();
    return `${host}${path}?` + new URLSearchParams({ partner_id: partnerId, timestamp: ts, sign: sign(key, partnerId, path, ts), ...extra });
  };
  const shopUrl = (path, token, shopId, extra = {}) => {
    const ts = now();
    return `${host}${path}?` + new URLSearchParams({ partner_id: partnerId, timestamp: ts, access_token: token, shop_id: shopId, sign: sign(key, partnerId, path, ts, token, shopId), ...extra });
  };
  const call = async (label, url, opts) => {
    const r = await requestJson(label, url, opts);
    if (r.error) throw new Error(`${label}: ${r.message || r.error}`); // Shopee pulangkan ralat dengan HTTP 200
    return r;
  };
  const post = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const keep = (t, shopId) => {
    store.db.tokens.shopee = { access: t.access_token, refresh: t.refresh_token, shopId, expires: Date.now() + (t.expire_in - 120) * 1000 };
    store.save();
  };

  async function session() {
    const t = store.db.tokens.shopee;
    if (!t) throw new Error('Kedai Shopee belum disambung. Buka Tetapan dan sambung dulu.');
    if (t.expires <= Date.now()) {
      keep(await call('Log masuk Shopee', publicUrl('/api/v2/auth/access_token/get'), post({ refresh_token: t.refresh, shop_id: t.shopId, partner_id: partnerId })), t.shopId);
    }
    return store.db.tokens.shopee;
  }

  async function uploadImage(src) {
    let res;
    try { res = await fetch(src, { signal: AbortSignal.timeout(30000) }); } catch { throw new Error(`Gambar tak dapat dibuka: ${src}`); }
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw new Error(`Pautan ini bukan gambar: ${src}`);
    const form = new FormData();
    form.append('image', await res.blob(), 'gambar.jpg');
    const r = await call('Muat naik gambar Shopee', publicUrl('/api/v2/media_space/upload_image'), { method: 'POST', body: form });
    const id = r.response?.image_info?.image_id;
    if (!id) throw new Error('Shopee tak pulangkan ID gambar.');
    return id;
  }

  return {
    hasKeys,
    canConnect: hasKeys && Boolean(env.SHOPEE_REDIRECT_URL),
    get connected() { return Boolean(store.db.tokens.shopee); },
    connectUrl: () => publicUrl('/api/v2/shop/auth_partner', { redirect: env.SHOPEE_REDIRECT_URL }),

    async finishConnect(params) {
      const code = params.get('code');
      const shopId = Number(params.get('shop_id'));
      if (!code || !shopId) throw new Error('URL tu tak ada kod atau shop_id Shopee.');
      keep(await call('Log masuk Shopee', publicUrl('/api/v2/auth/token/get'), post({ code, shop_id: shopId, partner_id: partnerId })), shopId);
    },

    async publish(item) {
      const l = item.listing;
      const { access, shopId } = await session();
      let categoryId = Number(l.categoryId);
      if (!categoryId) {
        const r = await call('Kategori Shopee', shopUrl('/api/v2/product/category_recommend', access, shopId, { item_name: l.title }));
        categoryId = r.response?.category_id?.[0];
        if (!categoryId) throw new Error('Shopee tak jumpa kategori. Isi ID kategori sendiri.');
      }
      const ch = await call('Penghantaran Shopee', shopUrl('/api/v2/logistics/get_channel_list', access, shopId));
      const logistics = (ch.response?.logistics_channel_list || []).filter((c) => c.enabled).map((c) => ({ logistic_id: c.logistics_channel_id, enabled: true }));
      if (!logistics.length) throw new Error('Tiada kaedah penghantaran aktif dalam kedai Shopee.');
      const imageIds = [];
      for (const src of l.images) imageIds.push(await uploadImage(src));
      const r = await call('Publish Shopee', shopUrl('/api/v2/product/add_item', access, shopId), post({
        item_name: l.title, description: l.description, item_sku: item.id, category_id: categoryId,
        original_price: l.price, seller_stock: [{ stock: l.stock }], weight: l.weightKg, condition: 'NEW', item_status: 'NORMAL',
        image: { image_id_list: imageIds }, logistic_info: logistics,
        brand: { brand_id: 0, original_brand_name: 'NoBrand' },
      }));
      const id = r.response?.item_id;
      return { listingId: String(id), url: `https://shopee.com.my/product/${shopId}/${id}` };
    },
  };
}
