import React from 'react';
import { Cover } from '@/components/ui';
import Image from 'next/image';
import Link from 'next/link';
import { Check, Lock, PlayCircle, FileText, Clock, Award, Star, Users, Layers, X, Gift } from 'lucide-react';
import type { CourseAccess, CourseCard, CourseLessonView, CourseProgress, CourseStats, LessonCompletionState } from '@/types';
import { apiAssetUrl, isApiAssetUrl } from '@/lib/api';
import { Skeleton, SkeletonText } from '@/components/common/Skeleton';
import { AuthorByline } from '@/components/library/LibraryUi';
import {
  courseCta,
  courseCover,
  formatDuration,
  formatEnrolled,
  formatLessonCount,
  formatLevel,
  formatModuleCount,
  formatRating,
  formatReviewCount,
  type CourseCtaTone,
} from '@/lib/courseFormat';

// Shared learner-facing bits for the course engine. Kept in one place so the
// catalogue, the course page, the lesson player and /my-courses all render
// "locked" and "complete" the same way.

/**
 * Whether the learner may open this lesson right now.
 *
 * The server is the only authority on the gate and tells us directly via
 * `locked` on every lesson, stubbed or not. This must NOT be re-derived from
 * `state.ready`: `ready` answers "has the learner met this lesson's completion
 * requirements", which is false for every lesson they have not started yet.
 * Deriving the gate from it marks the whole rest of the course locked and
 * deadlocks the syllabus after lesson 1.
 *
 * The `ready` check below is only a fallback for a payload that predates the
 * flag, and it deliberately does not consider a completed lesson locked.
 */
export const isLocked = (lesson: CourseLessonView, progress: CourseProgress | null): boolean => {
  if (progress?.completed_lesson_ids?.includes(lesson.id)) return false;
  if (typeof lesson.locked === 'boolean') return lesson.locked;
  return false;
};

export const ProgressBar: React.FC<{ percent: number; label?: string }> = ({ percent, label }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent || 0)));
  return (
    <div>
      {label && (
        <div className="mb-1.5 flex items-center justify-between text-sm font-semibold text-[var(--text-muted)]">
          <span>{label}</span>
          <span className="tabular-nums">{clamped}%</span>
        </div>
      )}
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-hover)]"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-[var(--brand-sky)] transition-[width] duration-500"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};

/** The lesson reader's address for one lesson. */
export const lessonHref = (courseSlug: string, lessonId: string | number) =>
  `/courses/${encodeURIComponent(courseSlug)}/learn/${encodeURIComponent(String(lessonId))}`;

/**
 * One row in the syllabus.
 *
 * A locked lesson still shows its title and duration so the learner can see
 * what is ahead, but it is not a link — the syllabus is public, the content
 * behind it is not.
 */
