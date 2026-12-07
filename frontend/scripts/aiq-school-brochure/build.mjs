// Builds public/aiq/AIQ-India-2027-for-Schools.pdf from brochure.html with headless Chrome.
// Run from frontend/: node scripts/aiq-school-brochure/build.mjs
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const fe = path.resolve(here, '../..');
const out = path.join(fe, 'public/aiq/AIQ-India-2027-for-Schools.pdf');
const require = createRequire(import.meta.url);
let QR;
try { QR = require('qrcode'); } catch { QR = require(path.resolve(fe, '../backend/node_modules/qrcode')); }

const CHROME = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error('Chrome not found; set CHROME_PATH');

const font = (pkg, file) => pathToFileURL(path.join(fe, 'node_modules/@fontsource', pkg, 'files', file)).href;
const face = (family, pkg, file, weight, style = 'normal') =>
  `@font-face{font-family:'${family}';src:url('${font(pkg, file)}') format('woff');font-weight:${weight};font-style:${style};}`;
const FONTS = [
  face('TASA Orbiter', 'tasa-orbiter', 'tasa-orbiter-latin-400-normal.woff', 400),
  ...[400, 500, 600, 700].map((w) => face('Inter Tight', 'inter-tight', `inter-tight-latin-${w}-normal.woff`, w)),
  ...[400, 600, 700].map((w) => face('Inter Tight', 'inter-tight', `inter-tight-latin-ext-${w}-normal.woff`, w)),
  face('Instrument Serif', 'instrument-serif', 'instrument-serif-latin-400-italic.woff', 400, 'italic'),
].join('\n');
const LOGO = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(fe, 'public/logo.svg')).toString('base64');
const qrSvg = (await QR.toString('https://tieedu.in/aiq', { type: 'svg', margin: 0, color: { dark: '#021C29', light: '#FFFFFF' } }))
  .replace('<svg ', '<svg width="100%" height="100%" ');

const html = fs.readFileSync(path.join(here, 'brochure.html'), 'utf8')
  .replace('{{FONTS}}', FONTS).replaceAll('{{LOGO}}', LOGO).replace('{{QR}}', qrSvg);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiq-brochure-'));
const page = path.join(tmp, 'brochure.html');
fs.writeFileSync(page, html);
execFileSync(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${path.join(tmp, 'profile')}`,
  '--no-pdf-header-footer', '--virtual-time-budget=4000', `--print-to-pdf=${out}`, pathToFileURL(page).href,
], { stdio: 'ignore' });
try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Chrome may still hold the profile; the OS temp cleaner will get it */ }
console.log(`wrote ${path.relative(fe, out)} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
