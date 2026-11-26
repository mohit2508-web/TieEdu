import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import { CheckCircle2, ChevronLeft, CircleDashed, Copy, Play, RotateCcw, ShieldCheck, XCircle } from 'lucide-react';
import { AgentRun, costOf, evaluateLab, toPython, toTypeScript, validateSpec } from '@/lib/agentkit';
import type { AgentSpec, Guardrail, Lab, LabResult, Trace } from '@/lib/agentkit';
import { ensureSql, fetchUsage, loadAgent, loadLevels, saveAgent, saveLevel, studioModel, type LevelState, type Usage } from '@/lib/studio/runtime';
import { cn } from '@/lib/cn';
import { TraceView } from './TraceView';

const MODELS = [
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5 · fast, lowest cost' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5 · stronger' },
  { id: 'claude-opus-5-5', label: 'Opus 5.5 · strongest, highest cost' },
];

type Tab = 'brief' | 'agent' | 'code';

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

  useEffect(() => {
    setSpec(loadAgent(lab.id) || lab.starter);
    setLevels(loadLevels(lab.id));
    fetchUsage().then(setUsage);
    loaded.current = true;
  }, [lab]);

  useEffect(() => {
    if (!loaded.current) return;
    const h = setTimeout(() => saveAgent(lab.id, spec), 400);
    return () => clearTimeout(h);
  }, [spec, lab.id]);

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
      const run = new AgentRun({ spec, sandbox: lab.sandbox, seed: 1, events: [{ type: 'message', from: 'You', text: q }], model: studioModel(), approver: () => false, human: () => 'Please decide yourself.' });
      const idx = turns.length;
      setTurns((t) => [...t, { question: q, trace: [], status: 'running' }]);
      setQuestion('');
      for (let i = 0; i < 400 && !run.done; i++) {
        if (run.pending && !run.autoAnswer()) break;
        await run.step();
        const snap = [...run.trace];
        setTurns((t) => t.map((x, j) => (j === idx ? { ...x, trace: snap, status: run.status } : x)));
      }
    } catch (e: any) {
      setError(e?.message || 'The run failed.');
    } finally {
      setRunning(false);
      fetchUsage().then(setUsage);
    }
  }, [question, running, check, lab, spec, turns.length]);

  const evaluate = async (level: 'L1' | 'L2') => {
    if (!check.ok) return setError(check.errors.map((e) => e.message).join(' '));
    setError('');
    setEvalBusy({ level, done: 0, total: 0 });
    try {
      if (lab.needsSql) await ensureSql();
      const r = await evaluateLab(spec, lab, level, studioModel(), (done, total) => setEvalBusy({ level, done, total }));
      setResults((x) => ({ ...x, [level]: r }));
      setLevels(saveLevel(lab.id, level, r.passed));
    } catch (e: any) {
      setError(e?.message || 'The check failed.');
    } finally {
      setEvalBusy(null);
      fetchUsage().then(setUsage);
    }
  };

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
            type="number"
            step="0.005"
            min="0.001"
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
        <input id="st-steps" type="number" min={2} max={30} className="w-20 rounded-lg border border-line bg-card px-2 py-1" value={spec.loop.maxSteps} onChange={(e) => patch({ loop: { ...spec.loop, maxSteps: Math.max(2, Math.min(30, Number(e.target.value) || 10)) } })} />
      </label>
      <button type="button" onClick={() => setSpec(lab.starter)} className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover">
        <RotateCcw className="h-4 w-4" aria-hidden /> Back to the starter agent
      </button>
    </div>
  );

  const levelBadge = (lv: 'L1' | 'L2') => {
    const s = levels[lv];
    return (
      <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold', s?.passed ? 'bg-success text-white' : 'bg-surface-hover text-muted')}>
        {s?.passed ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <CircleDashed className="h-3.5 w-3.5" aria-hidden />} {lv} {lv === 'L1' ? 'Works' : 'Robust'}
      </span>
    );
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-paper text-body lg:h-[100dvh]">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-card px-4 py-2.5" style={{ paddingTop: 'max(10px, env(safe-area-inset-top, 0px))' }}>
        <Link href="/studio" className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-sm font-semibold text-heading hover:bg-surface-hover">
          <ChevronLeft className="h-4 w-4" aria-hidden /> Labs
        </Link>
        <div className="mr-auto min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Pro Studio · {lab.track}</p>
          <h1 className="truncate text-lg font-extrabold text-heading">{lab.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {levelBadge('L1')}
          {levelBadge('L2')}
          <span className="rounded-full border border-line px-2.5 py-1 text-xs font-semibold tabular-nums text-heading" title="Spent in this session · today's total and limit">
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
        <section className="flex flex-col border-b border-line bg-app-warm lg:min-h-0 lg:border-b-0 lg:border-r" aria-label="Build">
          <nav className="flex border-b border-line" aria-label="Build panels">
            {(['brief', 'agent', 'code'] as Tab[]).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)} className={cn('flex-1 py-2.5 text-sm font-bold capitalize', tab === t ? 'border-b-2 border-signal text-heading' : 'text-muted')}>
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
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {!turns.length && (
              <div className="mx-auto flex max-w-xl flex-col gap-2 pt-6 text-center">
                <h2 className="text-xl font-extrabold text-heading">Try your agent</h2>
                <p className="text-sm text-muted">Ask a question the way a user would. You will see every model call, tool call and its cost.</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {lab.cases('public').slice(0, 3).map((c) => (
                    <button key={c.id} type="button" onClick={() => setQuestion(String(c.events[0].text))} className="rounded-full border border-line bg-card px-3 py-1.5 text-sm text-heading hover:bg-surface-hover">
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
          <form
            className="flex gap-2 border-t border-line bg-card p-3"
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
            <button type="submit" disabled={running || !question.trim()} className="inline-flex items-center gap-1.5 rounded-xl bg-signal px-4 py-2 font-bold text-on-primary disabled:opacity-50">
              <Play className="h-4 w-4" aria-hidden /> {running ? 'Running' : 'Run'}
            </button>
          </form>
        </section>

        {/* right: evals */}
        <section className="flex flex-col gap-3 border-t border-line bg-app-warm p-4 lg:min-h-0 lg:overflow-y-auto lg:border-l lg:border-t-0" aria-label="Checks">
          <h2 className="text-base font-extrabold text-heading">Checks</h2>
          {!check.ok && (
            <ul className="list-disc rounded-xl bg-warning-soft p-3 pl-7 text-sm text-heading">
              {check.errors.map((e) => (
                <li key={e.path + e.message}>{e.message}</li>
              ))}
            </ul>
          )}
          {(['L1', 'L2'] as const).map((lv) => {
            const r = results[lv];
            const busy = evalBusy?.level === lv;
            return (
              <div key={lv} className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-heading">{lv === 'L1' ? 'L1 · Works' : 'L2 · Robust'}</p>
                    <p className="text-xs text-muted">{lv === 'L1' ? `${lab.cases('public').length} public questions` : `${lab.cases('hidden').length} hidden questions on new data, safety, cost`}</p>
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
                          </span>
                        </li>
                      ))}
                    </ul>
                    {lv === 'L2' && !r.passed && <p className="text-xs text-muted">Hidden questions stay hidden, so only pass or fail is shown for each.</p>}
                  </>
                )}
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
