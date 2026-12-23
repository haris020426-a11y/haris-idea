import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS } from './pricing.js';

export function openStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'db.json');
  const raw = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const db = { items: [], ledger: [], tokens: {}, ...raw, settings: { ...DEFAULT_SETTINGS, ...raw.settings } };
  const save = () => {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, file); // tulis penuh dulu, baru ganti, supaya data tak rosak separuh jalan
  };
  // App tertutup masa tengah publish: kita tak tahu sama ada listing dah naik.
  for (const it of db.items) {
    if (it.status === 'publishing') {
      it.status = 'failed';
      it.error = 'The app closed while publishing. Check Seller Center or Seller Hub to see whether the listing went live before trying again.';
    }
  }
  save();
  return { db, save };
}
