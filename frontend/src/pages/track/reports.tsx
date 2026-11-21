import { useEffect, useState } from 'react';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { Button, Card, Field, inputCls, toast } from '@/components/track/ui';
import { tdownload, tget, TrainerCard } from '@/lib/trackApi';

interface ReportDef { file: string; title: string; what: string; heads?: boolean; format: 'PDF' | 'CSV' }

const REPORTS: ReportDef[] = [
  { file: 'programme.pdf', title: 'Management report', what: 'KPIs, readiness and attendance trends, bands per batch, recent tests, trainer scorecard, students who need attention and the full student table.', format: 'PDF' },
  { file: 'students.csv', title: 'All students', what: 'One row per student: attendance, daily and weekly averages, readiness, band, change, calls and reasons.', format: 'CSV' },
  { file: 'behind.csv', title: 'Students who need attention', what: 'Only students with at least one flag, with the reasons.', format: 'CSV' },
  { file: 'attendance.csv', title: 'Attendance register', what: 'Student × class grid: P, A, L, E.', format: 'CSV' },
  { file: 'marks.csv', title: 'Marks register', what: 'Student × test grid with marks (AB = absent).', format: 'CSV' },
  { file: 'calls.csv', title: 'Call log', what: 'Every call: who called, who they spoke to, outcome, minutes, notes and follow-ups.', format: 'CSV' },
  { file: 'trainers.csv', title: 'Trainer scorecard', what: 'Per trainer: classes, attendance, calls, overdue items and flags.', format: 'CSV', heads: true },
];

function ReportCentre() {
  const { me } = useTrack();
  const isHead = me.role !== 'trainer';
  const [batch, setBatch] = useState('');
  const [trainer, setTrainer] = useState('');
  const [days, setDays] = useState('30');
  const [trainers, setTrainers] = useState<TrainerCard[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!isHead) return;
    tget<{ trainers: TrainerCard[] }>('/overview?days=7').then((o) => setTrainers(o.trainers)).catch(() => {});
  }, [isHead]);

  const go = async (file: string) => {
    const qs = new URLSearchParams();
    if (trainer && isHead) qs.set('trainer', trainer);
    else if (batch) qs.set('batch', batch);
    qs.set('days', days);
    setBusy(file);
    try { await tdownload(`/reports/${file}?${qs.toString()}`); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-5">
      <Card title="Scope">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Batch">
            <select className={inputCls} value={batch} onChange={(e) => { setBatch(e.target.value); setTrainer(''); }}>
              <option value="">{isHead ? 'All batches' : 'All my batches'}</option>
              {(me.batches || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          {isHead && (
            <Field label="Or one trainer's batches">
              <select className={inputCls} value={trainer} onChange={(e) => { setTrainer(e.target.value); setBatch(''); }}>
                <option value="">—</option>
                {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Trend period (PDF charts)">
            <select className={inputCls} value={days} onChange={(e) => setDays(e.target.value)}>
              {['14', '30', '60', '90'].map((d) => <option key={d} value={d}>Last {d} days</option>)}
            </select>
          </Field>
        </div>
        <p className="mt-3 text-xs text-muted">Every report uses the same numbers as the dashboard. Each download is recorded in the audit log.</p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {REPORTS.filter((r) => !r.heads || isHead).map((r) => (
          <Card key={r.file}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2"><h3 className="font-semibold text-heading">{r.title}</h3><span className="rounded-md bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-muted">{r.format}</span></div>
                <p className="mt-1 text-sm text-muted">{r.what}</p>
              </div>
              <Button variant={r.format === 'PDF' ? 'primary' : 'secondary'} disabled={busy === r.file} onClick={() => go(r.file)}>{busy === r.file ? '…' : '⇩ Download'}</Button>
            </div>
          </Card>
        ))}
      </div>
      <p className="text-xs text-muted">For one student&apos;s report, open the student and press ⇩ PDF.</p>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <TrackShell title="Reports" roles={['head', 'viewer', 'super', 'trainer']}>
      <ReportCentre />
    </TrackShell>
  );
}
