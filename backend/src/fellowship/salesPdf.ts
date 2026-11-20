import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb, degrees } from 'pdf-lib';
import type { Clause, Quote } from './sales';

/**
 * Proposal and MoU PDFs (plan §4.2). Plain A4 documents built from the
 * approved numbers and clauses, never from free-hand edits. Drafts carry a
 * DRAFT watermark so an unapproved quote cannot be mistaken for an offer.
 */

export const INK = rgb(0.16, 0.12, 0.08);
export const MUTED = rgb(0.42, 0.36, 0.29);
export const TEAL = rgb(0.04, 0.31, 0.29);
const W = 595.28;
const H = 841.89;
const M = 56;

const ascii = (s: string) =>
  String(s || '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/→/g, '->')
    .replace(/·/g, '-')
    .replace(/[₹]/g, 'Rs ')
    .replace(/[ ]/g, ' ')
    .replace(/[^\x20-\x7E\n]/g, '');

export class Writer {
  page!: PDFPage;
  y = 0;
  constructor(private pdf: PDFDocument, private font: PDFFont, private bold: PDFFont, private draft: boolean) {
    this.newPage();
  }
  newPage() {
    this.page = this.pdf.addPage([W, H]);
    this.y = H - M;
    if (this.draft) this.page.drawText('DRAFT', { x: 150, y: 330, size: 110, font: this.bold, color: rgb(0.9, 0.86, 0.8), rotate: degrees(35), opacity: 0.6 });
  }
  need(h: number) {
    if (this.y - h < M) this.newPage();
  }
  text(t: string, o: { size?: number; bold?: boolean; color?: any; gap?: number } = {}) {
    const size = o.size || 10.5;
    const font = o.bold ? this.bold : this.font;
    for (const para of ascii(t).split('\n')) {
      const words = para.split(/\s+/).filter(Boolean);
      let line = '';
      const flush = () => {
        this.need(size * 1.45);
        this.page.drawText(line, { x: M, y: this.y - size, size, font, color: o.color || INK });
        this.y -= size * 1.45;
        line = '';
      };
      for (const w of words) {
        const next = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(next, size) > W - 2 * M && line) flush();
        line = line ? `${line} ${w}` : w;
      }
      if (line) flush();
    }
    this.y -= o.gap ?? 6;
  }
  row(cells: string[], widths: number[], bold = false) {
    this.need(16);
    let x = M;
    cells.forEach((cell, i) => {
      const size = 10;
      const f = bold ? this.bold : this.font;
      const t = ascii(cell);
      const right = i > 0;
      const tw = f.widthOfTextAtSize(t, size);
      this.page.drawText(t, { x: right ? x + widths[i] - tw : x, y: this.y - size, size, font: f, color: INK });
      x += widths[i];
    });
    this.y -= 16;
  }
  rule() {
    this.need(10);
    this.page.drawLine({ start: { x: M, y: this.y - 2 }, end: { x: W - M, y: this.y - 2 }, thickness: 0.6, color: rgb(0.85, 0.8, 0.72) });
    this.y -= 10;
  }
}

export const rs = (n: number) => `Rs ${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export const dateText = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

export async function setup(draft: boolean, title: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor('TiEEdu');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  return { pdf, w: new Writer(pdf, font, bold, draft) };
}

export async function buildProposalPdf(x: { college: string; city: string; version: number; created_at: Date; quote: Quote; notes: string; draft: boolean }): Promise<Buffer> {
  const { pdf, w } = await setup(x.draft, `Fellowship proposal for ${x.college}`);
  const q = x.quote;
  w.text('TiEEdu Final Year Fellowship', { size: 11, bold: true, color: TEAL, gap: 2 });
  w.text(`Proposal for ${x.college}${x.city ? `, ${x.city}` : ''}`, { size: 20, bold: true, gap: 2 });
  w.text(`Version ${x.version} · ${dateText(x.created_at)} · valid for 30 days`, { size: 10, color: MUTED, gap: 14 });
  w.text('What the Fellowship is', { size: 13, bold: true });
  w.text('A final-year programme in four parts: an entry assessment; mapping every student to the Standard, Development or Forward Deployed Engineer track; about 500 hours of track practice in your lab with milestones and AI agents built and evaluated against hidden test cases; and certification against a published bar, with a public verify page.', { gap: 10 });
  w.text('What you receive', { size: 13, bold: true });
  w.text('Mentors and teaching assistants in the lab, the question bank and the entry test, practice briefs, evaluation of every milestone and agent, certificates, and a weekly report to the college with totals for the batch.', { gap: 10 });
  w.text('Fees', { size: 13, bold: true });
  const cols = [270, 213];
  w.row(['Students', q.students.toLocaleString('en-IN')], cols);
  w.row(['List price per student', rs(q.list_per_student_inr)], cols);
  if (q.discount_pct) w.row([`Discount (${q.discount_pct}%)`, `- ${rs(q.list_per_student_inr - q.per_student_inr)} per student`], cols);
  w.row(['Price per student', rs(q.per_student_inr)], cols, true);
  w.rule();
  w.row(['Subtotal', rs(q.subtotal_inr)], cols);
  w.row(['GST', rs(q.gst_inr)], cols);
  w.row(['Total', rs(q.total_inr)], cols, true);
  w.y -= 8;
  w.text('Payment schedule', { size: 11, bold: true });
  for (const s of q.schedule) w.row([`${s.label} (${s.pct}%)`, rs(s.inr)], cols);
  w.y -= 8;
  if (x.notes) {
    w.text('Notes', { size: 11, bold: true });
    w.text(x.notes, { gap: 10 });
  }
  w.text('About outcomes', { size: 11, bold: true });
  w.text('Interviews, offers and joinings depend on each student and on employers. TiEEdu reports the real numbers, confirmed by the students themselves, and makes no promise of any job, placement or salary.', { color: MUTED });
  return Buffer.from(await pdf.save());
}

export async function buildMouPdf(x: { college: string; version: number; std_version: string; clauses: Clause[]; draft: boolean }): Promise<Buffer> {
  const { pdf, w } = await setup(x.draft, `Fellowship MoU with ${x.college}`);
  w.text('Memorandum of Understanding', { size: 20, bold: true, gap: 2 });
  w.text(`TiEEdu Final Year Fellowship · ${x.college} · version ${x.version} (standard ${x.std_version})`, { size: 10, color: MUTED, gap: 14 });
  x.clauses.forEach((c, i) => {
    w.text(`${i + 1}. ${c.title}`, { size: 11.5, bold: true, gap: 2 });
    w.text(c.text, { gap: 10 });
  });
  w.y -= 20;
  w.need(110);
  for (const side of ['For TiEEdu', `For ${x.college}`]) {
    w.text(side, { bold: true, gap: 26 });
    w.text('Signature ____________________   Name ____________________   Date __________', { gap: 16 });
  }
  return Buffer.from(await pdf.save());
}
