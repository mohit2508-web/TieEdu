import { useCallback, useEffect, useState } from 'react';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { CallSheet, Lead, PersonSheet, StatusPill, TRACK_LABEL, outcomeLabel } from '@/components/track/aiq';
import { Button, Card, Empty, ErrorNote, Skeleton, Tabs, inputCls, cx } from '@/components/track/ui';
import { ago, fmtDate, tget } from '@/lib/trackApi';

type View = 'todo' | 'follow_up' | 'volunteers' | 'done' | 'all';
const PAGE = 50;

function CallList() {
  const { me } = useTrack();
  const isHead = me.role === 'head' || me.role === 'super';
  const canWrite = me.role !== 'viewer';
  const [view, setView] = useState<View>('todo');
  const [q, setQ] = useState('');
  const [track, setTrack] = useState('');
  const [mine, setMine] = useState(false);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ total: number; today: string; leads: Lead[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const [calling, setCalling] = useState<Lead | null>(null);

  const load = useCallback(async () => {
    const p = new URLSearchParams({ view, limit: String(PAGE), offset: String(page * PAGE) });
    if (q.trim()) p.set('q', q.trim());
    if (track) p.set('track', track);
    if (mine) p.set('mine', '1');
    try { setData(await tget(`/aiq/leads?${p}`)); setError(null); } catch (e: any) { setError(e.message); }
  }, [view, q, track, mine, page]);
  useEffect(() => { const t = setTimeout(() => void load(), q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => setPage(0), [view, q, track, mine]);
  const closePerson = useCallback(() => setPerson(null), []);

  const pages = data ? Math.ceil(data.total / PAGE) : 0;

  return (
    <div className="space-y-4">
      <PersonSheet userId={person} onClose={closePerson} onChanged={load} canWrite={canWrite} isHead={isHead} myId={me.member.id} />
      <CallSheet lead={calling} open={!!calling} onClose={() => setCalling(null)} onSaved={(o) => {
        const who = calling;
        setCalling(null);
        void load();
        // Someone who agreed is now a volunteer: open their sheet to add the schools or colleges.
        if (o === 'agreed' && who) setPerson(who.user_id);
      }} />

      <p className="text-sm text-muted">
        {me.role === 'trainer'
          ? 'Call people one by one. Tap the number to dial, then save how the call went. Whoever calls first takes the person, so two callers never ring the same student. People who already brought friends are at the top: they make the best volunteers.'
          : 'Everyone who registered for AIQ. Callers ring them and ask them to take AIQ to their school or college. People who already brought friends are at the top.'}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={view} onChange={setView} items={[
          { id: 'todo', label: 'To call' }, { id: 'follow_up', label: 'Follow-ups' }, { id: 'volunteers', label: 'Volunteers' },
          { id: 'done', label: 'Closed' }, { id: 'all', label: 'Everyone' },
        ]} />
        <input className={`${inputCls} max-w-xs`} placeholder="Search name, mobile, school, city" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={`${inputCls} max-w-[160px]`} value={track} onChange={(e) => setTrack(e.target.value)} aria-label="Track">
          <option value="">All classes</option>
          {Object.entries(TRACK_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-body"><input type="checkbox" className="h-4 w-4" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only mine</label>
        {data && <span className="ml-auto text-sm text-muted">{data.total.toLocaleString('en-IN')} people</span>}
      </div>

      {error && <ErrorNote error={error} onRetry={load} />}
      {!data && !error && <Skeleton className="h-80" />}
      {data && data.leads.length === 0 && (
        <Empty title={view === 'todo' ? 'Nobody left to call here' : 'Nobody here'}>
          {view === 'todo' ? 'Check Follow-ups, or come back when more people register.' : 'Try another tab or clear the search.'}
        </Empty>
      )}
      {data && data.leads.length > 0 && (
        <Card pad={false}>
          <ul className="divide-y divide-line">
            {data.leads.map((l) => {
              const overdue = l.status === 'follow_up' && l.follow_up_on && l.follow_up_on <= data.today;
              return (
                <li key={l.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <button className="min-w-0 basis-full text-left sm:basis-auto sm:flex-1" onClick={() => setPerson(l.user_id)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-heading hover:underline">{l.name}</span>
                      <StatusPill status={l.status} />
                      {l.joined > 0 && <span className="rounded-full bg-paper px-2 py-0.5 text-xs font-semibold text-heading">{l.joined} friend{l.joined === 1 ? '' : 's'} registered</span>}
                      {l.visits > 0 && <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-body">⚑ {l.visits}</span>}
                    </div>
                    <div className="mt-0.5 text-xs text-muted sm:truncate">
                      {TRACK_LABEL[l.track] || l.track} · {l.institution} · {l.city}, {l.state} · registered {ago(l.registered_at)}
                    </div>
                    {(l.last_outcome || l.caller) && (
                      <div className={cx('mt-0.5 text-xs', overdue ? 'text-danger' : 'text-muted')}>
                        {l.last_outcome ? `${outcomeLabel(l.last_outcome)}${l.last_call_at ? ` (${ago(l.last_call_at)})` : ''}` : ''}
                        {l.follow_up_on && l.status === 'follow_up' ? ` · call again ${fmtDate(l.follow_up_on)}` : ''}
                        {l.caller && me.role !== 'trainer' ? ` · ${l.caller}` : ''}
                      </div>
                    )}
                  </button>
                  <div className="flex items-center gap-2">
                    <a href={`tel:${l.phone}`} className="whitespace-nowrap rounded-lg border border-line px-3 py-1.5 text-sm font-semibold tabular-nums text-heading hover:bg-paper">☏ {l.phone.replace(/^\+91/, '')}</a>
                    {canWrite && l.status !== 'do_not_call' && <Button size="sm" variant="primary" onClick={() => setCalling(l)}>Save call</Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>← Previous</Button>
          <span className="text-muted">Page {page + 1} of {pages}</span>
          <Button size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next →</Button>
        </div>
      )}
    </div>
  );
}

export default function AiqCallsPage() {
  return (
    <TrackShell title="Call list" roles={['head', 'viewer', 'super', 'trainer']}>
      <CallList />
    </TrackShell>
  );
}
