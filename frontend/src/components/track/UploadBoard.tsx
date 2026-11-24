import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Card, ErrorNote, Field, inputCls, Sheet, Skeleton, toast, cx } from './ui';
import { fmtDate, istToday, tget, tsend, StudentRow } from '@/lib/trackApi';

/**
 * Attendance and marks are uploaded by the programme head (CSV). This file has
 * the upload sheet, the day-by-day board ("uploaded / still to upload") and the
 * small "today" card for the head's dashboard.
 */

type CellStatus = 'done' | 'partial' | 'missing' | 'none';
interface Cell { status: CellStatus; marked: number; students: number; session_id: string | null }
interface Day { date: string; off: boolean; no_class: boolean; pending: number; cells: Record<string, Cell> }
export interface UploadStatus {
  today: string;
  batches: { id: string; name: string; students: number }[];
  days: Day[];
  marks_pending: { id: string; title: string; kind: string; date: string; batch_name: string; entered: number; eligible: number }[];
  today_pending: number;
}
interface Preview {
  layout: 'day' | 'long' | 'register' | null;
  matched: number;
  groups: { batch_name: string; date: string; rows: number; present: number; absent: number; not_in_file: number; replaces: boolean }[];
  errors: { line: number; message: string }[];
  warnings: { line: number; message: string }[];
}

export function useUploadStatus(days = 14) {
  const [data, setData] = useState<UploadStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setData(await tget<UploadStatus>(`/attendance/status?days=${days}`)); setError(null); } catch (e: any) { setError(e.message); }
  }, [days]);
  useEffect(() => { void load(); }, [load]);
  return { data, error, reload: load };
}

const weekday = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });

