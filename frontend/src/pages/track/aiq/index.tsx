import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { BarChart } from '@/components/track/charts';
import { PersonSheet, StatusPill, TRACK_LABEL, LeadStatus } from '@/components/track/aiq';
import { Button, Card, ErrorNote, Kpi, Skeleton, toast } from '@/components/track/ui';
import { fmtDate, tdownload, tget, tsend } from '@/lib/trackApi';

interface Summary {
  today: string;
  registrations: { total: number; today: number; yesterday: number; last7: number; referred: number; by_track: Record<string, number>; daily: { day: string; n: number }[] };
  top_referrers: { user_id: string; name: string; institution: string; city: string; state: string; track: string; joined: number; status: LeadStatus; caller: string }[];
  top_institutions: { name: string; city: string; n: number }[];
  top_states: { state: string; n: number }[];
  funnel: { registered: number; called: number; reached: number; volunteers: number; follow_ups_due: number; visits: number; visits_done: number; registering: number };
  callers: { id: string; name: string; assigned: number; open: number; due: number; volunteers: number; calls: number; calls_today: number; agreed: number }[];
}

const fmt = (n: number) => n.toLocaleString('en-IN');

function AiqDashboard() {
  const { me } = useTrack();
  const isHead = me.role === 'head' || me.role === 'super';
  const canWrite = me.role !== 'viewer';
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setS(await tget<Summary>('/aiq/summary')); setError(null); } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const closePerson = useCallback(() => setPerson(null), []);

  const split = async () => {
    if (!window.confirm('Share everyone not yet taken equally among the callers? People a caller already took stay with them.')) return;
    setBusy(true);
    try { const r = await tsend<{ assigned: number }>('POST', '/aiq/assign/split'); toast(`${fmt(r.assigned)} people shared among callers`); void load(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const release = async (id: string, name: string) => {
    if (!window.confirm(`Hand ${name}'s open people back to the shared pool? Volunteers stay with them.`)) return;
    try { const r = await tsend<{ released: number }>('POST', '/aiq/assign/release', { caller_id: id }); toast(`${fmt(r.released)} people back in the pool`); void load(); } catch (e: any) { toast(e.message, 'err'); }
  };

  if (error) return <ErrorNote error={error} onRetry={load} />;
  if (!s) return <div className="space-y-4"><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-72" /></div>;

  const r = s.registrations;
  const f = s.funnel;
  const mine = me.role === 'trainer' ? s.callers.find((c) => c.id === me.member.id) : null;
  const steps = [
    { label: 'Registered', n: f.registered },
    { label: 'Called', n: f.called },
    { label: 'Spoke to us', n: f.reached },
    { label: 'Volunteers', n: f.volunteers },
    { label: 'Schools / colleges reached', n: f.visits_done },
    { label: 'Students registering there', n: f.registering },
  ];

  return (
    <div className="space-y-5">
      <PersonSheet userId={person} onClose={closePerson} onChanged={load} canWrite={canWrite} isHead={isHead} myId={me.member.id} />

      {mine && (
        <Card title={`Your calls, ${me.member.name.split(' ')[0]}`} action={<Link href="/track/aiq/calls"><Button variant="primary" size="sm">Open my call list →</Button></Link>}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Kpi label="Calls today" value={mine.calls_today} />
            <Kpi label="Still to call" value={fmt(mine.open)} note="taken by you" />
            <Kpi label="Follow-ups due" value={mine.due} tone={mine.due ? 'warn' : undefined} />
            <Kpi label="Volunteers" value={mine.volunteers} tone="good" note={`${mine.agreed} agreed on your calls`} />
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Registrations" value={fmt(r.total)} note={`${fmt(r.last7)} in the last 7 days`} />
        <Kpi label="Today" value={fmt(r.today)} note={`Yesterday ${fmt(r.yesterday)}`} />
        <Kpi label="Through a friend's link" value={fmt(r.referred)} note={r.total ? `${Math.round((r.referred / r.total) * 100)}% of all` : undefined} />
        <Kpi label="Volunteers" value={fmt(f.volunteers)} tone="good" note={`${fmt(f.visits)} ${f.visits === 1 ? 'school / college' : 'schools / colleges'} logged`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Registrations per day (last 14 days)" className="lg:col-span-2">
          <BarChart items={r.daily.map((d) => ({ id: d.day, label: fmtDate(d.day).replace(/\s\w+$/, ''), sub: fmtDate(d.day), value: d.n }))} height={220} />
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {Object.entries(r.by_track).map(([t, n]) => <span key={t} className="rounded-full bg-paper px-2.5 py-1 text-body">{TRACK_LABEL[t] || t}: <b className="tabular-nums">{fmt(n)}</b></span>)}
          </div>
        </Card>
        <Card title="Outreach so far">
          <ol className="space-y-2">
            {steps.map((st, i) => {
              const w = f.registered ? Math.max(2, Math.round((st.n / f.registered) * 100)) : 0;
              return (
                <li key={st.label}>
                  <div className="flex justify-between text-sm"><span className="text-body">{i + 1}. {st.label}</span><b className="tabular-nums text-heading">{fmt(st.n)}</b></div>
                  <div className="mt-1 h-1.5 rounded-full bg-paper"><div className="trk-accent-bg h-1.5 rounded-full" style={{ width: `${w}%` }} /></div>
                </li>
              );
            })}
          </ol>
          {f.follow_ups_due > 0 && <p className="mt-3 text-xs text-danger">{f.follow_ups_due} follow-up calls are due today or overdue.</p>}
        </Card>
      </div>

      <Card title="Who is bringing the most registrations" pad={false}
        action={<span className="text-xs text-muted">Counted from each person&apos;s invite link</span>}>
        {s.top_referrers.length === 0 ? <p className="px-5 py-6 text-sm text-muted">Nobody has registered through a friend&apos;s link yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">#</th><th className="px-3 font-medium">Name</th><th className="px-3 font-medium">School / college</th><th className="px-3 text-right font-medium">Friends registered</th><th className="px-3 font-medium">Status</th><th className="px-3 font-medium">Caller</th></tr></thead>
              <tbody>
                {s.top_referrers.map((p, i) => (
                  <tr key={p.user_id} className="cursor-pointer border-b border-line last:border-0 hover:bg-paper" onClick={() => setPerson(p.user_id)}>
                    <td className="px-5 py-2.5 tabular-nums text-muted">{i + 1}</td>
                    <td className="px-3 font-medium text-heading">{p.name}<div className="text-xs font-normal text-muted">{TRACK_LABEL[p.track] || p.track}</div></td>
                    <td className="px-3 text-xs">{p.institution}<div className="text-muted">{p.city}, {p.state}</div></td>
                    <td className="px-3 text-right text-base font-bold tabular-nums text-heading">{p.joined}</td>
                    <td className="px-3"><StatusPill status={p.status} /></td>
                    <td className="px-3 text-xs">{p.caller || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Callers" pad={false}
        action={isHead ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || !s.callers.length} onClick={split}>Share the call list equally</Button>
            <Button size="sm" onClick={() => tdownload('/aiq/export.csv').catch((e) => toast(e.message, 'err'))}>⇩ Outreach report (CSV)</Button>
          </div>
        ) : me.role === 'viewer' ? <Button size="sm" onClick={() => tdownload('/aiq/export.csv').catch((e) => toast(e.message, 'err'))}>⇩ Outreach report (CSV)</Button> : undefined}>
        {s.callers.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">No callers yet. {isHead && <>Add one or two on <Link href="/track/head/people" className="text-link underline">Callers &amp; heads</Link> and send them their login.</>}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">Caller</th><th className="px-3 text-right font-medium">Calls today</th><th className="px-3 text-right font-medium">All calls</th><th className="px-3 text-right font-medium">Still to call</th><th className="px-3 text-right font-medium">Follow-ups due</th><th className="px-3 text-right font-medium">Volunteers</th>{isHead && <th className="px-3" />}</tr></thead>
              <tbody>
                {s.callers.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-0">
                    <td className="px-5 py-2.5 font-medium text-heading">{c.name}</td>
                    <td className="px-3 text-right tabular-nums">{c.calls_today}</td>
                    <td className="px-3 text-right tabular-nums">{fmt(c.calls)}</td>
                    <td className="px-3 text-right tabular-nums">{fmt(c.open)}</td>
                    <td className={`px-3 text-right tabular-nums ${c.due ? 'text-danger' : ''}`}>{c.due}</td>
                    <td className="px-3 text-right font-semibold tabular-nums trk-good">{c.volunteers}</td>
                    {isHead && <td className="px-3 text-right"><button className="text-xs text-link hover:underline" onClick={() => release(c.id, c.name)}>Hand back</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Top schools and colleges">
          {s.top_institutions.length === 0 ? <p className="text-sm text-muted">No registrations yet.</p> : (
            <ul className="space-y-1.5 text-sm">
              {s.top_institutions.map((x) => <li key={x.name} className="flex justify-between gap-3"><span className="truncate text-body">{x.name}{x.city && <span className="text-xs text-muted"> · {x.city}</span>}</span><b className="tabular-nums text-heading">{fmt(x.n)}</b></li>)}
            </ul>
          )}
        </Card>
        <Card title="Top states">
          {s.top_states.length === 0 ? <p className="text-sm text-muted">No registrations yet.</p> : (
            <ul className="space-y-1.5 text-sm">
              {s.top_states.map((x) => <li key={x.state} className="flex justify-between gap-3"><span className="text-body">{x.state}</span><b className="tabular-nums text-heading">{fmt(x.n)}</b></li>)}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function AiqPage() {
  return (
    <TrackShell title="AIQ registrations" roles={['head', 'viewer', 'super', 'trainer']}>
      <AiqDashboard />
    </TrackShell>
  );
}
