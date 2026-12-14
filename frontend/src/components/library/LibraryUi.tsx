// ============================================================================
// Course Library UI primitives (COURSE_LIBRARY_PLAN.md §2-§3).
//
// Category tiles, author avatars/bylines/cards and breadcrumbs, shared by the
// catalogue, the category and subject pages, the author pages and the course
// page, so a category or an author looks the same everywhere.
// ============================================================================

import React from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Brain,
  BrainCircuit,
  Briefcase,
  ChevronRight,
  Code2,
  Dna,
  GraduationCap,
  Sun,
  Wrench,
  BadgeCheck,
  type LucideIcon,
} from 'lucide-react';
import { apiAssetUrl } from '@/lib/api';
import type { AuthorChip, AuthorProfile, CategoryNode } from '@/types/library';

const ICONS: Record<string, LucideIcon> = {
  GraduationCap,
  BrainCircuit,
  Code2,
  Wrench,
  Dna,
  Brain,
  Briefcase,
  Sun,
  BookOpen,
};

export const LibraryIcon: React.FC<{ name?: string | null; size?: number; className?: string }> = ({ name, size = 20, className }) => {
  const Icon = (name && ICONS[name]) || BookOpen;
  return <Icon size={size} aria-hidden className={className} />;
};

// Titles are not part of a name: "Dr. Mahesh Kadam" is MK, not DM.
const NAME_TITLES = /^(dr|prof|mr|mrs|ms|shri|smt|er|adv)\.?$/i;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((p) => p && !NAME_TITLES.test(p))
    // First and last name: "Venkateshwara Rao Mannem" is VM.
    .filter((p, i, all) => i === 0 || i === all.length - 1)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

