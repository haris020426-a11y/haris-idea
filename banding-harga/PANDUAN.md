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
- Rekod diisi sendiri. Order eBay boleh ditarik selepas akaun disambung: buka **Money → eBay orders**, pilih produk, kemudian **Add**. Tiada order masuk rekod tanpa ditekan. Order Shopee dan payment gateway masih diisi sendiri.
- **Export for Excel** simpan semua rekod sebagai CSV. Buat selalu sebagai salinan, sebab data hanya ada dalam PC ni.

## Resit untuk LHDN

1. **Sekali sahaja:** **Settings → Read receipts with Claude**, buat API key di Claude Console, isi kredit, dan tampal key. Ini akaun berbayar yang berasingan, dicaj ikut guna.
2. Tekan **Scan receipt** (di Dashboard, Money atau Receipts), pilih satu atau beberapa gambar.
3. App isi kedai, jumlah, tarikh, nombor resit, cukai dan kategori. Yang tak jelas ditanda **Check this**. Banding dengan gambar, baru tekan **Save receipt**. Tak ada apa-apa disimpan sebelum itu.
4. Resit beli barang jualan boleh terus masuk stok: pilih **Stock and goods to sell**.

Tanpa key pun boleh guna, cuma butiran kena taip sendiri.

Halaman **Receipts** tunjuk belanja ikut tahun dan kategori, termasuk rekod yang belum ada resit. **Print for LHDN** keluarkan senarai berserta semua gambar resit. **Export for Excel** ada lajur kategori, kedai, nombor resit dan cukai.

- Setiap gambar resit yang di-scan dihantar ke Anthropic untuk dibaca.
- Simpan resit asal 7 tahun. Gambar dalam app untuk mudah cari dan tunjuk, bukan ganti resit asal.
- Padam rekod akan padam gambar resitnya sekali.

## Invois, slip gaji dan dokumen lain

Isi **Business details** dulu (nama, SSM, alamat, logo, akaun bank), kemudian buka **Documents**:

| Dokumen | Untuk |
|---|---|
| Invoice | Minta pelanggan bayar |
| Quotation | Beri harga sebelum jual |
| Official receipt | Sahkan pelanggan dah bayar |
| Delivery order | Senarai barang yang dihantar |
| Payment voucher | Bukti kau bayar siapa dan untuk apa |
| Payslip | Slip gaji bulanan pekerja |

- Nombor diberi automatik, contohnya `INV-2026-0001`. Dokumen yang dah disimpan tak boleh diubah; batalkan dan buat salinan baru.
- **Print or save as PDF** untuk hantar kepada pelanggan atau pekerja.
- **Record money received** atau **Record net pay** masukkan jumlah itu ke Money, sekali sahaja.
- Invois ini invois biasa, **bukan e-Invois** yang disahkan LHDN melalui MyInvois.
- Slip gaji: KWSP dan SIP boleh dianggar (warganegara bawah 60 tahun), dan kena semak dengan jadual rasmi. PERKESO dan PCB kau isi sendiri.

## Kiraan
- Margin = untung bersih ÷ harga jual (bukan ÷ modal).
- Harga jual = (kos + yuran tetap) ÷ (1 − yuran % − margin %).
- Yuran asal dalam Settings ialah **anggaran**. Tukar ikut penyata akaun kau.
- Harga eBay ialah harga yang seller minta, bukan harga yang dah terjual.

## Best sellers: barang yang terjual dalam 30 hari

**Tarikh jualan terakhir.** API eBay tak beri tarikh ni, jadi ia diambil dari halaman Sold items yang kau tampal. Tekan **Add sold dates** di atas senarai (satu halaman, banyak barang) atau **Find it** pada satu barang, salin halaman eBay, tampal, kemudian **Save dates**. Tarikh disimpan 120 hari.

**Banding dengan Shopee.** Setiap barang tunjuk harga beli paling tinggi untuk capai margin minimum. Tekan **Find on Shopee**, isi harga yang kau nampak, dan **Compare** tunjuk untung selepas yuran dan pos. Kalau key Shopee Affiliate dah diisi dalam Settings, harga dicari sendiri dan padanan paling serupa ditunjuk; semak dulu ia barang yang sama. Harga tu dibawa sekali bila kau tekan **Make listing**.
**Penjual di Malaysia sahaja.** Link carian minta eBay tapis ke Malaysia, dan app semak lokasi pada setiap barang yang ditampal: negara lain dibuang. Barang yang eBay tak tunjuk lokasinya tak disimpan, melainkan kau tanda sendiri bahawa halaman tu memang ditapis ke Malaysia. Lokasi ialah apa yang penjual tulis pada barang, bukan bukti pendaftaran syarikat.

### Automatik (perlukan key eBay)
Selepas eBay disambung dalam **Settings**, tekan satu kategori, **All categories**, atau taip barang dan tekan **Show best sellers**. App tanya API rasmi eBay untuk barang baru yang berada di Malaysia, dan susun ikut anggaran jumlah terjual. **Make listing** siapkan listing untuk kau semak.

