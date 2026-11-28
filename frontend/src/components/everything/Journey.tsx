import React from 'react';
import { Check } from 'lucide-react';
import type { Feature, JourneyStage } from '@/lib/atlas/types';
import { featureIcon } from './icons';

/** Year 1 → offer letter. Vertical on phones, five columns on wide screens. */
export const Journey: React.FC<{ stages: JourneyStage[]; features: Feature[]; onOpen: (f: Feature) => void }> = ({
  stages,
  features,
  onOpen,
}) => {
  const byId = new Map(features.map((f) => [f.id, f]));
  return (
    <ol className="relative grid grid-cols-1 gap-4 lg:grid-cols-5 lg:gap-3">
      {/* The rail behind the stage dots (desktop) */}
      <span aria-hidden className="absolute left-[18px] top-0 h-full w-px bg-line lg:left-0 lg:top-[18px] lg:h-px lg:w-full" />
      {stages.map((s, i) => (
        <li key={s.id} className="relative pl-12 lg:pl-0 lg:pt-12">
          <span
            aria-hidden
            className="absolute left-0 top-0 flex h-9 w-9 items-center justify-center rounded-full border-4 border-paper bg-[var(--brand-ink)] font-mono text-caption text-white"
          >
            {i + 1}
          </span>
          <div className="h-full rounded-3xl border border-line bg-card p-5 shadow-edge-neutral">
            <p className="text-eyebrow uppercase text-link">{s.label}</p>
            <h3 className="mt-1 text-h2 text-heading">{s.goal}</h3>
            <ul className="mt-3 space-y-2">
              {s.doThis.map((d) => (
                <li key={d} className="flex gap-2 text-body-md text-body">
                  <Check size={16} aria-hidden className="mt-[3px] flex-none text-track" />
                  {d}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {s.featureIds.map((id) => {
                const f = byId.get(id);
                if (!f) return null;
                const Icon = featureIcon(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onOpen(f)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-surface-hover px-2.5 py-1 text-left text-caption text-heading transition hover:bg-signal-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <Icon size={13} aria-hidden /> {f.name}
                  </button>
                );
              })}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
};

export default Journey;