export const LessonRow: React.FC<{
  lesson: CourseLessonView;
  courseSlug: string;
  locked: boolean;
  isNext?: boolean;
  /** The lesson open in the reader right now. */
  current?: boolean;
}> = ({ lesson, courseSlug, locked, isNext, current }) => {
  const state = lesson.state as LessonCompletionState;
  const done = state?.is_complete;
  const kind = (lesson as { kind?: string }).kind;

  const body = (
    <>
      <span
        className={[
          'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border',
          done
            ? 'border-transparent bg-[var(--color-success)] text-white'
            : locked
              ? 'border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] text-[var(--text-light)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-link',
        ].join(' ')}
      >
        {done ? (
          <Check size={15} strokeWidth={3} />
        ) : locked ? (
          <Lock size={14} />
        ) : kind === 'reading' ? (
          /* The medium, not whether the lesson is assessable. A reading lesson
             that ends in a challenge is still reading; `has_quiz` is what says it
             is assessable, and the syllabus header carries that count. Iconing it
             as a quiz told the learner they were about to be tested when they were
             about to be taught. */
          <FileText size={15} />
        ) : (
          <PlayCircle size={15} />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span
            className={[
              'line-clamp-2 text-[15px] font-semibold leading-snug',
              locked ? 'text-[var(--text-muted)]' : 'text-[var(--ink)]',
            ].join(' ')}
          >
            {lesson.title}
          </span>
          {current ? (
            <span className="shrink-0 rounded-full bg-[var(--brand-ink)] px-2 py-0.5 text-[13px] font-semibold text-white">
              You are here
            </span>
          ) : isNext && !locked && !done ? (
            <span className="shrink-0 rounded-full bg-[var(--brand-sky-soft)] px-2 py-0.5 text-[13px] font-semibold text-link">
              Next
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-[var(--text-muted)]">
          {lesson.duration_minutes > 0 && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Clock size={12} /> {lesson.duration_minutes} min
            </span>
          )}
          {/* One short line; the long server reason repeated under every
              locked lesson made the outline hard to scan. */}
          {locked && !done && <span>Opens after the lesson above</span>}
          {!locked && state && !done && state.quiz_best_percent != null && (
            <span>Best quiz score {state.quiz_best_percent}%</span>
          )}
        </span>
      </span>
    </>
  );

  if (locked) {
    return <div className="flex gap-3 rounded-xl px-3 py-3 opacity-70">{body}</div>;
  }

  return (
    <Link
      href={lessonHref(courseSlug, lesson.id)}
      aria-current={current ? 'page' : undefined}
      className={[
        'group flex gap-3 rounded-xl px-3 py-3 transition-colors',
        current ? 'bg-[var(--brand-sky-soft)]' : 'hover:bg-[var(--bg-surface-hover)]',
      ].join(' ')}
    >
      {body}
    </Link>
  );
};

/**
 * One icon+value pair in a course card's stats row.
 *
 * A separator is drawn between pips via `notFirst`, so the row reads as a
 * single line of facts rather than as five unrelated chips.
 *
 * `value` is nullable and null renders nothing at all. That is deliberate: a
 * course with no ratings must not show an empty star, and a course nobody has
 * enrolled in must not show "0 learners". The component takes the server's
 * numbers and does not have an opinion about them.
 */
export const StatPip: React.FC<{
  icon: React.ReactNode;
  value: string | null | undefined;
  title?: string;
  notFirst?: boolean;
}> = ({ icon, value, title, notFirst }) => {
  if (!value) return null;
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-[var(--text-muted)]"
      title={title}
    >
      {notFirst && (
        <span aria-hidden="true" className="mr-1.5 h-3 w-px bg-[var(--border-subtle)]" />
      )}
      <span aria-hidden="true" className="inline-flex text-[var(--text-light)]">
        {icon}
      </span>
      {value}
    </span>
  );
};

/**
 * A removable chip for one active filter.
 *
 * `children` is the human label resolved from the server's facets, and `onRemove`
 * is what makes it a filter control rather than a static tag. It is a real
 * `<button>`: a pill that only looks clickable is a dead control for anyone
 * navigating by keyboard, and the remove action has to be reachable.
 */
export const Pill: React.FC<{
  children: React.ReactNode;
  onRemove: () => void;
  /** Announced instead of a bare "×", which means nothing out of context. */
  removeLabel?: string;
}> = ({ children, onRemove, removeLabel = 'Remove filter' }) => (
  <button
    type="button"
    onClick={onRemove}
    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-surface-hover)] px-3 py-1 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--border-subtle)]"
  >
    {children}
    <X size={12} aria-hidden="true" />
    <span className="sr-only">{removeLabel}</span>
  </button>
);

/**
 * The one place a CTA tone becomes CSS.
 *
 * The catalogue card and the course hero show the same course in different
 * states, and the two had drifted: the hero hand-rolled its button markup while
 * the card used `courseCta`. Two renderings of one decision is how a learner ends
 * up with a gold "Get this course" on the listing and a plain "Start learning" on
 * the detail page for the same purchase state.
 */
export const ctaToneClasses = (tone: CourseCtaTone): string =>
  [
    'inline-flex items-center justify-center rounded-[var(--radius-sm)] border px-5 py-2.5 text-sm font-bold transition-colors',
    tone === 'primary'
      ? 'border-signal bg-signal text-on-primary hover:bg-signal-hover hover:border-signal-hover'
      : tone === 'gold'
        ? // Amber is money. Dark ink on it: white on amber is 2.2:1.
          'border-money bg-money text-money-ink hover:bg-money-hover hover:border-money-hover'
        : tone === 'muted'
          ? 'border-line bg-surface-hover text-muted'
          : 'border-signal bg-transparent text-link hover:bg-signal-soft',
  ].join(' ');

