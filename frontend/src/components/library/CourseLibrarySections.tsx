// ============================================================================
// Course page library sections (COURSE_LIBRARY_PLAN.md Â§4, Â§10.6):
//   â€¢ About the author(s) â€” full cards, reviewers, link to each author page
//   â€¢ University mapping   â€” "Covers AKTU KCS-301, Units 1-5"
//   â€¢ Trust                â€” edition, honest "Updated" date, corrections log,
//                            "How we make courses", report a mistake
//   â€¢ More by this author  â€” their other courses
// Every block renders nothing when it has no real data.
// ============================================================================

import React from 'react';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, CalendarCheck, Flag, GraduationCap, History, ShieldCheck, X } from 'lucide-react';
import { AuthorAvatar, SectionHeading } from '@/components/library/LibraryUi';
import { CourseRowCard } from '@/components/courses/CourseUi';
import { fetchAuthor } from '@/lib/libraryApi';
import { reportCourseMistake, type ReportKind } from '@/lib/communityApi';
import type { CourseCard } from '@/types';
import type { AuthorChip, AuthorProfile, UniversityMapping } from '@/types/library';

const monthYear = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

export const CourseAuthorsSection: React.FC<{ authors: AuthorProfile[]; reviewers: AuthorChip[] }> = ({ authors, reviewers }) => {
  if (!authors.length) return null;
  return (
    <section aria-labelledby="authors-heading" className="mt-16">
      <h2 id="authors-heading" className="font-publisher text-[28px] font-semibold leading-tight text-heading sm:text-[32px]">
        {authors.length > 1 ? 'About the authors' : 'About the author'}
      </h2>
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2 min-[1440px]:grid-cols-3">
        {authors.map((a) => (
          <article key={a.id} className="flex gap-5 rounded-2xl border border-line bg-card p-5 sm:p-6">
            <AuthorAvatar author={a} size={88} />
            <div className="flex min-w-0 flex-1 flex-col">
            <h3 className="flex flex-wrap items-center gap-2 font-display text-xl font-semibold leading-snug text-heading">
              <Link href={`/authors/${a.slug}`} className="hover:text-link hover:underline">
                {a.name}
              </Link>
              <BadgeCheck size={19} className="text-link" aria-label="Verified author" />
            </h3>
            {a.title && <p className="mt-1 text-base text-muted">{a.title}</p>}
            {(a.short_bio || a.bio) && (
              <p className="mt-3 line-clamp-5 text-[17px] leading-relaxed text-body">{a.short_bio || a.bio}</p>
            )}
            {a.credentials.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {a.credentials.slice(0, 3).map((c) => (
                  <li key={c} className="rounded-full bg-[rgb(var(--rgb-secondary-soft))] px-3 py-1 text-sm text-link">
                    {c}
                  </li>
                ))}
              </ul>
            )}
            {(a.stats.courses > 1 || a.stats.learners >= 50) && (
              <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-muted">
                {a.stats.courses > 1 && <span>{a.stats.courses} courses</span>}
                {a.stats.learners >= 50 && <span>{a.stats.learners.toLocaleString('en-IN')} learners</span>}
                {a.stats.rating_avg !== null && a.stats.rating_count >= 10 && (
                  <span>
                    {a.stats.rating_avg}/5 from {a.stats.rating_count} reviews
                  </span>
                )}
              </p>
            )}
            <Link
              href={`/authors/${a.slug}`}
              className="mt-auto inline-flex min-h-[44px] items-center gap-1.5 pt-4 text-base font-semibold text-link hover:underline"
            >
              Profile and courses <ArrowRight size={16} aria-hidden />
            </Link>
            </div>
          </article>
        ))}
      </div>
      <p className="mt-4 text-base text-muted">
        Know a subject this well?{' '}
        <Link href="/teach-on-tieedu" className="font-semibold text-link hover:underline">
          Write a course with TiEEdu
        </Link>
      </p>
      {reviewers.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-2 text-[15px] text-muted">
          <ShieldCheck size={16} aria-hidden className="text-success" />
          Reviewed by{' '}
          {reviewers.map((r, i) => (
            <React.Fragment key={r.id}>
              {i > 0 && ', '}
              <Link href={`/authors/${r.slug}`} className="font-semibold text-heading hover:underline">
                {r.name}
              </Link>
              {r.title ? <span>, {r.title}</span> : null}
            </React.Fragment>
          ))}
        </p>
      )}
    </section>
  );
};

