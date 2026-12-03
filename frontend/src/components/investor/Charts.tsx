import React, { useEffect, useRef, useState } from 'react';

/**
 * Investor Dashboard chart kit — plain SVG, no chart library.
 *
 * Colour by job: three categorical slots (validated light + dark, worst
 * adjacent CVD ΔE 12.6 / 12.8), always in the same order and always tied to
 * the same entity — Learners = slot 1, Institutions = slot 2, Via you = slot 3.
 * Ranked lists use slot 1 alone. Light-mode slots 2 and 3 sit under 3:1 on
 * the surface, so every chart carries a legend, hover values and a table view.
 *
 * Marks: 2px lines, 4px rounded bar ends on the value side, a 2px surface gap
 * between stacked segments, recessive grid, one y-axis only.
 */

export const VizStyle: React.FC = () => (
  <style
    dangerouslySetInnerHTML={{
      __html: `
.inv-viz{--s1:#257de0;--s2:#f47230;--s3:#00b894;--grid:rgba(120,110,95,.16);--axis:var(--text-muted);--gap:var(--bg-surface)}
:root[data-theme='dark'] .inv-viz{--s1:#338ced;--s2:#e76624;--s3:#00a888;--grid:rgba(255,255,255,.08)}
.inv-viz .tip{pointer-events:none;position:absolute;z-index:20;min-width:150px;border-radius:12px;border:1px solid var(--border-subtle);background:var(--bg-surface);box-shadow:0 10px 30px rgba(0,0,0,.14);padding:8px 10px;font-size:12px;color:var(--text-body)}
.inv-viz .tip p{font-size:12px;line-height:1.45;margin:0}
@media print{.inv-viz .tip{display:none}}
`,
    }}
  />
);

export const SERIES_VAR = ['var(--s1)', 'var(--s2)', 'var(--s3)'];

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

/** Rounded "nice" axis maximum and three gridlines. */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}

export const Legend: React.FC<{ items: { name: string; color: string; line?: boolean }[] }> = ({ items }) => (
  <ul className="inv-viz flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[--text-muted]">
    {items.map((i) => (
      <li key={i.name} className="flex items-center gap-1.5">
        {i.line ? (
          <span aria-hidden className="inline-block w-4 h-[3px] rounded-full" style={{ background: i.color }} />
        ) : (
          <span aria-hidden className="inline-block w-2.5 h-2.5 rounded-[3px]" style={{ background: i.color }} />
        )}
        {i.name}
      </li>
    ))}
  </ul>
);

// ---------------------------------------------------------------------------
// Sparkline (inside a stat tile; the tile states the number)
// ---------------------------------------------------------------------------