- Jumlah terjual ialah anggaran eBay sejak listing tu dibuat, bukan 30 hari lepas. Purata sebulan dikira app kalau listing dah lebih 30 hari.
- Setiap carian semak sampai 40 listing yang eBay letak di atas (15 setiap kategori untuk **All categories**), jadi bukan semua listing di Malaysia.
- Hasil diguna semula selama sejam. Tekan **Check again** untuk data baru. Hasil tak disimpan sampai kau pilih satu.

### Jualan 30 hari yang tepat (salin sendiri)
Senarai ni datang dari halaman **Sold items** eBay yang kau salin sendiri. API jualan eBay tak dibuka kepada developer baru, dan eBay melarang robot membaca laman mereka, jadi app tak ambil data tu sendiri.
1. Buka **Best sellers**, taip jenis barang atau pilih kategori, tekan **Find sold items** (atau **Open sold items on eBay** kalau eBay dah disambung). eBay dibuka dengan tapisan siap: barang baru, dah terjual, yang terkini di atas.
2. Log masuk eBay kalau diminta (sejak Julai 2026 eBay perlukan log masuk untuk tengok barang terjual) dan pastikan **Item location** ialah Malaysia. Tekan Ctrl+A kemudian Ctrl+C. Balik ke app dan tekan Ctrl+V dalam kotak.
3. App buang penjual luar Malaysia dan jualan yang lebih 30 hari, kumpulkan barang yang sama, dan susun ikut yang paling banyak terjual. Semak, kemudian **Save this list**.
4. Barang paling laku keluar sebagai **slide show** di atas halaman. Hanya barang yang bertanda **Sold** di eBay masuk. Tekan satu slide dan listing terus disiapkan: tajuk, penerangan dan harga cadangan.
   - Penerangan hanya guna butiran yang disebut kebanyakan tajuk terjual (bahan, saiz, ciri). Semak dengan barang kau sendiri.
   - Harga ikut harga terjual, dan app beritahu berapa paling mahal kau patut beli untuk capai margin. Bila kos diisi, harga dikira semula selagi kau belum ubah sendiri. Tanpa kos, listing tak boleh dihantar untuk kelulusan.
   - Tambah gambar kau sendiri. **Edit my photos for me** cerahkan gambar; kalau latarnya kosong dan cerah, ia diputihkan dan barang diletak di tengah.
   - Masih perlukan **Review** dan approve sebelum apa-apa dipublish.
5. Tekan **Update** setiap minggu dan tampal halaman baru. Jualan baru ditambah dan yang lama gugur sendiri. Dashboard ingatkan selepas 7 hari.

Bilangan terjual dikira dari halaman yang ditampal sahaja, jadi jumlah sebenar mungkin lebih. App tak salin gambar atau penerangan penjual lain: guna gambar dan ayat sendiri, dan pastikan kau dibenarkan jual jenama tu.

## Jambatan dengan Shopee (tanpa API)
Semua langkah perlu disahkan oleh kau. App tak simpan, ubah atau publish apa-apa sendiri.
1. Dalam Shopee, tekan **Share** dan salin pautan, kemudian **Paste from Shopee** dalam Price check. Di Android, app yang dah dipasang juga ada dalam senarai Share.
2. Semak nama, harga dan pautan dalam kotak **From Shopee**, kemudian **Add and compare**. Pautan sahaja tak ada harga, jadi isi harga sendiri. Barang yang dah ada akan ditawarkan **Update its Shopee price**.
3. Selepas **Proceed**, siapkan listing, kemudian **Review** dan approve. Untuk jual di Shopee, pilih **Sell on: Shopee**; tanpa akaun Shopee disambung, app bagi butang salin dan kau tampal sendiri dalam Seller Centre.
4. Harga Shopee berubah? Isi **Price now** dalam kad Shopee. App tunjuk margin baru dan cadangan harga. Listing yang dah live tak diubah; yang belum live perlu diluluskan semula. Dashboard ingatkan kalau harga dah lebih 7 hari tak disemak.

Guna gambar sendiri atau yang kau ada kebenaran.

## Kos pos Orange Connex dan berat barang
- Kos pos ikut kadar **eBay SpeedPAK via Quantium, Malaysia ke US**, disemak di kalkulator rasmi Orange Connex pada 28 Disember 2026. Dicaj ikut berat sebenar: setiap 100 g sampai 2 kg, kemudian setiap 0.5 kg sampai 5 kg. Kotak maksimum 60 cm panjang, dan panjang + lebar + tinggi 90 cm.
- App anggarkan berat siap bungkus daripada berat yang tertulis (contoh "500g x 2"), barang serupa yang kau dah timbang, atau jenis barang. Kalau tak pasti, app biarkan kosong.
- Anggaran bukan muktamad. Timbang barang dengan kotaknya, isi **Packed weight**, atau tekan **Confirm**. Listing eBay tak boleh dihantar untuk kelulusan sebelum berat disahkan atau kos pos diisi sendiri.
- Kos yang kau isi dalam **Shipping you pay** sentiasa mengatasi kiraan app. Lebih 5 kg, atau nak guna FedEx/DHL: ambil harga di kalkulator dan isi sendiri.
- **Duti US** dicaj oleh Orange Connex kepada kau, ditambah 4.5% yuran proses. Isi peratusnya dalam **Settings** (salin dari SpeedPAK Seller Portal). Selagi kosong, app beri amaran dan untung yang ditunjuk belum tolak duti.
- Kadar naik? Isi **Add to SpeedPAK rates (%)** dalam Settings. Jadual kadar ada dalam `lib/shipping.js`.

