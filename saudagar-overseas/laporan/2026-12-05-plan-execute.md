# Plan execute: lepas Pemenang 24J (5 Dis 2026)

Asas: [2026-12-05-pemenang-24jam.md](2026-12-05-pemenang-24jam.md). Ini cadangan sahaja. Belum ada perubahan dalam Ads Manager.

## Masalah utama

Campaign sekarang guna objektif **Awareness**. Meta optimize untuk reach, bukan klik, jadi LPV yang kita dapat cuma kebetulan. Ad yang menang pula baru dapat spend RM0.62. Jadi 3 LPV tu belum boleh dikira bukti.

## Fasa 0: bersih (hari ini, 5 minit)

| Tindakan | Ad | Sebab |
|---|---|---|
| OFF | Tambah income (120252587711690561) | RM3.96, 0 link click, CTR all 0.04% |
| OFF | Tengah malam (120252587711650561) | 0 orang tengok sampai 50% |
| OFF | Dibayar dlm dolar, ad 1 (120252587711710561) | Pendua post yang sama dengan ad 2 |
| Turunkan bajet | Campaign Awareness | Biar jalan pada bajet minimum sebagai tempat uji hook, atau pause terus bila Fasa 1 dah live |

## Fasa 1: campaign klik (hari 1–4)

- **Objektif:** Traffic, optimize untuk Landing Page Views. Kalau pixel ada dan event Purchase/Lead dah aktif, terus guna Sales.
- **Struktur:** 1 campaign, 1 ad set, Advantage+ audience (Malaysia), placement Advantage+.
- **Bajet:** RM10/hari (lebih kurang RM40 untuk 4 hari).
- **Ad:** guna **post sedia ada** (Use existing post ID) supaya like dan komen terkumpul.

| Ad | Post ID | Kenapa masuk |
|---|---|---|
| Satu jualan. Satu hadiah | 122195938106953645 | Ad yang menang: CTR link 0.21%, RM0.21/LPV, retention 75% paling tinggi |
| Silap yang ramai orang buat | 122195937692953645 | Kuda hitam: retention 95% paling tinggi |
| Ada barang nak sangat | 122195937140953645 | CTR all 0.52%, tapi belum cukup impression |
| Segan nak jual kat kawan | 122195937416953645 | Satu-satunya ad lain yang ada LPV (2) |

## Peraturan kill/scale (semak setiap 24 jam)

- **Kill:** spend ≥ RM5 dan 0 LPV → OFF.
- **Kill:** ≥ 5 LPV tapi RM/LPV > RM1.00 → OFF.
- **Kekal:** RM/LPV ≤ RM0.50 → biar jalan.
- Jangan sentuh ad set dalam 48 jam pertama, sebab Meta masih dalam learning phase.

## Fasa 2: scale (hari 5–10)

- Syarat: campaign dah dapat ≥ 30 LPV dengan purata ≤ RM0.50.
- Naikkan bajet 20–30% setiap 2–3 hari, jangan terus double.
- Duplicate ad yang menang ke campaign Sales/Leads bila pixel dah ada ≥ 15–20 conversion.

## Fasa 3: creative baru (sambil Fasa 1 jalan)

- Buat 3 variasi hook **"hadiah"** (sudut ganjaran) dan 3 variasi hook **"silap"** (sudut takut rugi).
- Uji dalam campaign Awareness yang bajetnya rendah. Yang lepas ≥ 800 impression dengan CTR link ≥ 0.15% naik ke Fasa 1.

## Perlu jawapan sebelum execute

1. Pixel/Dataset dah pasang kat landing page? Event apa yang ada (Purchase, Lead, atau ViewContent)?
2. Bajet harian yang selesa: RM10, RM20 atau lain?
3. URL landing page dan matlamat akhir: jualan, signup, atau WhatsApp?
