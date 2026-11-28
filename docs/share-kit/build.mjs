// Share kit for /everything, built from the atlas so it always matches the page and the book.
//
//   node docs/share-kit/build.mjs
//
// Writes:
//   frontend/public/og/everything.png      1200×630 link preview (WhatsApp, LinkedIn, X)
//   docs/share-kit/TiEEdu_Poster_A4.pdf    notice-board poster with a QR to /everything
//   docs/share-kit/TiEEdu_Poster_A4.png    the same poster as an image (for WhatsApp groups)
//   docs/share-kit/MESSAGES.md             ready-to-paste WhatsApp + email text per audience
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, frontendDir, loadAtlas, repoRoot } from '../booklet/loadAtlas.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const QRCode = createRequire(path.join(repoRoot, 'backend', 'package.json'))('qrcode');
const CHROME = findChrome();
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tieedu-share-'));
const buildDir = path.join(here, '.build');
fs.mkdirSync(buildDir, { recursive: true });

const { atlas: source, validateAtlas, publicAtlas, stripFills } = loadAtlas();
const report = validateAtlas(source);
if (report.errors.length) {
  console.error(`Atlas errors:\n  ${report.errors.join('\n  ')}`);
  process.exit(1);
}
const atlas = stripFills(publicAtlas(source));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SHORT = { student: 'Students', fresher: 'Freshers', parent: 'Parents', college: 'Colleges', teacher: 'Teachers', school: 'Schools', recruiter: 'Recruiters' };

const link = (params) => `https://tieedu.in/everything?${new URLSearchParams(params).toString()}`;

// Fonts relative to .build/*.html
const FONT = '../../../frontend/node_modules/@fontsource';
const fonts = `
@font-face { font-family: "Mukta"; font-weight: 400; src: url("${FONT}/mukta/files/mukta-latin-400-normal.woff2"); }
@font-face { font-family: "Mukta"; font-weight: 600; src: url("${FONT}/mukta/files/mukta-latin-600-normal.woff2"); }
@font-face { font-family: "Poppins"; font-weight: 700; src: url("${FONT}/poppins/files/poppins-latin-700-normal.woff2"); }
@font-face { font-family: "Mono"; font-weight: 500; src: url("${FONT}/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2"); }
* { box-sizing: border-box; } html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: "Mukta", sans-serif; }`;

