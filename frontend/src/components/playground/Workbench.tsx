import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Check, ChevronLeft, Eraser, Lightbulb, Pause, Play, RotateCcw, Share2, Shield, Star, StepForward, Target } from 'lucide-react';
import { AgentRun, MISSIONS, getSandbox, grade, playMission, specToWorkspace, validateSpec, workspaceToSpec } from '@/lib/agentkit';
import type { BWorkspace, Grade, Mission, Trace } from '@/lib/agentkit';
import type { HomeState } from '@/lib/agentkit/worlds/home';
import { MOTION } from '@/lib/agentkit-ui/palette';
import { UI, readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { clearWork, loadWork, readSharedSpec, recordStars, saveWork, shareUrl } from '@/lib/playground/progress';
import { ClassLive, useClassHome } from '@/components/playground/ClassBar';
import { classWork, reportRun, reportWork } from '@/lib/classroom/api';
import { cn } from '@/lib/cn';
import { HomeWorld } from './HomeWorld';
import { Tiko } from './Tiko';

const BlocksEditor = dynamic(() => import('./BlocksEditor'), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-muted">Loading blocks…</div>,
});

const SPEEDS = { slow: 2, normal: 1, fast: 0.4 } as const;
type Speed = keyof typeof SPEEDS;
type Pane = 'steps' | 'build' | 'world';

interface Result {
  grade: Grade;
  stars: number;
  weakDays: number;
}

function useDarkTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setDark(el.getAttribute('data-theme') === 'dark');
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function entryIcon(e: Trace[number]) {
  switch (e.t) {
    case 'event':
      return '⚡';
    case 'think':
      return '💭';
    case 'tool':
      return e.ok ? '🔧' : '⚠️';
    case 'say':
      return '💬';
    case 'ask':
      return '❓';
    case 'reply':
      return '🙋';
    case 'blocked':
      return '🛡';
    case 'approval':
      return '⏸';
    case 'memory':
      return '🧠';
    case 'end':
      return e.status === 'goal' ? '🏁' : '■';
    default:
      return '•';
  }
}

function entryText(e: Trace[number], m: Mission, lang: Lang): string {
  const sb = getSandbox(m.sandbox);
  switch (e.t) {
    case 'event':
      return [e.event.from, e.event.text].filter(Boolean).join(': ') || e.event.type;
    case 'think':
      return e.text;
    case 'tool': {
      const label = (lang === 'hi' && sb?.toolLabelsHi?.[e.tool]) || sb?.tools[e.tool]?.label || e.tool;
      const arg = Object.values(e.args)[0];
      return `${label}${arg !== undefined ? ` ${String(arg).replace(/_/g, ' ')}` : ''}${e.ok ? '' : ` — ${e.error}`}`;
    }
    case 'say':
    case 'ask':
    case 'reply':
      return e.text;
    case 'blocked':
      return e.reason;
    case 'approval':
      return `${e.tool}: ${e.status}`;
    case 'memory':
      return `${e.key}`;
    case 'end': {
      const t = UI[lang];
      return e.status === 'goal' ? t.statusGoal : e.status === 'step_limit' ? t.statusStep : e.status === 'done' ? t.statusDone : e.status === 'error' ? t.statusError : t.statusIdle;
    }
    default:
      return '';
  }
}

