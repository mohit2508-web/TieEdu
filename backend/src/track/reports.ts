import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb, RGB } from 'pdf-lib';
import {
  BAND_LABELS, Band, Index, Overview, PART_LABELS, StudentMetrics, WEIGHT_KEYS, adviceFor, studentMetrics, studentTrend, testsForBatch,
} from './engine';
import { toCsv } from './importer';

/**
 * Campus Track — downloadable reports (CAMPUS_TRACK_PLAN.md §6). Every number
 * comes from the same Overview the dashboard shows, so a PDF never disagrees
 * with the screen it was downloaded from.
 */

const fmtDate = (d: string | null | undefined) =>
  d ? new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '-';
const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '-';
const n = (v: number | null | undefined, suffix = '') => (v === null || v === undefined ? '-' : `${v}${suffix}`);
const signed = (v: number | null | undefined) => (v === null || v === undefined ? '-' : v > 0 ? `+${v}` : `${v}`);

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

export function studentsCsv(rows: StudentMetrics[]): string {
  return toCsv(
    ['Name', 'Roll no', 'Email', 'Branch', 'Section', 'Batch', 'Trainer', 'Sessions', 'Present', 'Late', 'Absent', 'Excused',
      'Attendance %', 'Attendance % (14 days)', 'Daily test avg %', 'Weekly/mock avg %', 'Tests taken', 'Readiness', 'Band',
      'Change (7 days)', 'Calls', 'Last call', 'Next follow-up', 'Behind reasons'],
    rows.map((s) => [
      s.name, s.roll_no, s.email, s.branch, s.section, s.batch_name, s.trainer_name, s.sessions, s.present, s.late, s.absent, s.excused,
      s.attendance_pct, s.attendance_14d, s.daily_avg, s.weekly_avg, s.tests_taken, s.readiness, BAND_LABELS[s.band],
      s.change_7d, s.calls, s.last_call_at ? fmtDateTime(s.last_call_at) : '', s.follow_up_on || '', s.behind.map((r) => r.label).join('; '),
    ]),
  );
}

export function trainersCsv(ov: Overview): string {
  return toCsv(
    ['Trainer', 'Email', 'Batches', 'Students', 'Avg readiness', 'Change (7 days)', 'Attendance % (7 days)', 'Sessions (7 days)',
      'Last session', 'Sessions without attendance', 'Tests with missing marks', 'At risk', 'At risk not called', 'Calls (7 days)',
      'Follow-ups overdue', 'Calls without notes', 'Flags'],
    ov.trainers.map((t) => [
      t.name, t.email, t.batches.map((b) => b.name).join('; '), t.students, t.avg_readiness, t.change_7d, t.attendance_7d, t.sessions_7d,
      t.last_session || '', t.unmarked_sessions, t.tests_overdue, t.at_risk, t.at_risk_not_called, t.calls_7d, t.follow_ups_overdue,
      t.pending_call_notes, t.behind.join('; '),
    ]),
  );
}

