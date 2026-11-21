import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { useCallFlow, outcomeLabel, reasonLabel, PendingCall } from '@/components/track/CallFlow';
import { Button, Card, Empty, ErrorNote, Skeleton, Tabs, toast, cx } from '@/components/track/ui';
import { fmtDate, fmtDateTime, istToday, tdownload, tget, tsend } from '@/lib/trackApi';

type CallRow = PendingCall & { student_name: string; caller_name: string; status: string; follow_up_done_at: string | null };

function CallLog() {
  const { me } = useTrack();
  const [rows, setRows] = useState<CallRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'pending' | 'follow'>('all');
  const [mine, setMine] = useState(me.role === 'trainer');
  const load = useCallback(async () => {
    try { setRows((await tget<{ calls: CallRow[] }>(`/calls${mine ? '?mine=1' : ''}`)).calls); } catch (e: any) { setError(e.message); }
  }, [mine]);
  useEffect(() => { void load(); }, [load]);
  const flow = useCallFlow(load);
  const today = istToday();

  const shown = useMemo(() => (rows || []).filter((c) => tab === 'all' || (tab === 'pending' ? c.status === 'pending_notes' : !!c.follow_up_on && !c.follow_up_done_at)), [rows, tab]);
  const pendingN = (rows || []).filter((c) => c.status === 'pending_notes').length;
  const followN = (rows || []).filter((c) => c.follow_up_on && !c.follow_up_done_at).length;
  const connected = (rows || []).filter((c) => c.outcome === 'connected').length;

  const done = async (id: string) => { try { await tsend('PUT', `/calls/${id}`, { follow_up_done: true }); void load(); } catch (e: any) { toast(e.message, 'err'); } };

  return (
    <div className="space-y-4">
      {flow.ui}
      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={tab} onChange={setTab} items={[{ id: 'all', label: 'All calls', count: rows?.length }, { id: 'pending', label: 'Notes pending', count: pendingN }, { id: 'follow', label: 'Follow-ups', count: followN }]} />
        {me.role !== 'trainer' && (
          <label className="ml-2 flex items-center gap-2 text-sm text-body"><input type="checkbox" className="h-4 w-4" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only my calls</label>
        )}
        <div className="ml-auto"><Button size="sm" onClick={() => tdownload('/reports/calls.csv').catch((e) => toast(e.message, 'err'))}>⇩ Call log (CSV)</Button></div>
      </div>
      {rows && rows.length > 0 && <p className="text-sm text-muted">{rows.length} calls · {connected} connected ({Math.round((connected / rows.length) * 100)}%). Calls start from a student&apos;s row on the Students page.</p>}
      {error && <ErrorNote error={error} onRetry={load} />}
      {!rows && !error && <Skeleton className="h-80" />}
      {rows && shown.length === 0 && <Empty title="No calls here">Tap ☏ Call next to a student. The time is logged automatically and you add notes after the call.</Empty>}
      {shown.length > 0 && (
        <Card pad={false}>
          <ul className="divide-y divide-line">
            {shown.map((c) => (
              <li key={c.id} className="px-5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm">
                    <Link href={`/track/student/${c.student_id}`} className="font-semibold text-heading hover:underline">{c.student_name}</Link>
                    <span className="text-muted"> · {fmtDateTime(c.started_at)} · {c.caller_name} → {c.spoke_to}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className={cx('trk-pill rounded-full px-2 py-0.5', c.status === 'pending_notes' ? 'trk-pill-on_track' : c.outcome === 'connected' ? 'trk-pill-ready' : 'trk-pill-not_started')}>{outcomeLabel(c.outcome)}</span>
                    {c.duration_min ? <span className="text-muted">{c.duration_min} min</span> : null}
                    {me.role !== 'viewer' && <button className="text-link hover:underline" onClick={() => flow.openNotes(c, c.student_name)}>{c.status === 'pending_notes' ? 'Add notes' : 'Edit'}</button>}
                  </div>
                </div>
                {(c.notes || c.reason_code) && <div className="mt-1 whitespace-pre-wrap text-sm text-body">{reasonLabel(c.reason_code)}{c.notes ? `: ${c.notes}` : ''}</div>}
                {c.follow_up_on && (
                  <div className={cx('mt-1 text-xs', !c.follow_up_done_at && c.follow_up_on < today ? 'text-danger' : 'text-muted')}>
                    Follow-up {fmtDate(c.follow_up_on)}{c.follow_up_done_at ? ' · done' : ''}
                    {!c.follow_up_done_at && me.role !== 'viewer' && <button className="ml-2 text-link hover:underline" onClick={() => done(c.id)}>Mark done</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

export default function CallsPage() {
  return (
    <TrackShell title="Calls" roles={['head', 'viewer', 'super', 'trainer']}>
      <CallLog />
    </TrackShell>
  );
}
