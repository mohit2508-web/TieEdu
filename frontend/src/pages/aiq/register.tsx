import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, aiqInput, readCampaignParams, rememberCampaignParams } from '@/components/aiq/AiqUi';
import { AiqApiError, AiqInfo, Track, aiqInfo, aiqInstitution, aiqMe, aiqRegister } from '@/lib/aiqApi';

const NEXT = '/aiq/register';

export default function AiqRegister() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [info, setInfo] = useState<AiqInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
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

  return (
    <>
      <Head>
        <title>Register — AIQ India 2027 | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-2xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq" className="text-sm font-semibold text-[#5B6B7F] hover:text-[#021C29]">← AIQ India 2027</Link>
          <p className={`${aiqEyebrow} mt-6`}>Free registration</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold">Join AIQ India 2027</h1>
          <p className="mt-2 text-[#40566D]">Friday 1 January · 25 minutes · from your phone. Takes one minute.</p>

          {loading || checking ? (
            <div className={`${aiqCard} mt-8 h-64 animate-pulse`} aria-label="Loading" />
          ) : !user ? (
            <div className={`${aiqCard} mt-8 p-6`}>
              <h2 className="font-display text-2xl font-extrabold">First, your free TiEEdu account</h2>
              <p className="mt-2 text-[#40566D]">Your AIQ score, rank, badge and certificate live in your TiEEdu account. Create one, and you&apos;ll come straight back here.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href={`/signup?next=${nextQ}`} className={aiqBtn}>Create free account</Link>
                <Link href={`/login?next=${nextQ}`} className={aiqBtnGhost}>I have an account</Link>
              </div>
            </div>
          ) : closed ? (
            <div className={`${aiqCard} mt-8 p-6`}>
              <h2 className="font-display text-2xl font-extrabold">Registration is closed right now</h2>
              <p className="mt-2 text-[#40566D]">{info?.phase === 'before' ? 'Registration opens on Thursday 26 November 2026.' : 'Registration for AIQ India 2027 has closed.'}</p>
              <Link href="/aiq" className={`${aiqBtnGhost} mt-5`}>Back to AIQ India</Link>
            </div>
          ) : (
            <form onSubmit={submit} className={`${aiqCard} mt-8 space-y-6 p-5 sm:p-7`} noValidate>
              <p className="text-sm text-[#5B6B7F]">Registering as <b className="text-[#021C29]">{user.name}</b> ({user.email}). Your certificate will carry this name.</p>

              <fieldset>
                <legend className="font-semibold">Your track</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {(info?.tracks || []).map((t) => (
                    <label key={t.id} className={`flex cursor-pointer flex-col rounded-xl border-2 p-3 transition ${f.track === t.id ? 'border-[#305EFF] bg-[#305EFF]/10' : 'border-[#E2E8F0] hover:border-[#94A3B8]'}`}>
                      <input type="radio" name="track" value={t.id} checked={f.track === t.id} onChange={() => setF((p) => ({ ...p, track: t.id, grade: '' }))} className="sr-only" />
                      <span className="font-display text-lg font-extrabold">{t.label.split(' · ')[0]}</span>
                      <span className="text-sm text-[#5B6B7F]">{t.label.split(' · ')[1]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {track && (
                <label className="block">
                  <span className="font-semibold">{f.track === 'college' ? 'Year' : 'Class'}</span>
                  <select className={aiqInput} value={f.grade} onChange={(e) => set('grade', e.target.value)} required>
                    <option value="">Choose…</option>
                    {track.grades.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
              )}

              <label className="block">
                <span className="font-semibold">Mobile number</span>
                <input className={aiqInput} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit mobile" value={f.phone} onChange={(e) => set('phone', e.target.value)} required />
                <span className="mt-1 block text-xs text-[#5B6B7F]">For test-day reminders. One registration per number.</span>
              </label>

              <label className="block">
                <span className="font-semibold">School, college or institute</span>
                <input className={aiqInput} value={f.institution_name} onChange={(e) => set('institution_name', e.target.value)} readOnly={!!instLocked} placeholder="Full name, e.g. Delhi Public School, R.K. Puram" required />
                {instLocked && <span className="mt-1 block text-xs text-[#A16207]">Joined through {instLocked}&apos;s link</span>}
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="font-semibold">State</span>
                  <select className={aiqInput} value={f.state} onChange={(e) => set('state', e.target.value)} required>
                    <option value="">Choose…</option>
                    {(info?.states || []).map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="font-semibold">City</span>
                  <input className={aiqInput} value={f.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2" required />
                </label>
              </div>

              {minor && (
                <fieldset className="rounded-xl border border-[#D97706]/40 p-4">
                  <legend className="px-1 font-semibold text-[#A16207]">Parent or guardian</legend>
                  <p className="text-sm text-[#40566D]">School students need a parent or guardian to agree.</p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-semibold">Name</span>
                      <input className={aiqInput} value={f.parent_name} onChange={(e) => set('parent_name', e.target.value)} required />
                    </label>
                    <label className="block">
                      <span className="text-sm font-semibold">Email</span>
                      <input className={aiqInput} type="email" value={f.parent_email} onChange={(e) => set('parent_email', e.target.value)} required />
                    </label>
                  </div>
                  <label className="mt-4 flex items-start gap-3">
                    <input type="checkbox" className="mt-1 h-5 w-5 accent-[#305EFF]" checked={f.parent_consent} onChange={(e) => set('parent_consent', e.target.checked)} />
                    <span className="text-sm">I am the parent or guardian. I agree to my child taking part in AIQ India 2027 and to TiEEdu using these details to run the event.</span>
                  </label>
                </fieldset>
              )}

              <div className="space-y-3">
                {f.track === 'college' && (
                  <label className="flex items-start gap-3">
                    <input type="checkbox" className="mt-1 h-5 w-5 accent-[#305EFF]" checked={f.show_name} onChange={(e) => set('show_name', e.target.checked)} />
                    <span className="text-sm">Show my full name on public leaderboards.</span>
                  </label>
                )}
                <label className="flex items-start gap-3">
                  <input type="checkbox" className="mt-1 h-5 w-5 accent-[#305EFF]" checked={f.consent_contact} onChange={(e) => set('consent_contact', e.target.checked)} />
                  <span className="text-sm">{minor ? 'Parent: I would' : 'I would'} like to hear from AIQ partners about scholarships, courses and internships. (Optional.)</span>
                </label>
              </div>

              {error && <p role="alert" className="rounded-xl bg-[#305EFF]/10 px-4 py-3 text-sm font-semibold text-[#C2410C]">{error}</p>}

              <button type="submit" className={`${aiqBtn} w-full`} disabled={busy || !f.track}>
                {busy ? 'Registering…' : 'Register for AIQ India 2027'}
              </button>
              <p className="text-center text-xs text-[#5B6B7F]">By registering you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.</p>
            </form>
          )}
        </div>
      </AiqShell>
    </>
  );
}
