// Builds the TiEEdu Book from the atlas (frontend/src/lib/atlas) — the same data as /everything.
//
//   node docs/booklet/build.mjs                    public edition (DRAFT while [FILL] values remain)
//   node docs/booklet/build.mjs --team             team edition (adds the internal appendix)
//   node docs/booklet/build.mjs --final            refuse to build while any [FILL] value remains
//   node docs/booklet/build.mjs --final --publish  also copy the public PDF to frontend/public/downloads
//
// Two passes: pass 1 prints with hidden chapter markers and reads back which page each chapter
// starts on (pdfjs); pass 2 prints the real book with those numbers in the contents, then a
// footer (book · chapter · page) is stamped on with pdf-lib. Needs Chrome or Edge.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { qrUrl, renderBook } from './render.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const fe = path.join(root, 'frontend');
const requireFe = createRequire(path.join(fe, 'package.json'));
const requireBe = createRequire(path.join(root, 'backend', 'package.json'));
const ts = requireFe('typescript');
const QRCode = requireBe('qrcode');
const { PDFDocument, StandardFonts, rgb } = requireBe('pdf-lib');

const args = new Set(process.argv.slice(2));
const edition = args.has('--team') ? 'team' : 'public';
const final = args.has('--final');
const publish = args.has('--publish');

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error('Chrome or Edge is needed to print the book.');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tieedu-book-'));
const buildDir = path.join(here, '.build');
fs.mkdirSync(buildDir, { recursive: true });

// ------------------------------------------------------------------ atlas
function loadAtlas() {
  const dir = path.join(work, 'atlas');
  fs.mkdirSync(dir, { recursive: true });
  for (const name of ['tieeduAtlas', 'validate']) {
    const src = fs.readFileSync(path.join(fe, 'src', 'lib', 'atlas', `${name}.ts`), 'utf8');
    const out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
    fs.writeFileSync(path.join(dir, `${name}.js`), out.outputText);
  }
  const req = createRequire(path.join(dir, 'x.js'));
  return { ...req('./tieeduAtlas.js'), ...req('./validate.js') };
}

