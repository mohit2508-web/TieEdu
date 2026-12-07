import React, { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { AlertTriangle, CheckCircle2, Clock, Play, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSecureMode } from '@/hooks/useSecureMode';
import { AttemptView, TestItem, TestState, testAttempt, testLaunchExam, testNextSection, testRun, testSave, testStart, testState, testStrike, testSubmit } from '@/lib/fellowshipApi';

/**
 * The Fellowship entry test (FELLOWSHIP_PORTAL_PLAN.md §4.6; GLA plan Pillar 1).
 *
 * The server owns the clock, the section and the strikes; this screen shows
 * them. Answers save on every change (a second after typing stops) and the
 * whole section re-saves every 30 seconds, so a dropped connection loses
 * nothing. Secure mode: full screen, no copy or paste; three warnings submit
 * the test and flag a re-sit.
 */

const SECTION_TITLE: Record<string, string> = { A: 'Problem-solving', B1: 'Technical fundamentals', B2: 'Coding', C: 'Learning agility' };

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

type Draft = Record<string, { answer?: any; code?: { lang: string; code: string } }>;

const Question: React.FC<{ slug: string; item: TestItem; value: Draft[string] | undefined; onChange: (v: Draft[string]) => void }> = ({ slug, item, value, onChange }) => {
  const [run, setRun] = useState<Awaited<ReturnType<typeof testRun>> | null>(null);
  const [runErr, setRunErr] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const sel: string[] = Array.isArray(value?.answer) ? value!.answer : [];

  if (item.kind === 'coding' && item.coding) {
    const lang = value?.code?.lang || item.coding.languages[0];
    const code = value?.code?.code ?? item.coding.starter[lang] ?? '';
    const doRun = async () => {
      setRunning(true);
      setRunErr(null);
      try {
        setRun(await testRun(slug, item.item_id, lang, code));
      } catch (e: any) {
        setRunErr(e.message);
      } finally {
        setRunning(false);
      }
    };
    return (
      <div className="space-y-3">
        <p className="text-base text-heading whitespace-pre-line">{item.stem}</p>
        {item.coding.samples.map((t, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="font-bold text-[--text-muted] mb-1">Sample input {i + 1}</p>
              <pre className="bg-app-warm border border-line rounded-lg p-2 font-mono whitespace-pre-wrap">{t.input}</pre>
            </div>
            <div>
              <p className="font-bold text-[--text-muted] mb-1">Expected output</p>
              <pre className="bg-app-warm border border-line rounded-lg p-2 font-mono whitespace-pre-wrap">{t.output}</pre>
            </div>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <label className="text-sm font-semibold text-heading" htmlFor={`lang-${item.item_id}`}>
            Language
          </label>
          <select id={`lang-${item.item_id}`} value={lang} onChange={(e) => onChange({ code: { lang: e.target.value, code: value?.code?.code ?? item.coding!.starter[e.target.value] ?? '' } })} className="h-9 rounded-lg border border-line bg-[var(--bg-surface)] px-2 text-sm">
            {item.coding.languages.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <textarea
          aria-label="Your code"
          value={code}
          onChange={(e) => onChange({ code: { lang, code: e.target.value } })}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const t = e.currentTarget;
              const start = t.selectionStart;
              const next = `${code.slice(0, start)}    ${code.slice(t.selectionEnd)}`;
              onChange({ code: { lang, code: next } });
              requestAnimationFrame(() => t.setSelectionRange(start + 4, start + 4));
            }
          }}
          spellCheck={false}
          rows={16}
          className="w-full rounded-xl border border-line bg-[#0f172a] text-[#e2e8f0] p-3 font-mono text-sm leading-relaxed focus:outline-none focus:ring-4 focus:ring-signal/20"
        />
        <div className="flex items-center gap-3">
          <button onClick={doRun} disabled={running} className="btn btn-ghost px-4 text-sm focus-ring">
            <Play className="w-4 h-4" /> {running ? 'Running…' : 'Run sample tests'}
          </button>
          <span className="text-xs text-[--text-muted]">Hidden tests run once, after you submit. Your code saves as you type.</span>
        </div>
        {runErr && <p className="text-sm font-semibold text-danger">{runErr}</p>}
        {run && (
          <div className="rounded-xl border border-line p-3 text-sm">
            <p className={`font-bold ${run.verdict === 'accepted' ? 'text-success' : 'text-danger'}`}>
              {run.passed} of {run.total} sample tests passed
            </p>
            {run.compile_error && <pre className="mt-2 text-xs font-mono whitespace-pre-wrap text-danger">{run.compile_error}</pre>}
            {run.tests
              .filter((t) => !t.passed)
              .map((t) => (
                <div key={t.index} className="mt-2 text-xs">
                  <p className="font-semibold">Sample {t.index}: {t.status === 'ok' ? 'wrong output' : t.status.replace('_', ' ')}</p>
                  <pre className="font-mono whitespace-pre-wrap">Your output: {t.actual || '(nothing)'}</pre>
                  {t.stderr && <pre className="font-mono whitespace-pre-wrap text-danger">{t.stderr}</pre>}
                </div>
              ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <p className="text-base text-heading whitespace-pre-line">{item.stem}</p>
      {item.kind === 'numeric' ? (
        <input
          type="text"
          inputMode="decimal"
          aria-label="Your answer"
          value={value?.answer ?? ''}
          onChange={(e) => onChange({ answer: e.target.value.replace(/[^0-9.\-]/g, '') })}
          className="mt-3 h-11 w-48 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-base font-mono focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10"
        />
      ) : (
        <div className="mt-3 space-y-2" role={item.kind === 'mcq_single' ? 'radiogroup' : 'group'}>
          {item.kind === 'mcq_multi' && <p className="text-xs font-semibold text-[--text-muted]">Choose all that are correct.</p>}
          {item.options.map((o) => {
            const on = sel.includes(o.id);
            return (
              <label key={o.id} className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 cursor-pointer ${on ? 'border-signal bg-signal-soft' : 'border-line hover:bg-surface-hover'}`}>
                <input
                  type={item.kind === 'mcq_single' ? 'radio' : 'checkbox'}
                  name={item.item_id}
                  checked={on}
                  onChange={() => onChange({ answer: item.kind === 'mcq_single' ? [o.id] : on ? sel.filter((x) => x !== o.id) : [...sel, o.id] })}
                  className="mt-1"
                />
                <span className="text-sm text-heading">
                  <span className="font-mono mr-2">{o.id}</span>
                  {o.text}
                </span>
              </label>
            );
          })}
          {sel.length > 0 && (
            <button onClick={() => onChange({ answer: [] })} className="text-xs font-semibold text-link focus-ring rounded">
              Clear answer
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default function FellowshipTestPage() {
  const router = useRouter();
  const slug = typeof router.query.slug === 'string' ? router.query.slug : '';
  const { user, loading } = useAuth();
  const [state, setState] = useState<TestState | null>(null);
  const [view, setView] = useState<AttemptView | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [current, setCurrent] = useState(0);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [error, setError] = useState<string | null>(null);
  const dirty = useRef<Set<string>>(new Set());
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const inProgress = view?.status === 'in_progress';

  const loadState = useCallback(async () => {
    if (!slug) return;
    try {
      const st = await testState(slug);
      setState(st);
      // E8d-2: on TiEEdu Exam the paper and clock live there; this page only launches.
      if ((st.state === 'in_progress' || st.state === 'finished') && !st.exam_portal) {
        const v = await testAttempt(slug);
        setView(v);
      }
    } catch (e: any) {
      setError(e.message);
    }
  }, [slug]);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(router.asPath)}`);
  }, [loading, user, router]);
  useEffect(() => {
    if (user) void loadState();
  }, [user, loadState]);

  // When a new section arrives, take its saved answers as the starting draft.
  useEffect(() => {
    if (!view?.items) return;
    const next: Draft = {};
    for (const it of view.items) if (it.saved) next[it.item_id] = it.kind === 'coding' ? { code: it.saved.code || undefined } : { answer: it.saved.answer };
    setDraft(next);
    setCurrent(0);
    setSecondsLeft(view.seconds_left || 0);
    dirty.current.clear();
  }, [view?.section?.index, view?.items]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback(
    async (itemId: string, value: Draft[string]) => {
      setSaveState('saving');
      try {
        const r = await testSave(slug, itemId, value);
        dirty.current.delete(itemId);
        setSecondsLeft(r.seconds_left);
        setSaveState('saved');
      } catch (e: any) {
        if (e.status === 409) {
          // The section ended on the server: fetch where we are now.
          setView(await testAttempt(slug));
        } else setSaveState('offline');
      }
    },
    [slug]
  );

  const change = (itemId: string, value: Draft[string]) => {
    setDraft((d) => ({ ...d, [itemId]: value }));
    dirty.current.add(itemId);
    clearTimeout(timers.current[itemId]);
    timers.current[itemId] = setTimeout(() => void save(itemId, value), 1000);
  };

  // Every 30 seconds: re-save anything not yet confirmed, and re-sync the clock.
  useEffect(() => {
    if (!inProgress) return;
    const t = setInterval(() => {
      for (const id of [...dirty.current]) void save(id, draft[id]);
    }, 30_000);
    return () => clearInterval(t);
  }, [inProgress, draft, save]);

  // Local countdown; at zero the server moves the section on.
  useEffect(() => {
    if (!inProgress) return;
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [inProgress]);
  useEffect(() => {
    if (inProgress && secondsLeft === 0) {
      const t = setTimeout(async () => setView(await testAttempt(slug)), 3000);
      return () => clearTimeout(t);
    }
  }, [secondsLeft, inProgress, slug]);

  const secure = useSecureMode({
    active: !!inProgress,
    limit: 3,
    onLimit: () => undefined,
  });
  const lastStrikes = useRef(0);
  useEffect(() => {
    if (secure.strikes > lastStrikes.current) {
      lastStrikes.current = secure.strikes;
      testStrike(slug, secure.warning || 'Secure mode warning')
        .then(async (r) => {
          if (r.status !== 'in_progress') setView(await testAttempt(slug));
        })
        .catch(() => undefined);
    }
  }, [secure.strikes, secure.warning, slug]);

  const begin = async () => {
    setError(null);
    try {
      secure.enterFullscreen();
      await testStart(slug);
      await loadState();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const flushAll = async () => {
    for (const id of [...dirty.current]) await save(id, draft[id]);
  };
  // In-page confirmation: a browser confirm() dialog blurs the window, which secure mode would count as a warning.
  const [confirming, setConfirming] = useState<string | null>(null);
  const askFinish = () => {
    const last = (view?.section?.index ?? 0) + 1 >= (view?.section?.count ?? 1);
    const unanswered = (view?.items || []).filter((it) => {
      const v = draft[it.item_id];
      return !v || (it.kind === 'coding' ? !v.code?.code?.trim() : Array.isArray(v.answer) ? !v.answer.length : v.answer === undefined || v.answer === '');
    }).length;
    setConfirming(`${unanswered ? `${unanswered} question${unanswered === 1 ? '' : 's'} unanswered. ` : ''}${last ? 'Submit your test? You cannot come back.' : 'Finish this section? You cannot come back to it.'}`);
  };
  const finishSection = async () => {
    const last = (view?.section?.index ?? 0) + 1 >= (view?.section?.count ?? 1);
    setConfirming(null);
    await flushAll();
    try {
      if (last) await testSubmit(slug);
      else await testNextSection(slug);
      setView(await testAttempt(slug));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const title = 'Entry test · TiEEdu Fellowship';
  const shell = (children: React.ReactNode) => (
    <>
      <Head>
        <title>{title}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className="min-h-screen bg-app-warm">{children}</div>
    </>
  );

  if (!user || !state) return shell(<p className="p-8 text-sm text-[--text-muted]">{error || 'Loading…'}</p>);

  // E8d-2: the entry test runs on TiEEdu Exam (L4 in the college lab, Safe Exam Browser).
  if (state.exam_portal) {
    const launch = async () => {
      setError(null);
      try {
        const r = await testLaunchExam(slug);
        window.location.assign(r.launch_url);
      } catch (e: any) {
        setError(e.message);
      }
    };
    return shell(
      <div className="mx-auto max-w-[640px] px-4 py-12">
        <div className="rounded-2xl border border-line bg-[var(--bg-surface)] p-6 space-y-4">
          <h1 className="font-display text-2xl font-bold text-heading">Entry test</h1>
          {state.state === 'finished' ? (
            state.resit_required ? (
              <p className="text-base text-body flex gap-2">
                <ShieldAlert className="w-5 h-5 text-danger shrink-0" /> Your test is flagged for a re-sit, not scored as zero. Speak to your College Advisor.
              </p>
            ) : (
              <p className="text-base text-body flex gap-2">
                <CheckCircle2 className="w-5 h-5 text-success shrink-0" /> Submitted. Results come out after every paper is scored twice and checked.
              </p>
            )
          ) : state.state === 'ready' || state.state === 'in_progress' ? (
            <>
              <ul className="list-disc pl-5 text-sm text-body space-y-1">
                <li>The test opens on TiEEdu Exam, in Safe Exam Browser on the lab computer. The invigilator checks you in at the door.</li>
                <li>Four timed sections, one after another. When a section ends you cannot go back to it.</li>
                <li>There is no negative marking: answer every question.</li>
              </ul>
              <button onClick={launch} className="btn btn-primary px-6 h-11 text-base focus-ring">
                {state.state === 'in_progress' ? 'Continue on TiEEdu Exam' : 'Start on TiEEdu Exam'}
              </button>
            </>
          ) : state.state === 'waiting' ? (
            <p className="text-base text-body flex gap-2">
              <Clock className="w-5 h-5 shrink-0" /> Your slot is being set up on TiEEdu Exam. Stay in the lab; the invigilator will tell you when to start.
            </p>
          ) : state.state === 'no_slot' ? (
            <p className="text-base text-body">
              You have no test slot booked.{' '}
              <Link href={`/fellowship/c/${slug}`} className="text-link underline">
                Book one first
              </Link>
              .
            </p>
          ) : (
            <p className="text-base text-body">
              Register for the programme first.{' '}
              <Link href={`/fellowship/c/${slug}`} className="text-link underline">
                Go to the programme page
              </Link>
              .
            </p>
          )}
          {error && <p className="text-sm font-semibold text-danger">{error}</p>}
          {state.state !== 'ready' && state.state !== 'in_progress' && (
            <button onClick={() => void loadState()} className="btn btn-ghost px-4 text-sm focus-ring">
              Check again
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!view || view.status !== 'in_progress') {
    const finished = view && view.status !== 'in_progress';
    return shell(
      <div className="mx-auto max-w-[640px] px-4 py-12">
        <div className="rounded-2xl border border-line bg-[var(--bg-surface)] p-6 space-y-4">
          <h1 className="font-display text-2xl font-bold text-heading">Entry test</h1>
          {finished ? (
            view!.resit_required ? (
              <p className="text-base text-body flex gap-2">
                <ShieldAlert className="w-5 h-5 text-danger shrink-0" /> Your test ended after three secure-mode warnings. It is flagged for a re-sit, not scored as zero. Speak to your invigilator or College Advisor.
              </p>
            ) : (
              <p className="text-base text-body flex gap-2">
                <CheckCircle2 className="w-5 h-5 text-success shrink-0" /> Submitted. Results are released within 48 hours of the last slot, after every paper is scored twice.
              </p>
            )
          ) : state.state === 'ready' ? (
            <>
              <ul className="list-disc pl-5 text-sm text-body space-y-1">
                <li>Four timed sections, one after another. When a section ends you cannot go back to it.</li>
                <li>The test runs full screen. Leaving it, switching windows or exiting full screen gives a warning; the third warning submits your test.</li>
                <li>Copy and paste are off. Answers save automatically.</li>
                <li>There is no negative marking: answer every question.</li>
              </ul>
              <button onClick={begin} className="btn btn-primary px-6 h-11 text-base focus-ring">
                Start the test
              </button>
            </>
          ) : state.state === 'waiting' ? (
            <p className="text-base text-body flex gap-2">
              <Clock className="w-5 h-5 shrink-0" /> Your slot ({state.slot.room}) has not been started yet. Stay in the lab; the invigilator will start it.
            </p>
          ) : state.state === 'missed' ? (
            <p className="text-base text-body">Entry to your slot has closed. Speak to the invigilator about a re-sit.</p>
          ) : state.state === 'no_slot' ? (
            <p className="text-base text-body">
              You have no test slot booked.{' '}
              <Link href={`/fellowship/c/${slug}`} className="text-link underline">
                Book one first
              </Link>
              .
            </p>
          ) : (
            <p className="text-base text-body">
              Register for the programme first.{' '}
              <Link href={`/fellowship/c/${slug}`} className="text-link underline">
                Go to the programme page
              </Link>
              .
            </p>
          )}
          {error && <p className="text-sm font-semibold text-danger">{error}</p>}
          {state.state !== 'ready' && state.state !== 'in_progress' && (
            <button onClick={() => void loadState()} className="btn btn-ghost px-4 text-sm focus-ring">
              Check again
            </button>
          )}
        </div>
      </div>
    );
  }

  const items = view.items || [];
  const item = items[Math.min(current, items.length - 1)];
  const low = secondsLeft <= 300;

  return shell(
    <div className="flex flex-col min-h-screen">
      <header className="sticky top-0 z-30 bg-[var(--bg-surface)] border-b border-line">
        <div className="mx-auto max-w-[1100px] px-4 h-14 flex items-center gap-4">
          <p className="font-display font-bold text-heading">
            Section {view.section!.index + 1} of {view.section!.count} · {SECTION_TITLE[view.section!.code] || view.section!.code}
          </p>
          <div className="flex-1" />
          <span className={`text-xs font-semibold ${saveState === 'offline' ? 'text-danger' : 'text-[--text-muted]'}`}>
            {saveState === 'saving' ? 'Saving…' : saveState === 'offline' ? 'Not saved: check the connection' : 'All answers saved'}
          </span>
          <span className={`font-mono text-lg font-bold tabular-nums flex items-center gap-1.5 ${low ? 'text-danger' : 'text-heading'}`} aria-live="polite">
            <Clock className="w-4 h-4" /> {mmss(secondsLeft)}
          </span>
        </div>
      </header>

      {secure.warning && (
        <div role="alert" className="bg-warning-soft border-b border-money/40 text-amber-deep">
          <div className="mx-auto max-w-[1100px] px-4 py-2 flex items-center gap-3 text-sm font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" /> {secure.warning}
            <button
              onClick={() => {
                secure.dismissWarning();
                secure.enterFullscreen();
              }}
              className="ml-auto btn btn-ghost px-3 text-xs focus-ring"
            >
              Return to full screen
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 mx-auto w-full max-w-[1100px] px-4 py-6 grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-6">
        <div className="space-y-4 min-w-0">
          {view.passage && (
            <details open className="rounded-2xl border border-line bg-[var(--bg-surface)] p-4">
              <summary className="font-display font-bold text-heading cursor-pointer">Read: {view.passage.title}</summary>
              <div className="mt-3 text-sm text-body whitespace-pre-line leading-relaxed max-h-[45vh] overflow-auto">{view.passage.body}</div>
            </details>
          )}
          {item && (
            <section className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted] mb-2">
                Question {item.n} of {items.length}
              </p>
              <Question key={item.item_id} slug={slug} item={item} value={draft[item.item_id]} onChange={(v) => change(item.item_id, v)} />
            </section>
          )}
          <div className="flex items-center gap-2">
            <button onClick={() => setCurrent((c) => Math.max(0, c - 1))} disabled={current === 0} className="btn btn-ghost px-4 text-sm focus-ring">
              Previous
            </button>
            <button onClick={() => setCurrent((c) => Math.min(items.length - 1, c + 1))} disabled={current >= items.length - 1} className="btn btn-ghost px-4 text-sm focus-ring">
              Next
            </button>
            <div className="flex-1" />
            <button onClick={askFinish} className="btn btn-primary px-5 text-sm focus-ring">
              {view.section!.index + 1 >= view.section!.count ? 'Submit test' : 'Finish section'}
            </button>
          </div>
          {confirming && (
            <div role="alertdialog" aria-label="Confirm" className="rounded-2xl border border-signal bg-signal-soft p-4 flex flex-wrap items-center gap-3">
              <p className="text-sm font-semibold text-heading flex-1">{confirming}</p>
              <button onClick={finishSection} className="btn btn-primary px-4 text-sm focus-ring">
                Yes, continue
              </button>
              <button onClick={() => setConfirming(null)} className="btn btn-ghost px-4 text-sm focus-ring">
                Go back
              </button>
            </div>
          )}
          {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        </div>
        <aside className="lg:sticky lg:top-20 self-start rounded-2xl border border-line bg-[var(--bg-surface)] p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted] mb-2">Questions</p>
          <div className="grid grid-cols-6 lg:grid-cols-5 gap-1.5">
            {items.map((it, i) => {
              const v = draft[it.item_id];
              const answered = !!v && (it.kind === 'coding' ? !!v.code?.code?.trim() : Array.isArray(v.answer) ? v.answer.length > 0 : v.answer !== undefined && v.answer !== '');
              return (
                <button
                  key={it.item_id}
                  onClick={() => setCurrent(i)}
                  aria-label={`Question ${it.n}${answered ? ', answered' : ''}`}
                  aria-current={i === current ? 'step' : undefined}
                  className={`h-9 rounded-lg text-sm font-bold tabular-nums focus-ring ${i === current ? 'ring-2 ring-signal' : ''} ${answered ? 'bg-signal text-white' : 'bg-surface-hover text-body'}`}
                >
                  {it.n}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[--text-muted] mt-3">
            Warnings: {Math.max(view.strikes || 0, secure.strikes)} of 2 allowed
          </p>
        </aside>
      </main>
    </div>
  );
}
