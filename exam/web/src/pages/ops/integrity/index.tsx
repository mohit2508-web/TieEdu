import Link from 'next/link';
import { useEffect, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Empty, Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { ShieldAlert } from 'lucide-react';

interface Item { attemptId: string; name: string; examId: string; exam: string; rating: 'green' | 'amber' | 'red'; points: number; status: string; stage: string; votes: number; canVote: boolean; computedAt: string; decidedAt: string | null }
interface Queue { items: Item[]; appeals: { appealId: string; attemptId: string; name: string; examId: string; at: string }[] }

const STAGE: Record<string, string> = {
  needs_review: 'Needs a reviewer',
  needs_second: 'Needs a second reviewer',
  escalated: 'Reviewers disagreed: Proctor Lead decides',
  cleared: 'Cleared',
  invalid: 'Invalid',
};
const DOT: Record<Item['rating'], string> = { green: 'bg-ok', amber: 'bg-signal', red: 'bg-danger' };

/** Integrity review queue (plan §7.4): red first. A computer only flags; people decide. */
function Integrity() {
  const [show, setShow] = useState<'open' | 'decided'>('open');
  const [q, setQ] = useState<Queue | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setQ(null);
    api<Queue>(`/ops/integrity?show=${show}`).then(setQ, (e) => setError(errText(e)));
  }, [show]);

  return (
    <>
      <PageHead icon={ShieldAlert} title="Integrity review" sub="Amber: one person can clear it. Marking an attempt invalid always needs two people; if they disagree, a Proctor Lead decides." />
      {error && <Notice kind="error">{error}</Notice>}
      {q && q.appeals.length > 0 && (
        <section className="card mb-4 space-y-2 border-signal" aria-labelledby="appeals-h">
          <h2 id="appeals-h" className="font-bold">
            Appeals waiting ({q.appeals.length})
          </h2>
          <ul className="space-y-1 text-sm">
            {q.appeals.map((a) => (
              <li key={a.appealId}>
                <Link className="text-teal underline" href={`/ops/integrity/${a.attemptId}`}>
                  {a.name} ({a.examId})
                </Link>{' '}
                · sent {fmtDate(a.at)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mb-3 flex gap-1" role="group" aria-label="Show">
        {(['open', 'decided'] as const).map((s) => (
          <button key={s} className={`rounded-full border px-3 py-1 text-sm ${show === s ? 'border-teal bg-teal text-white' : 'border-rule bg-card'}`} aria-pressed={show === s} onClick={() => setShow(s)}>
            {s === 'open' ? 'Waiting' : 'Decided'}
          </button>
        ))}
      </div>
      {!q && !error && <p className="text-sm text-ink-soft">Loading…</p>}
      {q && q.items.length === 0 && <Empty>{show === 'open' ? 'Nothing waiting for review.' : 'No decisions yet.'}</Empty>}
      {q && q.items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Exam</th>
                <th>Rating</th>
                <th>Stage</th>
                <th>{show === 'open' ? 'Rated' : 'Decided'}</th>
              </tr>
            </thead>
            <tbody>
              {q.items.map((it) => (
                <tr key={it.attemptId}>
                  <td>
                    <Link className="font-semibold text-teal underline" href={`/ops/integrity/${it.attemptId}`}>
                      {it.name}
                    </Link>
                    <p className="text-xs text-ink-soft">{it.examId}</p>
                  </td>
                  <td className="text-sm">{it.exam}</td>
                  <td className="text-sm">
                    <span className={`mr-1 inline-block h-2.5 w-2.5 rounded-full ${DOT[it.rating]}`} aria-hidden="true" />
                    {it.rating} · {it.points} pts
                  </td>
                  <td className="text-sm">
                    {STAGE[it.stage] || it.stage}
                    {show === 'open' && !it.canVote && <p className="text-xs text-ink-soft">Not for you (already reviewed, or needs a lead)</p>}
                  </td>
                  <td className="text-xs">{fmtDate(show === 'open' ? it.computedAt : it.decidedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function IntegrityPage() {
  return (
    <OpsShell title="Integrity review">
      <Integrity />
    </OpsShell>
  );
}
