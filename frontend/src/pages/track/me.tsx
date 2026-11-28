import { useCallback, useEffect, useState } from 'react';
import { TrackShell } from '@/components/track/TrackShell';
import { Gauge, LineChart, Legend } from '@/components/track/charts';
import { outcomeLabel, reasonLabel } from '@/components/track/CallFlow';
import { BandPill, Button, Card, Delta, ErrorNote, Skeleton, Tabs, pct, toast, cx } from '@/components/track/ui';
import { Band, PART_KEYS, PartKey, fmtDate, tdownload, tget } from '@/lib/trackApi';

interface Summary {
  me: { name: string; roll_no: string; branch: string; batch: string; trainer: string };
  programme: { name: string; starts_on: string; ends_on: string } | null;
  readiness: { score: number | null; band: Band; change_7d: number | null; parts: Record<PartKey, { value: number | null; weight: number }>; labels: Record<PartKey, string>; ready_at: number; on_track_at: number };
  advice: string[];
  trend: { dates: string[]; values: (number | null)[]; batch_avg: (number | null)[] };
  attendance: { pct: number | null; present: number; absent: number; late: number; excused: number; sessions: number; rows: { date: string; status: string; topic: string; reason: string }[] };
  tests: { title: string; kind: string; date: string; marks: number | null; max_marks: number; pct: number | null; attempted: boolean; batch_avg: number | null }[];
  upcoming: { title: string; kind: string; date: string }[];
  remarks: { date: string; by: string; kind: string; text: string }[];
  calls: { date: string; by: string; spoke_to: string; outcome: string; reason: string; notes: string }[];
}

const STATUS_CLS: Record<string, string> = { present: 'trk-pill-ready', late: 'trk-pill-on_track', absent: 'trk-pill-at_risk', excused: 'trk-pill-not_started' };