export const UniversityMapSection: React.FC<{ map: UniversityMapping[] }> = ({ map }) => {
  if (!map.length) return null;
  return (
    <section aria-labelledby="uni-heading" className="mt-14">
      <SectionHeading id="uni-heading" kicker="Matches your syllabus" title="University papers this course covers" />
      <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {map.map((m, i) => (
          <li key={`${m.university}-${m.code || i}`} className="flex items-start gap-3 rounded-2xl border border-line bg-card p-4">
            <GraduationCap size={20} aria-hidden className="mt-0.5 shrink-0 text-link" />
            <span>
              <span className="block font-bold text-heading">
                {m.university}
                {m.code ? ` Â· ${m.code}` : ''}
              </span>
              <span className="text-sm text-muted">
                {[m.semester ? `Semester ${m.semester}` : null, m.units ? `Covers ${m.units}` : null].filter(Boolean).join(' Â· ') || 'Syllabus mapped'}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};

/** "Report a mistake" â€” a small dialog; anyone may send one. */
export const ReportMistakeButton: React.FC<{
  courseSlug: string;
  lessonId?: string | null;
  className?: string;
  label?: string;
  /** Controlled mode, for opening the dialog from a menu (the lesson reader's â‹¯ sheet). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Render only the dialog, no trigger button. */
  hideTrigger?: boolean;
}> = ({ courseSlug, lessonId, className = '', label = 'Report a mistake', open: openProp, onOpenChange, hideTrigger }) => {
  const [openState, setOpenState] = React.useState(false);
  const open = openProp ?? openState;
  const setOpen = (v: boolean) => {
    setOpenState(v);
    onOpenChange?.(v);
  };
  const [kind, setKind] = React.useState<ReportKind>('mistake');
  const [message, setMessage] = React.useState('');
  const [state, setState] = React.useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = React.useState('');

  const send = async () => {
    setState('sending');
    setError('');
    try {
      await reportCourseMistake({ course_slug: courseSlug, lesson_id: lessonId || null, kind, message });
      setState('sent');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send');
      setState('error');
    }
  };

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setState('idle');
          }}
          className={`inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-muted hover:text-link ${className}`}
        >
          <Flag size={15} aria-hidden /> {label}
        </button>
      )}
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="report-title">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/45" onClick={() => setOpen(false)} />
          <div className="relative w-full max-w-lg rounded-t-3xl bg-card p-6 shadow-[var(--shadow-pop)] sm:rounded-3xl">
            <div className="flex items-start justify-between gap-4">
              <h2 id="report-title" className="font-display text-xl font-bold text-heading">
                Help us fix it
              </h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--bg-surface-hover)]">
                <X size={18} />
              </button>
            </div>
            {state === 'sent' ? (
              <p className="mt-4 text-base text-body">
                Thank you. The course team reads every report, and fixes appear in this course&apos;s corrections log.
              </p>
            ) : (
              <>
                <fieldset className="mt-4">
                  <legend className="text-sm font-bold text-heading">What kind of problem?</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(
                      [
                        ['mistake', 'A mistake'],
                        ['unclear', 'Hard to understand'],
                        ['broken', 'Something is broken'],
                        ['other', 'Other'],
                      ] as [ReportKind, string][]
                    ).map(([k, l]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={kind === k}
                        onClick={() => setKind(k)}
                        className={`min-h-[44px] rounded-full border px-4 text-sm font-bold ${kind === k ? 'border-[var(--brand-sky)] bg-[var(--brand-sky)] text-white' : 'border-line text-heading'}`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="mt-4 block text-sm font-bold text-heading" htmlFor="report-msg">
                  What is wrong? Where is it?
                </label>
                <textarea
                  id="report-msg"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  className="mt-2 w-full rounded-2xl border border-line bg-[var(--bg-surface)] p-3 text-base text-heading outline-none focus:border-[var(--brand-sky)]"
                  placeholder="For example: in the second example, the answer should be 12, not 21."
                />
                {state === 'error' && <p className="mt-2 text-sm font-semibold text-danger">{error}</p>}
                <button
                  type="button"
                  disabled={message.trim().length < 8 || state === 'sending'}
                  onClick={send}
                  className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[var(--brand-sky)] px-6 text-base font-bold text-white disabled:opacity-50"
                >
                  {state === 'sending' ? 'Sendingâ€¦' : 'Send report'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export const CourseTrustSection: React.FC<{
  courseSlug: string;
  edition: string | null;
  lastReviewedAt: string | null;
  changelog: { date: string; note: string }[];
}> = ({ courseSlug, edition, lastReviewedAt, changelog }) => {
  const reviewed = monthYear(lastReviewedAt);
  return (
    <section aria-labelledby="trust-heading" className="mt-14 rounded-3xl border border-line bg-card p-6 sm:p-8">
      <h2 id="trust-heading" className="inline-flex items-center gap-2 font-display text-2xl font-bold text-heading">
        <ShieldCheck size={22} aria-hidden className="text-success" /> How we keep this course right
      </h2>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-body">
        {edition && (
          <span className="inline-flex items-center gap-1.5">
            <GraduationCap size={16} aria-hidden className="text-link" /> {edition}
          </span>
        )}
        {reviewed && (
          <span className="inline-flex items-center gap-1.5">
            <CalendarCheck size={16} aria-hidden className="text-link" /> Content reviewed {reviewed}
          </span>
        )}
      </div>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
        Every course is written by its author, checked by a subject expert where it matters, and edited for plain language before it is
        published. When a learner spots a mistake, we fix it and note it below.{' '}
        <Link href="/how-we-make-courses" className="font-bold text-link hover:underline">
          How we make courses
        </Link>
      </p>
      {changelog.length > 0 && (
        <details className="mt-5 group">
          <summary className="inline-flex cursor-pointer list-none items-center gap-2 text-sm font-bold text-heading [&::-webkit-details-marker]:hidden">
            <History size={16} aria-hidden /> Corrections log ({changelog.length})
          </summary>
          <ol className="mt-3 space-y-2 border-l-2 border-line pl-4">
            {changelog.map((c, i) => (
              <li key={`${c.date}-${i}`} className="text-sm">
                <span className="font-bold text-heading">{new Date(c.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>{' '}
                <span className="text-body">{c.note}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
      <ReportMistakeButton courseSlug={courseSlug} className="mt-3" label="Spotted a mistake? Tell us" />
    </section>
  );
};

/** Other courses by this course's first author. Loads after the page; hidden when there are none. */
export const MoreByAuthor: React.FC<{ authorSlug: string; authorName: string; currentSlug: string }> = ({ authorSlug, authorName, currentSlug }) => {
  const [courses, setCourses] = React.useState<CourseCard[]>([]);
  React.useEffect(() => {
    let alive = true;
    fetchAuthor(authorSlug)
      .then((r) => {
        if (alive) setCourses(r.groups.flatMap((g) => g.courses).filter((c) => c.slug !== currentSlug).slice(0, 4));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [authorSlug, currentSlug]);
  if (!courses.length) return null;
  return (
    <section aria-labelledby="more-by-heading" className="mt-14">
      <SectionHeading id="more-by-heading" title={`More by ${authorName}`} href={`/authors/${authorSlug}`} linkLabel="Author page" />
      <div className="mt-4 space-y-4">
        {courses.map((c) => (
          <CourseRowCard key={c.id} course={c} />
        ))}
      </div>
    </section>
  );
};
