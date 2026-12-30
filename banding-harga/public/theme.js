// Pakai tema yang dipilih sebelum skrin dilukis, supaya tak berkelip. Senarai dan pilihan ada dalam themes.js.
try { const t = localStorage.getItem('pc.theme'); if (/^[a-z]{3,20}$/.test(t || '')) document.documentElement.dataset.theme = t; } catch { /* storan ditutup, guna Stardust */ }
