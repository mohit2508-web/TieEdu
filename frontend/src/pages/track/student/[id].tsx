import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { useCallFlow, outcomeLabel, reasonLabel, CallTarget } from '@/components/track/CallFlow';
import { Gauge, LineChart, Legend } from '@/components/track/charts';
import { BandPill, Button, Card, Delta, ErrorNote, ReasonChips, Skeleton, Tabs, pct, toast, cx } from '@/components/track/ui';
import { NoteSheet } from '@/components/track/NoteSheet';
import { PART_KEYS, PART_LABEL, StudentRow, fmtDate, fmtDateTime, tdownload, tget, tsend } from '@/lib/trackApi';

interface Detail {
  member: {
    id: string; name: string; email: string; phone: string; roll_no: string; branch: string; section: string; year: string;
    parent1_name: string; parent1_relation: string; parent1_phone: string; parent2_name: string; parent2_relation: string; parent2_phone: string;
    activated_at: string | null; invite_sent_at: string | null;
  };
  metrics: StudentRow;
  trend: { dates: string[]; values: (number | null)[]; batch_avg: (number | null)[] };
  attendance: { date: string; status: string; attentiveness: number | null; reason_code: string; reason_text: string; topic: string }[];
  tests: { test_id: string; title: string; kind: string; date: string; marks: number | null; max_marks: number; pct: number; attempted: boolean; batch_avg: number | null }[];
  calls: { id: string; started_at: string; caller_name: string; spoke_to: string; outcome: string; duration_min: number | null; reason_code: string; notes: string; follow_up_on: string | null; follow_up_done_at: string | null; visible_to_student: boolean; status: string; student_id: string }[];
  notes: { id: string; created_at: string; author_name: string; kind: string; text: string; visible_to_student: boolean }[];
  history: { batch: string; from_at: string; to_at: string | null }[];
}

const STATUS_STYLE: Record<string, string> = {
  present: 'trk-pill trk-pill-ready', late: 'trk-pill trk-pill-on_track', absent: 'trk-pill trk-pill-at_risk', excused: 'trk-pill trk-pill-not_started',
};