/** A live CTA button. Presentational only — the click handler is the caller's. */
export const CtaButton: React.FC<{
  tone: CourseCtaTone;
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}> = ({ tone, children, onClick, disabled, className }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`${ctaToneClasses(tone)}${className ? ` ${className}` : ''}`}
  >
    {children}
  </button>
);

const BADGE_STYLES: Record<string, string> = {
  new: 'bg-[var(--brand-mint)] text-white',
  trending: 'bg-[var(--brand-accent)] text-white',
  popular: 'bg-[var(--brand-sky)] text-white',
  in_progress: 'bg-[var(--bg-sky-soft)] text-link',
  gold: 'bg-[var(--brand-accent)] text-white',
};

const BADGE_LABELS: Record<string, string> = {
  new: 'New',
  trending: 'Trending',
  popular: 'Popular',
  in_progress: 'In progress',
  gold: 'Premium',
};

/**
 * A small status pill on a course card.
 *
 * Badges are derived on the server from real dates and real enrolment counts
 * (see backend/src/lib/catalog.ts) — there is no flag an author can set to pin
 * "Popular" onto a course nobody has opened. An unrecognised key renders as its
 * own key rather than throwing, so a server that adds a badge type before the
 * client catches up degrades to a plain word instead of a blank space.
 */
export const CourseBadge: React.FC<{ kind: string; label?: string }> = ({ kind, label }) => {
  const text = label || BADGE_LABELS[kind] || kind;
  return (
    <span
      className={[
        'inline-flex items-center rounded-full px-2.5 py-1 text-chip capitalize font-semibold ',
        BADGE_STYLES[kind] || 'bg-[var(--bg-surface-hover)] text-[var(--text-muted)]',
      ].join(' ')}
    >
      {text}
    </span>
  );
};

/**
 * The course cover.
 *
 * Every seeded course has an empty `thumbnail_url`, and rendering `<img>` for it
 * would give a broken image icon; rendering an empty grey box would read as an
 * unfinished card. So an absent thumbnail falls back to a generated cover
 * (`components/ui/Cover`, UI_REDESIGN_PLAN_V2 §4.6): the subject picks the
 * pattern, the title picks the colour. Deterministic, so the server and the
 * browser paint the same tile, which matters because these cards are
 * server-rendered for SEO.
 */
