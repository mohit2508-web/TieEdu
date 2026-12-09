import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';
import { Empty } from '@/components/ui';
import { fmtDate } from '@/lib/api';
import { PHASE_CLS, PHASE_TEXT, type PublicContest } from '@/lib/contest';
import { serverGet } from '@/lib/server';

interface Props { contests: PublicContest[]; down: boolean }

export const getServerSideProps: GetServerSideProps<Props> = async ({ res }) => {
  const r = await serverGet<{ contests: PublicContest[] }>('/public/contests');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return { props: { contests: r.data?.contests ?? [], down: !r.data } };
};

/** Public contests (plan §4.7): open, upcoming and past. */
export default function Contests({ contests, down }: Props) {
  const open = contests.filter((c) => c.phase === 'registration' || c.phase === 'live' || c.phase === 'upcoming');
  const past = contests.filter((c) => c.phase === 'ended' || c.phase === 'final');
  const Card = ({ c }: { c: PublicContest }) => (
    <li>
      <Link href={`/contests/${c.slug}`} className="card block space-y-1 hover:border-teal">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-bold">{c.title}</span>
          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${PHASE_CLS[c.phase]}`}>{PHASE_TEXT[c.phase]}</span>
        </p>
        {c.tagline && <p className="text-sm text-ink-soft">{c.tagline}</p>}
        <p className="text-sm">
          {c.format === 'coding' ? 'Coding' : 'Quiz'} · {c.teamSize > 1 ? `teams of up to ${c.teamSize}` : 'solo'} · starts {fmtDate(c.startsAt)} · {c.entries} registered
        </p>
      </Link>
    </li>
  );
  return (
    <>
      <Head>
        <title>Contests · TiEEdu Exam</title>
        <meta name="description" content="National quizzes and coding contests on TiEEdu Exam: free to join, live leaderboards, certificates for every participant." />
      </Head>
      <PublicHeader />
      <main className="mx-auto max-w-5xl space-y-8 px-5 py-10">
        <div>
          <h1 className="text-3xl font-bold">Contests</h1>
          <p className="mt-2 max-w-2xl text-ink-soft">Quizzes and coding contests with a live leaderboard. Every attempt is checked for fairness before the final ranks; every participant gets a certificate.</p>
        </div>
        {down && <Empty>Contests are not available right now. Try again in a minute.</Empty>}
        {!down && (
          <>
            <section aria-labelledby="open-h">
              <h2 id="open-h" className="mb-3 text-xl font-bold">
                Open and upcoming
              </h2>
              {open.length ? <ul className="space-y-3">{open.map((c) => <Card key={c.slug} c={c} />)}</ul> : <Empty>No contest open right now.</Empty>}
            </section>
            {past.length > 0 && (
              <section aria-labelledby="past-h">
                <h2 id="past-h" className="mb-3 text-xl font-bold">
                  Past contests
                </h2>
                <ul className="space-y-3">{past.map((c) => <Card key={c.slug} c={c} />)}</ul>
              </section>
            )}
          </>
        )}
      </main>
      <PublicFooter />
    </>
  );
}
