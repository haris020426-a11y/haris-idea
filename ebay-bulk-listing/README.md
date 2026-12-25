# Template Bulk Listing eBay

Template CSV untuk upload banyak listing sekali gus guna **Seller Hub Reports** (dulu dipanggil File Exchange).

Fail: [`ebay-listing-template.csv`](ebay-listing-template.csv). Satu baris untuk satu produk.

## Cara guna

1. Masuk **Seller Hub → Reports → Upload → Get template**, dan download template ikut kategori produk sebenar. Template rasmi ini ada senarai item specifics (`C:...`) yang betul untuk kategori tu.
2. Guna fail dalam repo ni sebagai panduan untuk isi kolum.
3. Simpan sebagai CSV (UTF-8), kemudian upload di **Reports → Upload**.
4. **Test dengan 1–2 item dulu.** eBay terus listkan item sebaik fail di-upload.

## Kolum wajib (tanda `*`)

| Kolum | Apa nak isi | Contoh |
|---|---|---|
| `*Action(...)` | `Add` untuk listing baru. Header ni juga tetapkan SiteID, negara barang dan mata wang | `Add` |
| `*CategoryID` | Nombor kategori eBay | `261328` |
| `*Title` | Tajuk produk, maksimum 80 aksara | |
| `*ConditionID` | Kod condition dalam bentuk nombor | `1000` = New |
| `*Format` | Jenis listing | `FixedPrice` atau `Auction` |
| `*Duration` | Tempoh listing | `GTC` |
| `*StartPrice` | Harga | `19.99` |
| `*Quantity` | Stok | `10` |
| `*Location` | Bandar lokasi barang | `Shah Alam` |
| `*PostalCode` | Poskod | `40000` |
| `*DispatchTimeMax` | Berapa hari untuk pos | `3` |

## Kolum penting (tak wajib, tapi disyorkan)

- `CustomLabel`: SKU kau sendiri. Senang untuk update harga dan stok secara bulk nanti.
- `PicURL`: link gambar yang di-host online (bukan fail dari komputer). Kalau lebih dari satu gambar, pisahkan dengan `|`.
- `Description`: deskripsi produk. Boleh guna HTML.
- `ShippingProfileName` / `ReturnProfileName` / `PaymentProfileName`: nama business policy yang dah diset dalam akaun eBay.
- `C:Brand`, `C:Type` dan lain-lain: item specifics. Kolum ni berbeza ikut kategori.

## Warna dalam template rasmi eBay

- **Merah**: field wajib belum diisi
- **Kuning**: item specifics yang akan jadi wajib tak lama lagi
- **Biru**: item specifics yang disyorkan

## Nota

- Tukar `SiteID` / `Currency` dalam header ikut site eBay yang digunakan (contoh: `US` / `USD` untuk eBay.com).
- Sesetengah kategori minta field tambahan (contoh: Manufacturer Address, maklumat regulatory). Download template ikut kategori yang betul supaya upload tak gagal.
- Untuk eBay Australia, Seller Hub Reports hanya untuk Pro seller mulai 1 Jun 2026.
