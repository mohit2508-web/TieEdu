import React from 'react';
import type { SchoolReport } from '@/lib/classroom/api';

/**
 * A school's report: aggregates only. Groups under the minimum size show a
 * note, never a number. Used on the principal's page and its printout.
 */

const n = (v: number | null, suffix = '') => (v === null ? '—' : `${v}${suffix}`);

export function SchoolReportView({ r, print = false }: { r: SchoolReport; print?: boolean }) {
  const t = r.totals;
  const tiles: Array<[string, string]> = [
    ['Classes', String(t.classes)],
    ['Children', String(t.children)],
    ['Active this week', n(t.active_7d)],
    ['Average stars per child', n(t.avg_stars)],
    ['Set missions done', n(t.done_pct, '%')],
    ['Avg minutes this week', n(t.minutes_7d_avg)],
  ];
  const cell = print ? undefined : 'p-2 text-left align-top';
  const head = print ? undefined : 'p-2 text-left text-xs font-bold uppercase tracking-wide text-muted';
  return (
    <div className={print ? undefined : 'flex flex-col gap-5'}>
      <section aria-label="School totals" className={print ? 'row three' : 'grid grid-cols-2 gap-3 sm:grid-cols-3'}>
        {tiles.map(([k, v]) => (
          <div key={k} className={print ? 'box' : 'rounded-2xl border border-line bg-card p-4'}>
            <p className={print ? 'muted' : 'text-xs font-bold uppercase tracking-wide text-muted'}>{k}</p>
            <p className={print ? undefined : 'text-2xl font-extrabold text-heading'} style={print ? { fontSize: 20, fontWeight: 800, margin: 0 } : undefined}>
              {v}
            </p>
          </div>
        ))}
      </section>
      {t.hidden && <p className={print ? 'muted' : 'text-sm text-muted'}>Fewer than {r.min_group} children in the school so far, so totals stay hidden.</p>}

      <section aria-labelledby="sr-classes">
        <h2 id="sr-classes" className={print ? undefined : 'mb-2 text-xl font-extrabold text-heading'}>
          Classes
        </h2>
        <div className={print ? undefined : 'overflow-x-auto rounded-2xl border border-line bg-card'}>
          <table className={print ? undefined : 'w-full min-w-[640px] text-sm'}>
            <thead>
              <tr className={print ? undefined : 'border-b border-line'}>
                {['Class', 'Children', 'Active (7 days)', 'Avg stars', 'Set missions done', 'Need help', 'Placement (E · B · M · not taken)', 'Parent consent'].map((h) => (
                  <th key={h} scope="col" className={head}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.classes.map((c) => (
                <tr key={c.class_id} className={print ? undefined : 'border-b border-line last:border-0'}>
                  <th scope="row" className={cell}>
                    {c.name} <span className={print ? 'muted' : 'text-xs text-muted'}>(class {c.grade})</span>
                  </th>
                  <td className={cell}>{c.children}</td>
                  {c.hidden ? (
                    <td className={cell} colSpan={6}>
                      <span className={print ? 'muted' : 'text-muted'}>Fewer than {r.min_group} children: no numbers shown.</span>
                    </td>
                  ) : (
                    <>
                      <td className={cell}>{n(c.active_7d)}</td>
                      <td className={cell}>{n(c.avg_stars)}</td>
                      <td className={cell}>{n(c.done_pct, '%')}</td>
                      <td className={cell}>{n(c.stuck)}</td>
                      <td className={cell}>{c.placement ? `${c.placement.explorer} · ${c.placement.builder} · ${c.placement.maker} · ${c.placement.none}` : '—'}</td>
                      <td className={cell}>
                        {n(c.consent_given)} / {c.children}
                      </td>
                    </>
                  )}
                </tr>
              ))}
              {!r.classes.length && (
                <tr>
                  <td className={cell} colSpan={8}>
                    No classes yet. Share the invite code with your teachers.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="sr-missions">
        <h2 id="sr-missions" className={print ? undefined : 'mb-2 text-xl font-extrabold text-heading'}>
          Missions across the school
        </h2>
        <div className={print ? undefined : 'overflow-x-auto rounded-2xl border border-line bg-card'}>
          <table className={print ? undefined : 'w-full min-w-[480px] text-sm'}>
            <thead>
              <tr className={print ? undefined : 'border-b border-line'}>
                {['Mission', 'Children who tried', 'Got at least 1 star', 'Avg stars'].map((h) => (
                  <th key={h} scope="col" className={head}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.missions.map((m) => (
                <tr key={m.mission_id} className={print ? undefined : 'border-b border-line last:border-0'}>
                  <th scope="row" className={cell}>
                    {m.title}
                  </th>
                  {m.hidden ? (
                    <td className={cell} colSpan={3}>
                      <span className={print ? 'muted' : 'text-muted'}>Fewer than {r.min_group} children tried it.</span>
                    </td>
                  ) : (
                    <>
                      <td className={cell}>{n(m.attempted)}</td>
                      <td className={cell}>{n(m.done_pct, '%')}</td>
                      <td className={cell}>{n(m.avg_stars)}</td>
                    </>
                  )}
                </tr>
              ))}
              {!r.missions.length && (
                <tr>
                  <td className={cell} colSpan={4}>
                    No missions tried yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <p className={print ? 'muted' : 'text-xs text-muted'}>
        Totals only: this report never shows a child&apos;s name. Groups of fewer than {r.min_group} children show no numbers. Generated {new Date(r.generated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.
      </p>
    </div>
  );
}
