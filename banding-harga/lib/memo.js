// Ingat jawapan bagi teks yang sama. Untuk fungsi yang jawapannya bergantung pada teks sahaja.
// Bila penuh, ia dikosongkan dan mula semula, jadi memori tak membesar tanpa had.
export function memo(f, max = 8000) {
  const seen = new Map();
  return (text) => {
    const k = String(text ?? ''); let v = seen.get(k);
    if (v === undefined) { if (seen.size >= max) seen.clear(); seen.set(k, v = f(k)); }
    return v;
  };
}
