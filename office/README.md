# THREESIXTYS HEADQUARTERS

Office maya 3D: setiap app dan automation ialah seorang staf.

- `web/` ialah page yang berjalan sebagai artifact Claude. Data staf, tugas, report dan jualan disimpan dalam artifact, bukan dalam repo ini.
  - `app.js`: peraturan office, panel, meeting, report, research, code
  - `stage.js`: dunia 3D. `flat.js`: paparan ringan bila WebGL dimatikan
  - `sold.js`, `salin.js`: pembaca halaman Sold eBay yang disalin, dari app Price Compare (`salin.js` ialah sebahagian `public/sold.js`)
  - `lib/`: three.js r180 (lesen MIT, lihat `lib/LICENSE.txt`)
- `bina/` ialah skrip untuk bina semula model (Blender) dan ujian. Laluan fail dalam skrip ikut komputer asal, jadi ubah dahulu sebelum guna.
