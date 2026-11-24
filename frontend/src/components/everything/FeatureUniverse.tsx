import React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AudienceId, Category, CategoryId, Feature } from '@/lib/atlas/types';
import { AUDIENCE_SHORT, FeatureCard, priceLabel } from './FeatureCard';
import { CATEGORY_ICON } from './icons';

/** Text a feature is found by: name, one-liner, detail, category and audiences. */
function haystack(f: Feature, categories: Category[]): string {
  const cat = categories.find((c) => c.id === f.category)?.label || '';
  return [f.name, f.what, f.detail || '', cat, priceLabel(f.pricing), f.for.map((a) => AUDIENCE_SHORT[a]).join(' '), f.href].join(' ').toLowerCase();
}

/** Every public feature, filterable by group, audience and price, with instant search. */
export const FeatureUniverse: React.FC<{
  categories: Category[];
  features: Feature[];
  audienceIds: AudienceId[];
  query: string;
  onQuery: (q: string) => void;
  onOpen: (f: Feature) => void;
}> = ({ categories, features, audienceIds, query, onQuery, onOpen }) => {
  const [cat, setCat] = React.useState<CategoryId | 'all'>('all');
  const [who, setWho] = React.useState<AudienceId | 'all'>('all');
  const [freeOnly, setFreeOnly] = React.useState(false);
  const [all, setAll] = React.useState(false);

  const index = React.useMemo(() => features.map((f) => ({ f, text: haystack(f, categories) })), [features, categories]);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = index
    .filter(({ f, text }) => {
      if (cat !== 'all' && f.category !== cat) return false;
      if (who !== 'all' && !f.for.includes(who)) return false;
      if (freeOnly && f.pricing.kind !== 'free') return false;
      return words.every((w) => text.includes(w));
    })
    .map(({ f }) => f);

  const filtered = cat !== 'all' || who !== 'all' || freeOnly || words.length > 0;
  // Unfiltered, the grid opens with the first dozen so phones are not a 42-card scroll.
  const PREVIEW = 12;
  const visible = filtered || all ? shown : shown.slice(0, PREVIEW);
  const reset = () => {
    setCat('all');
    setWho('all');
    setFreeOnly(false);
    onQuery('');
  };

  const pill = (on: boolean) =>
    cn(
      'inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-chip transition',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
      on ? 'border-transparent bg-[var(--brand-ink)] text-white' : 'border-line bg-card text-heading hover:border-line-strong',
    );

  return (
    <div>
      <div className="rounded-3xl border border-line bg-card p-3 shadow-edge-neutral sm:p-4">
        <label className="relative block">
          <span className="sr-only">Search every feature</span>
          <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search: mock test, certificate, parent, TPO, free…"
            className="h-12 w-full rounded-2xl border border-line bg-paper pl-11 pr-4 text-body-md text-heading placeholder:text-muted focus:border-line-strong focus:outline-none focus:ring-2 focus:ring-focus"
          />
        </label>

        <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Filter by group">
          <button type="button" className={pill(cat === 'all')} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
            All
          </button>
          {categories.map((c) => {
            const Icon = CATEGORY_ICON[c.id];
            return (
              <button key={c.id} type="button" className={pill(cat === c.id)} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                <Icon size={14} aria-hidden /> {c.label}
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-chip text-muted">
            For
            <select
              value={who}
              onChange={(e) => setWho(e.target.value as AudienceId | 'all')}
              className="h-[38px] rounded-full border border-line bg-card px-3 text-chip text-heading focus:outline-none focus:ring-2 focus:ring-focus"
            >
              <option value="all">Everyone</option>
              {audienceIds.map((a) => (
                <option key={a} value={a}>
                  {AUDIENCE_SHORT[a]}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={pill(freeOnly)} aria-pressed={freeOnly} onClick={() => setFreeOnly((v) => !v)}>
            Free only
          </button>
          <p className="ml-auto text-chip text-muted" aria-live="polite">
            {shown.length} of {features.length}
          </p>
          {filtered && (
            <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-chip font-semibold text-link hover:underline">
              <X size={14} aria-hidden /> Clear
            </button>
          )}
        </div>
      </div>

      {shown.length > 0 ? (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((f) => (
            <FeatureCard key={f.id} feature={f} onOpen={onOpen} />
          ))}
        </div>
      ) : null}
      {shown.length > 0 && visible.length < shown.length && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setAll(true)}
            className="inline-flex min-h-[48px] items-center rounded-full border border-line bg-card px-6 text-label text-heading shadow-edge-neutral transition hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Show all {shown.length} features
          </button>
        </div>
      )}
      {shown.length === 0 && (
        <div className="mt-4 rounded-3xl border border-dashed border-line-strong p-8 text-center">
          <p className="text-h3 text-heading">Nothing matches that yet.</p>
          <p className="mt-1 text-body-md text-muted">Try a shorter word, or clear the filters.</p>
        </div>
      )}
    </div>
  );
};

export default FeatureUniverse;
