import React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, FileText } from 'lucide-react';
import { Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { Audience, AudienceId, Download, Feature } from '@/lib/atlas/types';
import { AUDIENCE_SHORT, FeatureCard } from './FeatureCard';
import { AUDIENCE_ICON, featureIcon } from './icons';

/** Big "I am a…" picker plus the panel for the chosen audience. */
export const AudienceView: React.FC<{
  audiences: Audience[];
  features: Feature[];
  downloads: Download[];
  active: AudienceId;
  onPick: (id: AudienceId) => void;
  onOpen: (f: Feature) => void;
}> = ({ audiences, features, downloads, active, onPick, onOpen }) => {
  const reduced = useReducedMotion();
  const byId = React.useMemo(() => new Map(features.map((f) => [f.id, f])), [features]);
  const a = audiences.find((x) => x.id === active) || audiences[0];
  const list = a.featureIds.map((id) => byId.get(id)).filter((f): f is Feature => !!f);
  const top = list.filter((f) => f.highlight).slice(0, 6);
  const topIds = new Set(top.map((f) => f.id));
  const rest = list.filter((f) => !topIds.has(f.id));
  const files = a.downloadIds.map((id) => downloads.find((d) => d.id === id)).filter((d): d is Download => !!d);

  return (
    <div>
      <div role="tablist" aria-label="Who are you?" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {audiences.map((x) => {
          const Icon = AUDIENCE_ICON[x.id];
          const on = x.id === a.id;
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              id={`aud-tab-${x.id}`}
              aria-selected={on}
              aria-controls="aud-panel"
              onClick={() => onPick(x.id)}
              className={cn(
                'flex min-h-[76px] flex-col items-start justify-between gap-2 rounded-2xl border p-3 text-left transition',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
                on
                  ? 'border-transparent bg-[var(--brand-ink)] text-white shadow-raised'
                  : 'border-line bg-card text-heading hover:border-line-strong',
              )}
            >
              <Icon size={20} aria-hidden className={on ? 'text-[rgb(var(--rgb-signal))]' : 'text-muted'} />
              <span className="text-label">{x.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={a.id}
          id="aud-panel"
          role="tabpanel"
          aria-labelledby={`aud-tab-${a.id}`}
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
          className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
        >
          <div className="self-start rounded-[1.75rem] border border-line bg-card p-6 shadow-edge-neutral sm:p-8 lg:sticky lg:top-[calc(var(--header-pin)+4.5rem)]">
            <p className="eyebrow">For {AUDIENCE_SHORT[a.id].toLowerCase()}</p>
            <h3 className="mt-2 font-display text-[clamp(26px,3vw,36px)] font-extrabold leading-[1.08] tracking-tight text-heading">
              {a.title}
            </h3>
            {a.promise && <p className="mt-3 text-body-lg text-body">{a.promise}</p>}

            <h4 className="mt-7 text-eyebrow uppercase text-muted">Your first 3 steps</h4>
            <ol className="mt-3 space-y-3">
              {a.firstSteps.map((s, i) => (
                <li key={s} className="flex gap-3">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[rgb(var(--rgb-signal))] font-mono text-label text-[var(--accent-ink)]">
                    {i + 1}
                  </span>
                  <span className="pt-1 text-body-md text-heading">{s}</span>
                </li>
              ))}
            </ol>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button href={a.portal.href} icon={ArrowRight} iconEnd size="lg">
                {a.portal.label}
              </Button>
            </div>

            {files.length > 0 && (
              <ul className="mt-6 space-y-2 border-t border-line pt-5">
                {files.map((d) => (
                  <li key={d.id}>
                    <a href={d.href} className="inline-flex items-center gap-2 text-body-md font-semibold text-link hover:underline" download>
                      <FileText size={16} aria-hidden /> {d.title} (PDF)
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {top.map((f) => (
                <FeatureCard key={f.id} feature={f} onOpen={onOpen} />
              ))}
            </div>
            {rest.length > 0 && (
              <div className="mt-5 rounded-3xl border border-dashed border-line-strong p-5">
                <p className="text-eyebrow uppercase text-muted">More for you</p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {rest.map((f) => {
                    const Icon = featureIcon(f.id);
                    return (
                      <li key={f.id}>
                        <button
                          type="button"
                          onClick={() => onOpen(f)}
                          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-line bg-card px-3.5 text-chip text-heading transition hover:border-line-strong hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                        >
                          <Icon size={15} aria-hidden className="text-muted" />
                          {f.name}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <p className="mt-4 text-body-md text-muted">
              Not you?{' '}
              <Link href="#universe" className="font-semibold text-link hover:underline">
                See everything TiEEdu does
              </Link>
              .
            </p>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

export default AudienceView;
