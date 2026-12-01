/**
 * The Agent Lab certificate PDF (Maker first), in the owner's design: ivory
 * paper, a navy and gold palette, a hanging navy banner with a graduation
 * cap, the name in gold script between laurels, a values panel on the left,
 * a gold seal, the issue date, a framed QR code and a certificate ID plate.
 *
 * Drawn in vectors with embedded subset fonts (certFonts.ts), so every name,
 * date and serial is crisp. The logo is the site PNG with its colours as is.
 * A signature image is drawn only when one is provided (never invented).
 */

import QRCode from 'qrcode';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFFont, PDFPage, degrees, rgb } from 'pdf-lib';
import { TIEEDU_LOGO_PNG_B64 } from '../aiq/logoPng';
import { GREAT_VIBES_TTF_B64, LATO_BOLD_TTF_B64, LATO_TTF_B64, MARCELLUS_TTF_B64 } from './certFonts';

export interface CertPdfInput {
  serial: string;
  name: string;
  issuedAt: string;
  verifyUrl: string;
  /** e.g. "MAKER BAND" */
  bandLine: string;
  /** e.g. "CLASS 9 TO 12" */
  gradeLine: string;
  /** e.g. "MAKER CERTIFICATE" */
  title: string;
  body: string;
  /** Optional PNG of the founder's real signature. */
  signaturePng?: Buffer | null;
}

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const IVORY = hex('#FBF8F2');
const NAVY = hex('#1B2B4B');
const GOLD = hex('#B8892E');
const GOLD_LIGHT = hex('#E3C77F');
const GOLD_PALE = hex('#F3E6C4');
const TEXT = hex('#2B3346');
const MUTED = hex('#6B6F7A');
const WHITE = hex('#FFFFFF');

/** Only what the embedded fonts can print. */
const printable = (s: string) =>
  String(s || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7E -ÿ‘’“”–—•]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function spacedWidth(text: string, font: PDFFont, size: number, spacing: number) {
  return [...text].reduce((w, ch) => w + font.widthOfTextAtSize(ch, size), 0) + spacing * Math.max(0, text.length - 1);
}
/** Text centred on x, with letter spacing. */
function textAt(page: PDFPage, text: string, cx: number, y: number, font: PDFFont, size: number, color = TEXT, spacing = 0) {
  if (!spacing) return page.drawText(text, { x: cx - font.widthOfTextAtSize(text, size) / 2, y, size, font, color });
  let x = cx - spacedWidth(text, font, size, spacing) / 2;
  for (const ch of text) {
    page.drawText(ch, { x, y, size, font, color });
    x += font.widthOfTextAtSize(ch, size) + spacing;
  }
}
function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of printable(text).split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}
const diamond = (page: PDFPage, x: number, y: number, r: number, color = GOLD) =>
  page.drawSvgPath(`M 0 ${-r} L ${r} 0 L 0 ${r} L ${-r} 0 Z`, { x, y, color });
