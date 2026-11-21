/* Builds the Campus Track guides as A4 PDFs (and optional page previews).
 * Usage: node build-pdf.js <path-to-playwright-core> [--preview]
 * Without playwright: open each .html in Chrome → Print → A4, margins None, Background graphics on → Save as PDF.
 */
const path = require('path');
const fs = require('fs');
const pwPath = process.argv[2];
const preview = process.argv.includes('--preview');
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const { chromium } = require(pwPath);
const DIR = __dirname;
const GUIDES = [
  ['trainer-guide.html', 'Campus-Track-Trainer-Guide.pdf'],
  ['head-guide.html', 'Campus-Track-Programme-Head-Guide.pdf'],
  ['setup-guide.html', 'Campus-Track-Setup-and-Overview.pdf'],
].filter(([h]) => !only || h.startsWith(only));

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  for (const [html, pdf] of GUIDES) {
    if (!fs.existsSync(path.join(DIR, html))) continue;
    const page = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 1 });
    await page.goto('file:///' + path.join(DIR, html).replace(/\\/g, '/'), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.emulateMedia({ media: 'print' });
    await page.pdf({ path: path.join(DIR, pdf), format: 'A4', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
    console.log('wrote', pdf);
    if (preview) {
      const outDir = path.join(DIR, '.preview');
      fs.mkdirSync(outDir, { recursive: true });
      await page.emulateMedia({ media: 'screen' });
      const pages = await page.$$('.page');
      for (let i = 0; i < pages.length; i++) await pages[i].screenshot({ path: path.join(outDir, `${html.replace('.html', '')}-${i + 1}.png`) });
      console.log('previews', pages.length);
    }
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
