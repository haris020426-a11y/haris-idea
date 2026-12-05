# Plan execute (5 Dis 2026)

Asas: [2026-12-05-harian.md](2026-12-05-harian.md), [2026-12-05-data-semasa.md](2026-12-05-data-semasa.md), [../kempen/2026-12-sales-claude-vs-haris.md](../kempen/2026-12-sales-claude-vs-haris.md). Cadangan sahaja. Belum ada perubahan dalam Ads Manager.

## Keadaan sekarang

- **Sales Fly** (RM50/hari): hari pertama spend RM29.87, dapat 1 Purchase RM99 (ROAS 3.31). Ad Fly 4 yang buat jualan.
- **Awareness** (RM15/hari): jumlah 0 Purchase, dan hari ini spend cuma RM4. Delivery dah perlahan.
- Jumlah kedua-dua kempen RM65/hari. Satu jualan bernilai RM99, jadi **kos per Purchase mesti bawah RM99** untuk tak rugi (lebih rendah lagi lepas tolak kos produk).

## Prinsip

Duit kena pergi ke tempat yang ada Purchase. Kempen Awareness tak pernah bawa jualan, jadi bajet dia lebih baik dipindah ke ujian Sales.

## Hari 0 (hari ini)

| # | Tindakan | Kenapa |
|---|---|---|
| 1 | **Sales Fly: jangan sentuh** | Kempen masih dalam learning phase. Kalau edit, learning bermula semula. |
| 2 | **Awareness: OFF "Tambah income"** | RM4.20, 0 link click sejak mula |
| 3 | **Awareness: PAUSE seluruh kempen** | Tiada jualan, delivery perlahan. RM15/hari ni dipindah ke ujian Claude. |
| 4 | **Lancar `SO \| Sales \| Claude \| Dis26`** | RM15/hari, guna 5 post ikut draf. Jumlah bajet kekal RM65/hari. |

Nota untuk langkah 4:
- A/B test Meta yang betul perlukan dua kempen baru dengan bajet sama. Fly dah jalan dan bajetnya 3x lebih besar, jadi perbandingan ni **bukan A/B bersih**. Bandingkan ikut **kos per Purchase, kos per LPV dan CTR link**, bukan jumlah jualan.
- Pastikan event Purchase dalam pixel dah aktif. Fly dah rekod Purchase, jadi patutnya dah okey.
- Tetapan sama dengan Fly: mobile sahaja, Audience Network OFF.

## Hari 1–3: pantau sahaja

Semak setiap pagi (laporan harian). Jangan edit kecuali kena peraturan kill.

**Peraturan kill tahap ad (Fly dan Claude):**
- Spend ≥ **RM50** (separuh harga jualan) dengan 0 Purchase → OFF ad tu.
  - Fly 5 sekarang RM14.75. Kalau ikut kadar sekarang, dia sampai RM50 dalam masa ~2–3 hari.
- Jangan off ad yang ada Purchase walaupun CPM dia tinggi.

**Peraturan kempen:**
- Bila spend Fly lepas **RM150** (~3 hari): kalau kos per Purchase > RM99, kita rugi. Masa tu semak landing page/offer dulu, jangan terus salahkan ad.

## Hari 4–7: keputusan

| Keadaan | Tindakan |
|---|---|
| Fly kos/Purchase < RM50 | Naikkan bajet Fly 20% setiap 2–3 hari |
| Claude kos/Purchase lebih rendah ≥ 20% berbanding Fly | Pindah ad Claude yang menang masuk Fly (post ID sama), atau naikkan bajet Claude |
| Dua-dua > RM99/Purchase | Stop scale. Masalah kemungkinan pada offer atau landing page. |
| Fly 4 terus menang | Buat 2–3 variasi creative ikut gaya Fly 4 (hook, visual) |

## Benda yang aku perlukan dari kau

1. **Setuju pause Awareness?** Kalau kau nak teruskan dia untuk tujuan branding, turunkan bajet ke RM5/hari je.
2. **Ujian Claude: bajet RM15/hari okey?** Atau kau nak sama dengan Fly (RM50) supaya perbandingan lebih adil?
3. **Untung bersih satu jualan RM99 berapa?** Angka tu tentukan had kos per Purchase yang sebenar.
4. Untuk execute dalam Ads Manager, aku perlu sambung ke laptop kau. Pastikan **Remote Control on**.
