import React from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Category, CategoryId, Feature } from '@/lib/atlas/types';
import { CATEGORY_ICON, CATEGORY_TONE, featureIcon } from './icons';

const STAGES: CategoryId[] = ['plan', 'train', 'test', 'track'];
const AROUND: CategoryId[] = ['prove', 'placements', 'community', 'portals'];

/**
 * Hero mark: four arcs (Plan → Train → Test → Track) with an amber marker that walks
 * round them. Drawn in white-on-ink so it reads the same in both themes; the walk is
 * CSS-only and stops for reduced-motion visitors.
 */
export const ThreeTRing: React.FC<{ className?: string }> = ({ className }) => {
  const r = 120;
  const c = 2 * Math.PI * r;
  const gap = 14;
  const seg = c / 4 - gap;
  const labels = ['Plan', 'Train', 'Test', 'Track'];
  return (
    <div className={cn('relative aspect-square w-full max-w-[260px] sm:max-w-[340px]', className)}>
      <style>{`
        @keyframes tt-walk { 0%,22% { stroke-dashoffset: 0 } 25%,47% { stroke-dashoffset: -${c / 4} } 50%,72% { stroke-dashoffset: -${c / 2} } 75%,97% { stroke-dashoffset: -${(3 * c) / 4} } 100% { stroke-dashoffset: -${c} } }
        .tt-walk { animation: tt-walk 8s cubic-bezier(.32,.72,0,1) infinite; }
        @media (prefers-reduced-motion: reduce) { .tt-walk { animation: none; } }
      `}</style>
      <svg viewBox="0 0 300 300" className="h-full w-full -rotate-90" aria-hidden="true">
        {labels.map((_, i) => (
          <circle
            key={i}
            cx="150"
            cy="150"
            r={r}
            fill="none"
            stroke="white"
            strokeOpacity={0.18 + i * 0.06}
            strokeWidth="22"
            strokeLinecap="round"
            strokeDasharray={`${seg} ${c - seg}`}
            strokeDashoffset={-(i * c) / 4 - gap / 2}
          />
        ))}
        <circle
          className="tt-walk"
          cx="150"
          cy="150"
          r={r}
          fill="none"
          stroke="rgb(var(--rgb-signal))"
          strokeWidth="22"
          strokeLinecap="round"
          strokeDasharray={`${seg} ${c - seg}`}
          transform={`rotate(${(gap / 2 / c) * 360} 150 150)`}
        />
      </svg>
      {/* Labels sit outside the rotated SVG so the text stays upright. */}
      {labels.map((l, i) => {
        const pos = ['right-[2%] top-[18%]', 'bottom-[18%] right-[2%]', 'bottom-[18%] left-[2%]', 'left-[2%] top-[18%]'][i];
        return (
          <span key={l} className={cn('absolute rounded-full bg-white/10 px-2.5 py-1 font-mono text-caption uppercase tracking-wider text-white/90 backdrop-blur', pos)}>
            {l}
          </span>
        );
      })}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-[56px] font-extrabold leading-none text-white">3T</span>
        <span className="mt-1 max-w-[9rem] text-caption text-white/70">One route from first lesson to offer letter</span>
      </div>
    </div>
  );
};

const FeatureLink: React.FC<{ f: Feature; onOpen: (f: Feature) => void }> = ({ f, onOpen }) => {
  const Icon = featureIcon(f.id);
  return (
    <button
      type="button"
      onClick={() => onOpen(f)}
      className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left text-body-md text-heading transition hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <Icon size={16} aria-hidden className="flex-none text-muted" />
      <span className="min-w-0 flex-1 truncate">{f.name}</span>
    </button>
  );
};

/** Plan → Train → Test → Track with the real features under each, then the four groups around them. */
export const ThreeTEngine: React.FC<{ categories: Category[]; features: Feature[]; onOpen: (f: Feature) => void }> = ({
  categories,
  features,
  onOpen,
}) => {
  const cat = (id: CategoryId) => categories.find((c) => c.id === id)!;
  const of = (id: CategoryId) => features.filter((f) => f.category === id);
  return (
    <div>
      <ol className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {STAGES.map((id, i) => {
          const c = cat(id);
          const Icon = CATEGORY_ICON[id];
          const tone = CATEGORY_TONE[id];
          return (
            <li key={id} className="relative flex flex-col rounded-3xl border border-line bg-card p-5 shadow-edge-neutral">
              <div className="flex items-center justify-between">
                <span className={cn('flex h-11 w-11 items-center justify-center rounded-2xl', tone.soft, tone.text)}>
                  <Icon size={20} aria-hidden />
                </span>
                <span aria-hidden className="font-display text-4xl font-extrabold text-line">0{i + 1}</span>
              </div>
              <h3 className={cn('mt-4 font-display text-2xl font-extrabold', tone.text)}>{c.label}</h3>
              <p className="mt-1 text-body-md text-body">{c.line}</p>
              <div className="mt-4 -mx-2 border-t border-line pt-2">
                {of(id).map((f) => (
                  <FeatureLink key={f.id} f={f} onOpen={onOpen} />
                ))}
              </div>
              {i < STAGES.length - 1 && (
                <span
                  aria-hidden
                  className="absolute -right-[13px] top-9 z-10 hidden h-6 w-6 items-center justify-center rounded-full border border-line bg-paper text-muted xl:flex"
                >
                  <ArrowRight size={13} />
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {AROUND.map((id) => {
          const c = cat(id);
          const Icon = CATEGORY_ICON[id];
          const tone = CATEGORY_TONE[id];
          return (
            <div key={id} className="rounded-3xl border border-line bg-paper p-5">
              <div className="flex items-center gap-2.5">
                <Icon size={18} aria-hidden className={tone.text} />
                <h3 className="text-h3 text-heading">{c.label}</h3>
              </div>
              <p className="mt-1 text-body-md text-muted">{c.line}</p>
              <div className="mt-3 -mx-2">
                {of(id).map((f) => (
                  <FeatureLink key={f.id} f={f} onOpen={onOpen} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