export const Sparkline: React.FC<{ values: number[]; color?: string; height?: number; label: string }> = ({ values, color = 'var(--s1)', height = 36, label }) => {
  const [ref, w] = useWidth<HTMLDivElement>();
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const n = values.length;
  const pts =
    w && n > 1
      ? values.map((v, i) => [(i / (n - 1)) * (w - 4) + 2, height - 3 - ((v - min) / (max - min || 1)) * (height - 8)] as const)
      : [];
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  return (
    <div ref={ref} className="w-full" style={{ height }} role="img" aria-label={label}>
      {pts.length > 1 && (
        <svg width={w} height={height} className="block overflow-visible">
          <path d={`${d}L${pts[pts.length - 1][0]},${height}L${pts[0][0]},${height}Z`} fill={color} opacity={0.1} />
          <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={3} fill={color} stroke="var(--bg-surface)" strokeWidth={2} />
        </svg>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Stacked bars over time, with an optional line on the same scale
// ---------------------------------------------------------------------------

export interface BarSeries {
  name: string;
  color: string;
  values: number[];
}

export const StackedBars: React.FC<{
  labels: string[];
  stacks: BarSeries[];
  line?: BarSeries;
  format: (n: number) => string;
  height?: number;
  title: string;
}> = ({ labels, stacks, line, format, height = 260, title }) => {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 56;
  const padB = 26;
  const padT = 10;
  const n = labels.length;
  const totals = labels.map((_, i) => stacks.reduce((s, x) => s + (x.values[i] || 0), 0));
  const max = niceMax(Math.max(...totals, ...(line?.values || [0]), 0));
  const plotW = Math.max(0, w - padL - 8);
  const plotH = height - padB - padT;
  const slot = n ? plotW / n : 0;
  const barW = Math.max(2, Math.min(36, slot * 0.62));
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 64))));

  return (
    <div ref={ref} className="inv-viz relative w-full select-none" style={{ height }} onMouseLeave={() => setHover(null)}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={title}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={padL} x2={w - 4} y1={y(max * f)} y2={y(max * f)} stroke="var(--grid)" strokeWidth={1} />
              <text x={padL - 8} y={y(max * f) + 4} textAnchor="end" fontSize={11} fill="var(--axis)">
                {format(max * f)}
              </text>
            </g>
          ))}
          {labels.map((lab, i) => {
            const cx = padL + slot * i + slot / 2;
            let acc = 0;
            const segs = stacks.map((s, k) => {
              const v = s.values[i] || 0;
              const y0 = y(acc);
              acc += v;
              const y1 = y(acc);
              return { k, v, y0, y1, color: s.color };
            }).filter((s) => s.v > 0);
            return (
              <g key={lab + i}>
                {hover === i && <rect x={padL + slot * i} y={padT} width={slot} height={plotH} fill="var(--grid)" opacity={0.6} />}
                {segs.map((s, idx) => {
                  const top = idx === segs.length - 1;
                  const h = Math.max(0, s.y0 - s.y1 - (idx > 0 ? 2 : 0));
                  const r = top ? Math.min(4, barW / 2, h) : 0;
                  const x0 = cx - barW / 2;
                  const yTop = s.y1;
                  const yBot = yTop + h;
                  const d = `M${x0},${yBot}V${yTop + r}Q${x0},${yTop} ${x0 + r},${yTop}H${x0 + barW - r}Q${x0 + barW},${yTop} ${x0 + barW},${yTop + r}V${yBot}Z`;
                  return <path key={s.k} d={d} fill={s.color} />;
                })}
                {i % every === 0 && (
                  <text x={cx} y={height - 8} textAnchor="middle" fontSize={11} fill="var(--axis)">
                    {lab}
                  </text>
                )}
              </g>
            );
          })}
          {line && line.values.some((v) => v > 0) && (
            <>
              <path
                d={line.values.map((v, i) => `${i ? 'L' : 'M'}${(padL + slot * i + slot / 2).toFixed(1)},${y(v).toFixed(1)}`).join('')}
                fill="none"
                stroke={line.color}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              {line.values.map((v, i) =>
                v > 0 ? <circle key={i} cx={padL + slot * i + slot / 2} cy={y(v)} r={4} fill={line.color} stroke="var(--bg-surface)" strokeWidth={2} /> : null
              )}
            </>
          )}
          {/* Hit targets: the whole column, wider than the bar. */}
          {labels.map((lab, i) => (
            <rect
              key={`hit${i}`}
              x={padL + slot * i}
              y={padT}
              width={slot}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onTouchStart={() => setHover(i)}
            />
          ))}
        </svg>
      )}
      {hover !== null && w > 0 && (
        <div className="tip" style={{ left: Math.min(Math.max(padL + slot * hover + slot / 2 - 80, 0), w - 170), top: 4 }}>
          <p className="font-bold text-heading mb-1">{labels[hover]}</p>
          {stacks.map((s) => (
            <p key={s.name} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-[2px]" style={{ background: s.color }} />
                {s.name}
              </span>
              <span className="font-semibold tabular-nums">{format(s.values[hover] || 0)}</span>
            </p>
          ))}
          {stacks.length > 1 && (
            <p className="flex justify-between gap-3 border-t border-line mt-1 pt-1 font-bold">
              <span>Total</span>
              <span className="tabular-nums">{format(totals[hover])}</span>
            </p>
          )}
          {line && (
            <p className="flex items-center justify-between gap-3 mt-1">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-[3px] rounded-full" style={{ background: line.color }} />
                {line.name}
              </span>
              <span className="font-semibold tabular-nums">{format(line.values[hover] || 0)}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Lines over time (crosshair + tooltip)
// ---------------------------------------------------------------------------

export const LineChart: React.FC<{
  labels: string[];
  lines: BarSeries[];
  format: (n: number) => string;
  height?: number;
  title: string;
}> = ({ labels, lines, format, height = 240, title }) => {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 48;
  const padB = 26;
  const padT = 10;
  const n = labels.length;
  const max = niceMax(Math.max(0, ...lines.flatMap((l) => l.values)));
  const plotW = Math.max(0, w - padL - 10);
  const plotH = height - padB - padT;
  const x = (i: number) => padL + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 64))));

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const r = (e.target as SVGRectElement).getBoundingClientRect();
    const rel = (e.clientX - r.left) / Math.max(1, r.width);
    setHover(Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1)))));
  };

  return (
    <div ref={ref} className="inv-viz relative w-full select-none" style={{ height }} onMouseLeave={() => setHover(null)}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={title}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={padL} x2={w - 4} y1={y(max * f)} y2={y(max * f)} stroke="var(--grid)" />
              <text x={padL - 8} y={y(max * f) + 4} textAnchor="end" fontSize={11} fill="var(--axis)">
                {format(max * f)}
              </text>
            </g>
          ))}
          {labels.map((lab, i) =>
            i % every === 0 ? (
              <text key={lab + i} x={x(i)} y={height - 8} textAnchor="middle" fontSize={11} fill="var(--axis)">
                {lab}
              </text>
            ) : null
          )}
          {lines.map((l, k) => {
            const d = l.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
            return (
              <g key={l.name}>
                {k === 0 && <path d={`${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={l.color} opacity={0.08} />}
                <path d={d} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              </g>
            );
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + plotH} stroke="var(--axis)" strokeDasharray="3 3" opacity={0.6} />
              {lines.map((l) => (
                <circle key={l.name} cx={x(hover)} cy={y(l.values[hover] || 0)} r={4} fill={l.color} stroke="var(--bg-surface)" strokeWidth={2} />
              ))}
            </g>
          )}
          <rect x={padL} y={padT} width={plotW} height={plotH} fill="transparent" onMouseMove={onMove} onTouchStart={() => setHover(n - 1)} />
        </svg>
      )}
      {hover !== null && w > 0 && (
        <div className="tip" style={{ left: Math.min(Math.max(x(hover) - 80, 0), w - 170), top: 4 }}>
          <p className="font-bold text-heading mb-1">{labels[hover]}</p>
          {lines.map((l) => (
            <p key={l.name} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-[3px] rounded-full" style={{ background: l.color }} />
                {l.name}
              </span>
              <span className="font-semibold tabular-nums">{format(l.values[hover] || 0)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ranked horizontal bars (one hue — the bars are one measure)
// ---------------------------------------------------------------------------

export const BarList: React.FC<{
  items: { name: string; value: number | null; note?: string }[];
  format: (n: number | null) => string;
  color?: string;
  empty?: string;
  max?: number;
}> = ({ items, format, color = 'var(--s1)', empty = 'Nothing yet.', max }) => {
  if (!items.length) return <p className="text-sm text-[--text-muted] py-4">{empty}</p>;
  const top = max ?? Math.max(1, ...items.map((i) => i.value || 0));
  return (
    <ul className="inv-viz space-y-2.5">
      {items.map((i) => (
        <li key={i.name} title={`${i.name}: ${format(i.value)}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold text-heading truncate">{i.name}</span>
            <span className="tabular-nums font-bold text-heading shrink-0">
              {format(i.value)}
              {i.note && <span className="ml-1.5 text-xs font-semibold text-[--text-muted]">{i.note}</span>}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-[var(--grid)] overflow-hidden" style={{ ['--grid' as any]: 'rgba(120,110,95,.12)' }}>
            <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(1.5, ((i.value || 0) / top) * 100)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
};

// ---------------------------------------------------------------------------
// Deal funnel
// ---------------------------------------------------------------------------

export const Funnel: React.FC<{ steps: { label: string; count: number; value: string }[] }> = ({ steps }) => {
  const top = Math.max(1, ...steps.map((s) => s.count));
  return (
    <ol className="inv-viz space-y-1.5">
      {steps.map((s, i) => {
        const conv = i > 0 && steps[i - 1].count > 0 ? Math.round((s.count / steps[i - 1].count) * 100) : null;
        return (
          <li key={s.label} className="grid grid-cols-[88px_1fr_auto] items-center gap-3" title={`${s.label}: ${s.count} deals, ${s.value}`}>
            <span className="text-xs font-bold text-[--text-muted] uppercase tracking-wide">{s.label}</span>
            <div className="h-7 rounded-lg bg-[rgba(120,110,95,.08)] overflow-hidden">
              <div
                className="h-full rounded-lg flex items-center justify-end pr-2 text-xs font-bold text-white transition-[width] duration-700"
                style={{ width: `${Math.max(s.count ? 6 : 0, (s.count / top) * 100)}%`, background: 'var(--s1)' }}
              >
                {s.count > 0 ? s.count : ''}
              </div>
            </div>
            <span className="text-xs tabular-nums text-[--text-muted] w-[92px] text-right">
              {s.value}
              {conv !== null && <span className="block text-[10px]">{conv}% from prev.</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
};