function countFills(value) {
  let n = 0;
  const walk = (v) => {
    if (typeof v === 'string') n += (v.match(/\[FILL:/g) || []).length;
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(value);
  return n;
}

// ------------------------------------------------------------------ print
function print(html, name) {
  const file = path.join(buildDir, `${name}.html`);
  fs.writeFileSync(file, html);
  const pdf = path.join(work, `${name}.pdf`);
  execFileSync(
    CHROME,
    [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer',
      `--user-data-dir=${path.join(work, 'profile')}`,
      `--print-to-pdf=${pdf}`, pathToFileURL(file).href,
    ],
    { stdio: 'ignore' },
  );
  return pdf;
}

async function chapterPages(pdfFile) {
  const pdfjs = await import(pathToFileURL(path.join(fe, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.mjs')).href);
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(fe, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs')).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfFile)), disableFontFace: true, useSystemFonts: false }).promise;
  const pages = {};
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const text = (await page.getTextContent()).items.map((it) => it.str).join('');
    for (const m of text.matchAll(/@@CH:([a-z0-9-]+)@@/g)) if (!pages[m[1]]) pages[m[1]] = i;
  }
  return { pages, total: doc.numPages };
}

// ------------------------------------------------------------------ main
const { atlas: source, validateAtlas, publicAtlas } = loadAtlas();
const report = validateAtlas(source);
if (report.errors.length) {
  console.error(`Atlas errors:\n  ${report.errors.join('\n  ')}`);
  process.exit(1);
}

const base = publicAtlas(source);
// Like the /everything page: list only guides that are really published in public/downloads.
base.downloads = base.downloads.filter((d) => fs.existsSync(path.join(fe, 'public', d.href)));
const atlas = edition === 'team' ? { ...base, chapters: source.chapters } : base;
const fillCount = countFills(atlas);
if (final && fillCount) {
  console.error(`--final: ${fillCount} [FILL] value(s) still in the ${edition} edition. Fill them in the atlas first:`);
  for (const f of report.fills) console.error(`  ${f.path} → ${f.text}`);
  process.exit(1);
}
const draft = fillCount > 0;

// QR codes for every link printed in the book.
const hrefs = new Set(['/everything', ...atlas.features.map((f) => f.href), ...atlas.audiences.map((a) => `/everything?for=${a.id}`)]);
const qr = new Map();
for (const href of hrefs) {
  const url = qrUrl(href);
  const svg = await QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0b4f4aff', light: '#ffffff00' } });
  qr.set(url, svg.replace(/<\?xml[^>]*>/, ''));
}

const cssHref = '../booklet.css';
const name = `TiEEdu_Book_2026-27${edition === 'team' ? '_Team' : ''}${draft ? '_DRAFT' : ''}`;
const common = { atlas, edition, draft, fillCount, qr, cssHref };

// Pass 1: body only, to learn where each chapter starts. +1 for the cover page.
const first = renderBook({ ...common, pages: null, markers: true });
const probe = await chapterPages(print(first.body, `${name}.pass1`));
const pages = Object.fromEntries(Object.entries(probe.pages).map(([k, v]) => [k, v + 1]));
const total = probe.total + 2;
const missing = atlas.chapters.filter((c) => !pages[c.id]).map((c) => c.id);
if (missing.length) console.warn(`warning: no page found for chapter(s): ${missing.join(', ')}`);

const book = renderBook({ ...common, pages, markers: false });
const doc = await PDFDocument.create();
for (const [part, html] of [['cover', book.cover], ['body', book.body], ['back', book.back]]) {
  const src = await PDFDocument.load(fs.readFileSync(print(html, `${name}.${part}`)));
  // Cover and back are exactly one page each; anything more is a layout spill.
  const idx = part === 'body' ? src.getPageIndices() : [0];
  for (const p of await doc.copyPages(src, idx)) doc.addPage(p);
}
const count = doc.getPageCount();
if (count !== total) console.warn(`warning: pass 2 has ${count} pages, pass 1 had ${total} — contents numbers may be off`);

// Footer: book · chapter · page. Cover and back cover stay clean.
const starts = atlas.chapters.filter((c) => pages[c.id]).map((c) => ({ page: pages[c.id], title: `${String(c.number).padStart(2, '0')} ${c.title}` })).sort((a, b) => a.page - b.page);
const latin = (s) => s.replace(/[–—]/g, '-').replace(/[^\x20-\x7E·]/g, '');
const font = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
doc.getPages().forEach((p, i) => {
  const n = i + 1;
  if (n === 1 || n === count) return;
  const ch = [...starts].reverse().find((s) => s.page <= n);
  const left = latin(`The TiEEdu Book 2026-27${edition === 'team' ? ' (Team)' : ''}${draft ? ' (DRAFT)' : ''}${ch ? `  ·  ${ch.title}` : ''}`);
  const { width } = p.getSize();
  p.drawText(left, { x: 45, y: 24, size: 7.5, font, color: rgb(0.42, 0.36, 0.29) });
  const num = String(n);
  p.drawText(num, { x: width - 45 - bold.widthOfTextAtSize(num, 9), y: 23.5, size: 9, font: bold, color: rgb(0.043, 0.31, 0.29) });
});
doc.setTitle(`The TiEEdu Book 2026-27${edition === 'team' ? ' - Team edition' : ''}`);
doc.setAuthor('TiEEdu');
doc.setSubject('Everything TiEEdu does, who it is for, and what to do next');
doc.setKeywords(['TiEEdu', 'placements', 'courses', 'company prep', 'tieedu.in']);

const outFile = path.join(here, `${name}.pdf`);
fs.writeFileSync(outFile, await doc.save());
console.log(`${path.basename(outFile)}: ${count} pages${draft ? ` (DRAFT: ${fillCount} [FILL] values shown highlighted)` : ''}`);
console.log(`chapters: ${starts.map((s) => `${s.title.slice(0, 2)}→p${s.page}`).join(' ')}`);

if (publish) {
  if (edition !== 'public' || draft) {
    console.error('--publish copies only a final public edition.');
    process.exit(1);
  }
  const dest = path.join(fe, 'public', 'downloads', 'TiEEdu_Book_2026-27.pdf');
  fs.copyFileSync(outFile, dest);
  console.log(`published → ${path.relative(root, dest)}`);
}

try {
  fs.rmSync(work, { recursive: true, force: true });
} catch {
  /* Chrome can hold a file for a moment after exiting */
}
