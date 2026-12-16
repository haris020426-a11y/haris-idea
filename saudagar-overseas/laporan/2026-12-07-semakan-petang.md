# Semakan & cadangan: 7 Dis 2026 (petang)

Ad account 1725098889133819 · Kumulatif 5–7 Dis · Baca sahaja, tiada perubahan

## Kempen Sales "Saudagar Overseas Fly": kumulatif 5–7 Dis

Spend **RM154.41** · **1 Purchase (RM99)** · ROAS **0.64** · 74 LPV · 8 Add to Cart · checkout dimulakan bernilai RM1,211 (~12)

| Ad | Spend | % bajet | LPV | RM/LPV | ATC | Checkout (nilai) | Purchase | Video 95% |
|---|---|---|---|---|---|---|---|---|
| Fly 5 | RM82.64 | 54% | 46 | RM1.80 | 3 | RM396 (~4) | 0 | 107 |
| Fly 1 | RM32.52 | 21% | 9 | RM3.61 | **0** | **0** | 0 | 25 |
| Fly 2 | RM20.59 | 13% | 8 | RM2.57 | 3 | RM617 (~6) | 0 | 15 |
| **Fly 4** | RM16.90 | 11% | 9 | RM1.88 | 1 | RM99 (1) | **1** | 12 |
| Fly 3 | RM1.76 | 1% | 2 | RM0.88 | 1 | RM99 (1) | 0 | 1 |

New Awareness Campaign: **Off**. Jumlah RM32.13, 0 jualan.

## Funnel

```
100 link click → 74 LPV → 8 Add to Cart → ~12 buka checkout → 1 Purchase
```

LPV → buka checkout: 16% (bagus). **Buka checkout → bayar: 1/12 (8%)**. Masih bocor di checkout.

## Status checkout (disemak semula)

**Belum berubah.** Masih 9 medan (8 wajib): Email, Negara, Nama penuh, Nama akhir, Alamat, Bandar, Negeri, Poskod, WhatsApp. Cuma FPX.

## Cadangan

### 1. Betulkan checkout dulu (paling penting)
Selagi checkout tak dibetulkan, tambah bajet = bakar duit. ~12 orang dah nak bayar, cuma 1 yang lepas.

Checkout ni guna **WooCommerce Checkout Block** (medan `contact_email`, `billing-country`). Snippet PHP klasik `woocommerce_checkout_fields` **tak akan berkesan** pada block checkout. Dua pilihan:

- **Pilihan A (cepat):** Edit page Checkout → tukar Checkout block kepada **Classic Checkout** (atau shortcode `[woocommerce_checkout]`), kemudian tambah snippet di bawah dalam plugin *Code Snippets*. Semak rupa page lepas tukar, sebab styling mungkin berubah.
- **Pilihan B:** Kekal block checkout, guna plugin yang sokong block checkout untuk sembunyi medan alamat bagi produk virtual (contoh: *Checkout Field Editor for WooCommerce* versi yang sokong Blocks).

Snippet untuk Pilihan A:

```php
add_filter( 'woocommerce_checkout_fields', function ( $fields ) {
    foreach ( array( 'billing_last_name', 'billing_company', 'billing_country',
        'billing_address_1', 'billing_address_2', 'billing_city',
        'billing_state', 'billing_postcode' ) as $key ) {
        unset( $fields['billing'][ $key ] );
    }
    $fields['billing']['billing_first_name']['label'] = 'Nama';
    $fields['billing']['billing_phone']['label']      = 'No. WhatsApp';
    return $fields;
} );
```

Hasil: tinggal **Nama, Email, No. WhatsApp**.

Pastikan juga: produk ditanda **Virtual + Downloadable**, dan Bayarcash ada **DuitNow QR / kad** diaktifkan kalau boleh.

### 2. Off Fly 1
RM32.52 (21% bajet), kos LPV paling mahal (RM3.61), **0 Add to Cart, 0 checkout**. Satu-satunya ad yang langsung tak gerakkan funnel. Off ad ni bagi bajet mengalir ke Fly 5/2/4.

### 3. Biar Fly 5, Fly 2, Fly 4 jalan
- **Fly 5**: trafik paling banyak & murah, retention video paling kuat (107 tonton 95%). 0 jualan, tapi ~4 checkout → mangsa checkout bocor.
- **Fly 2**: paling banyak buka checkout (~6) dengan RM20.59. Calon kuat bila checkout dah baik.
- **Fly 4**: satu-satunya jualan, ROAS 5.86. Meta bagi bajet sikit je.

### 4. Jangan naikkan bajet lagi
Kekal RM50/hari. Naik bajet hanya selepas checkout dibetulkan dan nampak checkout → bayar naik ke 25%+.

### 5. Follow up orang yang tak habis bayar
WooCommerce simpan order "Pending payment" / "Failed" bila orang tekan bayar tapi tak lepas FPX. Semak **WooCommerce → Orders** untuk status tu: ada nama, email & WhatsApp. WhatsApp mereka terus, bagi link bayar semula.

## Bila semak semula

Selepas checkout dibetulkan + 3 hari data, atau bila spend Sales ~RM300.

## Tindakan diambil (disahkan user)

- **7 Dis: Fly 1 (Ad ID 120252605365870561) di-OFF** oleh Claude atas arahan user. Status dalam Ads Manager: Off. Jumlah spend akhir RM32.52, 0 ATC, 0 checkout.
- Fly 5, Fly 2, Fly 4, Fly 3 kekal aktif. Bajet kempen kekal RM50/hari.

## Pembetulan (16 Dis 2026)

Bilangan checkout dalam laporan ini **terlebih anggar**. Ia dikira dengan membahagi nilai checkout dengan RM99, sedangkan ada pakej RM79, RM99 dan RM259. Padanan semula ikut harga pakej, kumulatif 5-8 Dis (RM1,767): Fly 5 = 8, Fly 2 = 3 (2 VIP + 1 Lengkap), Fly 4 = 1, Fly 3 = 1. Jumlah **~13 checkout**, bukan ~18. Untuk 5-7 Dis (RM1,211): **~9**, bukan ~12. Untuk 8 Dis (RM457): **~3**, bukan ~5. Masih anggaran, bukan bilangan terus dari Ads Manager.
