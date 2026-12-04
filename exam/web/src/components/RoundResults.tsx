import { useCallback, useEffect, useState } from 'react';
import { Field, Notice } from './ui';
import { api, errText, fmtDate } from '@/lib/api';

interface Row {
  candidateId: string; name: string; examId: string; email: string; college: string; appeared: boolean; score: number | null; maxScore: number | null; percentile: number | null; rank: number | null;
  sections: { key: string; title: string; score: number }[] | null; flagged: boolean; integrity?: 'clear' | 'review' | 'invalid' | null; submitReason: string | null; interview: 'pass' | 'fail' | null; interviewNote: string | null;
  override: 'include' | 'exclude' | null; overrideReason: string | null; decision: 'shortlisted' | 'rejected' | null; reason: string;
}
interface Data {
  round: { roundId: string; seq: number; title: string; kind: 'assessment' | 'interview'; rule: { type: string; value: number; section_minimums: Record<string, number>; exclude_flagged: boolean }; showScores: boolean; status: string; proposedBy: string | null; proposedByMe: boolean; proposedAt: string | null; releasedAt: string | null };
  sections: { key: string; title: string; max: number }[];
  rows: Row[];
}

/**
 * One round's results for the organisation: compute, rule, overrides or
 * interview results, then propose → a different owner (or the TiEEdu team)
 * releases. Everything is recorded.
 */
