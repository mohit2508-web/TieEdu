'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Panel, Empty, ErrorNote, fmtDateTime, textareaCls } from '@/components/hq/HqShell';
import { hqGet, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Results and release (plan §4.6, §7.2): scoring progress, the checks that
 * block release, warnings for the approver, the score distribution and track
 * preview, then a two-person release. Colleges see totals only; students see
 * their own score card after release.
 */

interface Summary {
  released_at: string | null;
  registered: number;
  attempts: number;
  finished: number;
  scored: number;
  coding_pending: number;
  resit_required: number;
  tracks_preview: Record<string, number>;
  bands: Array<{ from: number; to: number; n: number }>;
  blockers: string[];
  warnings: string[];
  pending_approval_id: string | null;
  rule: { version: string; fde: Record<string, number>; development: Record<string, number> };
  runner_configured: boolean;
}

export const ResultsTab: React.FC<{ programmeId: string }> = ({ programmeId }) => {
  const { can } = useHq();
  const [s, setS] = useState<Summary | null>(null);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setS(await hqGet<Summary>(`/programmes/${programmeId}/results`));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [programmeId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (!s) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const max = Math.max(1, ...s.bands.map((b) => b.n));

  const scoreCoding = async () => {
    setError(null);
    try {
      const r = await hqPost<{ done: number; waiting: number }>(`/programmes/${programmeId}/results/score-coding`);
      setMsg(`${r.done} coding answers scored; ${r.waiting} waiting.`);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const requestRelease = async () => {
    setError(null);
    try {
      await hqPost(`/programmes/${programmeId}/results/request-release`, { note });
      setMsg('Release requested. The programme head approves it on the Approvals page.');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          ['Registered', s.registered],
          ['Sat the test', s.attempts],
          ['Scored', s.scored],
          ['Coding waiting', s.coding_pending],
          ['Re-sit due', s.resit_required],
        ].map(([k, v]) => (
          <div key={k as string} className="rounded-2xl border border-line bg-[var(--bg-surface)] px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">{k}</p>
            <p className="font-display text-2xl font-bold text-heading tabular-nums">{v as number}</p>
          </div>
        ))}
      </div>
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}

      {s.released_at ? (
        <Panel title="Released">
          <p className="text-sm text-body">Results were released {fmtDateTime(s.released_at)}. Students see their own score card on the programme page. Tracks are set; remaps happen at weeks 4 and 8.</p>
        </Panel>
      ) : (
        <Panel title={s.blockers.length ? 'Not ready to release' : 'Ready for release'}>
          {s.blockers.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-danger space-y-0.5">
              {s.blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          {s.warnings.length > 0 && (
            <>
              <p className="text-sm font-semibold text-heading mt-3">For the approver to look at</p>
              <ul className="list-disc pl-5 text-sm text-amber-deep space-y-0.5">
                {s.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </>
          )}
          {!s.runner_configured && s.coding_pending > 0 && <p className="text-sm text-danger mt-2">The code runner is not configured on the server, so coding answers cannot be scored.</p>}
          <p className="text-xs text-[--text-muted] mt-3">Before release every paper is scored a second time by an independent scorer; any difference blocks release.</p>
          {can('hq.results.manage') && (
            <div className="mt-3 space-y-2">
              {s.coding_pending > 0 && (
                <button onClick={scoreCoding} className="btn btn-ghost px-4 text-sm focus-ring">
                  Score coding answers now
                </button>
              )}
              {s.pending_approval_id ? (
                <p className="text-sm text-body">
                  A release request is waiting on the{' '}
                  <Link href="/hq/approvals" className="text-link underline">
                    Approvals
                  </Link>{' '}
                  page.
                </p>
              ) : (
                <>
                  <textarea className={textareaCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the programme head (slots covered, incidents, re-sits planned)" maxLength={1000} />
                  <button onClick={requestRelease} disabled={s.blockers.length > 0} className="btn btn-primary px-5 text-sm focus-ring">
                    Ask the programme head to release
                  </button>
                </>
              )}
            </div>
          )}
        </Panel>
      )}

      <Panel title="TRACK Score distribution">
        <div className="space-y-1">
          {s.bands.map((b) => (
            <div key={b.from} className="grid grid-cols-[64px_1fr_40px] items-center gap-2 text-xs tabular-nums">
              <span className="text-[--text-muted]">
                {b.from}–{b.to}
              </span>
              <div className="h-3 rounded bg-surface-hover overflow-hidden">
                <div className="h-full bg-signal" style={{ width: `${(100 * b.n) / max}%` }} />
              </div>
              <span className="text-right">{b.n}</span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title={s.released_at ? 'Tracks' : 'Tracks if released now'}>
        <div className="grid grid-cols-3 gap-3 text-center">
          {(['fde', 'development', 'standard'] as const).map((t) => (
            <div key={t} className="rounded-xl border border-line p-3">
              <p className="font-display text-2xl font-bold text-heading tabular-nums">{s.tracks_preview[t] || 0}</p>
              <p className="text-xs text-[--text-muted]">{t === 'fde' ? 'FDE' : t === 'development' ? 'Development' : 'Standard'}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-[--text-muted] mt-3">
          Rule {s.rule.version}: FDE needs TRACK {s.rule.fde.track}, coding {s.rule.fde.coding}, Python and AI {s.rule.fde.python_ai}. Development needs TRACK {s.rule.development.track}, coding {s.rule.development.coding}, web {s.rule.development.web}. Students who missed the test start on Standard and are reviewed at week 4; re-sits are placed after they sit.
        </p>
      </Panel>
    </div>
  );
};
