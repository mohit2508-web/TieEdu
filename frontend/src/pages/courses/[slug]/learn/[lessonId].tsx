import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import type { GetServerSideProps } from 'next';
import { ChevronLeft, ChevronRight, ListTree, Lock, MoreHorizontal } from 'lucide-react';
import { LessonPlayer, isOpenLesson } from '@/components/courses/LessonPlayer';
import { CourseSyllabusNav } from '@/components/courses/CourseSyllabusNav';
import { ModuleTestCard } from '@/components/courses/ModuleTestCard';
import { lessonHref } from '@/components/courses/CourseUi';
import { AuthorByline } from '@/components/library/LibraryUi';
import { ReportMistakeButton } from '@/components/library/CourseLibrarySections';
import { ReaderMoreSheet, ReaderSettingsSheet } from '@/components/reader/ReaderSheets';
import { useReadAloud } from '@/components/reader/useReadAloud';
import { enrollInCourse, fetchCourse, fetchLesson } from '@/lib/coursesApi';
import { applyLessonState } from '@/lib/lessonProgress';
import { readerScopeProps, useReaderPrefs } from '@/lib/readerPrefs';
import { applyTheme, readTheme } from '@/lib/theme';
import { serverApiBase } from '@/lib/companyPagesApi';
import { cn } from '@/lib/cn';
import { useAuth } from '@/context/AuthContext';
import type { CourseDetail, CourseLessonView, LessonCompletionState, LessonProgressResponse } from '@/types';

/**
 * The lesson reader (COURSE_READING_REDESIGN_PLAN.md, phone A / desktop A).
 *
 * One job: reading a lesson. The course page sells and lists; this page
 * teaches. No site header, footer or tab bar (see `isShellExcluded`), one slim
 * top bar (back, where you are, Aa, contents, more), the lesson, and one
 * Previous / Next bar. Desktop adds the contents rail on the left and "On this
 * page" on the right.
 */
