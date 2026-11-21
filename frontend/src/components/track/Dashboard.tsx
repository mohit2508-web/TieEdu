import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Overview, tdownload, tget, fmtDate, ago } from '@/lib/trackApi';
import { BandBars, BarChart, Heatmap, Legend, LineChart, seriesColor } from './charts';
import { BandPill, Button, Card, Delta, Empty, ErrorNote, Kpi, ReasonChips, Skeleton, pct, num, toast } from './ui';

/** Charts and tables for heads (all batches) and trainers (their batches). */
export function Dashboard({ scopeLabel, showTrainers = true }: { scopeLabel: string; showTrainers?: boolean }) {
  const router = useRouter();
  const [batch, setBatch] = useState('');
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await tget<Overview>(`/overview?days=${days}${batch ? `&batch=${batch}` : ''}`));
    } catch (e: any) {
      setError(e?.message || 'Could not load the dashboard.');
    }
  }, [batch, days]);
  useEffect(() => { void load(); }, [load]);

  const download = async () => {
    setBusy(true);
    try {
      await tdownload(`/reports/programme.pdf?days=${days}${batch ? `&batch=${batch}` : ''}`);
    } catch (e: any) {
      toast(e?.message || 'Download failed', 'err');
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorNote error={error} onRetry={load} />;
  if (!data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  const k = data.kpis;
  const multi = data.batches.length > 1 && !batch;
  // Colour follows the batch (fixed slot by its position in the full list), never its rank.
  const colorOf = (id: string) => seriesColor(Math.max(0, data.batches.findIndex((b) => b.id === id)));
  const trend = multi
    ? [
      ...data.readiness_trend.series.slice(0, 8).map((s) => ({ ...s, color: colorOf(s.id) })),
      { id: 'all', name: 'All students', values: data.readiness_trend.overall, color: 'var(--viz-ink)', emphasis: true },
    ]
    : [{ id: 'all', name: 'Average readiness', values: data.readiness_trend.overall, color: 'var(--trk-accent)', emphasis: true }];
  const attTrend = multi
    ? data.attendance_trend.series.slice(0, 8).map((s) => ({ ...s, color: colorOf(s.id) }))
    : [{ id: 'all', name: 'Attendance', values: data.attendance_trend.overall, color: 'var(--trk-accent)', emphasis: true }];
  const noData = k.students === 0;

  return (
    <div className="space-y-5">
      {/* Filters: one row above the charts */}
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Batch" className="rounded-xl border border-line bg-card px-3 py-2 text-sm text-heading" value={batch} onChange={(e) => setBatch(e.target.value)}>
          <option value="">{scopeLabel}</option>
          {data.batches.length > 1 || batch ? data.batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>) : null}
        </select>
        <div className="flex rounded-xl border border-line bg-card p-0.5 text-sm" role="group" aria-label="Time range">
          {[14, 30, 60, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`rounded-lg px-3 py-1.5 ${days === d ? 'trk-accent-bg text-white' : 'text-muted hover:text-heading'}`}>{d} days</button>
          ))}
        </div>
        <div className="ml-auto flex gap-2">
          <Button onClick={load} size="sm" variant="ghost">Refresh</Button>
          <Button onClick={download} disabled={busy} variant="primary">{busy ? 'Preparing…' : '⇩ Report (PDF)'}</Button>
        </div>
      </div>

      {noData && (
        <Empty title="No students yet">
          Add students and batches on the People &amp; import page. Charts fill in after the first class and the first test.
        </Empty>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Kpi label="Students" value={k.students} note={`${k.ready} ready · ${k.at_risk} at risk`} onClick={() => router.push('/track/students')} />
        <Kpi label="Avg readiness" value={num(k.avg_readiness)} note={<>This week <Delta value={k.change_7d} /></>} />
        <Kpi label="Attendance 7d" value={pct(k.attendance_7d)} tone={k.attendance_7d !== null && k.attendance_7d < 75 ? 'bad' : undefined} />
        <Kpi label="Tests 7d" value={k.tests_7d} />
        <Kpi label="Need attention" value={k.behind} tone={k.behind ? 'bad' : 'good'} onClick={() => router.push('/track/students?filter=behind')} />
        <Kpi label="Calls 7d" value={k.calls_7d} onClick={() => router.push('/track/calls')} />
        {showTrainers ? <Kpi label="Trainers flagged" value={k.trainers_behind} tone={k.trainers_behind ? 'bad' : 'good'} /> : <Kpi label="Ready" value={k.ready} tone="good" />}
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card title="Readiness trend" className="xl:col-span-2" action={<span className="text-xs text-muted">Average score per day, 0–100</span>}>
          <LineChart dates={data.readiness_trend.dates} series={trend} height={260} />
          <Legend items={trend.map((s) => ({ label: s.name, color: s.color }))} />
        </Card>
        <Card title="Readiness bands" action={<span className="text-xs text-muted">Click a bar to see who</span>}>
          <BandBars
            rows={data.batches.map((b) => ({ id: b.id, label: b.name, bands: b.bands }))}
            onPick={(id, band) => router.push(`/track/students?batch=${id}&band=${band}`)}
          />
          <div className="mt-5">
            <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Score distribution</div>
            <BarChart height={150} items={data.distribution.map((d) => ({ id: d.label, label: d.label, value: d.count }))} color="var(--q4)" />
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Attendance trend" action={<span className="text-xs text-muted">% present per day</span>}>
          <LineChart dates={data.attendance_trend.dates} series={attTrend} height={220} unit="%" empty="No classes logged yet" />
          <Legend items={attTrend.map((s) => ({ label: s.name, color: s.color }))} />
        </Card>
        <Card title="Recent tests" action={<span className="text-xs text-muted">Average % per test</span>}>
          <BarChart height={240} unit="%" max={100}
            items={data.tests.map((t) => ({ id: t.id, label: t.title, sub: `${fmtDate(t.date)} · pass ${t.pass_rate ?? '—'}%`, value: t.avg_pct }))} />
        </Card>
      </div>

      <Card title="Daily activity (last 14 days)" action={<span className="text-xs text-muted">Attendance by batch and day</span>}>
        <Heatmap dates={data.heatmap.dates} rows={data.heatmap.rows} />
      </Card>

      {data.batches.length > 0 && (
        <Card title="Batches" pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-medium">Batch</th><th className="px-3 font-medium">Trainer</th><th className="px-3 text-right font-medium">Students</th>
                  <th className="px-3 text-right font-medium">Readiness</th><th className="px-3 text-right font-medium">Change 7d</th><th className="px-3 text-right font-medium">Attendance 7d</th>
                  <th className="px-3 text-right font-medium">Need attention</th>
                </tr>
              </thead>
              <tbody>
                {data.batches.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-0 hover:bg-paper">
                    <td className="px-5 py-2.5 font-medium text-heading">
                      <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: colorOf(b.id) }} />
                      <Link href={`/track/students?batch=${b.id}`} className="hover:underline">{b.name}</Link>
                    </td>
                    <td className="px-3">{b.trainer_name || <span className="text-danger">Not assigned</span>}</td>
                    <td className="px-3 text-right tabular-nums">{b.students}</td>
                    <td className="px-3 text-right font-semibold tabular-nums text-heading">{num(b.avg_readiness)}</td>
                    <td className="px-3 text-right"><Delta value={b.change_7d} /></td>
                    <td className="px-3 text-right tabular-nums">{pct(b.attendance_7d)}</td>
                    <td className="px-3 text-right tabular-nums">{b.behind ? <span className="font-semibold text-danger">{b.behind}</span> : 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {showTrainers && data.trainers.length > 0 && (
        <Card title="Trainer scorecard" pad={false} action={<span className="text-xs text-muted">Last 7 days</span>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-medium">Trainer</th><th className="px-3 font-medium">Batches</th><th className="px-3 text-right font-medium">Readiness</th>
                  <th className="px-3 text-right font-medium">Classes</th><th className="px-3 text-right font-medium">Attendance</th><th className="px-3 text-right font-medium">Calls</th>
                  <th className="px-3 text-right font-medium">At risk not called</th><th className="px-3 text-right font-medium">Overdue</th><th className="px-3 font-medium">Status</th><th className="px-3" />
                </tr>
              </thead>
              <tbody>
                {data.trainers.map((t) => (
                  <tr key={t.id} className="border-b border-line align-top last:border-0 hover:bg-paper">
                    <td className="px-5 py-2.5">
                      <div className="font-medium text-heading">{t.name}</div>
                      <div className="text-xs text-muted">Last class: {t.last_session ? fmtDate(t.last_session) : 'none'}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">{t.batches.map((b) => b.name).join(', ') || '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums"><span className="font-semibold text-heading">{num(t.avg_readiness)}</span> <Delta value={t.change_7d} /></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{t.sessions_7d}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{pct(t.attendance_7d)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{t.calls_7d}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{t.at_risk_not_called}/{t.at_risk}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{t.follow_ups_overdue + t.tests_overdue + t.unmarked_sessions}</td>
                    <td className="px-3 py-2.5">
                      {t.behind.length
                        ? <div className="flex flex-wrap gap-1">{t.behind.map((b) => <span key={b} className="rounded-md bg-danger-soft px-1.5 py-0.5 text-[11px] text-danger">{b}</span>)}</div>
                        : <span className="trk-pill trk-pill-ready rounded-full px-2 py-0.5 text-xs">On track</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <button className="text-xs text-link hover:underline" onClick={() => tdownload(`/reports/programme.pdf?trainer=${t.id}`).catch((e) => toast(e.message, 'err'))}>PDF</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card title={`Students who need attention (${data.behind.length})`} pad={false}
        action={data.behind.length > 0 && <Link href="/track/students?filter=behind" className="text-sm text-link hover:underline">See all</Link>}>
        {data.behind.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-muted">Nobody is flagged right now.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-medium">Student</th><th className="px-3 font-medium">Batch</th><th className="px-3 font-medium">Readiness</th>
                  <th className="px-3 text-right font-medium">Attendance</th><th className="px-3 font-medium">Last call</th><th className="px-3 font-medium">Why</th>
                </tr>
              </thead>
              <tbody>
                {data.behind.slice(0, 12).map((s) => (
                  <tr key={s.id} className="cursor-pointer border-b border-line align-top last:border-0 hover:bg-paper" onClick={() => router.push(`/track/student/${s.id}`)}>
                    <td className="px-5 py-2.5"><div className="font-medium text-heading">{s.name}</div><div className="text-xs text-muted">{s.roll_no}</div></td>
                    <td className="px-3 py-2.5 text-xs">{s.batch_name}<div className="text-muted">{s.trainer_name}</div></td>
                    <td className="px-3 py-2.5"><BandPill band={s.band} score={s.readiness} /></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{pct(s.attendance_pct)}</td>
                    <td className="px-3 py-2.5 text-xs">{ago(s.last_call_at)}</td>
                    <td className="px-3 py-2.5"><ReasonChips reasons={s.behind} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="text-xs text-muted">Data up to {fmtDate(data.today, true)}. Every chart has a table view in the Reports downloads.</p>
    </div>
  );
}