export function attendanceCsv(idx: Index, batchIds: string[]): string {
  const sessions = idx.snap.sessions.filter((s) => batchIds.includes(s.batch_id)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const att = new Map(idx.snap.attendance.map((a) => [`${a.session_id}|${a.member_id}`, a]));
  const students = [...idx.studentBatch.entries()].filter(([, b]) => batchIds.includes(b)).map(([s]) => idx.members.get(s)!).filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
  const code = { present: 'P', absent: 'A', late: 'L', excused: 'E' } as const;
  return toCsv(
    ['Name', 'Roll no', 'Batch', ...sessions.map((s) => `${s.date} ${idx.batches.get(s.batch_id)?.name || ''}${s.topic ? ` - ${s.topic}` : ''}`)],
    students.map((m) => [
      m.name, m.roll_no, idx.batches.get(idx.studentBatch.get(m.id) || '')?.name || '',
      ...sessions.map((s) => {
        const a = att.get(`${s.id}|${m.id}`);
        return a ? code[a.status] : '';
      }),
    ]),
  );
}

export function marksCsv(idx: Index, batchIds: string[]): string {
  const tests = idx.snap.tests.filter((t) => t.batch_id === null || batchIds.includes(t.batch_id)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const sc = new Map(idx.snap.scores.map((s) => [`${s.test_id}|${s.member_id}`, s]));
  const students = [...idx.studentBatch.entries()].filter(([, b]) => batchIds.includes(b)).map(([s]) => idx.members.get(s)!).filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
  return toCsv(
    ['Name', 'Roll no', 'Batch', ...tests.map((t) => `${t.date} ${t.title} (${t.kind}, /${t.max_marks})`)],
    students.map((m) => [
      m.name, m.roll_no, idx.batches.get(idx.studentBatch.get(m.id) || '')?.name || '',
      ...tests.map((t) => {
        const s = sc.get(`${t.id}|${m.id}`);
        if (!s) return '';
        return s.attempted && s.marks != null ? s.marks : 'AB';
      }),
    ]),
  );
}

export function callsCsv(idx: Index, studentIds: Set<string>): string {
  const rows = idx.snap.calls.filter((c) => studentIds.has(c.student_id)).sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
  return toCsv(
    ['When', 'Student', 'Roll no', 'Batch', 'Called by', 'Spoke to', 'Outcome', 'Minutes', 'Reason', 'Notes', 'Follow-up on', 'Follow-up done', 'Visible to student'],
    rows.map((c) => {
      const s = idx.members.get(c.student_id);
      return [
        fmtDateTime(c.started_at), s?.name || '', s?.roll_no || '', idx.batches.get(idx.studentBatch.get(c.student_id) || '')?.name || '',
        idx.members.get(c.caller_id)?.name || '', c.spoke_to, c.outcome || 'Notes pending', c.duration_min, c.reason_code, c.notes,
        c.follow_up_on || '', c.follow_up_done_at ? fmtDateTime(c.follow_up_done_at) : '', c.visible_to_student ? 'Yes' : 'No',
      ];
    }),
  );
}

// ---------------------------------------------------------------------------
// PDF kit
// ---------------------------------------------------------------------------

function ascii(str: string): string {
  return String(str ?? '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/→/g, '->')
    .replace(/ /g, ' ')
    .replace(/[^\x20-\x7E]/g, '');
}

const hex = (h: string): RGB => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  const v = m ? parseInt(m[1], 16) : 0x1f6f5c;
  return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
};

const INK = rgb(0.13, 0.12, 0.11);
const MUTED = rgb(0.42, 0.40, 0.37);
const LINE = rgb(0.88, 0.86, 0.82);
const SOFT = rgb(0.965, 0.955, 0.94);
const BAND_COLOR: Record<Band, RGB> = {
  ready: hex('#0CA30C'),
  on_track: hex('#FAB219'),
  at_risk: hex('#D03B3B'),
  not_started: hex('#B9B3AA'),
};
const SERIES = ['#1F6F5C', '#3B82C4', '#D97F2E', '#8E5BB8', '#C2416B', '#5E8C31', '#2C9AA8', '#7A6A55'].map(hex);

const LANDSCAPE: [number, number] = [841.89, 595.28];
const PORTRAIT: [number, number] = [595.28, 841.89];
const M = 40;

class Doc {
  pdf!: PDFDocument;
  font!: PDFFont;
  bold!: PDFFont;
  page!: PDFPage;
  y = 0;
  size: [number, number];
  accent: RGB;
  footer: string;
  pages: PDFPage[] = [];

  constructor(size: [number, number], accent: string, footer: string) {
    this.size = size;
    this.accent = hex(accent);
    this.footer = footer;
  }

  async init(title: string) {
    this.pdf = await PDFDocument.create();
    this.pdf.setTitle(ascii(title));
    this.pdf.setCreator('Campus Track');
    this.font = await this.pdf.embedFont(StandardFonts.Helvetica);
    this.bold = await this.pdf.embedFont(StandardFonts.HelveticaBold);
    this.newPage();
    return this;
  }

  get width() { return this.size[0] - 2 * M; }

  newPage() {
    this.page = this.pdf.addPage(this.size);
    this.pages.push(this.page);
    this.y = this.size[1] - M;
  }

  ensure(h: number) {
    if (this.y - h < M + 24) this.newPage();
  }

  text(s: string, x: number, y: number, size: number, f: PDFFont = this.font, color: RGB = INK) {
    this.page.drawText(ascii(s), { x, y, size, font: f, color });
  }

  fit(s: string, size: number, maxW: number, f: PDFFont = this.font): string {
    let t = ascii(s);
    if (f.widthOfTextAtSize(t, size) <= maxW) return t;
    while (t.length > 1 && f.widthOfTextAtSize(`${t}...`, size) > maxW) t = t.slice(0, -1);
    return `${t}...`;
  }

  title(org: string, heading: string, sub: string) {
    this.page.drawRectangle({ x: M, y: this.y - 2, width: 44, height: 4, color: this.accent });
    this.y -= 26;
    this.text(org, M, this.y, 20, this.bold);
    this.y -= 20;
    this.text(heading, M, this.y, 13, this.font, MUTED);
    this.y -= 15;
    this.text(sub, M, this.y, 9, this.font, MUTED);
    this.y -= 22;
  }

  heading(s: string) {
    this.y -= 8;
    this.ensure(40);
    this.text(s, M, this.y, 12.5, this.bold);
    this.y -= 7;
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: M + this.width, y: this.y }, thickness: 0.7, color: LINE });
    this.y -= 16;
  }

  para(s: string, size = 9.5, color: RGB = MUTED) {
    const words = ascii(s).split(/\s+/);
    let line = '';
    const flush = () => { this.ensure(size + 4); this.text(line, M, this.y, size, this.font, color); this.y -= size + 4; };
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (this.font.widthOfTextAtSize(next, size) > this.width) { flush(); line = w; } else line = next;
    }
    if (line) flush();
  }

  tiles(items: { label: string; value: string; note?: string }[]) {
    const gap = 8;
    const w = (this.width - gap * (items.length - 1)) / items.length;
    const h = 54;
    this.ensure(h + 8);
    items.forEach((it, i) => {
      const x = M + i * (w + gap);
      this.page.drawRectangle({ x, y: this.y - h, width: w, height: h, color: SOFT, borderColor: LINE, borderWidth: 0.6 });
      this.text(this.fit(it.label, 8, w - 12), x + 8, this.y - 14, 8, this.font, MUTED);
      this.text(it.value, x + 8, this.y - 34, 17, this.bold);
      if (it.note) this.text(this.fit(it.note, 7.5, w - 12), x + 8, this.y - 46, 7.5, this.font, MUTED);
    });
    this.y -= h + 12;
  }

  legend(items: { label: string; color: RGB }[]) {
    this.ensure(14);
    let x = M;
    for (const it of items) {
      this.page.drawRectangle({ x, y: this.y - 1, width: 8, height: 8, color: it.color });
      const label = this.fit(it.label, 8, 140);
      this.text(label, x + 11, this.y, 8, this.font, MUTED);
      x += 11 + this.font.widthOfTextAtSize(label, 8) + 14;
      if (x > M + this.width - 120) { x = M; this.y -= 12; }
    }
    this.y -= 16;
  }

  /** Line chart, y axis 0–100. Null points break the line. */
  lineChart(dates: string[], series: { name: string; values: (number | null)[]; color: RGB; thick?: boolean }[], h = 150) {
    this.ensure(h + 30);
    const x0 = M + 26;
    const w = this.width - 30;
    const top = this.y;
    const bottom = this.y - h;
    for (const v of [0, 25, 50, 75, 100]) {
      const yy = bottom + (v / 100) * h;
      this.page.drawLine({ start: { x: x0, y: yy }, end: { x: x0 + w, y: yy }, thickness: 0.4, color: LINE });
      this.text(String(v), M, yy - 3, 7, this.font, MUTED);
    }
    const step = dates.length > 1 ? w / (dates.length - 1) : 0;
    const xs = (i: number) => (dates.length > 1 ? x0 + i * step : x0 + w / 2);
    for (const s of series) {
      let prev: { x: number; y: number } | null = null;
      s.values.forEach((v, i) => {
        if (v === null) { prev = null; return; }
        const pt = { x: xs(i), y: bottom + (Math.max(0, Math.min(100, v)) / 100) * h };
        if (prev) this.page.drawLine({ start: prev, end: pt, thickness: s.thick ? 2 : 1.2, color: s.color });
        else if (s.values.filter((x) => x !== null).length === 1) this.page.drawCircle({ x: pt.x, y: pt.y, size: 2, color: s.color });
        prev = pt;
      });
    }
    const ticks = Math.min(6, dates.length);
    for (let k = 0; k < ticks; k++) {
      const i = ticks === 1 ? 0 : Math.round((k * (dates.length - 1)) / (ticks - 1));
      const label = fmtDate(dates[i]).slice(0, 6);
      this.text(label, xs(i) - this.font.widthOfTextAtSize(label, 7) / 2, bottom - 11, 7, this.font, MUTED);
    }
    this.y = top - h - 22;
  }

  /** One horizontal 100% bar per row, split into coloured parts. */
  stackedBars(rows: { label: string; parts: { value: number; color: RGB; ink?: RGB }[] }[]) {
    const labelW = 120;
    const w = this.width - labelW - 40;
    for (const r of rows) {
      this.ensure(18);
      const total = r.parts.reduce((a, p) => a + p.value, 0);
      this.text(this.fit(r.label, 8.5, labelW - 6), M, this.y - 8, 8.5);
      let x = M + labelW;
      for (const p of r.parts) {
        if (!total || !p.value) continue;
        const pw = (p.value / total) * w;
        this.page.drawRectangle({ x, y: this.y - 11, width: pw, height: 11, color: p.color });
        if (pw > 16) this.text(String(p.value), x + 3, this.y - 8.5, 7, this.bold, p.ink || rgb(1, 1, 1));
        x += pw;
      }
      if (!total) this.page.drawRectangle({ x, y: this.y - 11, width: w, height: 11, color: SOFT });
      this.text(String(total), M + labelW + w + 6, this.y - 8.5, 8, this.font, MUTED);
      this.y -= 17;
    }
    this.y -= 6;
  }

  /** Vertical bars, 0–100. */
  barChart(items: { label: string; value: number | null }[], h = 110) {
    this.ensure(h + 34);
    const x0 = M + 26;
    const w = this.width - 30;
    const bottom = this.y - h;
    for (const v of [0, 50, 100]) {
      const yy = bottom + (v / 100) * h;
      this.page.drawLine({ start: { x: x0, y: yy }, end: { x: x0 + w, y: yy }, thickness: 0.4, color: LINE });
      this.text(String(v), M, yy - 3, 7, this.font, MUTED);
    }
    const slot = items.length ? w / items.length : w;
    const bw = Math.min(36, slot * 0.6);
    items.forEach((it, i) => {
      const cx = x0 + slot * i + slot / 2;
      if (it.value !== null) {
        const bh = (Math.max(0, Math.min(100, it.value)) / 100) * h;
        this.page.drawRectangle({ x: cx - bw / 2, y: bottom, width: bw, height: Math.max(1, bh), color: this.accent });
        const t = String(it.value);
        this.text(t, cx - this.bold.widthOfTextAtSize(t, 7.5) / 2, bottom + bh + 3, 7.5, this.bold);
      }
      const label = this.fit(it.label, 7, slot - 4);
      this.text(label, cx - this.font.widthOfTextAtSize(label, 7) / 2, bottom - 11, 7, this.font, MUTED);
    });
    this.y = bottom - 24;
  }

  table(cols: { label: string; w: number; right?: boolean }[], rows: string[][], opts: { size?: number; zebra?: boolean } = {}) {
    const size = opts.size ?? 8.5;
    const rowH = size + 7;
    const drawRow = (cells: string[], f: PDFFont, color: RGB, shade: boolean) => {
      this.ensure(rowH + 2);
      if (shade) this.page.drawRectangle({ x: M, y: this.y - 4, width: this.width, height: rowH, color: SOFT });
      let x = M;
      cells.forEach((c, i) => {
        const cw = cols[i].w * this.width;
        const s = this.fit(c, size, cw - 6, f);
        const tx = cols[i].right ? x + cw - f.widthOfTextAtSize(s, size) - 4 : x + 3;
        this.text(s, tx, this.y, size, f, color);
        x += cw;
      });
      this.y -= rowH;
    };
    const header = () => drawRow(cols.map((c) => c.label), this.bold, MUTED, false);
    header();
    rows.forEach((r, i) => {
      if (this.y - rowH < M + 24) { this.newPage(); header(); }
      drawRow(r, this.font, INK, opts.zebra !== false && i % 2 === 1);
    });
    this.y -= 6;
  }

  async finish(): Promise<Uint8Array> {
    const total = this.pages.length;
    this.pages.forEach((p, i) => {
      const label = ascii(`${this.footer}  |  Page ${i + 1} of ${total}`);
      p.drawText(label, { x: M, y: 22, size: 7.5, font: this.font, color: MUTED });
    });
    return this.pdf.save();
  }
}