## CPaSS shipping: sediakan parcel dan label

CPaSS (cpass.ebay.com) ialah laman penghantaran eBay. Ia tiada API untuk app luar, jadi **Quote**, label dan pickup tetap kau tekan di CPaSS. App sediakan semua yang borang CPaSS minta dan jejak setiap order.

1. Buka **CPaSS shipping** di menu, atau tekan **Prepare parcel** pada satu order di **Orders**.
2. Isi nama barang dalam English, negara asal, HS code, berat dan saiz, kemudian tekan **Save details**. Butiran ni diingat untuk order seterusnya bagi barang yang sama.
3. Tekan **Copy** di sebelah setiap ruang dan tampal dalam CPaSS. **Copy all** menyalin semuanya sebagai satu senarai.
4. Selepas tekan Quote di CPaSS, taip harganya dalam app. App tunjuk beza dengan jangkaan, dan boleh masukkan kos tu dalam **Money** sebagai postage bila kau tekan.
5. Simpan nombor tracking dan tarikh pickup. Bila eBay dah tunjuk tracking, order tu keluar sendiri dari senarai.

- **HS code** ialah cadangan ikut nama barang. Semak dengan ikon kompas dalam CPaSS sebelum guna.
- **Country of origin** mesti negara sebenar barang dibuat. App tak isi "Malaysia" sendiri, sebab borang kastam yang salah boleh buat parcel ditahan.
- **Orange Connex balance**: taip baki yang CPaSS tunjuk. App tolak setiap quote selepas tu, dan beritahu bila baki tak cukup untuk parcel yang menunggu.
- Selepas dua quote, app cadangkan **Extra per parcel** yang lebih tepat. Ia hanya berubah bila kau tekan.
- **Carrier may refuse**: Orange Connex ada senarai barang yang mereka tak bawa, termasuk ubat, salap, makanan, minyak wangi, lilin dan pisau. App beri amaran ikut tajuk, tapi tak halang. Tanda yang sama keluar dalam Daily AI dan Approvals, dan Daily AI tetap pilih barang tu. Kalau kau dah tanya dan mereka terima, tekan **They accept it**. Senarai dibaca pada 2 Jan 2027.
- Nama dan alamat pembeli tak ditunjuk dan tak disimpan, sebab CPaSS ambil terus dari eBay.

## Price monitor: harga ikut keputusan kau

- App banding setiap listing live dengan purata penjual lain di ebay.com, sekali sehari, dan cadangkan harga.
- Kau boleh letak **harga apa pun**, walaupun bawah ROI atau rugi. Semasa kau taip, app tunjuk untung atau rugi setiap jualan, dan sekali lagi sebelum kau sahkan. Ia tak menghalang.
- Harga pilihan kau ditanda **Your choice** dan tak dikira sebagai masalah lagi.

## Customer service: cadangan balasan

- **Replies to approve** ada di atas halaman **Customer service**. Setiap pembeli yang menunggu dah ada cadangan jawapan.
- **Approve and send** hantar tepat apa yang dipaparkan. **Edit** untuk ubah dulu. **No reply needed** buang dari senarai sampai pembeli menulis lagi.
- Tiada apa dihantar tanpa kau tekan. Kalau pembeli menulis lagi selepas kau membuka halaman, app berhenti dan tunjuk mesej baru dulu.
- Tanpa key Claude, cadangan datang daripada jawapan siap dan status order. Kalau app tak pasti maksud soalan, ia beritahu supaya kau edit.
- Dengan key Claude, setiap mesej baru (30 hari terakhir) terus dijawab khusus untuk soalan tu. Perbualan dihantar kepada Anthropic dan setiap cadangan ada kos. Boleh dimatikan dengan **Turn off** di halaman yang sama.
- Mesej pembeli tak disimpan di server. Cadangan Claude disimpan dalam browser kau sahaja, dan dibuang bila dah dijawab.

## Akaun rakan (sampai 5 orang)

