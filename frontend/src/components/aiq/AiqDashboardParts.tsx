import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Countdown, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, aiqInput, useNow } from '@/components/aiq/AiqUi';
import { AIQ_LIVE_YOUTUBE_ID } from '@/components/aiq/aiqContent';
import { AIQ_DATES, AiqApiError, AiqMe, AmbassadorStatus, WarmupOverview, aiqAmbassador, aiqAmbassadorApply, aiqPresence, aiqWarmups } from '@/lib/aiqApi';

/**
 * Dashboard pieces for AIQ Phase 2 (AIQ_NEXT_LEVEL_PLAN.md §2.1, §2.2, §2.4).
 */

const DOT: Record<string, { cls: string; label: string }> = {
  right: { cls: 'bg-[#3CC8B4]', label: 'answered right' },
  wrong: { cls: 'bg-[#FFB59A]', label: 'answered, not right' },
  frozen: { cls: 'border-2 border-[#6FA8FF] bg-transparent', label: 'missed, streak saved by a freeze' },
  missed: { cls: 'bg-white/10', label: 'missed' },
  today: { cls: 'border-2 border-[#F84109] bg-transparent', label: 'today, not answered yet' },
  upcoming: { cls: 'border border-white/15 bg-transparent', label: 'coming up' },
};

const short = (day: string) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

