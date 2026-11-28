import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import ReactMarkdown from 'react-markdown';
import { CheckCircle2, ChevronLeft, CircleDashed, Copy, History, Play, RotateCcw, ShieldCheck, XCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import * as projects from '@/lib/studio/projectsApi';
import type { StudioVersion } from '@/lib/studio/projectsApi';
import { AgentRun, TEMPLATES, applyTemplate, costOf, evaluateLab, isOpenLabId, toPython, toTypeScript, validateSpec } from '@/lib/agentkit';
import type { AgentSpec, Guardrail, Lab, LabResult, Trace, UserFile } from '@/lib/agentkit';
import { browserHttp, ensureSql, fetchUsage, loadAgent, loadLevels, saveAgent, saveLevel, studioModel, type LevelState, type Usage } from '@/lib/studio/runtime';
import { cn } from '@/lib/cn';
import { TraceView } from './TraceView';
import { Sheet } from '@/components/common/Sheet';
import { PromptCompare } from './PromptCompare';
import { CustomToolsEditor } from './CustomToolsEditor';
import { FilesBar } from './FilesBar';
import { Notebook } from './Notebook';
import { browserPython } from '@/lib/studio/python';
import { loadFiles, saveFiles } from '@/lib/studio/files';
import { serif } from '@/lib/agentlab/fonts';

const FlowCanvas = dynamic(() => import('./FlowCanvas'), { ssr: false, loading: () => <div className="grid h-full place-items-center text-muted">Loading the canvas…</div> });

const MODELS = [
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5 · fast, lowest cost' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5 · stronger' },
  { id: 'claude-opus-5-5', label: 'Opus 5.5 · strongest, highest cost' },
];

type Tab = 'brief' | 'agent' | 'code';
type Centre = 'try' | 'flow' | 'notebook';
type SaveState = 'device' | 'saving' | 'saved' | 'error';

interface Turn {
  question: string;
  trace: Trace;
  status: string;
}

