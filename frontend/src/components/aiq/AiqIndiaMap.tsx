import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { aiqStateBoard } from '@/lib/aiqApi';
import type { IndiaStateShape } from '@/components/aiq/indiaMapData';

/**
 * AIQ India map: every state and UT in its real shape, shaded by registrations.
 * Shapes come from indiaMapData.ts (scripts/build-aiq-india-map.mjs), loaded only when the
 * section scrolls near, so the landing page does not pay for them up front.
 */

type Row = { state: string; registrations: number };
type MapData = { width: number; height: number; shapes: IndiaStateShape[] };

const EMPTY = '#DFE6F1';
const LOW = [0xd3, 0xdd, 0xff];
const HIGH = [0x1c, 0x3a, 0xd6];
/** States this small get a dot on top so they can be seen and tapped. */
const DOT_BELOW = 150;

function shade(n: number, max: number): string {
  if (!n) return EMPTY;
  // Square-root scale so one big state does not wash out the rest.
  const t = Math.sqrt(n / Math.max(1, max));
  const c = LOW.map((lo, i) => Math.round(lo + (HIGH[i] - lo) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function useNearViewport<T extends Element>(): [React.RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setNear(true); }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return [ref, near];
}

const fmt = (n: number) => n.toLocaleString('en-IN');

export const IndiaMap: React.FC = () => {
  const reduce = useReducedMotion();
  const [wrapRef, near] = useNearViewport<HTMLDivElement>();
  const [map, setMap] = useState<MapData | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!near) return;
    let live = true;
    import('@/components/aiq/indiaMapData').then((m) => { if (live) setMap({ ...m.INDIA_MAP_SIZE, shapes: m.INDIA_STATE_SHAPES }); });
    aiqStateBoard().then((b) => live && setRows(b.rows)).catch(() => live && setRows([]));
    return () => { live = false; };
  }, [near]);

  const ranked = useMemo(
    () => (rows || []).filter((r) => r.state !== 'Outside India' && r.registrations > 0).sort((a, b) => b.registrations - a.registrations),
    [rows]
  );
  const counts = useMemo(() => new Map(ranked.map((r) => [r.state, r.registrations])), [ranked]);
  const rankOf = useMemo(() => new Map(ranked.map((r, i) => [r.state, i + 1])), [ranked]);
  const max = ranked[0]?.registrations || 1;
  const total = (rows || []).reduce((n, r) => n + r.registrations, 0);
  const leader = ranked[0]?.state;
  const shapeOf = useMemo(() => new Map((map?.shapes || []).map((s) => [s.name, s])), [map]);
  const names = useMemo(() => (map?.shapes || []).map((s) => s.name).sort(), [map]);

  const act = active ? shapeOf.get(active) : null;
  const actCount = active ? counts.get(active) || 0 : 0;
  const actRank = active ? rankOf.get(active) : undefined;
  const lead = leader ? shapeOf.get(leader) : null;

  return (
    <div ref={wrapRef} className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
      <div className={`${aiqCard} relative overflow-hidden p-3 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-2">
          <p className={aiqEyebrow}>Live registrations</p>
          <label className="flex items-center gap-2 text-sm text-[#40566D]">
            <select
              value={active || ''}
              onChange={(e) => setActive(e.target.value || null)}
              className="max-w-[12rem] rounded-[8px] border border-[#D7DEE8] bg-white px-3 py-2 text-sm text-[#021C29] focus:border-[#305EFF] focus:outline-none focus:ring-2 focus:ring-[#305EFF]/25"
              aria-label="Find your state"
            >
              <option value="">Find your state</option>
              {names.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>

        <div className="relative mx-auto w-full max-w-[560px]">
          {map ? (
            <motion.svg
              viewBox={`0 0 ${map.width} ${map.height}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label={`Map of India shaded by AIQ registrations. ${ranked.length} states and union territories have joined so far.`}
              initial={reduce ? false : { opacity: 0, scale: 0.97 }}
              whileInView={reduce ? undefined : { opacity: 1, scale: 1 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              onMouseLeave={() => setActive(null)}
            >
              <defs>
                <filter id="aiq-map-lift" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#021C29" floodOpacity="0.28" />
                </filter>
              </defs>
              {map.shapes.map((s) => {
                const n = counts.get(s.name) || 0;
                return (
                  <path
                    key={s.name}
                    d={s.d}
                    fill={shade(n, max)}
                    fillRule="evenodd"
                    stroke="#FFFFFF"
                    strokeWidth={0.8}
                    strokeLinejoin="round"
                    style={{ cursor: 'pointer', transition: 'fill 600ms ease' }}
                    onMouseEnter={() => setActive(s.name)}
                    onClick={() => setActive(s.name)}
                  >
                    <title>{`${s.name}: ${fmt(n)} registered`}</title>
                  </path>
                );
              })}
              {/* Small states and UTs: a dot so they can be seen and tapped. */}
              {map.shapes.filter((s) => s.area < DOT_BELOW).map((s) => {
                const n = counts.get(s.name) || 0;
                return (
                  <circle
                    key={`dot-${s.name}`}
                    cx={s.x}
                    cy={s.y}
                    r={5}
                    fill={n ? shade(n, max) : '#C3CEDF'}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setActive(s.name)}
                    onClick={() => setActive(s.name)}
                  >
                    <title>{`${s.name}: ${fmt(n)} registered`}</title>
                  </circle>
                );
              })}
              {/* The leading state pulses. */}
              {lead && !reduce ? (
                <circle cx={lead.x} cy={lead.y} r={6} fill="none" stroke="#FFD166" strokeWidth={2.5} pointerEvents="none">
                  <animate attributeName="r" values="6;22" dur="2.2s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="1;0" dur="2.2s" repeatCount="indefinite" />
                </circle>
              ) : null}
              {lead ? <circle cx={lead.x} cy={lead.y} r={5} fill="#FFD166" stroke="#021C29" strokeWidth={1.5} pointerEvents="none" /> : null}
              {/* Selected state: drawn again on top, lifted. */}
              {act ? (
                <path d={act.d} fill={shade(actCount, max)} fillRule="evenodd" stroke="#021C29" strokeWidth={1.6} strokeLinejoin="round" filter="url(#aiq-map-lift)" pointerEvents="none" />
              ) : null}
            </motion.svg>
          ) : (
            <div className="aspect-[600/682] w-full animate-pulse rounded-[16px] bg-[#F1F5F9]" aria-hidden />
          )}

          {act && map ? (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+14px)] whitespace-nowrap rounded-[10px] bg-[#021C29] px-3 py-2 text-white shadow-lg"
              style={{ left: `${(act.x / map.width) * 100}%`, top: `${(act.y / map.height) * 100}%` }}
            >
              <p className="text-sm font-semibold">{act.name}</p>
              <p className="text-xs text-white/75">
                {actCount ? `${fmt(actCount)} registered${actRank ? ` · #${actRank} in India` : ''}` : 'No one yet. Be the first!'}
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex items-center justify-between gap-4 px-1 text-xs text-[#5B6B7F]">
          <div className="flex items-center gap-2">
            <span>0</span>
            <span className="h-2 w-28 rounded-full sm:w-40" style={{ background: `linear-gradient(90deg, ${EMPTY}, rgb(${LOW.join(',')}), rgb(${HIGH.join(',')}))` }} aria-hidden />
            <span>{fmt(max)}</span>
          </div>
          <p aria-live="polite" className="text-right">{active ? '' : 'Tap a state'}</p>
        </div>
      </div>

      <div className="flex flex-col">
        <p className="font-display text-6xl tracking-[-0.04em] tabular-nums sm:text-7xl">{rows === null ? '—' : fmt(total)}</p>
        <p className="mt-1 text-[#5B6B7F]">
          students registered from {ranked.length} {ranked.length === 1 ? 'state or UT' : 'states and UTs'}
        </p>

        {ranked.length ? (
          <ol className="mt-6 space-y-3">
            {ranked.slice(0, 6).map((s, i) => (
              <li key={s.state}>
                <button
                  type="button"
                  onClick={() => setActive(s.state)}
                  onMouseEnter={() => setActive(s.state)}
                  className={`group w-full rounded-[12px] px-3 py-2 text-left transition ${active === s.state ? 'bg-[#E8F0FB]' : 'hover:bg-[#F7F9FC]'}`}
                >
                  <span className="flex items-center gap-3">
                    <span className={`w-6 font-display text-lg ${i === 0 ? 'text-[#B7791F]' : i < 3 ? 'text-[#305EFF]' : 'text-[#5B6B7F]'}`}>{i + 1}</span>
                    <span className="flex-1 font-medium">{s.state}</span>
                    <span className="tabular-nums text-[#40566D]">{fmt(s.registrations)}</span>
                  </span>
                  <span className="ml-9 mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#EEF2F9]">
                    <motion.span
                      className="block h-full rounded-full"
                      style={{ background: i === 0 ? '#FFD166' : '#305EFF' }}
                      initial={reduce ? false : { width: 0 }}
                      whileInView={{ width: `${Math.max(4, (s.registrations / max) * 100)}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.8, delay: 0.08 * i, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-6 text-[#40566D]">{rows === null ? 'Loading…' : 'Be the first from your state.'}</p>
        )}

        <div className="mt-6 rounded-[16px] bg-[#305EFF] p-5 text-white">
          <p className="font-display text-2xl tracking-[-0.03em]">Is your state on top?</p>
          <p className="mt-1 text-sm text-white/85">Every friend you bring in pulls your state up the map. Share your link from your dashboard.</p>
        </div>
      </div>
    </div>
  );
};