- **Settings > Team accounts > Add person**: isi nama dan username, salin link, dan hantar kepada orang tu sahaja. Link boleh dipakai sekali, dalam 7 hari.
- Orang tu buka link, cipta kata laluan sendiri, kemudian **Settings > Log in to eBay** dengan akaun eBay seller sendiri. Lepas tu pilih polisi dan hidupkan live publishing.
- Stok, duit, resit, mesej, listing, gambar, tetapan dan Daily AI setiap orang disimpan berasingan (`people/<id>/` dalam folder data).
- Yang dikongsi hanya API key eBay dan Shopee Affiliate pemilik. Key tu tak ditunjuk kepada sesiapa. Key Claude dan Gemini tak dikongsi sebab ada kos.
- Setiap rakan dapat 700 carian eBay sehari, supaya had harian API key tak dihabiskan oleh seorang.
- Daily AI tak beri barang yang sama kepada dua akaun. Barang dikira diambil bila ia ada dalam draf, listing atau senarai **Needs a Shopee price** orang lain (sama listing eBay, atau tajuknya hampir sama). Ia bebas semula bila orang tu tekan **Not this one**, **Disapprove** atau padam. Setiap rakan juga mula dari halaman carian yang berlainan. Barang yang kau tambah sendiri tak dihalang.
- **Turn off** melog keluar orang tu dan menghentikan Daily AI dia; rekodnya kekal. **Delete** hanya boleh selepas dimatikan, dan memadam semua rekodnya di laman ni. Listing di eBay tak disentuh.
- Lupa kata laluan: tekan **Reset password** dan hantar link baru.

## Semakan keselamatan eBay dan Seller guide

- Listing sentiasa naik di **ebay.com (US)** dalam US$, bukan ebay.com.my. Sebelum publish, app tanya eBay laman mana tawaran tu. Kalau bukan ebay.com, ia berhenti dan tiada apa-apa dipublish.
- **eBay safety check** ada di bawah setiap listing eBay. **✕** mesti dibetulkan dulu, listing tak boleh diluluskan. **!** perlu dibaca. **+** ialah cara nak buat listing lebih baik.
- Yang dihalang: barang tiruan, barang yang eBay larang (vape, arak, benih, senjata dan sebagainya), nombor telefon, emel, WhatsApp atau website dalam listing, gambar yang dipaut dari Shopee, Amazon atau listing eBay lain, jenama dalam tajuk tapi **Brand** kosong, dan listing berganda.
- Sebelum publish betul-betul, kau kena tanda tiga perkara sendiri: barang memang ada, gambar milik kau, dan barang tulen. Tukar gambar, tandanya kena buat semula.
- Dalam **Best sellers**, barang berisiko ditanda awal supaya kau tak beli stok yang tak boleh dijual.
- **Seller guide** (di phone: Settings, Open guide) tunjuk order yang perlu dihantar dan tarikh akhirnya, peratus order yang kau batalkan, langkah persediaan, langkah setiap order melalui CPaSS, dan apa nak buat bila ada masalah.
- Semakan ni baca perkataan dan nombor sahaja. Ia mengurangkan risiko, tapi tak boleh jamin akaun takkan disekat, sebab eBay yang buat keputusan.
- Tetapan baru: **Promoted Listings (%)**, **Extra per parcel (RM)** kalau Quote CPaSS lebih tinggi daripada app, dan **Minimum profit per sale (RM)**. Semuanya 0 sampai kau ubah.

## Team report research: laporan daripada staff AI

- Buka **Team report research** dalam menu. Di phone: **Settings**, **Open reports**. Laporan baru ditanda **New** dan disebut di Dashboard.
- Untuk sambung staff AI: tekan **Create team key**, salin kunci, kemudian **Copy instructions for AI**. Beri dua-dua kepada staff AI. Kunci ditunjuk sekali sahaja.
- Kunci tu hanya boleh **menambah laporan** dan **membaca barang laku dari Malaysia di eBay** (12 carian sehari, guna had carian eBay yang sama dengan Daily AI). Ia tak boleh baca rekod, ubah produk atau publish.
- App ingat bilangan terjual setiap kali staff AI menyemak, jadi laporan boleh tunjuk berapa unit terjual sejak semakan lepas. Beza ni mula keluar pada semakan kedua.
- Kalau kunci terlepas kepada orang lain, tekan **Replace key** atau **Turn off key**.
- Kau pun boleh tulis sendiri dengan **Add report**. Had: 500 laporan, 60 laporan sejam.
- Laporan AI ialah nasihat sahaja dan boleh silap. Semak dulu sebelum beli stok atau tukar harga.

## Daily AI: draf listing setiap hari

Buka **Daily AI**. Bila dihidupkan, setiap hari selepas jam yang kau pilih, app akan:

1. Cari barang yang laku di eBay daripada penjual di Malaysia, dalam 10 kategori. Hari berikutnya ia sambung ke halaman carian seterusnya, supaya barang yang keluar tak sama.
2. Buang barang yang berisiko dan yang terlalu mahal. Berisiko bermaksud filem dan manga yang mungkin salinan, ubat, kosmetik, makanan, phone, lampu kereta atau jenama besar. Terlalu mahal bermaksud harga eBay lebih 8 kali had Shopee kau, contohnya kotak kad US$568.
3. Cari harga Shopee, dan guna yang **bawah had kos** kau (asalnya RM70) untuk draf automatik.
4. Tetapkan harga jual ikut **purata penjual lain di ebay.com** yang jual barang yang sama, kemudian semak untungnya dengan peraturan kau (asalnya RM30 dan ROI 35%). Pek yang bilangannya lain tak dibandingkan, dan harga yang jauh sangat tak dikira.
5. Buat draf listing, sampai **100 sehari**. Bila 500 draf masih menunggu, ia berhenti menambah.
6. Yang tak lepas peraturan **tak dibuang**. Ia masuk ke **Below target**.