export const CourseCover: React.FC<{
  slug: string;
  title: string;
  thumbnailUrl?: string;
  /** Category or branch; picks the generated cover's pattern when there is no thumbnail. */
  subject?: string;
  className?: string;
  /**
   * The image is above the fold and should start loading immediately.
   *
   * `loading="lazy"` is right for a cover in a related-courses list several
   * screens down, and wrong for the hero: the browser defers it until the image
   * is near the viewport, which on a phone connection means the one image the
   * visitor is guaranteed to want arrives last. Off by default, so the common
   * case keeps its lazy behaviour and only the hero opts in.
   */
  priority?: boolean;
  /**
   * The width this cover is actually painted at, as a CSS `sizes` value.
   *
   * Required in practice, because it cannot be derived: the call sites are 80/168px
   * fixed thumbnails, a 240px hero track, a 420px aside and a full-width mobile
   * box, and the component only receives a Tailwind class string. `next/image`
   * builds its `srcset` from `sizes`, so guessing costs real bandwidth — too large
   * and a 168px card downloads the biggest file in the srcset, too small and the
   * hero looks soft. The caller is the only place that knows, so it states it.
   *
   * Read the caller's surrounding layout to get this right rather than the
   * container's width. The course hero once claimed 1272px because the grid is
   * `sm:grid-cols-[1fr_240px]` inside a 1600px reader: it is the *second* child,
   * so it gets the 240px track, and every pixel of that arithmetic was wrong.
   *
   * Defaults to the historical 168px box so a new call site degrades to "too
   * small but sharp" rather than "sharp but enormous".
   */
  sizes?: string;
  /**
   * Accessibility text for the cover. Empty (the default) means the image is
   * decorative and a screen reader should skip it; a real alt string is used
   * when the admin filled one in via the cover editor.
   */
  alt?: string;
  /** Focal point (0-100 each) applied as object-position, so crops keep the important part. */
  focus?: { x: number; y: number } | null;
  /** Library category accent for the generated cover's colour. */
  accent?: string;
  /** Small label on the generated cover; defaults to `subject`. */
  tag?: string;
    }> = ({ slug, title, thumbnailUrl, subject, className, priority, sizes = '168px', alt = '', focus, accent, tag }) => {
    const objectPosition = focus ? `${focus.x}% ${focus.y}%` : undefined;
    const [loaded, setLoaded] = React.useState(false);
    const cover = courseCover(slug, title);
    // Uploaded covers are stored as server-relative paths ("/api/..."), and the
    // frontend is a different origin, so they must be resolved before use or the
    // browser requests them against Next.js and gets a 404.
    const src = apiAssetUrl(thumbnailUrl || '');

    if (src) {
    return (
      <div
        className={[
          'relative shrink-0 overflow-hidden bg-[var(--bg-surface-hover)]',
          className || 'aspect-video w-[168px] rounded-xl',
        ].join(' ')}
      >
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{ backgroundImage: `linear-gradient(135deg, ${cover.from}, ${cover.to})` }}
          />
        )}
        {/*
         * `next/image` when the cover is ours, a plain `<img>` when it is not.
         *
         * This is the LCP element on the course page, so it was previously the
         * largest unoptimised image in the product: a full-resolution upload
         * painted into a slot a fraction of its size. It could not be migrated
         * while `images.remotePatterns` was inert; now it can, with one
         * condition attached.
         *
         * `thumbnail_url` is a DB column rather than a typed upload. The admin
         * route that populates it only accepts raster, but nothing in the type or
         * the API forbids an arbitrary URL being written, and the optimizer
         * answers 400 for a host it does not recognise — a broken hero on the
         * page that sells the course. So `isApiAssetUrl` gates it, and anything
         * else falls through to the plain element below. This is a runtime check
         * on purpose: the alternative, trusting the column, is exactly the
         * failure that is invisible until a real customer hits it.
         *
         * `fill` rather than width/height: the wrapper is already `relative` and
         * already sized by `className`, and the intrinsic dimensions are unknown
         * (nothing in the API returns them). `fill` also means the LCP tuning
         * survives — `priority` carries the preload hint and `fetchpriority=high`
         * that the old explicit `fetchPriority` attribute was there for, and the
         * gradient placeholder keeps its `onLoad` transition.
         */}
        {isApiAssetUrl(src) ? (
          <Image
            src={src}
            alt={alt}
            fill
            sizes={sizes}
            priority={priority}
            // Generated covers are SVG: the optimizer does not take SVG, the browser draws it crisp anyway.
            unoptimized={src.endsWith('.svg')}
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(false)}
            className="object-cover"
            style={objectPosition ? { objectPosition } : undefined}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- non-API host, the optimizer would 400, see above
          <img
            src={src}
            alt={alt}
            loading={priority ? 'eager' : 'lazy'}
            /* `fetchpriority` (lowercase: React 18 warns on the camelCase prop) on a plain <img> is what an LCP element needs; a
               lazy-loaded hero also reports a late LCP because the load is not
               started until the browser decides the image is close enough. */
            {...{ fetchpriority: priority ? 'high' : 'auto' }}
            decoding={priority ? 'sync' : 'async'}
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(false)}
            className="relative h-full w-full object-cover"
            style={objectPosition ? { objectPosition } : undefined}
          />
        )}
      </div>
    );
  }

  return (
    <div aria-hidden="true" className={['relative shrink-0 overflow-hidden rounded-xl', className || 'aspect-video w-[168px]'].join(' ')}>
      <Cover bare title={title} subject={subject} tag={tag ?? subject} accent={accent} aspect="" className="absolute inset-0 h-full w-full" />
    </div>
  );
};

/**
 * Generated-cover props from the course's library placement: the category's
 * accent is the colour, category + subject pick the pattern, the subject is
 * the tag, and an uploaded cover keeps its focal point.
 */
export const coverPropsFor = (course: {
  category: string;
  library?: { category: { name: string; accent: string } | null; subject: { name: string } | null; cover_focus: { x: number; y: number } | null } | null;
}) => ({
  subject: [course.library?.category?.name, course.library?.subject?.name].filter(Boolean).join(' ') || course.category,
  accent: course.library?.category?.accent,
  tag: course.library?.subject?.name || course.category,
  focus: course.library?.cover_focus ?? null,
});

