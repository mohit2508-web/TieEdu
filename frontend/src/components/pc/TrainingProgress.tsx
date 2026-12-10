import React, { useEffect, useState } from 'react';
import s from '@/components/pc/pc.module.css';
import { BAND_META } from '@/components/pc/Band';
import { getCompanyProgress, type CompanyProgress } from '@/lib/placementCloudApi';

/**
 * Training progress for one company: the college's window into TiEEdu's 3T
 * training. Ready + almost ready week by week (recomputed from the tests each
 * student had by then), tests taken each week, and each skill the company
 * needs, then vs now.
 */

const LEVEL = ['Not shown', 'Basic', 'Working', 'Good', 'Strong', 'Expert'];
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const plural = (n: number, more: string, fewer: string) => {
  const k = Math.abs(n);
  return `${k} ${n >= 0 ? more : fewer}${k === 1 ? '' : 's'}`;
};
const day = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const W = 640;
const H = 170;
const PAD = { l: 34, r: 12, t: 12, b: 24 };

export const TrainingProgress: React.FC<{ companyId: string; label: string }> = ({ companyId, label }) => {
  const [data, setData] = useState<CompanyProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    getCompanyProgress(companyId, 12)
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not load progress'));
  }, [companyId]);

  if (error) return <div className={s.card} style={{ marginTop: 14 }}><div className={s.err}>{error}</div></div>;
  if (!data) return <div className={s.skel} style={{ height: 220, marginTop: 14 }} />;
  if (!data.weeks.length) {
    return (
      <div className={s.card} style={{ marginTop: 14 }}>
        <div className={s.cardHead}>
          <h3>Training progress</h3>
        </div>
        <div className={s.empty}>
          <b>No test results yet</b>
          {data.note}
        </div>
      </div>
    );
  }

  const weeks = data.weeks;
  const series = weeks.map((w) => ({ ready: pct(w.counts.ready, w.eligible), close: pct(w.counts.ready + w.counts.almost, w.eligible), tests: w.tests }));
  const first = weeks[0];
  const last = weeks[weeks.length - 1];
  const moved = last.counts.ready + last.counts.almost - (first.counts.ready + first.counts.almost);
  const maxTests = Math.max(1, ...series.map((x) => x.tests));
  const maxPct = Math.max(20, Math.ceil(Math.max(...series.map((x) => x.close)) / 10) * 10);
  const x = (i: number) => PAD.l + (weeks.length === 1 ? 0 : (i / (weeks.length - 1)) * (W - PAD.l - PAD.r));
  const y = (p: number) => PAD.t + (1 - p / maxPct) * (H - PAD.t - PAD.b);
  const line = (key: 'ready' | 'close') => series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  const area = `${line('close')} L${x(series.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const totalTests = weeks.reduce((n, w) => n + w.tests, 0);

  return (
    <div className={s.card} style={{ marginTop: 14 }}>
      <div className={s.cardHead} style={{ flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3>Training progress · {label}</h3>
          <p className={s.note} style={{ margin: '2px 0 0', fontSize: 13 }}>
            Last {weeks.length} weeks ({day(first.week_end)} to {day(last.week_end)}): {plural(moved, 'more student', 'fewer student')} ready or almost ready, {plural(last.tested - first.tested, 'more student', 'fewer student')} tested, {totalTests} tests taken. First TiEEdu test: {day(data.started_at as string)}.
          </p>
        </div>
      </div>

      <div className={`${s.grid} ${s.g4}`} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', marginBottom: 12 }}>
        {(
          [
            ['Ready or almost', `${series[0].close}% → ${series[series.length - 1].close}%`],
            ['Ready', `${first.counts.ready} → ${last.counts.ready}`],
            ['Students tested', `${first.tested} → ${last.tested}`],
            ['Active this week', `${last.active_students}`],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className={`${s.card} ${s.kpi}`}>
            <small>{k}</small>
            <strong style={{ fontSize: 20 }} className="num">
              {v}
            </strong>
          </div>
        ))}
      </div>

      <div className={`${s.grid} ${s.g21}`} style={{ alignItems: 'start' }}>
        <figure style={{ margin: 0, minWidth: 0 }}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Share of eligible students ready or almost ready, week by week: ${series.map((p, i) => `${weeks[i].week_end} ${p.close}%`).join(', ')}`}>
            {[0, maxPct / 2, maxPct].map((g) => (
              <g key={g}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(g)} y2={y(g)} stroke="var(--pc-line, #e6e8ec)" strokeWidth={1} />
                <text x={PAD.l - 6} y={y(g) + 4} textAnchor="end" fontSize={10} fill="var(--pc-mut, #667)">
                  {g}%
                </text>
              </g>
            ))}
            {series.map((p, i) => {
              const bh = (p.tests / maxTests) * (H - PAD.t - PAD.b) * 0.35;
              return <rect key={`b${i}`} x={x(i) - 6} y={y(0) - bh} width={12} height={bh} rx={2} fill="var(--pc-soft, #eef1f4)" />;
            })}
            <path d={area} fill={BAND_META.almost.color} opacity={0.12} />
            <path d={line('close')} fill="none" stroke={BAND_META.almost.color} strokeWidth={2.4} strokeLinejoin="round" />
            <path d={line('ready')} fill="none" stroke={BAND_META.ready.color} strokeWidth={2.4} strokeLinejoin="round" />
            {series.map((p, i) => (
              <circle key={`c${i}`} cx={x(i)} cy={y(p.close)} r={i === series.length - 1 ? 4 : 2.5} fill={BAND_META.almost.color}>
                <title>{`${day(weeks[i].week_end)}: ${p.close}% ready or almost, ${p.ready}% ready, ${p.tests} tests`}</title>
              </circle>
            ))}
            {weeks.map((w, i) =>
              i === 0 || i === weeks.length - 1 || i === Math.floor(weeks.length / 2) ? (
                <text key={`t${i}`} x={x(i)} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--pc-mut, #667)">
                  {day(w.week_end)}
                </text>
              ) : null
            )}
          </svg>
          <figcaption style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: 'var(--pc-mut)' }}>
            <span>
              <i style={{ display: 'inline-block', width: 12, height: 3, background: BAND_META.almost.color, verticalAlign: 'middle', marginRight: 5 }} />
              Ready or almost
            </span>
            <span>
              <i style={{ display: 'inline-block', width: 12, height: 3, background: BAND_META.ready.color, verticalAlign: 'middle', marginRight: 5 }} />
              Ready
            </span>
            <span>
              <i style={{ display: 'inline-block', width: 10, height: 10, background: 'var(--pc-soft, #eef1f4)', verticalAlign: 'middle', marginRight: 5, borderRadius: 2 }} />
              Tests taken that week
            </span>
          </figcaption>
        </figure>

        <div>
          <p className={s.label} style={{ marginTop: 0 }}>Each skill, then and now</p>
          {data.skills.map((k) => {
            const a = pct(k.start, k.start_of);
            const b = pct(k.now, k.now_of);
            return (
              <div key={k.skill} style={{ margin: '7px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                  <span style={{ color: 'var(--pc-ink)' }}>
                    {k.name.replace(' (best of C, C++, Java, Python)', '')} <span className={s.note}>· {LEVEL[k.need]}+</span>
                  </span>
                  <span className="num">
                    {a}% → <b style={{ color: b > a ? 'var(--pc-ok)' : 'var(--pc-ink)' }}>{b}%</b>
                  </span>
                </div>
                <div style={{ position: 'relative', height: 8, borderRadius: 4, background: 'var(--pc-soft)', marginTop: 3, overflow: 'hidden' }}>
                  <i style={{ position: 'absolute', inset: 0, width: `${b}%`, background: 'var(--pc-ok)', opacity: 0.85 }} />
                  <i style={{ position: 'absolute', inset: 0, width: `${a}%`, background: 'var(--pc-ink)', opacity: 0.25 }} />
                </div>
              </div>
            );
          })}
          <p className={s.note} style={{ fontSize: 12, margin: '8px 0 0' }}>Share of eligible students meeting the need. Grey: at the start; green: now.</p>
        </div>
      </div>
      <p className={s.note} style={{ fontSize: 12, margin: '10px 0 0' }}>
        Each past week is worked out from the tests students had taken by then, with the same rules as today. Numbers move only when students take TiEEdu tests.
      </p>
    </div>
  );
};
