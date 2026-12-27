# Price Compare (Banding Harga eBay & Shopee)

## Buka app
Klik dua kali `mula.bat`. App dibuka di http://localhost:4321. Biarkan tetingkap hitam tu terbuka. Kalau ditutup, app berhenti dan page tunjuk "The app isn't running". Data tak hilang; klik `mula.bat` semula.

Nak jadikan app di PC: dalam Chrome atau Edge, tekan ikon pasang di bar alamat.

## Cara guna
1. **Price check**: taip nama barang atau tampal link Shopee, tekan **Check price**.
2. **Compare prices**: tengok harga eBay dan Shopee sebelah-menyebelah. Tanpa key, tekan **Open on eBay** / **Open on Shopee**, kemudian isi harga yang kau nampak. **See sold prices** tunjuk harga yang betul-betul terjual.
3. **Decide**: isi kos dan pos. App tunjuk untung, margin dan harga cadangan. Tekan **Proceed** atau **Skip it**.
4. **Listing**: Proceed akan isi tajuk, harga, kategori (kalau ada key eBay) dan penerangan. Tambah gambar dan butiran barang; penerangan ditulis semula ikut butiran tu, selagi kau belum ubah sendiri.
5. **Review and approve**: semak rupa listing, kemudian luluskan. Tanpa langkah ni, tiada apa dipublish. Kalau listing diubah, kau kena luluskan semula.

## Jejak stok dan duit
Tekan **+ Record** di Dashboard, kemudian pilih:

| Pilihan | Bila guna | Stok | Duit |
|---|---|---|---|
| Sale | Barang terjual | Keluar | Masuk, selepas payout diterima |
| Stock bought | Beli stok | Masuk | Keluar |
| Expense | Pos, kotak, iklan | – | Keluar |
| Other income | Duit masuk selain jualan | – | Masuk |
| Stock adjustment | Barang rosak, hilang atau salah kira | Tambah/tolak | – |

- Mula dengan stok yang kau ada sekarang: guna **Stock bought** dan isi jumlah yang kau bayar dulu. Tarikhkan ikut masa beli supaya duit keluar bulan ni tak lari.
- Bila duit jualan masuk bank, buka **Money** dan tekan **Mark received**. Sebelum tu ia duduk dalam Upcoming payouts dan belum dikira sebagai Money in.
- **Net cash** ialah duit masuk tolak duit keluar, bukan untung. Beli stok banyak akan buat ia negatif walaupun jualan elok.
- Rekod diisi sendiri. App belum tarik order dari Shopee, eBay atau payment gateway.
- **Export for Excel** simpan semua rekod sebagai CSV. Buat selalu sebagai salinan, sebab data hanya ada dalam PC ni.

## Kiraan
- Margin = untung bersih ÷ harga jual (bukan ÷ modal).
- Harga jual = (kos + yuran tetap) ÷ (1 − yuran % − margin %).
- Yuran asal dalam Settings ialah **anggaran**. Tukar ikut penyata akaun kau.
- Harga eBay ialah harga yang seller minta, bukan harga yang dah terjual.

## Sambung eBay
Semua dibuat dalam **Settings → Connect eBay**. Jangan hantar key dalam chat atau GitHub.
1. Daftar di https://developer.ebay.com dan buat keyset **Production**. Tampal App ID dan Cert ID untuk semakan harga automatik. eBay mungkin minta kelulusan tambahan untuk Browse API.
2. Buat RuName (User Tokens → Get a Token from eBay via Your Application), tampal, kemudian **Log in to eBay** dan tampal alamat penuh selepas log masuk.
3. **Load from eBay**, kemudian pilih polisi bayaran, pulangan, penghantaran dan lokasi. Akaun mesti guna business policies.
4. **Turn on live publishing**. Cuba satu barang dulu dan semak di Seller Hub.

## Harga Shopee automatik (pilihan)
Perlukan akaun Shopee Affiliate dengan akses Open API. Tampal key dalam Settings. Bahagian ni ditulis tanpa dokumen rasmi Shopee, jadi mungkin perlu dibetulkan bila key sebenar ada.

## Publish ke Shopee (pilihan)
1. Mohon akaun developer di https://open.shopee.com dan semak sama ada akaun seller individu layak.
2. Salin `.env.example` jadi `.env`, isi `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY` dan `SHOPEE_REDIRECT_URL`, kemudian buka semula app.
3. Settings → **Log in to Shopee** → tampal alamat penuh selepas log masuk.

## Buka di phone
- **Versi phone (paling senang)**: https://claude.ai/artifact/L4DEJuufmmHAhU16dt7Q6k, log masuk dengan akaun Claude yang sama. PC tak perlu hidup. Rekodnya berasingan daripada app PC. Harga diisi sendiri, dan listing disalin ke eBay, bukan dihantar automatik.
- **WiFi sama**: isi `APP_PASSWORD`, tukar `HOST=0.0.0.0`, kemudian buka `http://<IP PC>:4321`. PC mesti hidup. Sambungan ni tak disulitkan, jadi guna WiFi rumah sahaja.
- **Website dari mana-mana, dan pasang sebagai app di phone**: perlukan hosting Node.js dengan HTTPS dan storan kekal untuk folder `data`. Isi `APP_PASSWORD`, `HOST=0.0.0.0` dan key di tetapan hosting.

## Buka di hagormy.com
- App ni berjalan di Hostinger melalui `hosting.js` (Node.js 24, jenis "other", tiada build). PC tak perlu hidup.
- Kata laluan dicipta sendiri melalui link sekali guna (`https://hagormy.com/#setup=KOD`). Tanpa kata laluan atau link yang sah, app terkunci. Lupa kata laluan: minta Claude buat link baru. Rekod tak hilang, dan semua peranti kena log masuk semula.
- Link dibuat dengan menulis `setup.json` (`hash` SHA-256 bagi kod, `until` dalam milisaat) ke `~/price-compare-data`. Kod asal jangan disimpan dalam repo.
- `APP_PASSWORD` dalam Environment variables di hPanel masih boleh diguna, dan ia mengatasi kata laluan tadi.
- Rekod dan gambar disimpan dalam `~/price-compare-data` di Hostinger, di luar folder app, supaya kekal bila app dikemas kini. Ia berasingan daripada app PC dan versi phone.
- Untuk kemas kini: zip `package.json`, `server.js`, `hosting.js`, `lib` dan `public` sahaja.

## Buka di saurusshop.com
**Website utama untuk app ni.** App yang sama, dengan rekod berasingan daripada hagormy.com. Kemas kini di sini dulu. Cara buka kunci dan sambung akaun ada dalam `saurusshop/PANDUAN.md`.

## Untuk developer
`npm start` untuk jalankan, `npm test` untuk ujian. Data, key, token dan gambar disimpan dalam folder `data`, yang tak naik ke GitHub.

Logik dikongsi dalam `lib/core.js`. Versi phone guna `phone/index.html` dan `phone/backend.js`, serta fail lain dari `public` dan `lib`.
