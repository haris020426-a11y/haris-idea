# saurusshop.com

Laman ini menjalankan app Price Compare (folder `banding-harga` dalam repo ini) di Hostinger. Dipasang 25 Disember 2026.

## Buka kunci app
App terkunci sehingga kau sendiri tetapkan kata laluan:
1. hPanel → Websites → saurusshop.com → Environment variables.
2. Tambah `APP_PASSWORD`, sekurang-kurangnya 12 aksara. **Jangan padam `DATA_DIR`.**
3. Simpan, kemudian mulakan semula app.

## Sambung eBay dan Shopee
Jangan hantar key dalam chat atau GitHub.
- **eBay**: isi App ID, Cert ID dan RuName dalam Settings app. Dalam eBay Developer, alamat selepas log masuk (accepted URL) untuk RuName: `https://saurusshop.com/`.
- **Shopee**: tambah `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY` dan `SHOPEE_REDIRECT_URL` (`https://saurusshop.com/`) dalam Environment variables di hPanel. Daftarkan domain yang sama dalam Shopee Open Platform.
- Selepas log masuk eBay atau Shopee, salin alamat penuh di bar alamat dan tampal dalam Settings app.

## Susunan di Hostinger
| Apa | Di mana |
|---|---|
| App | `~/domains/saurusshop.com/hbuilds` (Node.js 24, jenis "other", mula dari `hosting.js`, tiada build) |
| Rekod, gambar dan token | `~/saurusshop-data` (ditetapkan oleh `DATA_DIR`) |
| Laravel 13, tak digunakan sekarang | `~/domains/saurusshop.com/laravel`, fail awamnya dalam `laravel/public_html-simpanan` |
| Database Laravel, tak digunakan sekarang | `u260189434_saurus` |

- Price Compare simpan rekod dalam fail, bukan database.
- Rekod di sini berasingan daripada app PC, versi phone dan hagormy.com.

## Kemas kini app
1. Zip `package.json`, `server.js`, `hosting.js`, `lib` dan `public` sahaja, kemudian deploy ke saurusshop.com.
2. Pastikan folder `hbuilds` kekal 700. Kalau 755, Hostinger hantar fail `public` terus tanpa melalui app, dan browser simpan versi lama selama 7 hari.
3. Pastikan `.htaccess` dalam `public_html` hanya ada baris `Passenger...` dan `SetEnv...`. Peraturan `index.php` milik Laravel tak patut ada.
