const fs = require('fs');
const path = require('path');

// pdf.js files served from /pdfjs/: the worker (used by every PDF viewer) and
// the library itself (loaded directly by the book flipbooks, outside webpack).
const FILES = ['pdf.worker.min.mjs', 'pdf.min.mjs'];
const srcDir = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist', 'build');
const destDir = path.join(__dirname, '..', 'public', 'pdfjs');

fs.mkdirSync(destDir, { recursive: true });
for (const name of FILES) {
  const src = path.join(srcDir, name);
  if (!fs.existsSync(src)) {
    console.warn('[copy-pdf-worker] pdfjs file not found at', src);
    continue;
  }
  const dest = path.join(destDir, name);
  fs.copyFileSync(src, dest);
  console.log('[copy-pdf-worker] copied ->', dest);
}
