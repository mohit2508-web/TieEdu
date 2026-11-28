import React from 'react';
import { AIQ_BANDS, bandOf } from '@/lib/aiqScale';

/**
 * The AIQ Scale as a strip of five bands (AIQ_NEXT_LEVEL_PLAN.md §1.1).
 * With `score`, a marker shows where the student landed and their band is lit.
 */
export const AiqScale: React.FC<{ score?: number; max?: number }> = ({ score, max = 200 }) => {
  const mine = score === undefined ? null : bandOf(score);
  const at = score === undefined ? 0 : Math.min(100, Math.max(0, (score / max) * 100));
  return (
    <div>
      <div className="relative">
        <div className="flex h-3 overflow-hidden rounded-full" aria-hidden="true">
          {AIQ_BANDS.map((b) => (
            <div
              key={b.id}
              style={{ width: `${((b.max - b.min + 1) / (max + 1)) * 100}%`, backgroundColor: b.color, opacity: !mine || mine.id === b.id ? 1 : 0.3 }}
            />
          ))}
        </div>
        {mine && (
          <div className="absolute -top-2 h-7 w-1.5 -translate-x-1/2 rounded-full bg-[#F5F3EE] ring-2 ring-[#0B0D14]" style={{ left: `${at}%` }} aria-hidden="true" />
        )}
      </div>
      <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="The AIQ Scale">
        {AIQ_BANDS.map((b) => {
          const lit = !mine || mine.id === b.id;
          return (
            <li key={b.id} className={`rounded-xl border px-3 py-3 ${mine?.id === b.id ? 'border-2' : 'border-white/10'} ${lit ? '' : 'opacity-50'}`} style={mine?.id === b.id ? { borderColor: b.color } : undefined}>
              <p className="text-xs font-semibold tabular-nums text-[#A3A8B8]">{b.min}–{b.max}</p>
              <p className="mt-1 font-display text-lg font-extrabold" style={{ color: b.color }}>{b.name}</p>
              <p className="mt-1 text-sm text-[#C9CCD6]">{b.line}</p>
              {mine?.id === b.id && <p className="mt-2 text-xs font-bold uppercase tracking-wider text-[#F5F3EE]">You are here</p>}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