const download = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Upload sheet: pick a date (used when the file has no date column), choose the file, check, save. */
export function AttendanceUpload({ open, onClose, onDone, initialDate }: { open: boolean; onClose: () => void; onDone: () => void; initialDate?: string }) {
  const [date, setDate] = useState(initialDate || istToday());
  const [topic, setTopic] = useState('');
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setDate(initialDate || istToday()); setCsv(''); setFileName(''); setPreview(null); setTopic(''); } }, [open, initialDate]);

  const check = async (text: string, d: string) => {
    if (!text.trim()) return;
    setBusy(true);
    try { setPreview(await tsend<Preview>('POST', '/attendance/upload', { csv: text, date: d })); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 4 * 1024 * 1024) { toast('The file is too large (4 MB at most).', 'err'); return; }
    const text = await f.text();
    setCsv(text); setFileName(f.name);
    void check(text, date);
  };
  const save = async () => {
    setBusy(true);
    try {
      const r = await tsend<{ saved: number; skipped: number; groups: number }>('POST', '/attendance/upload', { csv, date, topic, commit: true, skip_errors: true });
      toast(`Attendance saved: ${r.saved} rows for ${r.groups} class${r.groups === 1 ? '' : 'es'}${r.skipped ? `, ${r.skipped} skipped` : ''}`);
      onDone(); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  const sheetFor = async () => {
    try {
      const { students } = await tget<{ students: StudentRow[] }>('/students');
      const rows = students.filter((s) => s.batch_id).sort((a, b) => a.batch_name.localeCompare(b.batch_name) || a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true }));
      download(`attendance-${date}.csv`, 'roll_no,name,batch,status,reason\r\n' + rows.map((s) => [s.roll_no, s.name, s.batch_name, '', ''].map(csvCell).join(',')).join('\r\n') + '\r\n');
    } catch (e: any) { toast(e.message, 'err'); }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Upload attendance" wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy || !preview || !preview.matched} onClick={save}>{busy ? 'Please wait…' : preview?.matched ? `Save ${preview.matched} rows` : 'Save'}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date of the class" hint="Used when the file has no date column.">
            <input type="date" className={inputCls} value={date} max={istToday()} onChange={(e) => { setDate(e.target.value); if (csv) void check(csv, e.target.value); }} />
          </Field>
          <Field label="Topic taught (optional)"><input className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Quant — percentages" /></Field>
        </div>
        <div className="rounded-2xl border border-dashed border-line bg-paper p-4">
          <label className="block cursor-pointer text-sm">
            <span className="font-semibold text-heading">{fileName || 'Choose the attendance file (CSV)'}</span>
            <input type="file" accept=".csv,.txt,text/csv" className="mt-2 block w-full text-xs" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <p className="mt-2 text-xs text-muted">
            Any of these work: <b>roll_no, status</b> for one day · <b>roll_no, date, status</b> for many days · or a register with <b>one column per date</b>.
            Status can be P, A, L (late) or E (leave / on duty). Email works instead of roll number. Excel: File → Save as → CSV.
          </p>
          <button type="button" onClick={sheetFor} className="mt-2 text-xs font-semibold text-link hover:underline">⇩ Download a blank sheet with every student</button>
        </div>

        {preview && (
          <div className="space-y-3">
            <div className="text-sm text-heading"><b>{preview.matched}</b> rows match a student{preview.errors.length ? <>, <span className="text-danger">{preview.errors.length} rows have a problem</span> and will be skipped</> : ''}.</div>
            {preview.groups.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-3 py-2 font-medium">Date</th><th className="px-3 font-medium">Batch</th><th className="px-3 font-medium">Present</th><th className="px-3 font-medium">Absent</th><th className="px-3 font-medium">Not in file</th><th className="px-3" /></tr></thead>
                  <tbody>
                    {preview.groups.slice(0, 60).map((g) => (
                      <tr key={`${g.batch_name}${g.date}`} className="border-b border-line last:border-0">
                        <td className="px-3 py-2 font-medium text-heading">{fmtDate(g.date, true)}</td>
                        <td className="px-3">{g.batch_name}</td>
                        <td className="px-3 tabular-nums">{g.present}</td>
                        <td className={cx('px-3 tabular-nums', g.absent > 0 && 'text-danger')}>{g.absent}</td>
                        <td className={cx('px-3 tabular-nums', g.not_in_file > 0 && 'text-danger')}>{g.not_in_file}</td>
                        <td className="px-3 text-xs text-muted">{g.replaces ? 'Updates what was uploaded' : 'New'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {preview.errors.length > 0 && (
              <ul className="max-h-40 overflow-y-auto rounded-xl bg-danger-soft/60 px-3 py-2 text-xs text-danger">
                {preview.errors.slice(0, 50).map((e, i) => <li key={i}>Row {e.line}: {e.message}</li>)}
              </ul>
            )}
            {preview.warnings.length > 0 && (
              <ul className="max-h-32 overflow-y-auto rounded-xl bg-paper px-3 py-2 text-xs text-muted">
                {preview.warnings.slice(0, 30).map((w, i) => <li key={i}>{w.line ? `Row ${w.line}: ` : ''}{w.message}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

const CELL: Record<CellStatus, { label: string; cls: string }> = {
  done: { label: 'Uploaded', cls: 'trk-pill trk-pill-ready' },
  partial: { label: 'Part', cls: 'trk-pill trk-pill-on_track' },
  missing: { label: 'Pending', cls: 'trk-pill trk-pill-at_risk' },
  none: { label: '—', cls: 'text-muted' },
};

/** Day-by-day board for the attendance page. */
export function UploadBoard({ data, error, reload, onUpload, canWrite }: { data: UploadStatus | null; error: string | null; reload: () => void; onUpload: (date: string) => void; canWrite: boolean }) {
  const toggleNoClass = async (d: Day) => {
    try { await tsend('POST', '/attendance/no-class', { date: d.date, no_class: !d.no_class }); reload(); } catch (e: any) { toast(e.message, 'err'); }
  };
  if (error) return <ErrorNote error={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-64" />;
  const t = data.days.find((d) => d.date === data.today);
  const pendingDays = data.days.filter((d) => d.date !== data.today && !d.off && !d.no_class && d.pending > 0).length;
  // Today: batches with nothing uploaded vs batches uploaded with a few students left unmarked.
  const live = !!t && !t.off && !t.no_class;
  const notUploaded = live ? data.batches.filter((b) => t!.cells[b.id]?.status === 'missing') : [];
  const partly = live ? data.batches.filter((b) => t!.cells[b.id]?.status === 'partial') : [];
  const leftOver = partly.map((b) => `${b.name}: ${t!.cells[b.id].students - t!.cells[b.id].marked}`).join(' · ');

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={cx('rounded-2xl border p-4', notUploaded.length ? 'border-danger/40 bg-danger-soft/40' : partly.length ? 'border-warning/40 bg-warning-soft' : 'border-line bg-card')}>
          <div className="text-xs font-medium uppercase tracking-wide text-muted">Today · {fmtDate(data.today)}</div>
          <div className="mt-1 text-lg font-semibold text-heading">
            {!t ? 'Outside the programme dates'
              : t.off ? 'Sunday, no class'
              : t.no_class ? 'Marked as no class'
              : notUploaded.length ? `${notUploaded.length} batch${notUploaded.length > 1 ? 'es' : ''} still to upload`
              : partly.length ? 'Uploaded, a few students unmarked'
              : 'All uploaded ✓'}
          </div>
          {partly.length > 0 && <div className="mt-1 text-xs text-muted">Students without attendance: {leftOver}. Open the batch&apos;s cell below to mark them.</div>}
          {canWrite && notUploaded.length > 0 && <Button variant="primary" size="sm" className="mt-2" onClick={() => onUpload(data.today)}>Upload today&apos;s attendance</Button>}
        </div>
        <div className={cx('rounded-2xl border p-4', pendingDays ? 'border-danger/40 bg-danger-soft/30' : 'border-line bg-card')}>
          <div className="text-xs font-medium uppercase tracking-wide text-muted">Earlier days</div>
          <div className="mt-1 text-lg font-semibold text-heading">{pendingDays ? `${pendingDays} day${pendingDays > 1 ? 's' : ''} not fully uploaded` : 'Nothing pending'}</div>
          <div className="mt-1 text-xs text-muted">Last {data.days.length} days</div>
        </div>
        <div className={cx('rounded-2xl border p-4', data.marks_pending.length ? 'border-danger/40 bg-danger-soft/30' : 'border-line bg-card')}>
          <div className="text-xs font-medium uppercase tracking-wide text-muted">Marks</div>
          <div className="mt-1 text-lg font-semibold text-heading">{data.marks_pending.length ? `${data.marks_pending.length} test${data.marks_pending.length > 1 ? 's' : ''} waiting for marks` : 'All marks uploaded'}</div>
          {data.marks_pending.slice(0, 3).map((m) => (
            <div key={m.id} className="mt-1 text-xs text-muted">
              {m.title} ({m.batch_name}): {m.entered ? `${m.eligible - m.entered} of ${m.eligible} students left` : 'no marks yet'}
            </div>
          ))}
          <Link href="/track/tests" className="mt-1 inline-block text-xs font-semibold text-link hover:underline">Tests & marks →</Link>
        </div>
      </div>

      <Card pad={false} title="Day by day">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-2.5 font-medium">Day</th>
                {data.batches.map((b) => <th key={b.id} className="whitespace-nowrap px-3 font-medium">{b.name}</th>)}
                <th className="px-3" />
              </tr>
            </thead>
            <tbody>
              {data.days.map((d) => (
                <tr key={d.date} className={cx('border-b border-line last:border-0', (d.off || d.no_class) && 'bg-paper/60')}>
                  <td className="whitespace-nowrap px-5 py-2.5 font-medium text-heading">{weekday(d.date)} {fmtDate(d.date)}{d.date === data.today && <span className="ml-1.5 text-xs font-normal text-muted">today</span>}</td>
                  {d.off || d.no_class ? (
                    <td colSpan={data.batches.length} className="px-3 text-xs text-muted">{d.off ? 'Sunday' : 'No class (holiday or exam)'}</td>
                  ) : data.batches.map((b) => {
                    const c = d.cells[b.id];
                    if (!c) return <td key={b.id} className="px-3">—</td>;
                    const label = c.status === 'partial' ? `${c.marked}/${c.students}` : CELL[c.status].label;
                    return (
                      <td key={b.id} className="px-3">
                        {c.session_id && c.status !== 'missing'
                          ? <Link href={`/track/attendance?session=${c.session_id}`} className={cx('rounded-full px-2 py-0.5 text-xs', CELL[c.status].cls)}>{label}</Link>
                          : <span className={cx('rounded-full px-2 py-0.5 text-xs', CELL[c.status].cls)}>{label}</span>}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-3 text-right">
                    {canWrite && !d.off && !d.no_class && d.pending > 0 && <button className="text-xs font-semibold text-link hover:underline" onClick={() => onUpload(d.date)}>Upload</button>}
                    {canWrite && !d.off && (d.no_class || d.pending > 0) && <button className="ml-3 text-xs text-muted hover:text-heading" onClick={() => toggleNoClass(d)}>{d.no_class ? 'Undo no class' : 'No class'}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/** The programme head's dashboard: what still has to be uploaded today. */
export function TodayUploads() {
  const { data, error } = useUploadStatus(14);
  if (error || !data) return null;
  const t = data.days.find((d) => d.date === data.today);
  const pendingDays = data.days.filter((d) => d.date !== data.today && !d.off && !d.no_class && d.pending > 0).length;
  const live = !!t && !t.off && !t.no_class;
  const missingBatches = live ? data.batches.filter((b) => t!.cells[b.id]?.status === 'missing') : [];
  const partBatches = live ? data.batches.filter((b) => t!.cells[b.id]?.status === 'partial') : [];
  const allGood = !missingBatches.length && !partBatches.length && !pendingDays && !data.marks_pending.length;
  return (
    <div className={cx('rounded-2xl border p-4 sm:flex sm:items-center sm:justify-between sm:gap-4', allGood ? 'border-line bg-card' : 'border-danger/40 bg-danger-soft/40')}>
      <div className="min-w-0">
        <div className="text-xs font-medium uppercase tracking-wide text-muted">Uploads · {fmtDate(data.today)}</div>
        <div className="mt-1 text-base font-semibold text-heading">
          {!t ? 'Outside the programme dates' : t.off ? 'Sunday, no class today' : t.no_class ? 'Today is marked as no class' : missingBatches.length ? `Today's attendance still to upload: ${missingBatches.map((b) => b.name).join(', ')}`
            : partBatches.length ? `Uploaded; students left unmarked in ${partBatches.map((b) => `${b.name} (${t.cells[b.id].students - t.cells[b.id].marked})`).join(', ')}`
            : "Today's attendance is uploaded ✓"}
        </div>
        <div className="mt-0.5 text-sm text-muted">
          {pendingDays ? `${pendingDays} earlier day${pendingDays > 1 ? 's' : ''} not fully uploaded. ` : ''}
          {data.marks_pending.length ? `${data.marks_pending.length} test${data.marks_pending.length > 1 ? 's' : ''} waiting for marks.` : 'All marks are in.'}
        </div>
      </div>
      <div className="mt-3 flex shrink-0 gap-2 sm:mt-0">
        <Link href="/track/attendance"><Button variant={missingBatches.length || pendingDays ? 'primary' : 'secondary'} size="sm">Attendance</Button></Link>
        <Link href="/track/tests"><Button size="sm">Marks</Button></Link>
      </div>
    </div>
  );
}