AI **tak pernah publish**. Setiap listing tunggu kau di **Approvals**. Had harga, ROI, bilangan dan jam boleh ditukar di bahagian **Rules**.

- **Tanpa key Shopee Affiliate**, app tak boleh cari harga Shopee sendiri. Ia senaraikan barang yang patut disemak di **Needs a Shopee price** (sampai 600). Tekan **Find on Shopee**, kemudian di halaman Shopee tekan Ctrl+A dan Ctrl+C, dan tampal dalam kotak harga. Draf terus dibuat kalau lulus. Bila key dimasukkan, barang yang dah menunggu dicari dulu. Yang belum ada berat masih perlukan kau.
- **Harga purata.** App ambil sampai 5 kedai yang jual barang yang sama, tolak harga yang lebih 30% dari harga tengah, dan guna puratanya sebagai kos. Tekan **Average of … Shopee prices** untuk tengok kedai mana yang dikira. Kau juga boleh taip beberapa harga sendiri, contohnya `27.97 29.61 26.90`. Cara ni sama dalam **Best sellers** dan halaman produk.
- **Butiran terisi sendiri.** Warna, bahan, saiz dan seumpamanya diambil dari listing eBay yang laku tu, dan masuk ke dalam penerangan. Jenama penjual lain, negara asal, nombor siri, tarikh luput dan berat tak disalin. Semak dengan barang kau.
- **Approve** atau **Disapprove** terus dari senarai bila listing dah lengkap. Gambar tetap kena gambar kau sendiri, atau gambar yang tuan dia benarkan. Gambar penjual Shopee tak diambil.
- **Dengan key Claude**, padanan barang disemak lebih teliti (saiz, bilangan, versi). Tanpanya, padanan ikut nama sahaja.
- Beli barang dulu dan semak sebelum kau luluskan. eBay tak benarkan hantar terus dari penjual Shopee kepada pembeli.

- Draf automatik yang belum live dibanding semula dengan penjual lain seminggu sekali. Harga yang kau taip sendiri tak disentuh.

## Below target: barang yang tak lepas ROI

Semua barang yang AI jumpa tapi tak lepas peraturan dikumpul di sini, sampai 1,500. Harga Shopee yang dah dicari disimpan sekali.

- **Price them all by** tetapkan harga untuk semua: purata harga eBay, ROI, margin atau untung RM.
- Setiap barang ada kotak **Shopee price**, **Shipping**, **Your price**, **Margin**, **ROI** dan **Profit**. Ubah satu, yang lain ikut. Barang yang kau ubah sendiri tak ikut tetapan umum lagi, dan AI tak akan ubah.
- **Make listing** jadikan ia draf di **Approvals**. Tanda beberapa untuk buat sekali gus. Harga yang rugi pun boleh satu demi satu, selepas kau sahkan.
- **Remove** buang barang tu, dan AI tak akan cadangkannya lagi.

## Approvals: siapkan dan luluskan dengan cepat

- **Ready** ialah listing yang dah lengkap. Tanda satu, beberapa atau semua, kemudian publish atau jadualkan.
- **To finish** ialah listing yang masih kurang sesuatu. Tekan **Finish**: satu tetingkap tunjuk hanya apa yang kurang (gambar, berat, butiran wajib, tiga pengesahan), kemudian terus ke listing seterusnya.
- **Sort by**: Push first, Recently sold, Most sold recently, Sells fastest, Highest ROI, Highest profit, harga atau terbaru. App ingat pilihan kau. Ada juga carian dan tapisan, contohnya **Needs photos**.

## Bila barang terakhir terjual, dan yang mana patut dipush dulu

eBay tak beri tarikh jualan kepada app. Jadi app guna tiga sumber:

- **Tarikh tepat**, bila kau salin halaman Sold items eBay di Best sellers.
- **Antara dua masa**, bila bilangan terjual eBay naik di antara dua semakan. App menyemak barang dalam draf sekali sehari, jadi maklumat ni bertambah selepas beberapa hari.
- **Jualan kau sendiri** dalam rekod.

Dua susunan guna maklumat ni:

- **Recently sold**: barang yang paling baru terjual di atas.
- **Most sold recently**: barang yang paling banyak terjual dalam 7 hari, kemudian 30 hari.

App semak bilangan terjual sekali sehari untuk barang dalam draf, **Needs a Shopee price** dan **Below target**. Susunan ni makin tepat selepas beberapa hari.

