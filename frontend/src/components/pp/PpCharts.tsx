import React from 'react';

/** Small charts of the Ivory & Emerald portal. Plain SVG/HTML, no library. */

/** Semicircle gauge 0–100. */
export const Gauge: React.FC<{ value: number | null; size?: 'md' | 'lg' }> = ({ value, size = 'md' }) => {
  const W = size === 'lg' ? 240 : 200;
  const r = size === 'lg' ? 100 : 84;
  const sw = size === 'lg' ? 20 : 16;
  const cx = W / 2;
  const cy = r + sw / 2 + 4;
  const v = Math.max(0, Math.min(100, value ?? 0));
  const ang = Math.PI * (1 - v / 100);
  const x = cx + r * Math.cos(ang);
  const y = cy - r * Math.sin(ang);
  const arc = (to: [number, number]) => `M${cx - r} ${cy} A${r} ${r} 0 0 1 ${to[0].toFixed(1)} ${to[1].toFixed(1)}`;
  return (
    <div className="relative mt-4" style={{ width: W, height: cy + 2 }}>
      <svg width={W} height={cy + 2} viewBox={`0 0 ${W} ${cy + 2}`} aria-hidden="true">
        <path d={arc([cx + r, cy])} fill="none" stroke="#e7ece8" strokeWidth={sw} strokeLinecap="round" />
        {value !== null && v > 0 && <path d={arc([x, y])} fill="none" stroke="#0e5e45" strokeWidth={sw} strokeLinecap="round" />}
      </svg>
      <div className={`absolute inset-x-0 bottom-0 text-center font-extrabold leading-none ${size === 'lg' ? 'text-[52px]' : 'text-[40px]'}`}>{value ?? '—'}</div>
    </div>
  );
};

/** 0..weeks strip: done = gold, this week = white, later = green. */
export const WeekStrip: React.FC<{ week: number; weeks: number }> = ({ week, weeks }) => (
  <div className="grid gap-[5px]" style={{ gridTemplateColumns: `repeat(${weeks + 1}, minmax(0, 1fr))` }} aria-hidden="true">
    {Array.from({ length: weeks + 1 }, (_, i) => (
      <span key={i} className={`h-2.5 rounded ${i < week ? 'bg-[#d9c36a]' : i === week ? 'bg-white' : 'bg-[#1c7a5c]'}`} />
    ))}
  </div>
);

export const PartBars: React.FC<{ parts: { key: string; label: string; weight: number; value: number | null }[] }> = ({ parts }) => (
  <div className="flex flex-col gap-3 text-[13px]">
    {parts.map((p) => (
      <div key={p.key}>
        <div className="flex justify-between"><span className="text-[#5c6e66]">{p.label} · {p.weight}%</span><b>{p.value ?? '—'}</b></div>
        <div className="mt-1.5 h-[7px] rounded-full bg-[#e7ece8]"><div className={`h-[7px] rounded-full ${p.value !== null && p.value < 60 ? 'bg-[#c9a227]' : 'bg-[#0e5e45]'}`} style={{ width: `${p.value ?? 0}%` }} /></div>
      </div>
    ))}
  </div>
);

/** IST date `k` days ago. */
export const istDay = (k: number) => new Date(Date.now() + 5.5 * 3_600_000 - k * 86_400_000).toISOString().slice(0, 10);

/** Last `count` days as squares, oldest first, 7 a row; today outlined in gold. */
export const PracticeDays: React.FC<{ days: string[]; count: number; dark?: boolean }> = ({ days, count, dark }) => {
  const set = new Set(days);
  const cells = Array.from({ length: count }, (_, i) => istDay(count - 1 - i));
  const on = dark ? 'bg-[#8fc9b0]' : 'bg-[#0e5e45]';
  const off = dark ? 'bg-[#1e5c49]' : 'bg-[#e7ece8]';
  return (
    <div className="mt-4 grid grid-cols-7 gap-1.5" role="img" aria-label={`${cells.filter((d) => set.has(d)).length} practice days in the last ${count}`}>
      {cells.map((d, i) => (
        <span key={d} title={d} className={`aspect-square rounded-lg ${i === count - 1 && !set.has(d) ? 'box-border border-2 border-[#d9c36a]' : set.has(d) ? on : off}`} />
      ))}
    </div>
  );
};
