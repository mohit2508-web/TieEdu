import React from 'react';
import { ArrowRight, X } from 'lucide-react';
import { Sheet } from '@/components/common/Sheet';
import { Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { Feature } from '@/lib/atlas/types';
import { AUDIENCE_SHORT, PricePill, StatusPill } from './FeatureCard';
import { CATEGORY_TONE, featureIcon } from './icons';

/** What / who / how for one feature, with the button that takes you there. */
export const FeatureDrawer: React.FC<{ feature: Feature | null; categoryLabel?: string; onClose: () => void }> = ({
  feature,
  categoryLabel,
  onClose,
}) => {
  const f = feature;
  const Icon = f ? featureIcon(f.id) : null;
  const tone = f ? CATEGORY_TONE[f.category] : null;
  return (
    <Sheet
      open={!!f}
      onClose={onClose}
      title={f?.name || 'Feature'}
      side="bottom"
      zIndex={85}
      header={
        f && Icon && tone ? (
          <div className="flex items-center gap-3 px-5 pb-2 pt-4 sm:px-7 sm:pt-6">
            <span className={cn('flex h-12 w-12 flex-none items-center justify-center rounded-2xl', tone.soft, tone.text)}>
              <Icon size={22} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              {categoryLabel && <p className={cn('text-eyebrow uppercase', tone.text)}>{categoryLabel}</p>}
              <h2 className="text-h1 text-heading">{f.name}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${f.name}`}
              className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-heading"
            >
              <X size={18} aria-hidden />
            </button>
          </div>
        ) : undefined
      }
    >
      {f && (
        <div className="px-5 pb-6 sm:px-7 sm:pb-8">
          <p className="mt-2 text-body-lg text-body">{f.what}</p>
          {f.detail && <p className="mt-3 text-body-md text-muted">{f.detail}</p>}

          <div className="mt-4 flex flex-wrap gap-1.5">
            <PricePill pricing={f.pricing} full />
            <StatusPill status={f.status} category={f.category} />
          </div>

          <h3 className="mt-6 text-eyebrow uppercase text-muted">Who it is for</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {f.for.map((a) => (
              <li key={a} className="rounded-full border border-line px-2.5 py-1 text-chip text-heading">
                {AUDIENCE_SHORT[a]}
              </li>
            ))}
          </ul>

          <h3 className="mt-6 text-eyebrow uppercase text-muted">How to start</h3>
          <ol className="mt-3 space-y-3">
            {f.steps.map((s, i) => (
              <li key={s} className="flex gap-3">
                <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[var(--brand-ink)] font-mono text-caption text-white">
                  {i + 1}
                </span>
                <span className="pt-0.5 text-body-md text-heading">{s}</span>
              </li>
            ))}
          </ol>

          <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:items-center">
            {f.status === 'coming-soon' ? (
              <p className="text-body-md text-muted">This is not open yet. Check back soon.</p>
            ) : (
              <Button href={f.href} icon={ArrowRight} iconEnd size="lg">
                Open {f.name}
              </Button>
            )}
            <span className="font-mono text-caption text-muted">tieedu.in{f.href === '/' ? '' : f.href}</span>
          </div>
        </div>
      )}
    </Sheet>
  );
};

export default FeatureDrawer;
