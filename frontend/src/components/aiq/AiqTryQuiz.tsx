import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { aiqBtn } from '@/components/aiq/AiqUi';
import { AIQ_SAMPLE_QUESTIONS } from '@/components/aiq/aiqContent';

/**
 * "Try one now": three sample questions, one per track, played like the real test
 * (8 points a right answer, faster breaks ties), ending in a register + challenge-a-friend screen.
 */

const POINTS = 8; // same as the real test: 25 questions x 8 = 200
const SHARE_URL = 'https://tieedu.in/aiq?src=try';

const TRACK_TONE: Record<string, { bg: string; fg: string }> = {
  Junior: { bg: '#E3F6D9', fg: '#2E6B12' },
  Senior: { bg: '#D6EEF0', fg: '#0F5E66' },
  College: { bg: '#E0E9FF', fg: '#2950DA' },
};
const toneFor = (track: string) => TRACK_TONE[track.split(' ')[0]] || TRACK_TONE.College;

const Check = () => (
  <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Cross = () => (
  <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden><path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
);

export const TryOneNow: React.FC<{ ctaHref: string; ctaLabel: string; registrations?: number | null }> = ({ ctaHref, ctaLabel, registrations }) => {
  const qs = AIQ_SAMPLE_QUESTIONS;
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState<(number | null)[]>(() => qs.map(() => null));
  const [times, setTimes] = useState<number[]>(() => qs.map(() => 0));
  const shownAt = useRef<number>(0);
  const nextRef = useRef<HTMLButtonElement>(null);
  const done = i >= qs.length;
  const right = picks.filter((p, k) => p === qs[k]?.answer).length;
  const score = right * POINTS;
  const totalSecs = times.reduce((a, b) => a + b, 0);

  useEffect(() => { shownAt.current = performance.now(); }, [i]);

  const pick = useCallback((k: number) => {
    if (done || picks[i] !== null) return;
    const secs = Math.max(0.1, (performance.now() - shownAt.current) / 1000);
    setPicks((p) => p.map((v, n) => (n === i ? k : v)));
    setTimes((t) => t.map((v, n) => (n === i ? secs : v)));
    setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 50);
  }, [done, i, picks]);

  // A–D or 1–4 to answer, Enter for next, while the quiz is on screen.
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const box = boxRef.current;
      if (!box || done) return;
      const r = box.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const key = e.key.toLowerCase();
      const n = 'abcd'.indexOf(key) >= 0 ? 'abcd'.indexOf(key) : '1234'.indexOf(key);
      if (n >= 0 && n < qs[i].options.length) { pick(n); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, i, pick, qs]);

  const restart = () => { setPicks(qs.map(() => null)); setTimes(qs.map(() => 0)); setI(0); };

  if (!qs.length) return null;

  // ---------- result ----------
  if (done) {
    const shareText = `I got ${right}/${qs.length} on the AIQ India 2027 sample questions in ${totalSecs.toFixed(1)}s. Can you beat me? Free national AI quiz on 1 Jan: ${SHARE_URL}`;
    const share = async () => {
      try {
        if (navigator.share) { await navigator.share({ title: 'AIQ India 2027', text: shareText }); return; }
      } catch { /* cancelled */ }
      window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
    };
    const line =
      right === qs.length ? 'Perfect round. You are exactly who AIQ is looking for.'
      : right === 0 ? 'Tricky, right? That is why there is a daily question and a free practice test.'
      : 'Nice start. The daily question and Sunday warm-ups will sharpen the rest.';
    return (
      <motion.div
        ref={boxRef}
        className="overflow-hidden rounded-[24px] bg-white shadow-[0_40px_80px_-40px_rgba(2,28,41,0.45)] ring-1 ring-[#E2E8F0]"
        initial={reduce ? false : { opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="relative bg-[#305EFF] px-6 pb-8 pt-7 text-center text-white sm:px-10">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-white/80">Your sample round</p>
          <div className="mt-4 flex items-end justify-center gap-3">
            <span className="font-display text-[88px] leading-[0.85] tracking-[-0.05em] sm:text-[112px]">{score}</span>
            <span className="pb-2 text-left text-sm leading-tight text-white/80">of {qs.length * POINTS}<br />points</span>
          </div>
          <div className="mt-5 flex justify-center gap-2" aria-label={`${right} of ${qs.length} right`}>
            {qs.map((q, k) => {
              const ok = picks[k] === q.answer;
              return (
                <span key={k} className={`flex h-9 w-9 items-center justify-center rounded-full ${ok ? 'bg-white text-[#0E9F6E]' : 'bg-white/20 text-white'}`}>
                  {ok ? <Check /> : <Cross />}
                </span>
              );
            })}
          </div>
          <p className="mt-4 text-sm text-white/85">{right} of {qs.length} right · {totalSecs.toFixed(1)} seconds</p>
        </div>

        <div className="px-6 py-7 text-center sm:px-10">
          <p className="font-display text-2xl tracking-[-0.03em] sm:text-3xl">{line}</p>
          <p className="mx-auto mt-3 max-w-lg text-[#40566D]">
            The real AIQ is 25 questions in 25 minutes, scored out of 200, on <b className="text-[#021C29]">Friday 1 January</b>. You get a national rank and a signed certificate.
          </p>
          <div className="mt-6 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center">
            <Link href={ctaHref} className={`${aiqBtn} text-base sm:px-8`}>{ctaLabel} →</Link>
            <button
              type="button"
              onClick={share}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] bg-[#25D366] px-6 text-sm font-semibold uppercase tracking-[0.06em] text-[#04121B] transition hover:brightness-95"
            >
              Challenge a friend
            </button>
          </div>
          {registrations ? (
            <p className="mt-4 text-sm text-[#5B6B7F]"><b className="text-[#021C29]">{registrations.toLocaleString('en-IN')}</b> students have already registered. Free, takes one minute.</p>
          ) : (
            <p className="mt-4 text-sm text-[#5B6B7F]">Free. Takes one minute.</p>
          )}
          <button type="button" onClick={restart} className="mt-3 text-sm font-semibold text-[#305EFF] underline-offset-4 hover:underline">Play again</button>
        </div>
      </motion.div>
    );
  }

  // ---------- question ----------
  const q = qs[i];
  const picked = picks[i];
  const answered = picked !== null;
  const correct = answered && picked === q.answer;
  const tone = toneFor(q.track);
  const [trackName, trackWho] = q.track.split(' · ');

  return (
    <div ref={boxRef} className="overflow-hidden rounded-[24px] bg-white shadow-[0_40px_80px_-40px_rgba(2,28,41,0.45)] ring-1 ring-[#E2E8F0]">
      {/* progress */}
      <div className="flex gap-1.5 px-5 pt-5 sm:px-8 sm:pt-7" aria-hidden>
        {qs.map((qq, k) => {
          const st = k < i ? (picks[k] === qq.answer ? 'bg-[#0E9F6E]' : 'bg-[#F87171]') : k === i ? (answered ? (correct ? 'bg-[#0E9F6E]' : 'bg-[#F87171]') : 'bg-[#305EFF]') : 'bg-[#E2E8F0]';
          return <span key={k} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${st}`} />;
        })}
      </div>

      <div className="px-5 pb-6 pt-4 sm:px-8 sm:pb-8">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold" style={{ background: tone.bg, color: tone.fg }}>
            {trackName}<span className="opacity-70">· {trackWho}</span>
          </span>
          <span className="flex items-center gap-3 text-sm tabular-nums text-[#5B6B7F]">
            <span>{i + 1}/{qs.length}</span>
            <span className="rounded-full bg-[#021C29] px-2.5 py-1 text-xs font-semibold text-white">{score} pts</span>
          </span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={i}
            initial={reduce ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? undefined : { opacity: 0, x: -24 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <h3 className="mt-4 font-display text-[26px] leading-[1.1] tracking-[-0.03em] sm:text-[34px]">{q.text}</h3>

            <div className="mt-6 grid gap-3 sm:grid-cols-2" role="group" aria-label="Choose an answer">
              {q.options.map((o, k) => {
                const isAns = k === q.answer;
                const isPick = k === picked;
                const state = !answered ? 'idle' : isAns ? 'right' : isPick ? 'wrong' : 'dim';
                const cls = {
                  idle: 'border-[#E2E8F0] bg-white hover:-translate-y-0.5 hover:border-[#305EFF] hover:shadow-[0_10px_24px_-14px_rgba(48,94,255,0.6)]',
                  right: 'border-[#0E9F6E] bg-[#ECFDF5]',
                  wrong: 'border-[#F87171] bg-[#FEF2F2]',
                  dim: 'border-[#EEF2F9] bg-white opacity-50',
                }[state];
                const badge = {
                  idle: 'bg-[#EEF2F9] text-[#305EFF] group-hover:bg-[#305EFF] group-hover:text-white',
                  right: 'bg-[#0E9F6E] text-white',
                  wrong: 'bg-[#EF4444] text-white',
                  dim: 'bg-[#EEF2F9] text-[#94A3B8]',
                }[state];
                return (
                  <motion.button
                    key={k}
                    type="button"
                    disabled={answered}
                    aria-pressed={isPick}
                    onClick={() => pick(k)}
                    animate={reduce ? undefined : state === 'wrong' ? { x: [0, -6, 6, -4, 4, 0] } : state === 'right' ? { scale: [1, 1.03, 1] } : undefined}
                    transition={{ duration: 0.4 }}
                    className={`group flex min-h-[64px] items-center gap-3 rounded-[16px] border-2 px-4 py-3 text-left text-[15px] font-medium transition duration-200 sm:text-base ${cls}`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-sm font-bold transition ${badge}`}>
                      {state === 'right' ? <Check /> : state === 'wrong' ? <Cross /> : String.fromCharCode(65 + k)}
                    </span>
                    <span className="min-w-0">{o}</span>
                  </motion.button>
                );
              })}
            </div>

            {!answered ? (
              <p className="mt-4 hidden text-xs text-[#94A3B8] sm:block">Tip: press A, B, C or D. The clock is running, like the real test.</p>
            ) : null}
          </motion.div>
        </AnimatePresence>

        <AnimatePresence>
          {answered && (
            <motion.div
              role="status"
              className={`mt-5 rounded-[16px] p-4 sm:p-5 ${correct ? 'bg-[#ECFDF5]' : 'bg-[#FFF7ED]'}`}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className={`font-display text-xl tracking-[-0.02em] ${correct ? 'text-[#047857]' : 'text-[#C2410C]'}`}>
                  {correct ? `Correct! +${POINTS} points` : 'Not quite.'}
                </p>
                <span className="text-xs tabular-nums text-[#5B6B7F]">answered in {times[i].toFixed(1)}s</span>
              </div>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#40566D]"><b className="text-[#021C29]">Why: </b>{q.explanation}</p>
              <button ref={nextRef} type="button" onClick={() => setI(i + 1)} className={`${aiqBtn} mt-4 w-full sm:w-auto`}>
                {i + 1 < qs.length ? 'Next question →' : 'See my score →'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
