import React, { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { AiqApiError, AttemptView, aiqAnswer, aiqAttempt, aiqMe, aiqStart, aiqSubmit, aiqTab } from '@/lib/aiqApi';

const PER_QUESTION = 60;

type View = 'loading' | 'intro' | 'running' | 'done' | 'error';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function AiqTest() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [view, setView] = useState<View>('loading');
  const [message, setMessage] = useState('');
  const [canStart, setCanStart] = useState(false);
  const [att, setAtt] = useState<AttemptView | null>(null);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'retry'>('idle');
  const [tabWarn, setTabWarn] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [qStart, setQStart] = useState(Date.now());
  const [answeredCount, setAnsweredCount] = useState(0);
  const offset = useRef(0);
  const submitting = useRef(false);
  // Saves still on the way, and the latest answers, so a submit never overtakes the last answer.
  const pendingSaves = useRef(new Set<Promise<unknown>>());
  const answersRef = useRef<(number | null)[]>([]);
  useEffect(() => { answersRef.current = answers; }, [answers]);

  const idxKey = att ? `aiq_idx_${att.started_at}` : '';

  const enter = useCallback((a: AttemptView) => {
    offset.current = new Date(a.server_now).getTime() - Date.now();
    setAtt(a);
    setAnswers(a.answers);
    if (a.status !== 'open') { setAnsweredCount(a.answers.filter((x) => x !== null).length); setView('done'); return; }
    let start = a.answers.findIndex((x) => x === null);
    try {
      const saved = Number(localStorage.getItem(`aiq_idx_${a.started_at}`));
      if (Number.isInteger(saved) && saved > 0) start = Math.max(start, saved);
    } catch { /* ignore */ }
    setIdx(start < 0 ? a.questions.length - 1 : Math.min(start, a.questions.length - 1));
    setQStart(Date.now());
    setView('running');
  }, []);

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

  const finish = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    // Give saves in flight up to 8 seconds; the submit also carries every answer.
    if (pendingSaves.current.size) {
      await Promise.race([Promise.allSettled(Array.from(pendingSaves.current)), new Promise((r) => window.setTimeout(r, 8000))]);
    }
    try {
      const r = await aiqSubmit(answersRef.current);
      setAnsweredCount(r.answered);
    } catch {
      setAnsweredCount(answersRef.current.filter((x) => x !== null).length);
    }
    setView('done');
  }, []);

  // Clock: one tick a second while running.
  useEffect(() => {
    if (view !== 'running') return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [view]);

  const serverNow = now + offset.current;
  const totalLeft = att ? Math.max(0, Math.ceil((new Date(att.deadline_at).getTime() - serverNow) / 1000)) : 0;
  const qLeft = Math.min(PER_QUESTION, Math.max(0, PER_QUESTION - Math.floor((now - qStart) / 1000)));
  const last = att ? idx >= att.questions.length - 1 : false;

  const goNext = useCallback(() => {
    if (!att) return;
    if (idx >= att.questions.length - 1) { finish(); return; }
    const n = idx + 1;
    setIdx(n);
    setQStart(Date.now());
    try { localStorage.setItem(idxKey, String(n)); } catch { /* ignore */ }
  }, [att, idx, idxKey, finish]);

  // Out of time: the whole test, or this question.
  useEffect(() => {
    if (view !== 'running') return;
    if (totalLeft <= 0) finish();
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

  const choose = (choice: number) => {
    if (!att) return;
    const i = idx;
    setAnswers((a) => a.map((x, k) => (k === i ? choice : x)));
    answersRef.current = answersRef.current.map((x, k) => (k === i ? choice : x));
    const p = saveChoice(i, choice);
    pendingSaves.current.add(p);
    void p.finally(() => pendingSaves.current.delete(p));
  };

  const saveChoice = async (i: number, choice: number) => {
    setSaving('saving');
    for (let tries = 0; tries < 4; tries++) {
      try {
        await aiqAnswer(i, choice);
        setSaving('saved');
        return;
      } catch (e) {
        if (e instanceof AiqApiError && e.status === 409) { setView('done'); return; }
        if (e instanceof AiqApiError && e.status === 400) { setSaving('idle'); return; }
        setSaving('retry');
        await new Promise((r) => window.setTimeout(r, 800 * (tries + 1)));
      }
    }
  };

  const start = async () => {
    setView('loading');
    try { enter(await aiqStart()); } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not start the test.');
      setView('error');
    }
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
        </div>
      </AiqShell></>
    );
  }

  if (view === 'intro') {
    return (
      <>{head}<AiqShell>
        <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
          <p className={aiqEyebrow}>AIQ India 2026</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold">Before you start</h1>
          <ul className={`${aiqCard} mt-6 space-y-3 p-6 text-[#E3E5EB]`}>
            <li><b>25 questions, 25 minutes.</b> The clock starts the moment you press Start and does not stop.</li>
            <li><b>60 seconds per question.</b> When the time is up, it moves on by itself. You cannot go back.</li>
            <li><b>Your answer saves as soon as you tap it.</b> If your internet drops, reopen this page: you continue where you were.</li>
            <li><b>8 points per right answer</b>, no negative marking. Your AIQ is out of 200.</li>
            <li><b>Stay on this tab.</b> Switching apps or tabs is recorded.</li>
            <li>One attempt only. Find a quiet place and charge your phone.</li>
          </ul>
          {canStart ? (
            <button type="button" onClick={start} className={`${aiqBtn} mt-6 w-full`}>Start the test now</button>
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

  return (
    <>{head}<AiqShell>
      <div className="mx-auto flex max-w-3xl flex-col px-4 pb-10 pt-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-[#A3A8B8]">Question <b className="text-[#F5F3EE]">{idx + 1}</b> of {att.questions.length}</span>
          <span role="timer" aria-label="Time left for the whole test" className={`rounded-full px-3 py-1 font-display text-lg font-extrabold tabular-nums ${lowTotal ? 'bg-[#F84109] text-[#0B0D14]' : 'bg-white/10'}`}>{fmt(totalLeft)}</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div className="h-full bg-[#F84109] transition-[width] duration-500" style={{ width: `${(qLeft / PER_QUESTION) * 100}%` }} />
        </div>
        <p className="mt-1 text-right text-xs tabular-nums text-[#A3A8B8]">{qLeft}s for this question</p>

        {tabWarn >= 3 && (
          <p role="alert" className="mt-3 rounded-xl bg-[#F84109]/15 px-4 py-2 text-sm font-semibold text-[#FFB59A]">You left the test {tabWarn} times. Please stay on this page; more switches may be reviewed.</p>
        )}

        <div className={`${aiqCard} mt-4 p-5 sm:p-7`}>
          <h1 className="font-display text-xl font-extrabold leading-snug sm:text-2xl">{q.text}</h1>
          {q.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.image_url} alt="" className="mt-4 max-h-72 rounded-xl" />
          )}
          <div className="mt-6 grid gap-3" role="radiogroup" aria-label="Options">
            {q.options.map((o, i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={chosen === i}
                onClick={() => choose(i)}
                className={`min-h-[56px] rounded-xl border-2 px-4 py-3 text-left text-base transition ${chosen === i ? 'border-[#F84109] bg-[#F84109]/15' : 'border-white/20 hover:border-white/50'}`}
              >
                <span className="mr-3 font-bold text-[#A3A8B8]">{String.fromCharCode(65 + i)}.</span>{o}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-sm text-[#A3A8B8]" aria-live="polite">
            {saving === 'saving' ? 'Saving…' : saving === 'saved' ? 'Saved' : saving === 'retry' ? 'Connection slow, retrying…' : ''}
          </span>
          <button type="button" onClick={goNext} className={aiqBtn}>{last ? 'Submit test' : chosen === null ? 'Skip' : 'Next'}</button>
        </div>
      </div>
    </AiqShell></>
  );
}
