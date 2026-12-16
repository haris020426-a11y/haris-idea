# Audit checkout: saudagaroverseas.my (7 Dis 2026)

Diuji guna paparan phone (375px), Pakej Lengkap RM99. Berhenti di page checkout: tiada borang diisi, tiada bayaran dibuat.

Latar belakang (data Ads 5–7 Dis): 65 LPV → 7 Add to Cart → checkout bernilai ~RM1,013 (≈10) → **1 Purchase**. Orang tercicir di page ini.

## Aliran sekarang

Landing page → butang pakej (`/checkout/?add-to-cart=33`) → terus ke checkout (skip cart, bagus) → isi borang → FPX (Bayarcash) → bayar.

Nota: event "Initiate Checkout" fire bila page checkout dibuka, jadi ~10 checkout tu = orang yang tekan butang pakej, bukan orang yang dah isi borang.

## Masalah yang dijumpai (ikut keutamaan)

### 1. Borang terlalu panjang untuk ebook (paling besar)
Produk digital, dihantar ke email, tapi borang minta **9 medan, 8 wajib**:

| Medan | Wajib | Perlu untuk ebook? |
|---|---|---|
| Email | Ya | **Ya** |
| Negara | – | Tidak |
| Nama penuh | Ya | Ya (satu medan cukup) |
| Nama akhir | Ya | Tidak |
| Alamat | Ya | **Tidak** |
| Bandar | Ya | **Tidak** |
| Negeri | Ya | **Tidak** |
| Poskod | Ya | **Tidak** |
| No. WhatsApp | Ya | Ya (untuk follow up) |

Orang beli ebook RM99 dari phone, lepas tu disuruh tulis alamat rumah penuh. Ramai akan rasa pelik ("kenapa nak alamat?") dan tutup page.

### 2. "Nama penuh" + "Nama akhir" mengelirukan
Kalau dah tulis nama penuh, apa nak tulis kat nama akhir? Orang tersangkut atau isi nama dua kali.

### 3. Negara tak pre-set ke Malaysia
Default "Pilih negara", senarai mula dari Afghanistan. Malaysia kena scroll jauh ke bawah. Medan "Negeri" pula jadi kotak taip bebas sebab negara belum dipilih.

### 4. Cara bayar cuma FPX
Tiada kad debit/kredit, tiada e-wallet (Touch 'n Go, DuitNow QR, ShopeePay, Boost). Sasaran ad (suri rumah, student, pekerja muda) ramai yang biasa bayar guna e-wallet atau DuitNow QR di phone. FPX kena login bank app, keluar-masuk app, dan senang tercicir.

## Yang dah okey

- Skip page cart, terus ke checkout. Bagus.
- Ringkasan pakej & harga RM99 jelas di atas.
- Badge "Pembayaran selamat", nama syarikat & SSM ada. Bina kepercayaan.
- Butang "Mula Bina Income Kedua →" jelas.

## Cadangan pembetulan (WooCommerce)

1. **Buang medan alamat** untuk produk virtual/downloadable:
   - Pastikan produk ditanda **Virtual** + **Downloadable**.
   - Guna plugin *Checkout Field Editor* (atau snippet `woocommerce_checkout_fields`) untuk buang Negara, Nama akhir, Alamat, Bandar, Negeri, Poskod.
   - Tinggal: **Nama, Email, No. WhatsApp**. Tiga medan sahaja.
2. **Tukar label** "Nama penuh" → "Nama" dan buang "Nama akhir".
3. Kalau medan negara mesti ada, set **default Malaysia** (WooCommerce → Settings → General → Default customer location).
4. **Aktifkan DuitNow QR / kad / e-wallet** dalam Bayarcash (semak dashboard Bayarcash, biasanya boleh tambah channel). Paling kurang tambah DuitNow QR.
5. Pasang/aktifkan **abandoned cart recovery** (contoh: CartFlows, Retainful, atau WooCommerce Cart Abandonment Recovery). Untuk itu, letak medan **Email & WhatsApp paling atas** supaya ditangkap walaupun orang tak habis.

## Jangkaan kesan

Borang 3 medan untuk produk digital biasanya naikkan kadar checkout → beli dengan ketara. Kalau dari 1/10 jadi 3/10, kos per jualan turun dari ~RM136 ke ~RM45, dan kempen Fly boleh mula untung.

Lepas betulkan, **jangan ubah kempen ads**. Biar data ads yang sama tunjuk sama ada conversion naik.

## Pembetulan (16 Dis 2026)

Bilangan checkout dalam laporan ini **terlebih anggar**. Ia dikira dengan membahagi nilai checkout dengan RM99, sedangkan ada pakej RM79, RM99 dan RM259. Padanan semula ikut harga pakej, kumulatif 5-8 Dis (RM1,767): Fly 5 = 8, Fly 2 = 3 (2 VIP + 1 Lengkap), Fly 4 = 1, Fly 3 = 1. Jumlah **~13 checkout**, bukan ~18. Untuk 5-7 Dis (RM1,211): **~9**, bukan ~12. Untuk 8 Dis (RM457): **~3**, bukan ~5. Masih anggaran, bukan bilangan terus dari Ads Manager.