// ---------------------------------------------------------------------------
// Programme / batch / trainer report (the "management report")
// ---------------------------------------------------------------------------

export async function overviewPdf(idx: Index, ov: Overview, opts: { heading: string; scope: string; generatedBy: string; includeStudents?: boolean }): Promise<Uint8Array> {
  const org = idx.snap.org;
  const generated = fmtDateTime(new Date().toISOString());
  const doc = await new Doc(LANDSCAPE, org.theme_color, `${org.name} - ${opts.heading} - generated ${generated} by ${opts.generatedBy}`).init(`${org.name} ${opts.heading}`);
  doc.title(org.name, `${opts.heading}${idx.programme ? ` - ${idx.programme.name}` : ''}`, `${opts.scope}  |  Data up to ${fmtDate(ov.today)}  |  Generated ${generated}`);

  const k = ov.kpis;
  doc.tiles([
    { label: 'Students', value: String(k.students), note: `${k.ready} ready, ${k.at_risk} at risk` },
    { label: 'Average readiness', value: n(k.avg_readiness), note: `Change this week: ${signed(k.change_7d)}` },
    { label: 'Attendance (7 days)', value: n(k.attendance_7d, '%') },
    { label: 'Tests (7 days)', value: String(k.tests_7d) },
    { label: 'Students behind', value: String(k.behind) },
    { label: 'Calls (7 days)', value: String(k.calls_7d) },
    { label: 'Trainers flagged', value: String(k.trainers_behind) },
  ]);

  doc.heading('Readiness trend (average score per day)');
  const series = ov.readiness_trend.series.slice(0, 8).map((s, i) => ({ name: s.name, values: s.values, color: SERIES[i % SERIES.length] }));
  const lines = ov.batches.length > 1
    ? [...series, { name: 'All students', values: ov.readiness_trend.overall, color: INK, thick: true }]
    : [{ name: 'Average', values: ov.readiness_trend.overall, color: doc.accent, thick: true }];
  doc.lineChart(ov.readiness_trend.dates, lines);
  doc.legend(lines.map((l) => ({ label: l.name, color: l.color })));

  doc.heading('Readiness bands by batch');
  doc.stackedBars(ov.batches.map((b) => ({
    label: b.name,
    parts: (['ready', 'on_track', 'at_risk', 'not_started'] as Band[]).map((band) => ({ value: b.bands[band], color: BAND_COLOR[band], ink: band === 'on_track' ? INK : undefined })),
  })));
  doc.legend((['ready', 'on_track', 'at_risk', 'not_started'] as Band[]).map((b) => ({ label: BAND_LABELS[b], color: BAND_COLOR[b] })));

  doc.heading('Attendance trend (% present per day)');
  doc.lineChart(ov.attendance_trend.dates, [{ name: 'Attendance', values: ov.attendance_trend.overall, color: doc.accent, thick: true }], 110);

  if (ov.tests.length) {
    doc.heading('Recent tests (average %)');
    doc.barChart(ov.tests.map((t) => ({ label: `${fmtDate(t.date).slice(0, 6)} ${t.title}`, value: t.avg_pct })));
  }

  doc.heading('Batches');
  doc.table(
    [{ label: 'Batch', w: 0.18 }, { label: 'Trainer', w: 0.18 }, { label: 'Students', w: 0.08, right: true }, { label: 'Readiness', w: 0.09, right: true },
      { label: 'Change 7d', w: 0.09, right: true }, { label: 'Attendance 7d', w: 0.1, right: true }, { label: 'Ready', w: 0.07, right: true },
      { label: 'On track', w: 0.07, right: true }, { label: 'At risk', w: 0.07, right: true }, { label: 'Behind', w: 0.07, right: true }],
    ov.batches.map((b) => [b.name, b.trainer_name || 'Not assigned', String(b.students), n(b.avg_readiness), signed(b.change_7d), n(b.attendance_7d, '%'),
      String(b.bands.ready), String(b.bands.on_track), String(b.bands.at_risk), String(b.behind)]),
  );

  if (ov.trainers.length) {
    doc.heading('Trainer scorecard');
    doc.table(
      [{ label: 'Trainer', w: 0.15 }, { label: 'Batches', w: 0.14 }, { label: 'Students', w: 0.07, right: true }, { label: 'Readiness', w: 0.08, right: true },
        { label: 'Att. 7d', w: 0.07, right: true }, { label: 'Classes 7d', w: 0.08, right: true }, { label: 'Calls 7d', w: 0.07, right: true },
        { label: 'Overdue', w: 0.07, right: true }, { label: 'Flags', w: 0.27 }],
      ov.trainers.map((t) => [t.name, t.batches.map((b) => b.name).join(', ') || '-', String(t.students), n(t.avg_readiness), n(t.attendance_7d, '%'),
        String(t.sessions_7d), String(t.calls_7d), String(t.follow_ups_overdue), t.behind.join('; ') || 'On track']),
    );
  }

  doc.heading(`Students who need attention (${ov.behind.length})`);
  if (!ov.behind.length) doc.para('No student is flagged right now.');
  else {
    doc.table(
      [{ label: 'Student', w: 0.17 }, { label: 'Roll no', w: 0.09 }, { label: 'Batch', w: 0.11 }, { label: 'Readiness', w: 0.07, right: true },
        { label: 'Att.', w: 0.06, right: true }, { label: 'Last call', w: 0.1 }, { label: 'Why', w: 0.4 }],
      ov.behind.map((s) => [s.name, s.roll_no, s.batch_name, n(s.readiness), n(s.attendance_pct, '%'), s.last_call_at ? fmtDateTime(s.last_call_at) : 'Never',
        s.behind.map((r) => r.label).join('; ')]),
    );
  }

  if (opts.includeStudents !== false) {
    doc.heading(`All students (${ov.students.length})`);
    doc.table(
      [{ label: 'Student', w: 0.17 }, { label: 'Roll no', w: 0.09 }, { label: 'Batch', w: 0.11 }, { label: 'Attendance', w: 0.08, right: true },
        { label: 'Daily avg', w: 0.08, right: true }, { label: 'Weekly avg', w: 0.08, right: true }, { label: 'Tests', w: 0.06, right: true },
        { label: 'Readiness', w: 0.08, right: true }, { label: 'Band', w: 0.08 }, { label: 'Change', w: 0.07, right: true }, { label: 'Calls', w: 0.06, right: true }],
      ov.students.map((s) => [s.name, s.roll_no, s.batch_name, n(s.attendance_pct, '%'), n(s.daily_avg, '%'), n(s.weekly_avg, '%'), String(s.tests_taken),
        n(s.readiness), BAND_LABELS[s.band], signed(s.change_7d), String(s.calls)]),
      { size: 8 },
    );
  }

  doc.heading('How the readiness score works');
  doc.para(`Readiness (0-100) = ${WEIGHT_KEYS.map((k2) => `${PART_LABELS[k2]} ${idx.weights[k2]}%`).join(', ')}. A part with no data yet is left out and its weight is shared by the others. Bands: Ready ${idx.thresholds.ready}+, On track ${idx.thresholds.on_track}-${idx.thresholds.ready - 1}, At risk below ${idx.thresholds.on_track}.`);
  return doc.finish();
}

