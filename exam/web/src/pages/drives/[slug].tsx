import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Notice } from '@/components/ui';
import { api, ApiError, errText, fmtDate } from '@/lib/api';
import { serverGet } from '@/lib/server';
import { SITE_URL, ld } from '@/lib/site';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';

interface PublicDrive {
  slug: string; title: string; roleTitle: string; description: string; location: string; ctc: string; orgName: string; orgSlug: string; visibility: string;
  eligibility: { batch_years: number[]; degrees: string[]; branches: string[]; colleges: string | null; min_cgpa: number | null; max_backlogs: number | null };
  registrationOpensAt: string; registrationClosesAt: string; rounds: { seq: number; title: string; kind: string }[];
}
interface Mine {
  drive: { status: string; statusReason: string | null };
  registration: { status: string; at: string } | null;
  canRegister: string | null;
  eligibilityProblems: string[];
  consent: string;
  rounds: { roundId: string; seq: number; title: string; kind: string; status: string; admitCode: string | null; slotId: string | null; result: { decision: string | null; reason: string | null; code: string | null; releasedAt: string; scores: { score: number; max: number; percentile: number | null; sections: { key: string; title: string; score: number }[] | null } | null } | null; slots: { slotId: string; startsAt: string; minutes: number; seatsLeft: number; bookingClosed: boolean; attemptStatus: string | null; attemptId: string | null }[] }[];
}

export const getServerSideProps: GetServerSideProps<{ drive: PublicDrive; invite: string | null }> = async ({ params, query }) => {
  const invite = typeof query.invite === 'string' ? query.invite.slice(0, 100) : null;
  const r = await serverGet<PublicDrive>(`/public/drives/${encodeURIComponent(String(params?.slug ?? ''))}${invite ? `?invite=${encodeURIComponent(invite)}` : ''}`);
  if (!r.data) return { notFound: true };
  return { props: { drive: r.data, invite } };
};