/** The 3T ring, white on teal with Plan in amber. */
function ring(size, labels = true) {
  const r = 118, c = 2 * Math.PI * r, seg = c / 4 - 14;
  const arcs = [0, 1, 2, 3]
    .map((i) => `<circle cx="150" cy="150" r="${r}" stroke="${i === 0 ? '#FFA41B' : `rgba(255,255,255,${0.18 + i * 0.07})`}" stroke-dasharray="${seg} ${c - seg}" stroke-dashoffset="${-(i * c) / 4 - 7}"/>`)
    .join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 300 300">
    <g transform="rotate(-90 150 150)" fill="none" stroke-width="20" stroke-linecap="round">${arcs}</g>
    <text x="150" y="150" text-anchor="middle" fill="#fff" font-family="Poppins" font-weight="700" font-size="64">3T</text>
    ${labels ? '<text x="150" y="180" text-anchor="middle" fill="rgba(255,255,255,0.72)" font-family="Mukta" font-size="13">Plan · Train · Test · Track</text>' : ''}
  </svg>`;
}

function shot(html, name, width, height, scale = 1) {
  const file = path.join(buildDir, `${name}.html`);
  fs.writeFileSync(file, html);
  const png = path.join(work, `${name}.png`);
  execFileSync(
    CHROME,
    [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
      `--user-data-dir=${path.join(work, 'profile')}`, `--force-device-scale-factor=${scale}`,
      `--window-size=${width},${height}`, '--virtual-time-budget=4000', `--screenshot=${png}`, pathToFileURL(file).href,
    ],
    { stdio: 'ignore' },
  );
  return png;
}

function printPdf(html, name) {
  const file = path.join(buildDir, `${name}.html`);
  fs.writeFileSync(file, html);
  const pdf = path.join(work, `${name}.pdf`);
  execFileSync(
    CHROME,
    ['--headless=new', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer', `--user-data-dir=${path.join(work, 'profile')}`, `--print-to-pdf=${pdf}`, pathToFileURL(file).href],
    { stdio: 'ignore' },
  );
  return pdf;
}

// ------------------------------------------------------------------ OG image
const chips = atlas.audiences.map((a) => `<span>${esc(SHORT[a.id])}</span>`).join('');
const og = `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
body { width: 1200px; height: 630px; overflow: hidden; background: #0b4f4a; color: #fff; position: relative; }
.glow { position: absolute; inset: 0; background: radial-gradient(circle at 88% 8%, rgba(255,164,27,0.42), transparent 42%), radial-gradient(circle at 4% 100%, rgba(92,194,181,0.3), transparent 45%); }
.in { position: absolute; inset: 64px 72px; }
.logo { height: 64px; display: block; }
.tag { margin-top: 6px; font: 500 15px "Mono"; letter-spacing: .16em; text-transform: uppercase; color: rgba(255,255,255,.62); }
h1 { margin: 40px 0 0; font: 700 70px/1.02 "Poppins"; letter-spacing: -.035em; max-width: 720px; }
h1 em { font-style: normal; color: #FFA41B; }
p { margin: 22px 0 0; font-size: 26px; line-height: 1.35; color: rgba(255,255,255,.82); max-width: 640px; }
.chips { position: absolute; left: 0; bottom: 0; display: flex; gap: 10px; flex-wrap: wrap; max-width: 760px; }
.chips span { border: 1.5px solid rgba(255,255,255,.3); border-radius: 99px; padding: 7px 16px; font-size: 19px; }
.ring { position: absolute; right: -10px; top: 70px; }
.url { position: absolute; right: 0; bottom: 6px; font: 500 22px "Mono"; color: #FFA41B; }
</style></head><body><div class="glow"></div><div class="in">
<img class="logo" src="../../../frontend/public/logo.svg" alt="TiEEdu"><div class="tag">${esc(atlas.brand.tagline)}</div>
<h1>Everything TiEEdu does, <em>in one place.</em></h1>
<p>Pick who you are and see exactly what to do next.</p>
<div class="ring">${ring(330)}</div>
<div class="chips">${chips}</div><div class="url">tieedu.in/everything</div>
</div></body></html>`;
const ogDir = path.join(frontendDir, 'public', 'og');
fs.mkdirSync(ogDir, { recursive: true });
fs.copyFileSync(shot(og, 'og-everything', 1200, 630), path.join(ogDir, 'everything.png'));
console.log('frontend/public/og/everything.png');

// ------------------------------------------------------------------ poster
const posterUrl = link({ utm_source: 'poster', utm_medium: 'print', utm_campaign: 'everything' });
const qr = (await QRCode.toString(posterUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'Q', color: { dark: '#0b4f4aff', light: '#ffffffff' } })).replace(/<\?xml[^>]*>/, '');
const stages = [
  ['Plan', 'Your target companies, test dates and first steps'],
  ['Train', '32 courses and company-by-company prep'],
  ['Test', 'Daily challenge, practice, mock drives, skill tests'],
  ['Track', 'Progress, certificates, and what to fix next'],
];
const poster = `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
@page { size: A4; margin: 0; }
body { width: 210mm; height: 297mm; overflow: hidden; background: #0b4f4a; color: #fff; position: relative; }
.glow { position: absolute; inset: 0; background: radial-gradient(circle at 90% 6%, rgba(255,164,27,.42), transparent 40%), radial-gradient(circle at 0% 100%, rgba(92,194,181,.3), transparent 45%); }
.in { position: absolute; inset: 18mm 18mm 16mm; display: flex; flex-direction: column; }
.logo { height: 17mm; display: block; align-self: flex-start; }
.tag { margin-top: 1mm; font: 500 7.5pt "Mono"; letter-spacing: .16em; text-transform: uppercase; color: rgba(255,255,255,.62); }
h1 { margin: 16mm 0 0; font: 700 40pt/1.02 "Poppins"; letter-spacing: -.03em; }
h1 em { font-style: normal; color: #FFA41B; }
.sub { margin-top: 5mm; font-size: 14pt; line-height: 1.4; color: rgba(255,255,255,.85); max-width: 150mm; }
.qrwrap { margin-top: 12mm; display: flex; align-items: center; gap: 9mm; }
.qr { background: #fff; border-radius: 6mm; padding: 6mm; }
.qr svg { width: 72mm; height: 72mm; display: block; }
.how { font-size: 13pt; line-height: 1.45; color: rgba(255,255,255,.9); }
.how b { color: #FFA41B; display: block; font: 700 17pt "Poppins"; margin-bottom: 2mm; color: #fff; }
.how .url { display: block; margin-top: 3mm; font: 500 11pt "Mono"; color: #FFA41B; }
.stages { margin-top: 12mm; display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; }
.stages div { background: rgba(255,255,255,.08); border: .3mm solid rgba(255,255,255,.16); border-radius: 3mm; padding: 4mm; }
.stages h3 { margin: 0; font: 700 13pt "Poppins"; color: #FFA41B; }
.stages p { margin: 1.5mm 0 0; font-size: 9.5pt; line-height: 1.35; color: rgba(255,255,255,.82); }
.chips { margin-top: auto; display: flex; flex-wrap: wrap; gap: 2mm; }
.chips span { border: .3mm solid rgba(255,255,255,.3); border-radius: 10mm; padding: 1.4mm 4mm; font-size: 10pt; }
.foot { margin-top: 6mm; padding-top: 4mm; border-top: .3mm solid rgba(255,255,255,.18); display: flex; justify-content: space-between; font: 500 8.5pt "Mono"; color: rgba(255,255,255,.62); }
</style></head><body><div class="glow"></div><div class="in">
<img class="logo" src="../../../frontend/public/logo.svg" alt="TiEEdu"><div class="tag">${esc(atlas.brand.tagline)}</div>
<h1>Everything TiEEdu,<br><em>in one scan.</em></h1>
<p class="sub">Courses, company prep, practice, mock drives, skill tests and certificates — and a portal for parents, colleges, teachers, schools and recruiters.</p>
<div class="qrwrap"><div class="qr">${qr}</div>
<div class="how"><b>Scan with your phone camera</b>Pick who you are and see your first three steps.<span class="url">tieedu.in/everything</span></div></div>
<div class="stages">${stages.map(([h, p]) => `<div><h3>${h}</h3><p>${esc(p)}</p></div>`).join('')}</div>
<div class="chips">${chips}</div>
<div class="foot"><span>tieedu.in</span><span>${esc(atlas.contact.email)}</span></div>
</div></body></html>`;
fs.copyFileSync(printPdf(poster, 'poster'), path.join(here, 'TiEEdu_Poster_A4.pdf'));
// 794×1123 CSS px = A4 at 96 dpi; ×2 gives a sharp 1588×2246 image.
fs.copyFileSync(shot(poster, 'poster-png', 794, 1123, 2), path.join(here, 'TiEEdu_Poster_A4.png'));
console.log('docs/share-kit/TiEEdu_Poster_A4.pdf + .png');

// ------------------------------------------------------------------ messages
const guideFor = (a) =>
  a.downloadIds
    .map((id) => atlas.downloads.find((d) => d.id === id))
    .filter((d) => d && fs.existsSync(path.join(frontendDir, 'public', d.href)))
    .map((d) => `${d.title} (PDF): https://tieedu.in${d.href}`);

let md = `# Share kit — Everything TiEEdu

Ready-to-paste messages for each audience. Generated from the atlas by \`node docs/share-kit/build.mjs\` on ${atlas.asOf} — edit the atlas, not this file.

Every link opens [tieedu.in/everything](https://tieedu.in/everything) on that reader's view and carries \`utm_source\` / \`utm_medium\` tags so visits can be counted per channel.

**Files in this kit**
- \`TiEEdu_Poster_A4.pdf\` / \`.png\` — notice-board poster (QR → tieedu.in/everything)
- \`frontend/public/og/everything.png\` — the preview image WhatsApp and LinkedIn show for the link
- \`docs/booklet/\` — The TiEEdu Book (PDF)

> Links work once /everything is deployed.

---

## Everyone (general post)

\`\`\`
*Everything TiEEdu does, in one place*

Courses, company-by-company placement prep, practice, mock drives, free skill tests and certificates — plus portals for parents, colleges, teachers, schools and recruiters.

Pick who you are and see your first three steps:
${link({ utm_source: 'whatsapp', utm_medium: 'share', utm_campaign: 'everything' })}
\`\`\`
`;

for (const a of atlas.audiences) {
  const wa = link({ for: a.id, utm_source: 'whatsapp', utm_medium: 'share', utm_campaign: 'everything' });
  const em = link({ for: a.id, utm_source: 'email', utm_medium: 'share', utm_campaign: 'everything' });
  const steps = a.firstSteps.map((s, i) => `${i + 1}. ${s}`).join('\n');
  const guides = guideFor(a);
  md += `
---

## ${a.label}

**WhatsApp**

\`\`\`
*TiEEdu for ${SHORT[a.id].toLowerCase()}: ${a.title}*

${a.promise}

Your first three steps:
${steps}

Everything for you, on one page:
${wa}${guides.length ? `\n\n${guides.join('\n')}` : ''}
\`\`\`

**Email**

\`\`\`
Subject: ${a.title} — everything TiEEdu has for ${SHORT[a.id].toLowerCase()}

Hello,

${a.promise}

Your first three steps:
${steps}

Everything TiEEdu has for you is on one page:
${em}${guides.length ? `\n\nShort guide${guides.length > 1 ? 's' : ''}:\n${guides.join('\n')}` : ''}

Team TiEEdu
${atlas.contact.email} · tieedu.in
\`\`\`
`;
}
fs.writeFileSync(path.join(here, 'MESSAGES.md'), md);
console.log('docs/share-kit/MESSAGES.md');

try {
  fs.rmSync(work, { recursive: true, force: true });
} catch {
  /* Chrome can hold a file for a moment after exiting */
}
