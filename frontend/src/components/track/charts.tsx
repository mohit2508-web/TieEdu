import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Band } from '@/lib/trackApi';
import { BAND_LABEL, fmtDate } from '@/lib/trackApi';

/**
 * Campus Track chart kit — hand-drawn SVG, no chart library.
 * Colours follow the dataviz reference palette: categorical slots in fixed
 * order for batches (light and dark stepped separately), status colours for
 * readiness bands (always paired with a text label), one-hue blue ramp for the
 * heatmap. Every chart has a hover tooltip and a legend when it has 2+ series.
 */

export const VIZ_CSS = `
.trk-viz {
  --viz-surface: rgb(var(--rgb-bg-surface));
  --viz-grid: #e1e0d9;
  --viz-axis: rgb(var(--rgb-text-muted));
  --viz-ink: rgb(var(--rgb-text-heading));
  --s1:#2a78d6; --s2:#eb6834; --s3:#1baf7a; --s4:#eda100; --s5:#e87ba4; --s6:#008300; --s7:#6250d6; --s8:#e34948;
  --good:#0ca30c; --warn:#fab219; --crit:#d03b3b; --none:#b9b6ad;
  --q0:#eef3fa; --q1:#cde2fb; --q2:#9ec5f4; --q3:#6da7ec; --q4:#3987e5; --q5:#256abf; --q6:#184f95;
}
:root[data-theme="dark"] .trk-viz {
  --viz-grid:#2c2c2a;
  --s1:#3987e5; --s2:#d95926; --s3:#199e70; --s4:#c98500; --s5:#d55181; --s6:#0ca30c; --s7:#9085e9; --s8:#e66767;
  --none:#5b5952; --q0:#232a33; --q1:#173253; --q2:#184f95; --q3:#256abf; --q4:#3987e5; --q5:#6da7ec; --q6:#9ec5f4;
}
.trk-tip { position:absolute; pointer-events:none; z-index:20; min-width:140px; max-width:260px;
  background: rgb(var(--rgb-bg-surface)); color: rgb(var(--rgb-text-body));
  border:1px solid rgb(var(--rgb-border-strong)); border-radius:10px; padding:8px 10px; font-size:12px;
  box-shadow:0 8px 24px rgb(0 0 0 / .12); }
`;

export const seriesColor = (i: number) => `var(--s${(i % 8) + 1})`;
export const BAND_COLOR: Record<Band, string> = { ready: 'var(--good)', on_track: 'var(--warn)', at_risk: 'var(--crit)', not_started: 'var(--none)' };
export const BAND_ORDER: Band[] = ['ready', 'on_track', 'at_risk', 'not_started'];

