import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { CalendarDays, Code2, Lightbulb, Trophy, Users } from 'lucide-react';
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
  const Card = ({ c }: { c: PublicContest }) => {
    const Icon = c.format === 'coding' ? Code2 : Lightbulb;
    return (
      <li>
        <Link href={`/contests/${c.slug}`} className="group flex h-full flex-col rounded-2xl border border-rule/80 bg-card p-6 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
          <div className="flex items-start justify-between gap-3">
            <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-soft text-teal">
              <Icon className="h-5 w-5" />
            </span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PHASE_CLS[c.phase]}`}>
              {c.phase === 'live' && <span aria-hidden className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-danger align-middle" />}
              {PHASE_TEXT[c.phase]}
            </span>
          </div>
          <p className="mt-4 font-display text-lg font-semibold text-ink group-hover:text-teal">{c.title}</p>
          {c.tagline && <p className="mt-1 text-sm text-ink-soft">{c.tagline}</p>}
          <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-5 text-xs text-ink-soft">
            <span className="flex items-center gap-1.5">
              <Icon aria-hidden className="h-3.5 w-3.5" /> {c.format === 'coding' ? 'Coding' : 'Quiz'} · {c.teamSize > 1 ? `teams of up to ${c.teamSize}` : 'solo'}
            </span>
            <span className="flex items-center gap-1.5">
              <CalendarDays aria-hidden className="h-3.5 w-3.5" /> starts {fmtDate(c.startsAt)}
            </span>
            <span className="flex items-center gap-1.5">
              <Users aria-hidden className="h-3.5 w-3.5" /> {c.entries} registered
            </span>
          </div>
        </Link>
      </li>
    );
  };
  return (
    <>
      <Head>
        <title>Contests · TiEEdu Exam</title>
        <meta name="description" content="National quizzes and coding contests on TiEEdu Exam: free to join, live leaderboards, certificates for every participant." />
      </Head>
      <PublicHeader />
      <main className="mx-auto max-w-6xl space-y-10 px-5 py-10">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal to-teal-deep px-7 py-10 text-white shadow-lift sm:px-10">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-signal/20 blur-3xl" />
          <Trophy aria-hidden className="absolute bottom-6 right-8 hidden h-24 w-24 text-white/10 sm:block" />
          <p className="relative text-xs font-semibold uppercase tracking-[0.12em] text-signal">Quizzes and coding</p>
          <h1 className="relative mt-2 text-3xl font-semibold sm:text-4xl">Contests</h1>
          <p className="relative mt-3 max-w-2xl text-white/75">Quizzes and coding contests with a live leaderboard. Every attempt is checked for fairness before the final ranks; every participant gets a certificate.</p>
        </div>
        {down && <Empty>Contests are not available right now. Try again in a minute.</Empty>}
        {!down && (
          <>
            <section aria-labelledby="open-h">
              <h2 id="open-h" className="mb-4 text-xl font-semibold">
                Open and upcoming
              </h2>
              {open.length ? <ul className="grid gap-4 md:grid-cols-2">{open.map((c) => <Card key={c.slug} c={c} />)}</ul> : <Empty>No contest open right now.</Empty>}
            </section>
            {past.length > 0 && (
              <section aria-labelledby="past-h">
                <h2 id="past-h" className="mb-4 text-xl font-semibold">
                  Past contests
                </h2>
                <ul className="grid gap-4 md:grid-cols-2">{past.map((c) => <Card key={c.slug} c={c} />)}</ul>
              </section>
            )}
          </>
        )}
      </main>
      <PublicFooter />
    </>
  );
}
