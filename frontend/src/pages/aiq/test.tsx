import React, { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { AiqBanner } from '@/components/aiq/AiqBanner';
import { AiqApiError, AttemptView, aiqAnswer, aiqAttempt, aiqMe, aiqStart, aiqSubmit, aiqTab } from '@/lib/aiqApi';

/**
 * The AIQ India 2026 test (AIQ_INDIA_2026_PLAN.md, AIQ_NEXT_LEVEL_PLAN.md §3).
 *
 * Answers are offline-safe (§3.1): every tap goes into a queue kept on the
 * device (localStorage) and is sent in order; a failed send waits and tries
 * again, and the queue is sent the moment the browser is back online. A page
 * reload restores it. The submit carries the full answer list as well, so
 * nothing in the queue is lost at the end.
 */

type View = 'loading' | 'intro' | 'running' | 'submitting' | 'done' | 'error';
type Net = 'ok' | 'saving' | 'retry' | 'offline';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
const LETTERS = 'ABCDEF';

function readQueue(key: string): Record<number, number> {
  try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; }
}
function writeQueue(key: string, q: Record<number, number>) {
  try {
    if (Object.keys(q).length) localStorage.setItem(key, JSON.stringify(q));
    else localStorage.removeItem(key);
  } catch { /* private mode: the in-memory queue still works */ }
}