/** 24 dots, one per daily question day (§2.1). */
export const DailyCalendar: React.FC<{ daily: NonNullable<AiqMe['daily']> }> = ({ daily }) => {
  const cal = daily.calendar || [];
  if (!cal.length) return null;
  return (
    <div className={`${aiqCard} p-6`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={aiqEyebrow}>Daily question calendar</p>
        <p className="text-sm text-[#A3A8B8]"><b className="text-[#F5F3EE]">{daily.correct}</b> right of <b className="text-[#F5F3EE]">{daily.answered}</b> answered</p>
      </div>
      <ol className="mt-4 grid grid-cols-8 gap-2 sm:grid-cols-12" aria-label="Daily questions from 26 November to 19 December">
        {cal.map((c) => (
          <li key={c.day} className="flex flex-col items-center gap-1" title={`${short(c.day)}: ${DOT[c.state].label}`}>
            <span className={`h-6 w-6 rounded-full ${DOT[c.state].cls}`} aria-hidden="true" />
            <span className="text-[10px] tabular-nums text-[#A3A8B8]">{c.day.slice(8)}</span>
            <span className="sr-only">{`${short(c.day)}: ${DOT[c.state].label}`}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-[#A3A8B8]">
        One missed day a week is forgiven: your streak freezes instead of breaking.
        {daily.frozen && daily.frozen.length ? ` Freeze used on ${daily.frozen.map(short).join(', ')}.` : ''}
      </p>
    </div>
  );
};

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

/** Next or live warm-up (§2.2). */
export const WarmupCard: React.FC = () => {
  const [o, setO] = useState<WarmupOverview | null>(null);
  useNow(60_000);
  useEffect(() => { aiqWarmups().then(setO).catch(() => setO(null)); }, []);
  if (!o) return null;
  const live = o.rounds.find((r) => r.status === 'live');
  const next = o.rounds.find((r) => r.status === 'upcoming');
  const played = o.rounds.filter((r) => r.mine?.status === 'submitted' && !r.mine.dry_run);
  return (
    <div className={`${aiqCard} p-6`}>
      <p className={aiqEyebrow}>Warm-up Sundays</p>
      {live ? (
        <>
          <h2 className="mt-2 font-display text-2xl font-extrabold">{live.label} is live now</h2>
          <p className="mt-1 text-[#C9CCD6]">{o.questions} questions, {o.minutes} minutes. Open until 9 pm.</p>
          <Link href="/aiq/warmup" className={`${aiqBtn} mt-4`}>{live.mine?.status === 'submitted' ? 'See my score' : live.mine ? 'Resume' : 'Play now'}</Link>
        </>
      ) : next ? (
        <>
          <h2 className="mt-2 font-display text-2xl font-extrabold">{next.label}: {when(next.opens)}</h2>
          <p className="mt-1 text-[#C9CCD6]">{o.questions} questions in {o.minutes} minutes, 7–9 pm, with its own leaderboard. The best practice for 20 December.</p>
          <Link href="/aiq/warmup" className={`${aiqBtnGhost} mt-4`}>See the warm-ups</Link>
        </>
      ) : (
        <>
          <h2 className="mt-2 font-display text-2xl font-extrabold">The warm-ups are done</h2>
          <Link href="/aiq/warmup" className={`${aiqBtnGhost} mt-4`}>See the boards</Link>
        </>
      )}
      {played.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm text-[#C9CCD6]">
          {played.map((r) => (
            <li key={r.id}>{r.label}: <b className="text-[#F5F3EE]">{r.mine!.correct}/{r.mine!.total}</b>{r.mine!.rank ? ` · #${r.mine!.rank.rank} of ${r.mine!.rank.of}` : ''}</li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** Campus Ambassador progress and application (§2.4). */
export const AmbassadorCard: React.FC = () => {
  const [a, setA] = useState<AmbassadorStatus | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { aiqAmbassador().then(setA).catch(() => setA(null)); }, []);
  if (!a) return null;
  const pct = Math.min(100, (a.friends / a.needed) * 100);
  const app = a.application;
  const apply = async () => {
    setBusy(true);
    setErr('');
    try { setA(await aiqAmbassadorApply(note)); } catch (e) { setErr(e instanceof AiqApiError ? e.message : 'Could not apply.'); } finally { setBusy(false); }
  };
  return (
    <div className={`${aiqCard} p-6`}>
      <p className={aiqEyebrow}>Campus Ambassador</p>
      {app?.status === 'approved' ? (
        <>
          <h2 className="mt-2 font-display text-2xl font-extrabold">You&apos;re a Campus Ambassador</h2>
          <p className="mt-1 text-[#C9CCD6]">Your badge is on your profile. Keep bringing friends: the ambassador board ranks you by active friends.</p>
          <Link href="/aiq/leaderboard#ambassadors" className={`${aiqBtnGhost} mt-4`}>See the ambassador board</Link>
        </>
      ) : (
        <>
          <h2 className="mt-2 font-display text-xl font-extrabold">Bring {a.needed} active friends, lead your campus</h2>
          <p className="mt-1 text-sm text-[#C9CCD6]">A friend counts once they answer 3 daily questions, play a warm-up or take the test. Ambassadors get a badge and a place on the national ambassador board.</p>
          <div className="mt-4 flex items-center gap-3">
            <div className="h-2 flex-1 rounded-full bg-white/10"><div className="h-2 rounded-full bg-[#F2C14E]" style={{ width: `${pct}%` }} /></div>
            <span className="font-display text-lg font-extrabold tabular-nums">{a.friends}/{a.needed}</span>
          </div>
          {app?.status === 'pending' ? (
            <p className="mt-4 text-sm font-semibold text-[#9EE8DD]">Applied. We will review it within two days.</p>
          ) : app?.status === 'rejected' ? (
            <p className="mt-4 text-sm text-[#C9CCD6]">Your application was not approved this time.</p>
          ) : a.can_apply ? (
            <div className="mt-4">
              <label className="block text-sm font-semibold">Tell us in a line how you will bring your campus
                <input className={aiqInput} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. I run the coding club and will share in our class groups" />
              </label>
              <button type="button" onClick={apply} disabled={busy} className={`${aiqBtn} mt-3`}>{busy ? 'Applying…' : 'Apply now'}</button>
            </div>
          ) : null}
          {err && <p role="alert" className="mt-3 text-sm text-[#FFB59A]">{err}</p>}
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Test-day lobby (AIQ_NEXT_LEVEL_PLAN.md §3.2)
// ---------------------------------------------------------------------------

const LOBBY_FROM = new Date('2026-12-20T09:30:00+05:30').getTime();

/** True from 9:30 am on test day until the last start. */
export const isLobbyTime = (now: number, lastStart: string = AIQ_DATES.last_start) => now >= LOBBY_FROM && now <= new Date(lastStart).getTime();

export const Lobby: React.FC<{ canStart: boolean; firstName: string }> = ({ canStart, firstName }) => {
  const [here, setHere] = useState<number | null>(null);
  const [watch, setWatch] = useState(false);
  useEffect(() => {
    let alive = true;
    const ping = () => aiqPresence().then((r) => { if (alive) setHere(r.here); }).catch(() => {});
    ping();
    const t = window.setInterval(ping, 30_000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);
  return (
    <section className={`${aiqCard} overflow-hidden ring-2 ring-[#F84109]`} aria-labelledby="lobby-title">
      <div className="grid gap-0 lg:grid-cols-[1.3fr_1fr]">
        <div className="bg-black">
          {AIQ_LIVE_YOUTUBE_ID ? (
            watch ? (
              <iframe
                className="aspect-video h-full w-full"
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(AIQ_LIVE_YOUTUBE_ID)}?autoplay=1&rel=0`}
                title="AIQ India 2026 live"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <button type="button" onClick={() => setWatch(true)} className="grid aspect-video w-full place-items-center bg-[#121520] text-center">
                <span><span className="block font-display text-2xl font-extrabold">Watch the live stream</span><span className="text-sm text-[#A3A8B8]">Opening ceremony and keynote</span></span>
              </button>
            )
          ) : (
            <div className="grid aspect-video w-full place-items-center bg-[#121520] p-6 text-center text-[#A3A8B8]">The live stream link appears here on the day.</div>
          )}
        </div>
        <div className="p-6">
          <p className={aiqEyebrow}>Test-day lobby</p>
          <h2 id="lobby-title" className="mt-2 font-display text-3xl font-extrabold">{canStart ? `It's time, ${firstName}.` : `Get ready, ${firstName}.`}</h2>
          {here !== null && here > 1 && (
            <p className="mt-2 text-lg"><b className="font-display text-2xl tabular-nums text-[#F2C14E]">{here.toLocaleString('en-IN')}</b> students are here right now</p>
          )}
          {canStart ? (
            <Link href="/aiq/test" className={`${aiqBtn} mt-5 w-full`}>Start the test</Link>
          ) : (
            <div className="mt-5"><Countdown target={AIQ_DATES.test_opens} size="md" label="The test opens in" /></div>
          )}
          <ul className="mt-5 space-y-1 text-sm text-[#C9CCD6]">
            <li>Charge your phone and stay on one tab.</li>
            <li>Your answers are kept even if your internet drops.</li>
            <li><Link href="/aiq/help" className="underline">Problem? Get help</Link></li>
          </ul>
        </div>
      </div>
    </section>
  );
};
