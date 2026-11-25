import crypto from 'crypto';
import QRCode from 'qrcode';
import { PDFDocument, StandardFonts, rgb, degrees, PDFFont, PDFPage } from 'pdf-lib';
import { SignedCertificateFields, signCertificate, verificationUrlFor, verifySignedFields } from '../lib/certificate';
import { TIEEDU_LOGO_PNG_B64 } from './logoPng';
import { AIQ, MAX_SCORE, Track, bandOf } from './engine';

/**
 * AIQ India 2026 certificates (AIQ_INDIA_2026_PLAN.md, phase D).
 *
 * Same trust model as course certificates (lib/certificate.ts): a stored row,
 * signed with the site's Ed25519 key over the same canonical payload, checked
 * by the public /verify/<serial> page. Rows live in aiq_certificate
 * (PostgreSQL), so result-day downloads never rewrite the JSON store.
 */

export type CertKind = 'participation' | 'merit_10' | 'merit_1' | 'excellence' | 'champion' | 'runner_up_1' | 'runner_up_2';

export const CERT_TITLE: Record<CertKind, string> = {
  participation: 'Certificate of Participation',
  merit_10: 'Certificate of Merit',
  merit_1: 'Certificate of Merit',
  excellence: 'Certificate of Excellence',
  champion: 'AIQ Champion 2026',
  runner_up_1: 'First Runner-up 2026',
  runner_up_2: 'Second Runner-up 2026',
};

export const SERIAL_PREFIX = 'AIQ26-';
export const isAiqSerial = (s: string) => String(s || '').trim().toUpperCase().startsWith(SERIAL_PREFIX);

/** Which certificate an attempt earns. Finale awards beat test badges. */
export function kindFor(a: { award: string | null; badge: string | null }): CertKind {
  if (a.award === 'champion' || a.award === 'runner_up_1' || a.award === 'runner_up_2') return a.award;
  if (a.award === 'finalist') return 'excellence';
  if (a.badge === 'elite') return 'merit_1';
  if (a.badge === 'star') return 'merit_10';
  return 'participation';
}

const SERIAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newSerial(): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += SERIAL_ALPHABET[crypto.randomInt(0, SERIAL_ALPHABET.length)];
  return SERIAL_PREFIX + s;
}

export interface AiqCertificate {
  serial: string;
  user_id: string;
  kind: CertKind;
  title: string;
  recipient_name: string;
  recipient_email: string;
  institution: string;
  track: Track;
  score: number;
  correct: number;
  total: number;
  rank_national: number | null;
  percentile: number | null;
  tested_at: string;
  issued_at: string;
  signature: string;
  signing_key_id: string;
  status: 'active' | 'revoked';
  revoked_reason: string;
  revoked_at: string | null;
}

export const TRACK_TEXT: Record<Track, string> = {
  junior: 'Junior (Class 8-10)',
  senior: 'Senior (Class 11-12)',
  college: 'College',
};

/** The signed projection: one definition for signer and verifier. */
export function signedFieldsOfAiq(c: Omit<AiqCertificate, 'signature' | 'signing_key_id' | 'status' | 'revoked_reason' | 'revoked_at'>): SignedCertificateFields {
  return {
    serial: c.serial,
    user_id: c.user_id,
    recipient_email: c.recipient_email,
    recipient_name: c.recipient_name,
    course_id: AIQ.id,
    course_title: `AIQ India 2026 - ${c.title}`,
    issued_at: c.issued_at,
    lessons_completed: c.correct,
    lessons_required: c.total,
    xp_at_issue: c.score,
    tier: c.kind,
    score_percent: Math.round((c.score / MAX_SCORE) * 100),
    skills: [TRACK_TEXT[c.track], c.institution, c.rank_national ? `National rank ${c.rank_national}` : ''].filter(Boolean),
    project_title: null,
    project_url: null,
    exam_passed_at: c.tested_at,
  };
}

export function signAiq(c: Parameters<typeof signedFieldsOfAiq>[0]) {
  return signCertificate(signedFieldsOfAiq(c));
}