function Signed({ drive, invite }: { drive: PublicDrive; invite: string | null }) {
  const [m, setM] = useState<Mine | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    api<Mine>(`/candidate/drives/${drive.slug}${invite ? `?invite=${encodeURIComponent(invite)}` : ''}`).then(setM, (e) => {
      if (e instanceof ApiError && e.status === 401) setSignedOut(true);
      else setError(errText(e));
    });
  }, [drive.slug, invite]);
  useEffect(load, [load]);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };
  const next = `/drives/${drive.slug}${invite ? `?invite=${invite}` : ''}`;
  if (signedOut)
    return (
      <div className="card space-y-3">
        <p className="font-semibold">Sign in to register</p>
        <p className="text-sm text-ink-soft">You need a free TiEEdu Exam account and a filled profile.</p>
        <div className="flex gap-2">
          <Link href={`/signup?next=${encodeURIComponent(next)}`} className="btn-primary">
            Create account
          </Link>
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn-ghost">
            Sign in
          </Link>
        </div>
      </div>
    );
  if (!m) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Checking your eligibility…</p>;
  const registered = m.registration?.status === 'registered';
  return (
    <div className="space-y-4">
      {error && <Notice kind="error">{error}</Notice>}
      {msg && <Notice kind="ok">{msg}</Notice>}
      {m.drive.statusReason && m.drive.status !== 'open' && <Notice kind="warn">{m.drive.statusReason}</Notice>}
      {!m.registration && (
        <div className="card space-y-3">
          {m.eligibilityProblems.length > 0 ? (
            <>
              <p className="font-semibold text-danger">You cannot register yet</p>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {m.eligibilityProblems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <Link href="/profile" className="btn-ghost">
                Check my profile
              </Link>
            </>
          ) : m.canRegister ? (
            <p className="text-sm">{m.canRegister}</p>
          ) : (
            <>
              <p className="font-semibold text-ok">You are eligible.</p>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>{m.consent}</span>
              </label>
              <button className="btn-primary" disabled={!consent} onClick={() => act(() => api(`/candidate/drives/${drive.slug}/register`, { body: { consent: true, invite } }), 'Registered. Now pick an exam slot.')}>
                Register (free)
              </button>
            </>
          )}
        </div>
      )}
      {m.registration?.status === 'withdrawn' && <Notice kind="info">You withdrew from this drive.</Notice>}
      {registered && (
        <div className="space-y-3">
          {m.rounds.map((r) => (
            <div key={r.roundId} className="card space-y-2">
              <p className="font-bold">
                Round {r.seq}: {r.title}
              </p>
              {r.status === 'locked' && <p className="text-sm text-ink-soft">Opens if you are shortlisted from the round before.</p>}
              {r.kind === 'interview' && r.status !== 'locked' && <p className="text-sm">The organisation will contact you with interview details.</p>}
              {r.kind === 'assessment' && (r.status === 'eligible' || r.status === 'booked') && (
                <>
                  {r.status === 'booked' && r.admitCode && (
                    <p className="text-sm">
                      Booked.{' '}
                      <Link href={`/admit/${r.roundId}`} className="font-semibold text-teal underline">
                        Admit card
                      </Link>{' '}
                      ·{' '}
                      <Link href="/exams" className="font-semibold text-teal underline">
                        Go to my exams
                      </Link>
                    </p>
                  )}
                  <p className="text-sm text-ink-soft">{r.status === 'booked' ? 'You can move to another slot until 30 minutes before your slot starts.' : 'Pick a slot:'}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {r.slots.map((s) => {
                      const mine = s.slotId === r.slotId;
                      return (
                        <button
                          key={s.slotId}
                          className={`rounded-lg border px-3 py-2 text-left text-sm ${mine ? 'border-teal bg-teal-soft' : 'border-rule bg-card hover:bg-paper'} disabled:opacity-50`}
                          disabled={mine || s.bookingClosed || s.seatsLeft === 0}
                          onClick={() => act(() => api(`/candidate/rounds/${r.roundId}/book`, { body: { slotId: s.slotId } }), 'Slot booked.')}
                          aria-pressed={mine}
                        >
                          <span className="font-semibold">{fmtDate(s.startsAt)}</span>
                          <span className="block text-xs text-ink-soft">
                            {s.minutes} min · {mine ? 'your slot' : s.bookingClosed ? 'booking closed' : s.seatsLeft === 0 ? 'full' : `${s.seatsLeft} seats left`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              {r.result && (
                <div className={`rounded-lg border p-3 text-sm ${r.result.decision === 'shortlisted' ? 'border-ok/40 bg-ok-soft' : 'border-rule bg-paper'}`}>
                  <p className="font-semibold">{r.result.decision === 'shortlisted' ? 'You are shortlisted for the next step.' : 'You were not taken forward this time.'}</p>
                  {r.result.reason && <p className="text-xs text-ink-soft">{r.result.reason}</p>}
                  {r.result.scores && (
                    <p className="mt-1">
                      Score {r.result.scores.score} / {r.result.scores.max}
                      {r.result.scores.percentile !== null && ` · better than ${r.result.scores.percentile}% of candidates`}
                      {r.result.scores.sections && r.result.scores.sections.length > 1 && (
                        <span className="block text-xs text-ink-soft">{r.result.scores.sections.map((x) => `${x.title}: ${x.score}`).join(' · ')}</span>
                      )}
                    </p>
                  )}
                  {r.result.code && (
                    <p className="mt-1 text-xs">
                      Result code <span className="font-mono">{r.result.code}</span> ·{' '}
                      <Link href={`/verify-result/${r.result.code}`} className="text-teal underline">
                        shareable proof
                      </Link>
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
          <button className="text-sm text-ink-soft underline" onClick={() => window.confirm('Withdraw from this drive? You cannot register again.') && act(() => api(`/candidate/drives/${drive.slug}/withdraw`, { body: {} }), 'You withdrew.')}>
            Withdraw from this drive
          </button>
        </div>
      )}
    </div>
  );
}

export default function DrivePage({ drive, invite }: { drive: PublicDrive; invite: string | null }) {
  const e = drive.eligibility;
  return (
    <>
      <Head>
        <title>{`${drive.title} · ${drive.orgName} · TiEEdu Exam`}</title>
        <meta name="description" content={`${drive.orgName} is hiring: ${drive.roleTitle}${drive.location ? ` in ${drive.location}` : ''}. Register free on TiEEdu Exam.`} />
        {drive.visibility === 'invite_only' && <meta name="robots" content="noindex" />}
        {drive.visibility === 'public' && <link rel="canonical" href={`${SITE_URL}/drives/${drive.slug}`} />}
        {drive.visibility === 'public' && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={ld({
              '@context': 'https://schema.org',
              '@type': 'JobPosting',
              title: drive.roleTitle || drive.title,
              description: drive.description || `${drive.orgName} is hiring through TiEEdu Exam.`,
              datePosted: drive.registrationOpensAt,
              validThrough: drive.registrationClosesAt,
              hiringOrganization: { '@type': 'Organization', name: drive.orgName, sameAs: `${SITE_URL}/c/${drive.orgSlug}` },
              ...(drive.location ? { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: drive.location, addressCountry: 'IN' } } } : { jobLocationType: 'TELECOMMUTE' }),
              directApply: true,
              url: `${SITE_URL}/drives/${drive.slug}`,
            })}
          />
        )}
      </Head>
      <PublicHeader />
      <section className="relative isolate overflow-hidden bg-navy-950 text-white">
        <div aria-hidden className="aurora opacity-70">
          <i />
          <i />
          <i />
        </div>
        <div aria-hidden className="grid-fade" />
        <div className="relative mx-auto max-w-4xl px-5 pb-10 pt-10 sm:pt-14">
          <Link href={`/c/${drive.orgSlug}`} className="inline-flex items-center gap-2 text-sm font-semibold text-brass-light hover:text-white">
            <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-xs font-bold text-white ring-1 ring-white/15">
              {drive.orgName.slice(0, 1).toUpperCase()}
            </span>
            {drive.orgName}
          </Link>
          <h1 className="mt-4 animate-fade-up text-4xl leading-tight text-white sm:text-5xl">{drive.title}</h1>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {[drive.roleTitle, drive.location, drive.ctc].filter(Boolean).map((x) => (
              <span key={x as string} className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[#D5DCE7]">
                {x}
              </span>
            ))}
          </div>
        </div>
      </section>
      <main className="mx-auto grid max-w-4xl gap-6 px-5 py-10 md:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <p className="whitespace-pre-line leading-relaxed">{drive.description}</p>
          <section className="card text-sm">
            <h2 className="text-lg">Who can register</h2>
            <ul className="mt-2 space-y-1">
              {e.batch_years.length > 0 && <li>Passing out in {e.batch_years.join(' or ')}</li>}
              {e.degrees.length > 0 && <li>Degree: {e.degrees.join(', ')}</li>}
              {e.branches.length > 0 && <li>Branch: {e.branches.join(', ')}</li>}
              {e.min_cgpa !== null && <li>CGPA {e.min_cgpa} or above</li>}
              {e.max_backlogs !== null && <li>At most {e.max_backlogs} active backlogs</li>}
              {e.colleges && <li>Only {e.colleges}</li>}
              <li>Registration open until {fmtDate(drive.registrationClosesAt)}</li>
            </ul>
          </section>
          <section className="card text-sm">
            <h2 className="font-bold">Selection process</h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              {drive.rounds.map((r) => (
                <li key={r.seq}>{r.title}{r.kind === 'assessment' ? ' (online, proctored)' : ''}</li>
              ))}
            </ol>
          </section>
          <p className="text-xs text-ink-soft">Registering is free. Nobody from TiEEdu or {drive.orgName} will ask you for money.</p>
        </div>
        <aside>
          <Signed drive={drive} invite={invite} />
        </aside>
      </main>
      <PublicFooter />
    </>
  );
}