/**
 * A course row in the catalogue.
 *
 * The whole row is one `<Link>`, so the CTA is a styled `<span>` and not a
 * nested `<button>` — two interactive elements inside each other is invalid and
 * makes the card unusable by keyboard.
 *
 * Every figure shown comes from the server's `signals`, and the ones that do
 * not exist are omitted rather than replaced: no rating means no star, no
 * enrolments means no learner count. See lib/courseFormat.ts for why there is no
 * fallback value available.
 */
export const CourseRowCard: React.FC<{ course: CourseCard }> = ({ course }) => {
  const cta = courseCta({
    progress: course.progress,
    access: course.access,
    price_inr: course.price_inr,
  });

  const rating = formatRating(course.signals);
  const reviews = formatReviewCount(course.signals);
  const enrolled = formatEnrolled(course.signals?.enrollment_count);
  const duration = formatDuration(course.stats.total_minutes);

  // "In progress" is a state of this learner's, not a property of the course,
  // so it is derived here from the progress the server already returned rather
  // than being asked for as a badge.
  const inProgress = !!course.progress?.enrolled && !course.progress.is_complete;
  const badges = [
    ...(course.badges || []),
    ...(inProgress ? (['in_progress'] as const) : []),
  ];

  return (
    <article className="group relative rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)] transition-all hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-raised)] sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:gap-5">
        <CourseCover
          slug={course.slug}
          title={course.title}
          {...coverPropsFor(course)}
          thumbnailUrl={course.thumbnail_url}
          alt={course.thumbnail_alt || ''}
          className="aspect-video w-36 rounded-[var(--radius-md)] sm:w-[200px]"
          /* Exact: `w-36` is 144px on a phone, `sm:w-[200px]` above it; 16:9 like every cover. */
          sizes="(min-width: 640px) 200px, 144px"
        />

        <div className="min-w-0 flex-1">
          {/* The link is stretched over the whole card so the entire surface is
              clickable, while the heading stays the accessible name. */}
          <Link href={`/courses/${course.slug}`} className="after:absolute after:inset-0">
            <h3 className="line-clamp-2 text-lg font-extrabold leading-snug tracking-tight text-[var(--ink)] group-hover:text-link">
              {course.title}
            </h3>
          </Link>

          <p className="mt-1.5 text-xs font-semibold text-[var(--text-muted)]">
            {formatLevel(course.level)} · {course.library?.subject?.name || course.category}
          </p>

          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--text-body)]">
            {course.subtitle}
          </p>
          {course.library?.authors?.length ? <AuthorByline authors={course.library.authors} className="mt-2.5" /> : null}

          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <StatPip
              notFirst
              icon={<Star size={13} className="text-[var(--brand-accent)]" fill="currentColor" />}
              value={rating ? `${rating}${reviews ? ` (${reviews})` : ''}` : null}
              title={rating ? `Rated ${rating} out of 5 by ${reviews}` : undefined}
            />
            <StatPip
              notFirst={!!rating}
              icon={<Users size={13} />}
              value={enrolled}
            />
            <StatPip notFirst={!!(rating || enrolled)} icon={<Layers size={13} />} value={formatModuleCount(course.stats)} />
            <StatPip notFirst={!!(rating || enrolled)} icon={<FileText size={13} />} value={formatLessonCount(course.stats)} />
            <StatPip notFirst={!!(rating || enrolled)} icon={<Clock size={13} />} value={duration} />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {course.active_offer && (
              <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-xs font-bold text-danger">
                {course.active_offer.badge}
              </span>
            )}
            {course.is_free && <CourseBadge kind="new" label="Free" />}
            {badges.map((b) => (
              <CourseBadge key={b} kind={b} />
            ))}
            {course.certificate_eligible && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
                <Award size={12} /> Certificate
              </span>
            )}
            {(course.perks || []).length > 0 && (
              <span
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]"
                title={(course.perks || []).map((p) => p.label).join(' · ')}
              >
                <Gift size={12} />
                {(course.perks || [])
                  .slice(0, 2)
                  .map((p) => p.label)
                  .join(' · ')}
                {(course.perks || []).length > 2 ? ` · +${(course.perks || []).length - 2} more` : ''}
              </span>
            )}
          </div>

          {course.lock_reason && (
            <p className="mt-3 text-xs italic text-[var(--text-muted)]">{course.lock_reason}</p>
          )}

          {inProgress && (
            <div className="mt-4 max-w-xs">
              <ProgressBar
                percent={course.progress!.percent}
                label={`${course.progress!.completed} of ${course.progress!.total} lessons done`}
              />
            </div>
          )}
        </div>

        <div className="flex items-center sm:pl-2">
          {/* A span, not a button: the stretched link above already owns the
              click, and nesting a real control inside it is invalid HTML. The
              tone comes from the shared mapping so it cannot drift from the
              hero's button for the same course state. */}
          <span aria-hidden="true" className={`${ctaToneClasses(cta.tone)} min-w-[150px]`}>
            {cta.label}
          </span>
        </div>
      </div>
    </article>
  );
};

