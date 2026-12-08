import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, BadgeChip, Countdown, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, useNow } from '@/components/aiq/AiqUi';
import { AddToCalendar, CountdownPhrase } from '@/components/aiq/AiqLandingParts';
import { AmbassadorCard, DailyCalendar, Lobby, WarmupCard, isLobbyTime } from '@/components/aiq/AiqDashboardParts';
import { AiqBanner } from '@/components/aiq/AiqBanner';
import { AIQ_DATES, AiqApiError, AiqMe, BADGE_LABEL, DailyView, aiqAnswerDaily, aiqDaily, aiqMe, aiqUpdateMe } from '@/lib/aiqApi';

const TRACK_NAME: Record<string, string> = { junior: 'Junior · Class 8–10', senior: 'Senior · Class 11–12', college: 'College' };

const DailyCard: React.FC = () => {
  const [d, setD] = useState<DailyView | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { aiqDaily().then(setD).catch(() => setD(null)); }, []);
  if (!d) return null;
  if (!d.available || !d.question) {
    return (
      <div className={`${aiqCard} p-6`}>
        <p className={aiqEyebrow}>Today&apos;s AI question</p>
        <p className="mt-3 text-[#40566D]">{d.day < '2026-11-26' ? 'Daily questions start on 26 November.' : 'No question today. Come back tomorrow!'}</p>
      </div>
    );
  }
  const a = d.answered;
  const pick = async (i: number) => {
    setBusy(true);
    setErr('');
    try { setD(await aiqAnswerDaily(i)); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.'); } finally { setBusy(false); }
  };
  return (
    <div className={`${aiqCard} p-6`}>
      <p className={aiqEyebrow}>Today&apos;s AI question</p>
      <h2 className="mt-3 font-display text-xl font-extrabold">{d.question.text}</h2>
      {d.question.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.question.image_url} alt="" className="mt-3 max-h-64 rounded-xl" />
      )}
      <div className="mt-4 grid gap-2">
        {d.question.options.map((o, i) => {
          const tone = !a ? 'border-[#D7DEE8] hover:border-[#305EFF]' : i === a.correct_index ? 'border-[#059669] bg-[#059669]/10' : i === a.choice ? 'border-[#305EFF] bg-[#305EFF]/10' : 'border-[#EDF1F6] opacity-70';
          return (
            <button key={i} type="button" disabled={!!a || busy} onClick={() => pick(i)} className={`min-h-[48px] rounded-xl border-2 px-4 py-3 text-left transition ${tone}`}>
              <span className="mr-2 font-bold text-[#5B6B7F]">{String.fromCharCode(65 + i)}.</span>{o}
            </button>
          );
        })}
      </div>
      {a && (
        <>
          <p className="mt-4 text-sm text-[#40566D]"><b className={a.correct ? 'text-[#047857]' : 'text-[#C2410C]'}>{a.correct ? 'Correct!' : 'Not quite.'}</b> {a.explanation}</p>
          {d.stats && (
            <p className="mt-3 text-sm font-semibold text-[#A16207]">
              {d.stats.percent_right}% of {d.stats.answered.toLocaleString('en-IN')} students got this right.
            </p>
          )}
          {d.share_path && (
            <a
              className={`${aiqBtnGhost} mt-4`}
              target="_blank"
              rel="noopener noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`${a.correct ? "I cracked today's AIQ question." : "Today's AIQ question got me."}${d.stats ? ` ${100 - d.stats.percent_right}% of students got it wrong.` : ''} Can you get it right? ${window.location.origin}${d.share_path}`)}`}
            >
              Challenge a friend on WhatsApp
            </a>
          )}
        </>
      )}
      {err && <p role="alert" className="mt-3 text-sm text-[#C2410C]">{err}</p>}
    </div>
  );
};

