'use client';

import React, { useEffect, useState } from 'react';
import { Panel, Empty, ErrorNote } from '@/components/hq/HqShell';
import { hqDownload, hqGet } from '@/lib/hqApi';

/**
 * Reports for one college (plan §4.15): the weekly report and the cohort
 * outcome report. Both carry totals for the batch only, never a student's
 * name or score, so they can go to the college as they are.
 */

const TRACK: Record<string, string> = { standard: 'Standard', development: 'Development', fde: 'FDE' };

export const ReportsTab: React.FC<{ programmeId: string }> = ({ programmeId }) => {
  const [d, setD] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    hqGet(`/reports/programmes/${programmeId}/weekly`)
      .then(setD)
      .catch((e) => setError(e.message));
  }, [programmeId]);
  if (!d) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const t = d.totals;
  const rows: Array<[string, unknown]> = [
    ['On the roll list', t.listed],
    ['Registered', t.registered],
    ['Took the entry test', t.tested],
    ...Object.entries(t.tracks).map(([k, v]) => [`Track: ${TRACK[k] || k}`, v] as [string, unknown]),
    ['Average attendance', t.attendance_avg_pct === null ? '—' : `${t.attendance_avg_pct}%`],
    ['Average practice hours', t.hours_avg ?? '—'],
    ['Absent 2+ lab days in a row', t.absent_2_days_plus],
    ['On track for the bar', t.on_track_for_bar],
    ['Average milestone score', t.milestone_avg ?? '—'],
    ['Passed an agent evaluation', t.agents_passed_students],
    ['Certified', t.certified],
    ['Open support requests', t.open_tickets],
  ];
  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      <Panel
        title={`Weekly report · ${t.as_of}`}
        action={
          <span className="flex gap-2">
            <button onClick={() => hqDownload(`/reports/programmes/${programmeId}/weekly.pdf`).catch((e) => setError(e.message))} className="btn btn-primary px-4 text-sm focus-ring">
              Weekly PDF
            </button>
            <button onClick={() => hqDownload(`/reports/programmes/${programmeId}/outcomes.pdf`).catch((e) => setError(e.message))} className="btn btn-ghost px-4 text-sm focus-ring">
              Outcome report PDF
            </button>
          </span>
        }
      >
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line p-3">
              <dt className="text-xs text-[--text-muted]">{k}</dt>
              <dd className="font-display text-lg font-bold tabular-nums">{String(v)}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-[--text-muted] mt-3">Totals for the whole batch. No student is named or scored, so the PDF can be sent to the college as it is.</p>
      </Panel>
    </div>
  );
};