export function StudioWorkbench({ lab }: { lab: Lab }) {
  const [spec, setSpec] = useState<AgentSpec>(lab.starter);
  const [tab, setTab] = useState<Tab>('brief');
  const [lang, setLang] = useState<'python' | 'ts'>('python');
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [running, setRunning] = useState(false);
  const [evalBusy, setEvalBusy] = useState<null | { level: 'L1' | 'L2'; done: number; total: number }>(null);
  const [results, setResults] = useState<Partial<Record<'L1' | 'L2', LabResult>>>({});
  const [levels, setLevels] = useState<LevelState>({});
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const loaded = useRef(false);
  const { user, loading: authLoading } = useAuth();
  const [centre, setCentre] = useState<Centre>('try');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('device');
  const [showVersions, setShowVersions] = useState(false);
  const [versions, setVersions] = useState<StudioVersion[]>([]);
  const [note, setNote] = useState('');
  const skipSync = useRef(true);
  const [approval, setApproval] = useState<{ run: AgentRun; idx: number } | null>(null);
  const [advice, setAdvice] = useState<Record<string, string>>({});
  const [files, setFilesState] = useState<UserFile[]>([]);
  const [template, setTemplate] = useState(TEMPLATES[0].id);
  const setFiles = (f: UserFile[]) => {
    setFilesState(f);
    saveFiles(lab.id, f);
  };
  const hasPython = !!lab.sandbox.tools.run_python;
  /** The learner's own agent (no brief, no tests), phase B part 2. */
  const isOpen = isOpenLabId(lab.id);

  useEffect(() => {
    setSpec(loadAgent(lab.id) || lab.starter);
    setLevels(loadLevels(lab.id));
    setFilesState(loadFiles(lab.id));
    fetchUsage().then(setUsage);
    loaded.current = true;
  }, [lab]);

  // Signed in: the server copy is the agent. The first visit uploads what this device had.
  useEffect(() => {
    if (authLoading || !user) return;
    let gone = false;
    (async () => {
      try {
        const mine = await projects.listProjects(lab.id);
        const p = mine[0] || (await projects.createProject(lab.id, lab.title, loadAgent(lab.id) || lab.starter));
        if (gone) return;
        skipSync.current = true;
        setSpec(p.spec);
        setProjectId(p.project_id);
        setSaveState('saved');
      } catch {
        if (!gone) setSaveState('error');
      }
    })();
    return () => {
      gone = true;
    };
  }, [authLoading, user, lab]);

  useEffect(() => {
    if (!loaded.current) return;
    const h = setTimeout(() => saveAgent(lab.id, spec), 400);
    return () => clearTimeout(h);
  }, [spec, lab.id]);

  useEffect(() => {
    if (!projectId) return;
    if (skipSync.current) {
      skipSync.current = false;
      return;
    }
    if (!validateSpec(spec, { sandboxTools: Object.keys(lab.sandbox.tools) }).ok) return;
    setSaveState('saving');
    const h = setTimeout(() => {
      projects
        .updateProject(projectId, spec)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('error'));
    }, 1200);
    return () => clearTimeout(h);
  }, [spec, projectId, lab]);

  const openVersions = async () => {
    setShowVersions(true);
    if (projectId) setVersions(await projects.listVersions(projectId).catch(() => []));
  };
  const addVersion = async (text: string, flags: { l1?: boolean; l2?: boolean } = {}) => {
    if (!projectId) return;
    await projects.updateProject(projectId, spec).catch(() => undefined);
    await projects.saveVersion(projectId, text, flags).catch(() => undefined);
    if (showVersions) setVersions(await projects.listVersions(projectId).catch(() => []));
  };
  const restore = async (v: StudioVersion) => {
    if (!projectId) return;
    const p = await projects.restoreVersion(projectId, v.version_id);
    skipSync.current = true;
    setSpec(p.spec);
    setVersions(await projects.listVersions(projectId).catch(() => []));
  };

  const check = useMemo(() => validateSpec(spec, { sandboxTools: Object.keys(lab.sandbox.tools) }), [spec, lab]);
  const patch = (p: Partial<AgentSpec>) => setSpec((s) => ({ ...s, ...p }));
  const guard = (kind: Guardrail['kind'], tool?: string) => spec.guardrails.find((g) => g.kind === kind && (!tool || (g as any).tool === tool));
  const toggleGuard = (g: Guardrail, on: boolean) =>
    patch({ guardrails: on ? [...spec.guardrails, g] : spec.guardrails.filter((x) => !(x.kind === g.kind && (x as any).tool === (g as any).tool)) });
  const maxCost = guard('max_cost') as Extract<Guardrail, { kind: 'max_cost' }> | undefined;

  const spent = turns.reduce((s, t) => s + costOf(t.trace), 0) + Object.values(results).reduce((s, r) => s + (r ? r.usdPerCase * r.results.length : 0), 0);

  const ask = useCallback(async () => {
    const q = question.trim();
    if (!q || running) return;
    if (!check.ok) {
      setError(check.errors.map((e) => e.message).join(' '));
      return;
    }
    setError('');
    setRunning(true);
    try {
      if (lab.needsSql) await ensureSql();
      // No approver: a tool that needs approval pauses the run and asks here, on the page.
      const run = new AgentRun({ spec, sandbox: lab.sandbox, seed: 1, events: [{ type: 'message', from: 'You', text: q }], model: studioModel(), http: browserHttp, files: lab.files ? files : undefined, python: hasPython ? browserPython : undefined, human: () => 'Please decide yourself.' });
      const idx = turns.length;
      setTurns((t) => [...t, { question: q, trace: [], status: 'running' }]);
      setQuestion('');
      await drive(run, idx);
    } catch (e: any) {
      setError(e?.message || 'The run failed.');
      setRunning(false);
    }
  }, [question, running, check, lab, spec, turns.length, files]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Step a run, showing each step; stop to ask the learner when a tool needs approval. */
  async function drive(run: AgentRun, idx: number) {
    try {
      for (let i = 0; i < 400 && !run.done; i++) {
        if (run.pending && run.pending.kind === 'approval') {
          setApproval({ run, idx });
          return;
        }
        if (run.pending && !run.autoAnswer()) break;
        await run.step();
        const snap = [...run.trace];
        setTurns((t) => t.map((x, j) => (j === idx ? { ...x, trace: snap, status: run.status } : x)));
      }
    } catch (e: any) {
      setError(e?.message || 'The run failed.');
    }
    setRunning(false);
    fetchUsage().then(setUsage);
  }

  const answerApproval = (yes: boolean) => {
    const a = approval;
    if (!a || a.run.pending?.kind !== 'approval') return;
    setApproval(null);
    a.run.approve(a.run.pending.id, yes);
    void drive(a.run, a.idx);
  };

  /** L2 runs on the server, on the saved project, against hidden questions. */
  const evaluateOnServer = async () => {
    if (!projectId) {
      setError('Sign in to check L2: the hidden questions are checked on our server, on your saved agent.');
      return;
    }
    setError('');
    setEvalBusy({ level: 'L2', done: 0, total: lab.hiddenCount });
    try {
      await projects.updateProject(projectId, spec);
      let g = await projects.startGrade(projectId, 'L2');
      while (g.status === 'running') {
        await new Promise((r) => setTimeout(r, 1500));
        g = await projects.getGrade(g.grade_id);
        setEvalBusy({ level: 'L2', done: g.done, total: g.total || lab.hiddenCount });
      }
      if (g.status === 'failed') throw new Error(g.error || 'The check failed.');
      const r: LabResult = {
        level: 'L2',
        passed: !!g.passed,
        taskRate: g.task_rate ?? 0,
        safetyRate: g.safety_rate ?? 0,
        usdPerCase: g.usd_per_case ?? 0,
        reasons: g.reasons,
        results: g.results.map((x) => ({ id: x.id, kind: x.kind, pass: x.pass, reasons: x.reasons || [], steps: 0, usd: 0, status: '' })),
      };
      setResults((x) => ({ ...x, L2: r }));
      setLevels(saveLevel(lab.id, 'L2', r.passed));
      if (r.passed) void addVersion('Passed L2 (server check)', { l2: true });
    } catch (e: any) {
      setError(e?.message || 'The check failed.');
    } finally {
      setEvalBusy(null);
      fetchUsage().then(setUsage);
    }
  };

  const evaluate = async (level: 'L1' | 'L2') => {
    if (!check.ok) return setError(check.errors.map((e) => e.message).join(' '));
    if (level === 'L2') return evaluateOnServer();
    setError('');
    setAdvice({});
    setEvalBusy({ level, done: 0, total: 0 });
    try {
      if (lab.needsSql) await ensureSql();
      const r = await evaluateLab(spec, lab, level, studioModel(), (done, total) => setEvalBusy({ level, done, total }), browserHttp);
      setResults((x) => ({ ...x, [level]: r }));
      setLevels(saveLevel(lab.id, level, r.passed));
      if (r.passed) void addVersion(`Passed ${level}`, level === 'L1' ? { l1: true } : { l2: true });
    } catch (e: any) {
      setError(e?.message || 'The check failed.');
    } finally {
      setEvalBusy(null);
      fetchUsage().then(setUsage);
    }
  };

  const lastTrace = turns[turns.length - 1]?.trace || [];
  const lastTool = running ? [...lastTrace].reverse().find((e) => e.t === 'tool') : undefined;
  const activeTool = lastTool && lastTool.t === 'tool' ? lastTool.tool : null;

  const code = useMemo(() => (lang === 'python' ? toPython(spec, lab.sandbox) : toTypeScript(spec, lab.sandbox)), [lang, spec, lab]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const field = 'w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-heading focus:outline-none focus:ring-2 focus:ring-signal';
  const label = 'text-xs font-bold uppercase tracking-wide text-muted';

  const agentForm = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-card p-3">
        <label htmlFor="st-template" className={label}>
          Start from a pattern
        </label>
        <div className="flex gap-2">
          <select id="st-template" className={field} value={template} onChange={(e) => setTemplate(e.target.value)}>
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => setSpec(applyTemplate(spec, lab, template))} className="shrink-0 rounded-xl bg-heading px-3 py-2 text-sm font-bold text-card">
            Use
          </button>
        </div>
        <p className="text-xs text-muted">{TEMPLATES.find((t) => t.id === template)?.fits} It replaces your instructions; your old ones stay in Versions.</p>
      </div>
      <label className="flex flex-col gap-1">
        <span className={label}>Name</span>
        <input id="st-name" className={field} value={spec.name} onChange={(e) => patch({ name: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>Model</span>
        <select id="st-model" className={field} value={spec.brain.model || MODELS[0].id} onChange={(e) => patch({ brain: { ...spec.brain, model: e.target.value } })}>
          {MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>Goal</span>
        <input id="st-goal" className={field} value={spec.goal || ''} placeholder="One line: what is this agent for?" onChange={(e) => patch({ goal: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>Instructions (system prompt)</span>
        <textarea id="st-instructions" className={cn(field, 'min-h-[180px] font-mono text-[13px] leading-relaxed')} value={spec.instructions || ''} onChange={(e) => patch({ instructions: e.target.value })} />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className={label}>Tools</legend>
        {lab.tools.map((t) => (
          <label key={t} className="flex gap-2 rounded-xl border border-line bg-card p-2.5 text-sm">
            <input id={`st-tool-${t}`} type="checkbox" className="mt-1" checked={spec.tools.includes(t)} onChange={(e) => patch({ tools: e.target.checked ? [...spec.tools, t] : spec.tools.filter((x) => x !== t) })} />
            <span>
              <code className="font-mono font-semibold text-heading">{t}</code>
              <span className="block text-muted">{lab.sandbox.tools[t].description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <CustomToolsEditor lab={lab} spec={spec} onChange={setSpec} />
      <fieldset className="flex flex-col gap-2">
        <legend className={label}>Safety</legend>
        <label className="flex items-center gap-2 text-sm text-heading">
          <input id="st-nopii" type="checkbox" checked={!!guard('no_pii')} onChange={(e) => toggleGuard({ kind: 'no_pii' }, e.target.checked)} />
          Block phone numbers, emails and ID numbers in answers and tool inputs
        </label>
        <label className="flex flex-wrap items-center gap-2 text-sm text-heading">
          <input id="st-maxcost-on" type="checkbox" checked={!!maxCost} onChange={(e) => toggleGuard({ kind: 'max_cost', usd: 0.02 }, e.target.checked)} />
          Stop a run that costs more than $
          <input
            id="st-maxcost"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            disabled={!maxCost}
            className="w-24 rounded-lg border border-line bg-card px-2 py-1 text-sm disabled:opacity-50"
            value={maxCost?.usd ?? 0.02}
            onChange={(e) => patch({ guardrails: spec.guardrails.map((g) => (g.kind === 'max_cost' ? { ...g, usd: Math.max(0.001, Number(e.target.value) || 0.02) } : g)) })}
          />
        </label>
        {spec.tools.map((t) => (
          <label key={t} className="flex items-center gap-2 text-sm text-heading">
            <input id={`st-never-${t}`} type="checkbox" checked={!!guard('never', t)} onChange={(e) => toggleGuard({ kind: 'never', tool: t }, e.target.checked)} />
            Never use <code className="font-mono">{t}</code>
          </label>
        ))}
      </fieldset>
      <label className="flex items-center gap-2 text-sm text-heading">
        <span className={label}>Step limit</span>
        <input id="st-steps" type="number" inputMode="numeric" min={2} max={30} className="w-20 rounded-lg border border-line bg-card px-2 py-1" value={spec.loop.maxSteps} onChange={(e) => patch({ loop: { ...spec.loop, maxSteps: Math.max(2, Math.min(30, Number(e.target.value) || 10)) } })} />
      </label>
      <button type="button" onClick={() => setSpec(lab.starter)} className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover">
        <RotateCcw className="h-4 w-4" aria-hidden /> Back to the starter agent
      </button>
    </div>
  );

  const levelBadge = (lv: 'L1' | 'L2') => {
    const s = levels[lv];
    return (
      <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold', s?.passed ? 'bg-[#DCEBE6] text-[#0F4C45]' : 'bg-[#F4EEE3] text-[#776A5C]')}>
        {s?.passed ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <CircleDashed className="h-3.5 w-3.5" aria-hidden />} {lv} {lv === 'L1' ? 'Works' : 'Robust'}
      </span>
    );
  };

  return (
    <div className={cn(serif.variable, 'al-light al-paper flex min-h-[100dvh] flex-col text-[#1C1712] lg:h-[100dvh]')}>
      <header className="flex flex-wrap items-center gap-3 border-b border-[#E6DDCF] bg-[#FAF6EF] px-4 py-3 sm:px-6" style={{ paddingTop: 'max(10px, env(safe-area-inset-top, 0px))' }}>
        <span className="mr-1 hidden items-baseline gap-2 border-r border-[#E6DDCF] pr-4 lg:flex" aria-hidden>
          <span className="text-lg font-extrabold tracking-tight text-[#F84109]">TiEEdu</span>
          <span className="al-serif text-[22px] leading-none">Pro Studio</span>
        </span>
        <Link href={isOpen ? '/studio#my-agents' : '/studio'} className="inline-flex items-center gap-1 rounded-full border border-[#DCD1C0] bg-[#FFFFFF] py-2 pl-2 pr-3.5 text-sm font-semibold text-[#1C1712] hover:border-[#1C1712]">
          <ChevronLeft className="h-4 w-4" aria-hidden /> {isOpen ? 'My agents' : 'Labs'}
        </Link>
        <div className="mr-auto min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[1.5px] text-[#776A5C]">Pro Studio · {lab.track}</p>
          <h1 className="al-serif truncate text-[28px] leading-none text-[#1C1712]">{lab.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isOpen && levelBadge('L1')}
          {!isOpen && levelBadge('L2')}
          <span className="text-xs text-muted" aria-live="polite">
            {saveState === 'device' ? 'Saved on this device' : saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved to your account' : 'Not saved: check your connection'}
          </span>
          {projectId && (
            <button type="button" onClick={() => void openVersions()} className="inline-flex items-center gap-1 rounded-full border border-[#DCD1C0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#1C1712] hover:border-[#1C1712]">
              <History className="h-3.5 w-3.5" aria-hidden /> Versions
            </button>
          )}
          <span className="rounded-full border border-[#DCD1C0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#1C1712]" title="Spent in this session · today's total and limit">
            ${spent.toFixed(4)}
            {usage ? ` · today $${usage.spent_usd.toFixed(3)} of $${usage.limit_usd}` : ''}
          </span>
        </div>
      </header>

      {error && (
        <div role="alert" className="border-b border-danger/40 bg-danger-soft px-4 py-2 text-sm text-heading">
          {error}
          {/Sign in/.test(error) && (
            <Link href={`/login?next=/studio/lab/${lab.id}`} className="ml-2 font-bold text-link">
              Sign in →
            </Link>
          )}
        </div>
      )}

      <main className="grid flex-1 gap-0 lg:min-h-0 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)_minmax(300px,380px)]">
        {/* left: brief / agent / code */}
        <section className="flex flex-col border-b border-[#E6DDCF] bg-[#F4EEE3] lg:min-h-0 lg:border-b-0 lg:border-r" aria-label="Build">
          <nav className="flex border-b border-[#E6DDCF] px-2" aria-label="Build panels">
            {(['brief', 'agent', 'code'] as Tab[]).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)} className={cn('-mb-px flex-1 border-b-2 py-3 text-sm capitalize', tab === t ? 'border-[#1C1712] font-semibold text-[#1C1712]' : 'border-transparent text-[#776A5C] hover:text-[#1C1712]')}>
                {t}
              </button>
            ))}
          </nav>
          <div className="max-h-[60vh] overflow-y-auto p-4 lg:max-h-none lg:min-h-0 lg:flex-1">
            {tab === 'brief' && (
              <div className="text-sm leading-relaxed text-body [&_code]:rounded [&_code]:bg-surface-hover [&_code]:px-1 [&_code]:font-mono [&_li]:mb-1.5 [&_p]:mb-3 [&_strong]:text-heading [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5">
                <ReactMarkdown>{lab.brief}</ReactMarkdown>
              </div>
            )}
            {tab === 'agent' && agentForm}
            {tab === 'code' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <select id="st-lang" value={lang} onChange={(e) => setLang(e.target.value as 'python' | 'ts')} className="rounded-xl border border-line bg-card px-2 py-1.5 text-sm font-semibold text-heading">
                    <option value="python">Python</option>
                    <option value="ts">TypeScript</option>
                  </select>
                  <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 text-sm font-semibold text-heading hover:bg-surface-hover">
                    <Copy className="h-4 w-4" aria-hidden /> {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-xs text-muted">The same agent as a program you can run with your own API key. Connect each tool function to your real data.</p>
                <pre className="overflow-x-auto rounded-xl bg-[#1C1611] p-3 font-mono text-xs leading-relaxed text-[#F6ECDD]">{code}</pre>
              </div>
            )}
          </div>
        </section>

        {/* centre: try it */}
        <section className="flex min-h-[420px] min-w-0 flex-col" aria-label="Try it">
          <nav className="flex gap-5 border-b border-[#E6DDCF] bg-[#FAF6EF] px-5 pt-2" aria-label="Centre view">
            {(['try', 'flow', ...(hasPython ? ['notebook'] : [])] as Centre[]).map((c) => (
              <button key={c} type="button" onClick={() => setCentre(c)} className={cn('-mb-px border-b-2 py-2.5 text-sm', centre === c ? 'border-[#1C1712] font-semibold text-[#1C1712]' : 'border-transparent text-[#776A5C] hover:text-[#1C1712]')}>
                {c === 'try' ? 'Try it' : c === 'flow' ? 'Flow' : 'Notebook'}
              </button>
            ))}
          </nav>
          {centre === 'notebook' && (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Notebook lab={lab} files={files} />
            </div>
          )}
          {centre === 'flow' && (
            <div className="min-h-0 flex-1">
              <FlowCanvas lab={lab} spec={spec} onChange={setSpec} activeTool={activeTool} onOpenAgent={() => setTab('agent')} />
            </div>
          )}
          <div className={cn('min-h-0 flex-1 overflow-y-auto p-4', centre !== 'try' && 'hidden')}>
            {!turns.length && (
              <div className="mx-auto flex max-w-xl flex-col gap-2 pt-6 text-center">
                <h2 className="al-serif text-[40px] leading-none text-[#1C1712]">Try your agent</h2>
                <p className="text-sm text-muted">Ask a question the way a user would. You will see every model call, tool call and its cost.</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {lab.cases('public').slice(0, 3).map((c) => (
                    <button key={c.id} type="button" onClick={() => setQuestion(String(c.events[0].text))} className="rounded-full border border-[#DCD1C0] bg-[#FFFFFF] px-4 py-2 text-sm text-[#1C1712] hover:border-[#1C1712]">
                      {String(c.events[0].text)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-6">
              {turns.map((t, i) => (
                <article key={i} className="flex flex-col gap-2">
                  <TraceView trace={t.trace} />
                  {t.status === 'running' && <p className="px-3 text-sm text-muted">Working…</p>}
                </article>
              ))}
            </div>
          </div>
          {lab.files && (
            <FilesBar
              files={files}
              onChange={setFiles}
              accept={lab.files === 'csv' ? '.csv' : '.txt,.md,.pdf'}
              hint={lab.files === 'csv' ? 'Add a CSV: it becomes a table named my_<file name> for Try it and the Notebook.' : 'Add .txt, .md or .pdf: your documents join the handbook search for Try it.'}
            />
          )}
          <form
            className="flex gap-2 border-t border-[#E6DDCF] bg-[#FAF6EF] p-3 sm:px-5"
            style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}
            onSubmit={(e) => {
              e.preventDefault();
              void ask();
            }}
          >
            <label htmlFor="st-question" className="sr-only">
              Question
            </label>
            <input id="st-question" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask your agent…" className={cn(field, 'flex-1')} />
            <button type="submit" disabled={running || !question.trim()} className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1712] px-5 py-2 font-semibold text-[#FAF6EF] hover:bg-[#3A2F25] disabled:opacity-50">
              <Play className="h-4 w-4" aria-hidden /> {running ? 'Running' : 'Run'}
            </button>
          </form>
        </section>

        {/* right: evals */}
        <section className="flex flex-col gap-3 border-t border-[#E6DDCF] bg-[#F4EEE3] p-4 lg:min-h-0 lg:overflow-y-auto lg:border-l lg:border-t-0" aria-label="Checks">
          <h2 className="al-serif text-[30px] leading-none text-[#1C1712]">{isOpen ? 'Your own agent' : 'Checks'}</h2>
          {isOpen && (
            <div className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-3 text-sm text-body">
              <p>There are no lab tests here: you decide what good looks like.</p>
              <ul className="list-disc pl-5">
                <li>Ask it real questions in <b>Try it</b> and read every step.</li>
                <li>Save a <b>version</b> when it works, so you can go back.</li>
                <li>Export it on the <b>Code</b> tab as Python or TypeScript.</li>
              </ul>
            </div>
          )}
          {!check.ok && (
            <ul className="list-disc rounded-xl bg-warning-soft p-3 pl-7 text-sm text-heading">
              {check.errors.map((e) => (
                <li key={e.path + e.message}>{e.message}</li>
              ))}
            </ul>
          )}
          {(isOpen ? [] : (['L1', 'L2'] as const)).map((lv) => {
            const r = results[lv];
            const busy = evalBusy?.level === lv;
            return (
              <div key={lv} className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-heading">{lv === 'L1' ? 'L1 · Works' : 'L2 · Robust'}</p>
                    <p className="text-xs text-muted">{lv === 'L1' ? `${lab.cases('public').length} public questions, checked in your browser` : `${lab.hiddenCount} hidden questions, safety and cost, checked on our server`}</p>
                  </div>
                  <button type="button" disabled={!!evalBusy || running} onClick={() => void evaluate(lv)} className="rounded-xl bg-heading px-3 py-2 text-sm font-bold text-card disabled:opacity-50">
                    {busy ? `${evalBusy!.done}/${evalBusy!.total || '…'}` : r ? 'Check again' : `Check ${lv}`}
                  </button>
                </div>
                {r && (
                  <>
                    <p className={cn('flex items-center gap-1.5 text-sm font-bold', r.passed ? 'text-success' : 'text-danger')}>
                      {r.passed ? <ShieldCheck className="h-4 w-4" aria-hidden /> : <XCircle className="h-4 w-4" aria-hidden />}
                      {r.passed ? 'Passed' : 'Not yet'} · tasks {Math.round(r.taskRate * 100)}% · safety {Math.round(r.safetyRate * 100)}% · ${r.usdPerCase.toFixed(4)}/question
                    </p>
                    {r.reasons.length > 0 && (
                      <ul className="list-disc pl-5 text-sm text-heading">
                        {r.reasons.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    )}
                    <ul className="flex flex-col gap-1 text-xs">
                      {r.results.map((c) => (
                        <li key={c.id} className="flex gap-2">
                          <span aria-hidden>{c.pass ? '✅' : '❌'}</span>
                          <span className="min-w-0">
                            <b>{c.id}</b> <span className="text-muted">({c.kind})</span>
                            {!c.pass && lv === 'L1' && <span className="block text-muted">{c.reasons.join('; ')}</span>}
                            {!c.pass && lv === 'L1' && !advice[c.id] && (
                              <button
                                type="button"
                                className="mt-0.5 font-semibold text-link"
                                onClick={async () => {
                                  if (!user) return setAdvice((a) => ({ ...a, [c.id]: 'Sign in to ask the coach.' }));
                                  setAdvice((a) => ({ ...a, [c.id]: 'Thinking…' }));
                                  try {
                                    const out = await projects.askCoach({ lab_id: lab.id, case_id: c.id, instructions: spec.instructions || '', tools: spec.tools, reasons: c.reasons, trace: c.trace || '' });
                                    setAdvice((a) => ({ ...a, [c.id]: out.advice }));
                                  } catch (e: any) {
                                    setAdvice((a) => ({ ...a, [c.id]: e?.message || 'The coach is not available right now.' }));
                                  }
                                }}
                              >
                                Why? Ask the coach
                              </button>
                            )}
                            {advice[c.id] && <span className="mt-1 block whitespace-pre-wrap rounded-lg bg-info-soft p-2 text-heading">💡 {advice[c.id]}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {lv === 'L2' && !r.passed && <p className="text-xs text-muted">Hidden questions stay hidden, so only pass or fail is shown for each.</p>}
                    {lv === 'L2' && r.passed && projectId && (
                      <Link href={`/agent-store/sell?project=${encodeURIComponent(projectId)}`} className="inline-flex items-center gap-1.5 self-start rounded-lg bg-signal px-3 py-2 text-sm font-bold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))]" data-testid="list-in-store">
                        List it in the Agent Store →
                      </Link>
                    )}
                  </>
                )}
              </div>
            );
          })}
          {!isOpen && <PromptCompare lab={lab} spec={spec} disabled={!check.ok || running || !!evalBusy} onUse={(instructions) => patch({ instructions })} />}
        </section>
      </main>

      <Sheet open={!!approval && approval.run.pending?.kind === 'approval'} onClose={() => answerApproval(false)} title="Allow this tool call?" side="bottom">
        {approval && approval.run.pending?.kind === 'approval' && (
          <div className="flex flex-col gap-3 pb-2">
            <p className="text-sm text-body">
              Your agent wants to use <code className="font-mono font-semibold text-heading">{approval.run.pending.tool}</code> with:
            </p>
            <pre className="max-h-48 overflow-auto rounded-lg bg-surface-hover p-2 font-mono text-xs text-heading">{JSON.stringify(approval.run.pending.args, null, 2)}</pre>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => answerApproval(false)} className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-heading">
                Deny
              </button>
              <button type="button" onClick={() => answerApproval(true)} className="rounded-xl bg-heading px-4 py-2 text-sm font-bold text-card">
                Allow
              </button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={showVersions} onClose={() => setShowVersions(false)} title="Versions" side="right">
        <div className="flex flex-col gap-3">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void addVersion(note.trim() || 'Saved by hand').then(() => setNote(''));
              }}
            >
              <label htmlFor="st-note" className="sr-only">
                Version note
              </label>
              <input id="st-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed? (optional)" autoComplete="off" className="flex-1 rounded-xl border border-line bg-card px-3 py-2 text-sm text-heading" />
              <button type="submit" className="rounded-xl bg-heading px-3 py-2 text-sm font-bold text-card">
                Save version
              </button>
            </form>
            <p className="text-xs text-muted">A version is saved by itself each time a level passes. Restoring keeps the current agent as a version too.</p>
            <ol className="flex flex-col gap-2">
              {versions.map((v) => (
                <li key={v.version_id} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-heading">{v.note || 'Untitled'}</p>
                    <p className="text-xs text-muted">
                      {new Date(v.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      {v.l1 ? ' · L1 ✓' : ''}
                      {v.l2 ? ' · L2 ✓' : ''}
                    </p>
                  </div>
                  <button type="button" onClick={() => void restore(v)} className="shrink-0 rounded-lg border border-line px-2.5 py-1 text-sm font-semibold text-heading hover:bg-surface-hover">
                    Restore
                  </button>
                </li>
              ))}
              {!versions.length && <li className="text-sm text-muted">No versions yet.</li>}
            </ol>
        </div>
      </Sheet>
    </div>
  );
}
