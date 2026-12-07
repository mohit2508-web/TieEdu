import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, aiqInput, readCampaignParams, rememberCampaignParams } from '@/components/aiq/AiqUi';
import { CountdownPhrase } from '@/components/aiq/AiqLandingParts';
import { AiqApiError, AiqInfo, Track, aiqInfo, aiqInstitution, aiqMe, aiqRegister } from '@/lib/aiqApi';

const NEXT = '/aiq/register';

// Same rules as the server (backend/src/aiq/engine.ts), so mistakes show before submit.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function phoneOk(raw: string): boolean {
  let d = raw.replace(/[^\d]/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d);
}

const PERKS: [string, string][] = [
  ['Your AIQ score', 'Out of 200, with your AI band'],
  ['National rank', 'In India and in your state'],
  ['Signed certificate', 'For everyone who finishes the test'],
  ['₹1 Lakh+ in prizes', 'Top 15 go live with international AI speakers'],
  ['Free practice', 'A daily question and three Sunday warm-ups'],
];

const Steps: React.FC<{ at: 1 | 2 }> = ({ at }) => (
  <ol className="mt-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em]" aria-label="Registration steps">
    {['Account', 'Details', 'Done'].map((s, i) => {
      const n = i + 1;
      const done = n < at;
      const now = n === at;
      return (
        <li key={s} className="flex items-center gap-2">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] ${done ? 'bg-[#0E9F6E] text-white' : now ? 'bg-[#305EFF] text-white' : 'bg-[#EEF2F9] text-[#5B6B7F]'}`}
            aria-hidden
          >
            {done ? '✓' : n}
          </span>
          <span className={now ? 'text-[#021C29]' : 'text-[#5B6B7F]'} aria-current={now ? 'step' : undefined}>{s}</span>
          {n < 3 ? <span className="mx-1 h-px w-6 bg-[#D7DEE8] sm:w-10" aria-hidden /> : null}
        </li>
      );
    })}
  </ol>
);

const Section: React.FC<{ n: string; title: string; hint?: string; children: React.ReactNode }> = ({ n, title, hint, children }) => {
  const id = `aiq-reg-${n}`;
  return (
    <section role="group" aria-labelledby={id} className="border-t border-[#EEF2F9] pt-6">
      <h2 id={id} className="flex items-baseline gap-3 font-normal">
        <span className="font-display text-sm text-[#305EFF]">({n})</span>
        <span className="font-display text-xl tracking-[-0.02em] text-[#021C29]">{title}</span>
      </h2>
      {hint ? <p className="mt-1 text-sm text-[#5B6B7F]">{hint}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
};

const FieldError: React.FC<{ show: boolean; children: React.ReactNode }> = ({ show, children }) =>
  show ? <span className="mt-1 block text-xs font-medium text-[#B91C1C]">{children}</span> : null;

const Perks: React.FC = () => (
  <aside className="self-start rounded-[24px] bg-[#305EFF] p-6 text-white sm:p-8 lg:sticky lg:top-24">
    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-white/80 before:content-['/']">Friday 1 January 2027</p>
    <p className="mt-3 font-display text-[44px] leading-[1] tracking-[-0.04em]">What&apos;s your AIQ?</p>
    <p className="mt-3 text-white/85">25 questions · 25 minutes · from your phone. Start any time 11:00 am – 1:35 pm.</p>
    <ul className="mt-6 space-y-4">
      {PERKS.map(([t, d]) => (
        <li key={t} className="flex gap-3">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#305EFF]" aria-hidden>✓</span>
          <span>
            <span className="block font-semibold">{t}</span>
            <span className="block text-sm text-white/75">{d}</span>
          </span>
        </li>
      ))}
    </ul>
    <div className="mt-6 rounded-[14px] bg-white/10 px-4 py-3 text-sm">
      <CountdownPhrase onBlue />
      <p className="mt-1 text-white/70">Free for every student. Knowledge Partner: APD Academy.</p>
    </div>
  </aside>
);

export default function AiqRegister() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [info, setInfo] = useState<AiqInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [instLocked, setInstLocked] = useState('');
  const [f, setF] = useState({
    track: '' as Track | '',
    grade: '',
    phone: '',
    institution_name: '',
    institution_code: '',
    state: '',
    city: '',
    parent_name: '',
    parent_email: '',
    parent_consent: false,
    consent_contact: false,
    show_name: true,
  });
  const set = (k: keyof typeof f, v: any) => setF((p) => ({ ...p, [k]: v }));
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  useEffect(() => { aiqInfo().then(setInfo).catch(() => {}); }, []);

  useEffect(() => {
    if (!router.isReady) return;
    rememberCampaignParams(router.query);
    const { inst } = readCampaignParams();
    if (inst) {
      aiqInstitution(inst)
        .then((i) => {
          setInstLocked(i.name);
          setF((p) => ({ ...p, institution_code: i.code, institution_name: i.name, city: p.city || i.city, state: p.state || i.state }));
        })
        .catch(() => {});
    }
  }, [router.isReady, router.query]);

  useEffect(() => {
    if (loading) return;
    if (!user) { setChecking(false); return; }
    aiqMe()
      .then((m) => { if (m.registered) router.replace('/aiq/dashboard'); else setChecking(false); })
      .catch(() => setChecking(false));
  }, [user, loading, router]);

  const track = info?.tracks.find((t) => t.id === f.track);
  const minor = f.track === 'junior' || f.track === 'senior';
  const closed = info ? !info.registration_open : false;

  const problems = useMemo(() => {
    const p: Record<string, string> = {};
    if (!f.track) p.track = 'Choose your track.';
    else if (!f.grade) p.grade = f.track === 'college' ? 'Choose your year.' : 'Choose your class.';
    if (!phoneOk(f.phone)) p.phone = 'Enter a 10-digit Indian mobile number.';
    if (f.institution_name.trim().length < 3) p.institution_name = 'Enter your school, college or institute name.';
    if (!f.state) p.state = 'Choose your state.';
    if (f.city.trim().length < 2) p.city = 'Enter your city.';
    if (minor) {
      if (f.parent_name.trim().length < 2) p.parent_name = "Enter your parent's or guardian's name.";
      if (!EMAIL_RE.test(f.parent_email.trim())) p.parent_email = "Enter your parent's or guardian's email.";
      if (!f.parent_consent) p.parent_consent = 'A parent or guardian must tick this box.';
    }
    return p;
  }, [f, minor]);
  const show = (k: string) => !!problems[k] && (tried || !!touched[k]);
  const left = Object.keys(problems).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setTried(true);
    if (left) {
      const first = document.querySelector<HTMLElement>('[data-invalid="true"]');
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      first?.focus?.();
      return;
    }
    setBusy(true);
    const { ref, source } = readCampaignParams();
    try {
      await aiqRegister({ ...f, ref, source });
      try { localStorage.removeItem('aiq_ref'); } catch { /* ignore */ }
      router.push('/aiq/dashboard?welcome=1');
    } catch (err) {
      setError(err instanceof AiqApiError ? err.message : 'Could not register. Please try again.');
      if (err instanceof AiqApiError && err.code === 'already') router.replace('/aiq/dashboard');
    } finally {
      setBusy(false);
    }
  };

  const nextQ = useMemo(() => encodeURIComponent(NEXT), []);
  const inputCls = (k: string) => `${aiqInput} ${show(k) ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20' : ''}`;

  return (
    <>
      <Head>
        <title>Register — AIQ India 2027 | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6 sm:pt-10">
          <Link href="/aiq" className="text-sm font-semibold text-[#5B6B7F] hover:text-[#021C29]">← AIQ India 2027</Link>

          <div className="mt-6 grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:gap-12">
            <div className="min-w-0">
              <p className={aiqEyebrow}>Free registration</p>
              <h1 className="mt-3 font-display text-[44px] leading-[0.95] tracking-[-0.045em] sm:text-[64px]">
                Claim your seat<span className="text-[#305EFF]">.</span>
              </h1>
              <p className="mt-3 text-lg text-[#40566D]">One minute now. Your AIQ, rank and certificate on New Year&apos;s Day.</p>
              <Steps at={!user ? 1 : 2} />

              {loading || checking ? (
                <div className={`${aiqCard} mt-8 h-72 animate-pulse`} aria-label="Loading" />
              ) : !user ? (
                <div className={`${aiqCard} mt-8 p-6 sm:p-8`}>
                  <h2 className="font-display text-2xl tracking-[-0.03em]">First, your free TiEEdu account</h2>
                  <p className="mt-2 text-[#40566D]">
                    Your AIQ score, rank, badge and certificate live in your TiEEdu account. Create one with Google or email, and you&apos;ll come straight back here.
                  </p>
                  <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                    <Link href={`/signup?next=${nextQ}`} className={aiqBtn}>Create free account →</Link>
                    <Link href={`/login?next=${nextQ}`} className={aiqBtnGhost}>I have an account</Link>
                  </div>
                  <p className="mt-5 text-xs text-[#5B6B7F]">School students: keep a parent or guardian nearby. They need to agree in the next step.</p>
                </div>
              ) : closed ? (
                <div className={`${aiqCard} mt-8 p-6 sm:p-8`}>
                  <h2 className="font-display text-2xl tracking-[-0.03em]">Registration is closed right now</h2>
                  <p className="mt-2 text-[#40566D]">{info?.phase === 'before' ? 'Registration opens on Thursday 26 November 2026.' : 'Registration for AIQ India 2027 has closed.'}</p>
                  <Link href="/aiq" className={`${aiqBtnGhost} mt-5`}>Back to AIQ India</Link>
                </div>
              ) : (
                <form onSubmit={submit} className={`${aiqCard} mt-8 space-y-6 p-5 sm:p-8`} noValidate>
                  <div className="flex items-center gap-3 rounded-[14px] bg-[#F7F9FC] px-4 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#305EFF] font-display text-lg text-white" aria-hidden>
                      {(user.name || '?').trim().charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="block truncate font-semibold text-[#021C29]">{user.name}</span>
                      <span className="block truncate text-[#5B6B7F]">{user.email} · your certificate carries this name</span>
                    </span>
                  </div>

                  <Section n="01" title="Your track" hint="Pick the one for your class. Each track has its own paper and leaderboard.">
                    <div className="grid gap-3 sm:grid-cols-3" data-invalid={show('track') ? 'true' : undefined} tabIndex={-1}>
                      {(info?.tracks || []).map((t) => {
                        const on = f.track === t.id;
                        const [name, who] = t.label.split(' · ');
                        return (
                          <label
                            key={t.id}
                            className={`relative flex cursor-pointer flex-col rounded-[16px] border-2 p-4 transition focus-within:ring-2 focus-within:ring-[#305EFF]/30 ${on ? 'border-[#305EFF] bg-[#305EFF] text-white' : 'border-[#E2E8F0] hover:border-[#305EFF]/50'}`}
                          >
                            <input type="radio" name="track" value={t.id} checked={on} onChange={() => setF((p) => ({ ...p, track: t.id, grade: '' }))} className="sr-only" />
                            <span className="font-display text-2xl tracking-[-0.03em]">{name}</span>
                            <span className={`text-sm font-semibold ${on ? 'text-white' : 'text-[#305EFF]'}`}>{who}</span>
                            {on ? <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-bold text-[#305EFF]" aria-hidden>✓</span> : null}
                          </label>
                        );
                      })}
                    </div>
                    <FieldError show={show('track')}>{problems.track}</FieldError>

                    {track && (
                      <label className="block">
                        <span className="text-sm font-semibold">{f.track === 'college' ? 'Year' : 'Class'}</span>
                        <select className={inputCls('grade')} value={f.grade} onChange={(e) => set('grade', e.target.value)} onBlur={touch('grade')} data-invalid={show('grade') ? 'true' : undefined} required>
                          <option value="">Choose…</option>
                          {track.grades.map((g) => <option key={g} value={g}>{g}</option>)}
                        </select>
                        <FieldError show={show('grade')}>{problems.grade}</FieldError>
                      </label>
                    )}
                  </Section>

                  <Section n="02" title="About you">
                    <label className="block">
                      <span className="text-sm font-semibold">Mobile number</span>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-4 top-1/2 mt-0.5 -translate-y-1/2 text-base text-[#5B6B7F]">+91</span>
                        <input
                          className={`${inputCls('phone')} pl-14`}
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          placeholder="98765 43210"
                          maxLength={14}
                          value={f.phone}
                          onChange={(e) => set('phone', e.target.value)}
                          onBlur={touch('phone')}
                          data-invalid={show('phone') ? 'true' : undefined}
                          required
                        />
                      </div>
                      {show('phone') ? <FieldError show>{problems.phone}</FieldError> : <span className="mt-1 block text-xs text-[#5B6B7F]">For test-day reminders. One registration per number.</span>}
                    </label>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-sm font-semibold">State</span>
                        <select className={inputCls('state')} value={f.state} onChange={(e) => set('state', e.target.value)} onBlur={touch('state')} data-invalid={show('state') ? 'true' : undefined} required>
                          <option value="">Choose…</option>
                          {(info?.states || []).map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <FieldError show={show('state')}>{problems.state}</FieldError>
                      </label>
                      <label className="block">
                        <span className="text-sm font-semibold">City</span>
                        <input className={inputCls('city')} value={f.city} onChange={(e) => set('city', e.target.value)} onBlur={touch('city')} autoComplete="address-level2" data-invalid={show('city') ? 'true' : undefined} required />
                        <FieldError show={show('city')}>{problems.city}</FieldError>
                      </label>
                    </div>
                  </Section>

                  <Section n="03" title="Your school or college" hint="Use the full official name. It shows on your rank card.">
                    <label className="block">
                      <span className="text-sm font-semibold">School, college or institute</span>
                      <input
                        className={inputCls('institution_name')}
                        value={f.institution_name}
                        onChange={(e) => set('institution_name', e.target.value)}
                        onBlur={touch('institution_name')}
                        readOnly={!!instLocked}
                        placeholder="e.g. Delhi Public School, R.K. Puram"
                        data-invalid={show('institution_name') ? 'true' : undefined}
                        required
                      />
                      {instLocked ? (
                        <span className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#E8F0FB] px-3 py-1 text-xs font-semibold text-[#2950DA]">✓ Joined through {instLocked}&apos;s link</span>
                      ) : (
                        <FieldError show={show('institution_name')}>{problems.institution_name}</FieldError>
                      )}
                    </label>
                  </Section>

                  {minor && (
                    <Section n="04" title="Parent or guardian" hint="School students need a parent or guardian to agree. We send them an email about AIQ.">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                          <span className="text-sm font-semibold">Their name</span>
                          <input className={inputCls('parent_name')} value={f.parent_name} onChange={(e) => set('parent_name', e.target.value)} onBlur={touch('parent_name')} data-invalid={show('parent_name') ? 'true' : undefined} required />
                          <FieldError show={show('parent_name')}>{problems.parent_name}</FieldError>
                        </label>
                        <label className="block">
                          <span className="text-sm font-semibold">Their email</span>
                          <input className={inputCls('parent_email')} type="email" inputMode="email" autoComplete="off" value={f.parent_email} onChange={(e) => set('parent_email', e.target.value)} onBlur={touch('parent_email')} data-invalid={show('parent_email') ? 'true' : undefined} required />
                          <FieldError show={show('parent_email')}>{problems.parent_email}</FieldError>
                        </label>
                      </div>
                      <label className={`flex items-start gap-3 rounded-[14px] border p-4 ${show('parent_consent') ? 'border-[#DC2626] bg-[#FEF2F2]' : 'border-[#E2E8F0] bg-[#F7F9FC]'}`}>
                        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#305EFF]" checked={f.parent_consent} onChange={(e) => set('parent_consent', e.target.checked)} data-invalid={show('parent_consent') ? 'true' : undefined} />
                        <span className="text-sm">I am the parent or guardian. I agree to my child taking part in AIQ India 2027 and to TiEEdu using these details to run the event.</span>
                      </label>
                    </Section>
                  )}

                  <Section n={minor ? '05' : '04'} title="Your choices">
                    {f.track === 'college' && (
                      <label className="flex items-start gap-3">
                        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#305EFF]" checked={f.show_name} onChange={(e) => set('show_name', e.target.checked)} />
                        <span className="text-sm">Show my full name on public leaderboards.</span>
                      </label>
                    )}
                    <label className="flex items-start gap-3">
                      <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#305EFF]" checked={f.consent_contact} onChange={(e) => set('consent_contact', e.target.checked)} />
                      <span className="text-sm">{minor ? 'Parent: I would' : 'I would'} like to hear from AIQ partners about scholarships, courses and internships. (Optional.)</span>
                    </label>
                  </Section>

                  {error && <p role="alert" className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#B91C1C]">{error}</p>}
                  {tried && left ? (
                    <p role="alert" className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#B91C1C]">
                      {left === 1 ? 'One thing' : `${left} things`} left to fill in. They are marked in red.
                    </p>
                  ) : null}

                  <div className="sticky bottom-3 z-10 -mx-1 rounded-[14px] bg-white/90 p-1 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:p-0">
                    <button type="submit" className={`${aiqBtn} w-full text-base`} disabled={busy}>
                      {busy ? 'Registering…' : 'Register for AIQ India 2027 →'}
                    </button>
                  </div>
                  <p className="text-center text-xs text-[#5B6B7F]">
                    Free. By registering you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.
                  </p>
                </form>
              )}
            </div>

            <Perks />
          </div>
        </div>
      </AiqShell>
    </>
  );
}
