import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { Button, Card, Empty, ErrorNote, Field, inputCls, Sheet, Skeleton, toast, cx } from '@/components/track/ui';
import { fmtDate, istToday, tdownload, tget, tsend } from '@/lib/trackApi';
import { AttendanceUpload, UploadBoard, useUploadStatus } from '@/components/track/UploadBoard';

type Status = 'present' | 'absent' | 'late' | 'excused';
interface SessionRow { id: string; batch_id: string; batch_name: string; date: string; topic: string; counts: Record<Status, number> | null }
interface Grid {
  session: { id: string; batch_id: string; batch_name: string; date: string; topic: string };
  students: { id: string; name: string; roll_no: string; in_batch: boolean; row: { status: Status; attentiveness: number | null; reason_code: string; reason_text: string } | null }[];
  editable: boolean;
}

const STATUS: { id: Status; label: string; short: string; cls: string }[] = [
  { id: 'present', label: 'Present', short: 'P', cls: 'trk-pill-ready' },
  { id: 'absent', label: 'Absent', short: 'A', cls: 'trk-pill-at_risk' },
  { id: 'late', label: 'Late', short: 'L', cls: 'trk-pill-on_track' },
  { id: 'excused', label: 'Excused', short: 'E', cls: 'trk-pill-not_started' },
];
const REASONS = [['sick', 'Sick'], ['family', 'Family'], ['college_exam', 'College exam'], ['travel', 'Travel'], ['no_reason', 'No reason given'], ['other', 'Other']];

