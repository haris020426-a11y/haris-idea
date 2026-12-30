// Permulaan app di Hostinger. Rekod disimpan di luar folder app, supaya kekal bila app dikemas kini.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './server.js';

const home = /^\/home\/[^/]+/.exec(path.dirname(fileURLToPath(import.meta.url)))?.[0] || process.env.HOME;
if (!home && !process.env.DATA_DIR) throw new Error('No home folder found for the data. Set DATA_DIR.');
// Satu kerja latar yang gagal tak boleh mematikan app. Kalau keadaan app sendiri dah tak tentu, tutup dan biar hosting hidupkan semula.
process.on('unhandledRejection', (e) => console.error('Unhandled:', e));
process.on('uncaughtException', (e) => { console.error('Stopping after:', e); setTimeout(() => process.exit(1), 1000).unref(); });
createApp({ hosted: true, dataDir: process.env.DATA_DIR || path.join(home, 'price-compare-data') }).listen(Number(process.env.PORT) || 3000, () => console.log('Price Compare is ready.'));