export default function RoundResults({ roundId, canManage, canRelease }: { roundId: string; canManage: boolean; canRelease: boolean }) {
  const [d, setD] = useState<Data | null>(null);
  const [rule, setRule] = useState({ type: 'cutoff', value: '0', mins: {} as Record<string, string>, excludeFlagged: true, showScores: true });
  const [filter, setFilter] = useState<'all' | 'shortlisted' | 'rejected'>('all');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    api<Data>(`/org/rounds/${roundId}/results`).then((r) => {
      setD(r);
      setRule({ type: r.round.rule.type, value: String(r.round.rule.value), mins: Object.fromEntries(Object.entries(r.round.rule.section_minimums).map(([k, v]) => [k, String(v)])), excludeFlagged: r.round.rule.exclude_flagged, showScores: r.round.showScores });
    }, (e) => setError(errText(e)));
  }, [roundId]);
  useEffect(load, [load]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };
  if (!d) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const st = d.round.status;
  const editable = canManage && (st === 'draft' || st === 'not_ready');
  const counts = { s: d.rows.filter((r) => r.decision === 'shortlisted').length, r: d.rows.filter((r) => r.decision === 'rejected').length, u: d.rows.filter((r) => r.decision === null).length };
  const rows = d.rows.filter((r) => filter === 'all' || r.decision === filter);

  return (
    <div className="space-y-4">
      {error && <Notice kind="error">{error}</Notice>}
      {msg && <Notice kind="ok">{msg}</Notice>}
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-bold">
            Round {d.round.seq}: {d.round.title}
          </p>
          <p className="text-sm text-ink-soft">
            {st === 'not_ready' && 'Results not computed yet.'}
            {st === 'draft' && `Draft: ${counts.s} shortlisted, ${counts.r} not taken forward${counts.u ? `, ${counts.u} undecided` : ''}.`}
            {st === 'pending_release' && `Proposed by ${d.round.proposedBy} on ${fmtDate(d.round.proposedAt)}. A different owner (or the TiEEdu Exam team) must release it.`}
            {st === 'released' && `Released ${fmtDate(d.round.releasedAt)}. Final.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && (
            <button className="btn-ghost" onClick={() => act(() => api(`/org/rounds/${roundId}/results/compute`, { body: {} }), 'Results computed from the exams.')}>
              {st === 'not_ready' ? 'Compute results' : 'Recompute'}
            </button>
          )}
          {canManage && st === 'draft' && (
            <button className="btn-primary" disabled={counts.u > 0} onClick={() => window.confirm(`Propose: ${counts.s} shortlisted, ${counts.r} not taken forward?`) && act(() => api(`/org/rounds/${roundId}/results/propose`, { body: {} }), 'Proposed. A second person must now release it.')}>
              Propose release
            </button>
          )}
          {canManage && st === 'pending_release' && d.round.proposedByMe && (
            <button className="btn-ghost" onClick={() => act(() => api(`/org/rounds/${roundId}/results/withdraw`, { body: {} }), 'Proposal withdrawn.')}>
              Withdraw proposal
            </button>
          )}
          {canRelease && st === 'pending_release' && !d.round.proposedByMe && (
            <button className="btn-primary" onClick={() => window.confirm('Release these results? Candidates will see them and the next round opens for those shortlisted. This cannot be undone.') && act(() => api(`/org/rounds/${roundId}/results/release`, { body: {} }), 'Released.')}>
              Release results
            </button>
          )}
          {st !== 'not_ready' && (
            <a className="btn-ghost" href={`/v1/org/rounds/${roundId}/results.csv`}>
              CSV
            </a>
          )}
        </div>
      </div>

      {d.round.kind === 'assessment' && st !== 'not_ready' && (
        <fieldset disabled={!editable} className="card grid gap-3 md:grid-cols-4 md:items-end">
          <legend className="sr-only">Shortlist rule</legend>
          <Field label="Shortlist by">
            <select className="input" value={rule.type} onChange={(e) => setRule({ ...rule, type: e.target.value })}>
              <option value="cutoff">Cut-off marks</option>
              <option value="top_n">Top N people</option>
              <option value="top_percent">Top percent</option>
            </select>
          </Field>
          <Field label={rule.type === 'cutoff' ? `Marks (of ${d.sections.reduce((a, s) => a + s.max, 0)})` : rule.type === 'top_n' ? 'How many' : 'Percent'}>
            <input className="input" inputMode="decimal" value={rule.value} onChange={(e) => setRule({ ...rule, value: e.target.value })} />
          </Field>
          {d.sections.map((s) => (
            <Field key={s.key} label={`Minimum in ${s.title} (of ${s.max})`}>
              <input className="input" inputMode="decimal" value={rule.mins[s.key] ?? ''} onChange={(e) => setRule({ ...rule, mins: { ...rule.mins, [s.key]: e.target.value } })} />
            </Field>
          ))}
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input type="checkbox" checked={rule.excludeFlagged} onChange={(e) => setRule({ ...rule, excludeFlagged: e.target.checked })} /> Hold back exams submitted at the warning limit
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={rule.showScores} onChange={(e) => setRule({ ...rule, showScores: e.target.checked })} /> Show candidates their scores
          </label>
          {editable && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => act(() => api(`/org/rounds/${roundId}/results/rule`, { method: 'PUT', body: { rule: { type: rule.type, value: Number(rule.value), section_minimums: rule.mins, exclude_flagged: rule.excludeFlagged }, showScores: rule.showScores } }), 'Rule applied.')}
            >
              Apply rule
            </button>
          )}
        </fieldset>
      )}

      {d.rows.length > 0 && (
        <>
          <div className="flex gap-2">
            {(['all', 'shortlisted', 'rejected'] as const).map((f) => (
              <button key={f} className={filter === f ? 'btn-primary' : 'btn-ghost'} onClick={() => setFilter(f)}>
                {f === 'all' ? `All (${d.rows.length})` : f === 'shortlisted' ? `Shortlisted (${counts.s})` : `Not taken forward (${counts.r})`}
              </button>
            ))}
          </div>
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  {d.round.kind === 'assessment' && <th>Score</th>}
                  {d.round.kind === 'assessment' && d.sections.map((s) => <th key={s.key}>{s.title}</th>)}
                  {d.round.kind === 'interview' && <th>Interview</th>}
                  <th>Decision</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.candidateId} className={r.flagged ? 'bg-danger-soft/40' : ''}>
                    <td>
                      <span className="font-semibold">{r.name}</span>
                      <p className="text-xs text-ink-soft">
                        {r.examId} · {r.college}
                      </p>
                    </td>
                    {d.round.kind === 'assessment' && (
                      <td className="text-sm">
                        {r.appeared ? (
                          <>
                            {r.score}/{r.maxScore}
                            <p className="text-xs text-ink-soft">
                              rank {r.rank} · {r.percentile} pct
                            </p>
                          </>
                        ) : (
                          <span className="text-ink-soft">absent</span>
                        )}
                        {r.flagged && <p className="text-xs font-semibold text-danger">in integrity review</p>}
                        {r.integrity === 'invalid' && <p className="text-xs font-semibold text-danger">invalid (two reviewers agreed)</p>}
                      </td>
                    )}
                    {d.round.kind === 'assessment' && d.sections.map((s) => <td key={s.key} className="text-sm">{r.sections?.find((x) => x.key === s.key)?.score ?? '—'}</td>)}
                    {d.round.kind === 'interview' && (
                      <td className="text-sm">
                        {editable ? (
                          <select
                            className="input"
                            aria-label={`Interview result for ${r.name}`}
                            value={r.interview ?? ''}
                            onChange={(e) => e.target.value && act(() => api(`/org/rounds/${roundId}/results/${r.candidateId}/interview`, { body: { result: e.target.value, note: r.interviewNote ?? '' } }), 'Saved.')}
                          >
                            <option value="">Not entered</option>
                            <option value="pass">Pass</option>
                            <option value="fail">Fail</option>
                          </select>
                        ) : (
                          r.interview ?? '—'
                        )}
                      </td>
                    )}
                    <td className="text-sm">
                      <span className={r.decision === 'shortlisted' ? 'font-semibold text-ok' : r.decision === 'rejected' ? 'text-danger' : 'text-ink-soft'}>{r.decision === 'shortlisted' ? 'Shortlisted' : r.decision === 'rejected' ? 'Not taken forward' : 'Undecided'}</span>
                      <p className="text-xs text-ink-soft">{r.reason}</p>
                    </td>
                    <td className="text-right">
                      {editable && st === 'draft' && (
                        <select
                          className="input text-xs"
                          aria-label={`Override for ${r.name}`}
                          value={r.override ?? ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (!v) return act(() => api(`/org/rounds/${roundId}/results/${r.candidateId}/override`, { body: { override: null } }), 'Override removed.');
                            const reason = window.prompt('Reason (recorded; not shown to the candidate)');
                            if (reason) act(() => api(`/org/rounds/${roundId}/results/${r.candidateId}/override`, { body: { override: v, reason } }), 'Override saved.');
                          }}
                        >
                          <option value="">Follow the rule</option>
                          <option value="include">Take forward</option>
                          <option value="exclude">Do not take forward</option>
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
