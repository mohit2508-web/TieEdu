import { useCallback, useEffect, useMemo, useState } from 'react';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { KIND_LABEL, Lead, PersonSheet, Visit, VisitPill, VISIT_STATUS, VisitStatus, TRACK_LABEL } from '@/components/track/aiq';
import { Card, Empty, ErrorNote, Kpi, Skeleton, Tabs } from '@/components/track/ui';
import { fmtDate, tget } from '@/lib/trackApi';

type Tab = 'volunteers' | 'visits';

function Volunteers() {
  const { me } = useTrack();
  const isHead = me.role === 'head' || me.role === 'super';
  const canWrite = me.role !== 'viewer';
  const [tab, setTab] = useState<Tab>('volunteers');
  const [vols, setVols] = useState<Lead[] | null>(null);
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [status, setStatus] = useState<VisitStatus | ''>('');
  const [error, setError] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([
        tget<{ leads: Lead[] }>('/aiq/leads?view=volunteers&limit=100'),
        tget<{ visits: Visit[] }>('/aiq/visits'),
      ]);
      setVols(a.leads);
      setVisits(b.visits);
      setError(null);
    } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const closePerson = useCallback(() => setPerson(null), []);

  const shownVisits = useMemo(() => (visits || []).filter((v) => !status || v.status === status), [visits, status]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const v of visits || []) c[v.status] = (c[v.status] || 0) + 1;
    return c;
  }, [visits]);

  if (error) return <ErrorNote error={error} onRetry={load} />;
  if (!vols || !visits) return <Skeleton className="h-80" />;

  return (
    <div className="space-y-4">
      <PersonSheet userId={person} onClose={closePerson} onChanged={load} canWrite={canWrite} isHead={isHead} myId={me.member.id} />
      <p className="text-sm text-muted">
        Volunteers are people who agreed on a call to take AIQ to a school or college. Log each place they reach and move it along as it goes:
        planned → visited → poster or link shared → students registering. &quot;Registered from here&quot; counts AIQ registrations with the same school or college name.
      </p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Volunteers" value={vols.length} tone="good" />
        {VISIT_STATUS.map((s) => <Kpi key={s.id} label={s.label} value={counts[s.id] || 0} onClick={() => { setTab('visits'); setStatus(s.id); }} />)}
      </div>

      <Tabs value={tab} onChange={setTab} items={[{ id: 'volunteers', label: 'Volunteers', count: vols.length }, { id: 'visits', label: 'Schools & colleges', count: visits.length }]} />

      {tab === 'volunteers' && (vols.length === 0 ? (
        <Empty title="No volunteers yet">When someone agrees on a call, choose &quot;Agreed to spread the word&quot; and they show up here.</Empty>
      ) : (
        <Card pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">Volunteer</th><th className="px-3 font-medium">From</th><th className="px-3 text-right font-medium">Friends registered</th><th className="px-3 text-right font-medium">Places</th><th className="px-3 font-medium">Mobile</th><th className="px-3 font-medium">Caller</th></tr></thead>
              <tbody>
                {vols.map((v) => (
                  <tr key={v.user_id} className="cursor-pointer border-b border-line last:border-0 hover:bg-paper" onClick={() => setPerson(v.user_id)}>
                    <td className="px-5 py-2.5 font-medium text-heading">{v.name}<div className="text-xs font-normal text-muted">{TRACK_LABEL[v.track] || v.track}</div></td>
                    <td className="px-3 text-xs">{v.institution}<div className="text-muted">{v.city}, {v.state}</div></td>
                    <td className="px-3 text-right text-base font-bold tabular-nums text-heading">{v.joined}</td>
                    <td className="px-3 text-right tabular-nums">{v.visits}</td>
                    <td className="px-3 text-xs tabular-nums"><a href={`tel:${v.phone}`} className="text-link" onClick={(e) => e.stopPropagation()}>{v.phone}</a></td>
                    <td className="px-3 text-xs">{v.caller || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}

      {tab === 'visits' && (
        <>
          <div className="flex flex-wrap gap-2 text-sm">
            <button className={`rounded-full px-3 py-1 ${!status ? 'trk-nav-active' : 'bg-paper text-body'}`} onClick={() => setStatus('')}>All</button>
            {VISIT_STATUS.map((s) => <button key={s.id} className={`rounded-full px-3 py-1 ${status === s.id ? 'trk-nav-active' : 'bg-paper text-body'}`} onClick={() => setStatus(s.id)}>{s.label} ({counts[s.id] || 0})</button>)}
          </div>
          {shownVisits.length === 0 ? <Empty title="No schools or colleges here">Open a volunteer and use &quot;Add school / college&quot;.</Empty> : (
            <Card pad={false}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">School / college</th><th className="px-3 font-medium">Volunteer</th><th className="px-3 font-medium">Contact</th><th className="px-3 font-medium">Date</th><th className="px-3 font-medium">Status</th><th className="px-3 text-right font-medium">Registered from here</th></tr></thead>
                  <tbody>
                    {shownVisits.map((v) => (
                      <tr key={v.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-paper" onClick={() => setPerson(v.reg_user_id)}>
                        <td className="px-5 py-2.5 font-medium text-heading">{v.inst_name}<div className="text-xs font-normal text-muted">{KIND_LABEL[v.inst_kind] || v.inst_kind}{v.city ? ` · ${v.city}` : ''}</div></td>
                        <td className="px-3 text-xs">{v.volunteer_name}</td>
                        <td className="px-3 text-xs">{v.contact_name || '—'}{v.contact_phone && <div className="tabular-nums text-muted">{v.contact_phone}</div>}</td>
                        <td className="px-3 text-xs">{v.visit_on ? fmtDate(v.visit_on) : '—'}</td>
                        <td className="px-3"><VisitPill status={v.status} /></td>
                        <td className="px-3 text-right font-semibold tabular-nums text-heading">{v.registrations}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

export default function AiqVolunteersPage() {
  return (
    <TrackShell title="Volunteers & visits" roles={['head', 'viewer', 'super', 'trainer']}>
      <Volunteers />
    </TrackShell>
  );
}
