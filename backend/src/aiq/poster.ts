import QRCode from 'qrcode';
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { TIEEDU_LOGO_PNG_B64 } from './logoPng';
import { ascii } from './certificate';

/**
 * AIQ India 2027: the notice-board poster for one institution
 * (AIQ_NEXT_LEVEL_PLAN.md §1.6). A4 portrait. A dark header in the event's
 * look, then a light body so a school printer does not pour a page of ink.
 * The QR code opens the institution's tracking link.
 */

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = hex('#305EFF');
const TEXT = hex('#F5F3EE');
const BODY = hex('#2A2E3A');
const MUTED = hex('#5A5F6E');
const ORANGE = hex('#305EFF');
const ORANGE_TEXT = hex('#2950DA');
const GOLD = hex('#FFFFFF');
const PAPER = hex('#FFFFFF');
const LINE = hex('#E4DFD3');

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of ascii(text).split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth || !line) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

function center(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = BODY) {
  page.drawText(text, { x: (page.getWidth() - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
}

export interface PosterInput {
  code: string;
  name: string;
  /** Full tracking link, e.g. https://tieedu.in/aiq?inst=GLA */
  link: string;
}

export async function buildPartnerPosterPdf(p: PosterInput): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const name = ascii(p.name) || 'Your institution';
  pdf.setTitle(`AIQ India 2027 poster - ${name}`);
  pdf.setAuthor('TiEEdu');
  const page = pdf.addPage([595.28, 841.89]);
  const W = page.getWidth();
  const H = page.getHeight();
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const M = 44;

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPER });

  // Header band.
  const bandH = 318;
  page.drawRectangle({ x: 0, y: H - bandH, width: W, height: bandH, color: INK });
  page.drawRectangle({ x: 0, y: H - bandH, width: W, height: 6, color: hex('#021C29') });
  const logo = await pdf.embedPng(Buffer.from(TIEEDU_LOGO_PNG_B64, 'base64'));
  const logoH = 44;
  const logoW = (logo.width / logo.height) * logoH;
  // The logo keeps its own colours, so it sits on a white chip on the blue band.
  page.drawRectangle({ x: M - 10, y: H - M - logoH - 8, width: logoW + 20, height: logoH + 16, color: hex('#FFFFFF') });
  page.drawImage(logo, { x: M, y: H - M - logoH, width: logoW, height: logoH });
  const eyebrow = "INDIA'S NATIONAL AI QUIZ  -  2027";
  page.drawText(eyebrow, { x: W - M - bold.widthOfTextAtSize(eyebrow, 9.5), y: H - M - 26, size: 9.5, font: bold, color: GOLD });
  page.drawText("What's your", { x: M, y: H - 150, size: 40, font: bold, color: TEXT });
  page.drawText('AIQ?', { x: M - 4, y: H - 262, size: 118, font: bold, color: TEXT });
  const facts = ['FRI 1 JAN 2027', '25 QUESTIONS - 25 MIN', 'FREE'];
  let fy = H - 140;
  for (const f of facts) {
    const w = bold.widthOfTextAtSize(f, 12) + 28;
    page.drawRectangle({ x: W - M - w, y: fy - 9, width: w, height: 30, borderColor: hex('#FFFFFF'), borderWidth: 1, color: hex('#2950DA') });
    page.drawText(f, { x: W - M - w + 14, y: fy + 1, size: 12, font: bold, color: TEXT });
    fy -= 42;
  }

  // Invitation.
  let y = H - bandH - 50;
  const inviteLines = wrap(`${name} invites every student to AIQ India 2027`, bold, 21, W - 2 * M);
  for (const l of inviteLines.slice(0, 3)) { center(page, l, y, bold, 21, hex('#12141C')); y -= 27; }
  y -= 4;
  center(page, "A free 25-minute AI quiz for Class 8 to college. Get your AIQ score, national rank and a certificate.", y, sans, 10.5, MUTED);
  y -= 34;

  // Steps (left) and QR (right).
  const qr = 176;
  const qx = W - M - qr;
  const qy = y - qr + 8;
  const steps: [string, string][] = [
    ['Scan the QR code', 'or open the link below on any phone.'],
    ['Register free', 'One minute. Students under 18 add a parent.'],
    ['Practise daily', 'A new AI question every day, plus a practice test.'],
    ['Take the test', 'Friday 1 Jan, start any time 11:00 am - 1:35 pm.'],
  ];
  let sy = y;
  steps.forEach(([t, d], i) => {
    page.drawCircle({ x: M + 13, y: sy - 4, size: 13, color: ORANGE });
    const n = String(i + 1);
    page.drawText(n, { x: M + 13 - bold.widthOfTextAtSize(n, 13) / 2, y: sy - 8.5, size: 13, font: bold, color: TEXT });
    page.drawText(t, { x: M + 36, y: sy, size: 14, font: bold, color: hex('#12141C') });
    for (const l of wrap(d, sans, 10.5, qx - M - 56)) { sy -= 14; page.drawText(l, { x: M + 36, y: sy, size: 10.5, font: sans, color: MUTED }); }
    sy -= 26;
  });
  try {
    const png = await QRCode.toBuffer(p.link, { type: 'png', margin: 1, width: 600, errorCorrectionLevel: 'M', color: { dark: '#0B0D14', light: '#FFFFFF' } });
    page.drawRectangle({ x: qx - 8, y: qy - 8, width: qr + 16, height: qr + 16, color: hex('#FFFFFF'), borderColor: LINE, borderWidth: 1 });
    page.drawImage(await pdf.embedPng(png), { x: qx, y: qy, width: qr, height: qr });
  } catch {
    page.drawRectangle({ x: qx, y: qy, width: qr, height: qr, borderColor: MUTED, borderWidth: 1 });
  }
  const scan = 'SCAN TO REGISTER';
  page.drawText(scan, { x: qx + (qr - bold.widthOfTextAtSize(scan, 10)) / 2, y: qy - 24, size: 10, font: bold, color: ORANGE_TEXT });

  // Link and code.
  y = Math.min(sy, qy - 40) - 8;
  page.drawLine({ start: { x: M, y: y + 14 }, end: { x: W - M, y: y + 14 }, thickness: 0.8, color: LINE });
  const shown = ascii(p.link.replace(/^https?:\/\//, ''));
  center(page, shown, y - 6, bold, 16, hex('#12141C'));
  center(page, `Institution code: ${ascii(p.code)}`, y - 26, sans, 11, MUTED);

  // Prizes and partner.
  const by = 30;
  page.drawRectangle({ x: M, y: by, width: W - 2 * M, height: 54, color: hex('#E8F0FB'), borderColor: hex('#C7D7F5'), borderWidth: 1 });
  center(page, 'Rs 1 Lakh+ in prizes  -  Top 15 go live with international AI speakers', by + 31, bold, 11.5, hex('#12141C'));
  center(page, 'Knowledge Partner: APD Academy  -  Run by TiEEdu  -  tieedu.in/aiq', by + 14, sans, 9.5, MUTED);

  return Buffer.from(await pdf.save());
}