function StudentDetail() {
  const router = useRouter();
  const { me } = useTrack();
  const id = String(router.query.id || '');
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'timeline' | 'tests' | 'attendance' | 'calls' | 'remarks'>('timeline');
  const [noteOpen, setNoteOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try { setD(await tget<Detail>(`/students/${id}`)); } catch (e: any) { setError(e.message); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  const calls = useCallFlow(load);

  const timeline = useMemo(() => {
    if (!d) return [];
    const items: { at: string; kind: string; title: string; body?: string; tone?: string }[] = [];
    d.attendance.forEach((a) => items.push({ at: `${a.date}T09:00:00`, kind: 'Attendance', title: `${a.status[0].toUpperCase()}${a.status.slice(1)}${a.topic ? ` · ${a.topic}` : ''}`, body: [a.reason_code, a.reason_text].filter(Boolean).join(' — '), tone: a.status === 'absent' ? 'bad' : undefined }));
    d.tests.forEach((t) => items.push({ at: `${t.date}T12:00:00`, kind: 'Test', title: `${t.title}: ${t.attempted ? `${t.marks}/${t.max_marks} (${t.pct}%)` : 'Absent'}`, body: t.batch_avg !== null ? `Batch average ${t.batch_avg}%` : undefined, tone: !t.attempted || t.pct < 40 ? 'bad' : undefined }));
    d.calls.forEach((c) => items.push({ at: c.started_at, kind: 'Call', title: `${c.caller_name} called ${c.spoke_to} · ${outcomeLabel(c.outcome)}${c.duration_min ? ` · ${c.duration_min} min` : ''}`, body: [reasonLabel(c.reason_code), c.notes].filter(Boolean).join(': ') }));
    d.notes.forEach((n) => items.push({ at: n.created_at, kind: 'Remark', title: `${n.author_name} · ${n.kind}${n.visible_to_student ? '' : ' · internal'}`, body: n.text }));
    return items.sort((a, b) => (a.at < b.at ? 1 : -1));
  }, [d]);

  if (error) return <ErrorNote error={error} onRetry={load} />;
  if (!d) return <Skeleton className="h-96" />;
  const m = d.metrics;
  const mem = d.member;
  const readOnly = me.role === 'viewer';
  const targets: CallTarget[] = [
    { target: 'student', label: `Student · ${mem.name}`, phone: mem.phone },
    { target: 'parent1', label: `${mem.parent1_relation || 'Parent'}${mem.parent1_name ? ` · ${mem.parent1_name}` : ''}`, phone: mem.parent1_phone },
    { target: 'parent2', label: `${mem.parent2_relation || 'Parent'}${mem.parent2_name ? ` · ${mem.parent2_name}` : ''}`, phone: mem.parent2_phone },
  ].filter((t) => t.target === 'student' || t.phone) as CallTarget[];

  const delNote = async (noteId: string) => {
    if (!confirm('Delete this remark?')) return;
    try { await tsend('DELETE', `/notes/${noteId}`); toast('Remark deleted'); void load(); } catch (e: any) { toast(e.message, 'err'); }
  };

  return (
    <div className="space-y-5">
      {calls.ui}
      <NoteSheet student={noteOpen ? { id: mem.id, name: mem.name } : null} onClose={() => setNoteOpen(false)} onSaved={load} />
      <Link href="/track/students" className="text-sm text-link hover:underline">← All students</Link>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-heading">{mem.name}</h2>
              <div className="mt-0.5 text-sm text-muted">{[mem.roll_no && `Roll ${mem.roll_no}`, mem.branch, mem.section && `Section ${mem.section}`, mem.year].filter(Boolean).join(' · ')}</div>
              <div className="mt-1 text-sm text-muted"><b className="text-heading">{m.batch_name || 'No batch'}</b> · Trainer {m.trainer_name || '—'}</div>
              <div className="mt-3 grid gap-1 text-sm">
                <div><span className="text-muted">Email</span> {mem.email}</div>
                <div><span className="text-muted">Phone</span> {mem.phone || '—'}</div>
                {(mem.parent1_name || mem.parent1_phone) && <div><span className="text-muted">{mem.parent1_relation || 'Parent'}</span> {mem.parent1_name} {mem.parent1_phone}</div>}
                {(mem.parent2_name || mem.parent2_phone) && <div><span className="text-muted">{mem.parent2_relation || 'Parent'}</span> {mem.parent2_name} {mem.parent2_phone}</div>}
                <div className="text-xs text-muted">{mem.activated_at ? `Signed in first on ${fmtDate(mem.activated_at, true)}` : mem.invite_sent_at ? 'Invited, has not signed in yet' : 'Login not sent yet'}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!readOnly && <Button variant="primary" onClick={() => calls.start({ id: mem.id, name: mem.name, targets })}>☏ Call</Button>}
              {!readOnly && <Button onClick={() => setNoteOpen(true)}>Add remark</Button>}
              <Button onClick={() => tdownload(`/reports/student.pdf?id=${mem.id}`).catch((e) => toast(e.message, 'err'))}>⇩ PDF</Button>
            </div>
          </div>
          {m.behind.length > 0 && <div className="mt-4 rounded-xl bg-danger-soft p-3"><div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-danger">Needs attention</div><ReasonChips reasons={m.behind} max={8} /></div>}
        </Card>

        <Card title="Readiness">
          <div className="flex flex-col items-center">
            <Gauge score={m.readiness} band={m.band} />
            <div className="mt-1 flex items-center gap-2"><BandPill band={m.band} /> <span className="text-sm text-muted">This week <Delta value={m.change_7d} /></span></div>
          </div>
          <div className="mt-4 space-y-2">
            {PART_KEYS.map((k) => (
              <div key={k}>
                <div className="flex justify-between text-xs"><span className="text-body">{PART_LABEL[k]} <span className="text-muted">({m.parts[k].weight}%)</span></span><span className="font-semibold tabular-nums text-heading">{m.parts[k].value ?? '—'}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-paper"><div className="trk-accent-bg h-1.5 rounded-full" style={{ width: `${m.parts[k].value ?? 0}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ['Attendance', pct(m.attendance_pct), `${m.present} present · ${m.absent} absent · ${m.late} late`],
          ['Last 14 days', pct(m.attendance_14d), ''],
          ['Daily tests', pct(m.daily_avg), ''],
          ['Weekly / mock', pct(m.weekly_avg), `${m.tests_taken} tests taken`],
          ['Calls', String(m.calls), m.last_call_at ? `Last ${fmtDate(m.last_call_at)}` : 'Never called'],
        ].map(([l, v, n]) => (
          <div key={l} className="rounded-2xl border border-line bg-card p-4"><div className="text-xs uppercase tracking-wide text-muted">{l}</div><div className="mt-1 text-2xl font-bold tabular-nums text-heading">{v}</div>{n && <div className="mt-1 text-xs text-muted">{n}</div>}</div>
        ))}
      </div>

      <Card title="Readiness over time">
        <LineChart dates={d.trend.dates} height={220} series={[
          { id: 'b', name: 'Batch average', values: d.trend.batch_avg, color: 'var(--viz-axis)', muted: true },
          { id: 's', name: mem.name, values: d.trend.values, color: 'var(--trk-accent)', emphasis: true },
        ]} />
        <Legend items={[{ label: mem.name, color: 'var(--trk-accent)' }, { label: 'Batch average', color: 'var(--viz-axis)', dashed: true }]} />
      </Card>

      <Tabs value={tab} onChange={setTab} items={[
        { id: 'timeline', label: 'Timeline', count: timeline.length },
        { id: 'tests', label: 'Tests', count: d.tests.length },
        { id: 'attendance', label: 'Attendance', count: d.attendance.length },
        { id: 'calls', label: 'Calls', count: d.calls.length },
        { id: 'remarks', label: 'Remarks', count: d.notes.length },
      ]} />

      <Card pad={false}>
        {tab === 'timeline' && (
          <ol className="divide-y divide-line">
            {timeline.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted">Nothing recorded yet.</li>}
            {timeline.map((it, i) => (
              <li key={i} className="flex gap-4 px-5 py-3">
                <div className="w-24 shrink-0 text-xs text-muted">{fmtDate(it.at)}</div>
                <div className="min-w-0">
                  <div className={cx('text-sm', it.tone === 'bad' ? 'text-danger' : 'text-heading')}><span className="mr-2 rounded bg-paper px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted">{it.kind}</span>{it.title}</div>
                  {it.body && <div className="mt-0.5 whitespace-pre-wrap text-sm text-muted">{it.body}</div>}
                </div>
              </li>
            ))}
          </ol>
        )}
        {tab === 'tests' && (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">Date</th><th className="px-3 font-medium">Test</th><th className="px-3 font-medium">Type</th><th className="px-3 text-right font-medium">Marks</th><th className="px-3 text-right font-medium">%</th><th className="px-3 text-right font-medium">Batch avg</th></tr></thead>
            <tbody>{d.tests.map((t) => (
              <tr key={t.test_id} className="border-b border-line last:border-0"><td className="px-5 py-2.5">{fmtDate(t.date)}</td><td className="px-3">{t.title}</td><td className="px-3 capitalize">{t.kind}</td>
                <td className="px-3 text-right tabular-nums">{t.attempted ? `${t.marks}/${t.max_marks}` : <span className="text-danger">Absent</span>}</td>
                <td className={cx('px-3 text-right font-semibold tabular-nums', t.attempted && t.pct < 40 && 'text-danger')}>{t.attempted ? `${t.pct}%` : '—'}</td>
                <td className="px-3 text-right tabular-nums text-muted">{pct(t.batch_avg)}</td></tr>
            ))}</tbody>
          </table>
        )}
        {tab === 'attendance' && (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">Date</th><th className="px-3 font-medium">Topic</th><th className="px-3 font-medium">Status</th><th className="px-3 font-medium">Attentive</th><th className="px-3 font-medium">Reason</th></tr></thead>
            <tbody>{d.attendance.map((a, i) => (
              <tr key={i} className="border-b border-line last:border-0"><td className="px-5 py-2.5">{fmtDate(a.date)}</td><td className="px-3">{a.topic || '—'}</td>
                <td className="px-3"><span className={cx('rounded-full px-2 py-0.5 text-xs capitalize', STATUS_STYLE[a.status])}>{a.status}</span></td>
                <td className="px-3 tabular-nums">{a.attentiveness ? `${a.attentiveness}/5` : '—'}</td><td className="px-3 text-muted">{[a.reason_code, a.reason_text].filter(Boolean).join(' — ') || '—'}</td></tr>
            ))}</tbody>
          </table>
        )}
        {tab === 'calls' && (
          <ul className="divide-y divide-line">
            {d.calls.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted">No calls yet.</li>}
            {d.calls.map((c) => (
              <li key={c.id} className="px-5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-medium text-heading">{fmtDateTime(c.started_at)} · {c.caller_name} → {c.spoke_to}</div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className={cx('rounded-full px-2 py-0.5', c.status === 'pending_notes' ? 'trk-pill trk-pill-on_track' : 'trk-pill trk-pill-not_started')}>{outcomeLabel(c.outcome)}</span>
                    {c.duration_min ? <span className="text-muted">{c.duration_min} min</span> : null}
                    {!c.visible_to_student && <span className="text-muted">Internal</span>}
                    {!readOnly && <button className="text-link hover:underline" onClick={() => calls.openNotes(c, mem.name)}>{c.status === 'pending_notes' ? 'Add notes' : 'Edit'}</button>}
                  </div>
                </div>
                {(c.reason_code || c.notes) && <div className="mt-1 whitespace-pre-wrap text-sm text-body">{reasonLabel(c.reason_code)}{c.notes ? `: ${c.notes}` : ''}</div>}
                {c.follow_up_on && <div className="mt-1 text-xs text-muted">Follow-up {fmtDate(c.follow_up_on)}{c.follow_up_done_at ? ' · done' : ''}</div>}
              </li>
            ))}
          </ul>
        )}
        {tab === 'remarks' && (
          <ul className="divide-y divide-line">
            {d.notes.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted">No remarks yet.</li>}
            {d.notes.map((n) => (
              <li key={n.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span>{fmtDateTime(n.created_at)} · {n.author_name} · <span className="capitalize">{n.kind}</span> · {n.visible_to_student ? 'Student can see' : 'Internal'}</span>
                  {!readOnly && <button className="text-danger hover:underline" onClick={() => delNote(n.id)}>Delete</button>}
                </div>
                <div className="mt-1 whitespace-pre-wrap text-sm text-heading">{n.text}</div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {d.history.length > 1 && (
        <p className="text-xs text-muted">Batch history: {d.history.map((h) => `${h.batch} (from ${fmtDate(h.from_at)}${h.to_at ? ` to ${fmtDate(h.to_at)}` : ''})`).join(' · ')}</p>
      )}
    </div>
  );
}

export default function StudentPage() {
  return (
    <TrackShell title="Student" roles={['head', 'viewer', 'super', 'trainer']}>
      <StudentDetail />
    </TrackShell>
  );
}