/**
 * Placeholder rows shown while a page of the catalogue is in flight.
 *
 * Shaped like `CourseRowCard` so the list does not reflow when the real rows
 * arrive, and marked `aria-hidden` because a screen reader should hear "loading"
 * once, not twelve decorative grey boxes.
 */
export const CourseRowSkeleton: React.FC = () => (
  <div
    aria-hidden="true"
    className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6"
  >
    <div className="flex flex-col gap-4 sm:flex-row sm:gap-5">
      <div className="aspect-video w-36 shrink-0 animate-pulse rounded-[var(--radius-md)] bg-[var(--bg-surface-hover)] sm:w-[200px]" />
      <div className="min-w-0 flex-1 space-y-3">
        <div className="h-5 w-3/4 animate-pulse rounded bg-[var(--bg-surface-hover)]" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-[var(--bg-surface-hover)]" />
        <div className="h-3 w-full animate-pulse rounded bg-[var(--bg-surface-hover)]" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-[var(--bg-surface-hover)]" />
      </div>
      <div className="h-11 w-[150px] shrink-0 animate-pulse rounded-[var(--radius-sm)] bg-[var(--bg-surface-hover)]" />
    </div>
  </div>
);

/**
 * Course detail placeholder — Phase 6, MOBILE_APP_UI_PLAN.md §9.
 *
 * This replaces `<p>Loading course…</p>`, which was the whole loading state for
 * the page. A single centred line told a student nothing about the two decisions
 * they are on that page to make — is this course worth the money, and is it long
 * enough to justify it — so the wait was dead time. The skeleton answers both
 * before the data lands: cover first, then title, then the module and lesson
 * count.
 *
 * Two covers, not one, because the real page has two: one beside the copy on
 * desktop and one above it on mobile (both 16:9, the one cover shape). A single responsive
 * skeleton would be square-ish on one breakpoint and wrong on the other, and the
 * correction is a visible jump at exactly the moment the page is meant to feel
 * finished.
 */
export const CourseDetailSkeleton: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    aria-label="Loading this course"
    className="mx-auto w-full max-w-[var(--reader-max)] px-4 pt-10 sm:px-6 min-[1440px]:px-8"
  >
    {/* Desktop: cover beside the copy. */}
    <div className="hidden gap-8 sm:grid sm:grid-cols-[1fr_minmax(0,420px)]">
      <div className="space-y-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-4/5" />
        <SkeletonText lines={3} className="max-w-lg" />
        <div className="flex gap-5 pt-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-16" />
        </div>
      </div>
      <Skeleton className="aspect-video w-full rounded-[var(--radius-lg)]" />
    </div>

    {/* Mobile: cover above the copy. */}
    <div className="sm:hidden">
      <Skeleton className="mb-5 aspect-[16/9] w-full rounded-[var(--radius-lg)]" />
      <Skeleton className="mb-3 h-8 w-4/5" />
      <SkeletonText lines={2} />
    </div>

    <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <Skeleton className="h-8 w-8 flex-none rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-3 w-10 flex-none" />
          </div>
        ))}
      </div>
      <Skeleton className="hidden h-64 w-full rounded-[var(--radius-lg)] lg:block" />
    </div>
  </div>
);


/**
 * Grid card for the catalogue (FEED_COURSES_SKILLS_REDESIGN_PLAN §4): a 16:9
 * cover on top, then a readable title (20px), a 16px summary and a 14px meta
 * row, with the call to action across the bottom. Same data and CTA mapping as
 * CourseRowCard, so a course reads the same wherever it appears.
 */