export default function LessonReaderPage({ initialCourse }: { initialCourse: CourseDetail | null }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const slug = typeof router.query.slug === 'string' ? router.query.slug : '';
  const lessonId = typeof router.query.lessonId === 'string' ? router.query.lessonId : '';
  const isSignedIn = !!user;

  const [course, setCourse] = useState<CourseDetail | null>(initialCourse);
  const [fetchedLesson, setFetchedLesson] = useState<CourseLessonView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const [prefs, setPrefs] = useReaderPrefs();
  const articleRef = useRef<HTMLDivElement>(null);
  const speech = useReadAloud(articleRef, prefs.rate);

  const loadCourse = useCallback(async () => {
    if (!slug) return;
    try {
      setCourse(await fetchCourse(slug));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [slug]);

  // Same rule as the course page: the server-rendered course is the signed-out
  // view, so a signed-in learner fetches once more for their own progress.
  const skipFirst = useRef(!!initialCourse);
  useEffect(() => {
    if (authLoading || !slug) return;
    if (skipFirst.current) {
      skipFirst.current = false;
      if (!isSignedIn && initialCourse) return;
    }
    loadCourse();
  }, [authLoading, isSignedIn, loadCourse, initialCourse, slug]);

  // The outline ships each open lesson's blocks but not its quiz questions, so
  // the lesson is fetched on its own (see the course page for the reason).
  useEffect(() => {
    if (!lessonId || authLoading) return;
    let cancelled = false;
    setFetchedLesson(null);
    fetchLesson(lessonId)
      .then((res) => {
        if (!cancelled) setFetchedLesson(res.locked ? null : res.lesson);
      })
      .catch((e: Error) => {
        if (!cancelled && !/unlock|locked|sign in/i.test(e.message)) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [lessonId, authLoading, isSignedIn]);

  // A new lesson starts at the top, with nothing read aloud from the last one.
  useEffect(() => {
    window.scrollTo(0, 0);
    speech.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs only when the lesson changes; `speech` is a new object every render
  }, [lessonId]);

  // Night uses the site's own dark theme for the whole page; leaving the reader
  // (or picking another page colour) puts the learner's site theme back.
  useEffect(() => {
    const el = document.documentElement;
    if (prefs.paper === 'night') el.setAttribute('data-theme', 'dark');
    else el.removeAttribute('data-theme');
    return () => applyTheme(readTheme());
  }, [prefs.paper]);

  const ordered = useMemo(
    () => (course?.modules || []).flatMap((m) => m.lessons || []).sort((a, b) => a.sort_order - b.sort_order),
    [course]
  );
  const lesson: CourseLessonView | null = useMemo(() => {
    if (fetchedLesson && String(fetchedLesson.id) === lessonId) return fetchedLesson;
    return ordered.find((l) => String(l.id) === lessonId) || null;
  }, [fetchedLesson, ordered, lessonId]);

  const index = lesson ? ordered.findIndex((l) => String(l.id) === String(lesson.id)) : -1;
  const previous = index > 0 ? ordered[index - 1] : null;
  const next = index >= 0 && index < ordered.length - 1 ? ordered[index + 1] : null;
  const currentModule = (course?.modules || []).find((m) => (m.lessons || []).some((l) => String(l.id) === lessonId));
  const moduleNo = currentModule ? (course?.modules || []).indexOf(currentModule) + 1 : 0;
  const lessonNoInModule = currentModule ? (currentModule.lessons || []).findIndex((l) => String(l.id) === lessonId) + 1 : 0;

  const progress = course?.progress ?? null;
  const canSubmit = !!progress?.enrolled;
  const complete = !!(lesson?.state as LessonCompletionState | undefined)?.is_complete;
  const courseLocked = course ? course.access?.granted === false : false;
  const percent = progress?.total ? Math.round(((progress.completed || 0) / progress.total) * 100) : index >= 0 && ordered.length ? Math.round((index / ordered.length) * 100) : 0;

  const onProgress = useCallback(
    (p: Pick<LessonProgressResponse, 'lesson' | 'progress'>, id?: number | string) => {
      if (p.progress) setCourse((c) => (c ? { ...c, progress: p.progress } : c));
      if (!p.lesson) return;
      setFetchedLesson((l) => (l && String(l.id) === String(id) ? { ...l, state: p.lesson } : l));
      setCourse((c) => applyLessonState(c, id, p.lesson));
    },
    []
  );

  const signIn = useCallback(() => {
    router.push(`/login?next=${encodeURIComponent(router.asPath)}`);
  }, [router]);

  const enrol = async () => {
    if (!user) return signIn();
    setEnrolling(true);
    try {
      await enrollInCourse(slug);
      await loadCourse();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnrolling(false);
    }
  };

  const print = () => {
    document.body.classList.add('print-lesson');
    const done = () => {
      document.body.classList.remove('print-lesson');
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  };

  // "On this page": the lesson's own headings, read from what was rendered.
  const [toc, setToc] = useState<{ id: string; text: string }[]>([]);
  useEffect(() => {
    const root = articleRef.current;
    if (!root) return;
    const found = Array.from(root.querySelectorAll('.prose-article h2, .prose-article h3'))
      .slice(0, 12)
      .map((h, i) => {
        if (!h.id) h.id = `sec-${i + 1}`;
        return { id: h.id, text: (h.textContent || '').trim() };
      })
      .filter((t) => t.text);
    setToc(found);
  }, [lesson]);

  const courseHref = `/courses/${encodeURIComponent(slug)}`;
  const title = lesson?.title || 'Lesson';
  const gateIsEnrol = !canSubmit && !complete && !!next && !courseLocked;

  // The one primary action at the bottom.
  type Primary = { label: string; long?: string; href?: string; onClick?: () => void; enabled: boolean; solid: boolean };
  const primary: Primary = (() => {
    if (!next) {
      return { label: complete ? 'Back to the course' : 'Course page', href: courseHref, enabled: true, solid: complete };
    }
    if (gateIsEnrol) return { label: enrolling ? 'Starting…' : 'Enrol free to continue', onClick: enrol, enabled: !enrolling, solid: true };
    if (complete) return { label: 'Next lesson', long: `Next: ${next.title}`, href: lessonHref(slug, next.id), enabled: true, solid: true };
    return { label: 'Finish this lesson to continue', enabled: false, solid: false };
  })();

  const scope = readerScopeProps(prefs);

  return (
    <div className="reader-page min-h-[100dvh] bg-[var(--bg-app)] text-[var(--ink)]" data-paper={prefs.paper}>
      <Head>
        <title>{`${title} · ${course?.title || 'Course'} · TiEEdu`}</title>
        <meta name="robots" content="noindex" />
        <link rel="canonical" href={`https://tieedu.in${courseHref}`} />
      </Head>

      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-app)] lg:bg-[var(--bg-surface)]">
        <div className="flex h-14 items-center gap-1 px-1.5 lg:h-[60px] lg:gap-3 lg:px-5">
          <Link
            href={courseHref}
            aria-label="Back to the course page"
            className="focus-ring flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-lg text-[var(--ink)] lg:px-2"
          >
            <ChevronLeft size={22} aria-hidden />
            <span className="hidden text-base lg:inline">Course page</span>
          </Link>
          <div className="min-w-0 flex-1 leading-tight lg:flex lg:items-center lg:gap-3">
            <span className="hidden h-6 w-px bg-[var(--border-subtle)] lg:block" aria-hidden />
            {moduleNo > 0 && (
              <span className="block truncate text-[13px] text-[var(--text-muted)] lg:hidden">
                Module {moduleNo} · Lesson {lessonNoInModule} of {currentModule?.lessons?.length || 0}
              </span>
            )}
            <span className="block truncate text-[15px] font-semibold lg:font-display lg:text-base">
              <span className="lg:hidden">{currentModule?.title || course?.title}</span>
              <span className="hidden lg:inline">{course?.title}</span>
            </span>
          </div>
          <div className="hidden items-center gap-2 text-[15px] text-[var(--text-muted)] lg:flex">
            {progress?.enrolled && <span>{progress.completed} of {progress.total} lessons</span>}
            <span className="h-1.5 w-40 rounded-full bg-[var(--paper-rule)]">
              <span className="block h-1.5 rounded-full bg-[var(--brand-sky)]" style={{ width: `${percent}%` }} />
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Reading settings"
            className="focus-ring h-11 w-11 rounded-lg font-display text-lg font-semibold text-[var(--ink)] lg:border lg:border-[var(--border-subtle)]"
          >
            Aa
          </button>
          <button
            type="button"
            onClick={() => setContentsOpen(true)}
            aria-label="Contents"
            className="focus-ring flex h-11 w-11 items-center justify-center rounded-lg text-[var(--ink)] lg:hidden"
          >
            <ListTree size={22} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More: read aloud, lite mode, print, report a mistake"
            className="focus-ring flex h-11 w-11 items-center justify-center rounded-lg text-[var(--ink)] lg:border lg:border-[var(--border-subtle)]"
          >
            <MoreHorizontal size={22} aria-hidden />
          </button>
        </div>
        <div className="h-[3px] bg-[var(--paper-rule)] lg:hidden" aria-hidden>
          <div className="h-[3px] bg-[var(--brand-sky)]" style={{ width: `${percent}%` }} />
        </div>
      </header>

      <div className="mx-auto grid max-w-[1440px] grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_260px]">
        {/* Contents: a sheet on phones (opened from the top bar), a rail on desktop. */}
        <div className="lg:sticky lg:top-[60px] lg:h-[calc(100dvh-60px)] lg:overflow-y-auto lg:border-r lg:border-[var(--border-subtle)] lg:px-3 lg:py-5">
          {course && (
            <CourseSyllabusNav
              modules={course.modules || []}
              courseSlug={slug}
              progress={progress}
              selectedLessonId={lesson?.id ?? lessonId}
              totalMinutes={course.stats?.total_minutes}
              sheetOpen={contentsOpen}
              onSheetOpenChange={setContentsOpen}
              hideMobileTrigger
            />
          )}
        </div>

        <main className="min-w-0 px-[22px] pb-36 pt-6 lg:px-12 lg:pt-11">
          <div
            ref={articleRef}
            className="reader-scope mx-auto max-w-[680px]"
            data-font={prefs.font}
            data-contrast={prefs.paper === 'white' ? 'high' : undefined}
            {...scope}
          >
            {error && !lesson && (
              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-base">{error}</p>
            )}

            {!course && !error && <p className="text-base text-[var(--text-muted)]">Opening the lesson…</p>}

            {course && !lesson && !error && (
              <p className="text-base text-[var(--text-muted)]">
                This lesson is not in the course. <Link href={courseHref} className="font-semibold text-link underline">See all lessons</Link>
              </p>
            )}

            {lesson && (
              <>
                <p className="mb-2 text-sm text-[var(--text-muted)]">
                  {[
                    moduleNo > 0 ? `Module ${moduleNo} · Lesson ${lessonNoInModule}` : null,
                    lesson.duration_minutes ? `${lesson.duration_minutes} min` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <h1 className="reader-title font-display text-[26px] font-semibold leading-tight tracking-tight lg:text-[38px] lg:leading-[1.15]">
                  {lesson.title}
                </h1>
                {lesson.summary && (
                  <p className="mt-3 text-lg leading-relaxed text-[var(--text-muted)] lg:text-xl">{lesson.summary}</p>
                )}
                <div className="mt-6">
                  {courseLocked && !isOpenLesson(lesson) ? (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center">
                      <Lock size={22} className="mx-auto text-[var(--text-muted)]" aria-hidden />
                      <p className="mt-3 text-base">This lesson is part of the full course.</p>
                      <Link
                        href={courseHref}
                        className="focus-ring mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-[var(--brand-sky)] px-6 font-display font-semibold text-[var(--ink)]"
                      >
                        See the course
                      </Link>
                    </div>
                  ) : (
                    <LessonPlayer
                      key={lesson.id}
                      lesson={lesson}
                      courseSlug={slug}
                      canSubmit={canSubmit}
                      onProgress={onProgress}
                      onLessonUpdated={loadCourse}
                      onSignInRequired={signIn}
                      glossary={course?.library?.glossary}
                    />
                  )}
                </div>

                {canSubmit && currentModule?.test && (
                  <div className="mt-8">
                  <ModuleTestCard
                    courseSlug={slug}
                    moduleId={currentModule.id}
                    moduleTitle={currentModule.title}
                    test={currentModule.test}
                    onComplete={loadCourse}
                  />
                  </div>
                )}
              </>
            )}
          </div>
        </main>

        {/* On this page + who wrote it (wide screens). */}
        <aside className="hidden xl:block">
          <div
            className={cn(
              'sticky top-[60px] max-h-[calc(100dvh-60px)] overflow-y-auto px-5 py-11',
              (toc.length > 1 || (course?.library?.authors?.length || 0) > 0) && 'border-l border-[var(--border-subtle)]'
            )}
          >
            {toc.length > 1 && (
              <nav aria-label="On this page">
                <p className="mb-2 font-display text-[15px] font-semibold">On this page</p>
                <ul className="space-y-1">
                  {toc.map((t) => (
                    <li key={t.id}>
                      <a href={`#${t.id}`} className="block py-1 text-[15px] leading-snug text-[var(--text-body)] hover:text-link">
                        {t.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            {(course?.library?.authors?.length || 0) > 0 && (
              <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
                <AuthorByline authors={course!.library!.authors} linked size="md" prefix="Written by" />
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* The one Previous / Next bar. */}
      {lesson && (
        <nav
          aria-label="Lesson navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-app)] pb-[calc(0.75rem+var(--safe-bottom))] pt-2.5 lg:bg-[var(--bg-surface)] lg:py-3"
        >
          <div className="mx-auto flex max-w-[776px] items-center gap-2.5 px-4 lg:px-12">
            {previous ? (
              <Link
                href={lessonHref(slug, previous.id)}
                className="focus-ring flex h-12 items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-[15px] font-semibold text-[var(--ink)]"
              >
                <ChevronLeft size={18} aria-hidden className="hidden sm:block" />
                Previous
              </Link>
            ) : null}
            {primary.href && primary.enabled ? (
              <Link
                href={primary.href}
                className={cn(
                  'focus-ring flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-4 font-display text-base font-semibold',
                  primary.solid
                    ? 'bg-[var(--brand-sky)] text-[var(--ink)] shadow-[0_3px_0_var(--brand-sky-strong)]'
                    : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink)]'
                )}
              >
                <span className="truncate">
                  <span className="lg:hidden">{primary.label}</span>
                  <span className="hidden lg:inline">{primary.long || primary.label}</span>
                </span>
                <ChevronRight size={18} aria-hidden className="shrink-0" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={primary.onClick}
                disabled={!primary.enabled}
                className={cn(
                  'focus-ring flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-4 font-display text-base font-semibold disabled:cursor-not-allowed',
                  primary.solid
                    ? 'bg-[var(--brand-sky)] text-[var(--ink)] shadow-[0_3px_0_var(--brand-sky-strong)]'
                    : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                )}
              >
                {!primary.enabled && <Lock size={16} aria-hidden className="shrink-0" />}
                <span className="truncate">{primary.label}</span>
              </button>
            )}
          </div>
        </nav>
      )}

      <ReaderSettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} prefs={prefs} onChange={setPrefs} />
      <ReaderMoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        prefs={prefs}
        onChange={setPrefs}
        speech={speech}
        onPrint={print}
        onReport={() => setReportOpen(true)}
      />
      <ReportMistakeButton courseSlug={slug} lessonId={lesson?.id} open={reportOpen} onOpenChange={setReportOpen} hideTrigger />
    </div>
  );
}

/**
 * The public course view, so the first paint already has the outline and any
 * open lesson. A paid course answers 403 to a signed-out visitor; the page then
 * loads on the client after sign-in, exactly like the course page.
 */
export const getServerSideProps: GetServerSideProps = async ({ params }) => {
  const slug = String(params?.slug || '');
  let initialCourse: CourseDetail | null = null;
  if (slug) {
    try {
      const res = await fetch(`${serverApiBase()}/courses/${encodeURIComponent(slug)}`);
      if (res.status === 404) return { notFound: true };
      if (res.ok) initialCourse = (await res.json()).course || null;
    } catch {
      /* Backend unreachable at render time: the client retries. */
    }
  }
  return { props: { initialCourse } };
};
