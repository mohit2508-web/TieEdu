import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { Dashboard } from '@/components/track/Dashboard';
import { useCallFlow, PendingCall, reasonLabel } from '@/components/track/CallFlow';
import { Button, Card, Empty, Skeleton, toast } from '@/components/track/ui';
import { fmtDate, fmtDateTime, istToday, tget, tsend } from '@/lib/trackApi';

interface Home {
  today: string;
  sessions_today: { id: string; batch_id: string; batch_name: string; topic: string; marked: boolean }[];
  pending_calls: (PendingCall & { student_name: string })[];
  follow_ups: (PendingCall & { student_name: string })[];
  upcoming_tests: { id: string; title: string; kind: string; date: string; batch_name: string }[];
}

function TrainerHome() {
  const router = useRouter();
  const { me } = useTrack();
  const [home, setHome] = useState<Home | null>(null);
  const load = useCallback(() => tget<Home>('/home').then(setHome).catch((e) => toast(e.message, 'err')), []);
  useEffect(() => { void load(); }, [load]);
  const calls = useCallFlow(load);
  const batches = me.batches || [];

  const startClass = async (batchId: string) => {
    try {
      const r = await tsend<{ id: string }>('POST', '/sessions', { batch_id: batchId, date: istToday(), topic: '' });
      void router.push(`/track/attendance?session=${r.id}`);
    } catch (e: any) {
      toast(e.message, 'err');
    }
  };

  const doneFollowUp = async (id: string) => {
    try { await tsend('PUT', `/calls/${id}`, { follow_up_done: true }); toast('Follow-up marked done'); void load(); } catch (e: any) { toast(e.message, 'err'); }
  };

  if (!batches.length) {
    return <Empty title="No batch assigned yet">A programme head assigns batches to trainers. Once you have one, your students appear here.</Empty>;
  }

  return (
    <div className="space-y-5">
      {calls.ui}
      {!home ? <Skeleton className="h-40" /> : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title={`Today · ${fmtDate(home.today)}`}>
            <div className="space-y-2">
              {batches.map((b) => {
                const s = home.sessions_today.find((x) => x.batch_id === b.id);
                return (
                  <div key={b.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5">
                    <div>
                      <div className="text-sm font-medium text-heading">{b.name}</div>
                      <div className="text-xs text-muted">{s ? (s.marked ? 'Attendance marked' : 'Class created, attendance not marked') : 'No class logged today'}</div>
                    </div>
                    {s
                      ? <Link href={`/track/attendance?session=${s.id}`}><Button size="sm" variant={s.marked ? 'secondary' : 'primary'}>{s.marked ? 'Edit' : 'Mark'}</Button></Link>
                      : <Button size="sm" variant="primary" onClick={() => startClass(b.id)}>Mark attendance</Button>}
                  </div>
                );
              })}
            </div>
          </Card>
          <Card title={`Calls waiting for notes (${home.pending_calls.length})`}>
            {home.pending_calls.length === 0 ? <p className="text-sm text-muted">All calls have notes.</p> : (
              <ul className="space-y-2">
                {home.pending_calls.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2">
                    <div><div className="text-sm font-medium text-heading">{c.student_name}</div><div className="text-xs text-muted">{fmtDateTime(c.started_at)} · {c.spoke_to}</div></div>
                    <Button size="sm" onClick={() => calls.openNotes(c, c.student_name)}>Add notes</Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={`Follow-ups due (${home.follow_ups.length})`}>
            {home.follow_ups.length === 0 ? <p className="text-sm text-muted">Nothing due.</p> : (
              <ul className="space-y-2">
                {home.follow_ups.map((c) => (
                  <li key={c.id} className="rounded-xl bg-paper px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/track/student/${c.student_id}`} className="text-sm font-medium text-heading hover:underline">{c.student_name}</Link>
                      <span className={`text-xs ${c.follow_up_on! < home.today ? 'text-danger' : 'text-muted'}`}>{fmtDate(c.follow_up_on)}</span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-xs text-muted">{reasonLabel(c.reason_code)}{c.notes ? ` — ${c.notes}` : ''}</div>
                    <div className="mt-1.5 flex gap-2">
                      <Button size="sm" onClick={() => calls.start({ id: c.student_id, name: c.student_name })}>Call again</Button>
                      <Button size="sm" variant="ghost" onClick={() => doneFollowUp(c.id)}>Done</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {home.upcoming_tests.length > 0 && (
              <div className="mt-4 border-t border-line pt-3">
                <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Upcoming tests</div>
                {home.upcoming_tests.map((t) => <div key={t.id} className="text-sm text-body">{fmtDate(t.date)} · {t.title} <span className="text-xs text-muted">({t.kind})</span></div>)}
              </div>
            )}
          </Card>
        </div>
      )}
      <Dashboard scopeLabel={batches.length > 1 ? 'All my batches' : batches[0].name} showTrainers={false} />
    </div>
  );
}

export default function TrainerPage() {
  return (
    <TrackShell title="My batch" roles={['trainer']}>
      <TrainerHome />
    </TrackShell>
  );
}
