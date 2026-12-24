# Price Compare (Banding Harga eBay & Shopee)

## Buka app
Klik dua kali `mula.bat`. App dibuka di http://localhost:4321. Biarkan tetingkap hitam tu terbuka. Kalau ditutup, app berhenti dan page tunjuk "The app isn't running". Data tak hilang; klik `mula.bat` semula.

Nak jadikan app di PC: dalam Chrome atau Edge, tekan ikon pasang di bar alamat.

## Cara guna
1. **Products**: isi nama, pilih nak jual di eBay atau Shopee, tampal link dan harga Shopee.
2. App cari harga eBay dan beri cadangan harga untuk margin 30% hingga 45%.
3. Pilih harga, lengkapkan listing, tekan **Submit for approval**.
4. **Approvals**: semak, kemudian luluskan. Tanpa langkah ni, tiada apa dipublish. Kalau listing diubah, kau kena luluskan semula.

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

## Hidupkan data sebenar
Salin `.env.example` jadi `.env`, isi, kemudian buka semula app. Jangan hantar key dalam chat atau GitHub.

### eBay
1. Daftar di https://developer.ebay.com dan buat keyset Production.
2. Isi `EBAY_CLIENT_ID` dan `EBAY_CLIENT_SECRET`. Ini cukup untuk cuba carian harga; eBay mungkin minta kelulusan tambahan untuk Browse API.
3. Untuk publish: buat RuName (`EBAY_RUNAME`), business policies (bayaran, pulangan, penghantaran) dan lokasi inventori, kemudian isi ID masing-masing.
4. Dalam app: Settings → Open login for eBay → tampal URL penuh selepas log masuk.

### Shopee
1. Mohon akaun developer di https://open.shopee.com. Shopee akan semak permohonan; semak di sana sama ada akaun seller individu layak.
2. Isi `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY` dan `SHOPEE_REDIRECT_URL` (sama seperti yang didaftarkan di Shopee).
3. Dalam app: Settings → Open login for Shopee → tampal URL penuh selepas log masuk.

### Publish sebenar
Tukar `PUBLISH_LIVE=ya` hanya selepas akaun disambung. Cuba satu barang dulu dan semak di Seller Hub atau Seller Center.

## Buka di phone
- **WiFi sama**: isi `APP_PASSWORD`, tukar `HOST=0.0.0.0`, kemudian buka `http://<IP PC>:4321`. PC mesti hidup. Sambungan ni tak disulitkan, jadi guna WiFi rumah sahaja.
- **Website dari mana-mana, dan pasang sebagai app di phone**: perlukan hosting Node.js dengan HTTPS dan storan kekal untuk folder `data`. Isi `APP_PASSWORD`, `HOST=0.0.0.0` dan key di tetapan hosting.

## Untuk developer
`npm start` untuk jalankan, `npm test` untuk ujian. Data dan token disimpan dalam `data/db.json`, yang tak naik ke GitHub.
