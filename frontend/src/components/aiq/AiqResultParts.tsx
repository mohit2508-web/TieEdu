import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { ResultView, TOPIC_LABEL, aiqUpdateMe } from '@/lib/aiqApi';
import { bandById, bandOf } from '@/lib/aiqScale';

/**
 * Results-day pieces (AIQ_NEXT_LEVEL_PLAN.md Phase 4): the reveal, the topic
 * comparison with India, what to learn next, the top-1% unlock note and the
 * public-page switch.
 */

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * §4.1 The reveal, once per result on this device: the score counts up, the
 * band appears, then the ranks. Skippable; no motion for reduced-motion users.
 */
export const Reveal: React.FC<{ r: ResultView; onDone: () => void }> = ({ r, onDone }) => {
  const band = bandById(r.band) || bandOf(r.score);
  const [n, setN] = useState(0);
  const [step, setStep] = useState(0);
  const done = useRef(false);
  const finish = () => { if (!done.current) { done.current = true; onDone(); } };

  useEffect(() => {
    if (reduced()) { setN(r.score); setStep(3); return; }
    const t0 = performance.now();
    const D = 2200;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / D);
      setN(Math.round(r.score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
      else { setStep(1); window.setTimeout(() => setStep(2), 900); window.setTimeout(() => setStep(3), 1800); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [r.score]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const ring = 2 * Math.PI * 120;
  const top = r.percentile !== null ? Math.max(0.1, Math.round((100 - r.percentile) * 10) / 10) : null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Your AIQ" className="fixed inset-0 z-[60] grid place-items-center bg-[#0B0D14]/97 px-4">
      <div className="w-full max-w-md text-center">
        <p className={aiqEyebrow}>AIQ India 2027 · your result</p>
        <div className="relative mx-auto mt-6 h-64 w-64">
          <svg viewBox="0 0 280 280" className="h-64 w-64 -rotate-90" aria-hidden="true">
            <circle cx="140" cy="140" r="120" fill="none" stroke="rgba(245,243,238,0.1)" strokeWidth="16" />
            <circle cx="140" cy="140" r="120" fill="none" stroke={band.color} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${(n / r.max_score) * ring} ${ring}`} />
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <div>
              <p className="font-display text-7xl font-extrabold tabular-nums leading-none" aria-live="polite">{n}</p>
              <p className="mt-1 text-sm text-[#A3A8B8]">AIQ out of {r.max_score}</p>
            </div>
          </div>
        </div>
        <p className={`mt-6 font-display text-3xl font-extrabold transition-opacity duration-700 ${step >= 1 ? 'opacity-100' : 'opacity-0'}`} style={{ color: band.color }}>
          You&apos;re an {band.name}
        </p>
        <div className={`mt-4 grid grid-cols-3 gap-2 transition-opacity duration-700 ${step >= 2 ? 'opacity-100' : 'opacity-0'}`}>
          {[['India', r.rank_national], [r.state, r.rank_state], ['Institution', r.rank_institution]].map(([l, v]) => (
            <div key={String(l)} className="rounded-xl bg-white/5 px-2 py-3">
              <p className="truncate text-xs uppercase tracking-wider text-[#A3A8B8]">{l}</p>
              <p className="font-display text-2xl font-extrabold">{v ? `#${Number(v).toLocaleString('en-IN')}` : '—'}</p>
            </div>
          ))}
        </div>
        {top !== null && <p className={`mt-3 text-[#C9CCD6] transition-opacity duration-700 ${step >= 2 ? 'opacity-100' : 'opacity-0'}`}>Top {top}% of your track in India</p>}
        <button type="button" onClick={finish} className={`${step >= 3 ? aiqBtn : aiqBtnGhost} mt-8`}>{step >= 3 ? 'See my full report' : 'Skip'}</button>
      </div>
    </div>
  );
};

/**
 * §4.2 Topics: you vs India. A meter list (one row per topic): your accuracy as
 * the bar, the national average of your track as a tick, both figures as text.
 */
export const TopicsVsIndia: React.FC<{ r: ResultView }> = ({ r }) => {
  const rows = Object.entries(r.topics).map(([t, v]) => ({
    id: t,
    label: TOPIC_LABEL[t] || t,
    you: Math.round((v.correct / Math.max(1, v.total)) * 100),
    right: v.correct,
    total: v.total,
    india: r.national?.topics?.[t] ?? null,
  }));
  const hasIndia = rows.some((x) => x.india !== null);
  return (
    <div className={`${aiqCard} mt-4 p-6`}>
      <h2 className="font-display text-xl font-extrabold">Your topics{hasIndia ? ' vs India' : ''}</h2>
      {hasIndia && (
        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#C9CCD6]" aria-hidden="true">
          <span className="flex items-center gap-2"><span className="h-2 w-6 rounded-full bg-[#F84109]" />You</span>
          <span className="flex items-center gap-2"><span className="h-3 w-0.5 rounded bg-[#F5F3EE]" />India average, {r.track} track</span>
        </div>
      )}
      <ul className="mt-4 space-y-4">
        {rows.map((x) => (
          <li key={x.id} title={`${x.label}: you ${x.you}% (${x.right} of ${x.total})${x.india !== null ? `, India ${x.india}%` : ''}`}>
            <div className="flex flex-wrap justify-between gap-x-3 text-sm">
              <span className="font-semibold">{x.label}</span>
              <span className="tabular-nums text-[#C9CCD6]">
                {x.right}/{x.total} · <b className="text-[#F5F3EE]">{x.you}%</b>{x.india !== null ? <> · India {x.india}%</> : null}
              </span>
            </div>
            <div className="relative mt-1.5 h-2.5 rounded-full bg-white/10" aria-hidden="true">
              <div className="h-2.5 rounded-full bg-[#F84109]" style={{ width: `${Math.max(x.you ? 2 : 0, x.you)}%` }} />
              {x.india !== null && <span className="absolute -top-1 h-[18px] w-0.5 rounded bg-[#F5F3EE] ring-2 ring-[#121520]" style={{ left: `calc(${x.india}% - 1px)` }} />}
            </div>
          </li>
        ))}
      </ul>
      {r.national && (
        <p className="mt-4 text-sm text-[#A3A8B8]">India average AIQ in your track: <b className="text-[#F5F3EE]">{r.national.avg_score}</b> across {r.national.students.toLocaleString('en-IN')} students.</p>
      )}
    </div>
  );
};

const LEARN: Record<string, string> = {
  basics: 'how machines learn from examples and what generative AI is',
  daily_life: 'where AI already works around you, in India and the world',
  prompting: 'how to ask AI good questions and check its answers',
  ethics: 'bias, made-up answers, deepfakes and privacy',
  news: 'the AI launches, laws and missions in the news',
};

/** §4.2 What to learn next: the two weakest topics, then AI.FIRST. */
export const LearnNext: React.FC<{ r: ResultView }> = ({ r }) => {
  const weak = Object.entries(r.topics)
    .map(([t, v]) => ({ t, pct: v.correct / Math.max(1, v.total) }))
    .filter((x) => x.pct < 1)
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 2);
  const elite = r.badge === 'elite';
  return (
    <div className={`${aiqCard} mt-4 p-6`}>
      <p className={aiqEyebrow}>What to learn next</p>
      {elite ? (
        <>
          <h2 className="mt-2 font-display text-xl font-extrabold">Top 1% of India: AI.FIRST is free for you</h2>
          <p className="mt-2 text-[#C9CCD6]">As promised, the top 1% get TiEEdu&apos;s AI.FIRST course free. We will add it to this account and email you when it is ready.</p>
        </>
      ) : weak.length ? (
        <>
          <h2 className="mt-2 font-display text-xl font-extrabold">Grow your AIQ where it counts</h2>
          <ul className="mt-3 space-y-2">
            {weak.map((w) => (
              <li key={w.t} className="text-[#E3E5EB]">
                <b>{TOPIC_LABEL[w.t] || w.t}</b>: learn {LEARN[w.t] || 'the key ideas'}. <Link href={`/aiq/syllabus#${w.t}`} className="font-semibold text-[#FF6A3D] underline">Read the key ideas</Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <h2 className="mt-2 font-display text-xl font-extrabold">A perfect paper. Take it further.</h2>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <Link href="/courses/ai-first" className={elite ? aiqBtn : aiqBtnGhost}>See AI.FIRST</Link>
        <Link href="/courses" className={aiqBtnGhost}>Free courses</Link>
      </div>
    </div>
  );
};

/** §4.3 The public result page switch (off by default). */
export const PublicSwitch: React.FC<{ r: ResultView; onChange: (v: boolean) => void }> = ({ r, onChange }) => {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = typeof window !== 'undefined' && r.public_path ? `${window.location.origin}${r.public_path}` : '';
  const minor = r.track !== 'college';
  const toggle = async (v: boolean) => {
    setBusy(true);
    try { await aiqUpdateMe({ result_public: v }); onChange(v); } catch { /* keep the old state */ } finally { setBusy(false); }
  };
  return (
    <div className={`${aiqCard} mt-4 p-6`}>
      <p className={aiqEyebrow}>Public result page</p>
      <label className="mt-3 flex items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-[#F84109]" checked={!!r.result_public} disabled={busy} onChange={(e) => toggle(e.target.checked)} />
        <span>
          <b>Make my result page public</b>
          <span className="block text-sm text-[#C9CCD6]">
            Anyone with the link sees your score, your AIQ Scale title, your rank and your institution, with a link to verify your certificate.
            {minor ? ' You appear by first name and initial only.' : ' Your name shows as on the leaderboards.'} Never your email or phone. You can turn it off any time.
          </span>
        </span>
      </label>
      {r.result_public && url && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/15 bg-[#0B0D14] p-2">
          <code className="flex-1 truncate px-2 text-sm">{url}</code>
          <button type="button" className="rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/20"
            onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } }}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
    </div>
  );
};