function MyProgress() {
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'tests' | 'attendance' | 'remarks'>('tests');
  const load = useCallback(() => tget<Summary>('/me/summary').then(setS).catch((e) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  if (error) return <ErrorNote error={error} onRetry={load} />;
  if (!s) return <Skeleton className="h-96" />;
  const r = s.readiness;
  const daysLeft = s.programme?.ends_on ? Math.ceil((Date.parse(`${s.programme.ends_on}T00:00:00Z`) - Date.now()) / 86400e3) : null;
  const conversations = s.remarks.length + s.calls.length;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm text-muted">Hello,</div>
          <div className="text-2xl font-bold text-heading">{s.me.name}</div>
          <div className="text-sm text-muted">{[s.me.roll_no, s.me.branch, s.me.batch, s.me.trainer && `Trainer ${s.me.trainer}`].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="flex items-center gap-2">
          {daysLeft !== null && daysLeft >= 0 && <span className="rounded-full bg-card px-3 py-1.5 text-sm text-heading ring-1 ring-line"><b className="tabular-nums">{daysLeft}</b> days left in the programme</span>}
          <Button size="sm" onClick={() => tdownload('/reports/me.pdf').catch((e) => toast(e.message, 'err'))}>⇩ My report</Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Your readiness">
          <div className="flex flex-col items-center">
            <Gauge score={r.score} band={r.band} />
            <div className="mt-1 flex items-center gap-2"><BandPill band={r.band} /><span className="text-sm text-muted">This week <Delta value={r.change_7d} /></span></div>
            <p className="mt-2 text-center text-xs text-muted">Ready from {r.ready_at} · On track from {r.on_track_at}</p>
          </div>
        </Card>
        <Card title="How your score is made" className="lg:col-span-2">
          <div className="space-y-3">
            {PART_KEYS.map((k) => (
              <div key={k}>
                <div className="flex justify-between text-sm"><span className="text-body">{r.labels[k]} <span className="text-xs text-muted">· {r.parts[k].weight}% of score</span></span><span className="font-semibold tabular-nums text-heading">{r.parts[k].value ?? 'No data yet'}</span></div>
                <div className="mt-1 h-2 rounded-full bg-paper"><div className="trk-accent-bg h-2 rounded-full" style={{ width: `${r.parts[k].value ?? 0}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-paper p-3">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">What will raise your score</div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-body">{s.advice.map((a) => <li key={a}>{a}</li>)}</ul>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-line bg-card p-4"><div className="text-xs uppercase tracking-wide text-muted">Attendance</div><div className={cx('mt-1 text-2xl font-bold tabular-nums', s.attendance.pct !== null && s.attendance.pct < 75 ? 'text-danger' : 'text-heading')}>{pct(s.attendance.pct)}</div><div className="text-xs text-muted">{s.attendance.present} present · {s.attendance.absent} absent</div></div>
        <div className="rounded-2xl border border-line bg-card p-4"><div className="text-xs uppercase tracking-wide text-muted">Tests taken</div><div className="mt-1 text-2xl font-bold tabular-nums text-heading">{s.tests.filter((t) => t.attempted).length}</div><div className="text-xs text-muted">of {s.tests.length}</div></div>
        <div className="rounded-2xl border border-line bg-card p-4"><div className="text-xs uppercase tracking-wide text-muted">Next test</div><div className="mt-1 truncate text-base font-semibold text-heading">{s.upcoming[0]?.title || 'None scheduled'}</div><div className="text-xs text-muted">{s.upcoming[0] ? fmtDate(s.upcoming[0].date) : ''}</div></div>
        <div className="rounded-2xl border border-line bg-card p-4"><div className="text-xs uppercase tracking-wide text-muted">Remarks & calls</div><div className="mt-1 text-2xl font-bold tabular-nums text-heading">{conversations}</div><div className="text-xs text-muted">from your trainer</div></div>
      </div>

      <Card title="Your readiness over time">
        <LineChart dates={s.trend.dates} height={220} series={[
          { id: 'b', name: 'Batch average', values: s.trend.batch_avg, color: 'var(--viz-axis)', muted: true },
          { id: 'me', name: 'You', values: s.trend.values, color: 'var(--trk-accent)', emphasis: true },
        ]} empty="Your trend starts after your first class and test." />
        <Legend items={[{ label: 'You', color: 'var(--trk-accent)' }, { label: 'Batch average', color: 'var(--viz-axis)', dashed: true }]} />
      </Card>

      <Tabs value={tab} onChange={setTab} items={[{ id: 'tests', label: 'Tests', count: s.tests.length }, { id: 'attendance', label: 'Attendance', count: s.attendance.sessions }, { id: 'remarks', label: 'Remarks & calls', count: conversations }]} />
      <Card pad={false}>
        {tab === 'tests' && (
          s.tests.length === 0 ? <p className="px-5 py-8 text-center text-sm text-muted">No test marks yet.</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">Date</th><th className="px-3 font-medium">Test</th><th className="px-3 text-right font-medium">Marks</th><th className="px-3 text-right font-medium">You</th><th className="px-3 text-right font-medium">Batch avg</th></tr></thead>
              <tbody>{s.tests.map((t, i) => (
                <tr key={i} className="border-b border-line last:border-0"><td className="px-5 py-2.5">{fmtDate(t.date)}</td><td className="px-3">{t.title} <span className="text-xs capitalize text-muted">· {t.kind}</span></td>
                  <td className="px-3 text-right tabular-nums">{t.attempted ? `${t.marks}/${t.max_marks}` : <span className="text-danger">Absent</span>}</td>
                  <td className="px-3 text-right font-semibold tabular-nums">{t.pct === null ? '—' : `${t.pct}%`}</td>
                  <td className="px-3 text-right tabular-nums text-muted">{pct(t.batch_avg)}</td></tr>
              ))}</tbody>
            </table>
          )
        )}
        {tab === 'attendance' && (
          s.attendance.rows.length === 0 ? <p className="px-5 py-8 text-center text-sm text-muted">No classes recorded yet.</p> : (
            <ul className="divide-y divide-line">{s.attendance.rows.map((a, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                <div><div className="text-heading">{fmtDate(a.date, true)}</div>{a.topic && <div className="text-xs text-muted">{a.topic}</div>}{a.reason && <div className="text-xs text-muted">Reason: {a.reason}</div>}</div>
                <span className={cx('trk-pill rounded-full px-2 py-0.5 text-xs capitalize', STATUS_CLS[a.status])}>{a.status}</span>
              </li>
            ))}</ul>
          )
        )}
        {tab === 'remarks' && (
          conversations === 0 ? <p className="px-5 py-8 text-center text-sm text-muted">No remarks yet.</p> : (
            <ul className="divide-y divide-line">
              {[...s.remarks.map((x) => ({ at: x.date, title: `${x.by} · ${x.kind}`, body: x.text })),
                ...s.calls.map((c) => ({ at: c.date, title: `Call with ${c.spoke_to === 'student' ? 'you' : `your ${c.spoke_to}`} · ${c.by} · ${outcomeLabel(c.outcome)}`, body: [reasonLabel(c.reason), c.notes].filter(Boolean).join(': ') }))]
                .sort((a, b) => (a.at < b.at ? 1 : -1))
                .map((x, i) => (
                  <li key={i} className="px-5 py-3"><div className="text-xs text-muted">{fmtDate(x.at, true)} · {x.title}</div>{x.body && <div className="mt-1 whitespace-pre-wrap text-sm text-heading">{x.body}</div>}</li>
                ))}
            </ul>
          )
        )}
      </Card>
    </div>
  );
}

export default function MePage() {
  return (
    <TrackShell title="My progress" roles={['student']}>
      <MyProgress />
    </TrackShell>
  );
}
