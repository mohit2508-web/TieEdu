import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type React from 'react';
import { Award, CalendarRange, Clock, Code2, Lightbulb, ListOrdered } from 'lucide-react';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';
import { Notice } from '@/components/ui';
import { api, ApiError, errText, fmtDate } from '@/lib/api';
import { PHASE_CLS, PHASE_TEXT, type PublicContest } from '@/lib/contest';
import { serverGet } from '@/lib/server';
import { SITE_URL, ld } from '@/lib/site';

interface Mine { boardName: string; team: { name: string; joinCode: string | null; members: string[] } | null; sittingId: string | null; practiceSittingId: string | null; certificate: { code: string; kind: string; rank: number } | null }
interface Props { contest: PublicContest }

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, res }) => {
  const r = await serverGet<{ contest: PublicContest }>(`/public/contests/${encodeURIComponent(String(params?.slug))}`);
  if (!r.data) return { notFound: true };
  res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120');
  return { props: { contest: r.data.contest } };
};

/** One contest: what it is, the rules, and registration (plan §4.7). */
export default function ContestPage({ contest: c }: Props) {
  const [mine, setMine] = useState<Mine | null | undefined>(undefined);
  const [signedIn, setSignedIn] = useState(false);
  const [form, setForm] = useState({ boardName: '', consent: false, team: 'create' as 'create' | 'join', teamName: '', joinCode: '' });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    api<{ mine: Mine | null }>(`/candidate/contests/${c.slug}`).then(
      (r) => {
        setSignedIn(true);
        setMine(r.mine);
      },
      (e) => {
        if (e instanceof ApiError && e.status === 401) setSignedIn(false);
        setMine(null);
      }
    );
  }, [c.slug]);
  useEffect(() => load(), [load]);

  const register = async () => {
    setError('');
    setMsg('');
    try {
      const r = await api<{ teamJoinCode: string | null }>(`/candidate/contests/${c.slug}/register`, {
        body: { boardName: form.boardName, consent: form.consent, ...(c.teamSize > 1 ? (form.team === 'create' ? { createTeam: form.teamName } : { joinCode: form.joinCode }) : {}) },
      });
      setMsg(r.teamJoinCode ? `Registered. Share the team code ${r.teamJoinCode} with your team-mates.` : 'Registered. See you at the start.');
      load();
    } catch (e) {
      setError(errText(e));
    }
  };
  const canRegister = c.phase === 'registration';

  return (
    <>
      <Head>
        <title>{`${c.title} · TiEEdu Exam contests`}</title>
        <meta name="description" content={c.tagline || `${c.title}: a ${c.format} contest on TiEEdu Exam.`} />
        <link rel="canonical" href={`${SITE_URL}/contests/${c.slug}`} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={c.title} />
        <meta property="og:description" content={c.tagline || `A ${c.format} contest on TiEEdu Exam. Free to join.`} />
        <meta property="og:url" content={`${SITE_URL}/contests/${c.slug}`} />
        <meta property="og:site_name" content="TiEEdu Exam" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={ld({
            '@context': 'https://schema.org',
            '@type': 'Event',
            name: c.title,
            description: c.tagline || c.description.slice(0, 300) || `A ${c.format} contest on TiEEdu Exam.`,
            startDate: c.startsAt,
            ...(c.endsAt ? { endDate: c.endsAt } : {}),
            eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
            eventStatus: 'https://schema.org/EventScheduled',
            location: { '@type': 'VirtualLocation', url: `${SITE_URL}/contests/${c.slug}` },
            organizer: { '@type': 'Organization', name: 'TiEEdu', url: SITE_URL },
            offers: { '@type': 'Offer', price: 0, priceCurrency: 'INR', availability: 'https://schema.org/InStock', url: `${SITE_URL}/contests/${c.slug}`, validFrom: c.registrationOpensAt },
            ...(c.sponsors.length ? { sponsor: c.sponsors.map((s) => ({ '@type': 'Organization', name: s.name, ...(s.url ? { url: s.url } : {}) })) } : {}),
          })}
        />
      </Head>
      <PublicHeader />
      <main className="mx-auto max-w-5xl space-y-6 px-5 py-10">
        <p className="text-sm">
          <Link href="/contests" className="back-link">
            ← All contests
          </Link>
        </p>
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal to-teal-deep px-7 py-9 text-white shadow-lift sm:px-10">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-signal/20 blur-3xl" />
          <p className="relative flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PHASE_CLS[c.phase]}`}>{PHASE_TEXT[c.phase]}</span>
            <span className="text-sm text-white/70">{c.entries} registered</span>
          </p>
          <h1 className="relative mt-3 text-3xl font-semibold sm:text-4xl">{c.title}</h1>
          {c.tagline && <p className="relative mt-2 text-lg text-white/75">{c.tagline}</p>}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
          <div className="space-y-6">
            <section className="card text-sm" aria-label="Contest details">
              <ul className="space-y-4">
                {[
                  [c.format === 'coding' ? Code2 : Lightbulb, <><strong>{c.format === 'coding' ? 'Coding contest' : 'Quiz'}</strong> · {c.teamSize > 1 ? `teams of up to ${c.teamSize} (team score = members' scores added)` : 'solo'}</>],
                  [CalendarRange, <>Registration: {fmtDate(c.registrationOpensAt)} to {fmtDate(c.registrationClosesAt)}</>],
                  [Clock, <>Starts: <strong>{fmtDate(c.startsAt)}</strong> (everyone starts together; the lobby opens 30 minutes before)</>],
                  [ListOrdered, <>Ranking: higher score first; on a tie, less time used.{c.format === 'coding' ? ' Coding answers get part marks for the tests they pass.' : ''} The board freezes for the last {c.freezeMinutes} minutes.</>],
                  [Award, <>Certificates: winner (top {c.winners}), merit (top {c.meritPercent}%), participation for everyone else who finishes fairly.</>],
                ].map(([Icon, text], k) => {
                  const I = Icon as typeof Clock;
                  return (
                    <li key={k} className="flex gap-3">
                      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-soft text-teal">
                        <I className="h-4 w-4" />
                      </span>
                      <p className="pt-1.5 leading-relaxed">{text as React.ReactNode}</p>
                    </li>
                  );
                })}
              </ul>
            </section>
            {c.description && <section className="card whitespace-pre-line text-sm leading-relaxed">{c.description}</section>}
            {c.rules && (
              <section className="card space-y-2 text-sm" aria-labelledby="rules-h">
                <h2 id="rules-h" className="text-base font-semibold">
                  Rules
                </h2>
                <p className="whitespace-pre-line leading-relaxed">{c.rules}</p>
                <p className="text-ink-soft">Every attempt is checked for fairness (copying, sharing answers, leaving the window) before the final ranks. Attempts found invalid by two reviewers are not ranked, and can be appealed once.</p>
              </section>
            )}
            {c.sponsors.length > 0 && (
              <section aria-label="Sponsors" className="text-sm">
                <p className="label">Supported by</p>
                <p className="flex flex-wrap gap-3">
                  {c.sponsors.map((s) =>
                    s.url ? (
                      <a key={s.name} href={s.url} rel="sponsored noopener noreferrer" target="_blank" className="font-semibold text-teal underline">
                        {s.name}
                      </a>
                    ) : (
                      <span key={s.name} className="font-semibold">
                        {s.name}
                      </span>
                    )
                  )}
                </p>
              </section>
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24">
            <section className="card space-y-3" aria-labelledby="you-h">
              <h2 id="you-h" className="text-lg font-semibold">
                {mine ? 'You are registered' : 'Take part'}
              </h2>
              {error && <Notice kind="error">{error}</Notice>}
              {msg && <Notice kind="ok">{msg}</Notice>}
              {mine === undefined && <p className="text-sm text-ink-soft">Loading…</p>}
              {mine && (
                <div className="space-y-2 text-sm">
                  <p>
                    Leaderboard name: <strong>{mine.boardName}</strong>
                  </p>
                  {mine.team && (
                    <p>
                      Team <strong>{mine.team.name}</strong>: {mine.team.members.join(', ')}
                      {mine.team.joinCode && (
                        <>
                          <br />
                          Team code (share it): <strong className="font-mono">{mine.team.joinCode}</strong>
                        </>
                      )}
                    </p>
                  )}
                  {mine.practiceSittingId && c.phase !== 'final' && c.phase !== 'ended' && (
                    <Link className="btn-ghost block text-center" href={`/exams/${mine.practiceSittingId}`}>
                      Practice round
                    </Link>
                  )}
                  {mine.sittingId && (c.phase === 'registration' || c.phase === 'live') && (
                    <Link className="btn-primary block text-center" href={`/exams/${mine.sittingId}`}>
                      Go to the contest lobby
                    </Link>
                  )}
                  {mine.certificate && (
                    <Link className="btn-primary block text-center" href={`/certificates?code=${mine.certificate.code}`}>
                      Your certificate ({mine.certificate.kind}, rank {mine.certificate.rank})
                    </Link>
                  )}
                </div>
              )}
              {mine === null && !signedIn && (
                <p className="text-sm">
                  <Link className="btn-primary inline-block" href={`/login?next=${encodeURIComponent(`/contests/${c.slug}`)}`}>
                    Sign in to register
                  </Link>{' '}
                  <span className="text-ink-soft">(free; new here? create an account on the sign-in page)</span>
                </p>
              )}
              {mine === null && signedIn && !canRegister && <p className="text-sm text-ink-soft">{c.phase === 'upcoming' ? `Registration opens ${fmtDate(c.registrationOpensAt)}.` : 'Registration is closed.'}</p>}
              {mine === null && signedIn && canRegister && (
                <div className="space-y-3 text-sm">
                  <label className="block">
                    <span className="font-semibold">Leaderboard name</span>
                    <span className="block text-xs text-ink-soft">Shown publicly instead of your real name. 3 to 30 letters or digits.</span>
                    <input className="input mt-1" maxLength={30} value={form.boardName} onChange={(e) => setForm({ ...form, boardName: e.target.value })} />
                  </label>
                  {c.teamSize > 1 && (
                    <fieldset className="space-y-2">
                      <legend className="font-semibold">Team</legend>
                      <label className="flex items-center gap-2">
                        <input type="radio" checked={form.team === 'create'} onChange={() => setForm({ ...form, team: 'create' })} /> Start a team
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="radio" checked={form.team === 'join'} onChange={() => setForm({ ...form, team: 'join' })} /> Join a team with its code
                      </label>
                      {form.team === 'create' ? (
                        <label className="block">
                          <span className="sr-only">Team name</span>
                          <input className="input" placeholder="Team name" maxLength={30} value={form.teamName} onChange={(e) => setForm({ ...form, teamName: e.target.value })} />
                        </label>
                      ) : (
                        <label className="block">
                          <span className="sr-only">Team code</span>
                          <input className="input font-mono uppercase" placeholder="Team code" maxLength={12} value={form.joinCode} onChange={(e) => setForm({ ...form, joinCode: e.target.value })} />
                        </label>
                      )}
                    </fieldset>
                  )}
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-1" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
                    <span>I agree that my leaderboard name, score and rank are shown publicly, and that my attempt is checked for fairness.</span>
                  </label>
                  <button className="btn-primary w-full" disabled={!form.consent || form.boardName.trim().length < 3} onClick={register}>
                    Register
                  </button>
                </div>
              )}
            </section>
            <Link className="btn-ghost block text-center" href={`/contests/${c.slug}/leaderboard`}>
              {c.phase === 'final' ? 'Final leaderboard' : 'Leaderboard'}
            </Link>
          </aside>
        </div>
      </main>
      <PublicFooter />
    </>
  );
}
