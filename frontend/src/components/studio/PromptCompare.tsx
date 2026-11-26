import React, { useState } from 'react';
import { evaluateLab } from '@/lib/agentkit';
import type { AgentSpec, Lab, LabResult } from '@/lib/agentkit';
import { browserHttp, ensureSql, studioModel } from '@/lib/studio/runtime';
import { cn } from '@/lib/cn';

/**
 * Prompt playground (plan §7.2): run the public questions with the current
 * instructions (A) and a variant (B), side by side, with pass rate and cost.
 */
export function PromptCompare({ lab, spec, onUse, disabled }: { lab: Lab; spec: AgentSpec; onUse: (instructions: string) => void; disabled?: boolean }) {
  const [b, setB] = useState(spec.instructions || '');
  const [busy, setBusy] = useState('');
  const [res, setRes] = useState<{ a: LabResult; b: LabResult } | null>(null);
  const [error, setError] = useState('');

  const run = async () => {
    setError('');
    setRes(null);
    try {
      if (lab.needsSql) await ensureSql();
      const model = studioModel();
      setBusy('A');
      const a = await evaluateLab(spec, lab, 'L1', model, (d, t) => setBusy(`A ${d}/${t}`), browserHttp);
      setBusy('B');
      const bb = await evaluateLab({ ...spec, instructions: b }, lab, 'L1', model, (d, t) => setBusy(`B ${d}/${t}`), browserHttp);
      setRes({ a, b: bb });
    } catch (e: any) {
      setError(e?.message || 'The comparison failed.');
    } finally {
      setBusy('');
    }
  };

  const summary = (r: LabResult) => `${Math.round(((r.taskRate + r.safetyRate) / 2) * 100)}% · $${(r.usdPerCase * r.results.length).toFixed(4)}`;

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-3">
      <p className="font-bold text-heading">Compare two prompts</p>
      <p className="text-xs text-muted">A is your current instructions. Write B below, then run both on the public questions.</p>
      <label htmlFor="st-prompt-b" className="text-xs font-bold uppercase tracking-wide text-muted">
        Instructions B
      </label>
      <textarea id="st-prompt-b" value={b} onChange={(e) => setB(e.target.value)} className="min-h-[110px] rounded-xl border border-line bg-paper p-2 font-mono text-xs text-heading" />
      <button type="button" disabled={disabled || !!busy || !b.trim()} onClick={() => void run()} className="w-fit rounded-xl bg-heading px-3 py-2 text-sm font-bold text-card disabled:opacity-50">
        {busy ? `Running ${busy}` : 'Compare A and B'}
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
      {res && (
        <>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 font-semibold">Question</th>
                <th className="py-1 font-semibold">A</th>
                <th className="py-1 font-semibold">B</th>
              </tr>
            </thead>
            <tbody>
              {res.a.results.map((r, i) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="py-1 font-semibold text-heading">{r.id}</td>
                  <td>{r.pass ? '✅' : '❌'}</td>
                  <td>{res.b.results[i]?.pass ? '✅' : '❌'}</td>
                </tr>
              ))}
              <tr className="border-t border-line font-bold text-heading">
                <td className="py-1">Score · cost</td>
                <td className={cn(res.a.passed && 'text-success')}>{summary(res.a)}</td>
                <td className={cn(res.b.passed && 'text-success')}>{summary(res.b)}</td>
              </tr>
            </tbody>
          </table>
          <button type="button" onClick={() => onUse(b)} className="w-fit rounded-xl border border-line px-3 py-1.5 text-sm font-semibold text-heading hover:bg-surface-hover">
            Use B as my instructions
          </button>
        </>
      )}
    </div>
  );
}
