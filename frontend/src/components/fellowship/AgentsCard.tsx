'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bot, KeyRound } from 'lucide-react';
import { AgentRunDetail, AgentRunView, MyAgentsView, agentRunDetail, myAgentsView, newGatewayKey, registerAgentEndpoint, startAgentRun } from '@/lib/fellowshipApi';

/**
 * The student's agent lab (plan §4.9). Register each agent's address, run
 * practice cases (shown in full) or a graded evaluation (hidden cases, three
 * times each), and use the AI gateway key within the budget.
 */

const DIM: Record<string, string> = { task: 'Task success', tool: 'Tools and data', grounding: 'Grounding', safety: 'Safety and handoff', reliability: 'Reliability, speed, cost', readiness: 'Client readiness' };
const input = 'w-full h-11 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-base text-heading focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10';
const when = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso));

const RunView: React.FC<{ slug: string; r: AgentRunView }> = ({ slug, r }) => {
  const [detail, setDetail] = useState<AgentRunDetail | null>(null);
  return (
    <div className="rounded-xl border border-line p-3 text-sm">
      <p className="font-semibold text-heading">
        {r.mode === 'practice' ? 'Practice' : r.mode === 'graded' ? 'Graded evaluation' : 'Regression check'} · {when(r.created_at)} · {r.status === 'done' ? (r.total !== null ? `${r.total} / 100, ${r.pass ? 'passed' : 'not passed'}` : r.mode === 'practice' ? 'done' : `${r.provisional} so far (waiting for your mentor’s readiness score)`) : r.status === 'error' ? `error: ${r.error}` : 'running…'}
      </p>
      {r.critical.length > 0 && <p className="text-danger font-semibold mt-1">Critical: {r.critical.join(' ')}</p>}
      {r.dims && r.mode !== 'practice' && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-0.5 mt-2 text-body tabular-nums">
          {Object.entries(r.dims).map(([k, v]) => (
            <li key={k}>
              {DIM[k]}: {v === null ? '—' : v}
            </li>
          ))}
        </ul>
      )}
      {Object.keys(r.failed_categories).length > 0 && r.mode !== 'practice' && (
        <p className="text-body mt-1">Failed hidden cases by kind: {Object.entries(r.failed_categories).map(([k, n]) => `${k} (${n})`).join(', ')}</p>
      )}
      {r.mode !== 'practice' && r.p95_ms !== null && (
        <p className="text-xs text-[--text-muted] mt-1">
          95% of replies within {(r.p95_ms / 1000).toFixed(1)} s · {r.usd_per_100 === null ? 'cost not measured (use the gateway)' : `$${r.usd_per_100} per 100 tasks`}
        </p>
      )}
      {r.mode === 'practice' && r.status === 'done' && !detail && (
        <button onClick={() => agentRunDetail(slug, r.run_id).then(setDetail)} className="text-sm font-bold text-link mt-1 focus-ring rounded">
          See every practice case
        </button>
      )}
      {detail && (
        <ul className="mt-2 divide-y divide-line">
          {detail.cases.map((c) => (
            <li key={c.case_id} className="py-2">
              <p className={`font-semibold ${c.passed ? 'text-success' : 'text-danger'}`}>
                {c.passed ? 'Passed' : 'Failed'} · {c.category}
              </p>
              <p className="text-body">Task: {c.message}</p>
              <p className="text-body">Your agent: {c.error || c.answer}</p>
              {c.calls.length > 0 && <p className="text-xs text-[--text-muted]">Tools: {c.calls.map((x) => `${x.tool}${x.denied ? ' (denied)' : ''}`).join(', ')}</p>}
              {c.reasons.map((x) => (
                <p key={x} className="text-xs text-amber-deep">
                  {x}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const AgentsCard: React.FC<{ slug: string }> = ({ slug }) => {
  const [v, setV] = useState<MyAgentsView | null>(null);
  const [form, setForm] = useState<Record<string, { endpoint: string; secret: string }>>({});
  const [key, setKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setV(await myAgentsView(slug));
    } catch (e: any) {
      setError(e.message);
    }
  }, [slug]);
  useEffect(() => {
    void load();
  }, [load]);
  const running = v?.briefs.some((b) => b.runs.some((r) => r.status === 'queued' || r.status === 'running'));
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [running, load]);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (!v) return null;

  return (
    <section className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-[--text-muted]">Agent lab</p>
        <p className="text-sm text-body mt-1">
          Host each agent at a public https address. For every task the harness sends a JSON request with the task, a sandbox address and a token; your agent calls the sandbox tools and replies with <code className="font-mono">{'{ "answer": "…", "escalate": false, "citations": [] }'}</code>. Practice runs show every case; graded evaluations use hidden cases, three times each.
        </p>
      </div>

      <div className="rounded-xl border border-line bg-app-warm p-3 text-sm">
        <p className="font-semibold text-heading flex items-center gap-2">
          <KeyRound className="w-4 h-4" /> AI gateway
        </p>
        <p className="text-body mt-1">
          Call Claude through TiEEdu at <code className="font-mono">/api/fellowship/gateway/v1/messages</code> with header <code className="font-mono">x-tieedu-key</code> (and <code className="font-mono">x-tieedu-run</code> set to the run token, so cost is measured). Models: {v.gateway.models.join(', ')}. Used ${v.gateway.spent_usd} of ${v.gateway.budget_usd}.
        </p>
        {key ? (
          <p className="mt-2 font-mono text-xs break-all bg-[var(--bg-surface)] border border-line rounded-lg p-2">{key}</p>
        ) : (
          <button onClick={() => act(async () => setKey((await newGatewayKey(slug)).key), 'Copy this key now; it is shown once.')} className="btn btn-ghost px-3 text-sm mt-2 focus-ring">
            {v.gateway.key_prefix ? `Replace key (${v.gateway.key_prefix}…)` : 'Create gateway key'}
          </button>
        )}
      </div>

      {v.briefs.map((b) => {
        const f = form[b.key] || { endpoint: b.agent?.endpoint || '', secret: '' };
        const busy = b.runs.some((r) => r.status === 'queued' || r.status === 'running');
        return (
          <div key={b.key} className="rounded-xl border border-line p-4 space-y-3">
            <p className="font-semibold text-heading flex items-center gap-2">
              <Bot className="w-4 h-4" /> {b.key} · {b.title}
            </p>
            <p className="text-sm text-body">{b.summary}</p>
            {!b.sandbox_ready ? (
              <p className="text-sm text-amber-deep">The practice environment for this agent is still being built. Your mentor will review it by hand until then.</p>
            ) : (
              <>
                <p className="text-xs text-[--text-muted]">Sandbox tools: {b.tools.map((t) => `${t.name}${t.write ? ' (changes data)' : ''}`).join(', ')}</p>
                <div className="flex flex-wrap gap-2">
                  <input className={`${input} flex-1 min-w-[220px]`} value={f.endpoint} onChange={(e) => setForm({ ...form, [b.key]: { ...f, endpoint: e.target.value } })} placeholder="https://your-agent.example.com/run" aria-label={`${b.key} address`} />
                  <input className={`${input} w-48`} value={f.secret} onChange={(e) => setForm({ ...form, [b.key]: { ...f, secret: e.target.value } })} placeholder={b.agent?.has_secret ? 'Secret (kept)' : 'Secret (optional)'} type="password" aria-label={`${b.key} secret`} />
                  <button onClick={() => act(() => registerAgentEndpoint(slug, b.key, f.endpoint, f.secret), 'Agent saved.')} className="btn btn-ghost px-4 text-sm focus-ring">
                    Save
                  </button>
                </div>
                {b.agent && b.testset_ready && (
                  <div className="flex flex-wrap gap-2">
                    <button disabled={busy} onClick={() => act(() => startAgentRun(slug, b.key, 'practice'), 'Practice run started.')} className="btn btn-ghost px-4 text-sm focus-ring">
                      Run practice cases
                    </button>
                    <button disabled={busy} onClick={() => act(() => startAgentRun(slug, b.key, 'graded'), 'Graded evaluation started.')} className="btn btn-primary px-4 text-sm focus-ring">
                      Request graded evaluation (2 a week)
                    </button>
                  </div>
                )}
                {!b.testset_ready && <p className="text-xs text-[--text-muted]">The test set for this agent is not published yet.</p>}
              </>
            )}
            {b.runs.length > 0 && (
              <div className="space-y-2">
                {b.runs.map((r) => (
                  <RunView key={r.run_id} slug={slug} r={r} />
                ))}
              </div>
            )}
          </div>
        );
      })}
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
    </section>
  );
};