export default function AiqDashboard() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [me, setMe] = useState<AiqMe | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const lobbyNow = useNow(30_000);

  const load = useCallback(() => {
    aiqMe()
      .then((m) => { if (!m.registered) router.replace('/aiq/register'); else setMe(m); })
      .catch((e) => setError(e instanceof AiqApiError ? e.message : 'Could not load your AIQ dashboard.'));
  }, [router]);

  // Waiting for results (§4.1): check once a minute, so the card flips at 3:30 by itself.
  const waiting = me?.attempt?.status === 'submitted' && !me.attempt.result && !me.attempt.dry_run;
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(load, 60_000);
    return () => window.clearInterval(t);
  }, [waiting, load]);

  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace(`/login?next=${encodeURIComponent('/aiq/dashboard')}`); return; }
    load();
  }, [user, loading, load, router]);

  if (error) return <AiqShell><p className="mx-auto max-w-xl px-4 py-20 text-center text-[#C2410C]">{error}</p></AiqShell>;
  if (!me || !me.registration) return <AiqShell><div className="mx-auto max-w-5xl px-4 py-16"><div className={`${aiqCard} h-64 animate-pulse`} /></div></AiqShell>;

  const reg = me.registration;
  const clock = lobbyNow;
  const att = me.attempt;
  const first = reg.name.split(' ')[0];
  const shareText = `I'm taking AIQ India 2027, India's national AI quiz for students. Free, 25 minutes, Friday 1 Jan (New Year’s Day). What's your AIQ? ${me.referral!.link}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(me.referral!.link); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };
  const toggle = async (k: 'show_name' | 'consent_contact', v: boolean) => {
    try { await aiqUpdateMe({ [k]: v }); load(); } catch { /* ignore */ }
  };

  let testCard: React.ReactNode;
  let revealed = true;
  if (att?.result) {
    try { revealed = !!localStorage.getItem(`aiq_revealed_${att.result.score}_${att.result.rank_national ?? ''}`); } catch { revealed = true; }
  }
  if (att?.result && !revealed) {
    // Keep the moment for the result page's reveal; no score here yet.
    testCard = (
      <>
        <p className={aiqEyebrow}>Results are out</p>
        <h2 className="mt-2 font-display text-4xl font-extrabold">Your AIQ is ready, {first}.</h2>
        <p className="mt-2 text-[#40566D]">Your score, your title on the AIQ Scale and your rank in India.</p>
        <Link href="/aiq/result" className={`${aiqBtn} mt-5`}>Reveal my AIQ</Link>
      </>
    );
  } else if (att?.result) {
    testCard = (
      <>
        <p className={aiqEyebrow}>Your AIQ</p>
        <p className="mt-2 font-display text-7xl font-extrabold text-[#305EFF]">{att.result.score}<span className="text-2xl text-[#5B6B7F]"> / {att.result.max_score}</span></p>
        {att.result.rank_national && <p className="mt-2 text-lg">National rank <b>#{att.result.rank_national.toLocaleString('en-IN')}</b> · top {Math.max(0.1, Math.round((100 - (att.result.percentile || 0)) * 10) / 10)}%</p>}
        <Link href="/aiq/result" className={`${aiqBtn} mt-5`}>See my full report</Link>
      </>
    );
  } else if (att?.status === 'submitted') {
    testCard = (
      <>
        <p className={aiqEyebrow}>Test submitted</p>
        <h2 className="mt-2 font-display text-3xl font-extrabold">Well done, {first}!</h2>
        <p className="mt-2 text-[#40566D]">You answered {att.answered} of 25. Results and your AIQ are announced live at 3:30 pm. The Grand Finale starts at 4:30 pm.</p>
        {!att.dry_run && <div className="mt-5"><Countdown target="2027-01-01T15:30:00+05:30" size="md" label="Results in" /></div>}
      </>
    );
  } else if (att?.status === 'open') {
    testCard = (
      <>
        <p className={aiqEyebrow}>Test in progress</p>
        <h2 className="mt-2 font-display text-3xl font-extrabold">Your test is running</h2>
        <Link href="/aiq/test" className={`${aiqBtn} mt-5`}>Resume the test</Link>
      </>
    );
  } else if (me.can_start) {
    testCard = (
      <>
        <p className={aiqEyebrow}>The test is open</p>
        <h2 className="mt-2 font-display text-3xl font-extrabold">It&apos;s time, {first}.</h2>
        <p className="mt-2 text-[#40566D]">25 questions, 25 minutes. Start by 1:35 pm.</p>
        <Link href="/aiq/test" className={`${aiqBtn} mt-5`}>Start the test</Link>
      </>
    );
  } else if (me.phase === 'scoring' || me.phase === 'results') {
    testCard = (
      <>
        <p className={aiqEyebrow}>Test closed</p>
        <p className="mt-2 text-[#40566D]">The test window for AIQ India 2027 has closed.</p>
        <Link href="/aiq/leaderboard" className={`${aiqBtnGhost} mt-5`}>See the leaderboard</Link>
      </>
    );
  } else {
    testCard = (
      <>
        <CountdownPhrase className="mb-3 text-lg" />
        <Countdown target={AIQ_DATES.test_opens} label="Your test opens in" />
        <AddToCalendar className="mt-5" />
      </>
    );
  }

  return (
    <>
      <Head>
        <title>My AIQ — AIQ India 2027 | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-5xl px-4 pb-20 pt-10 sm:px-6">
          {router.query.welcome && (
            <p role="status" className="mb-6 rounded-xl border border-[#059669]/40 bg-[#059669]/10 px-4 py-3 font-semibold text-[#047857]">You&apos;re registered for AIQ India 2027. See you on 1 January!</p>
          )}
          <AiqBanner className="mb-6" />
          {!att && clock !== null && isLobbyTime(clock) && <div className="mb-8"><Lobby canStart={!!me.can_start} firstName={first} /></div>}
          <p className={aiqEyebrow}>AIQ India 2027 · {TRACK_NAME[reg.track]}</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold">You&apos;re in, {first}.</h1>
          <p className="mt-1 text-[#5B6B7F]">{reg.institution_name} · {reg.city}</p>

          <div className="mt-8 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div className={`${aiqCard} p-6`}>{testCard}</div>
            <div className={`${aiqCard} p-6`}>
              <p className={aiqEyebrow}>Get ready</p>
              <ul className="mt-3 space-y-3">
                <li className="flex items-center justify-between gap-3"><span>Daily AI streak</span><b className="font-display text-2xl">{me.daily?.streak ?? 0} <span className="text-sm font-semibold text-[#5B6B7F]">days</span></b></li>
                <li className="flex items-center justify-between gap-3"><span>Daily questions answered</span><b className="font-display text-2xl">{me.daily?.answered ?? 0}</b></li>
              </ul>
              <Link href="/aiq/practice" className={`${aiqBtnGhost} mt-5 w-full`}>Take the free practice test</Link>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <DailyCard />
            <div className={`${aiqCard} p-6`}>
              <p className={aiqEyebrow}>Bring your squad</p>
              <h2 className="mt-2 font-display text-xl font-extrabold">Invite friends, earn Squad Leader</h2>
              <p className="mt-1 text-sm text-[#40566D]">5 friends who take the test = the Squad Leader badge.</p>
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-2">
                <code className="flex-1 truncate px-2 text-sm">{me.referral!.link}</code>
                <button type="button" onClick={copy} className="rounded-lg bg-[#EEF2F8] px-3 py-2 text-sm font-semibold hover:bg-[#E2E8F0]">{copied ? 'Copied' : 'Copy'}</button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a className={aiqBtn} href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
              </div>
              <p className="mt-4 text-sm text-[#5B6B7F]"><b className="text-[#021C29]">{me.referral!.joined}</b> joined with your link · <b className="text-[#021C29]">{me.referral!.tested}</b> took the test</p>
            </div>
          </div>

          {me.daily && <div className="mt-4"><DailyCalendar daily={me.daily} /></div>}

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <WarmupCard />
            <AmbassadorCard />
          </div>

          <div className={`${aiqCard} mt-4 p-6`}>
            <p className={aiqEyebrow}>Your badges</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(me.badges || []).length ? (me.badges || []).map((b) => <BadgeChip key={b} id={b} label={BADGE_LABEL[b] || b} />) : <span className="text-[#40566D]">Answer the daily question 7 days in a row for your first badge.</span>}
            </div>
          </div>

          <div className={`${aiqCard} mt-4 space-y-3 p-6 text-sm`}>
            <p className={aiqEyebrow}>Preferences</p>
            {reg.track === 'college' && (
              <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[#305EFF]" checked={reg.show_name} onChange={(e) => toggle('show_name', e.target.checked)} />Show my full name on public leaderboards</label>
            )}
            <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[#305EFF]" checked={reg.consent_contact} onChange={(e) => toggle('consent_contact', e.target.checked)} />Hear from AIQ partners about scholarships, courses and internships</label>
          </div>
        </div>
      </AiqShell>
    </>
  );
}