export const CourseGridCard: React.FC<{ course: CourseCard }> = ({ course }) => {
  const cta = courseCta({ progress: course.progress, access: course.access, price_inr: course.price_inr });
  const rating = formatRating(course.signals);
  const reviews = formatReviewCount(course.signals);
  const duration = formatDuration(course.stats.total_minutes);
  const inProgress = !!course.progress?.enrolled && !course.progress.is_complete;
  const badges = [...(course.badges || []), ...(inProgress ? (['in_progress'] as const) : [])];

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-card shadow-edge-neutral transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-signal/60 hover:shadow-[var(--shadow-pop)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <CourseCover
        slug={course.slug}
        title={course.title}
        {...coverPropsFor(course)}
        thumbnailUrl={course.thumbnail_url}
        alt={course.thumbnail_alt || ''}
        className="aspect-video w-full"
        sizes="(min-width: 1280px) 400px, (min-width: 640px) 50vw, 100vw"
      />
      <div className="flex flex-1 flex-col p-5">
        <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-muted">
          {course.library?.category && (
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: course.library.category.accent }} />
          )}
          <span className="truncate">
            {formatLevel(course.level)} · {course.library?.subject?.name || course.category}
          </span>
        </p>
        <Link href={`/courses/${course.slug}`} className="mt-1 after:absolute after:inset-0">
          <h3 className="line-clamp-2 font-display text-xl font-bold leading-snug text-heading group-hover:text-link">{course.title}</h3>
        </Link>
        <p className="mt-2 line-clamp-2 text-base leading-relaxed text-body">{course.subtitle}</p>
        {course.library?.authors?.length ? <AuthorByline authors={course.library.authors} className="mt-3" /> : null}

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted">
          {rating && (
            <span className="inline-flex items-center gap-1 font-semibold text-heading">
              <Star size={15} className="text-[var(--brand-accent)]" fill="currentColor" aria-hidden /> {rating}
              {reviews && <span className="font-normal text-muted">({reviews})</span>}
            </span>
          )}
          <span className="inline-flex items-center gap-1"><Layers size={15} aria-hidden /> {formatModuleCount(course.stats)}</span>
          <span className="inline-flex items-center gap-1"><FileText size={15} aria-hidden /> {formatLessonCount(course.stats)}</span>
          {duration && <span className="inline-flex items-center gap-1"><Clock size={15} aria-hidden /> {duration}</span>}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {course.active_offer && (
            <span className="inline-flex items-center rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-bold text-danger">{course.active_offer.badge}</span>
          )}
          {course.is_free && <CourseBadge kind="new" label="Free" />}
          {badges.map((b) => <CourseBadge key={b} kind={b} />)}
          {course.certificate_eligible && (
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-success"><Award size={14} aria-hidden /> Certificate</span>
          )}
        </div>

        {inProgress && (
          <div className="mt-4">
            <ProgressBar percent={course.progress!.percent} label={`${course.progress!.completed} of ${course.progress!.total} lessons done`} />
          </div>
        )}

        {/* The whole card is the link. Only a course the learner is in the
            middle of gets a button; 29 identical buttons said nothing. */}
        <div className="mt-auto pt-5">
          {inProgress ? (
            <span aria-hidden="true" className={`${ctaToneClasses(cta.tone)} w-full`}>{cta.label}</span>
          ) : (
            <span aria-hidden="true" className="text-[15px] font-semibold text-link group-hover:underline">
              Open course →
            </span>
          )}
        </div>
      </div>
    </article>
  );
};

export const CourseGridSkeleton: React.FC = () => (
  <div aria-hidden="true" className="overflow-hidden rounded-card border border-line bg-card">
    <div className="aspect-video w-full animate-pulse bg-[var(--bg-surface-hover)]" />
    <div className="space-y-3 p-5">
      <div className="h-3 w-1/3 animate-pulse rounded bg-[var(--bg-surface-hover)]" />
      <div className="h-5 w-3/4 animate-pulse rounded bg-[var(--bg-surface-hover)]" />
      <div className="h-3 w-full animate-pulse rounded bg-[var(--bg-surface-hover)]" />
      <div className="h-11 w-full animate-pulse rounded-[var(--radius-sm)] bg-[var(--bg-surface-hover)]" />
    </div>
  </div>
);
