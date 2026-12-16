import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AIQ_SAMPLE_QUESTIONS, SampleQuestion } from '@/components/aiq/aiqContent';

/**
 * "Try one now": a 3-question sample round against AIQ Bot.
 * Each play deals one random question per track and shuffles the options, so the answer
 * letter is never predictable. The question types itself, a 20-second ring timer runs,
 * AIQ Bot "thinks" and locks in, and after each answer an AI coach explains it and names the trap.
 */

const POINTS = 8; // same as the real test: 25 questions x 8 = 200
const LIMIT = 20; // seconds per question in the demo
const SHARE_URL = 'https://tieedu.in/aiq?src=try';
const LETTERS = 'ABCD';
const TRACKS = ['Junior', 'Senior', 'College'] as const;
const TRACK_INK: Record<string, string> = { Junior: '#7EE0A1', Senior: '#6FD6DF', College: '#9DB8FF' };

type Dealt = Omit<SampleQuestion, 'options'> & { options: string[]; botAt: number };

const shuffle = <T,>(a: T[]): T[] => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

/** One random question per track, options shuffled, indexes remapped. Client-only (called on click). */
const deal = (): Dealt[] =>
  TRACKS.flatMap((t) => {
    const pool = AIQ_SAMPLE_QUESTIONS.filter((q) => q.track.startsWith(t));
    if (!pool.length) return [];
    const q = pool[Math.floor(Math.random() * pool.length)];
    const order = shuffle(q.options.map((_, k) => k));
    return [{
      ...q,
      options: order.map((k) => q.options[k]),
      answer: order.indexOf(q.answer),
      trap: order.indexOf(q.trap),
      bot: order.indexOf(q.bot),
      botAt: 2.5 + Math.random() * 3.5,
    }];
  });

interface Run {
  qs: Dealt[];
  i: number;
  picks: (number | null)[]; // null = not yet, -1 = time ran out
  times: number[];
  typed: number; // characters of the question shown
  left: number; // seconds left on the clock
  why: number; // characters of the explanation shown
}

const AQ_CSS = `
@keyframes aq-flow{to{stroke-dashoffset:-44}}
@keyframes aq-pulse{0%,100%{opacity:.35;transform:scale(1)}50%{opacity:1;transform:scale(1.4)}}
@keyframes aq-blink{50%{opacity:0}}
@keyframes aq-eye{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
@keyframes aq-dot{0%,80%,100%{opacity:.25}40%{opacity:1}}
@keyframes aq-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes aq-scan{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
.aq-line{stroke-dasharray:4 7;animation:aq-flow 2.6s linear infinite}
.aq-node{transform-origin:center;transform-box:fill-box;animation:aq-pulse 2.6s ease-in-out infinite}
.aq-caret{animation:aq-blink 1s steps(1) infinite}
.aq-eye{transform-origin:center;transform-box:fill-box;animation:aq-eye 3.2s infinite}
.aq-dot{animation:aq-dot 1.2s infinite}
.aq-bob{animation:aq-bob 2.4s ease-in-out infinite}
.aq-scan{animation:aq-scan 1.8s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.aq-line,.aq-node,.aq-caret,.aq-eye,.aq-dot,.aq-bob,.aq-scan{animation:none}}
`;

const NODES: [number, number][] = [[150, 26], [300, 92], [470, 34], [640, 98], [790, 40], [140, 600], [310, 660], [480, 610], [650, 666], [800, 612]];

const NeuralBackdrop = () => (
  <svg aria-hidden viewBox="0 0 900 680" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full opacity-50">
    <g fill="none" stroke="#305EFF" strokeWidth="1.2">
      <path className="aq-line" d="M-10 70 L150 26 L300 92 L470 34 L640 98 L790 40 L910 86" />
      <path className="aq-line" d="M-10 640 L140 600 L310 660 L480 610 L650 666 L800 612 L910 650" />
    </g>
    <g fill="#5B8CFF">
      {NODES.map(([x, y], k) => <circle key={k} className="aq-node" cx={x} cy={y} r={k % 2 ? 3 : 3.5} style={{ animationDelay: `${(k * 0.4) % 2.6}s` }} />)}
    </g>
  </svg>
);