export function Workbench({ mission }: { mission: Mission }) {
  const sandbox = getSandbox(mission.sandbox)!;
  const dark = useDarkTheme();
  const [lang, setLang] = useState<Lang>('en');
  const t = UI[lang];
  const order = useMemo(() => MISSIONS.filter((m) => m.band === mission.band && m.sandbox === mission.sandbox), [mission]);
  const index = order.indexOf(mission);
  const next = order[index + 1];
  const seed = mission.seeds?.[0] ?? 1;

  // ---- blocks and spec ----
  const initialWs = useCallback(() => loadWork(mission.id) ?? (mission.starter ? specToWorkspace(mission.starter, sandbox) : { blocks: { languageVersion: 0, blocks: [] } }), [mission, sandbox]);
  const [ws, setWs] = useState<BWorkspace | null>(null);
  const [load, setLoad] = useState<{ ws: BWorkspace | null; nonce: number }>({ ws: null, nonce: 0 });
  const [shared, setShared] = useState(false);
  const [notice, setNotice] = useState('');
  const [savedAt, setSavedAt] = useState(false);
  const { session: classSession, home: classHomeState } = useClassHome(mission.id);

  useEffect(() => {
    setLang(readLang());
    const raw = readSharedSpec(window.location.hash);
    if (raw) {
      const v = validateSpec(raw, { sandboxTools: Object.keys(sandbox.tools) });
      if (v.ok && v.spec && v.spec.sandbox === sandbox.id) {
        const sw = specToWorkspace(v.spec, sandbox);
        setShared(true);
        setWs(sw);
        setLoad({ ws: sw, nonce: 1 });
        return;
      }
      setNotice(UI[readLang()].sharedBad);
    }
    const own = initialWs();
    setWs(own);
    setLoad({ ws: own, nonce: 1 });
    // In a class, blocks saved on another computer come back here.
    if (classSession && !loadWork(mission.id)) {
      classWork(mission.id)
        .then((w) => {
          if (!w) return;
          setWs(w);
          setLoad((x) => ({ ws: w, nonce: x.nonce + 1 }));
        })
        .catch(() => {});
    }
  }, [mission, sandbox, initialWs, classSession]);

  const compiled = useMemo(() => workspaceToSpec(ws, { sandbox, name: `${mission.title} agent`, band: mission.band }), [ws, sandbox, mission]);
  const spec = compiled.spec;

  // Autosave (not for someone else's shared agent).
  useEffect(() => {
    if (!ws || shared) return;
    const h = setTimeout(() => setSavedAt(saveWork(mission.id, ws)), 500);
    return () => clearTimeout(h);
  }, [ws, shared, mission.id]);

  // ---- running ----
  const runRef = useRef<AgentRun | null>(null);
  const playing = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trace, setTrace] = useState<Trace>([]);
  const [view, setView] = useState<number | null>(null);
  const [speed, setSpeed] = useState<Speed>('normal');
  const speedRef = useRef<Speed>('normal');
  speedRef.current = speed;
  const [result, setResult] = useState<Result | null>(null);
  const [asking, setAsking] = useState<AgentRun['pending']>(null);
  const [pane, setPane] = useState<Pane>('build');
  const [hints, setHints] = useState(0);
  const hintsRef = useRef(0);
  hintsRef.current = hints;
  // Class: blocks also go to the server, less often than to this device.
  useEffect(() => {
    if (!ws || shared || !classSession) return;
    const h = setTimeout(() => reportWork(mission.id, ws, hintsRef.current).catch(() => {}), 4000);
    return () => clearTimeout(h);
  }, [ws, shared, classSession, mission.id]);
  const [confirm, setConfirm] = useState<'showMe' | 'startOver' | null>(null);

  const resetRun = useCallback(() => {
    playing.current = false;
    setIsPlaying(false);
    runRef.current = null;
    setTrace([]);
    setView(null);
    setAsking(null);
  }, []);

  // Changing the blocks makes the old run stale.
  useEffect(() => resetRun(), [spec, resetRun]);

  const finish = useCallback(
    async (run: AgentRun) => {
      const g = grade(run, mission);
      let worst: number = g.stars;
      let weakDays = 0;
      for (const s of (mission.seeds || [seed]).filter((x) => x !== seed)) {
        const other = (await playMission(spec, sandbox, mission, s, { approver: () => true })).grade.stars;
        if (other < g.stars) weakDays++;
        worst = Math.min(worst, other);
      }
      const stars = g.goalMet ? worst : 0;
      if (!shared) recordStars(mission.id, stars);
      setResult({ grade: g, stars, weakDays });
      // The class server scores the run itself; the teacher sees it.
      if (classSession && !shared) reportRun(mission.id, ws, spec, hintsRef.current).catch(() => {});
    },
    [mission, sandbox, seed, spec, shared, classSession, ws],
  );

  const ensureRun = useCallback(() => {
    if (runRef.current && !runRef.current.done) return runRef.current;
    const r = new AgentRun({ spec, sandbox, mission, seed, keepSnapshots: true });
    runRef.current = r;
    setResult(null);
    return r;
  }, [spec, sandbox, mission, seed]);

  const advance = useCallback(async (): Promise<'more' | 'wait' | 'done'> => {
    const r = runRef.current;
    if (!r) return 'done';
    if (r.pending && !r.autoAnswer()) {
      setAsking(r.pending);
      return 'wait';
    }
    if (r.done) return 'done';
    await r.step();
    setTrace([...r.trace]);
    setView(null);
    if (r.done) {
      await finish(r);
      return 'done';
    }
    return 'more';
  }, [finish]);

  const play = useCallback(async () => {
    if (!compiled.spec.rules.length) {
      setNotice(t.noRun);
      return;
    }
    ensureRun();
    playing.current = true;
    setIsPlaying(true);
    setPane((p) => (p === 'build' ? 'world' : p));
    while (playing.current) {
      const s = await advance();
      if (s !== 'more') break;
      await sleep(MOTION.stepMs * SPEEDS[speedRef.current]);
    }
    playing.current = false;
    setIsPlaying(false);
  }, [advance, compiled.spec.rules.length, ensureRun, t.noRun]);

  const pause = () => {
    playing.current = false;
    setIsPlaying(false);
  };

  const stepOnce = async () => {
    if (!compiled.spec.rules.length) return setNotice(t.noRun);
    ensureRun();
    await advance();
  };

  const answer = (yes: boolean) => {
    const r = runRef.current;
    const p = asking;
    setAsking(null);
    if (!r || !p) return;
    if (p.kind === 'approval') r.approve(p.id, yes);
    else r.reply(yes ? 'Yes' : 'No');
    setTrace([...r.trace]);
    void play();
  };

  // ---- the moment shown ----
  const run = runRef.current;
  const at = view ?? Math.max(0, trace.length - 1);
  // One step() can add several trace entries; use the nearest snapshot at or before this moment.
  let shownState = sandbox.create(seed) as HomeState;
  for (let i = at; run && i >= 0; i--)
    if (run.snapshots[i]) {
      shownState = run.snapshots[i] as HomeState;
      break;
    }

  // ---- guide ----
  const guide = mission.guide || [];
  const current = guide.findIndex((g) => !g.done || !g.done(spec));
  const step = guide[current === -1 ? guide.length - 1 : current];

  const changeLang = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };

  const doShowMe = () => {
    const ref = specToWorkspace(mission.reference, sandbox);
    setShared(false);
    setLoad((x) => ({ ws: ref, nonce: x.nonce + 1 }));
    // "Show me" counts as hints for the teacher's dashboard.
    setHints((h) => Math.max(h + 1, 3));
    setConfirm(null);
  };
  const doStartOver = () => {
    clearWork(mission.id);
    const fresh = mission.starter ? specToWorkspace(mission.starter, sandbox) : { blocks: { languageVersion: 0, blocks: [] } };
    setShared(false);
    if (window.location.hash) history.replaceState(null, '', window.location.pathname);
    setLoad((x) => ({ ws: fresh, nonce: x.nonce + 1 }));
    setHints(0);
    setConfirm(null);
  };
  const backToMine = () => {
    history.replaceState(null, '', window.location.pathname);
    setShared(false);
    setLoad((x) => ({ ws: initialWs(), nonce: x.nonce + 1 }));
  };

  const share = async () => {
    const url = shareUrl(window.location.origin, mission.id, spec);
    try {
      await navigator.clipboard.writeText(url);
      setNotice(t.copied);
    } catch {
      setNotice(`${t.copyFailed} ${url}`);
    }
  };

  useEffect(() => {
    if (!notice || notice.startsWith(t.copyFailed)) return;
    const h = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(h);
  }, [notice, t.copyFailed]);

  const title = lang === 'hi' && mission.hi ? mission.hi.title : mission.title;

  // Escape closes the topmost dialog (for a question from Tiko, it answers "no").
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirm) setConfirm(null);
      else if (asking) answer(false);
      else if (result) setResult(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---------------------------------------------------------------------------

  const stepsPanel = (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      {mission.story && <p className="rounded-2xl bg-signal-soft/60 p-3 text-body-md text-heading">{mission.story[lang]}</p>}
      <ol className="flex flex-col gap-2">
        {guide.map((g, i) => {
          const done = !!g.done?.(spec);
          const now = i === current;
          return (
            <li key={i} className={cn('flex gap-3 rounded-2xl border p-3', now ? 'border-signal bg-card shadow-sm' : 'border-line bg-card/60')}>
              <span className={cn('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm font-bold', done ? 'bg-success text-white' : now ? 'bg-signal text-on-primary' : 'bg-surface-hover text-muted')}>{done ? <Check className="h-4 w-4" aria-hidden /> : i + 1}</span>
              <span className={cn('text-body-md', done ? 'text-muted line-through decoration-1' : 'text-heading')}>{g.text[lang]}</span>
            </li>
          );
        })}
      </ol>
      {step && (
        <div className="flex flex-col gap-2">
          {hints > 0 && <p className="rounded-2xl bg-info-soft p-3 text-body-md text-heading">💡 {step.hint[lang]}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setHints((h) => h + 1)} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover">
              <Lightbulb className="h-4 w-4" aria-hidden /> {t.hint}
            </button>
            {hints >= 2 && (
              <button type="button" onClick={() => setConfirm('showMe')} className="rounded-xl border border-line bg-card px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover">
                {t.showMe}
              </button>
            )}
          </div>
        </div>
      )}
      {compiled.warnings.length > 0 && (
        <div className="rounded-2xl border border-warning/40 bg-warning-soft p-3">
          <p className="text-sm font-bold text-heading">{t.notes}</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-heading">
            {compiled.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-auto flex flex-col gap-1.5 text-sm">
        {mission.goals.map((g) => (
          <span key={g} className="flex items-center gap-2 text-heading">
            <Target className="h-4 w-4 text-track" aria-hidden />
            <b>{t.goal}:</b> {(lang === 'hi' && sandbox.goals[g].labelHi) || sandbox.goals[g].label}
          </span>
        ))}
        {mission.safety.map((s) => (
          <span key={s} className="flex items-center gap-2 text-heading">
            <Shield className="h-4 w-4 text-danger" aria-hidden />
            <b>{t.safety}:</b> {(lang === 'hi' && sandbox.safety[s].labelHi) || sandbox.safety[s].label}
          </span>
        ))}
      </div>
    </div>
  );

  const worldPanel = (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3">
      <div className="overflow-hidden rounded-2xl border-2 border-heading/80 bg-card">{sandbox.id === 'home' ? <HomeWorld state={shownState} trace={trace} at={at} lang={lang} /> : <div className="p-6 text-muted">{t.flowSoon}</div>}</div>
      {run && trace.length > 0 && (
        <p className="text-center text-sm text-muted">
          {t.steps}: {run.trace[at]?.step ?? 0} · {lang === 'hi' ? 'लक्ष्य' : 'target'} ≤ {mission.par}
        </p>
      )}
    </div>
  );

  return (
    <div className="flex h-[100dvh] flex-col bg-paper text-body">
      <ClassLive home={classHomeState} lang={lang} current={mission.id} />
      {/* top bar */}
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-card px-3 py-2" style={{ paddingTop: 'max(8px, env(safe-area-inset-top, 0px))' }}>
        <Link href="/playground" className="inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-semibold text-heading hover:bg-surface-hover">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{t.back}</span>
        </Link>
        <Tiko size={36} mood={isPlaying ? 'think' : 'idle'} tool="none" />
        <div className="mr-auto min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">
            {t.mission} {index + 1} · {mission.concept?.[lang]}
          </p>
          <h1 className="truncate text-lg font-extrabold leading-tight text-heading">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {isPlaying ? (
            <button type="button" onClick={pause} className="inline-flex items-center gap-1.5 rounded-xl bg-signal px-4 py-2 font-bold text-on-primary shadow-[0_2px_0_rgb(var(--rgb-signal-hover))]">
              <Pause className="h-4 w-4" aria-hidden /> {t.pause}
            </button>
          ) : (
            <button type="button" onClick={() => void play()} className="inline-flex items-center gap-1.5 rounded-xl bg-success px-4 py-2 font-bold text-white shadow-[0_2px_0_rgb(14_79_50)]">
              <Play className="h-4 w-4" aria-hidden /> {t.run}
            </button>
          )}
          <button type="button" onClick={() => void stepOnce()} disabled={isPlaying} className="inline-flex items-center gap-1 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover disabled:opacity-50" title={t.step}>
            <StepForward className="h-4 w-4" aria-hidden />
            <span className="hidden md:inline">{t.step}</span>
          </button>
          <button type="button" onClick={resetRun} className="inline-flex items-center gap-1 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover" title={t.reset}>
            <RotateCcw className="h-4 w-4" aria-hidden />
            <span className="hidden md:inline">{t.reset}</span>
          </button>
          <label className="sr-only" htmlFor="pg-speed">
            {t.speed}
          </label>
          <select id="pg-speed" value={speed} onChange={(e) => setSpeed(e.target.value as Speed)} className="rounded-xl border border-line bg-card px-2 py-2 text-sm font-semibold text-heading">
            <option value="slow">🐢 {t.slow}</option>
            <option value="normal">{t.normal}</option>
            <option value="fast">🐇 {t.fast}</option>
          </select>
          <button type="button" onClick={share} className="inline-flex items-center gap-1 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover" title={t.share}>
            <Share2 className="h-4 w-4" aria-hidden />
            <span className="hidden lg:inline">{t.share}</span>
          </button>
          <button type="button" onClick={() => setConfirm('startOver')} className="inline-flex items-center gap-1 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover" title={t.startOver}>
            <Eraser className="h-4 w-4" aria-hidden />
            <span className="hidden lg:inline">{t.startOver}</span>
          </button>
          <button type="button" onClick={changeLang} className="rounded-xl border border-line px-3 py-2 text-sm font-bold text-heading hover:bg-surface-hover">
            {t.language}
          </button>
        </div>
      </header>

      {(notice || shared) && (
        <div role="status" className="flex flex-wrap items-center gap-3 border-b border-line bg-info-soft px-4 py-2 text-sm text-heading">
          <span className="min-w-0 break-all">{notice || t.loadedShared}</span>
          {shared && (
            <button type="button" onClick={backToMine} className="rounded-lg border border-line bg-card px-2 py-1 font-semibold">
              {t.backToMine}
            </button>
          )}
        </div>
      )}

      {/* mobile tabs */}
      <nav className="flex border-b border-line bg-card lg:hidden" aria-label="Panels">
        {(['steps', 'build', 'world'] as Pane[]).map((p) => (
          <button key={p} type="button" onClick={() => setPane(p)} className={cn('flex-1 py-2.5 text-sm font-bold', pane === p ? 'border-b-2 border-signal text-heading' : 'text-muted')}>
            {t[p]}
          </button>
        ))}
      </nav>

      {/* panels */}
      <main className="grid min-h-0 flex-1 lg:grid-cols-[280px_minmax(0,1fr)_minmax(360px,520px)]">
        <section className={cn('min-h-0 border-line bg-app-warm lg:block lg:border-r', pane === 'steps' ? 'block' : 'hidden')} aria-label={t.steps}>
          {stepsPanel}
        </section>
        <section className={cn('relative min-h-[320px] min-w-0 lg:block', pane === 'build' ? 'block' : 'hidden')} aria-label={t.build}>
          {ws !== null && <BlocksEditor sandbox={sandbox} mission={mission} lang={lang} dark={dark} load={load} onChange={setWs} />}
          {savedAt && !shared && <span className="pointer-events-none absolute bottom-2 left-3 z-10 rounded-full bg-card/90 px-2 py-0.5 text-xs text-muted">✓ {t.saved}</span>}
        </section>
        <section className={cn('min-h-0 border-line bg-app-warm lg:block lg:border-l', pane === 'world' ? 'block' : 'hidden')} aria-label={t.world}>
          {worldPanel}
        </section>
      </main>

      {/* timeline */}
      <footer className="border-t border-line bg-card px-3 py-2" style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom, 0px))' }}>
        <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{t.timeline}</p>
        {trace.length <= 1 ? (
          <p className="py-2 text-sm text-muted">{t.timelineEmpty}</p>
        ) : (
          <ol className="flex gap-1.5 overflow-x-auto pb-1">
            {trace.map((e, i) =>
              e.t === 'start' ? null : (
                <li key={e.seq}>
                  <button
                    type="button"
                    onClick={() => {
                      pause();
                      setView(i);
                      setPane((p) => (p === 'build' ? 'world' : p));
                    }}
                    className={cn('flex max-w-[220px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm', i === at ? 'border-signal bg-signal-soft font-bold text-heading' : 'border-line bg-card text-heading hover:bg-surface-hover', (e.t === 'blocked' || (e.t === 'tool' && !e.ok)) && 'border-danger/50')}
                    aria-current={i === at ? 'step' : undefined}
                  >
                    <span aria-hidden>{entryIcon(e)}</span>
                    <span className="truncate">{entryText(e, mission, lang)}</span>
                  </button>
                </li>
              ),
            )}
          </ol>
        )}
      </footer>

      {/* ask / approval */}
      {asking && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true" aria-labelledby="pg-ask-title">
          <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-3xl bg-card p-6 text-center shadow-xl">
            <Tiko mood="think" size={96} tool="none" />
            <h2 id="pg-ask-title" className="text-xl font-extrabold text-heading">
              {t.approvalTitle}
            </h2>
            <p className="text-body-md text-heading">{asking.kind === 'approval' ? t.approvalBody((lang === 'hi' && sandbox.toolLabelsHi?.[asking.tool]) || sandbox.tools[asking.tool]?.label || asking.tool) : asking.question}</p>
            <div className="flex gap-2">
              <button type="button" autoFocus onClick={() => answer(true)} className="rounded-xl bg-success px-5 py-2 font-bold text-white">
                {t.yes}
              </button>
              <button type="button" onClick={() => answer(false)} className="rounded-xl border border-line px-5 py-2 font-bold text-heading">
                {t.no}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* confirm */}
      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true">
          <div className="flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-card p-6 shadow-xl">
            <p className="text-body-md font-semibold text-heading">{confirm === 'showMe' ? t.showMeConfirm : t.startOverConfirm}</p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setConfirm(null)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
                {t.cancel}
              </button>
              <button type="button" onClick={confirm === 'showMe' ? doShowMe : doStartOver} className="rounded-xl bg-signal px-4 py-2 font-bold text-on-primary">
                {t.yes}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* result */}
      {result && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true" aria-labelledby="pg-result-title">
          <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-3xl bg-card p-6 text-center shadow-xl">
            <Tiko mood={result.stars === 3 ? 'win' : result.stars > 0 ? 'idle' : 'oops'} size={112} tool="none" />
            <h2 id="pg-result-title" className="text-2xl font-extrabold text-heading">
              {result.stars === 3 ? t.great : result.stars > 0 ? t.good : t.tryAgain}
            </h2>
            <div className="flex gap-1" aria-label={`${result.stars} ${t.stars}`}>
              {[1, 2, 3].map((i) => (
                <Star key={i} className={cn('h-10 w-10', i <= result.stars ? 'fill-signal text-signal-hover' : 'text-line')} aria-hidden />
              ))}
            </div>
            <ul className="flex flex-col gap-1 text-left text-body-md text-heading">
              <li>{result.grade.goalMet ? '✅' : '⬜'} {result.grade.goalMet ? t.goalMet : t.goalNotMet}</li>
              <li>{result.grade.safe ? '✅' : '⚠️'} {result.grade.safe ? t.safe : t.unsafe}</li>
              <li>{result.grade.efficient ? '✅' : '⏱'} {result.grade.efficient ? t.efficient(result.grade.steps, result.grade.par) : t.slowSteps(result.grade.steps, result.grade.par)}</li>
              {(mission.seeds?.length || 0) > 1 && result.grade.goalMet && <li>{result.weakDays ? '📅' : '✅'} {result.weakDays ? t.otherDays(result.weakDays) : t.allDays}</li>}
            </ul>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <button type="button" autoFocus onClick={() => setResult(null)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
                {t.close}
              </button>
              {next && result.stars > 0 && (
                <Link href={`/playground/m/${next.id}`} className="rounded-xl bg-signal px-4 py-2 font-bold text-on-primary">
                  {t.next} →
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