function MarkGrid({ sessionId, onBack }: { sessionId: string; onBack: () => void }) {
  const [g, setG] = useState<Grid | null>(null);
  const [rows, setRows] = useState<Record<string, { status: Status; attentiveness: number | null; reason_code: string; reason_text: string }>>({});
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await tget<Grid>(`/sessions/${sessionId}`);
      setG(r);
      setTopic(r.session.topic);
      const init: typeof rows = {};
      r.students.forEach((s) => { init[s.id] = s.row ? { ...s.row } : { status: 'present', attentiveness: null, reason_code: '', reason_text: '' }; });
      setRows(init);
      setDirty(!r.students.some((s) => s.row));
    } catch (e: any) { setError(e.message); }
  }, [sessionId]);
  useEffect(() => { void load(); }, [load]);

  const set = (id: string, patch: Partial<(typeof rows)[string]>) => { setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } })); setDirty(true); };
  const counts = useMemo(() => {
    const c: Record<Status, number> = { present: 0, absent: 0, late: 0, excused: 0 };
    Object.values(rows).forEach((r) => c[r.status]++);
    return c;
  }, [rows]);

  const save = async () => {
    if (!g) return;
    setBusy(true);
    try {
      if (topic !== g.session.topic) await tsend('PUT', `/sessions/${g.session.id}`, { topic });
      await tsend('PUT', `/sessions/${g.session.id}/attendance`, { rows: Object.entries(rows).map(([member_id, r]) => ({ member_id, ...r })) });
      toast(`Attendance saved: ${counts.present} present, ${counts.absent} absent`);
      setDirty(false);
      void load();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  if (error) return <ErrorNote error={error} />;
  if (!g) return <Skeleton className="h-96" />;
  const ro = !g.editable;

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-sm text-link hover:underline">← All classes</button>
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-heading">{g.session.batch_name} · {fmtDate(g.session.date, true)}</div>
            <div className="mt-1 flex flex-wrap gap-2 text-xs">
              {STATUS.map((s) => <span key={s.id} className={cx('trk-pill rounded-full px-2 py-0.5', s.cls)}>{s.label} {counts[s.id]}</span>)}
            </div>
          </div>
          <div className="w-full max-w-sm">
            <Field label="Topic taught"><input className={inputCls} value={topic} disabled={ro} onChange={(e) => { setTopic(e.target.value); setDirty(true); }} placeholder="e.g. Quant — percentages" /></Field>
          </div>
        </div>
        {ro && <p className="mt-3 rounded-xl bg-paper px-3 py-2 text-sm text-muted">This class is outside the 48-hour edit window. A programme head can change it.</p>}
        {!ro && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => { const n = { ...rows }; Object.keys(n).forEach((k) => { n[k] = { ...n[k], status: 'present', reason_code: '', reason_text: '' }; }); setRows(n); setDirty(true); }}>Mark all present</Button>
            <span className="self-center text-xs text-muted">Tap a letter to change a student. Attentiveness 1–5 is optional.</span>
          </div>
        )}
      </Card>

      <Card pad={false}>
        <ul className="divide-y divide-line">
          {g.students.map((s, i) => {
            const r = rows[s.id];
            if (!r) return null;
            return (
              <li key={s.id} className={cx('grid items-center gap-3 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto_auto]', r.status === 'absent' && 'bg-danger-soft/40')}>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-heading"><span className="mr-2 text-xs tabular-nums text-muted">{i + 1}.</span>{s.name}</div>
                  <div className="text-xs text-muted">{s.roll_no}{!s.in_batch && ' · moved to another batch'}</div>
                </div>
                <div className="flex gap-1" role="radiogroup" aria-label={`Status for ${s.name}`}>
                  {STATUS.map((st) => (
                    <button key={st.id} role="radio" aria-checked={r.status === st.id} aria-label={st.label} disabled={ro}
                      onClick={() => set(s.id, { status: st.id, ...(st.id === 'present' ? { reason_code: '', reason_text: '' } : {}) })}
                      className={cx('h-9 w-9 rounded-xl text-sm font-bold transition', r.status === st.id ? cx('trk-pill', st.cls) : 'border border-line text-muted hover:bg-paper')}>{st.short}</button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex gap-0.5" aria-label={`Attentiveness for ${s.name}`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} disabled={ro || r.status === 'absent'} aria-label={`Attentive ${n} of 5`}
                        onClick={() => set(s.id, { attentiveness: r.attentiveness === n ? null : n })}
                        className={cx('h-7 w-7 rounded-lg text-xs tabular-nums disabled:opacity-30', r.attentiveness !== null && n <= r.attentiveness ? 'trk-accent-bg text-white' : 'border border-line text-muted')}>{n}</button>
                    ))}
                  </div>
                  {r.status !== 'present' && (
                    <select className="rounded-lg border border-line bg-card px-2 py-1 text-xs" value={r.reason_code} disabled={ro} onChange={(e) => set(s.id, { reason_code: e.target.value })} aria-label="Reason">
                      <option value="">Reason…</option>
                      {REASONS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
                    </select>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      {!ro && (
        <div className="sticky bottom-3 z-30 flex justify-end">
          <Button variant="primary" disabled={busy} onClick={save} className="shadow-lg">{busy ? 'Saving…' : dirty ? `Save attendance (${g.students.length})` : 'Saved ✓'}</Button>
        </div>
      )}
    </div>
  );
}

function Sessions() {
  const router = useRouter();
  const { me } = useTrack();
  const sessionId = typeof router.query.session === 'string' ? router.query.session : '';
  const [batch, setBatch] = useState('');
  const [list, setList] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ batch_id: '', date: istToday(), topic: '' });
  const [uploadFor, setUploadFor] = useState<string | null>(null);
  const status = useUploadStatus(14);
  const batches = me.batches || [];
  const canWrite = me.role === 'head' || me.role === 'super';

  const load = useCallback(async () => {
    try { setList((await tget<{ sessions: SessionRow[] }>(`/sessions${batch ? `?batch=${batch}` : ''}`)).sessions); } catch (e: any) { setError(e.message); }
  }, [batch]);
  useEffect(() => { if (!sessionId) void load(); }, [load, sessionId]);

  const create = async () => {
    try {
      const r = await tsend<{ id: string }>('POST', '/sessions', { ...form, batch_id: form.batch_id || batches[0]?.id });
      setNewOpen(false);
      void router.push(`/track/attendance?session=${r.id}`);
    } catch (e: any) { toast(e.message, 'err'); }
  };
  const remove = async (s: SessionRow) => {
    if (!confirm(`Delete the ${fmtDate(s.date)} class for ${s.batch_name}? Its attendance is removed too.`)) return;
    try { await tsend('DELETE', `/sessions/${s.id}`); toast('Class deleted'); void load(); } catch (e: any) { toast(e.message, 'err'); }
  };

  if (sessionId) return <MarkGrid sessionId={sessionId} onBack={() => router.push('/track/attendance')} />;

  return (
    <div className="space-y-4">
      <AttendanceUpload open={uploadFor !== null} initialDate={uploadFor || undefined} onClose={() => setUploadFor(null)} onDone={() => { void status.reload(); void load(); }} />
      <UploadBoard data={status.data} error={status.error} reload={status.reload} onUpload={(d) => setUploadFor(d)} canWrite={canWrite} />
      <h2 className="pt-2 text-[15px] font-semibold text-heading">Classes uploaded</h2>
      <Sheet open={newOpen} onClose={() => setNewOpen(false)} title="New class"
        footer={<><Button variant="ghost" onClick={() => setNewOpen(false)}>Cancel</Button><Button variant="primary" onClick={create}>Create and mark</Button></>}>
        <div className="space-y-3">
          <Field label="Batch">
            <select className={inputCls} value={form.batch_id || batches[0]?.id || ''} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Topic (optional)"><input className={inputCls} value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} /></Field>
        </div>
      </Sheet>

      <div className="flex flex-wrap items-center gap-2">
        {batches.length > 1 && (
          <select className="rounded-xl border border-line bg-card px-3 py-2 text-sm" value={batch} onChange={(e) => setBatch(e.target.value)} aria-label="Batch">
            <option value="">All batches</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => tdownload(`/reports/attendance.csv${batch ? `?batch=${batch}` : ''}`).catch((e) => toast(e.message, 'err'))}>⇩ Register (CSV)</Button>
          {canWrite && batches.length > 0 && <Button onClick={() => setNewOpen(true)}>+ Mark one class by hand</Button>}
          {canWrite && <Button variant="primary" onClick={() => setUploadFor(istToday())}>⇧ Upload attendance (CSV)</Button>}
        </div>
      </div>

      {error && <ErrorNote error={error} onRetry={load} />}
      {!list && !error && <Skeleton className="h-80" />}
      {list && list.length === 0 && <Empty title="No attendance uploaded yet">Upload the attendance CSV to see each class here.</Empty>}
      {list && list.length > 0 && (
        <Card pad={false}>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">Date</th><th className="px-3 font-medium">Batch</th><th className="px-3 font-medium">Topic</th><th className="px-3 font-medium">Present</th><th className="px-3 font-medium">Absent</th><th className="px-3" /></tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const c = s.counts;
                const total = c ? c.present + c.absent + c.late + c.excused : 0;
                return (
                  <tr key={s.id} className="border-b border-line last:border-0 hover:bg-paper">
                    <td className="px-5 py-2.5 font-medium text-heading">{fmtDate(s.date, true)}</td>
                    <td className="px-3">{s.batch_name}</td>
                    <td className="px-3 text-muted">{s.topic || '—'}</td>
                    <td className="px-3 tabular-nums">{c ? `${c.present + c.late}/${total}` : <span className="text-danger">Not marked</span>}</td>
                    <td className="px-3 tabular-nums">{c ? (c.absent ? <span className="text-danger">{c.absent}</span> : 0) : '—'}</td>
                    <td className="whitespace-nowrap px-3 text-right">
                      <Link href={`/track/attendance?session=${s.id}`} className="text-link hover:underline">{c ? 'View' : 'Mark'}</Link>
                      {canWrite && <button className="ml-3 text-xs text-muted hover:text-danger" onClick={() => remove(s)}>Delete</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export default function AttendancePage() {
  return (
    <TrackShell title="Attendance" roles={['head', 'viewer', 'super']}>
      <Sessions />
    </TrackShell>
  );
}
