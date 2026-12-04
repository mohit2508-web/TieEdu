import { useEffect, useState } from 'react';
import { Notice } from './ui';
import { api, errText, human } from '@/lib/api';

interface Report {
  drive: { title: string; registered: number };
  rounds: { roundId: string; seq: number; title: string; kind: string; resultsStatus: string; funnel: { inRound: number; booked: number; appeared: number | null; shortlisted: number; rejected: number }; histogram: number[] | null; sectionAverages: { key: string; title: string; max: number; average: number | null }[] }[];
  colleges: { college: string; registered: number; furthestShortlisted: number }[];
}

/** Funnel, score spread, section averages and colleges for one drive (plan §4.6). */
export default function DriveReport({ driveId }: { driveId: string }) {
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Report>(`/org/drives/${driveId}/report`).then(setR, (e) => setError(errText(e)));
  }, [driveId]);
  if (!r) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  return (
    <div className="space-y-6">
      <div className="card">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Registered</p>
        <p className="mt-1 text-3xl font-bold">{r.drive.registered}</p>
      </div>
      {r.rounds.map((x) => {
        const max = x.histogram ? Math.max(1, ...x.histogram) : 1;
        return (
          <section key={x.roundId} className="card space-y-4" aria-label={`Round ${x.seq}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">
                Round {x.seq}: {x.title}
              </h3>
              <span className="text-xs text-ink-soft">results {human(x.resultsStatus)}</span>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              {[
                ['In the round', x.funnel.inRound],
                ['Booked', x.kind === 'assessment' ? x.funnel.booked : '—'],
                ['Took the exam', x.funnel.appeared ?? '—'],
                ['Shortlisted', x.funnel.shortlisted],
                ['Not taken forward', x.funnel.rejected],
              ].map(([k, v]) => (
                <div key={k as string}>
                  <dt className="text-xs text-ink-soft">{k}</dt>
                  <dd className="text-xl font-bold">{v}</dd>
                </div>
              ))}
            </dl>
            {x.histogram && (
              <figure>
                <figcaption className="mb-2 text-xs font-semibold text-ink-soft">Score spread (share of maximum marks)</figcaption>
                <div className="flex h-32 items-end gap-1" role="img" aria-label={`Score spread: ${x.histogram.map((n, i) => `${i * 10}–${i * 10 + 10}%: ${n}`).join(', ')}`}>
                  {x.histogram.map((n, i) => (
                    <div key={i} className="flex flex-1 flex-col items-center justify-end">
                      <span className="text-[10px] text-ink-soft">{n || ''}</span>
                      <div className="w-full rounded-t bg-teal" style={{ height: `${(n / max) * 100}%`, minHeight: n ? 2 : 0 }} />
                      <span className="mt-1 text-[10px] text-ink-soft">{i * 10}</span>
                    </div>
                  ))}
                </div>
              </figure>
            )}
            {x.sectionAverages.length > 0 && (
              <table className="table text-sm">
                <thead>
                  <tr>
                    <th>Section</th>
                    <th>Average</th>
                  </tr>
                </thead>
                <tbody>
                  {x.sectionAverages.map((s) => (
                    <tr key={s.key}>
                      <td>{s.title}</td>
                      <td>{s.average === null ? '—' : `${s.average} / ${s.max}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
      <section className="card overflow-x-auto" aria-label="Colleges">
        <h3 className="mb-2 font-bold">Colleges</h3>
        <table className="table text-sm">
          <thead>
            <tr>
              <th>College</th>
              <th>Registered</th>
              <th>Shortlisted in the latest round</th>
            </tr>
          </thead>
          <tbody>
            {r.colleges.map((c) => (
              <tr key={c.college}>
                <td>{c.college}</td>
                <td>{c.registered}</td>
                <td>{c.furthestShortlisted}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