export function aiqSignatureValid(c: AiqCertificate): boolean {
  return verifySignedFields(signedFieldsOfAiq(c), c.signature, c.signing_key_id);
}

/** The certificate's sentence after the name. Plain ASCII: pdf-lib's standard fonts are WinAnsi. */
export function bodyText(c: Pick<AiqCertificate, 'kind' | 'institution' | 'track' | 'score' | 'rank_national'>): string {
  const of = `of ${c.institution},`;
  const event = "AIQ India 2026, India's National AI Quiz for Students, held on 20 December 2026";
  const track = TRACK_TEXT[c.track];
  switch (c.kind) {
    case 'champion':
      return `${of} is the National Champion of the ${track} track of ${event}.`;
    case 'runner_up_1':
      return `${of} is the First Runner-up of the ${track} track of ${event}.`;
    case 'runner_up_2':
      return `${of} is the Second Runner-up of the ${track} track of ${event}.`;
    case 'excellence':
      return `${of} was a Grand Finalist in the ${track} track of ${event}, placing among the top 5 students in India.`;
    case 'merit_1':
    case 'merit_10':
      return `${of} ranked in the top ${c.kind === 'merit_1' ? 1 : 10}% of India in the ${track} track of ${event}, with an AIQ of ${c.score} out of ${MAX_SCORE} (${bandOf(c.score).name})${c.rank_national ? ` and a national rank of ${c.rank_national}` : ''}.`;
    default:
      return `${of} took part in the ${track} track of ${event}, and achieved an AIQ of ${c.score} out of ${MAX_SCORE} (${bandOf(c.score).name}).`;
  }
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

export function ascii(str: string): string {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[₹]/g, 'INR ')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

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

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const PAPER = hex('#FBF8F1');
const INK = hex('#12141C');
const BODY = hex('#2A2E3A');
const MUTED = hex('#5A5F6E');
const GOLD = hex('#B8912F');
const ORANGE = hex('#F84109');
const ORANGE_TEXT = hex('#C43300');

function centered(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK, spacing = 0) {
  const W = page.getWidth();
  if (!spacing) {
    page.drawText(text, { x: (W - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
    return;
  }
  // Letter-spaced caps: draw glyph by glyph.
  const widths = [...text].map((ch) => font.widthOfTextAtSize(ch, size));
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
  let x = (W - total) / 2;
  [...text].forEach((ch, i) => {
    page.drawText(ch, { x, y, size, font, color });
    x += widths[i] + spacing;
  });
}

/** Builds the A4-landscape certificate from a stored row. `sample` stamps it as not valid (admin preview). */
export async function buildAiqCertificatePdf(c: AiqCertificate, opts: { sample?: boolean } = {}): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${c.title} - AIQ India 2026 - ${ascii(c.recipient_name)}`);
  pdf.setAuthor('TiEEdu');
  pdf.setSubject(`AIQ India 2026 certificate ${c.serial}`);
  const page = pdf.addPage([841.89, 595.28]);
  const W = page.getWidth();
  const H = page.getHeight();
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serifName = await pdf.embedFont(StandardFonts.TimesRomanBoldItalic);

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPER });
  page.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: GOLD, borderWidth: 2 });
  page.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: GOLD, borderWidth: 0.7 });
  // A thin orange rule along the top edge of the inner frame.
  page.drawRectangle({ x: 30, y: H - 34, width: W - 60, height: 4, color: ORANGE });

  // Header: logo (colours untouched) and knowledge partner.
  const logo = await pdf.embedPng(Buffer.from(TIEEDU_LOGO_PNG_B64, 'base64'));
  const logoH = 48;
  page.drawImage(logo, { x: 62, y: H - 62 - logoH, width: (logo.width / logo.height) * logoH, height: logoH });
  const kp = 'KNOWLEDGE PARTNER';
  page.drawText(kp, { x: W - 62 - sans.widthOfTextAtSize(kp, 8.5), y: H - 80, size: 8.5, font: sans, color: MUTED });
  const apd = 'APD ACADEMY';
  page.drawText(apd, { x: W - 62 - sansBold.widthOfTextAtSize(apd, 13), y: H - 97, size: 13, font: sansBold, color: INK });

  centered(page, 'AIQ INDIA 2026', H - 140, sansBold, 12, ORANGE_TEXT, 3.2);
  const title = ascii(c.title).toUpperCase();
  centered(page, title, H - 182, sansBold, title.length > 26 ? 26 : 30, INK, 1.2);
  centered(page, 'This certifies that', H - 222, sans, 12, MUTED);

  // Name: shrink to fit one line.
  const name = ascii(c.recipient_name) || 'AIQ India participant';
  let size = 40;
  while (size > 22 && serifName.widthOfTextAtSize(name, size) > W - 220) size -= 2;
  centered(page, name, H - 268, serifName, size, INK);
  page.drawLine({ start: { x: W / 2 - 190, y: H - 280 }, end: { x: W / 2 + 190, y: H - 280 }, thickness: 1, color: GOLD });

  const lines = wrap(bodyText(c), sans, 13, 600);
  lines.slice(0, 4).forEach((l, i) => centered(page, l, H - 312 - i * 20, sans, 13, BODY));

  // Footer: two signature lines and the seal between them.
  const footY = 112;
  const sig = (cx: number, nameLine: string, role: string) => {
    page.drawLine({ start: { x: cx - 95, y: footY }, end: { x: cx + 95, y: footY }, thickness: 0.8, color: INK });
    page.drawText(nameLine, { x: cx - sansBold.widthOfTextAtSize(nameLine, 10.5) / 2, y: footY - 15, size: 10.5, font: sansBold, color: INK });
    page.drawText(role, { x: cx - sans.widthOfTextAtSize(role, 9) / 2, y: footY - 28, size: 9, font: sans, color: MUTED });
  };
  sig(200, 'TiEEdu', 'Founder');
  sig(W - 290, 'APD Academy', 'Knowledge Partner');

  const sx = W / 2 - 45;
  const sy = footY + 2;
  page.drawCircle({ x: sx, y: sy, size: 40, color: ORANGE });
  page.drawCircle({ x: sx, y: sy, size: 33, borderColor: PAPER, borderWidth: 0.8, borderDashArray: [2, 3] });
  page.drawText('AIQ', { x: sx - sansBold.widthOfTextAtSize('AIQ', 18) / 2, y: sy - 2, size: 18, font: sansBold, color: PAPER });
  page.drawText('2026', { x: sx - sans.widthOfTextAtSize('2026', 8) / 2, y: sy - 14, size: 8, font: sans, color: PAPER });

  // QR to the verify page.
  const url = verificationUrlFor(c.serial);
  const qr = 68;
  const qx = W - 62 - qr;
  const qy = footY - 30;
  try {
    const png = await QRCode.toBuffer(url, { type: 'png', margin: 0, width: 280, errorCorrectionLevel: 'M', color: { dark: '#12141C', light: '#FBF8F1' } });
    page.drawImage(await pdf.embedPng(png), { x: qx, y: qy, width: qr, height: qr });
  } catch {
    page.drawRectangle({ x: qx, y: qy, width: qr, height: qr, borderColor: MUTED, borderWidth: 1 });
  }
  page.drawText('SCAN TO VERIFY', { x: qx + (qr - sansBold.widthOfTextAtSize('SCAN TO VERIFY', 6.5)) / 2, y: qy - 10, size: 6.5, font: sansBold, color: ORANGE_TEXT });

  const idLine = `Certificate ID ${c.serial}  |  Verify at ${url.replace(/^https?:\/\//, '')}`;
  centered(page, idLine, 44, sans, 8, MUTED);

  if (opts.sample) {
    page.drawText('SAMPLE - NOT A CERTIFICATE', { x: 150, y: 150, size: 46, font: sansBold, color: ORANGE, opacity: 0.18, rotate: degrees(22) });
  }
  return Buffer.from(await pdf.save());
}