function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    setW(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  if (items.length < 2) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted" aria-label="Legend">
      {items.map((it) => (
        <li key={it.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-[3px] w-4 rounded-full" style={{ background: it.color, opacity: it.dashed ? 0.6 : 1 }} />
          {it.label}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Line chart (0–100) with crosshair tooltip
// ---------------------------------------------------------------------------

export interface LineSeries { id: string; name: string; values: (number | null)[]; color: string; emphasis?: boolean; muted?: boolean }

export function LineChart({ dates, series, height = 220, unit = '', yMax = 100, empty = 'No data yet' }: {
  dates: string[]; series: LineSeries[]; height?: number; unit?: string; yMax?: number; empty?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 32, padR = 12, padT = 10, padB = 24;
  const w = Math.max(0, width - padL - padR);
  const h = height - padT - padB;
  const has = series.some((s) => s.values.some((v) => v !== null));
  const x = (i: number) => padL + (dates.length > 1 ? (i / (dates.length - 1)) * w : w / 2);
  const y = (v: number) => padT + h - (Math.max(0, Math.min(yMax, v)) / yMax) * h;

  const paths = useMemo(() => series.map((s) => {
    let d = '';
    let pen = false;
    s.values.forEach((v, i) => {
      if (v === null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  }), [series, width, dates.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const ticks = Math.min(6, dates.length);
  const tickIdx = Array.from({ length: ticks }, (_, k) => (ticks === 1 ? 0 : Math.round((k * (dates.length - 1)) / (ticks - 1))));

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = (e.currentTarget as SVGRectElement).getBoundingClientRect();
    const rel = e.clientX - box.left;
    const i = dates.length > 1 ? Math.round((rel / box.width) * (dates.length - 1)) : 0;
    setHover(Math.max(0, Math.min(dates.length - 1, i)));
  };

  return (
    <div ref={ref} className="trk-viz relative w-full select-none" style={{ height }}>
      {!has && <div className="absolute inset-0 grid place-items-center text-sm text-muted">{empty}</div>}
      {width > 0 && has && (
        <svg width={width} height={height} role="img" aria-label={`Line chart, ${series.map((s) => s.name).join(', ')}`}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={padL} x2={padL + w} y1={y(f * yMax)} y2={y(f * yMax)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={padL - 6} y={y(f * yMax) + 3.5} textAnchor="end" fontSize={10} fill="var(--viz-axis)">{Math.round(f * yMax)}</text>
            </g>
          ))}
          {tickIdx.map((i) => (
            <text key={i} x={x(i)} y={height - 6} textAnchor="middle" fontSize={10} fill="var(--viz-axis)">{fmtDate(dates[i])}</text>
          ))}
          {series.map((s, k) => (
            <path key={s.id} d={paths[k]} fill="none" stroke={s.color} strokeWidth={s.emphasis ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round"
              opacity={s.muted ? 0.45 : 1} strokeDasharray={s.muted ? '4 3' : undefined} />
          ))}
          {series.map((s) => {
            // A lone point would be invisible as a path.
            const pts = s.values.map((v, i) => (v === null ? null : i)).filter((i): i is number => i !== null);
            return pts.length === 1 ? <circle key={`${s.id}-dot`} cx={x(pts[0])} cy={y(s.values[pts[0]] as number)} r={4} fill={s.color} /> : null;
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + h} stroke="var(--viz-axis)" strokeWidth={1} strokeDasharray="3 3" />
              {series.map((s) => (s.values[hover] === null ? null : (
                <circle key={s.id} cx={x(hover)} cy={y(s.values[hover] as number)} r={4.5} fill={s.color} stroke="var(--viz-surface)" strokeWidth={2} />
              )))}
            </g>
          )}
          <rect x={padL} y={padT} width={w} height={h} fill="transparent" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} />
        </svg>
      )}
      {hover !== null && width > 0 && (
        <div className="trk-tip" style={{ left: Math.min(Math.max(0, x(hover) + 12), width - 170), top: 4 }}>
          <div className="mb-1 font-semibold text-heading">{fmtDate(dates[hover], true)}</div>
          {series.slice().sort((a, b) => (b.values[hover] ?? -1) - (a.values[hover] ?? -1)).map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 truncate"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />{s.name}</span>
              <span className="font-semibold tabular-nums text-heading">{s.values[hover] === null ? '—' : `${s.values[hover]}${unit}`}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Readiness bands: one 100% bar per row
// ---------------------------------------------------------------------------

export function BandBars({ rows, onPick }: { rows: { id: string; label: string; bands: Record<Band, number> }[]; onPick?: (id: string, band: Band) => void }) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  return (
    <div ref={wrap} className="trk-viz relative space-y-2.5">
      {rows.map((r) => {
        const total = BAND_ORDER.reduce((n, b) => n + r.bands[b], 0);
        return (
          <div key={r.id} className="grid grid-cols-[minmax(80px,140px)_1fr_auto] items-center gap-3">
            <div className="truncate text-sm text-body" title={r.label}>{r.label}</div>
            <div className="flex h-5 w-full gap-[2px] overflow-hidden rounded-md bg-paper">
              {total === 0 && <div className="grid w-full place-items-center text-[11px] text-muted">No students</div>}
              {BAND_ORDER.map((b) => r.bands[b] > 0 && (
                <button key={b} type="button"
                  className="h-full min-w-[6px] first:rounded-l-md last:rounded-r-md focus:outline-none focus-visible:ring-2 focus-visible:ring-heading"
                  style={{ width: `${(r.bands[b] / total) * 100}%`, background: BAND_COLOR[b] }}
                  aria-label={`${r.label}: ${BAND_LABEL[b]} ${r.bands[b]}`}
                  onClick={() => onPick?.(r.id, b)}
                  onPointerMove={(e) => {
                    const box = wrap.current!.getBoundingClientRect();
                    setTip({ x: e.clientX - box.left, y: e.clientY - box.top, text: `${r.label} · ${BAND_LABEL[b]}: ${r.bands[b]} of ${total} (${Math.round((r.bands[b] / total) * 100)}%)` });
                  }}
                  onPointerLeave={() => setTip(null)} />
              ))}
            </div>
            <div className="w-8 text-right text-xs tabular-nums text-muted">{total}</div>
          </div>
        );
      })}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-muted">
        {BAND_ORDER.map((b) => (
          <li key={b} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: BAND_COLOR[b] }} />{BAND_LABEL[b]}</li>
        ))}
      </ul>
      {tip && <div className="trk-tip" style={{ left: Math.min(tip.x + 12, (wrap.current?.clientWidth || 300) - 220), top: tip.y - 40 }}>{tip.text}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Vertical bars (values 0..max)
// ---------------------------------------------------------------------------

export function BarChart({ items, height = 200, unit = '', max, color = 'var(--s1)' }: {
  items: { id: string; label: string; sub?: string; value: number | null; color?: string }[]; height?: number; unit?: string; max?: number; color?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 32, padR = 8, padT = 16, padB = 34;
  const w = Math.max(0, width - padL - padR);
  const h = height - padT - padB;
  const top = max ?? Math.max(1, ...items.map((i) => i.value ?? 0));
  const slot = items.length ? w / items.length : w;
  const bw = Math.max(6, Math.min(40, slot * 0.62));
  const y = (v: number) => padT + h - (Math.max(0, v) / top) * h;
  return (
    <div ref={ref} className="trk-viz relative w-full" style={{ height }}>
      {!items.length && <div className="absolute inset-0 grid place-items-center text-sm text-muted">No data yet</div>}
      {width > 0 && items.length > 0 && (
        <svg width={width} height={height} role="img" aria-label="Bar chart">
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={padL} x2={padL + w} y1={y(f * top)} y2={y(f * top)} stroke="var(--viz-grid)" />
              <text x={padL - 6} y={y(f * top) + 3.5} textAnchor="end" fontSize={10} fill="var(--viz-axis)">{Math.round(f * top)}</text>
            </g>
          ))}
          {items.map((it, i) => {
            const cx = padL + slot * i + slot / 2;
            const v = it.value ?? 0;
            const bh = Math.max(it.value === null ? 0 : 2, (v / top) * h);
            const label = it.label.length > Math.max(4, Math.floor(slot / 6)) ? `${it.label.slice(0, Math.max(3, Math.floor(slot / 6) - 1))}…` : it.label;
            return (
              <g key={it.id} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
                <rect x={padL + slot * i} y={padT} width={slot} height={h + padB} fill="transparent" />
                {it.value !== null && (
                  <path d={`M${cx - bw / 2},${padT + h} V${padT + h - bh + 4} Q${cx - bw / 2},${padT + h - bh} ${cx - bw / 2 + 4},${padT + h - bh} H${cx + bw / 2 - 4} Q${cx + bw / 2},${padT + h - bh} ${cx + bw / 2},${padT + h - bh + 4} V${padT + h} Z`}
                    fill={it.color || color} opacity={hover === null || hover === i ? 1 : 0.55} />
                )}
                {it.value !== null && slot > 26 && (
                  <text x={cx} y={padT + h - bh - 4} textAnchor="middle" fontSize={10} fontWeight={600} fill="var(--viz-ink)">{it.value}{unit}</text>
                )}
                <text x={cx} y={height - 18} textAnchor="middle" fontSize={10} fill="var(--viz-axis)">{label}</text>
                {it.sub && slot > 90 && <text x={cx} y={height - 6} textAnchor="middle" fontSize={9} fill="var(--viz-axis)">{it.sub}</text>}
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && items[hover] && width > 0 && (
        <div className="trk-tip" style={{ left: Math.min(padL + slot * hover + slot / 2 + 10, width - 180), top: 0 }}>
          <div className="font-semibold text-heading">{items[hover].label}</div>
          {items[hover].sub && <div className="text-muted">{items[hover].sub}</div>}
          <div className="mt-0.5 tabular-nums">{items[hover].value === null ? 'No data' : `${items[hover].value}${unit}`}</div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Heatmap: rows = batches, columns = days, value = attendance %
// ---------------------------------------------------------------------------

const qStep = (v: number) => (v >= 95 ? 6 : v >= 85 ? 5 : v >= 75 ? 4 : v >= 60 ? 3 : v >= 40 ? 2 : 1);

export function Heatmap({ dates, rows, unit = '%' }: { dates: string[]; rows: { id: string; name: string; cells: (number | null)[] }[]; unit?: string }) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  if (!rows.length) return <div className="py-8 text-center text-sm text-muted">No batches yet</div>;
  return (
    <div ref={wrap} className="trk-viz relative overflow-x-auto">
      <table className="w-full border-separate" style={{ borderSpacing: 3 }}>
        <thead>
          <tr>
            <th className="w-28" />
            {dates.map((d, i) => (
              <th key={d} className="px-0 text-center text-[10px] font-normal text-muted">
                {i % 2 === 0 || dates.length <= 7 ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', timeZone: 'UTC' }) : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="max-w-[7rem] truncate pr-2 text-xs text-body" title={r.name}>{r.name}</td>
              {r.cells.map((v, i) => (
                <td key={i}
                  className="h-6 min-w-[18px] rounded"
                  style={{ background: v === null ? 'transparent' : `var(--q${qStep(v)})`, outline: v === null ? '1px dashed var(--viz-grid)' : undefined, outlineOffset: -1 }}
                  onPointerMove={(e) => {
                    const box = wrap.current!.getBoundingClientRect();
                    setTip({ x: e.clientX - box.left, y: e.clientY - box.top, text: `${r.name} · ${fmtDate(dates[i], true)}: ${v === null ? 'no class' : `${v}${unit} present`}` });
                  }}
                  onPointerLeave={() => setTip(null)}
                  aria-label={`${r.name} ${dates[i]} ${v === null ? 'no class' : `${v}${unit}`}`} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex items-center gap-2 text-[11px] text-muted">
        <span>Less</span>
        {[1, 2, 3, 4, 5, 6].map((q) => <span key={q} className="h-3 w-5 rounded-sm" style={{ background: `var(--q${q})` }} />)}
        <span>More present</span>
        <span className="ml-3 inline-block h-3 w-5 rounded-sm" style={{ outline: '1px dashed var(--viz-grid)', outlineOffset: -1 }} /> <span>No class</span>
      </div>
      {tip && <div className="trk-tip" style={{ left: Math.min(tip.x + 12, (wrap.current?.clientWidth || 300) - 220), top: tip.y - 44 }}>{tip.text}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Readiness gauge and sparkline
// ---------------------------------------------------------------------------

export function Gauge({ score, band, size = 168 }: { score: number | null; band: Band; size?: number }) {
  const r = size / 2 - 12;
  const c = size / 2;
  const start = Math.PI * 0.8;
  const sweep = Math.PI * 1.4;
  const arc = (f: number) => {
    const a0 = start;
    const a1 = start + sweep * Math.max(0.0001, Math.min(1, f));
    const p = (a: number) => `${(c + r * Math.cos(a)).toFixed(2)},${(c + r * Math.sin(a)).toFixed(2)}`;
    return `M${p(a0)} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`;
  };
  return (
    <div className="trk-viz relative inline-block" style={{ width: size, height: size * 0.86 }}>
      <svg width={size} height={size} role="img" aria-label={`Readiness ${score ?? 'not started'} out of 100, ${BAND_LABEL[band]}`}>
        <path d={arc(1)} fill="none" stroke="var(--viz-grid)" strokeWidth={12} strokeLinecap="round" />
        {score !== null && <path d={arc(score / 100)} fill="none" stroke={BAND_COLOR[band]} strokeWidth={12} strokeLinecap="round" />}
      </svg>
      <div className="absolute inset-x-0 top-[30%] text-center">
        <div className="text-4xl font-bold tabular-nums text-heading">{score ?? '—'}</div>
        <div className="text-xs text-muted">out of 100</div>
      </div>
    </div>
  );
}

export function Sparkline({ values, width = 84, height = 24, color = 'var(--s1)' }: { values: (number | null)[]; width?: number; height?: number; color?: string }) {
  const pts = values.map((v, i) => (v === null ? null : [i, v] as const)).filter(Boolean) as (readonly [number, number])[];
  if (pts.length < 2) return <span className="text-xs text-muted">—</span>;
  const x = (i: number) => 2 + (i / (values.length - 1)) * (width - 4);
  const y = (v: number) => height - 2 - (v / 100) * (height - 4);
  return (
    <svg className="trk-viz" width={width} height={height} aria-hidden>
      <path d={pts.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
