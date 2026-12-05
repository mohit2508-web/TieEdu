import React, { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, useNow } from '@/components/aiq/AiqUi';
import {
  AiqApiError, WarmupBoard, WarmupOverview, WarmupView, aiqWarmup, aiqWarmupAnswer, aiqWarmupBoard, aiqWarmupStart, aiqWarmupSubmit, aiqWarmups,
} from '@/lib/aiqApi';

/**
 * AIQ Warm-up Sundays (AIQ_NEXT_LEVEL_PLAN.md §2.2): 10 questions, 10 minutes,
 * 7–9 pm IST on 29 Nov, 6 Dec and 13 Dec. Answers save on every tap; the
 * review opens after the round closes.
 */

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const TRACKS: [string, string][] = [['junior', 'Junior'], ['senior', 'Senior'], ['college', 'College']];

const Play: React.FC<{ v: WarmupView; onDone: (v: WarmupView) => void }> = ({ v, onDone }) => {
  const now = useNow(500);
  const offset = useRef(new Date(v.server_now).getTime() - Date.now());
  const [answers, setAnswers] = useState<(number | null)[]>(v.answers);
  const [i, setI] = useState(Math.max(0, v.answers.findIndex((a) => a === null)));
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const left = now === null ? null : new Date(v.deadline_at).getTime() - (now + offset.current);
  // Saves on the way and the latest answers: a submit must never overtake the last answer.
  const pending = useRef(new Set<Promise<unknown>>());
  const latest = useRef<(number | null)[]>(v.answers);
  const started = useRef(false);

  const submit = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    setSubmitting(true);
    if (pending.current.size) await Promise.race([Promise.allSettled(Array.from(pending.current)), new Promise((r) => setTimeout(r, 8000))]);
    try { onDone(await aiqWarmupSubmit(v.round, latest.current)); } catch { started.current = false; setSubmitting(false); }
  }, [onDone, v.round]);

  useEffect(() => { if (left !== null && left <= 0) void submit(); }, [left, submit]);

  const pick = (choice: number) => {
    const next = answers.map((a, k) => (k === i ? choice : a));
    setAnswers(next);
    latest.current = next;
    setSaving('saving');
    const p = aiqWarmupAnswer(v.round, i, choice).then(() => setSaving('saved')).catch((e) => {
      if (e instanceof AiqApiError && e.code === 'submitted') { void submit(); return; }
      setSaving('error');
    });
    pending.current.add(p);
    void p.finally(() => pending.current.delete(p));
  };

  const q = v.questions[i];
  const done = answers.filter((a) => a !== null).length;
  return (
    <div className={`${aiqCard} p-6 sm:p-8`}>
      <div className="flex items-center justify-between gap-3">
        <p className={aiqEyebrow}>{v.label}{v.dry_run ? ' · staff dry run' : ''}</p>
        <span role="timer" aria-label="Time left" className={`rounded-full px-3 py-1 font-display text-lg font-extrabold tabular-nums ${left !== null && left < 60_000 ? 'bg-[#F84109] text-[#0B0D14]' : 'bg-white/10'}`}>{left === null ? '--:--' : mmss(left)}</span>
      </div>
      <p className="mt-2 text-sm text-[#A3A8B8]">Question {i + 1} of {v.questions.length} · {done} answered · <span aria-live="polite">{saving === 'saving' ? 'Saving…' : saving === 'saved' ? 'Saved ✓' : saving === 'error' ? 'Not saved, tap again' : ''}</span></p>
      <h2 className="mt-4 font-display text-xl font-extrabold sm:text-2xl">{q.text}</h2>
      {q.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={q.image_url} alt="" className="mt-3 max-h-64 rounded-xl" />
      )}
      <div className="mt-5 grid gap-2" role="group" aria-label="Choose an answer">
        {q.options.map((o, k) => (
          <button key={k} type="button" aria-pressed={answers[i] === k} onClick={() => pick(k)}
            className={`min-h-[48px] rounded-xl border-2 px-4 py-3 text-left transition ${answers[i] === k ? 'border-[#F84109] bg-[#F84109]/10' : 'border-white/20 hover:border-[#F84109]'}`}>
            <span className="mr-2 font-bold text-[#A3A8B8]">{String.fromCharCode(65 + k)}.</span>{o}
          </button>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button type="button" className={aiqBtnGhost} disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
        {i + 1 < v.questions.length
          ? <button type="button" className={aiqBtn} onClick={() => setI(i + 1)}>Next</button>
          : <button type="button" className={aiqBtn} disabled={submitting} onClick={() => { if (window.confirm(`Submit now? You answered ${done} of ${v.questions.length}.`)) void submit(); }}>{submitting ? 'Submitting…' : 'Submit'}</button>}
      </div>
      <ol className="mt-5 flex flex-wrap gap-2" aria-label="Jump to a question">
        {v.questions.map((_, k) => (
          <li key={k}>
            <button type="button" onClick={() => setI(k)} aria-label={`Question ${k + 1}${answers[k] !== null ? ', answered' : ''}`}
              className={`h-9 w-9 rounded-full text-sm font-bold ${k === i ? 'ring-2 ring-[#F2C14E]' : ''} ${answers[k] !== null ? 'bg-[#F84109] text-[#0B0D14]' : 'bg-white/10'}`}>{k + 1}</button>
          </li>
        ))}
      </ol>
    </div>
  );
};

const Result: React.FC<{ v: WarmupView }> = ({ v }) => (
  <div className={`${aiqCard} p-6 sm:p-8`}>
    <p className={aiqEyebrow}>{v.label} · your score</p>
    {v.result && (
      <>
        <p className="mt-2 font-display text-6xl font-extrabold">{v.result.correct}<span className="text-2xl text-[#A3A8B8]"> / {v.total}</span></p>
        {v.result.rank && <p className="mt-2 text-lg">#{v.result.rank.rank} of {v.result.rank.of} in your track so far</p>}
        {v.dry_run && <p className="mt-2 text-sm text-[#A3A8B8]">Staff dry run: not on the board.</p>}
      </>
    )}
    {v.review ? (
      <ol className="mt-6 space-y-4">
        {v.review.map((r, k) => (
          <li key={r.id} className="rounded-xl border border-white/15 bg-[#0B0D14] p-4">
            <p className="font-semibold">{k + 1}. {r.text}</p>
            <p className="mt-2 text-sm">
              <span className={r.choice === r.correct_index ? 'text-[#3CC8B4]' : 'text-[#FFB59A]'}>
                {r.choice === null ? 'Skipped.' : r.choice === r.correct_index ? 'You got it right.' : `You chose ${String.fromCharCode(65 + r.choice)}.`}
              </span>{' '}
              <b className="text-[#3CC8B4]">Answer: {String.fromCharCode(65 + r.correct_index)}. {r.options[r.correct_index]}</b>
            </p>
            {r.explanation && <p className="mt-1 text-sm text-[#C9CCD6]">{r.explanation}</p>}
          </li>
        ))}
      </ol>
    ) : (
      <p className="mt-4 text-[#C9CCD6]">Answers and explanations open when the round closes at 9 pm.</p>
    )}
  </div>
);

const Boards: React.FC<{ o: WarmupOverview }> = ({ o }) => {
  const open = o.rounds.filter((r) => r.status !== 'upcoming');
  const [round, setRound] = useState(open[open.length - 1]?.id || '');
  const [track, setTrack] = useState<string>(o.track);
  const [b, setB] = useState<WarmupBoard | null>(null);
  useEffect(() => { if (round) aiqWarmupBoard(round, track).then(setB).catch(() => setB(null)); }, [round, track]);
  if (!open.length) return null;
  return (
    <section className={`${aiqCard} p-6`} aria-labelledby="wboards">
      <h2 id="wboards" className="font-display text-2xl font-extrabold">Warm-up boards</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {open.map((r) => <button key={r.id} type="button" onClick={() => setRound(r.id)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${round === r.id ? 'bg-[#F84109] text-[#0B0D14]' : 'border border-white/20'}`}>{r.label}</button>)}
        <span className="mx-1 w-px bg-white/15" aria-hidden="true" />
        {TRACKS.map(([id, l]) => <button key={id} type="button" onClick={() => setTrack(id)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${track === id ? 'bg-white text-[#0B0D14]' : 'border border-white/20'}`}>{l}</button>)}
      </div>
      {b && b.rows.length ? (
        <ol className="mt-4 divide-y divide-white/10">
          {b.rows.map((r) => (
            <li key={r.rank} className="flex items-center gap-4 py-2">
              <span className={`w-8 font-display text-lg font-extrabold ${r.rank <= 3 ? 'text-[#F2C14E]' : 'text-[#A3A8B8]'}`}>{r.rank}</span>
              <span className="flex-1"><b>{r.name}</b><span className="text-sm text-[#A3A8B8]"> · {r.institution}</span></span>
              <span className="tabular-nums">{r.correct}/10 · {mmss(r.time_ms)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 text-[#C9CCD6]">No scores yet.</p>
      )}
    </section>
  );
};

export default function AiqWarmup() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [o, setO] = useState<WarmupOverview | null>(null);
  const [v, setV] = useState<WarmupView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const ov = await aiqWarmups();
      setO(ov);
      const live = ov.rounds.find((r) => r.status === 'live' && r.mine);
      if (live) setV(await aiqWarmup(live.id));
    } catch (e) {
      if (e instanceof AiqApiError && e.code === 'not_registered') { router.replace('/aiq/register'); return; }
      setError(e instanceof AiqApiError ? e.message : 'Could not load the warm-ups.');
    }
  }, [router]);

  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace(`/login?next=${encodeURIComponent('/aiq/warmup')}`); return; }
    void load();
  }, [user, loading, load, router]);

  const start = async () => {
    setBusy(true);
    setError('');
    try { setV(await aiqWarmupStart()); } catch (e) { setError(e instanceof AiqApiError ? e.message : 'Could not start.'); } finally { setBusy(false); }
  };
  const review = async (id: string) => {
    setError('');
    try { setV(await aiqWarmup(id)); window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { setError(e instanceof AiqApiError ? e.message : 'Could not load.'); }
  };

  const live = o?.rounds.find((r) => r.status === 'live');

  return (
    <>
      <Head>
        <title>Warm-up Sundays — AIQ India 2027 | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq/dashboard" className="text-sm font-semibold text-[#A3A8B8] hover:text-[#F5F3EE]">← My AIQ dashboard</Link>
          <p className={`${aiqEyebrow} mt-6`}>Warm-up Sundays</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold">10 questions. 10 minutes. Sunday 7–9 pm.</h1>
          <p className="mt-2 max-w-2xl text-[#C9CCD6]">Practise under a clock before the real test, and see where you stand on the warm-up board. One go per round.</p>
          {error && <p role="alert" className="mt-4 text-[#FFB59A]">{error}</p>}

          <div className="mt-8 space-y-6">
            {v && v.status === 'open' && <Play v={v} onDone={(d) => { setV(d); void aiqWarmups().then(setO).catch(() => {}); }} />}
            {v && v.status === 'submitted' && <Result v={v} />}

            {!o && !error && <div className={`${aiqCard} h-48 animate-pulse`} />}
            {o && (
              <ul className="grid gap-4 md:grid-cols-3">
                {o.rounds.map((r) => (
                  <li key={r.id} className={`${aiqCard} p-5 ${r.status === 'live' ? 'ring-2 ring-[#F84109]' : ''}`}>
                    <p className="text-sm font-semibold text-[#A3A8B8]">{r.status === 'live' ? 'Live now' : r.status === 'closed' ? 'Closed' : 'Coming up'}</p>
                    <h2 className="mt-1 font-display text-xl font-extrabold">{r.label}</h2>
                    <p className="text-sm text-[#C9CCD6]">{when(r.opens)}</p>
                    {r.mine?.status === 'submitted' ? (
                      <>
                        <p className="mt-3"><b className="font-display text-2xl">{r.mine.correct}/{r.mine.total}</b>{r.mine.rank ? <span className="text-[#A3A8B8]"> · #{r.mine.rank.rank} of {r.mine.rank.of}</span> : null}</p>
                        <button type="button" className={`${aiqBtnGhost} mt-3`} onClick={() => review(r.id)}>{r.status === 'closed' ? 'See answers' : 'My score'}</button>
                      </>
                    ) : r.status === 'live' && !v ? (
                      <button type="button" className={`${aiqBtn} mt-3`} disabled={busy} onClick={start}>{busy ? 'Starting…' : 'Play now'}</button>
                    ) : r.status === 'closed' ? (
                      <p className="mt-3 text-sm text-[#A3A8B8]">You did not play this one.</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {o && !live && o.can_dry_run && !v && (
              <p className="text-sm text-[#A3A8B8]">Staff: <button type="button" className="font-semibold text-[#FF6A3D] underline" onClick={start}>start a dry run of the next round</button> (not on the board, wipe it from the admin tab).</p>
            )}
            {o && <Boards o={o} />}
          </div>
        </div>
      </AiqShell>
    </>
  );
}
