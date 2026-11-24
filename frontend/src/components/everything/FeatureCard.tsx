import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Lock } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AudienceId, Feature, FeatureStatus, Pricing } from '@/lib/atlas/types';
import { CATEGORY_TONE, featureIcon } from './icons';

export const AUDIENCE_SHORT: Record<AudienceId, string> = {
  student: 'Students',
  fresher: 'Freshers',
  parent: 'Parents',
  college: 'Colleges',
  teacher: 'Teachers',
  school: 'Schools',
  recruiter: 'Recruiters',
  fellowship: 'Fellowship',
};

export function priceLabel(p: Pricing): string {
  if (p.kind === 'free') return 'Free';
  if (p.kind === 'paid') return `₹${p.fromInr.toLocaleString('en-IN')}`;
  return p.note || '';
}

const STATUS: Record<FeatureStatus, { label: string; cls: string } | null> = {
  live: null,
  login: { label: 'Free account', cls: 'bg-surface-hover text-muted' },
  thin: { label: 'Early', cls: 'bg-surface-hover text-muted' },
  'coming-soon': { label: 'Coming soon', cls: 'bg-highlight text-heading' },
};

/** Portals need an invite or an institution login, not a free student account. */
export const StatusPill: React.FC<{ status: FeatureStatus; category?: Feature['category'] }> = ({ status, category }) => {
  const s = STATUS[status];
  if (!s) return null;
  const label = status === 'login' && category === 'portals' ? 'Sign-in needed' : s.label;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption', s.cls)}>
      {status === 'login' && <Lock size={11} aria-hidden />}
      {label}
    </span>
  );
};

/** One or two words for a card; the full note lives in the drawer. */
export function shortPriceLabel(p: Pricing): string {
  if (p.kind !== 'mixed') return priceLabel(p);
  return /free/i.test(p.note) ? 'Free + paid' : '';
}

export const PricePill: React.FC<{ pricing: Pricing; full?: boolean }> = ({ pricing, full }) => {
  const label = full ? priceLabel(pricing) : shortPriceLabel(pricing);
  if (!label) return null;
  const free = pricing.kind === 'free';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-caption',
        free ? 'bg-success-soft text-track' : 'bg-signal-soft text-heading',
      )}
    >
      {label}
    </span>
  );
};

/** Card used in every grid. `onOpen` shows the drawer; without it the card links straight to the feature. */
export const FeatureCard: React.FC<{
  feature: Feature;
  onOpen?: (f: Feature) => void;
  compact?: boolean;
  className?: string;
}> = ({ feature: f, onOpen, compact, className }) => {
  const Icon = featureIcon(f.id);
  const tone = CATEGORY_TONE[f.category];
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={cn('flex h-11 w-11 flex-none items-center justify-center rounded-2xl', tone.soft, tone.text)}>
          <Icon size={20} aria-hidden />
        </span>
        <ArrowUpRight
          size={18}
          aria-hidden
          className="mt-1 flex-none text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-heading"
        />
      </div>
      <h3 className="mt-4 text-h3 text-heading">{f.name}</h3>
      {!compact && <p className="mt-1.5 line-clamp-3 text-body-md text-body">{f.what}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
        <PricePill pricing={f.pricing} />
        <StatusPill status={f.status} category={f.category} />
      </div>
    </>
  );
  const cls = cn(
    'group flex h-full flex-col rounded-3xl border border-line bg-card p-5 text-left shadow-edge-neutral transition',
    'hover:-translate-y-0.5 hover:border-line-strong hover:shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
    'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
    className,
  );
  if (onOpen) {
    return (
      <button type="button" className={cls} onClick={() => onOpen(f)} aria-haspopup="dialog">
        {body}
      </button>
    );
  }
  return (
    <Link href={f.href} className={cls}>
      {body}
    </Link>
  );
};

export default FeatureCard;