// ---------------------------------------------------------------------------
// Student report
// ---------------------------------------------------------------------------

export async function studentPdf(idx: Index, studentId: string, today: string, opts: { staffCopy: boolean; generatedBy: string }): Promise<Uint8Array | null> {
  const m = studentMetrics(idx, studentId, today);
  const member = idx.members.get(studentId);
  if (!m || !member) return null;
  const org = idx.snap.org;
  const generated = fmtDateTime(new Date().toISOString());
  const doc = await new Doc(PORTRAIT, org.theme_color, `${org.name} - student report: ${m.name} - generated ${generated}${opts.staffCopy ? ' - staff copy' : ''}`).init(`${m.name} - student report`);
  doc.title(org.name, `Student report - ${m.name}`, `${m.roll_no ? `Roll no ${m.roll_no}  |  ` : ''}${m.branch ? `${m.branch}  |  ` : ''}Batch ${m.batch_name || '-'}  |  Trainer ${m.trainer_name || '-'}  |  ${fmtDate(today)}`);

  doc.tiles([
    { label: 'Readiness', value: n(m.readiness), note: BAND_LABELS[m.band] },
    { label: 'Change (7 days)', value: signed(m.change_7d) },
    { label: 'Attendance', value: n(m.attendance_pct, '%'), note: `${m.present} present, ${m.absent} absent, ${m.late} late` },
    { label: 'Weekly / mock avg', value: n(m.weekly_avg, '%') },
    { label: 'Daily test avg', value: n(m.daily_avg, '%') },
  ]);

  doc.heading('Readiness over time');
  const tr = studentTrend(idx, studentId, today, 45);
  doc.lineChart(tr.dates, [
    { name: 'Batch average', values: tr.batch_avg, color: LINE },
    { name: m.name, values: tr.values, color: doc.accent, thick: true },
  ], 120);
  doc.legend([{ label: m.name, color: doc.accent }, { label: 'Batch average', color: LINE }]);

  doc.heading('Score breakdown');
  doc.table(
    [{ label: 'Part', w: 0.5 }, { label: 'Weight', w: 0.2, right: true }, { label: 'Score', w: 0.3, right: true }],
    WEIGHT_KEYS.map((k) => [PART_LABELS[k], `${m.parts[k].weight}%`, m.parts[k].value === null ? 'No data yet' : String(m.parts[k].value)]),
    { zebra: false },
  );
  if (m.behind.length) {
    doc.heading('Needs attention');
    m.behind.forEach((r) => doc.para(`- ${r.label}`, 9.5, INK));
  }
  doc.heading('What will raise the score');
  adviceFor(m, idx.thresholds).forEach((a) => doc.para(`- ${a}`, 9.5, INK));

  const scores = (idx.scores.get(studentId) || []).slice().reverse();
  doc.heading(`Tests (${scores.length})`);
  if (!scores.length) doc.para('No test marks yet.');
  else {
    const batchAvg = (testId: string) => {
      const roster = new Set(idx.batchStudents.get(m.batch_id || '') || []);
      const t = idx.tests.get(testId)!;
      const rows = idx.snap.scores.filter((s) => s.test_id === testId && roster.has(s.member_id));
      if (!rows.length || !t) return '-';
      return `${Math.round(rows.reduce((a, s) => a + (s.attempted && s.marks != null ? (Number(s.marks) / t.max_marks) * 100 : 0), 0) / rows.length)}%`;
    };
    doc.table(
      [{ label: 'Date', w: 0.16 }, { label: 'Test', w: 0.36 }, { label: 'Type', w: 0.12 }, { label: 'Marks', w: 0.12, right: true }, { label: '%', w: 0.1, right: true }, { label: 'Batch avg', w: 0.14, right: true }],
      scores.map((s) => {
        const t = idx.tests.get(s.test_id)!;
        const raw = idx.snap.scores.find((x) => x.test_id === s.test_id && x.member_id === studentId);
        return [fmtDate(s.date), s.title, t?.kind || '', s.attempted ? `${raw?.marks}/${t?.max_marks}` : 'Absent', s.attempted ? `${Math.round(s.pct)}%` : '-', batchAvg(s.test_id)];
      }),
    );
  }

  const att = (idx.att.get(studentId) || []).slice().reverse();
  doc.heading(`Attendance (${att.length} sessions)`);
  if (!att.length) doc.para('No attendance recorded yet.');
  else {
    doc.table(
      [{ label: 'Date', w: 0.18 }, { label: 'Topic', w: 0.34 }, { label: 'Status', w: 0.14 }, { label: 'Reason', w: 0.34 }],
      att.map((a) => [fmtDate(a.date), idx.sessions.get(a.session_id)?.topic || '', a.status[0].toUpperCase() + a.status.slice(1), [a.reason_code, a.reason_text].filter(Boolean).join(' - ')]),
    );
  }

  const calls = (idx.calls.get(studentId) || []).filter((c) => opts.staffCopy || c.visible_to_student);
  doc.heading(`Calls (${calls.length})`);
  if (!calls.length) doc.para('No calls recorded.');
  else {
    doc.table(
      [{ label: 'When', w: 0.16 }, { label: 'By', w: 0.16 }, { label: 'Spoke to', w: 0.11 }, { label: 'Outcome', w: 0.13 }, { label: 'Notes', w: 0.44 }],
      calls.map((c) => [fmtDateTime(c.started_at), idx.members.get(c.caller_id)?.name || '', c.spoke_to, c.outcome || 'Notes pending', [c.reason_code, c.notes].filter(Boolean).join(': ')]),
    );
  }

  const notes = (idx.notes.get(studentId) || []).filter((x) => opts.staffCopy || x.visible_to_student);
  doc.heading(`Remarks (${notes.length})`);
  if (!notes.length) doc.para('No remarks yet.');
  else {
    doc.table(
      [{ label: 'Date', w: 0.16 }, { label: 'By', w: 0.16 }, { label: 'Type', w: 0.12 }, { label: 'Remark', w: 0.56 }],
      notes.map((x) => [fmtDate(x.created_at), idx.members.get(x.author_id)?.name || '', x.kind, x.text + (opts.staffCopy && !x.visible_to_student ? ' (internal)' : '')]),
    );
  }

  if (opts.staffCopy) {
    doc.heading('Contact');
    doc.para(`Student: ${member.phone || '-'}  |  ${member.email}`, 9.5, INK);
    if (member.parent1_name || member.parent1_phone) doc.para(`${member.parent1_relation || 'Parent'}: ${member.parent1_name || '-'} ${member.parent1_phone || ''}`, 9.5, INK);
    if (member.parent2_name || member.parent2_phone) doc.para(`${member.parent2_relation || 'Parent'}: ${member.parent2_name || '-'} ${member.parent2_phone || ''}`, 9.5, INK);
  }
  return doc.finish();
}

/** Batch-level test list for the marks screen. */
export const batchTests = testsForBatch;
