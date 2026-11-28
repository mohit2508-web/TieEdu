import React from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Award, Clock } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { CompanyEntry, CourseEntry } from '@/lib/atlas/types';

// ---------------------------------------------------------------------------
// Companies — full hubs as big tiles, guides as a compact wall. Names only, no logos.
// ---------------------------------------------------------------------------

export const CompanyWall: React.FC<{ companies: CompanyEntry[] }> = ({ companies }) => {
  const full = companies.filter((c) => c.depth === 'full');
  const guides = companies.filter((c) => c.depth === 'guide');
  return (
    <div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {full.map((c, i) => (
          <Link
            key={c.slug}
            href={`/company/${c.slug}`}
            className={cn(
              'group relative flex min-h-[148px] flex-col justify-between overflow-hidden rounded-3xl border p-5 transition hover:-translate-y-0.5 hover:shadow-raised motion-reduce:hover:translate-y-0',
              i === 0 ? 'border-transparent bg-[var(--brand-ink)] text-white lg:col-span-2 lg:row-span-2 lg:min-h-[308px]' : 'border-line bg-card',
              // 1 big (2×2) + 4 small fill two rows; any hubs after that share the last row.
              i >= 5 && 'lg:col-span-2',
            )}
          >
            <span className={cn('font-mono text-caption uppercase tracking-wider', i === 0 ? 'text-white/60' : 'text-muted')}>Full prep hub</span>
            <div>
              <h3 className={cn('font-display font-extrabold tracking-tight', i === 0 ? 'text-[clamp(28px,3.4vw,44px)] leading-[1.05]' : 'text-h2', i === 0 ? 'text-white' : 'text-heading')}>
                {c.name}
              </h3>
              {c.prep && <p className={cn('mt-1.5 text-body-md', i === 0 ? 'text-white/75' : 'text-body')}>{c.prep}</p>}
              <span className={cn('mt-3 inline-flex items-center gap-1 text-chip font-semibold', i === 0 ? 'text-[rgb(var(--rgb-signal))]' : 'text-link')}>
                Plan · Train · Test · Track <ArrowUpRight size={14} aria-hidden />
              </span>
            </div>
          </Link>
        ))}
      </div>

      <div className="mt-5 rounded-3xl border border-line bg-paper p-5">
        <p className="text-eyebrow uppercase text-muted">Company guides · CTC, rounds, eligibility</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {guides.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/company/${c.slug}`}
                className="inline-flex min-h-[40px] items-center rounded-full border border-line bg-card px-3.5 text-chip text-heading transition hover:border-line-strong hover:bg-surface-hover"
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Courses — tabs by branch.
// ---------------------------------------------------------------------------

const BRANCH_LABEL: Record<CourseEntry['branch'], string> = {
  year1: 'First year',
  cse: 'CSE',
  'ai-ds': 'AI & Data',
  ece: 'ECE',
  eee: 'EEE',
  mech: 'Mechanical',
  civil: 'Civil',
  career: 'Career skills',
};
const BRANCH_ORDER: CourseEntry['branch'][] = ['career', 'cse', 'ai-ds', 'year1', 'ece', 'eee', 'mech', 'civil'];

export const CourseShelf: React.FC<{ courses: CourseEntry[] }> = ({ courses }) => {
  const branches = BRANCH_ORDER.filter((b) => courses.some((c) => c.branch === b));
  const [branch, setBranch] = React.useState<CourseEntry['branch']>(branches[0]);
  const list = courses
    .filter((c) => c.branch === branch)
    .sort((a, b) => (a.priceInr === null ? 0 : 1) - (b.priceInr === null ? 0 : 1) || a.title.localeCompare(b.title));
  return (
    <div>
      <div role="tablist" aria-label="Branch" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {branches.map((b) => {
          const on = b === branch;
          const n = courses.filter((c) => c.branch === b).length;
          return (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setBranch(b)}
              className={cn(
                'inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full border px-4 text-chip transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
                on ? 'border-transparent bg-[var(--brand-ink)] text-white' : 'border-line bg-card text-heading hover:border-line-strong',
              )}
            >
              {BRANCH_LABEL[b]}
              <span className={cn('rounded-full px-1.5 font-mono text-caption', on ? 'bg-white/15' : 'bg-surface-hover text-muted')}>{n}</span>
            </button>
          );
        })}
      </div>

      <ul className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2" role="tabpanel">
        {list.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/courses/${c.slug}`}
              className="group flex items-center gap-4 rounded-2xl border border-line bg-card p-4 transition hover:border-line-strong hover:bg-surface-hover"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-label text-heading">{c.title}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
                  <span className="capitalize">{c.level}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} aria-hidden /> {c.hours} h
                  </span>
                  <span className="inline-flex items-center gap-1 capitalize">
                    <Award size={12} aria-hidden /> {c.certificate} certificate
                  </span>
                </p>
              </div>
              <span
                className={cn(
                  'flex-none rounded-full px-2.5 py-1 text-caption',
                  c.priceInr === null ? 'bg-success-soft text-track' : 'bg-signal-soft text-heading',
                )}
              >
                {c.priceInr === null ? 'Free' : `₹${c.priceInr.toLocaleString('en-IN')}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href={`/courses/branch/${branch}`} className="mt-4 inline-flex items-center gap-1.5 text-body-md font-semibold text-link hover:underline">
        All {BRANCH_LABEL[branch]} courses <ArrowRight size={16} aria-hidden />
      </Link>
    </div>
  );
};