/** A round portrait with its focal point, or initials when there is no photo. */
export const AuthorAvatar: React.FC<{
  author: Pick<AuthorChip, 'name' | 'photo_url' | 'photo_focus'>;
  size?: number;
  className?: string;
  /** `square` is the author profile page's large portrait. */
  shape?: 'circle' | 'square';
  /** Load early: the profile portrait is the first thing on its page. */
  eager?: boolean;
}> = ({ author, size = 40, className = '', shape = 'circle', eager = false }) => {
  const round = shape === 'square' ? 'rounded-[20px]' : 'rounded-full';
  const src = author.photo_url ? apiAssetUrl(author.photo_url) : '';
  const style: React.CSSProperties = { width: size, height: size };
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small portrait, any host
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className={`shrink-0 ${round} object-cover ring-2 ring-[var(--bg-surface)] ${className}`}
        style={{ ...style, objectPosition: author.photo_focus ? `${author.photo_focus.x}% ${author.photo_focus.y}%` : 'center' }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center ${round} bg-signal-soft font-bold text-link ring-2 ring-[var(--bg-surface)] ${className}`}
      style={{ ...style, fontSize: Math.max(11, Math.round(size * 0.38)) }}
    >
      {initials(author.name)}
    </span>
  );
};

/**
 * "By Name, Title" — the byline on cards and the course hero. Plain text on a
 * card (the whole card is already a link); links to author pages elsewhere.
 */
export const AuthorByline: React.FC<{
  authors: AuthorChip[];
  linked?: boolean;
  size?: 'sm' | 'md';
  prefix?: string;
  className?: string;
  tone?: 'default' | 'onDark';
}> = ({ authors, linked = false, size = 'sm', prefix = 'By', className = '', tone = 'default' }) => {
  if (!authors.length) return null;
  const av = size === 'md' ? 40 : 24;
  const muted = tone === 'onDark' ? 'text-white/75' : 'text-muted';
  const strong = tone === 'onDark' ? 'text-white' : 'text-heading';
  // On small bylines (cards) several names never fit: name the first author
  // and count the rest, with one photo, instead of clipping initials.
  const compact = size === 'sm' && authors.length > 1;
  const shown = compact ? authors.slice(0, 1) : authors;
  return (
    <div className={`flex min-w-0 items-center gap-2.5 ${className}`}>
      <span className="flex -space-x-2">
        {(compact ? shown : authors.slice(0, 3)).map((a) => (
          <AuthorAvatar key={a.id} author={a} size={av} />
        ))}
      </span>
      <p className={`min-w-0 ${size === 'md' ? 'text-base leading-snug' : 'truncate text-sm'} ${muted}`}>
        {prefix}{' '}
        {shown.map((a, i) => (
          <React.Fragment key={a.id}>
            {i > 0 && (i === shown.length - 1 ? ' and ' : ', ')}
            {linked ? (
              <Link href={`/authors/${a.slug}`} className={`relative z-10 font-bold ${strong} hover:underline`}>
                {a.name}
              </Link>
            ) : (
              <span className={`font-bold ${strong}`}>{a.name}</span>
            )}
          </React.Fragment>
        ))}
        {compact ? <span className={muted}> and {authors.length - 1} more</span> : null}
        {authors.length === 1 && authors[0].title ? <span className={muted}>, {authors[0].title}</span> : null}
      </p>
    </div>
  );
};

/** A large category tile for the library grid. */
export const CategoryTile: React.FC<{ category: CategoryNode; href?: string }> = ({ category, href }) => (
  <Link
    href={href || `/learn/${category.slug}`}
    className="group relative flex min-h-[176px] flex-col overflow-hidden rounded-card border border-line bg-card p-5 shadow-edge-neutral transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-pop)] focus-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    style={{ borderTopColor: category.accent, borderTopWidth: 4 }}
  >
    <span
      aria-hidden
      className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-[0.10] transition-transform duration-300 group-hover:scale-110"
      style={{ background: category.accent }}
    />
    <span
      className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-white"
      style={{ background: category.accent }}
    >
      <LibraryIcon name={category.icon} size={22} />
    </span>
    <h3 className="mt-4 font-display text-xl font-bold leading-snug text-heading group-hover:text-link">{category.name}</h3>
    <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-body">{category.tagline}</p>
    <p className="mt-auto pt-4 text-sm font-semibold text-muted">
      {category.course_count} {category.course_count === 1 ? 'course' : 'courses'}
      {category.subjects.length > 0 && <> · {category.subjects.length} {category.subjects.length === 1 ? 'subject' : 'subjects'}</>}
    </p>
  </Link>
);

/** An author card for rails and the authors directory. */
export const AuthorCard: React.FC<{ author: AuthorProfile; compact?: boolean }> = ({ author, compact }) => (
  <Link
    href={`/authors/${author.slug}`}
    className={`group flex h-full flex-col rounded-card border border-line bg-card p-5 shadow-edge-neutral transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-pop)] focus-ring motion-reduce:hover:translate-y-0 ${compact ? 'w-[260px] flex-none snap-start' : ''}`}
  >
    <div className="flex items-center gap-3.5">
      <AuthorAvatar author={author} size={56} />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-1 font-display text-lg font-bold leading-snug text-heading group-hover:text-link">
          {author.name}
          <BadgeCheck size={16} className="shrink-0 text-link" aria-label="Verified author" />
        </p>
        {author.title && <p className="line-clamp-2 text-[15px] text-muted">{author.title}</p>}
      </div>
    </div>
    {author.short_bio && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-body">{author.short_bio}</p>}
    <p className="mt-auto pt-4 text-sm font-semibold text-muted">
      {author.stats.courses} {author.stats.courses === 1 ? 'course' : 'courses'}
      {author.stats.learners >= 50 && <> · {author.stats.learners.toLocaleString('en-IN')} learners</>}
    </p>
  </Link>
);

/** Library breadcrumb: Courses › Category › Subject › here. */
export const LibraryBreadcrumbs: React.FC<{ items: { label: string; href?: string }[]; tone?: 'default' | 'onDark' }> = ({ items, tone = 'default' }) => (
  <nav aria-label="Breadcrumb">
    <ol className={`flex flex-wrap items-center gap-1 text-sm ${tone === 'onDark' ? 'text-white/75' : 'text-muted'}`}>
      {items.map((item, i) => (
        <li key={`${item.label}-${i}`} className="flex items-center gap-1">
          {i > 0 && <ChevronRight size={14} aria-hidden className="opacity-60" />}
          {item.href ? (
            <Link href={item.href} className="font-semibold hover:underline">
              {item.label}
            </Link>
          ) : (
            <span aria-current="page" className={`font-semibold ${tone === 'onDark' ? 'text-white' : 'text-heading'}`}>
              {item.label}
            </span>
          )}
        </li>
      ))}
    </ol>
  </nav>
);

/** Section heading with an optional "see all" link. */
export const SectionHeading: React.FC<{ id?: string; kicker?: string; title: string; href?: string; linkLabel?: string; children?: React.ReactNode }> = ({
  id,
  kicker,
  title,
  href,
  linkLabel = 'See all',
  children,
}) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      {kicker && <p className="text-xs font-bold uppercase tracking-widest text-link">{kicker}</p>}
      <h2 id={id} className="mt-1 font-display text-2xl font-bold leading-tight text-heading sm:text-3xl">
        {title}
      </h2>
      {children}
    </div>
    {href && (
      <Link href={href} className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-link hover:underline">
        {linkLabel} <ChevronRight size={15} aria-hidden />
      </Link>
    )}
  </div>
);