export default function AiqTest() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [view, setView] = useState<View>('loading');
  const [message, setMessage] = useState('');
  const [canStart, setCanStart] = useState(false);
  const [startNote, setStartNote] = useState('');
  const [att, setAtt] = useState<AttemptView | null>(null);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [net, setNet] = useState<Net>('ok');
  const [queued, setQueued] = useState(0);
  const [tabWarn, setTabWarn] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [qStart, setQStart] = useState(Date.now());
  const [answeredCount, setAnsweredCount] = useState(0);
  const [large, setLarge] = useState(false);
  const offset = useRef(0);
  const submitting = useRef(false);
  const answersRef = useRef<(number | null)[]>([]);
  const queue = useRef<Record<number, number>>({});
  const queueKey = useRef('');
  const flushing = useRef<Promise<void> | null>(null);
  const viewRef = useRef<View>('loading');
  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { viewRef.current = view; }, [view]);
  useEffect(() => { try { setLarge(localStorage.getItem('aiq_large') === '1'); } catch { /* ignore */ } }, []);

  const idxKey = att ? `aiq_idx_${att.started_at}` : '';
  const perQuestion = att?.per_question_seconds || 60;

  /** Sends the queued answers in order, waiting and retrying while the network is down. */
  const flush = useCallback((): Promise<void> => {
    if (flushing.current) return flushing.current;
    const run = async () => {
      let wait = 1000;
      while (Object.keys(queue.current).length && viewRef.current !== 'done') {
        const i = Number(Object.keys(queue.current)[0]);
        const choice = queue.current[i];
        setNet('saving');
        try {
          await aiqAnswer(i, choice);
          if (queue.current[i] === choice) delete queue.current[i];
          writeQueue(queueKey.current, queue.current);
          setQueued(Object.keys(queue.current).length);
          wait = 1000;
        } catch (e) {
          if (e instanceof AiqApiError && e.status === 409) { queue.current = {}; writeQueue(queueKey.current, {}); setView('done'); break; }
          if (e instanceof AiqApiError && e.status === 400) { delete queue.current[i]; writeQueue(queueKey.current, queue.current); continue; }
          setNet(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'retry');
          await sleep(wait);
          wait = Math.min(10_000, wait * 2);
        }
      }
      setQueued(Object.keys(queue.current).length);
      if (!Object.keys(queue.current).length) setNet('ok');
    };
    flushing.current = run().finally(() => { flushing.current = null; });
    return flushing.current;
  }, []);

  const enter = useCallback((a: AttemptView) => {
    offset.current = new Date(a.server_now).getTime() - Date.now();
    queueKey.current = `aiq_q_${a.started_at}`;
    setAtt(a);
    if (a.status !== 'open') {
      writeQueue(queueKey.current, {});
      setAnswers(a.answers);
      setAnsweredCount(a.answers.filter((x) => x !== null).length);
      setView('done');
      return;
    }
    // Answers this device tapped but the server has not got yet.
    queue.current = readQueue(queueKey.current);
    const merged = a.answers.map((x, k) => (queue.current[k] !== undefined ? queue.current[k] : x));
    setAnswers(merged);
    answersRef.current = merged;
    setQueued(Object.keys(queue.current).length);
    // Fetch every picture now, so a slow network later does not leave a blank.
    a.questions.forEach((q) => { if (q.image_url) { const img = new Image(); img.src = q.image_url; } });
    let start = merged.findIndex((x) => x === null);
    try {
      const saved = Number(localStorage.getItem(`aiq_idx_${a.started_at}`));
      if (Number.isInteger(saved) && saved > 0) start = Math.max(start, saved);
    } catch { /* ignore */ }
    setIdx(start < 0 ? a.questions.length - 1 : Math.min(start, a.questions.length - 1));
    setQStart(Date.now());
    setView('running');
    viewRef.current = 'running';
    if (Object.keys(queue.current).length) void flush();
  }, [flush]);

  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace(`/login?next=${encodeURIComponent('/aiq/test')}`); return; }
    aiqAttempt()
      .then(enter)
      .catch(async (e) => {
        if (e instanceof AiqApiError && e.status === 404) {
          try {
            const m = await aiqMe();
            if (!m.registered) { router.replace('/aiq/register'); return; }
            setCanStart(!!m.can_start);
          } catch { /* ignore */ }
          setView('intro');
        } else {
          setMessage(e instanceof Error ? e.message : 'Could not load the test.');
          setView('error');
        }
      });
  }, [user, loading, router, enter]);

  // Back online: send what is waiting straight away.
  useEffect(() => {
    const on = () => { if (Object.keys(queue.current).length) void flush(); };
    const off = () => setNet('offline');
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [flush]);

  const finish = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    setView('submitting');
    // Give the queue up to 8 seconds; the submit carries every answer anyway.
    if (Object.keys(queue.current).length) await Promise.race([flush(), sleep(8000)]);
    for (let tries = 0; tries < 12; tries++) {
      try {
        const r = await aiqSubmit(answersRef.current);
        setAnsweredCount(r.answered);
        writeQueue(queueKey.current, {});
        break;
      } catch (e) {
        // The server answered: the test is closed one way or another.
        if (e instanceof AiqApiError && e.status < 500) { setAnsweredCount(answersRef.current.filter((x) => x !== null).length); break; }
        await sleep(Math.min(10_000, 1500 * (tries + 1)));
      }
    }
    setView('done');
  }, [flush]);

  // Clock: one tick every half second while running.
  useEffect(() => {
    if (view !== 'running') return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [view]);

  const serverNow = now + offset.current;
  const totalLeft = att ? Math.max(0, Math.ceil((new Date(att.deadline_at).getTime() - serverNow) / 1000)) : 0;
  const qLeft = Math.min(perQuestion, Math.max(0, perQuestion - Math.floor((now - qStart) / 1000)));
  const last = att ? idx >= att.questions.length - 1 : false;

  const goNext = useCallback(() => {
    if (!att) return;
    if (idx >= att.questions.length - 1) { void finish(); return; }
    const n = idx + 1;
    setIdx(n);
    setQStart(Date.now());
    try { localStorage.setItem(idxKey, String(n)); } catch { /* ignore */ }
  }, [att, idx, idxKey, finish]);

  // Out of time: the whole test, or this question.
  useEffect(() => {
    if (view !== 'running') return;
    if (totalLeft <= 0) void finish();
    else if (qLeft <= 0) goNext();
  }, [view, totalLeft, qLeft, finish, goNext]);

  // Tab switches are logged; three is a warning.
  useEffect(() => {
    if (view !== 'running') return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') aiqTab().then((r) => setTabWarn(r.tab_switches)).catch(() => {});
    };
    const onLeave = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', onLeave);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('beforeunload', onLeave); };
  }, [view]);

  const choose = useCallback((choice: number) => {
    if (!att || viewRef.current !== 'running') return;
    const i = idx;
    const next = answersRef.current.map((x, k) => (k === i ? choice : x));
    answersRef.current = next;
    setAnswers(next);
    queue.current = { ...queue.current, [i]: choice };
    writeQueue(queueKey.current, queue.current);
    setQueued(Object.keys(queue.current).length);
    void flush();
  }, [att, idx, flush]);

  // Keyboard: A–D or 1–4 to answer, Enter for next (§3.6).
  useEffect(() => {
    if (view !== 'running' || !att) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const n = att.questions[idx]?.options.length || 0;
      const k = e.key.toUpperCase();
      const byLetter = LETTERS.indexOf(k);
      const byNumber = Number(k) - 1;
      if (byLetter >= 0 && byLetter < n && k.length === 1) { choose(byLetter); e.preventDefault(); }
      else if (Number.isInteger(byNumber) && byNumber >= 0 && byNumber < n) { choose(byNumber); e.preventDefault(); }
      else if (e.key === 'Enter' && (e.target as HTMLElement | null)?.tagName !== 'BUTTON') { goNext(); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, att, idx, choose, goNext]);

  const start = async () => {
    // Full screen on a computer, asked once and never forced (§3.3).
    try {
      if (window.matchMedia('(pointer: fine)').matches && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch { /* not supported */ }
    setView('loading');
    setStartNote('');
    try { enter(await aiqStart()); } catch (e) {
      if (e instanceof AiqApiError && e.code === 'paused') { setStartNote(e.message); setView('intro'); return; }
      setMessage(e instanceof Error ? e.message : 'Could not start the test.');
      setView('error');
    }
  };

  const toggleLarge = () => {
    const v = !large;
    setLarge(v);
    try { localStorage.setItem('aiq_large', v ? '1' : '0'); } catch { /* ignore */ }
  };

  const head = (
    <Head>
      <title>AIQ India 2026 — Test | TiEEdu</title>
      <meta name="robots" content="noindex" />
    </Head>
  );

  if (view === 'loading') return <>{head}<AiqShell><div className="mx-auto max-w-3xl px-4 py-16"><div className={`${aiqCard} h-80 animate-pulse`} /></div></AiqShell></>;

  if (view === 'error') {
    return (
      <>{head}<AiqShell>
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <p className="text-lg text-[#FFB59A]">{message}</p>
          <Link href="/aiq/dashboard" className={`${aiqBtnGhost} mt-6`}>Back to my dashboard</Link>
          <Link href="/aiq/help" className="mt-4 block text-sm font-semibold text-[#A3A8B8] underline">Get help</Link>
        </div>
      </AiqShell></>
    );
  }

  if (view === 'intro') {
    return (
      <>{head}<AiqShell>
        <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
          <AiqBanner className="mb-6" />
          <p className={aiqEyebrow}>AIQ India 2026</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold">Before you start</h1>
          <ul className={`${aiqCard} mt-6 space-y-3 p-6 text-[#E3E5EB]`}>
            <li><b>25 questions, 25 minutes.</b> The clock starts the moment you press Start and does not stop.</li>
            <li><b>60 seconds per question.</b> When the time is up, it moves on by itself. You cannot go back.</li>
            <li><b>Your answers are kept on this phone as you tap them</b> and sent to us straight away. If your internet drops, keep going: they are sent as soon as you are back online. If the page closes, reopen it and you continue where you were.</li>
            <li><b>8 points per right answer</b>, no negative marking. Your AIQ is out of 200.</li>
            <li><b>Stay on this tab.</b> Switching apps or tabs is recorded. On a computer we will ask to go full screen.</li>
            <li>Keyboard: press <b>A–D</b> (or 1–4) to answer and <b>Enter</b> for the next question.</li>
            <li>One attempt only. Find a quiet place and charge your phone.</li>
          </ul>
          {startNote && <p role="alert" className="mt-4 rounded-xl bg-[#F2C14E]/15 px-4 py-3 font-semibold text-[#F2C14E]">{startNote}</p>}
          {canStart ? (
            <button type="button" onClick={start} className={`${aiqBtn} mt-6 w-full`}>{startNote ? 'Try again' : 'Start the test now'}</button>
          ) : (
            <div className="mt-6 text-center">
              <p className="text-[#C9CCD6]">The test opens on Sunday 20 December at 11:00 am IST.</p>
              <Link href="/aiq/dashboard" className={`${aiqBtnGhost} mt-4`}>Back to my dashboard</Link>
            </div>
          )}
        </div>
      </AiqShell></>
    );
  }

  if (view === 'submitting') {
    return (
      <>{head}<AiqShell>
        <div className="mx-auto max-w-xl px-4 py-20 text-center" role="status">
          <p className={aiqEyebrow}>Submitting</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold">Sending your answers…</h1>
          <p className="mt-4 text-[#C9CCD6]">{net === 'offline' || net === 'retry' ? 'Waiting for your internet to come back. Keep this page open.' : 'This takes a few seconds.'}</p>
        </div>
      </AiqShell></>
    );
  }

  if (view === 'done' || !att) {
    return (
      <>{head}<AiqShell>
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <p className={aiqEyebrow}>Submitted</p>
          <h1 className="mt-3 font-display text-5xl font-extrabold">That&apos;s a wrap!</h1>
          <p className="mt-4 text-lg text-[#C9CCD6]">You answered {answeredCount} of 25. {att?.dry_run ? 'This was a dry run.' : 'Your AIQ, rank and certificate are announced live at 3:30 pm, and the Grand Finale starts at 4:30 pm.'}</p>
          <Link href="/aiq/dashboard" className={`${aiqBtn} mt-8`}>Go to my dashboard</Link>
        </div>
      </AiqShell></>
    );
  }

  const q = att.questions[idx];
  const chosen = answers[idx];
  const lowTotal = totalLeft <= 120;
  const status =
    net === 'offline' ? { text: `You are offline. ${queued || 'Your'} answer${queued === 1 ? ' is' : 's are'} kept on this phone and will be sent when you are back online.`, cls: 'bg-[#F2C14E]/15 text-[#F2C14E]' }
      : net === 'retry' ? { text: 'Connection slow. Your answers are kept on this phone and we keep trying.', cls: 'bg-[#F2C14E]/15 text-[#F2C14E]' }
        : net === 'saving' ? { text: 'Saving…', cls: 'text-[#A3A8B8]' }
          : answers.some((a) => a !== null) ? { text: 'All answers saved ✓', cls: 'text-[#9EE8DD]' } : { text: '', cls: '' };
  const block = (e: React.SyntheticEvent) => e.preventDefault();

  return (
    <>{head}<AiqShell>
      <div className="mx-auto flex max-w-3xl flex-col px-4 pb-10 pt-6 sm:px-6">
        <AiqBanner className="mb-3" />
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-[#A3A8B8]">Question <b className="text-[#F5F3EE]">{idx + 1}</b> of {att.questions.length}</span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggleLarge} aria-pressed={large} className="rounded-full border border-white/20 px-3 py-1 text-sm font-bold" title="Larger text">
              A<span className="text-lg">A</span><span className="sr-only">{large ? 'Normal text' : 'Larger text'}</span>
            </button>
            <span role="timer" aria-label="Time left for the whole test" className={`rounded-full px-3 py-1 font-display text-lg font-extrabold tabular-nums ${lowTotal ? 'bg-[#F84109] text-[#0B0D14]' : 'bg-white/10'}`}>{fmt(totalLeft)}</span>
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div className="h-full bg-[#F84109] transition-[width] duration-500" style={{ width: `${(qLeft / perQuestion) * 100}%` }} />
        </div>
        <p className="mt-1 text-right text-xs tabular-nums text-[#A3A8B8]">{qLeft}s for this question</p>

        {tabWarn >= 3 && (
          <p role="alert" className="mt-3 rounded-xl bg-[#F84109]/15 px-4 py-2 text-sm font-semibold text-[#FFB59A]">You left the test {tabWarn} times. Please stay on this page; more switches may be reviewed.</p>
        )}

        <div className={`${aiqCard} mt-4 select-none p-5 sm:p-7`} onCopy={block} onCut={block} onContextMenu={block}>
          <h1 className={`font-display font-extrabold leading-snug ${large ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'}`}>{q.text}</h1>
          {q.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.image_url} alt="" draggable={false} className="mt-4 max-h-72 rounded-xl" />
          )}
          <div className="mt-6 grid gap-3" role="radiogroup" aria-label="Options">
            {q.options.map((o, i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={chosen === i}
                aria-keyshortcuts={LETTERS[i]}
                onClick={() => choose(i)}
                className={`min-h-[56px] rounded-xl border-2 px-4 py-3 text-left transition ${large ? 'text-lg' : 'text-base'} ${chosen === i ? 'border-[#F84109] bg-[#F84109]/15' : 'border-white/20 hover:border-white/50'}`}
              >
                <span className="mr-3 font-bold text-[#A3A8B8]">{LETTERS[i]}.</span>{o}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className={`rounded-lg px-2 py-1 text-sm ${status.cls}`} aria-live="polite">{status.text}</span>
          <button type="button" onClick={goNext} className={aiqBtn}>{last ? 'Submit test' : chosen === null ? 'Skip' : 'Next'}</button>
        </div>
        <a href="/aiq/help" target="_blank" rel="noopener noreferrer" className="mt-6 self-center text-xs font-semibold text-[#A3A8B8] underline">
          Problem? Get help (opens a new tab, which counts as leaving the test)
        </a>
      </div>
    </AiqShell></>
  );
}
