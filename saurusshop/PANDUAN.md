# saurusshop.com

Laman ini menjalankan app Price Compare (folder `banding-harga` dalam repo ini) di Hostinger. Dipasang 25 Disember 2026.

## Buka kunci app
Ini satu-satunya website untuk Price Compare. Kata laluan dicipta sendiri melalui link sekali guna (`https://saurusshop.com/#setup=KOD`), tak perlu masuk hPanel. Lupa kata laluan: minta Claude buat link baru. Rekod tak hilang.

Link dibuat dengan menulis `setup.json` ke `~/saurusshop-data` (cara penuh dalam `banding-harga/PANDUAN.md`). **Jangan padam `DATA_DIR`** dalam Environment variables.

## Sambung eBay dan guna harga Shopee
Jangan hantar key dalam chat atau GitHub.
- **eBay**: ikut **Settings → Connect eBay** dari atas ke bawah; semua alamat dan token yang eBay minta ada butang **Copy** di situ. Langkah penuh ada dalam `banding-harga/PANDUAN.md`.
- Alamat notis padam akaun: `https://saurusshop.com/ebay/account-deletion`. Accepted URL untuk RuName: `https://saurusshop.com/`. Selepas log masuk eBay, app sambung sendiri.
- **Harga Shopee**: tak perlu API. Dalam page barang, tekan **Open on Shopee**, kemudian isi harga di **Add a Shopee price**. Server tak boleh ambil harga sendiri sebab Shopee minta log masuk.
- API Shopee hanya perlu kalau nak publish listing terus ke Shopee. Caranya ada dalam `banding-harga/PANDUAN.md`; di Hostinger, isi key dalam Environment variables.

## Susunan di Hostinger
| Apa | Di mana |
|---|---|
| App | `~/domains/saurusshop.com/hbuilds` (Node.js 24, jenis "other", mula dari `hosting.js`, tiada build) |
| Rekod, gambar dan token | `~/saurusshop-data` (ditetapkan oleh `DATA_DIR`) |
| Laravel 13, tak digunakan sekarang | `~/domains/saurusshop.com/laravel`, fail awamnya dalam `laravel/public_html-simpanan` |
| Database Laravel, tak digunakan sekarang | `u260189434_saurus` |

- Price Compare simpan rekod dalam fail, bukan database.
- Rekod di sini berasingan daripada app PC dan versi phone.

## Kemas kini app
1. Zip `package.json`, `server.js`, `hosting.js`, `lib` dan `public` sahaja, kemudian deploy ke saurusshop.com.
2. Pastikan folder `hbuilds` kekal 700. Kalau 755, Hostinger hantar fail `public` terus tanpa melalui app, dan browser simpan versi lama selama 7 hari.
3. Pastikan `.htaccess` dalam `public_html` hanya ada baris `Passenger...` dan `SetEnv...`. Peraturan `index.php` milik Laravel tak patut ada.
