// Prints every "designed" book on /books to its PDF in frontend/public, from the book's own
// print view (/books/<slug>?print=1), with Chrome or Edge. The site must be running.
//   node scripts/build-book-pdfs.mjs [--base http://localhost:3100] [--only <slug>]
// Each page of the book becomes one A4-shaped PDF page; the page count is checked against
// the book. Run it whenever a book's pages or its data (the atlas) change.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../docs/booklet/loadAtlas.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const base = (arg('--base') || 'http://localhost:3100').replace(/\/$/, '');
const only = arg('--only');
const requireBe = createRequire(path.join(root, 'backend', 'package.json'));
const { PDFDocument } = requireBe('pdf-lib');

// Designed books and their PDF paths, read from the registry (the one list of books).
const registry = fs.readFileSync(path.join(root, 'frontend', 'src', 'books', 'registry.ts'), 'utf8');
const books = [...registry.matchAll(/slug: '([^']+)',\s*kind: 'designed',\s*title: '([^']+)'[\s\S]*?pages: (\d+),\s*pdf: '([^']+)'/g)]
  .map((m) => ({ slug: m[1], title: m[2], pages: Number(m[3]), pdf: m[4] }))
  .filter((b) => !only || b.slug === only);
if (!books.length) throw new Error('no designed books found in the registry');

const chrome = findChrome();
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tieedu-books-'));
for (const b of books) {
  const url = `${base}/books/${b.slug}?print=1`;
  const probe = await fetch(url).catch(() => null);
  if (!probe || !probe.ok) throw new Error(`${url} did not open (is the site running?)`);
  const tmp = path.join(work, `${b.slug}.pdf`);
  // A cold dev server can print before the book has measured itself; try again, then stop.
  let doc;
  for (let attempt = 1; attempt <= 3; attempt++) {
    execFileSync(
      chrome,
      [
        '--headless=new', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer',
        // let the book load its fonts and measure its pages before printing
        '--virtual-time-budget=25000', '--run-all-compositor-stages-before-draw',
        `--user-data-dir=${path.join(work, 'profile')}`,
        `--print-to-pdf=${tmp}`, url,
      ],
      { stdio: 'ignore' }
    );
    doc = await PDFDocument.load(fs.readFileSync(tmp));
    if (doc.getPageCount() === b.pages) break;
    if (attempt === 3) throw new Error(`${b.slug}: printed ${doc.getPageCount()} pages, the registry says ${b.pages}`);
  }
  doc.setTitle(b.title.replace(/\\u2013|–/g, '-'));
  doc.setAuthor('TiEEdu');
  doc.setCreator('TiEEdu Books');
  const dest = path.join(root, 'frontend', 'public', b.pdf.replace(/^\//, ''));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, await doc.save());
  console.log(`${b.slug}: ${doc.getPageCount()} pages → ${path.relative(root, dest)} (${Math.round(fs.statSync(dest).size / 1024)} KB)`);
}
try {
  fs.rmSync(work, { recursive: true, force: true });
} catch {
  /* Chrome can hold a file for a moment */
}
