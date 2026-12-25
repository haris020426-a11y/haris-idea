# saurusshop.com

App sendiri untuk sambungkan akaun developer Shopee dan eBay. Dibina dengan Laravel 13, dipasang 25 Disember 2026. Setakat ini hanya page permulaan Laravel; sambungan Shopee dan eBay belum dibina.

## Susunan di Hostinger
| Apa | Di mana |
|---|---|
| Kod app | `~/domains/saurusshop.com/laravel` (pelawat tak boleh buka) |
| Fail awam (`index.php`, `.htaccess`, gambar, CSS) | `~/domains/saurusshop.com/public_html` |
| Tetapan, kata laluan database dan key | `~/domains/saurusshop.com/laravel/.env` |
| Database | `u260189434_saurus`, sambung melalui `127.0.0.1` |

- `public_html/index.php` diubah supaya menunjuk ke `../laravel`. Jangan ganti dengan `index.php` asal Laravel.
- Folder `laravel/public` tak dipakai. Letak fail awam dalam `public_html`.

## Untuk developer
- Guna PHP 8.3 bila jalankan arahan: `/opt/alt/php83/usr/bin/php artisan ...`. `php` biasa di server ialah 8.2, terlalu lama untuk Laravel 13.
- Lepas ubah `.env` atau route: `artisan config:cache` dan `artisan route:cache`. Tanpa ini, perubahan tak dipakai.
- Kod app hanya ada di server, belum dalam repo ini. Jangan simpan `.env` atau key dalam repo.