const BotFace: React.FC<{ locked: boolean; sad: boolean }> = ({ locked, sad }) => (
  <svg viewBox="0 0 56 60" className="aq-bob h-11 w-10 shrink-0" role="img" aria-label="AIQ Bot">
    <line x1="28" y1="4" x2="28" y2="14" stroke="#9DB8FF" strokeWidth="3" strokeLinecap="round" />
    <circle cx="28" cy="5" r="4" fill={locked ? '#F59E0B' : '#7CFFB2'} />
    <rect x="4" y="14" width="48" height="40" rx="14" fill="#E8EEFF" />
    <ellipse className="aq-eye" cx="19" cy="32" rx="5" ry="6" fill="#021C29" />
    <ellipse className="aq-eye" cx="37" cy="32" rx="5" ry="6" fill="#021C29" />
    <path d={sad ? 'M20 46 Q28 40 36 46' : 'M20 42 Q28 48 36 42'} fill="none" stroke="#021C29" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

const Dots = () => (
  <span aria-hidden>
    <span className="aq-dot">.</span><span className="aq-dot" style={{ animationDelay: '.2s' }}>.</span><span className="aq-dot" style={{ animationDelay: '.4s' }}>.</span>
  </span>
);

const ctaCls =
  'inline-flex min-h-[52px] items-center justify-center rounded-[12px] bg-[#305EFF] px-7 text-[15px] font-semibold text-white shadow-[0_12px_36px_-10px_rgba(48,94,255,0.9)] transition hover:bg-[#2950DA] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8FB0FF]';

export const TryOneNow: React.FC<{ ctaHref: string; ctaLabel: string; registrations?: number | null }> = ({ ctaHref, ctaLabel, registrations }) => {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<'intro' | 'q' | 'done'>('intro');
  const [run, setRun] = useState<Run | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const start = useCallback(() => {
    const qs = deal();
    if (!qs.length) return;
    setRun({
      qs, i: 0, picks: qs.map(() => null), times: qs.map(() => 0),
      typed: reduce ? qs[0].text.length : 0, left: LIMIT, why: reduce ? Number.MAX_SAFE_INTEGER : 0,
    });
    setPhase('q');
  }, [reduce]);

  // One clock: types the question, then runs the timer, then types the coach's explanation.
  useEffect(() => {
    if (phase !== 'q') return;
    const id = window.setInterval(() => {
      setRun((s) => {
        if (!s) return s;
        const q = s.qs[s.i];
        if (s.picks[s.i] === null) {
          if (s.typed < q.text.length) return { ...s, typed: Math.min(q.text.length, s.typed + 2) };
          const left = Math.max(0, s.left - 0.05);
          if (left > 0) return { ...s, left };
          return { ...s, left: 0, picks: s.picks.map((p, n) => (n === s.i ? -1 : p)), times: s.times.map((t, n) => (n === s.i ? LIMIT : t)) };
        }
        if (s.why < q.explanation.length) return { ...s, why: s.why + 3 };
        return s;
      });
    }, 50);
    return () => window.clearInterval(id);
  }, [phase]);

  const pick = useCallback((k: number) => {
    setRun((s) => {
      if (!s || s.picks[s.i] !== null || s.typed < s.qs[s.i].text.length) return s;
      return {
        ...s,
        picks: s.picks.map((p, n) => (n === s.i ? k : p)),
        times: s.times.map((t, n) => (n === s.i ? Math.max(0.1, LIMIT - s.left) : t)),
      };
    });
    setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 60);
  }, []);

  const next = useCallback(() => {
    if (!run) return;
    if (run.i + 1 >= run.qs.length) { setPhase('done'); return; }
    setRun({ ...run, i: run.i + 1, typed: reduce ? run.qs[run.i + 1].text.length : 0, left: LIMIT, why: reduce ? Number.MAX_SAFE_INTEGER : 0 });
  }, [run, reduce]);

  // A–D or 1–4 to answer while the quiz is on screen.
  useEffect(() => {
    if (phase !== 'q' || !run) return;
    const onKey = (e: KeyboardEvent) => {
      const box = boxRef.current;
      if (!box) return;
      const r = box.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const n = 'abcd'.indexOf(key) >= 0 ? 'abcd'.indexOf(key) : '1234'.indexOf(key);
      if (n >= 0 && n < run.qs[run.i].options.length) { pick(n); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, run, pick]);

  // Score so far.
  const answeredCount = run ? run.picks.filter((p) => p !== null).length : 0;
  const you = run ? run.picks.filter((p, k) => p === run.qs[k].answer).length : 0;
  const bot = run ? run.qs.filter((q, k) => k < answeredCount && q.bot === q.answer).length : 0;
  const score = you * POINTS;

  const shell = 'relative overflow-hidden rounded-[24px] bg-[#021C29] text-[#F4F7FF] shadow-[0_40px_80px_-40px_rgba(2,28,41,0.7)] ring-1 ring-white/10';
  const display = { fontFamily: 'var(--aiq-display), var(--font-display), system-ui, sans-serif' };

  // ---------- intro ----------
  if (phase === 'intro' || !run) {
    return (
      <div ref={boxRef} data-aiq-try className={shell}>
        <style dangerouslySetInnerHTML={{ __html: AQ_CSS }} />
        <NeuralBackdrop />
        <div className="relative px-6 py-10 sm:px-11 sm:py-12">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-semibold text-[#9DB8FF]">AIQ India 2027 · sample round</p>
            <span className="flex items-center gap-2 text-sm text-[#B8C4DE]"><BotFace locked={false} sad={false} /><span className="hidden sm:inline">AIQ Bot is ready</span></span>
          </div>
          <h3 className="mt-6 max-w-[640px] text-[34px] font-bold leading-[1.05] tracking-[-0.03em] sm:text-[48px]" style={display}>
            Can you beat a bot at AI?
          </h3>
          <p className="mt-4 max-w-[600px] text-base leading-relaxed text-[#B8C4DE] sm:text-[17px]">
            3 real-life puzzles, one from each track, 20 seconds each. AIQ Bot answers at the same time as you. It is fast, but every question hides a trap, and the bot falls for traps.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <button type="button" onClick={start} className={ctaCls}>Take on the bot</button>
            <span className="text-sm text-[#8A9BC0]">No sign-in · about 1 minute · new questions every play</span>
          </div>
          <div className="relative mt-8 h-[3px] w-full max-w-[320px] overflow-hidden rounded bg-white/10" aria-hidden>
            <div className="aq-scan absolute inset-0 rounded bg-[#5B8CFF]" />
          </div>
        </div>
      </div>
    );
  }

  // ---------- result ----------
  if (phase === 'done') {
    const totalSecs = run.times.reduce((a, b) => a + b, 0);
    const won = you > bot;
    const tie = you === bot;
    const headline = won ? `You beat the bot ${you}–${bot}.` : tie ? `A ${you}–${bot} draw. Settle it on 1 January.` : `The bot won ${bot}–${you}. This time.`;
    const sub = won
      ? 'You spotted traps that fooled a machine.'
      : tie && you === 0 ? 'The traps got you both. Spotting them is exactly what AIQ trains.'
      : tie ? 'Neck and neck with a machine.' : 'It fell for traps too, but you fell for more. The daily question and free practice test fix that.';
    const shareText = `I scored ${score}/${run.qs.length * POINTS} on the AIQ India 2027 sample round${won ? ` and beat AIQ Bot ${you}–${bot}` : ''}. Can you beat the bot? Free national AI quiz on 1 Jan: ${SHARE_URL}`;
    const share = async () => {
      try {
        if (navigator.share) { await navigator.share({ title: 'AIQ India 2027', text: shareText }); return; }
      } catch { /* cancelled */ }
      window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
    };
    return (
      <motion.div
        ref={boxRef}
        data-aiq-try
        className={shell}
        initial={reduce ? false : { opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <style dangerouslySetInnerHTML={{ __html: AQ_CSS }} />
        <NeuralBackdrop />
        <div className="relative px-6 py-9 sm:px-11 sm:py-11">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm font-semibold text-[#9DB8FF]">Your sample round</p>
            <span className="flex items-center gap-2 text-sm text-[#B8C4DE]"><BotFace locked sad={won} />You {you} · Bot {bot}</span>
          </div>
          <div className="mt-5 flex items-end gap-4">
            <span className="text-[96px] font-bold leading-[0.85] tracking-[-0.05em] sm:text-[124px]" style={display}>{score}</span>
            <span className="pb-2 text-sm leading-snug text-[#B8C4DE] sm:text-[15px]">of {run.qs.length * POINTS} points<br />{totalSecs.toFixed(1)} seconds</span>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {run.qs.map((q, k) => {
              const ok = run.picks[k] === q.answer;
              return (
                <span key={k} className={`rounded-full px-3.5 py-2 text-sm font-semibold ${ok ? 'bg-[#34D399]/15 text-[#6EE7B7]' : 'bg-[#F87171]/15 text-[#FCA5A5]'}`}>
                  {q.track.split(' ')[0]} · {ok ? 'right' : run.picks[k] === -1 ? 'time up' : 'missed'}
                </span>
              );
            })}
          </div>
          <p className="mt-6 max-w-[640px] text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[30px]" style={display}>{headline}</p>
          <p className="mt-3 max-w-[620px] text-[15px] leading-relaxed text-[#B8C4DE] sm:text-base">
            {sub} The real AIQ is 25 questions in 25 minutes, scored out of 200, on <b className="text-white">Friday 1 January</b>. National rank and a signed certificate.
          </p>
          <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <Link href={ctaHref} className={ctaCls}>{ctaLabel} →</Link>
            <button
              type="button"
              onClick={share}
              className="inline-flex min-h-[52px] items-center justify-center rounded-[12px] bg-[#25D366] px-6 text-[15px] font-semibold text-[#04121B] transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8FB0FF]"
            >
              Dare a friend to beat the bot
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <p className="text-sm text-[#8A9BC0]">
              {registrations ? <><b className="text-white">{registrations.toLocaleString('en-IN')}</b> students have already registered. Free, takes one minute.</> : 'Free. Takes one minute.'}
            </p>
            <button type="button" onClick={start} className="min-h-[44px] text-sm font-semibold text-[#9DB8FF] underline-offset-4 hover:underline">Play again with new questions</button>
          </div>
        </div>
      </motion.div>
    );
  }

  // ---------- question ----------
  const q = run.qs[run.i];
  const picked = run.picks[run.i];
  const answered = picked !== null;
  const typing = run.typed < q.text.length;
  const correct = answered && picked === q.answer;
  const botOk = q.bot === q.answer;
  const elapsed = LIMIT - run.left;
  const botLocked = answered || (!typing && elapsed >= q.botAt);
  const trackName = q.track.split(' · ')[0];
  const ringOff = 138.2 * (1 - run.left / LIMIT);
  const youFaster = answered && picked !== -1 && run.times[run.i] < q.botAt;
  const verdict = picked === -1
    ? 'Time is up.'
    : correct && !botOk ? `Correct · +${POINTS}. The bot took the bait.`
    : correct ? `Correct · +${POINTS}. ${youFaster ? 'Both right, and you were faster.' : 'Both right, but the bot was faster.'}`
    : botOk ? 'Not quite. The bot got this one.'
    : picked === q.bot ? 'Not quite. You both fell for the trap.'
    : 'Not quite. The bot missed too.';
  const youStatus = answered ? (picked === -1 ? 'Out of time' : `Answered in ${run.times[run.i].toFixed(1)}s`) : typing ? 'Read carefully' : 'Your move';
  const botStatus = botLocked ? (answered ? `Bot picked ${LETTERS[q.bot]}` : `Locked in · ${Math.min(elapsed, q.botAt).toFixed(1)}s`) : typing ? 'Reading' : <>Thinking<Dots /></>;

  return (
    <div ref={boxRef} data-aiq-try className={shell}>
      <style dangerouslySetInnerHTML={{ __html: AQ_CSS }} />
      <NeuralBackdrop />
      <div className="relative px-5 pb-6 pt-5 sm:px-9 sm:pb-8 sm:pt-7">
        {/* scoreboard */}
        <div className="flex items-center gap-3 rounded-[16px] bg-white/[0.06] px-3 py-2 ring-1 ring-white/10 sm:px-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#305EFF] text-xs font-bold">You</span>
          <span className="hidden min-w-0 flex-1 truncate text-sm text-[#B8C4DE] sm:block">{youStatus}</span>
          <span className="flex-1 sm:hidden" />
          <span className="text-2xl font-bold tabular-nums tracking-[-0.03em] sm:text-3xl" style={display} aria-label={`You ${you}, bot ${bot}`}>
            {you}<span className="mx-2 text-base text-[#8A9BC0]">vs</span>{bot}
          </span>
          <span className="hidden min-w-0 flex-1 truncate text-right text-sm text-[#B8C4DE] sm:block">{botStatus}</span>
          <span className="flex-1 sm:hidden" />
          <BotFace locked={botLocked} sad={answered && !botOk} />
        </div>
        <div className="mt-1.5 flex justify-between gap-3 px-1 text-xs text-[#B8C4DE] sm:hidden">
          <span>{youStatus}</span>
          <span className="text-right">{botStatus}</span>
        </div>

        {/* track, progress, points, clock */}
        <div className="mt-5 flex items-center gap-3">
          <span className="shrink-0 rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-semibold" style={{ color: TRACK_INK[trackName] }}>{q.track}</span>
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {run.qs.map((qq, k) => {
              const done = k < run.i || (k === run.i && answered);
              const bg = done ? (run.picks[k] === qq.answer ? 'bg-[#34D399]' : 'bg-[#F87171]') : k === run.i ? 'bg-[#5B8CFF]' : 'bg-white/15';
              return <span key={k} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${bg}`} />;
            })}
          </div>
          <span className="hidden shrink-0 rounded-full bg-[#F4F7FF] px-2.5 py-1 text-xs font-bold text-[#021C29] sm:inline">{score} pts</span>
          <div className="relative h-12 w-12 shrink-0" role="timer" aria-label={`${Math.ceil(run.left)} seconds left`}>
            <svg viewBox="0 0 52 52" className="h-12 w-12 -rotate-90" aria-hidden>
              <circle cx="26" cy="26" r="22" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="4" />
              <circle cx="26" cy="26" r="22" fill="none" stroke={run.left < 6 ? '#F87171' : '#5B8CFF'} strokeWidth="4" strokeLinecap="round" strokeDasharray="138.2" strokeDashoffset={ringOff} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[15px] font-bold tabular-nums" style={display}>{Math.ceil(run.left)}</span>
          </div>
        </div>

        {/* question */}
        <h3 className="mt-5 min-h-[3.6em] text-[23px] font-semibold leading-[1.2] tracking-[-0.02em] sm:min-h-[3.6em] sm:text-[30px]" style={display} aria-label={q.text}>
          <span aria-hidden>{q.text.slice(0, run.typed)}</span>
          {!answered && <span className="aq-caret text-[#5B8CFF]" aria-hidden>▍</span>}
        </h3>

        {/* options */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2" role="group" aria-label="Choose an answer">
          {q.options.map((o, k) => {
            const st = !answered ? 'idle' : k === q.answer ? 'right' : k === picked ? 'wrong' : k === q.trap ? 'trap' : 'dim';
            const cls = {
              idle: 'border-white/15 bg-white/[0.04] hover:-translate-y-0.5 hover:border-[#5B8CFF] hover:shadow-[0_0_0_1px_#5B8CFF,0_14px_32px_-14px_rgba(91,140,255,0.8)]',
              right: 'border-[#34D399] bg-[#34D399]/[0.12]',
              wrong: 'border-[#F87171] bg-[#F87171]/[0.12]',
              trap: 'border-[#FCD34D]/60 bg-transparent opacity-80',
              dim: 'border-white/10 bg-transparent opacity-45',
            }[st];
            const badge = {
              idle: 'bg-[#5B8CFF]/20 text-[#C9D6FF] group-hover:bg-[#305EFF] group-hover:text-white',
              right: 'bg-[#34D399] text-[#04121B]',
              wrong: 'bg-[#F87171] text-[#04121B]',
              trap: 'bg-[#FCD34D]/20 text-[#FCD34D]',
              dim: 'bg-white/[0.06] text-[#7C8DB0]',
            }[st];
            const tag = st === 'right' ? (k === picked ? 'Correct' : 'Answer') : st === 'wrong' ? 'Your pick' : st === 'trap' ? 'The trap' : '';
            return (
              <motion.button
                key={`${run.i}-${k}`}
                type="button"
                disabled={answered || typing}
                aria-pressed={k === picked}
                onClick={() => pick(k)}
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={typing ? { opacity: 0.35, y: 0 } : st === 'wrong' && !reduce ? { opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] } : { opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: typing || answered ? 0 : k * 0.07 }}
                className={`group flex min-h-[68px] items-center gap-3 rounded-[16px] border-[1.5px] px-4 py-3 text-left text-[15px] font-medium leading-snug text-[#F4F7FF] transition-[transform,border-color,box-shadow,opacity] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8FB0FF] disabled:cursor-default sm:text-base ${cls}`}
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-sm font-bold transition ${badge}`} style={display}>{LETTERS[k]}</span>
                <span className="min-w-0 flex-1">{o}</span>
                {(tag || (answered && k === q.bot)) && (
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {tag && <span className={`text-[11px] font-bold ${st === 'right' ? 'text-[#34D399]' : st === 'wrong' ? 'text-[#F87171]' : 'text-[#FCD34D]'}`}>{tag}</span>}
                    {answered && k === q.bot && <span className="rounded-full bg-[#F59E0B] px-2 py-0.5 text-[10px] font-bold text-[#04121B]">Bot</span>}
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>

        {!answered && (
          <p className="mt-4 hidden text-xs text-[#8A9BC0] sm:block">Press A, B, C or D. The clock starts when the question finishes typing.</p>
        )}

        {/* AI coach */}
        <AnimatePresence>
          {answered && (
            <motion.div
              role="status"
              className="mt-5 flex flex-col gap-4 rounded-[16px] border border-[#5B8CFF]/35 bg-[#305EFF]/[0.12] p-4 sm:flex-row sm:items-center sm:p-5"
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
            >
              <div className="flex min-w-0 flex-1 gap-3">
                <span className="aq-node mt-1.5 h-3 w-3 shrink-0 rounded-full bg-[#5B8CFF] shadow-[0_0_16px_#5B8CFF]" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className={`text-lg font-bold tracking-[-0.01em] ${correct ? 'text-[#34D399]' : 'text-[#FCA5A5]'}`} style={display}>{verdict}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-[#D5DEF2]">
                    <span className="sr-only">{q.explanation}</span>
                    <span aria-hidden>{q.explanation.slice(0, run.why)}</span>
                  </p>
                  <p className="mt-1.5 text-sm leading-snug text-[#FCD34D]">Why {LETTERS[q.trap]} fools people: {q.lure}</p>
                </div>
              </div>
              <button
                ref={nextRef}
                type="button"
                onClick={next}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-[12px] bg-[#305EFF] px-5 text-[15px] font-semibold text-white transition hover:bg-[#2950DA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8FB0FF]"
              >
                {run.i + 1 < run.qs.length ? 'Next question →' : 'See the final score →'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
