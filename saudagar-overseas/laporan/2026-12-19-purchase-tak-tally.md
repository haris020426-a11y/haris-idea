# Isu: Purchase dalam Meta tak tally dengan order sebenar

Disemak 19 Dis 2026 · Baca sahaja, tiada perubahan

## Perbandingan

| Hari | Order sebenar (dari user) | Ads Manager (Purchase) | Pixel terima (event Purchase dari browser) |
|---|---|---|---|
| Khamis 17 Dis | 2 | 3 (RM457) | ~5 |
| Jumaat 18 Dis | 1 | 3 (RM297) | ~5 |

Kiraan pixel dibaca dari carta Events Manager, ikut bucket masa MYT, jadi ia anggaran.

## Bukti

- Purchase dihantar oleh **PixelYourSite** dari dua sumber, Meta Pixel (browser) dan Conversions API (server). Dalam 28 hari: browser 17, server 18. Event Manager kata dedup antara dua sumber ni "Meeting best practices".
- Sampel 24 jam terakhir: **order #251 (Pakej Lengkap, RM99) hantar Purchase dari browser DUA KALI**, dengan URL `/checkout/order-received/251/` yang sama. Ada juga event Conversions API untuk order yang sama.
- Maksudnya Purchase menyala setiap kali halaman "order received" dibuka (refresh, buka semula, redirect dari Bayarcash), bukan sekali bagi setiap order.

## Kemungkinan punca (ikut keutamaan)

1. **Halaman terima kasih dibuka lebih sekali**, dan setiap kali dibuka Purchase dihantar. Terbukti untuk #251.
2. **Order FPX gagal/pending** masih dibawa ke halaman order-received, jadi Purchase tetap menyala. Belum disahkan: perlu tengok status order dalam WooCommerce.
3. Ads Manager kira jualan ikut tetingkap atribusi (klik 7 hari / tengok 1 hari), jadi tarikh dalam Ads Manager tak semestinya sama dengan tarikh order.

## Apa nak buat

1. Dalam WooCommerce, semak order Khamis dan Jumaat, termasuk #251: berapa Completed/Processing, berapa Pending/Failed.
2. Dalam PixelYourSite, cari tetapan supaya Purchase hanya dihantar **sekali bagi setiap order** dan **hanya bila order dah dibayar** (Processing/Completed).
3. Uji guna Test Events: buat satu order, refresh halaman terima kasih, pastikan hanya 1 Purchase.
4. Sementara belum betul, guna **WooCommerce** sebagai angka jualan sebenar. ROAS dalam Ads Manager terlebih.

## Kesan pada laporan sebelum ini

Angka purchase dan ROAS dalam laporan 16-19 Dis datang dari Ads Manager, jadi kemungkinan terlebih. Contoh: Jumaat ROAS 4.91 dalam Ads Manager, tapi dengan 1 order (~RM99) ROAS sebenar lebih kurang 1.6.