Tanda **Push first** beri skor 0 hingga 100: jualan terbaru (40), kelajuan jualan (30) dan ROI (30). Barang yang tarikhnya belum diketahui tak akan dapat Push first. Barang yang rugi atau melanggar peraturan eBay dapat 0. Senarai **Push these first** ada di Dashboard.

## Pengiraan untung rugi

Pengiraan ni datang daripada buku kau, dan digunakan di halaman barang, Approvals, Daily AI dan **Profit calculator** di Price check:

- **You receive** = harga jual tolak yuran eBay, tukaran wang dan duti. **You spend** = barang, pos dan kos lain.
- **Kept from what you receive** = untung dibahagi duit yang sampai. **ROI** = untung dibahagi duit yang kau keluarkan.
- **Break-even price** = harga yang tak untung, tak rugi. **Price to keep 30%** ikut Minimum margin dalam Settings.
- Amaran keluar bila rugi, untung bawah 10%, atau harga lari jauh daripada harga eBay sekarang.

**Profit and loss** di Dashboard dan Money tunjuk untung sebenar: jualan, tolak yuran, tolak kos barang yang terjual, tolak belanja. Stok yang belum terjual tak dikira sebagai rugi.

**Tengok jualan lama:** kad **eBay sales**, **Money in and out** dan **Profit and loss** masing-masing ada butang tempoh. Tekan dan pilih Today, This week, This month, This year, Last 30 days atau **Custom range**. Dalam Custom range ada pintasan Yesterday, Last week, Last month dan Last year, atau isi tarikh sendiri. Setiap kad berubah sendiri; butang tempoh di atas Dashboard mengubah semuanya sekali. Garis putus-putus ialah tempoh sebelumnya. eBay simpan order sampai dua tahun sahaja, jadi jualan eBay yang lebih lama tak boleh ditunjuk.

## ROI dan General

- **ROI** = untung dibanding duit yang kau keluarkan (barang, pos, kos lain). ROI 60% bermaksud belanja RM100, untung RM60 selepas yuran. **Margin** = untung dibanding harga jual.
- Butang **General** ada di halaman setiap barang, dan dalam **Settings**. Pilih **Auto**, **ROI** atau **Margin**, kemudian isi peratus.
- **Save** ubah harga cadangan sahaja. **Save and update** tukar juga harga listing yang belum live, dan setiap satu perlu diluluskan semula.

## Publish banyak barang atau ikut jadual

- Buka **Approvals**. Semua listing yang dah lengkap muncul di situ. Tanda yang kau nak, kemudian **Publish or schedule**.
- Pilih mula sekarang atau pada masa tertentu, dan semua sekali atau satu demi satu (contohnya setiap 3 jam). Masa ikut waktu Malaysia.
- Jarak paling dekat 15 minit, dan paling jauh 3 minggu (had eBay). eBay sendiri mulakan listing tu, jadi app tak perlu dibuka.
- Biar halaman terbuka semasa menghantar. Kalau satu gagal, yang lain diteruskan. Kalau tiga gagal berturut-turut, app berhenti.
- **Unschedule** batalkan listing yang belum bermula.
- **Unlist** turunkan listing yang dah live di ebay.com. Buka barang tu, dan butangnya ada di bar bawah. Barang kekal sebagai draf, jadi kau boleh betulkan dan luluskan semula. Listing baru dapat nombor eBay yang baru. Pesanan yang dah masuk masih kena dihantar.

## Edit gambar dengan AI

- Buat kunci di Google AI Studio, hidupkan billing di sana, dan tampal dalam **Settings**, **Edit photos with AI**. Anggaran US$0.06 setiap gambar, dibayar kepada Google. Had 100 gambar sehari.
- Gambar yang kau muat naik terus diedit dan masuk ke dalam draf: cop, pelekat dan benda lain dibuang, barang diluruskan, latar ditukar.
- AI kedua membandingkan hasil dengan gambar asal. Kalau barang berubah, gambar asal dikekalkan. **Compare with originals** tunjuk dua-dua.
- Kalau gambar ada nama atau logo orang lain, app berhenti dan tanya dulu. Edit hanya kalau kau yang ambil gambar tu atau pemiliknya izinkan.

## Sambung eBay
Semua dibuat dalam **Settings → Connect eBay**. Jangan hantar key dalam chat atau GitHub.
1. Daftar di https://developer.ebay.com dan buat keyset **Production**. eBay biarkan ia tak aktif sehingga notis padam akaun ditetapkan: tekan **Notifications** di sebelah App ID, pilih **Marketplace Account Deletion**, isi email kau, kemudian tampal **Notification endpoint** dan **Verification token** dari Settings app (ada pada versi website sahaja, sebab eBay perlukan alamat https).
2. Tampal App ID dan Cert ID. App terus uji key tu. Carian harga (Browse API) mungkin perlukan kelulusan eBay (Application Growth Check, percuma); sementara tu isi harga eBay sendiri.
3. Buat RuName (User Tokens → Get a Token from eBay via Your Application). Untuk **auth accepted URL**, guna alamat yang Settings app tunjuk. Tampal RuName dalam app, kemudian **Log in to eBay**. Di website, app sambung sendiri selepas log masuk; di PC, tampal alamat penuh.
4. **Load from eBay**, kemudian pilih polisi bayaran, pulangan, penghantaran dan lokasi. Akaun mesti guna business policies.
4. **Turn on live publishing**. Cuba satu barang dulu dan semak di Seller Hub.

