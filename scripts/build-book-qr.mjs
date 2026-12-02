// Pre-builds the QR codes the designed TiEEdu Book prints (one per feature link, one per
// reader, plus /everything and /books), so the frontend needs no QR library.
//   NODE_PATH=<backend>/node_modules node scripts/build-book-qr.mjs
// Re-run whenever a feature link in the atlas changes; the book shows the link without a
// QR (and its test fails) when one is missing.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadAtlas } from '../docs/booklet/loadAtlas.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const requireBe = createRequire(path.join(root, 'backend', 'package.json'));
let QRCode;
try {
  QRCode = requireBe('qrcode');
} catch {
  QRCode = createRequire(import.meta.url)('qrcode');
}

const { atlas, publicAtlas } = loadAtlas();
const pub = publicAtlas(atlas);
const hrefs = new Set(['/everything', '/books', ...pub.features.map((f) => f.href), ...pub.audiences.map((a) => `/everything?for=${a.id}`)]);

/** Same campaign tag as the printed booklet, so print traffic can be told apart. */
const qrUrl = (href) => `https://tieedu.in${href}${href.includes('?') ? '&' : '?'}utm_source=tieedu-book&utm_medium=print`;

const out = {};
for (const href of [...hrefs].sort()) {
  const svg = await QRCode.toString(qrUrl(href), { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0d3a2fff', light: '#ffffff00' } });
  out[href] = svg.replace(/<\?xml[^>]*>/, '').trim();
}
const dest = path.join(root, 'frontend', 'src', 'books', 'generated', 'bookQr.json');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, JSON.stringify(out) + '\n');
console.log(`${Object.keys(out).length} QR codes → ${path.relative(root, dest)}`);
