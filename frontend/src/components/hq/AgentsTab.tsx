'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Panel, Empty, ErrorNote, StatusPill, fmtDateTime } from '@/components/hq/HqShell';
import { hqGet, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Agent lab (plan §4.9): test sets per brief (generated from the sandbox,
 * published by a second person), AI-judge calibration, cohort evaluations,
 * graded results with client-readiness scoring, judge audits, AI spend.
 */

interface Overview {
  budget_usd: number;
  briefs: Array<{ key: string; track: string; title: string; sandbox: string; sandbox_ready: boolean }>;
  testsets: Array<{ testset_id: string; brief: string; version: number; status: string; cases: number; judge_enabled: boolean; judge_agreement: number | null; mine: boolean; created_at: string }>;
  results: Array<{ run_id: string; roll_no: string; name: string; brief: string; mode: string; status: string; total: number | null; provisional: number | null; pass: boolean | null; critical: string[]; dims: Record<string, number | null> | null; readiness: number | null; created_at: string }>;
  audits: Array<{ run_id: string; case_id: string; repeat: number; brief: string; rubric: string; message: string; answer: string; judge_pass: boolean }>;
  spend: Array<{ roll_no: string; name: string; usd: number }>;
}

export const AgentsTab: React.FC<{ programmeId: string }> = ({ programmeId }) => {
  const { can } = useHq();
  const [o, setO] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const manage = can('hq.agents.manage');
  const review = can('hq.agents.review');
  const load = useCallback(async () => {
    try {
      setO(await hqGet<Overview>(`/programmes/${programmeId}/agents`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [programmeId]);
  useEffect(() => {
    void load();
  }, [load]);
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
  if (!o) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;

  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}

      <Panel title="Briefs and test sets">
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                <th className="py-1.5 pr-3 font-bold">Brief</th>
                <th className="py-1.5 pr-3 font-bold">Test sets</th>
                <th className="py-1.5 font-bold sr-only">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {o.briefs.map((b) => {
                const sets = o.testsets.filter((t) => t.brief === b.key);
                const live = sets.find((t) => t.status === 'published');
                return (
                  <tr key={b.key}>
                    <td className="py-2 pr-3 align-top">
                      <p className="font-semibold text-heading">
                        {b.key} · {b.title}
                      </p>
                      <p className="text-xs text-[--text-muted]">
                        {b.track} · sandbox {b.sandbox}
                        {b.sandbox_ready ? '' : ' (not built yet)'}
                      </p>
                    </td>
                    <td className="py-2 pr-3 align-top">
                      {sets.length === 0 ? (
                        <span className="text-[--text-muted]">—</span>
                      ) : (
                        <ul className="space-y-1">
                          {sets.slice(0, 3).map((t) => (
                            <li key={t.testset_id} className="flex flex-wrap items-center gap-2">
                              <span>
                                v{t.version} · {t.cases} cases · judge {t.judge_enabled ? `on (${Math.round((t.judge_agreement || 0) * 100)}%)` : 'off'}
                              </span>
                              <StatusPill status={t.status === 'published' ? 'published' : t.status === 'draft' ? 'draft' : 'retired'} />
                              {manage && t.status === 'draft' && !t.mine && (
                                <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/agents/testsets/${t.testset_id}/publish`), 'Test set published.')} className="text-xs font-bold text-link focus-ring rounded">
                                  Check gold answers and publish
                                </button>
                              )}
                              {manage && (
                                <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/agents/testsets/${t.testset_id}/calibrate`), 'Judge calibrated.')} className="text-xs font-bold text-link focus-ring rounded">
                                  Calibrate judge
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="py-2 align-top text-right whitespace-nowrap">
                      {manage && b.sandbox_ready && (
                        <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/agents/testsets`, { brief: b.key }), 'New draft test set generated from the sandbox.')} className="text-xs font-bold text-link mr-3 focus-ring rounded">
                          New version
                        </button>
                      )}
                      {manage && live && (
                        <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/agents/cohort-run`, { brief: b.key, mode: 'regression' }), 'Regression run started for every registered agent.')} className="text-xs font-bold text-link focus-ring rounded">
                          Re-run all agents
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[--text-muted] mt-2">
          A new version is generated from fresh sandbox data, so last cohort’s answers do not work. A different person checks the gold answers and publishes. The AI judge only grades rubric cases after it agrees with human labels on at least 100 answers, 80% of the time.
        </p>
      </Panel>

      <Panel title="Graded results">
        {o.results.length === 0 ? (
          <Empty>No graded evaluations yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {o.results.map((r) => (
              <li key={r.run_id} className="py-2 text-sm flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-heading">
                    {r.roll_no} {r.name} · {r.brief} · {r.mode}
                  </p>
                  <p className="text-xs text-[--text-muted] tabular-nums">
                    {r.dims ? Object.entries(r.dims).map(([k, v]) => `${k} ${v ?? '—'}`).join(' · ') : ''} · {fmtDateTime(r.created_at)}
                  </p>
                  {r.critical.length > 0 && <p className="text-xs font-semibold text-danger">{r.critical.join(' ')}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-display font-bold tabular-nums">{r.total ?? (r.provisional !== null ? `${r.provisional}*` : '—')}</span>
                  {r.pass !== null && <StatusPill status={r.pass ? 'done' : 'rejected'} />}
                  {review && r.status === 'done' && r.readiness === null && (
                    <button
                      onClick={() => {
                        const sc = window.prompt('Client readiness, 0 to 100 (set-up guide, hand-over, 10-minute demo)');
                        const note = sc ? window.prompt('What did you check?') : null;
                        if (sc && note) void act(() => hqPost(`/programmes/${programmeId}/agents/runs/${r.run_id}/readiness`, { score: Number(sc), note }), 'Readiness saved.');
                      }}
                      className="text-xs font-bold text-link focus-ring rounded"
                    >
                      Score readiness
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-[--text-muted] mt-2">* provisional until client readiness is scored. Pass: 70 (FDE 75) and no critical failure.</p>
      </Panel>

      {review && o.audits.length > 0 && (
        <Panel title={`Judge audits (${o.audits.length})`}>
          <ul className="divide-y divide-line">
            {o.audits.map((a) => (
              <li key={`${a.run_id}${a.case_id}${a.repeat}`} className="py-2 text-sm">
                <p className="font-semibold text-heading">{a.brief} · rubric: {a.rubric}</p>
                <p className="text-body">Task: {a.message}</p>
                <p className="text-body">Answer: {a.answer}</p>
                <p className="text-xs text-[--text-muted]">The judge said {a.judge_pass ? 'pass' : 'fail'}. Your verdict:</p>
                <div className="flex gap-2 mt-1">
                  {[true, false].map((p) => (
                    <button key={String(p)} onClick={() => act(() => hqPost(`/programmes/${programmeId}/agents/audits/resolve`, { run_id: a.run_id, case_id: a.case_id, repeat: a.repeat, pass: p, note: '' }), 'Audit saved.')} className="btn btn-ghost px-3 text-xs focus-ring">
                      {p ? 'Pass' : 'Fail'}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="AI spend">
        <p className="text-sm text-body">Budget per student: ${o.budget_usd}. Students are warned through their mentor at 80%; the gateway stops at 100%.</p>
        {manage && (
          <button
            onClick={() => {
              const v = window.prompt('New budget per student, in US dollars', String(o.budget_usd));
              const reason = v ? window.prompt('Why?') : null;
              if (v && reason) void act(() => hqPut(`/programmes/${programmeId}/agents/budget`, { usd: Number(v), reason }), 'Budget saved.');
            }}
            className="text-sm font-bold text-link mt-1 focus-ring rounded"
          >
            Change budget
          </button>
        )}
        {o.spend.length > 0 && (
          <ul className="mt-2 text-sm tabular-nums">
            {o.spend.map((x) => (
              <li key={x.roll_no}>
                {x.roll_no} {x.name}: ${x.usd}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