## Harga Shopee automatik (pilihan)
Perlukan akaun Shopee Affiliate dengan akses Open API. Tampal key dalam Settings. Bahagian ni ditulis tanpa dokumen rasmi Shopee, jadi mungkin perlu dibetulkan bila key sebenar ada.

## Publish ke Shopee (pilihan)
1. Mohon akaun developer di https://open.shopee.com dan semak sama ada akaun seller individu layak.
2. Salin `.env.example` jadi `.env`, isi `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY` dan `SHOPEE_REDIRECT_URL`, kemudian buka semula app.
3. Settings → **Log in to Shopee** → tampal alamat penuh selepas log masuk.

## Themes: pilih rupa sendiri

Buka **Themes** di menu, atau **Settings → Choose a theme** di phone. Tekan satu kad dan rupanya terus bertukar. Semua halaman, butang dan data kekal sama.

| Tema | Rupa |
| --- | --- |
| Stardust | Yang asal: navy, champagne dan bintang |
| Burgundy | Logam satin burgundy atas hitam, macam telefon premium: bingkai bercahaya dan logo dalam lensa |
| Pearl | Minimalis premium: putih bersih, kaca kabur, angka besar dan banyak ruang |
| Nebula | Angkasa: planet bercincin, panel bulat terapung |
| Clear | Minimalis cerah: putih, tiada kotak, menu teks |
| Midnight | Minimalis gelap: hitam pekat, menu kecil supaya ruang kerja luas |
| Broadsheet | Surat khabar: menu di atas, huruf klasik |
| Terminal | Skrin komputer lama: hijau, bingkai segi empat |
| Batik | Kain merah wain, bunga batik dan pucuk rebung |
| Pop | Blok warna terang, garis tebal, bayang keras |
| Cotton | Lembut dan ceria, sudut bulat |
| Kopitiam | Papan tanda hijau, jubin dinding, lantai dam |

- Pilihan disimpan **ikut akaun**. Setiap rakan pilih tema sendiri, dan pilihan tu ikut ke phone dan komputer lain.
- Di atas setiap halaman ada sapaan **Hello, welcome back**: pemilik nampak **Admin Haris**, rakan nampak username sendiri.
- Halaman log masuk guna tema terakhir yang dipakai pada peranti tu.
- Di phone, menu kekal di bawah skrin dalam semua tema.
- Invois, resit dan dokumen lain untuk pelanggan **tak berubah** ikut tema.

## Keselamatan: Settings → Security

- **Two-step login**: selepas kata laluan, app minta kod 6 angka dari phone. Pasang Google Authenticator atau Microsoft Authenticator, tekan **Turn on**, imbas kod QR (atau taip key), kemudian masukkan kod. Simpan 8 **recovery code** yang ditunjuk sekali tu di tempat lain. Setiap satu boleh diguna sekali kalau phone hilang.
- **Devices logged in**: setiap peranti ada sesi sendiri. Tekan **Log out** untuk satu peranti, atau **Log out all other devices**. Peranti yang masuk buat kali pertama ditanda **New** dan disebut di Dashboard. Kalau itu kau, tekan **It was me**.
- **Recent activity** tunjuk log masuk, tukar kata laluan dan muat turun rekod. Cubaan yang salah dikira. Selepas 10 kali salah, alamat tu kena tunggu 15 minit. Peranti yang pernah kau guna ada kiraan sendiri, jadi orang luar tak boleh mengunci kau.
- Sesi tamat selepas 30 hari tak dipakai, atau 180 hari. Tukar kata laluan mengeluarkan semua peranti lain. Kata laluan yang terlalu senang diteka ditolak.
- **Copies of your records**: server simpan satu salinan sehari (14 hari terakhir, dan satu setiap bulan selama setahun) dalam `backups` di folder data. Kalau fail rekod rosak, app balik sendiri ke salinan terbaru yang elok, simpan fail yang rosak, dan beritahu kau di sini. **Download** beri ZIP dengan rekod, helaian duit dan gambar, tanpa kata laluan, key atau login eBay. Muat turun sekali-sekala, sebab salinan di server hilang kalau akaun hosting hilang.
- Token eBay dan semua API key disimpan dalam bentuk disulitkan. Kuncinya ialah `session.key` dalam folder data yang sama, jadi kalau pindahkan data, bawa fail tu sekali. Tanpanya rekod tetap ada, tapi eBay kena sambung semula dan key kena ditampal semula.
- Lupa kata laluan **dan** hilang phone: link kata laluan yang baru menutup two-step login sekali.
- Rakan ada bahagian Security sendiri. Kau tak nampak peranti diorang, dan diorang tak nampak peranti kau.

