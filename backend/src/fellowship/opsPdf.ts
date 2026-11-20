import { MUTED, TEAL, dateText, rs, setup } from './salesPdf';
import type { FinanceSettings } from './financeStore';

/**
 * Phase 8 PDFs: the invoice, the college weekly report (totals only) and the
 * cohort outcome report. A tax invoice needs TiEEdu's GSTIN; without it the
 * document is a proforma.
 */

export async function buildInvoicePdf(x: {
  fin: FinanceSettings;
  number: string;
  issued: Date;
  due: string;
  bill_to: string;
  college_gstin: string;
  description: string;
  amount: number;
  gst_pct: number;
  gst: number;
  total: number;
  paid: number;
  cancelled: boolean;
  cohort: string;
}): Promise<Buffer> {
  const { pdf, w } = await setup(x.cancelled, `Invoice ${x.number}`);
  w.text(x.fin.gstin ? 'Tax invoice' : 'Proforma invoice', { size: 20, bold: true, gap: 2 });
  w.text(`${x.number}${x.cancelled ? ' · CANCELLED' : ''}`, { size: 11, color: MUTED, gap: 12 });
  w.text(x.fin.legal_name, { bold: true, gap: 0 });
  if (x.fin.address) w.text(x.fin.address, { gap: 0 });
  if (x.fin.gstin) w.text(`GSTIN ${x.fin.gstin}`, { gap: 12 });
  else w.y -= 12;
  w.text('Bill to', { size: 9, bold: true, color: TEAL, gap: 0 });
  w.text(x.bill_to, { gap: 0 });
  if (x.college_gstin) w.text(`GSTIN ${x.college_gstin}`, { gap: 0 });
  w.y -= 10;
  w.text(`Issued ${dateText(x.issued)} · due ${dateText(new Date(`${x.due}T00:00:00+05:30`))}`, { color: MUTED, gap: 12 });
  const cols = [330, 153];
  w.row(['Description', 'Amount'], cols, true);
  w.rule();
  w.text(x.description, { gap: 2 });
  w.row(['', rs(x.amount)], cols);
  w.rule();
  w.row([`GST (${x.gst_pct}%)`, rs(x.gst)], cols);
  w.row(['Total', rs(x.total)], cols, true);
  if (x.paid) {
    w.row(['Received', `- ${rs(x.paid)}`], cols);
    w.row(['Balance due', rs(Math.max(0, x.total - x.paid))], cols, true);
  }
  w.y -= 16;
  w.text(`TiEEdu Final Year Fellowship · ${x.cohort}`, { size: 9, color: MUTED });
  return Buffer.from(await pdf.save());
}

export async function buildWeeklyPdf(r: any, trackLabel: Record<string, string>): Promise<Buffer> {
  const t = r.totals;
  const { pdf, w } = await setup(false, `Weekly report ${r.college}`);
  w.text('TiEEdu Final Year Fellowship · weekly report', { size: 11, bold: true, color: TEAL, gap: 2 });
  w.text(`${r.college || ''} · ${r.cohort}`, { size: 18, bold: true, gap: 2 });
  w.text(`As of ${t.as_of}. Totals for the whole batch; no individual student is named or scored in this report.`, { size: 9.5, color: MUTED, gap: 12 });
  const cols = [330, 153];
  const row = (k: string, v: unknown) => w.row([k, v === null || v === undefined ? '-' : String(v)], cols);
  w.text('Enrolment and test', { size: 12, bold: true });
  row('Students on the roll list', t.listed);
  row('Registered', t.registered);
  row('Took the entry test', t.tested);
  for (const [k, v] of Object.entries(t.tracks)) row(`Track: ${trackLabel[k] || k}`, v);
  w.y -= 8;
  w.text('Daily lab', { size: 12, bold: true });
  row('Average attendance (%)', t.attendance_avg_pct);
  row('Average practice hours so far', t.hours_avg);
  row('Checked in today', t.in_lab_today);
  row('Absent 2 or more lab days in a row', t.absent_2_days_plus);
  row('On track for the certification bar', t.on_track_for_bar);
  w.y -= 8;
  w.text('Milestones, agents, certificates', { size: 12, bold: true });
  for (const m of t.milestones) row(`Milestones released (${trackLabel[m.track] || m.track})`, `${m.released} of ${m.total}`);
  row('Average milestone score', t.milestone_avg);
  row('Students who passed at least one agent evaluation', t.agents_passed_students);
  row('Certified', t.certified);
  row('Open support requests', t.open_tickets);
  return Buffer.from(await pdf.save());
}

export async function buildOutcomePdf(r: any): Promise<Buffer> {
  const { pdf, w } = await setup(false, `Outcome report ${r.college}`);
  const t = r.totals;
  w.text('TiEEdu Final Year Fellowship · outcome report', { size: 11, bold: true, color: TEAL, gap: 2 });
  w.text(`${r.college || ''} · ${r.cohort}`, { size: 18, bold: true, gap: 2 });
  w.text(`Lab ended ${r.lab_end || '-'}. ${r.note}`, { size: 9.5, color: MUTED, gap: 12 });
  const cols = [330, 153];
  const row = (k: string, v: unknown) => w.row([k, v === null || v === undefined ? '-' : String(v)], cols);
  row('Registered students', r.registered);
  row('Certified Fellows', t.certified);
  for (const c of r.certified_by) row(`  ${c.track}, ${c.grade}`, c.n);
  w.y -= 8;
  row('Fellows interviewed', t.interviewed);
  row('Fellows with an offer', t.offered);
  row('Fellows who joined', t.joined);
  row('Fellows with paid gigs', t.gig_students);
  row('Gig value (total)', rs(t.gig_value_inr || 0));
  w.y -= 8;
  w.text('Joinings by pay band', { size: 11, bold: true });
  const band: Record<string, string> = { under_3: 'Under Rs 3 LPA', '3_5': 'Rs 3-5 LPA', '5_8': 'Rs 5-8 LPA', '8_12': 'Rs 8-12 LPA', '12_plus': 'Rs 12 LPA and above' };
  for (const [k, v] of Object.entries(t.joined_by_band)) row(band[k] || k, v);
  w.y -= 12;
  w.text('Outcomes depend on each student and on employers. TiEEdu makes no promise of any job, placement or salary.', { size: 9, color: MUTED });
  return Buffer.from(await pdf.save());
}
