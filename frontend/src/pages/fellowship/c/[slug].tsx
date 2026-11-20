import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { CalendarClock, CheckCircle2, Clock, Printer, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { MyLabCard } from '@/components/fellowship/MyLabCard';
import { MilestonesCard } from '@/components/fellowship/MilestonesCard';
import { AgentsCard } from '@/components/fellowship/AgentsCard';
import { CertificationCard } from '@/components/fellowship/CertificationCard';
import { SupportCard } from '@/components/fellowship/SupportCard';
import { MyStatus, OpenSlot, PublicProgramme, ScoreCard, fellowBook, fellowCancel, fellowMe, fellowProgramme, fellowRegister, fellowSlots, myScoreCard } from '@/lib/fellowshipApi';

/**
 * A college's Fellowship page (FELLOWSHIP_PORTAL_PLAN.md §4.3, §5).
 * Students register against their college's roll list, give consent, book an
 * entry-test slot and print their admit card. Wording follows the guarantee
 * ladder: the process is promised, outcomes are not.
 */

const IST = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const IST_DAY = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
const when = (iso: string) => `${IST.format(new Date(iso))} IST`;
const dayOf = (d: string | null) => (d ? IST_DAY.format(new Date(d)) : 'to be announced');

/** Prints only the admit card: the body class switches on a print rule in globals.css. */
const printAdmitCard = () => {
  document.body.classList.add('printing-admit-card');
  const done = () => {
    document.body.classList.remove('printing-admit-card');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
};

const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <section className={`rounded-2xl border border-line bg-[var(--bg-surface)] p-5 sm:p-6 ${className}`}>{children}</section>
);

const input = 'w-full h-11 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-base text-heading focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10';


const TRACK_NAME: Record<string, string> = { fde: 'FDE Track', development: 'Development Track', standard: 'Standard Track' };
const SECTION_NAME: Record<string, string> = { A: 'Problem-solving', B1: 'Technical fundamentals', B2: 'Coding', C: 'Learning agility' };
const DOMAIN_NAME: Record<string, string> = { networking: 'Networking', os_linux: 'OS and Linux', dbms_sql: 'DBMS and SQL', web: 'Web and full-stack', cloud_security: 'Cloud and security', python_ai: 'Python and AI basics', coding: 'Coding' };

/** The student's own score card. Only they see it; the college sees totals only. */
const ScoreCardView: React.FC<{ card: ScoreCard }> = ({ card }) => (
  <Card>
    <p className="font-mono text-xs uppercase tracking-widest text-[--text-muted]">Your entry-test result</p>
    <h2 className="font-display text-2xl font-bold text-heading mt-1">{card.track ? TRACK_NAME[card.track] : 'Track pending'}</h2>
    {card.track_score !== null && card.track_score !== undefined && (
      <p className="text-base text-body mt-1">
        TRACK Score <span className="font-display font-bold tabular-nums">{card.track_score}</span> / 100
      </p>
    )}
    <ul className="list-disc pl-5 mt-3 text-sm text-body space-y-0.5">
      {(card.reasons || []).map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
    {card.sections && (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
        {Object.entries(card.sections).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line p-3">
            <p className="text-xs text-[--text-muted]">{SECTION_NAME[k] || k}</p>
            <p className="font-display text-xl font-bold text-heading tabular-nums">{Math.round(v.pct)}%</p>
            <p className="text-xs text-[--text-muted]">weight {v.weight}%</p>
          </div>
        ))}
      </div>
    )}
    {card.domains && Object.keys(card.domains).length > 0 && (
      <div className="mt-4">
        <p className="text-sm font-semibold text-heading">By domain</p>
        <ul className="mt-2 space-y-1.5">
          {Object.entries(card.domains).map(([k, v]) => (
            <li key={k} className="text-sm">
              <div className="flex justify-between">
                <span className="text-body">{DOMAIN_NAME[k] || k}</span>
                <span className="font-semibold tabular-nums">{Math.round(v.pct)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-surface-hover overflow-hidden" aria-hidden>
                <div className="h-full bg-signal" style={{ width: `${Math.max(0, Math.min(100, v.pct))}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </div>
    )}
    <p className="text-xs text-[--text-muted] mt-4">
      Track rule {card.rule?.version}: FDE needs TRACK {card.rule?.fde.track}, coding {card.rule?.fde.coding} and Python and AI {card.rule?.fde.python_ai}; Development needs TRACK {card.rule?.development.track}, coding {card.rule?.development.coding} and web {card.rule?.development.web}. You can move up at the week-4 and week-8 reviews.
    </p>
  </Card>
);

const Register: React.FC<{ slug: string; data: PublicProgramme; onDone: () => void }> = ({ slug, data, onDone }) => {
  const { user } = useAuth();
  const [roll, setRoll] = useState('');
  const [name, setName] = useState(user?.name || '');
  const [branch, setBranch] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await fellowRegister(slug, { roll_no: roll, name, branch: branch || undefined, consent });
      onDone();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="font-display text-xl font-bold text-heading">Register</h2>
      <p className="text-sm text-[--text-muted] mt-1">
        Signed in as <span className="font-semibold text-body">{user?.email}</span>. Use the email your college has on record; if it differs, your College Advisor will check your registration by hand.
      </p>
      <form onSubmit={submit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-sm font-semibold text-heading">
          University roll number
          <input className={`${input} mt-1 font-mono`} value={roll} onChange={(e) => setRoll(e.target.value)} required maxLength={40} autoComplete="off" />
        </label>
        <label className="text-sm font-semibold text-heading">
          Full name as in college records
          <input className={`${input} mt-1`} value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
        </label>
        {data.programme.branches.length > 0 && (
          <label className="text-sm font-semibold text-heading sm:col-span-2">
            Branch
            <select className={`${input} mt-1`} value={branch} onChange={(e) => setBranch(e.target.value)}>
              <option value="">Choose your branch</option>
              {data.programme.branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="sm:col-span-2 rounded-xl border border-line bg-app-warm p-4">
          <p className="text-sm font-semibold text-heading flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Your consent
          </p>
          <ul className="list-disc pl-5 mt-2 space-y-1 text-sm text-body">
            {data.consent.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <label className="flex items-start gap-2 mt-3 text-sm font-semibold text-heading">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />I have read this and I agree.
          </label>
        </div>
        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy || !consent} className="btn btn-primary px-6 h-11 text-base focus-ring">
            {busy ? 'Registering…' : 'Register'}
          </button>
          {error && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {error}
            </p>
          )}
        </div>
      </form>
    </Card>
  );
};

const Booking: React.FC<{ slug: string; data: PublicProgramme; me: MyStatus; onChange: (m: MyStatus) => void }> = ({ slug, data, me, onChange }) => {
  const [slots, setSlots] = useState<OpenSlot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setSlots((await fellowSlots(slug)).slots);
    } catch (e: any) {
      setError(e.message);
    }
  }, [slug]);
  useEffect(() => {
    void load();
  }, [load]);

  const book = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      onChange(await fellowBook(slug, id));
      await load();
    } catch (e: any) {
      setError(e.message);
      await load();
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    if (!window.confirm('Cancel your test slot? You will need to book another one.')) return;
    setBusy(true);
    try {
      onChange(await fellowCancel(slug));
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="font-display text-xl font-bold text-heading flex items-center gap-2">
        <CalendarClock className="w-5 h-5" /> Entry test slot
      </h2>
      <p className="text-sm text-[--text-muted] mt-1">
        The test takes {data.test.minutes} minutes in your college lab, in secure mode. You can book, change or cancel until {data.test.booking_cutoff_hours} hours before your slot.
      </p>
      {me.booking && (
        <div className="mt-4 rounded-xl border border-signal/40 bg-signal-soft p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-heading">Your slot: {when(me.booking.starts_at)}</p>
            <p className="text-sm text-body">Room: {me.booking.room}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={printAdmitCard} className="btn btn-ghost px-4 text-sm focus-ring">
              <Printer className="w-4 h-4" /> Print admit card
            </button>
            <button onClick={cancel} disabled={busy} className="btn btn-ghost px-4 text-sm text-danger focus-ring">
              Cancel slot
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger mt-3">
          {error}
        </p>
      )}
      {!slots ? (
        <p className="text-sm text-[--text-muted] mt-4">Loading slots…</p>
      ) : slots.length === 0 ? (
        <p className="text-sm text-[--text-muted] mt-4">No slots are open yet. Your College Advisor will publish them; check back soon.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {slots.map((s) => {
            const mine = me.booking?.slot_id === s.slot_id;
            return (
              <li key={s.slot_id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-heading">{when(s.starts_at)}</p>
                  <p className="text-xs text-[--text-muted]">
                    {s.room} · {s.seats_left} {s.seats_left === 1 ? 'seat' : 'seats'} left
                  </p>
                </div>
                {mine ? (
                  <span className="text-sm font-bold text-success flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> Booked
                  </span>
                ) : (
                  <button onClick={() => book(s.slot_id)} disabled={busy || !s.bookable} className="btn btn-primary px-4 text-sm focus-ring">
                    {!s.bookable ? (s.seats_left === 0 ? 'Full' : 'Closed') : me.booking ? 'Change to this slot' : 'Book this slot'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
};

const AdmitCard: React.FC<{ data: PublicProgramme; me: MyStatus; email: string }> = ({ data, me, email }) =>
  me.booking && me.enrolment ? (
    <div className="admit-card hidden print:block p-8 text-black">
      <h1 className="text-2xl font-bold">Admit card · TiEEdu Fellowship entry test</h1>
      <p className="mt-1">
        {data.programme.college_name} · {data.programme.cohort_label}
      </p>
      <table className="mt-6 w-full text-left border-collapse">
        <tbody>
          {[
            ['Name', me.enrolment.name],
            ['Roll number', me.enrolment.roll_no],
            ['Branch', me.enrolment.branch || '—'],
            ['Account email', email],
            ['Slot', when(me.booking.starts_at)],
            ['Room', me.booking.room],
            ['Duration', `${data.test.minutes} minutes`],
          ].map(([k, v]) => (
            <tr key={k} className="border-b border-gray-300">
              <th className="py-2 pr-4 w-48">{k}</th>
              <td className="py-2 font-mono">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-6 list-disc pl-5 space-y-1 text-sm">
        <li>Arrive 20 minutes early with your college ID card.</li>
        <li>No phones at the desk. The test runs full screen; leaving it three times submits it automatically.</li>
        <li>Sign in with the account above. Your answers save every 30 seconds.</li>
      </ul>
    </div>
  ) : null;

export default function FellowshipCollegePage() {
  const router = useRouter();
  const slug = typeof router.query.slug === 'string' ? router.query.slug : '';
  const { user, loading } = useAuth();
  const [data, setData] = useState<PublicProgramme | null>(null);
  const [me, setMe] = useState<MyStatus | null>(null);
  const [card, setCard] = useState<ScoreCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    fellowProgramme(slug)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [slug]);

  const loadMe = useCallback(async () => {
    if (!slug || !user) return;
    try {
      setMe(await fellowMe(slug));
    } catch (e: any) {
      setError(e.message);
    }
  }, [slug, user]);
  useEffect(() => {
    void loadMe();
  }, [loadMe]);
  useEffect(() => {
    if (slug && me?.enrolment?.status === 'registered') myScoreCard(slug).then(setCard).catch(() => setCard(null));
  }, [slug, me?.enrolment?.status]);

  const p = data?.programme;
  const title = p ? `${p.college_name} · TiEEdu Fellowship` : 'TiEEdu Fellowship';
  const next = encodeURIComponent(router.asPath || `/fellowship/c/${slug}`);

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className="print:hidden mx-auto max-w-[820px] px-4 py-8 space-y-5">
        {error && !data && (
          <Card>
            <p className="text-base text-body">{error}</p>
          </Card>
        )}
        {!data && !error && <p className="text-sm text-[--text-muted]">Loading…</p>}
        {p && (
          <>
            <header>
              <p className="font-mono text-xs uppercase tracking-widest text-[--text-muted]">TiEEdu Final Year Fellowship</p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-heading mt-1">{p.college_name}</h1>
              <p className="text-base text-body mt-1">{p.cohort_label}</p>
            </header>
            <Card>
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">Entry test</dt>
                  <dd className="text-sm font-semibold text-heading flex items-center gap-1.5 mt-0.5">
                    <Clock className="w-4 h-4" /> {dayOf(p.test_date)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">Lab programme</dt>
                  <dd className="text-sm font-semibold text-heading mt-0.5">
                    {p.lab_start ? `${dayOf(p.lab_start)} to ${dayOf(p.lab_end)}` : 'to be announced'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">Fee</dt>
                  <dd className="text-sm font-semibold text-heading mt-0.5">{p.fee_inr > 0 ? `₹${p.fee_inr.toLocaleString('en-IN')}` : 'No fee for students'}</dd>
                </div>
              </dl>
              {p.intro && <p className="text-base text-body mt-4 whitespace-pre-line">{p.intro}</p>}
              <p className="text-sm text-[--text-muted] mt-4">
                How it works: an entry test places you on a track (Standard, Development or FDE). You then practise in your college lab, and you are certified if you meet the published bar. We promise the process; jobs and earnings depend on employers and are never promised.
              </p>
            </Card>

            {!p.registration_open && me?.enrolment?.status !== 'registered' ? (
              <Card>
                <p className="text-base text-body">{p.stage === 'setup' ? 'Registration opens soon. Your college will share the date.' : 'Registration for this cohort is closed.'}</p>
              </Card>
            ) : loading ? null : !user ? (
              <Card>
                <h2 className="font-display text-xl font-bold text-heading">Register for the entry test</h2>
                <p className="text-sm text-body mt-1">Sign in with your college email to register. New here? Create a free account with your college email first.</p>
                <div className="flex flex-wrap gap-3 mt-4">
                  <Link href={`/login?next=${next}`} className="btn btn-primary px-6 h-11 text-base focus-ring">
                    Sign in
                  </Link>
                  <Link href={`/signup?next=${next}`} className="btn btn-ghost px-6 h-11 text-base focus-ring">
                    Create account
                  </Link>
                </div>
              </Card>
            ) : !me ? (
              <p className="text-sm text-[--text-muted]">Loading your registration…</p>
            ) : me.enrolment?.status === 'registered' ? (
              <>
                <Card>
                  <p className="text-base font-semibold text-success flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5" /> You are registered
                  </p>
                  <p className="text-sm text-body mt-1">
                    {me.enrolment.name} · Roll <span className="font-mono">{me.enrolment.roll_no}</span>
                    {me.enrolment.branch ? ` · ${me.enrolment.branch}` : ''}
                  </p>
                </Card>
                {card?.released ? (
                  <>
                    {(p.stage === 'lab' || p.stage === 'completed') && (
                      <>
                        <MyLabCard slug={slug} />
                        <MilestonesCard slug={slug} />
                        <AgentsCard slug={slug} />
                        <CertificationCard slug={slug} />
                        <SupportCard slug={slug} />
                      </>
                    )}
                    <ScoreCardView card={card} />
                  </>
                ) : (
                  <>
                    {me.booking && (
                      <Card>
                        <h2 className="font-display text-xl font-bold text-heading">On test day</h2>
                        <p className="text-sm text-body mt-1">Open the test from a lab computer when the invigilator says so. It runs full screen.</p>
                        <Link href={`/fellowship/c/${slug}/test`} className="btn btn-primary px-6 h-11 text-base mt-3 focus-ring">
                          Go to the entry test
                        </Link>
                      </Card>
                    )}
                    <Booking slug={slug} data={data!} me={me} onChange={setMe} />
                  </>
                )}
              </>
            ) : me.request?.status === 'pending' ? (
              <Card>
                <p className="text-base font-semibold text-heading">Your registration is waiting for your College Advisor</p>
                <p className="text-sm text-body mt-1">
                  Roll <span className="font-mono">{me.request.roll_no}</span> did not match the college list automatically. You will see the result here, usually within 2 working days.
                </p>
              </Card>
            ) : (
              <>
                {me.request?.status === 'rejected' && (
                  <Card>
                    <p className="text-base font-semibold text-danger">Your last registration was not accepted</p>
                    {me.request.note && <p className="text-sm text-body mt-1">Reason: {me.request.note}</p>}
                    <p className="text-sm text-body mt-1">Fix the details below and register again, or speak to your College Advisor.</p>
                  </Card>
                )}
                <Register slug={slug} data={data!} onDone={loadMe} />
              </>
            )}
          </>
        )}
      </div>
      {data && me && user && <AdmitCard data={data} me={me} email={user.email} />}
    </>
  );
}