## Buka di phone
- **Versi phone (paling senang)**: https://claude.ai/artifact/L4DEJuufmmHAhU16dt7Q6k, log masuk dengan akaun Claude yang sama. PC tak perlu hidup. Rekodnya berasingan daripada app PC. Harga diisi sendiri, dan listing disalin ke eBay, bukan dihantar automatik.
- **WiFi sama**: isi `APP_PASSWORD`, tukar `HOST=0.0.0.0`, kemudian buka `http://<IP PC>:4321`. PC mesti hidup. Sambungan ni tak disulitkan, jadi guna WiFi rumah sahaja.
- **Website dari mana-mana, dan pasang sebagai app di phone**: perlukan hosting Node.js dengan HTTPS dan storan kekal untuk folder `data`. Isi `APP_PASSWORD`, `HOST=0.0.0.0` dan key di tetapan hosting.

## Buka di saurusshop.com
Ini satu-satunya website untuk app ni. Susunan di Hostinger dan cara sambung akaun ada dalam `saurusshop/PANDUAN.md`. Salinan di hagormy.com dah dibuang pada 28 Disember 2026.

- App ni berjalan di Hostinger melalui `hosting.js` (Node.js 24, jenis "other", tiada build). PC tak perlu hidup.
- Kata laluan dicipta sendiri melalui link sekali guna (`https://saurusshop.com/#setup=KOD`). Tanpa kata laluan atau link yang sah, app terkunci. Tukar kata laluan: **Settings > Change password**. Lupa kata laluan: minta Claude buat link baru. Rekod tak hilang, dan semua peranti kena log masuk semula.
- Link dibuat dengan menulis `setup.json` (`hash` SHA-256 bagi kod, `until` dalam milisaat) ke `~/saurusshop-data`. Kod asal jangan disimpan dalam repo.
- `APP_PASSWORD` dalam Environment variables di hPanel masih boleh diguna, dan ia mengatasi kata laluan tadi.
- Rekod dan gambar disimpan dalam `~/saurusshop-data` di Hostinger, di luar folder app (ditetapkan oleh `DATA_DIR`), supaya kekal bila app dikemas kini. Ia berasingan daripada app PC dan versi phone.
- Untuk kemas kini: zip `package.json`, `server.js`, `hosting.js`, `lib` dan `public` sahaja.

## Untuk developer
`npm start` untuk jalankan, `npm test` untuk ujian. Data, key, token dan gambar disimpan dalam folder `data`, yang tak naik ke GitHub.

API eBay yang diguna (pasaran EBAY_US):
| Kerja | API |
|---|---|
| Semak harga | Browse `item_summary/search` |
| Barang laku dari Malaysia | Browse `item_summary/search` (`itemLocationCountry:MY`) dan `getItem` (`estimatedSoldQuantity`) |
| Kategori dan butiran wajib | Taxonomy |
| Gambar | Media `create_image_from_file` |
| Polisi | Account (baca sahaja) |
| Listing selepas diluluskan | Inventory: item, offer, publish |
| Order 90 hari | Fulfillment `getOrders` (baca sahaja) |
| Notis padam akaun | `/ebay/account-deletion` dalam `server.js` |

Nama, alamat dan username pembeli tak disimpan. Kalau suatu hari nanti disimpan, notis padam akaun mesti disahkan tandatangannya dan data pembeli tu dipadam.

Logik dikongsi dalam `lib/core.js`. Versi phone guna `phone/index.html` dan `phone/backend.js`, serta fail lain dari `public` dan `lib`. Senarai fail `lib` ikut apa yang diimport oleh `lib/core.js` (termasuk `lib/memo.js`), dan tiada satu pun boleh guna modul `node:`.

Keselamatan: `lib/guard.js` (sesi, peranti, had cubaan), `lib/auth.js` (kata laluan), `lib/otp.js` dan `lib/qr.js` (dua langkah), `lib/seal.js` (sulitkan token dan key), `lib/store.js` (tulis selamat, backup, pemulihan), `lib/fetchimage.js` (gambar dari pautan luar). Pautan daripada data mesti melalui `web()` dalam `public/ui.js`. Kelajuan: `lib/site.js` (fail app dalam memori, alamat `/v/<cap>/` yang disimpan browser), `lib/memo.js`. Ujiannya dalam `test/security.test.js` dan `test/store.test.js`.

CPaSS: `lib/cpass.js` (butiran parcel, langkah, baki), `lib/hs.js` (cadangan HS code, disemak dengan jadual rasmi AS), `lib/carry.js` (senarai Orange Connex), `public/cpass.js`. Ujiannya dalam `test/cpass.test.js`.

Pembaca resit: `lib/receipts.js` (Claude Messages API, `claude-opus-5-6`, key `ANTHROPIC_API_KEY`). Pengiraan dan peraturan dokumen: `lib/books.js`.
