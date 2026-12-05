import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import PublicHeader from '@/components/PublicHeader';
import { Empty, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { serverGet } from '@/lib/server';

interface Board {
  contest: { slug: string; title: string; phase: string; format: string; teamSize: number; endsAt: string | null; freezeMinutes: number };
  frozen: boolean;
  final: boolean;
  rows: { rank: number; name: string; members?: string[]; score: number; minutes: number; underReview?: boolean }[];
  total: number;
}
interface Props { initial: Board }

export const getServerSideProps: GetServerSideProps<Props> = async ({ params }) => {
  const r = await serverGet<Board>(`/public/contests/${encodeURIComponent(String(params?.slug))}/board`);
  if (!r.data) return { notFound: true };
  return { props: { initial: r.data } };
};

/** The leaderboard: live, frozen for the last minutes, final after the fairness check. Refreshes every 15 s. */
export default function Leaderboard({ initial }: Props) {
  const [b, setB] = useState(initial);
  useEffect(() => {
    if (b.final) return;
    const t = setInterval(() => api<Board>(`/public/contests/${initial.contest.slug}/board`).then(setB, () => {}), 15_000);
    return () => clearInterval(t);
  }, [b.final, initial.contest.slug]);
  const team = b.contest.teamSize > 1;
  return (
    <>
      <Head>
        <title>{`Leaderboard: ${b.contest.title} · TiEEdu Exam`}</title>
      </Head>
      <PublicHeader />
      <main className="mx-auto max-w-5xl space-y-4 px-5 py-10">
        <p className="text-sm">
          <Link href={`/contests/${b.contest.slug}`} className="text-teal underline">
            ← {b.contest.title}
          </Link>
        </p>
        <h1 className="text-3xl font-bold">{b.final ? 'Final results' : 'Leaderboard'}</h1>
        <div aria-live="polite">
          {b.frozen && <Notice kind="info">The board is frozen for the last {b.contest.freezeMinutes} minutes: it shows results up to the freeze. Final ranks come after the fairness check.</Notice>}
          {!b.final && !b.frozen && b.contest.phase === 'ended' && <Notice kind="info">The contest has ended. Ranks are provisional until every attempt has been checked for fairness.</Notice>}
          {b.final && <Notice kind="ok">Final. Attempts found invalid after review are not ranked.</Notice>}
        </div>
        {b.rows.length === 0 ? (
          <Empty>No results yet. Rows appear as people finish.</Empty>
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>{team ? 'Team' : 'Name'}</th>
                  <th>Score</th>
                  <th>Time (min)</th>
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r) => (
                  <tr key={`${r.rank}-${r.name}`}>
                    <td className="font-mono font-bold">{r.rank}</td>
                    <td>
                      {r.name}
                      {team && r.members && <span className="block text-xs text-ink-soft">{r.members.join(', ')}</span>}
                      {r.underReview && <span className="ml-2 rounded bg-signal-soft px-1.5 text-[10px] font-semibold">being checked</span>}
                    </td>
                    <td className="font-mono">{r.score}</td>
                    <td className="font-mono">{r.minutes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-ink-soft">
          {b.total} ranked{b.total > b.rows.length ? `; showing the top ${b.rows.length}` : ''}. Names are the leaderboard names people chose.
        </p>
      </main>
    </>
  );
}