/** A gold rule with a small diamond in the middle. */
function rule(page: PDFPage, cx: number, y: number, half: number, thick = 0.8) {
  page.drawLine({ start: { x: cx - half, y }, end: { x: cx + half, y }, thickness: thick, color: GOLD });
  diamond(page, cx, y, 3);
}
/** A laurel branch on an arc (bottom to top) through (x, y); side 1 bulges right, -1 left. */
function laurel(page: PDFPage, x: number, y: number, side: -1 | 1, scale = 1, color = GOLD) {
  const R = 40 * scale;
  const n = 8;
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i < n; i++) {
    const th = ((-58 + (116 * i) / (n - 1)) * Math.PI) / 180;
    pts.push([x + side * (R * Math.cos(th) - R), y + R * Math.sin(th), th]);
  }
  for (let i = 1; i < n; i++) page.drawLine({ start: { x: pts[i - 1][0], y: pts[i - 1][1] }, end: { x: pts[i][0], y: pts[i][1] }, thickness: 0.9 * scale, color });
  pts.forEach(([px, py, th], i) => {
    if (i === 0) return;
    // the tangent points up the arc; leaves lean out on both sides of it
    const tang = (th * 180) / Math.PI + 90;
    const along = side === 1 ? tang : 180 - tang;
    for (const lean of [-38, 38]) {
      const a = ((along + lean) * Math.PI) / 180;
      const len = (i === n - 1 ? 5 : 6.5) * scale;
      page.drawEllipse({ x: px + Math.cos(a) * len, y: py + Math.sin(a) * len, xScale: len, yScale: 2.3 * scale, color, rotate: degrees(along + lean) });
    }
  });
  const [tx, ty] = pts[n - 1];
  page.drawEllipse({ x: tx, y: ty + 5 * scale, xScale: 2.4 * scale, yScale: 5.5 * scale, color });
}
/** Five-point star. */
function star(page: PDFPage, x: number, y: number, r: number, color = GOLD) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${(Math.cos(a) * rr).toFixed(2)} ${(Math.sin(a) * rr).toFixed(2)}`);
  }
  page.drawSvgPath(`M ${pts.join(' L ')} Z`, { x, y, color });
}

// Small line icons in gold, drawn in a 20 x 20 box centred on (x, y).
const ICONS: Record<string, string> = {
  book: 'M -9 -6 L -1 -4 L -1 7 L -9 5 Z M 9 -6 L 1 -4 L 1 7 L 9 5 Z',
  lock: 'M -6 -1 L 6 -1 L 6 8 L -6 8 Z M -4 -1 L -4 -4 Q -4 -8 0 -8 Q 4 -8 4 -4 L 4 -1 M 0 2 L 0 5',
  shield: 'M 0 -9 L 8 -6 L 8 0 Q 8 6 0 9 Q -8 6 -8 0 L -8 -6 Z M -4 0 L -1 3 L 4 -3',
  badge: 'M 0 -9 L 3 -6 L 7 -6 L 7 -2 L 9 1 L 6 4 L 5 8 L 0 7 L -5 8 L -6 4 L -9 1 L -7 -2 L -7 -6 L -3 -6 Z M -4 0 L -1 3 L 4 -3',
  calendar: 'M -8 -6 L 8 -6 L 8 8 L -8 8 Z M -8 -2 L 8 -2 M -4 -9 L -4 -4 M 4 -9 L 4 -4',
  brain: 'M 0 -10 Q -9 -10 -9 -2 Q -12 4 -6 8 Q -2 11 0 8 Q 2 11 6 8 Q 12 4 9 -2 Q 9 -10 0 -10 Z M 0 -10 L 0 8 M -5 -4 L -2 -4 M 2 0 L 5 0 M -5 3 L -2 3 M 2 -5 L 5 -5',
  shieldPlate: 'M 0 -8 L 7 -5 L 7 0 Q 7 5 0 8 Q -7 5 -7 0 L -7 -5 Z',
};
function icon(page: PDFPage, name: string, x: number, y: number, scale = 1, color = GOLD, width = 1.1) {
  // drawSvgPath uses a y-down coordinate system from (x, y).
  page.drawSvgPath(ICONS[name], { x, y, scale, borderColor: color, borderWidth: width });
}

export async function buildAgentLabCertificatePdf(c: CertPdfInput): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  // Title case for the document title (the page shows it in capitals).
  const docTitle = c.title.toLowerCase().split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  pdf.setTitle(`${docTitle} - TiEEdu Agent Lab - ${printable(c.name)}`);
  pdf.setAuthor('TiEEdu');
  pdf.setSubject(`TiEEdu Agent Lab certificate ${c.serial}`);
  const page = pdf.addPage([841.89, 595.28]);
  const W = page.getWidth();
  const H = page.getHeight();
  const title = await pdf.embedFont(Buffer.from(MARCELLUS_TTF_B64, 'base64'), { subset: true });
  const script = await pdf.embedFont(Buffer.from(GREAT_VIBES_TTF_B64, 'base64'), { subset: true });
  const sans = await pdf.embedFont(Buffer.from(LATO_TTF_B64, 'base64'), { subset: true });
  const bold = await pdf.embedFont(Buffer.from(LATO_BOLD_TTF_B64, 'base64'), { subset: true });
  const cx = W / 2;

  // Paper, fine guilloche lines in two corners, and silk-like gold sweeps.
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: IVORY });
  for (let i = 0; i < 22; i++) {
    // fine guilloche arcs in the top-right and bottom-left corners
    page.drawSvgPath(`M ${-60 - i * 7} 0 Q ${-40 - i * 4} ${40 + i * 4} 0 ${60 + i * 7}`, { x: W - 23, y: H - 23, borderColor: GOLD_PALE, borderWidth: 0.35 });
    page.drawSvgPath(`M ${60 + i * 7} 0 Q ${40 + i * 4} ${-40 - i * 4} 0 ${-60 - i * 7}`, { x: 23, y: 23, borderColor: GOLD_PALE, borderWidth: 0.35 });
  }
  // silk-like gold sweeps (y-down paths from each corner)
  const silk = (x: number, y: number, d: (o: number) => string) => {
    page.drawSvgPath(d(0), { x, y, borderColor: GOLD_PALE, borderWidth: 16, borderOpacity: 0.7 });
    page.drawSvgPath(d(4), { x, y, borderColor: GOLD_LIGHT, borderWidth: 5, borderOpacity: 0.75 });
    page.drawSvgPath(d(14), { x, y, borderColor: GOLD, borderWidth: 1.4, borderOpacity: 0.8 });
    page.drawSvgPath(d(-10), { x, y, borderColor: GOLD, borderWidth: 0.7, borderOpacity: 0.6 });
  };
  silk(0, H, (o) => `M 0 ${165 + o} C ${55 + o} ${120 + o} ${95 + o} ${60 + o / 2} ${175 + o} 0`);
  silk(W, 0, (o) => `M 0 ${-(95 + o)} C ${-(30 + o)} ${-(70 + o)} ${-(55 + o)} ${-(32 + o / 2)} ${-(105 + o)} 0`);

  // Double gold frame.
  page.drawRectangle({ x: 16, y: 16, width: W - 32, height: H - 32, borderColor: GOLD, borderWidth: 1.8 });
  page.drawRectangle({ x: 23, y: 23, width: W - 46, height: H - 46, borderColor: GOLD_LIGHT, borderWidth: 0.6 });

  // Hanging navy banner with a graduation cap, laurels and a star.
  const bw = 104;
  const bTop = H - 16;
  const bBottom = H - 102;
  page.drawSvgPath(`M ${-bw / 2} 0 L ${bw / 2} 0 L ${bw / 2} ${bTop - bBottom - 14} L 0 ${bTop - bBottom} L ${-bw / 2} ${bTop - bBottom - 14} Z`, { x: cx, y: bTop, color: NAVY, borderColor: GOLD, borderWidth: 2 });
  page.drawSvgPath('M -22 -6 L 0 -16 L 22 -6 L 0 4 Z', { x: cx, y: H - 52, color: WHITE });
  page.drawSvgPath('M -13 -1 L -13 8 Q 0 14 13 8 L 13 -1', { x: cx, y: H - 52, color: WHITE });
  page.drawLine({ start: { x: cx + 16, y: H - 48 }, end: { x: cx + 16, y: H - 60 }, thickness: 1, color: GOLD_LIGHT });
  laurel(page, cx - 30, H - 58, -1, 0.5, GOLD_LIGHT);
  laurel(page, cx + 30, H - 58, 1, 0.5, GOLD_LIGHT);
  star(page, cx, H - 86, 5, GOLD_LIGHT);

  // Logo (its own colours) and "AGENT LAB".
  const logo = await pdf.embedPng(Buffer.from(TIEEDU_LOGO_PNG_B64, 'base64'));
  const logoH = 44;
  page.drawImage(logo, { x: 118, y: H - 70 - logoH, width: (logo.width / logo.height) * logoH, height: logoH });
  const lab = 'AGENT LAB';
  const labW = spacedWidth(lab, bold, 13, 0.6);
  textAt(page, lab, W - 118 - labW / 2, H - 92, bold, 13, NAVY, 0.6);
  rule(page, W - 118 - labW / 2, H - 103, labW / 2 + 4, 0.7);

  // Band line, title, "this certifies that".
  const band = `${c.bandLine}   |   ${c.gradeLine}`;
  textAt(page, band, cx, H - 131, bold, 10.5, NAVY, 1);
  let ts = 44;
  while (ts > 28 && spacedWidth(c.title, title, ts, 2.4) > 520) ts -= 1;
  textAt(page, c.title, cx, H - 187, title, ts, NAVY, 2.4);
  rule(page, cx, H - 205, 170);
  textAt(page, 'THIS CERTIFIES THAT', cx, H - 228, sans, 9.5, MUTED, 2.4);

  // The name in gold script, between laurels.
  const name = printable(c.name) || 'Agent Lab Maker';
  let ns = 64;
  while (ns > 30 && script.widthOfTextAtSize(name, ns) > 430) ns -= 2;
  page.drawText(name, { x: cx - script.widthOfTextAtSize(name, ns) / 2 + 1, y: H - 291 - 1, size: ns, font: script, color: GOLD_PALE });
  page.drawText(name, { x: cx - script.widthOfTextAtSize(name, ns) / 2, y: H - 291, size: ns, font: script, color: GOLD });
  const nameHalf = Math.max(150, script.widthOfTextAtSize(name, ns) / 2 + 26);
  laurel(page, cx - nameHalf, H - 280, -1, 1.05);
  laurel(page, cx + nameHalf, H - 280, 1, 1.05);
  rule(page, cx, H - 312, 135, 0.7);

  // Body.
  wrap(c.body, sans, 10.5, 500)
    .slice(0, 6)
    .forEach((l, i) => textAt(page, l, cx, H - 337 - i * 16.5, sans, 10.5, TEXT));

  // Values panel on the left.
  const px = 40;
  const pw = 70;
  const pTop = H - 186;
  const pBottom = 122;
  page.drawSvgPath(`M 0 18 Q 0 0 ${pw / 2} 0 Q ${pw} 0 ${pw} 18 L ${pw} ${pTop - pBottom - 10} Q ${pw} ${pTop - pBottom} ${pw - 10} ${pTop - pBottom} L 10 ${pTop - pBottom} Q 0 ${pTop - pBottom} 0 ${pTop - pBottom - 10} Z`, { x: px, y: pTop, color: WHITE, borderColor: GOLD, borderWidth: 1.1 });
  icon(page, 'brain', px + pw / 2, pTop - 38, 1.25, GOLD, 1);
  const values: Array<[string, string]> = [
    ['book', 'KNOWLEDGE'],
    ['lock', 'PRIVACY'],
    ['shield', 'RESPONSIBILITY'],
    ['badge', 'RELIABILITY'],
  ];
  const step = (pTop - pBottom - 80) / values.length;
  values.forEach(([ic, label], i) => {
    const top = pTop - 66 - i * step;
    page.drawLine({ start: { x: px + 10, y: top }, end: { x: px + pw - 10, y: top }, thickness: 0.5, color: GOLD_LIGHT });
    icon(page, ic, px + pw / 2, top - 18, 0.95);
    textAt(page, label, px + pw / 2, top - 40, bold, label.length > 11 ? 5.6 : 6.2, NAVY, 0.3);
  });
  diamond(page, px + pw / 2, pBottom, 3);

  // Footer: signature, seal, date, QR.
  const footY = 112;
  if (c.signaturePng?.length) {
    const sig = await pdf.embedPng(c.signaturePng);
    const sh = 36;
    const sw = Math.min(120, (sig.width / sig.height) * sh);
    page.drawImage(sig, { x: 205 - sw / 2, y: footY + 4, width: sw, height: sh });
  }
  rule(page, 205, footY, 55, 0.7);
  textAt(page, 'TiEEdu', 205, footY - 16, bold, 11, NAVY);
  textAt(page, 'Founder', 205, footY - 30, sans, 9.5, TEXT);

  const sx = cx;
  const sy = 142;
  page.drawSvgPath('M -6 0 L -30 54 L -19 47 L -12 60 L 8 4 Z', { x: sx, y: sy - 18, color: NAVY, borderColor: GOLD, borderWidth: 0.9 });
  page.drawSvgPath('M 6 0 L 30 54 L 19 47 L 12 60 L -8 4 Z', { x: sx, y: sy - 18, color: NAVY, borderColor: GOLD, borderWidth: 0.9 });
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    page.drawCircle({ x: sx + Math.cos(a) * 43, y: sy + Math.sin(a) * 43, size: 5.2, color: GOLD });
  }
  page.drawCircle({ x: sx, y: sy, size: 43, color: GOLD });
  page.drawCircle({ x: sx, y: sy, size: 36, color: GOLD_LIGHT, borderColor: GOLD, borderWidth: 1 });
  page.drawCircle({ x: sx, y: sy, size: 31, borderColor: GOLD, borderWidth: 0.6, borderDashArray: [1.5, 2] });
  [-9, 0, 9].forEach((d) => star(page, sx + d, sy + 22, 2.6, hex('#6B4E16')));
  textAt(page, 'TiE', sx, sy + 3, title, 19, hex('#3D2A0B'));
  textAt(page, 'Edu', sx, sy - 15, title, 16, hex('#3D2A0B'));

  const dx = 571;
  icon(page, 'calendar', dx, footY + 34, 0.9);
  const date = new Date(c.issuedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).toUpperCase();
  textAt(page, date, dx, footY + 8, bold, 9.5, NAVY, 0.4);
  rule(page, dx, footY, 48, 0.7);
  textAt(page, 'ISSUED ON', dx, footY - 15, sans, 8.5, MUTED, 1);

  const qr = 64;
  const qx = 689 - qr / 2;
  const qy = 104;
  page.drawRectangle({ x: qx - 7, y: qy - 7, width: qr + 14, height: qr + 14, color: WHITE, borderColor: GOLD, borderWidth: 1.2 });
  page.drawRectangle({ x: qx - 3.5, y: qy - 3.5, width: qr + 7, height: qr + 7, borderColor: GOLD_LIGHT, borderWidth: 0.5 });
  try {
    const png = await QRCode.toBuffer(c.verifyUrl, { type: 'png', margin: 0, width: 300, errorCorrectionLevel: 'M', color: { dark: '#1B2B4B', light: '#FFFFFF' } });
    page.drawImage(await pdf.embedPng(png), { x: qx, y: qy, width: qr, height: qr });
  } catch {
    page.drawRectangle({ x: qx, y: qy, width: qr, height: qr, borderColor: MUTED, borderWidth: 1 });
  }
  textAt(page, 'SCAN TO VERIFY', 689, qy - 22, bold, 7.5, NAVY, 0.8);

  // Certificate ID plate over the bottom border.
  const plW = 290;
  const plH = 40;
  const plX = cx - plW / 2;
  const plY = 8;
  page.drawRectangle({ x: plX, y: plY, width: plW, height: plH, color: IVORY, borderColor: GOLD, borderWidth: 1.2 });
  page.drawRectangle({ x: plX + 3.5, y: plY + 3.5, width: plW - 7, height: plH - 7, borderColor: GOLD_LIGHT, borderWidth: 0.5 });
  icon(page, 'shieldPlate', plX + 24, plY + plH / 2, 1.1);
  const shortUrl = c.verifyUrl.replace(/^https?:\/\//, '');
  page.drawText('CERTIFICATE ID  :  ', { x: plX + 44, y: plY + 23, size: 8.5, font: bold, color: NAVY });
  page.drawText(c.serial, { x: plX + 44 + bold.widthOfTextAtSize('CERTIFICATE ID  :  ', 8.5), y: plY + 23, size: 8.5, font: bold, color: NAVY });
  let us = 8;
  while (us > 6 && sans.widthOfTextAtSize(`Verify at : ${shortUrl}`, us) > plW - 56) us -= 0.5;
  page.drawText(`Verify at : ${shortUrl}`, { x: plX + 44, y: plY + 10, size: us, font: sans, color: TEXT });

  return Buffer.from(await pdf.save());
}
