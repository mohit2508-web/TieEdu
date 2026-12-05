import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';

interface Detail {
  contest: { slug: string; title: string; format: string; teamSize: number; startsAt: string; endsAt: string | null; status: string; phase: string; sittingId: string | null; practiceSittingId: string | null; freezeMinutes: number };
  counts: { registered: number; submitted: number; underReview: number; invalid: number };
  live: { rank: number; board: string; members: string[]; score: number; timeMs: number; underReview: boolean }[];
}

/** One contest for the exam team: publish, watch the live (never frozen) board, publish final results. */
function Contest() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    if (id) api<Detail>(`/ops/contests/${id}`).then(setD, (e) => setError(errText(e)));
  }, [id]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);
  const act = async (path: string, ok: string) => {
    setError('');
    setMsg('');
    try {
      await api(path, { body: {} });
      setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };
  if (!d) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const c = d.contest;
  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/ops/contests" className="text-teal underline">
          ← Contests
        </Link>
      </p>
      <PageHead
        title={c.title}
        sub={`/${c.slug} · ${c.format} · ${c.teamSize > 1 ? `teams of ${c.teamSize}` : 'solo'} · starts ${fmtDate(c.startsAt)} · ${c.phase}`}
        action={
          <div className="flex flex-wrap gap-2">
            {c.status === 'draft' && (
              <button className="btn-primary" onClick={() => act(`/ops/contests/${id}/publish`, 'Published: the contest page is live and registration opens on time.')}>
                Publish
              </button>
            )}
            {c.status === 'published' && c.phase === 'ended' && (
              <button className="btn-primary" onClick={() => act(`/ops/contests/${id}/results`, 'Final results published and certificates issued.')}>
                Publish final results
              </button>
            )}
            {c.status !== 'draft' && (
              <Link className="btn-ghost" href={`/contests/${c.slug}`}>
                Public page
              </Link>
            )}
            {c.sittingId && (
              <Link className="btn-ghost" href={`/ops/sittings/${c.sittingId}/live`}>
                Control room
              </Link>
            )}
          </div>
        }
      />
      <div className="mb-4 space-y-2" aria-live="polite">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>
      <section className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Counts">
        {[
          ['Registered', d.counts.registered],
          ['Submitted', d.counts.submitted],
          ['In integrity review', d.counts.underReview],
          ['Invalid', d.counts.invalid],
        ].map(([l, n]) => (
          <div key={l} className="card p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft">{l}</p>
            <p className="text-2xl font-bold">{n}</p>
          </div>
        ))}
      </section>
      {c.phase === 'ended' && d.counts.underReview > 0 && <Notice kind="warn">Final results can be published when the {d.counts.underReview} integrity review(s) are closed (Integrity review).</Notice>}
      <section className="card mt-4 overflow-x-auto p-0" aria-labelledby="live-h">
        <h2 id="live-h" className="px-4 pt-3 font-bold">
          Live board (staff only: never frozen)
        </h2>
        <table className="table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Name</th>
              <th>Score</th>
              <th>Minutes</th>
            </tr>
          </thead>
          <tbody>
            {d.live.map((r) => (
              <tr key={`${r.rank}-${r.board}`}>
                <td className="font-mono">{r.rank}</td>
                <td>
                  {r.board}
                  {c.teamSize > 1 && <span className="block text-xs text-ink-soft">{r.members.join(', ')}</span>}
                  {r.underReview && <span className="ml-2 rounded bg-signal-soft px-1.5 text-[10px] font-semibold">in review</span>}
                </td>
                <td className="font-mono">{r.score}</td>
                <td className="font-mono">{Math.round(r.timeMs / 6000) / 10}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

export default function ContestPage() {
  return (
    <OpsShell title="Contest">
      <Contest />
    </OpsShell>
  );
}
