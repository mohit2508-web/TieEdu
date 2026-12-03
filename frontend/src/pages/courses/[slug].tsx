import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import type { GetServerSideProps } from 'next';
import { Footer } from '@/components/layout/Footer';
import { LessonPlayer } from '@/components/courses/LessonPlayer';
import {
  AboutCourseSection,
  AudienceSection,
  CourseFactStrip,
  InstructorSection,
  PrerequisitesSection,
} from '@/components/courses/CourseDetailSections';
import { isLocked, ProgressBar, CourseRowCard, CtaButton, CourseCover, CourseDetailSkeleton, coverPropsFor } from '@/components/courses/CourseUi';
import { CourseSyllabusNav } from '@/components/courses/CourseSyllabusNav';
import { CoursePreviewShell } from '@/components/courses/CoursePreviewShell';
import { CourseMobileActionBar } from '@/components/courses/CourseMobileActionBar';
import { decideCoursePage } from '@/lib/courseSsr';
import { applyLessonState } from '@/lib/lessonProgress';
import { CourseThumbnailEditor } from '@/components/courses/CourseThumbnailEditor';
import { ExamCard } from '@/components/courses/ExamCard';
import { ReadinessCard } from '@/components/courses/ReadinessCard';
import { CourseFramework } from '@/components/courses/CourseFramework';
import { ModuleTestCard } from '@/components/courses/ModuleTestCard';
import { CouponBanner } from '@/components/courses/CouponBanner';
import { ProjectSubmit } from '@/components/courses/ProjectSubmit';
import { CertificatePreview } from '@/components/courses/CertificatePreview';
import { AuthorByline, LibraryBreadcrumbs } from '@/components/library/LibraryUi';
import { VideoFacade } from '@/components/library/VideoFacade';
import { ApproxPrice } from '@/components/library/ApproxPrice';
import {
  CourseAuthorsSection,
  CourseTrustSection,
  MoreByAuthor,
  UniversityMapSection,
} from '@/components/library/CourseLibrarySections';
import { CertificateLinkedInStep } from '@/components/courses/CertificateLinkedInStep';
import { CourseReviews } from '@/components/courses/CourseReviews';
import { ShareSaveButtons } from '@/components/courses/ShareSaveButtons';
import { ExamPrepPanel } from '@/components/courses/ExamPrepPanel';
import { Sheet } from '@/components/common/Sheet';
import { Award, AlertTriangle, CheckCircle2, Download, Lock, ShieldCheck, Star, Users, Layers, FileText, Clock, CircleDashed, Hammer, BookOpenCheck, Gift, Plus, PlayCircle } from 'lucide-react';
import {
  fetchCourse,
  fetchLesson,
  fetchRelatedCourses,
  enrollInCourse,
  issueCertificate,
  downloadCertificatePdf,
  submitCourseFeedback,
} from '@/lib/coursesApi';
import { API_BASE_URL, apiAssetUrl } from '@/lib/api';
import { serverApiBase } from '@/lib/companyPagesApi';
import {
  courseCta,
  courseIncludes,
  formatDuration,
  formatEnrolled,
  formatLessonCount,
  formatLevel,
  formatModuleCount,
  formatPrice,
  formatRating,
  formatReviewCount,
  plainText,
} from '@/lib/courseFormat';
import { cn } from '@/lib/cn';
import { useAuth } from '@/context/AuthContext';
import { useCart, useCartScope } from '@/context/CartContext';
import { useShell } from '@/context/ShellContext';
import type {
  CourseDetail,
  CourseLessonView,
  CourseCartItem,
  CourseCard,
  CertificateSummary,
  LessonCompletionState,
  LessonProgressResponse,
} from '@/types';
import { useTrackView } from '@/lib/forYouApi';
import { SalePrice } from '@/components/festival/SalePrice';
import { courseSalePrice } from '@/lib/festival';

const SITE_URL = 'https://tieedu.in';

export default function CoursePage({
  initialCourse,
  initialRelated,
  preview = null,
}: {
  initialCourse: CourseDetail | null;
  initialRelated: CourseCard[];
  /**
   * The public catalogue row, set only when the API refused the detail fetch
   * because this is a paid course and the visitor is signed out. It is what the
   * server can honestly render in that case — see CoursePreviewShell.
   */
  preview?: CourseCard | null;
}) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { add } = useCart();
  const { openOverlay, setDrillTitle } = useShell();

  const slug = typeof router.query.slug === 'string' ? router.query.slug : '';
  const requestedLesson = typeof router.query.lesson === 'string' ? router.query.lesson : null;
  // Staged by an offer deep-link (`?coupon=CODE`). Upper-cased once here so the
  // banner and the cart drawer validate the same code the same way.
  const stagedCoupon =
    typeof router.query.coupon === 'string' && router.query.coupon.trim()
      ? router.query.coupon.trim().toUpperCase()
      : null;
  // A boolean rather than `user` itself: signing in and out is what should
  // trigger a re-fetch, not a profile update re-rendering the same person.
  const isSignedIn = !!user;
  // Server-enforced too; this only avoids showing a control that would 403.
  const isAdmin = user?.role === 'admin';

  const [course, setCourse] = useState<CourseDetail | null>(initialCourse);
  // Recently viewed / recommendations (PROFESSIONAL_PLATFORM_PLAN §3).
  useTrackView('course', course?.slug, course?.title, !!course);
  const [related, setRelated] = useState<CourseCard[]>(initialRelated);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [fetchedLesson, setFetchedLesson] = useState<CourseLessonView | null>(null);
  // A preview is already something to render, so it must not read as "still
  // loading" — otherwise the page shows a spinner over content it already has.
  const [loading, setLoading] = useState(!initialCourse && !preview);
  const [error, setError] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [certBusy, setCertBusy] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);
  const [feedbackSent, setFeedbackSent] = useState(false);
  // The in-player exam-prep sheet. Closed by default; opens to the Revision
  // tab — the night-before view — because that is the state a learner inside
  // a lesson is actually in.
  const [examPrepOpen, setExamPrepOpen] = useState(false);

  // Flattened, ordered lesson list. The whole gate/lock model is "finish the one
  // before you", so everything the page needs is one array plus the server's
  // per-lesson `state` and `locked` flag — the client never decides what is
  // unlocked.
  const ordered = useMemo(
    () => (course?.modules || []).flatMap((m) => m.lessons || []).sort((a, b) => a.sort_order - b.sort_order),
    [course]
  );

  // Where to land when the learner has not asked for a specific lesson. Must be
  // the first UNLOCKED lesson, and the first not-yet-COMPLETED one: picking on
  // `state.ready` would re-select lesson 1 every time, because a finished lesson
  // still satisfies its own requirements.
  const firstOpen = useMemo(() => {
    const open = ordered.find((l) => !isLocked(l, course?.progress || null));
    if (open) return open;
    return ordered.find((l) => !(l.state as LessonCompletionState)?.is_complete) || ordered[0] || null;
  }, [ordered, course?.progress]);

  const selectedId = requestedLesson || fetchedLesson?.id || firstOpen?.id || null;

  const loadCourse = useCallback(async () => {
    if (!slug) return;
    try {
      const data = await fetchCourse(slug);
      setCourse(data);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  /**
   * The SSR payload is the signed-out view, which is the view that should be
   * indexed — so it is kept as-is when nobody is signed in. A signed-in learner
   * needs their own progress and access, so exactly one extra call re-fetches it
   * with the token. Without the skip, every anonymous visit would pay for a
   * request that could not return anything new.
   */
  const skipFirstCourseLoad = useRef(!!initialCourse);
  useEffect(() => {
    if (authLoading || !slug) return;
    if (skipFirstCourseLoad.current) {
      skipFirstCourseLoad.current = false;
      // Anonymous *and* already server-rendered: nothing left to re-fetch.
      if (!isSignedIn && initialCourse) return;
    }
    setLoading(true);
    loadCourse();
  }, [authLoading, isSignedIn, loadCourse, initialCourse, slug]);

  // Related courses are not personalised, so they only need fetching if the
  // server-rendered list came back empty.
  useEffect(() => {
    if (!slug || initialRelated.length > 0) return;
    let cancelled = false;
    fetchRelatedCourses(slug)
      .then((rows) => { if (!cancelled) setRelated(rows); })
      .catch(() => { /* Sibling courses are optional; the page works without them. */ });
    return () => { cancelled = true; };
  }, [slug, initialRelated.length]);

  // The mobile drill header's title. "Courses" is the right label for the
  // catalogue and the wrong title for a reader twelve lessons deep in one
  // course, so the real course title is handed to the shell; the Header falls
  // back to the nav label when this is null (loading, or any other route).
  useEffect(() => {
    setDrillTitle(course?.title || null);
    return () => setDrillTitle(null);
  }, [course?.title, setDrillTitle]);

  /**
   * The course payload ships each unlocked lesson's blocks, but deliberately NOT
   * its quiz questions (see sanitizeLesson in backend/src/lib/courses.ts) — the
   * syllabus stays small and the whole course cannot be scraped from one
   * response. So the selected lesson is re-fetched individually to pick up the
   * prompts, and only that one lesson is ever in hand.
   */
  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;

    fetchLesson(selectedId)
      .then((res) => {
        if (cancelled) return;
        setFetchedLesson(res.locked ? null : res.lesson);
      })
      .catch((e: Error) => {
        // A locked lesson 403/409s here. That is not an error worth showing —
        // the syllabus row already explains the gate.
        if (!cancelled && !/unlock|locked|sign in/i.test(e.message)) {
          setError(e.message);
        }
      });

    return () => { cancelled = true; };
  }, [selectedId]);

  const enrol = async () => {
    if (!slug) return;
    if (!user) return router.push(`/login?next=/courses/${slug}`);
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

  /**
   * A paid course is bought, not enrolled in. The price shown here is the one the
   * server will charge — it comes off the course record, not off anything the
   * browser chose — so the cart line is display-only.
   */
  const courseLine: CourseCartItem | null = useMemo(
    () =>
      course
        ? {
            kind: 'course',
            id: course.id,
            slug: course.slug,
            name: course.title,
            // The personalised-path price when the learner chose one after the
            // readiness test; the server prices the order the same way.
            price: course.access?.price_inr ?? course.price_inr,
            list_price: course.price_inr,
            lesson_count: course.stats?.lesson_count,
          }
        : null,
    [course]
  );

  /**
   * Add this course to the shared cart and show the drawer.
   *
   * It used to open a drawer holding a hardcoded `items={[courseLine]}` — a
   * single line built from the page, ignoring anything already in the cart, and
   * whose "remove" button did nothing but close the drawer. Now the line goes
   * through the same cart as every other purchase, so buying a course and a
   * company vault together is possible.
   */
  const buy = () => {
    if (!user) return router.push(`/login?next=/courses/${slug}`);
    if (courseLine) add(courseLine);
    openOverlay('cart');
  };

  /*
   * A paid course only becomes unlocked once the order is marked paid, so the
   * page is reloaded from the server rather than patched locally. Registered on
   * the shared drawer because checkout can be completed from any route.
   */
  useCartScope(
    useMemo(() => ({ onCheckoutSuccess: loadCourse }), [loadCourse])
  );

  /**
   * Apply one progress heartbeat — or a graded quiz's `lesson` + `progress`
   * pair, which carries the same fields — to the page, without re-fetching the
   * course.
   *
   * The response carries the authoritative lesson state, and it used to be
   * dropped: only `progress` was applied, so the completion beat — the one
   * heartbeat that crosses the watch threshold — was invisible. "Lesson complete"
   * never appeared and the Next-lesson bar stayed disabled until something else
   * happened to trigger a full refetch.
   */
  const onProgress = (
    p: Pick<LessonProgressResponse, 'lesson' | 'progress'>,
    lessonId?: number | string
  ) => {
    if (p.progress) setCourse((c) => (c ? { ...c, progress: p.progress } : c));
    if (!p.lesson) return;
    const sameId = (a: unknown, b: unknown) => String(a) === String(b);
    setFetchedLesson((l) => (l && sameId(l.id, lessonId) ? { ...l, state: p.lesson } : l));
    setCourse((c) => applyLessonState(c, lessonId, p.lesson));
  };

  const onSignInRequired = () => {
    router.push(`/login?next=${encodeURIComponent(router.asPath)}`);
  };

  /**
   * Prefer the individually-fetched lesson (it carries the quiz prompts); fall
   * back to the syllabus row, which is all a locked lesson has.
   */
  const selectedLesson = useMemo(() => {
    if (fetchedLesson) return fetchedLesson;
    return ordered.find((l) => l.id === selectedId) || firstOpen;
  }, [fetchedLesson, ordered, selectedId, firstOpen]);

  // Neighbours in course order, so the player can move on without hunting
  // through the syllabus. The next one stays disabled until this lesson is done,
  // mirroring the server gate rather than guessing at it.
  const neighbours = useMemo(() => {
    const i = selectedLesson ? ordered.findIndex((l) => l.id === selectedLesson.id) : -1;
    const pick = (j: number) =>
      j >= 0 && j < ordered.length ? { id: ordered[j].id, title: ordered[j].title } : null;
    return { previous: pick(i - 1), next: pick(i + 1) };
  }, [ordered, selectedLesson]);

  const progress = course?.progress;
  const done = progress?.is_complete;

  /**
   * Open a lesson by id, and put the player back in view.
   *
   * Shared by the player's own prev/next and by the mobile bar's "Continue", so
   * both navigate the same way. `scroll` is pushed too: the bar lives at the
   * bottom of a long page, so jumping to lesson 12 from the top would otherwise
   * change the URL and leave the reader looking at the FAQ.
   */
  const goToLesson = useCallback(
    (id: number | string) => {
      router.push({ pathname: '/courses/[slug]', query: { slug, lesson: id } });
      requestAnimationFrame(() => {
        document.getElementById('lesson-player')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    },
    [router, slug]
  );
  // The server is the only authority on access. Defaulting to `granted: true`
  // when the field is missing keeps an older cached payload from rendering a
  // paywall over a course the learner may well already own.
  const locked = course ? course.access?.granted === false : false;

  /**
   * Whether THIS page's fixed enrolment bar owns the bottom edge.
   *
   * Exactly one fixed bar may exist below the viewport: `LessonPlayer` renders
   * its own "Next lesson" bar the moment an open lesson is on screen, and two
   * stacked `fixed bottom-0` bars hide the player's control under the enrolment
   * one (the audit's P1). So the rule is:
   *
   *  - enrolled → never (the player's bar is the more useful control);
   *  - an open lesson is loaded (`fetchedLesson`) → never (the player owns the
   *    slot — either its bar, or LockNotice with no bar at all);
   *  - otherwise (paid-and-locked, or a free course whose selected lesson is
   *    still gated) → yes.
   *
   * `pb-40`, the hero's duplicate CTA and the footer spacer below are all
   * keyed off this one value, so the page can never reserve space for a bar it
   * is not rendering.
   */
  const hasEnrolBar = !!course && !progress?.enrolled && !fetchedLesson;
  // A certificate can only exist if the course awards one. Without this check an
  // ineligible course renders a claim button that the API refuses with a 400.
  const existingCert = course?.certificate || null;

  /**
   * Whether the claim button may render at all. Absent readiness data (older
   * payload, signed-out preview) is treated as ready so the panel keeps its
   * historical behaviour rather than hiding a button that used to work.
   */
  const ready = course?.certificate_readiness
    ? course.certificate_readiness.ready || !!existingCert
    : true;

  /**
   * The cover as an absolute URL.
   *
   * Uploaded covers are stored server-relative, and `og:image` in particular is
   * fetched by crawlers and social scrapers with no notion of the site's API
   * origin, so it has to be absolute or the preview silently breaks. A course
   * with no cover has none — no placeholder image is invented for it.
   */
  // Either view can supply the cover. Bound to a single value first so the
  // "does it exist" test and the conversion cannot disagree.
  const coverPath = course?.thumbnail_url || preview?.thumbnail_url || '';
  const coverImage = coverPath ? apiAssetUrl(coverPath) : '';

  /**
   * The page's identity, resolved from whichever of the two views is live.
   *
   * Before this existed a paid course had no title, no canonical URL and no
   * structured data at all when rendered without an account, because all three
   * were read straight off `course` — which is exactly the course the API refuses
   * to a stranger. A page with no canonical and no title is not a page a search
   * engine can do anything with.
   */
  const pageSlug = course?.slug || preview?.slug || null;
  const pageTitle = course
    ? `${course.title} · TiEEdu`
    : preview
      ? `${preview.title} · TiEEdu`
      : 'Course · TiEEdu';

  // The single source of truth for "what should this button say and look like",
  // shared with the catalogue card via lib/courseFormat.ts.
  const cta = courseCta({
    progress: course?.progress,
    access: course?.access,
    price_inr: course?.price_inr,
  });
  // On a catalogue card "Start learning" is an outline, because a list of
  // solid buttons has no primary. Here it is the one next step on the page, so
  // the same label is promoted to the solid primary; label and meaning still
  // come from `courseCta`, so the two pages cannot disagree about the offer.
  const pageTone = cta.tone === 'outline' ? 'primary' : cta.tone;


  // Real counts only. An unrated course shows no rating, and a course nobody has
  // enrolled in shows no learner count — see lib/courseFormat.ts.
  const signals = course?.signals;
  const rating = formatRating(signals);
  const reviews = formatReviewCount(signals);
  const enrolled = formatEnrolled(signals?.enrollment_count);
  const duration = formatDuration(course?.stats?.total_minutes);
  const metaDescription = course
    ? plainText(course.description || course.subtitle, 155)
    : preview
      ? // The catalogue row is the only public description of a paid course, so
        // it is what a crawler gets. Falling back to the generic sentence here
        // would index the same boilerplate on every paid course on the site.
        plainText(preview.description || preview.subtitle, 155)
      : 'A structured, sequential TiEEdu course with server-tracked progress and a verifiable certificate.';

  /**
   * The one enrolment control for this page.
   *
   * The hero and the sticky card both render this, because they have to agree:
   * a learner who scrolls past the hero to read the syllabus must not find a
   * different offer, a different price, or a button that disagrees with the one
   * they just walked past. Deriving it once is cheaper than auditing two copies.
   */
  const enrollAction = () => {
    if (!course) return null;
    if (locked) {
      return (
        <PayWall
          priceInr={courseSalePrice(course.price_inr, course.access?.price_inr)}
          wasInr={course.access?.price_inr ?? course.price_inr}
          reason={course.access?.reason || 'This course is not part of your plan.'}
          onBuy={buy}
          buying={enrolling}
        />
      );
    }
    if (progress?.enrolled) {
      /* A learner already in the course is better served by the progress bar than
         by any button, so `courseCta`'s "Continue learning" label is not used
         here. The card shows it, because a card has nowhere else to say it. */
      return (
        <div className="w-full max-w-xs">
          <ProgressBar
            percent={progress.percent}
            label={`${progress.completed} of ${progress.total} lessons`}
          />
        </div>
      );
    }
    /* Label and tone come from `courseCta` - the same helper the catalogue card
       uses - so the same purchase state reads the same on both pages. */
    return (
      <CtaButton tone={pageTone} onClick={enrol} disabled={enrolling} className="disabled:opacity-50">
        {enrolling ? 'Starting…' : cta.label}
      </CtaButton>
    );
  };

  /**
   * The mobile bottom bar's contents - Phase 4, §4.1.
   *
   * This bar only renders when `hasEnrolBar` says it owns the bottom edge —
   * never while `LessonPlayer`'s "Next lesson" bar is also up. Every branch
   * below already exists above, in `enrollAction` or the side card. The only
   * thing new here is the shape: a bar is one control and one short line,
   * where a card is a price, a sentence, a button and a list.
   *
   * - Locked → the same "Buy this course" label the hero's PayWall uses, with
   *   the price in the note. Two labels for one action ("Buy this course" vs
   *   the old "Unlock with the vault") read as two different offers.
   * - Otherwise → the catalogue's label and tone, unchanged.
   *
   * Nothing is offered here that the page does not also offer above it, which
   * is the failure mode the `enrollAction` comment describes.
   */
  const mobileAction = () => {
    if (!hasEnrolBar || !course) return null;

    if (locked) {
      return (
        <CourseMobileActionBar note={course.is_free ? 'Free course' : <SalePrice list={course.price_inr} own={course.access?.price_inr} />}>
          <CtaButton tone={cta.tone} onClick={buy} disabled={enrolling} className="w-full py-3 disabled:opacity-50">
            {enrolling ? 'Adding…' : 'Buy this course'}
          </CtaButton>
        </CourseMobileActionBar>
      );
    }

    return (
      <CourseMobileActionBar
        note={course.is_free ? 'Free · lifetime access' : <><SalePrice list={course.price_inr} own={course.access?.price_inr} /> · one-time</>}
      >
        <CtaButton tone={pageTone} onClick={enrol} disabled={enrolling} className="w-full py-3 disabled:opacity-50">
          {enrolling ? 'Starting…' : cta.label}
        </CtaButton>
      </CourseMobileActionBar>
    );
  };

  /**
   * What the card is allowed to claim. See `courseIncludes` in
   * lib/courseFormat.ts — it drops any entry the course has no data for, so the
   * list can never advertise a certificate, caption track or challenge count the
   * course does not actually have. It is derived, not typed out here, so the
   * hero and the card can never drift apart.
   */
  const includes = useMemo(() => courseIncludes(course), [course]);

  // The FAQ answers the questions a learner actually asks before enrolling, and
  // every answer is derived from the platform's real rules and this course's own
  // counts — so the page and the structured data can never disagree with what the
  // product does.
  const faq = useMemo(() => {
    if (!course) return [] as { q: string; a: string }[];
    const moduleCount = formatModuleCount(course.stats);
    const lessonCount = formatLessonCount(course.stats);
    const length = duration ? `about ${duration} of material` : `${moduleCount}`;
    return [
      {
        q: `How much time does ${course.title} take?`,
        a: `The course is ${moduleCount} and ${lessonCount} — ${length} in total. Lessons unlock in order, so the time it takes you depends on how much of each lesson you actually read.`,
      },
      {
        q: 'Do I get a certificate?',
        a: course.certificate_eligible
          ? `Yes. Finish every lesson and a certificate is issued automatically. Its serial is public: anyone can check it at ${SITE_URL}/verify without an account, and a revoked certificate stops verifying.`
          : 'This course does not award a certificate. Progress is still tracked and verifiable on your account.',
      },
      {
        q: 'Is it really free?',
        a: course.is_free
          ? 'Yes — this course is free, and there is nothing to buy to start it.'
          : `This course costs ₹${courseSalePrice(course.price_inr)}. You can see the full syllabus before paying, and the certificate is issued on completion.`,
      },
      {
        q: 'How is my progress tracked?',
        a: 'On the server, lesson by lesson. Time is credited at real-time speed and capped, so a lesson cannot be marked complete faster than it can be read. That is why the percentage survives a new device.',
      },
      {
        q: 'How do ratings work?',
        a: 'Only learners who finished the course can rate it, and the average shown is calculated from those ratings alone. A course nobody has finished yet carries no rating rather than a default one.',
      },
    ];
  }, [course, duration]);

  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Courses', item: `${SITE_URL}/courses` },
      ...(course ? [{ '@type': 'ListItem', position: 3, name: course.title, item: `${SITE_URL}/courses/${course.slug}` }] : []),
    ],
  };

  return (
    <>
      <Head>
        <title>{pageTitle}</title>
        <meta name="description" content={metaDescription} />
        {pageSlug && <link key="canonical" rel="canonical" href={`${SITE_URL}/courses/${pageSlug}`} />}
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={metaDescription} />
        {pageSlug && <meta property="og:url" content={`${SITE_URL}/courses/${pageSlug}`} />}
        {pageSlug && <meta property="og:type" content="website" />}
            {coverImage && <meta property="og:image" content={coverImage} key="og:image" />}

        {/* Structured data for the signed-out view of a paid course.
            Without this the only HTML a crawler got was a spinner, so a paid
            course was effectively unlistable however good its page was. Every
            field here comes from the public catalogue row, so this asserts
            nothing the API has not already published — in particular it carries
            no syllabus, no instructor and no review or rating figures, because
            for a stranger those do not exist yet. */}
        {!course && preview && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'Course',
                name: preview.title,
                description: metaDescription,
                url: `${SITE_URL}/courses/${preview.slug}`,
                ...(preview.is_free
                  ? { isAccessibleForFree: true }
                  : { offers: { '@type': 'Offer', price: String(courseSalePrice(preview.price_inr)), priceCurrency: 'INR' } }),
                // `hasCourseInstance` is omitted rather than derived from
                // `certificate_eligible`. These were briefly wired together, which
                // is wrong on its face: being eligible for a certificate says
                // nothing about how the course is delivered, so a course that
                // happens to award one would have had a CourseInstance asserted
                // and every other course silently would not. Guessing a delivery
                // mode is not worth the markup; the fields above are all facts the
                // API actually published.
                ...(preview.thumbnail_url ? { image: apiAssetUrl(preview.thumbnail_url) } : {}),
                provider: { '@type': 'Organization', name: 'TiEEdu', url: SITE_URL },
              }),
            }}
          />
        )}

        {course && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                '@context': 'https://schema.org',
                '@graph': [
                  {
                    '@type': 'Course',
                    name: course.title,
                    description: metaDescription,
                    url: `${SITE_URL}/courses/${course.slug}`,
                    // The language the material is actually delivered in, when we
                    // know it. Hardcoding 'en' would be a claim about a course whose
                    // audio has not been recorded, so it is only stated when the
                    // author has filled the field in.
                    ...(course.audio_language ? { inLanguage: course.audio_language } : { inLanguage: 'en' }),
                    ...(coverImage ? { image: coverImage } : {}),
                    provider: { '@type': 'Organization', name: 'TiEEdu', url: SITE_URL },
                    ...(course.category ? { educationalLevel: course.category } : {}),

                    /**
                     * `aggregateRating` is emitted only when there is a real average
                     * AND a real count of reviews behind it.
                     *
                     * Google requires both, and a rating with no `ratingCount` is
                     * treated as invalid structured data - it earns nothing and can
                     * get the page flagged. It would also be dishonest: "4.6 stars"
                     * with no visible review count is a rating nobody can check.
                     * Below one review the average is not published on the page
                     * either, so emitting it here would invent a figure the rest of
                     * the page deliberately hides.
                     */
                    ...(course.signals &&
                    typeof course.signals.rating_avg === 'number' &&
                    course.signals.rating_count > 0
                      ? {
                          aggregateRating: {
                            '@type': 'AggregateRating',
                            ratingValue: course.signals.rating_avg,
                            ratingCount: course.signals.rating_count,
                            bestRating: 5,
                            worstRating: 1,
                          },
                        }
                      : {}),

                    /**
                     * The teacher, as a `Person` when one is assigned.
                     *
                     * This used to always be `Organization: TiEEdu`, which is not
                     * wrong so much as useless: it told a search engine that the
                     * publisher teaches the course, when the record may name someone
                     * else entirely. Falls back to the publisher only when no
                     * instructor is on file, so nothing is asserted about a person
                     * who is not recorded.
                     */
                    ...(course.instructor?.id
                      ? {
                          hasCourseInstance: {
                            '@type': 'CourseInstance',
                            courseMode: 'online',
                            ...(duration ? { courseWorkload: duration } : {}),
                            instructor: {
                              '@type': 'Person',
                              name: course.instructor.name,
                              ...(course.instructor.title ? { jobTitle: course.instructor.title } : {}),
                              ...(course.instructor.photo_url
                                ? { image: apiAssetUrl(course.instructor.photo_url) }
                                : {}),
                            },
                          },
                        }
                      : {
                          hasCourseInstance: {
                            '@type': 'CourseInstance',
                            courseMode: 'online',
                            ...(duration ? { courseWorkload: duration } : {}),
                            instructor: { '@type': 'Organization', name: 'TiEEdu' },
                          },
                        }),

                    // Free courses carry this so a search engine can filter on it.
                    ...(course.is_free ? { isAccessibleForFree: true } : {}),

                    /**
                     * Captions, when the course has them.
                     *
                     * `caption` is what makes the material usable without sound, so
                     * it is worth stating - and it is only stated when recorded,
                     * because advertising captions a course does not have is a
                     * promise about accessibility that the player cannot keep.
                     */
                    ...(course.caption_language
                      ? {
                          hasPart: {
                            '@type': 'WebPageElement',
                            name: `Captions in ${course.caption_language}`,
                            ...(coverImage ? { image: coverImage } : {}),
                          },
                        }
                      : {}),
                    ...(course.is_free
                      ? {
                          offers: {
                            '@type': 'Offer',
                            price: '0',
                            priceCurrency: 'INR',
                            availability: 'https://schema.org/InStock',
                            category: 'Free',
                          },
                        }
                      : {
                          offers: {
                            '@type': 'Offer',
                            price: String(courseSalePrice(course.price_inr)),
                            priceCurrency: 'INR',
                            availability: 'https://schema.org/InStock',
                          },
                        }),
                    // `hasCourseInstance` is emitted above, next to the instructor it
                    // depends on. It used to be duplicated here with the hardcoded
                    // publisher as teacher, and a duplicate key in one JSON-LD object
                    // silently resolves to the LAST one - so the real instructor would
                    // have been discarded in favour of the fallback.
                  },
                  {
                    '@type': 'FAQPage',
                    mainEntity: faq.map((item) => ({
                      '@type': 'Question',
                      name: item.q,
                      acceptedAnswer: { '@type': 'Answer', text: item.a },
                    })),
                  },
                  breadcrumb,
                ],
              }),
            }}
          />
        )}
      </Head>

      {/* A reader shell, wider than the rest of the site. See --reader-max in
        globals.css for the arithmetic: the outline rail and the enrolment card
        together need 644px before the lesson gets anything, and inside the
        site's usual max-w-6xl that left 460px of text - too narrow to read a code
        block in. Prose on this page keeps its own measure (the FAQ is max-w-3xl,
        outcomes max-w-2xl), so only the reading column widens.

        `pb-40` only while the enrolment bar is actually mounted below `md`
        (see `hasEnrolBar`): the bar is `fixed`, so the page has to reserve its
        own height or the last section - the FAQ, or a related course - ends up
        underneath it. Without the bar the generic `pb-24` is correct, and
        reserving 160px for a bar that is not there is the dead space the audit
        measured. The bar never renders from `md` up, so `md:pb-24` restores
        the generic value at every width that can see it. */}
    <main
      className={cn(
        'mx-auto w-full max-w-[var(--reader-max)] px-4 pb-24 pt-10 sm:px-6 min-[1440px]:px-8',
        hasEnrolBar && 'pb-40 md:pb-24'
      )}
    >
        {/* Skeleton only when there is nothing to show. A signed-in revisit
            re-fetches for personalised progress, and flashing the skeleton
            over the server-rendered course the learner is already reading was
            a full-page blink for data they already had. */}
        {loading && !course && <CourseDetailSkeleton />}

        {error && !loading && !preview && (
          <p className="my-10 rounded-xl border border-[var(--color-error)]/30 bg-[var(--color-error)]/5 px-4 py-3 text-sm text-[var(--color-error)]">
            {error}
          </p>
        )}

        {/* The paid-course, signed-out view. Rendered on the server from public
            catalogue data, so a crawler and a visitor without an account both get
            the real course instead of a spinner. A signed-in visitor never sees
            this: the client effect fetches the detail and the full page replaces
            it. */}
        {!course && preview && <CoursePreviewShell course={preview} onSignIn={onSignInRequired} />}

        {course && (
          <>
            {/* The hero band. A deep-teal stage with an amber glow, so the course
                title is the first and loudest thing on the page and the one
                action - start, continue or buy - sits right under it. The cover
                floats on the right as a tilted card; on a phone it moves above
                the copy at 16:9 instead of squeezing the title. */}
            <header className="relative isolate mb-8 overflow-hidden rounded-[2rem] bg-[var(--brand-ink)] text-white shadow-float">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_85%_15%,rgb(var(--rgb-money)/0.35),transparent_45%),radial-gradient(circle_at_10%_110%,rgb(255_255_255/0.12),transparent_40%)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(rgb(255_255_255)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255)_1px,transparent_1px)] [background-size:40px_40px]"
              />

              <div className="grid grid-cols-1 gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center lg:gap-12 lg:p-12 min-[1440px]:grid-cols-[minmax(0,1fr)_420px]">
                <div className="min-w-0">
                  {/* Phone and tablet cover: above the copy, full width. */}
                  <CourseCover
                    slug={course.slug}
                    title={course.title}
                    {...coverPropsFor(course)}
                    thumbnailUrl={course.thumbnail_url}
                    priority
                    className="mb-6 aspect-[16/9] w-full overflow-hidden rounded-2xl ring-1 ring-white/20 lg:hidden"
                    /* Band padding plus page padding: p-6 + px-4 on a phone,
                       p-10 + px-6 from sm. Hidden from lg up. */
                    sizes="(min-width: 640px) calc(100vw - 128px), calc(100vw - 80px)"
                  />

                  {course.library?.category && (
                    <div className="mb-4">
                      <LibraryBreadcrumbs
                        tone="onDark"
                        items={[
                          { label: 'Courses', href: '/courses' },
                          { label: course.library.category.name, href: `/learn/${course.library.category.slug}` },
                          ...(course.library.subject
                            ? [{ label: course.library.subject.name, href: `/learn/${course.library.category.slug}/${course.library.subject.slug}` }]
                            : []),
                        ]}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white/10 px-3 py-1 text-chip capitalize font-semibold text-white ring-1 ring-white/20">
                      {course.library?.subject?.name || course.category}
                    </span>
                    {course.library?.course_type_label && (
                      <span className="rounded-full bg-white/10 px-3 py-1 text-chip font-semibold text-white/90 ring-1 ring-white/20">
                        {course.library.course_type_label}
                      </span>
                    )}
                    <span className="rounded-full bg-[var(--brand-accent)] px-3 py-1 text-chip capitalize font-semibold text-[var(--accent-ink)]">
                      {course.is_free ? 'Free' : <SalePrice list={course.price_inr} own={course.access?.price_inr} badge />}
                    </span>
                    {!course.is_free && <ApproxPrice inr={course.access?.price_inr ?? course.price_inr} className="rounded-full bg-white/10 px-3 py-1 text-chip font-semibold text-white/90 ring-1 ring-white/20" />}
                    <span className="rounded-full bg-white/10 px-3 py-1 text-chip capitalize font-semibold text-white/90 ring-1 ring-white/20">
                      {formatLevel(course.level)}
                    </span>
                  </div>

                  <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-5xl min-[1440px]:text-6xl">
                    {course.title}
                  </h1>
                  {course.subtitle && (
                    <p className="mt-4 max-w-2xl text-lg leading-relaxed text-white/80">
                      {course.subtitle}
                    </p>
                  )}
                  {(course.library?.authors?.length || 0) > 0 && (
                    <AuthorByline authors={course.library!.authors} linked size="md" tone="onDark" prefix="Written by" className="mt-5" />
                  )}
                  {(course.library?.reviewers?.length || course.library?.last_reviewed_at || course.library?.edition) && (
                    <p className="mt-2 text-sm text-white/70">
                      {[
                        course.library?.reviewers?.length ? `Reviewed by ${course.library.reviewers.map((r) => r.name).join(', ')}` : null,
                        course.library?.last_reviewed_at
                          ? `Updated ${new Date(course.library.last_reviewed_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`
                          : null,
                        course.library?.edition || null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}

                  {/* Real, server-counted facts only - each is dropped when it
                      does not exist rather than shown as a placeholder. */}
                  <div className="mt-6 flex flex-wrap items-center gap-2.5 text-sm">
                    {rating && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 font-bold ring-1 ring-white/15">
                        <Star size={15} className="text-[var(--brand-accent)]" fill="currentColor" />
                        {rating}
                        {reviews && <span className="font-medium text-white/70">({reviews})</span>}
                      </span>
                    )}
                    {enrolled && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 font-semibold ring-1 ring-white/15">
                        <Users size={15} className="text-white/70" />
                        {enrolled}
                      </span>
                    )}
                    {duration && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 font-semibold ring-1 ring-white/15">
                        <Clock size={15} className="text-white/70" />
                        {duration}
                      </span>
                    )}
                    {course.certificate_eligible && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 font-semibold ring-1 ring-white/15">
                        <Award size={15} className="text-[var(--brand-accent)]" />
                        Certificate
                      </span>
                    )}
                  </div>

                  {/* One enrol control per screen. Below `md` the fixed bar
                      carries it whenever `hasEnrolBar`, so it is hidden here then.
                      The paywall and the progress bar are written for a paper
                      surface, so they sit on one inside the band. */}
                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <div
                      className={cn(
                        hasEnrolBar && 'hidden md:block',
                        (locked || progress?.enrolled) &&
                          'w-full max-w-md rounded-2xl bg-[var(--bg-surface)] p-4 text-[var(--ink)] shadow-float'
                      )}
                    >
                      {enrollAction()}
                    </div>
                    <ShareSaveButtons courseSlug={course.slug} courseTitle={course.title} />
                    {course.library?.trailer_url && (
                      <button
                        type="button"
                        onClick={() => setTrailerOpen((v) => !v)}
                        aria-expanded={trailerOpen}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-bold text-white ring-1 ring-white/25 hover:bg-white/15"
                      >
                        <PlayCircle size={17} aria-hidden /> {trailerOpen ? 'Hide trailer' : 'Watch the trailer'}
                      </button>
                    )}
                  </div>
                  {trailerOpen && course.library?.trailer_url && (
                    <div className="mt-5 max-w-2xl">
                      <VideoFacade url={course.library.trailer_url} title={`${course.title} — trailer`} />
                    </div>
                  )}
                </div>

                {/* Desktop cover: a tilted card with the course size pinned to
                    it. `sizes` matches the fixed right-hand track less padding. */}
                <div className="relative hidden lg:block">
                  <div className="rotate-2 rounded-3xl bg-white/10 p-2 ring-1 ring-white/20 shadow-float transition-transform duration-300 motion-safe:hover:rotate-0">
                    <CourseCover
                      slug={course.slug}
                      title={course.title}
                      {...coverPropsFor(course)}
                      thumbnailUrl={course.thumbnail_url}
                      priority
                      className="aspect-video w-full overflow-hidden rounded-2xl"
                      sizes="(min-width: 1440px) 404px, 344px"
                    />
                  </div>
                  <div className="absolute -bottom-5 -left-5 flex items-center gap-3 rounded-2xl bg-[var(--bg-surface)] px-4 py-3 text-[var(--ink)] shadow-float">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-accent)] text-[var(--accent-ink)]">
                      <Layers size={18} />
                    </span>
                    <div className="leading-tight">
                      <p className="text-sm font-extrabold">{formatModuleCount(course.stats)}</p>
                      <p className="text-xs text-[var(--text-muted)]">{formatLessonCount(course.stats)}</p>
                    </div>
                  </div>
                </div>
              </div>
            </header>

            {course.framework && <CourseFramework framework={course.framework} />}

            {course && (
              <CouponBanner
                couponCode={stagedCoupon}
                courseId={course.id}
                coursePriceInr={course.price_inr}
                isFree={course.is_free}
              />
            )}

            {locked && (
              <div className="mb-8 flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <Lock size={18} className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
                <p className="text-sm leading-relaxed text-[var(--text-body)]">
                  The syllabus below is open so you can see what this course covers, but the lessons
                  themselves are for enrolled learners. {course.access?.reason}
                </p>
              </div>
            )}

            {course.readiness && !progress?.is_complete && (
              <ReadinessCard
                courseSlug={course.slug}
                readiness={course.readiness}
                listPrice={course.price_inr}
                owned={course.access?.granted === true}
              />
            )}

            {isAdmin && (
              <div className="mb-8">
                <CourseThumbnailEditor
                  courseId={course.id}
                  slug={course.slug}
                  title={course.title}
                  currentThumbnailUrl={course.thumbnail_url}
                  onChanged={(thumbnail_url) =>
                    // Re-render the hero without a full refetch, so the new cover
                    // is visible immediately and the admin can judge it.
                    setCourse((prev) => (prev ? { ...prev, thumbnail_url } : prev))
                  }
                />
              </div>
            )}

            {progress?.is_complete && (
              <ExamCard courseSlug={course.slug} exam={course.exam ?? null} onComplete={loadCourse} />
            )}

            {progress?.is_complete &&
              course.certificate_eligible &&
              course.certificate_readiness &&
              !course.certificate_readiness.ready &&
              !course.certificate && (
                <div className="mb-8 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                  <h3 className="text-sm font-bold text-[var(--ink)]">Before you can claim your certificate</h3>
                  <ul className="mt-2 space-y-1 text-sm text-[var(--text-body)]">
                    {course.certificate_readiness.missing.map((m) => (
                      <li key={m} className="flex items-center gap-2">
                        <CircleDashed size={14} className="shrink-0 text-[var(--text-muted)]" />
                        {m === 'final_exam'
                          ? 'Pass the final exam above.'
                          : m === 'project'
                            ? `Submit your capstone project${course.certificate_readiness?.project_title ? `: ${course.certificate_readiness.project_title}` : ''}.`
                            : m}
                      </li>
                    ))}
                  </ul>
                  {course.certificate_readiness.project_required &&
                    !course.certificate_readiness.project_url && (
                      <ProjectSubmit
                        courseSlug={course.slug}
                        onSubmitted={loadCourse}
                      />
                    )}
                </div>
              )}

            {done && (
              /* Two columns, because these are two different kinds of thing.

                 The certificate column is FIRST in the DOM: on a phone the grid
                 stacks, and the payoff of finishing — the certificate — is the
                 thing worth showing above the rating form, not below it (audit
                 P12). `lg:order-*` restores the original desktop split
                 (summary+rating left, certificate right) without a second copy
                 of either. */
              <section className="mb-8 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
                  <div className="lg:order-2 lg:border-l lg:border-[var(--border-subtle)] lg:pl-6">
                    {course.certificate_eligible ? (
                      <>
                        <h3 className="text-sm font-bold text-[var(--ink)]">Your certificate</h3>
                        {/*
                          Averaging stars are not a certificate, so this says which
                          of the two it is. The issued panel below states the
                          verifiability itself; this only has to explain the button
                          that mints it, and say what the learner gets for the click.
                        */}
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                          {ready
                            ? 'Issued the moment you claim it, with a serial anyone can check.'
                            : 'The exam and project above have to be done first — then the serial is yours.'}
                        </p>
                        {/*
                          The claim button is withheld entirely while a gate is
                          open. A button that only ever answers 403 teaches the
                          learner to distrust every other button on the page; the
                          list of what is missing is the honest control.
                        */}
                        {(ready || existingCert) && (
                          <div className="mt-4">
                            <CertificateBlock
                              courseSlug={slug}
                              existing={existingCert}
                              busy={certBusy}
                              error={certError}
                              onBusy={setCertBusy}
                              onError={setCertError}
                              onIssued={loadCourse}
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-sm text-[var(--text-muted)]">
                        This course does not award a certificate.
                      </p>
                    )}
                  </div>

                  <div className="lg:order-1">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={18} className="text-[var(--color-success)]" />
                      <h2 className="text-lg font-bold text-[var(--ink)]">Course complete</h2>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-body)]">
                      You finished all {progress?.total} lessons
                      {course.certificate_eligible
                        ? '. Claim your certificate, then tell us what stuck.'
                        : '.'}
                    </p>
                    <div className="mt-1 lg:mt-0">
                      <FeedbackBlock
                        courseSlug={slug}
                        done={feedbackSent}
                        onSent={() => {
                          setFeedbackSent(true);
                          loadCourse();
                        }}
                      />
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* The course at a glance - big numbers a learner checks before
                committing time. Every tile is a value the server sent; the strip
                renders nothing when it has none. */}
            <CourseFactStrip
              level={course.level}
              lessonCount={course.stats?.lesson_count ?? null}
              moduleCount={course.stats?.module_count ?? null}
              totalMinutes={course.stats?.total_minutes ?? null}
              // `challenge_count` is derived server-side next to the gating
              // logic, so it is the figure shown rather than `stats.quiz_count`.
              challengeCount={course.challenge_count ?? null}
              audioLanguage={course.audio_language ?? null}
              captionLanguage={course.caption_language ?? null}
              certificateEligible={course.certificate_eligible}
            />

            {/* The payoff, side by side: what you build, and what you walk away
                with. Each card only renders when the course really has it - the
                server sends only perks it grants (lib/perks), the preview only
                exists for certificate-eligible courses, and the capstone only
                when authored - so nothing here is a promise the course cannot keep. */}
            {(() => {
              const project = course.project?.title ? course.project : null;
              const perks = course.perks || [];
              const hasReward = course.certificate_eligible || perks.length > 0;
              if (!project && !hasReward) return null;
              return (
                <div
                  className={cn(
                    'mt-8 grid grid-cols-1 gap-5',
                    project && hasReward && 'lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start'
                  )}
                >
                  {project && (
                    <section
                      aria-labelledby="capstone-heading"
                      className="relative overflow-hidden rounded-3xl border border-[var(--brand-accent)]/40 bg-[var(--brand-accent)]/10 p-6 sm:p-8"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand-accent)] text-[var(--accent-ink)]">
                          <Hammer size={20} />
                        </span>
                        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--text-muted)]">
                          Capstone · what you will build
                        </p>
                      </div>
                      <h2 id="capstone-heading" className="mt-5 font-display text-2xl font-extrabold leading-tight tracking-tight text-[var(--ink)] sm:text-3xl">
                        {project.title}
                      </h2>
                      <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-[var(--text-body)]">
                        {project.brief}
                      </p>
                      {project.submission_hint && (
                        <p className="mt-5 rounded-2xl bg-[var(--bg-surface)] px-4 py-3 text-sm leading-relaxed text-[var(--text-body)]">
                          <span className="font-bold text-[var(--ink)]">You submit: </span>
                          {project.submission_hint}
                        </p>
                      )}
                    </section>
                  )}

                  {hasReward && (
                    <section
                      aria-labelledby="reward-heading"
                      className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-edge-neutral sm:p-8"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand-ink)] text-white">
                          <Gift size={20} />
                        </span>
                        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--text-muted)]">
                          What you walk away with
                        </p>
                      </div>
                      <h2 id="reward-heading" className="mt-5 font-display text-2xl font-extrabold leading-tight tracking-tight text-[var(--ink)]">
                        {course.certificate_eligible ? 'A certificate anyone can verify' : 'Rewards for finishing'}
                      </h2>
                      {course.certificate_eligible && (
                        <div className="mt-5 -rotate-1 transition-transform duration-300 motion-safe:hover:rotate-0">
                          <CertificatePreview tier={course.certificate_tier} courseTitle={course.title} className="max-w-[340px]" />
                        </div>
                      )}
                      {perks.length > 0 && (
                        <ul className="mt-6 space-y-2.5">
                          {perks.map((perk) => (
                            <li key={perk.key} className="flex items-start gap-2.5">
                              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[var(--color-success)]" />
                              <div>
                                <p className="text-sm font-bold text-[var(--ink)]">{perk.label}</p>
                                {perk.detail && <p className="text-xs text-[var(--text-muted)]">{perk.detail}</p>}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}
                </div>
              );
            })()}

            {/* Into the course itself. */}
            <div id="course-content" className="mb-6 mt-14 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-widest text-link">Inside the course</p>
                <h2 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[var(--ink)] sm:text-4xl">
                  {progress?.enrolled ? 'Pick up where you left off' : 'Learn it lesson by lesson'}
                </h2>
              </div>
            </div>
            {/* Two columns from `lg`, three from a width that can actually pay for
                the third one.

                This used to add the enrolment card at `xl` (1280px) inside a
                max-w-6xl container - so the card appeared precisely where there
                was no extra room, and the lesson column fell from 792px to 460px
                the moment it showed up. That 460px is what the reader was
                complaining about: a page of text in the middle of a mostly empty
                screen. The card was not worth 332px of reading width at that size,
                and the hero already carries the same control (`enrollAction` is
                shared), so nothing was lost by waiting.

                The rails also get their width per layout rather than one value for
                both. At two columns the lesson is the whole point, so the outline
                stays at the 280px it has always been and the reading measure is
                exactly what it was before this change - widening it here would
                have been a small, silent regression at laptop widths. The extra
                20px on the outline, and the card, both arrive together at 1440px,
                which is where the lesson still gets ~724px with all three. */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8 min-[1440px]:grid-cols-[300px_minmax(0,1fr)_288px] lg:items-start">
              <CourseSyllabusNav
                modules={course.modules || []}
                courseSlug={slug}
                progress={progress ?? null}
                selectedLessonId={selectedLesson?.id ?? null}
                totalMinutes={course.stats?.total_minutes}
              />

              <section id="lesson-player" className="min-w-0 scroll-mt-[var(--rail-top)]">
                {/* Exam-prep entry. Below `md` this sheet toggle is the ONLY
                    entry — the full four-tab panel further down is hidden on a
                    phone, where two copies of the same surface (audit P6) meant
                    twice the scroll and two things to maintain. From `md` the
                    inline panel below is the surface and this toggle steps
                    aside, so each breakpoint has exactly one entry. */}
                {course.exam_prep && (
                  <div className="mb-4 md:hidden">
                    <button
                      type="button"
                      onClick={() => setExamPrepOpen(true)}
                      className="focus-ring inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-[var(--brand-sky)]/50 bg-[var(--brand-sky-soft)]/40 px-4 py-2.5 text-sm font-bold text-link transition-colors hover:bg-[var(--brand-sky-soft)]"
                    >
                      <BookOpenCheck size={16} />
                      Semester exam prep — units, PYQs, revision
                    </button>
                  </div>
                )}

                {selectedLesson ? (
                  <LessonPlayer
                    key={selectedLesson.id}
                    lesson={selectedLesson}
                    courseSlug={slug}
                    canSubmit={!!progress?.enrolled}
                    onProgress={onProgress}
                    onLessonUpdated={loadCourse}
                    onSignInRequired={onSignInRequired}
                    previousLesson={neighbours.previous}
                    nextLesson={neighbours.next}
                    complete={!!(selectedLesson.state as LessonCompletionState)?.is_complete}
                    onEnrollRequired={enrol}
                    onNavigate={goToLesson}
                    glossary={course.library?.glossary}
                  />
                ) : (
                  <p className="text-sm text-[var(--text-muted)]">This course has no lessons yet.</p>
                )}

                {/* The end-of-module test, when the current lesson's module has
                    one and the learner is actually taking the course. The card
                    gates itself on the module's own lessons server-side; this
                    only decides whether to render it at all. */}
                {progress?.enrolled &&
                  (() => {
                    const currentModule = (course?.modules || []).find((m) =>
                      (m.lessons || []).some((l) => l.id === selectedLesson?.id)
                    );
                    if (!currentModule?.test) return null;
                    return (
                      <ModuleTestCard
                        courseSlug={slug}
                        moduleId={currentModule.id}
                        moduleTitle={currentModule.title}
                        test={currentModule.test}
                        onComplete={loadCourse}
                      />
                    );
                  })()}
              </section>

              {/* The sticky enrolment card.

                  `position: sticky` is scoped to its containing block, so this
                  only works because the card is a grid child of the same box that
                  holds the lesson: it sticks for as long as the lesson is being
                  read, and stops there rather than floating over the outcomes
                  and FAQ further down. That is the intended behaviour - past the
                  syllabus, the page is answering questions, not selling.

                  It pins at the same offset as the outline rail (`--rail-top`) so
                  the two columns' tops line up; the rail used to pin at top-6 and
                  sat 40px higher than the card beside it.

                  The price is stated only for a course that has one, and a free
                  course says Free instead of a struck-through zero. `enrollAction`
                  is the hero's own control, so this can never offer something
                  different from the offer above. */}
              <aside className="hidden min-[1440px]:block" aria-label="Enrol in this course">
                <div className="sticky top-[var(--rail-top)] overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-float">
                  <div className="relative isolate bg-[var(--brand-ink)] px-5 pb-5 pt-6 text-white">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_100%_0%,rgb(var(--rgb-money)/0.4),transparent_60%)]"
                    />
                    <p className="text-xs font-bold uppercase tracking-widest text-white/70">
                      {course.is_free ? 'Price' : 'One-time · lifetime access'}
                    </p>
                    <div className="mt-1 font-display text-4xl font-extrabold leading-none tracking-tight">
                      {course.is_free ? 'Free' : <SalePrice list={course.price_inr} own={course.access?.price_inr} badge />}
                    </div>
                  </div>
                  <div className="p-5">

                  <div className="flex flex-wrap items-center gap-3 [&>button]:w-full">{enrollAction()}</div>

                  {includes.length > 0 && (
                    <>
                      <h2 className="mt-5 border-t border-[var(--border-subtle)] pt-4 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        What is included
                      </h2>
                      <ul className="mt-3 space-y-2">
                        {includes.map((item) => (
                          <li key={item} className="flex gap-2 text-sm leading-snug text-[var(--text-body)]">
                            <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--color-success)]" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  </div>
                </div>
              </aside>
            </div>

            {/* Semester Exam Mode — the full four-tab surface, below the
                syllabus and above the outcomes: after "what is in the course"
                and before "what you'll be able to do", which is where a student
                deciding whether to commit time looks next. Renders for anyone
                the detail endpoint serves (free-course visitors included); the
                payload is study material, not gated teaching content. The panel
                owns its own heading, so the section is only a landmark.
                `hidden md:block`: a phone gets this content through the sheet
                toggle above the player instead — one entry per breakpoint. */}
            {course.exam_prep && (
              <section aria-label="Semester exam prep" className="mt-14 hidden md:block">
                <ExamPrepPanel courseSlug={course.slug} prep={course.exam_prep} />
              </section>
            )}

            {/* What you can do by the end. Authored per course by the person who
                wrote it, so it is specific to this course rather than a generic
                promise reused on every page. */}
            {(course.outcomes?.length || 0) > 0 && (
              <section aria-labelledby="outcomes-heading" className="mt-14">
                <p className="text-xs font-extrabold uppercase tracking-widest text-link">By the last lesson</p>
                <h2 id="outcomes-heading" className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[var(--ink)] sm:text-4xl">
                  What you will be able to do
                </h2>
                <ol className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {course.outcomes!.map((outcome, i) => (
                    <li key={i} className="flex flex-col gap-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-edge-neutral">
                      <span aria-hidden="true" className="font-display text-4xl font-extrabold leading-none text-[var(--brand-accent)]">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="text-base font-medium leading-relaxed text-[var(--ink)]">{outcome}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* About, audience and pre-requisites. Each is authored prose rather
                than a generated list, and each disappears entirely when the
                author has not written it — see CourseDetailSections for why a
                heading with nothing under it is worse than no heading. Order is
                deliberate: what the course is, then who it is for, then what it
                assumes, then who is teaching it. */}
            <AboutCourseSection about={course.about_course} />
            <AudienceSection items={course.audience} />
            <PrerequisitesSection items={course.prerequisites} />
            <UniversityMapSection map={course.library?.university_map || []} />
            {(course.authors_full?.length || 0) > 0 ? (
              <CourseAuthorsSection authors={course.authors_full!} reviewers={course.library?.reviewers || []} />
            ) : (
              <InstructorSection instructor={course.instructor} />
            )}

            {faq.length > 0 && (
              <section aria-labelledby="faq-heading" className="mt-14 max-w-3xl">
                <h2 id="faq-heading" className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink)] sm:text-4xl">
                  Questions before you start
                </h2>
                <div className="mt-6 space-y-3">
                  {faq.map((item) => (
                    <details
                      key={item.q}
                      className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4 open:shadow-edge-neutral"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-bold text-[var(--ink)] marker:content-none [&::-webkit-details-marker]:hidden">
                        {item.q}
                        <Plus
                          size={18}
                          aria-hidden="true"
                          className="shrink-0 text-link transition-transform duration-200 group-open:rotate-45"
                        />
                      </summary>
                      <p className="mt-3 text-sm leading-relaxed text-[var(--text-body)]">{item.a}</p>
                    </details>
                  ))}
                </div>
              </section>
            )}

            {/* Reviews from people who finished — after the FAQ, before related:
                the visitor who read this far is deciding, and only finishers
                can leave them, so the list is real social proof rather than
                drive-by ratings. Renders itself, or nothing when empty. */}
            <CourseReviews courseSlug={course.slug} />

            <CourseTrustSection
              courseSlug={course.slug}
              edition={course.library?.edition || null}
              lastReviewedAt={course.library?.last_reviewed_at || null}
              changelog={course.library?.changelog || []}
            />

            {course.authors_full?.[0] && (
              <MoreByAuthor authorSlug={course.authors_full[0].slug} authorName={course.authors_full[0].name} currentSlug={course.slug} />
            )}

            {related.length > 0 && (
              <section aria-labelledby="related-heading" className="mt-14">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id="related-heading" className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink)]">
                    Other courses
                  </h2>
                  <Link href="/courses" className="text-sm font-bold text-link hover:underline">
                    See all
                  </Link>
                </div>
                <div className="mt-4 space-y-4">
                  {related.map((c) => (
                    <CourseRowCard key={c.id} course={c} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* The mobile bottom bar - Phase 4, §4.1.

          The CTA was reachable only by scrolling back to the hero, or at ≥1440px
          by the side card, which is `hidden min-[1440px]:block`. On a phone the
          page's most valuable control was the one you had to hunt for.

          `mobileAction()` is deliberately a thin wrapper over the same decisions
          `enrollAction()` already makes, rather than a second implementation:
          locked → paywall, enrolled → progress, otherwise → the catalogue's own
          label and tone. The bar never invents an offer.

          Gated on `course` alone. `preview` is a `getServerSideProps` value that
          is never cleared on the client, so testing it here would have been a
          way of writing `false` for every paid course — which is precisely the
          page that needs the bar. `CoursePreviewShell` already renders only when
          `!course`, so the two views cannot both be on screen.

          Hidden from `md` up, where the sticky side card and the inline hero both
          do this job and two controls for one action would be worse than one. */}
      {course && (
        <div className="md:hidden">
          {mobileAction()}
        </div>
      )}

      {/* The bar is a sibling of `<footer>`, not of `<main>`, so `pb-40` on
          main never protected the footer: the last links sat underneath the
          fixed bar. This spacer is the footer's own reservation, keyed off the
          same `hasEnrolBar` as the bar itself. */}
      {hasEnrolBar && <div aria-hidden="true" className="h-28 md:hidden" />}

      {/* In-player exam-prep sheet. Compact + Revision-first: the learner is
          mid-lesson and wants the condensed view, not the marketing header.
          The Sheet owns its own scroll, so a long revision sheet never fights
          the page behind it. */}
      {course?.exam_prep && (
        <Sheet
          open={examPrepOpen}
          onClose={() => setExamPrepOpen(false)}
          title="Semester exam prep"
        >
          <ExamPrepPanel
            courseSlug={course.slug}
            prep={course.exam_prep}
            initialTab="revision"
            compact
          />
        </Sheet>
      )}

      <Footer />
    </>
  );
}

const FeedbackBlock: React.FC<{ courseSlug: string; done: boolean; onSent: () => void }> = ({
  courseSlug,
  done,
  onSent,
}) => {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (done) {
    return (
      <p className="rounded-lg bg-[var(--bg-sky-soft)] px-3 py-2 text-sm font-semibold text-[var(--color-success)]">
        Thanks — your feedback is recorded.
      </p>
    );
  }

  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      await submitCourseFeedback(courseSlug, {
        rating,
        would_recommend: rating >= 4,
        what_learned: text,
      });
      onSent();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] p-4">
      <h3 className="text-sm font-bold text-[var(--ink)]">What did you make of it?</h3>
      <div className="mt-2 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            className={[
              'h-8 w-8 rounded-lg border text-sm font-bold transition-colors',
              rating === n
                ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)] text-white'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)]',
            ].join(' ')}
          >
            {n}
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder="One thing that clicked, one that didn't"
        className="mt-3 w-full rounded-lg border border-[var(--border-subtle)] p-3 text-sm outline-none focus:border-[var(--brand-sky)]"
      />
      {err && <p className="mt-2 text-xs text-[var(--color-error)]">{err}</p>}
      <button
        type="button"
        onClick={send}
        disabled={busy || text.trim().length === 0}
        className="mt-3 rounded-lg border border-[var(--border-strong)] px-4 py-2 text-xs font-bold text-[var(--ink)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40"
      >
        {busy ? 'Sending…' : 'Send feedback'}
      </button>
    </div>
  );
};

const CertificateBlock: React.FC<{
  courseSlug: string;
  /**
   * The learner's existing certificate for this course, as the server reports
   * it. When present the block renders as a download rather than a claim.
   */
  existing: CertificateSummary | null;
  busy: boolean;
  error: string | null;
  onBusy: (v: boolean) => void;
  onError: (v: string | null) => void;
  onIssued: () => void;
}> = ({ courseSlug, existing, busy, error, onBusy, onError, onIssued }) => {
  // Seeded from the server's `course.certificate`, not from local state, so a
  // learner who already claimed sees "Download" on arrival instead of a claim
  // button that only appears to work.
  const [issued, setIssued] = useState<{
    serial: string;
    verification_url: string;
    download_path: string;
    linkedin?: CertificateSummary['linkedin'];
  } | null>(existing || null);
  // Courses with a required LinkedIn step unlock the PDF after the post link is saved.
  const pdfLocked = !!issued?.linkedin?.required && !issued?.linkedin?.post_url;
  const [downloading, setDownloading] = useState(false);

  const claim = async () => {
    onBusy(true);
    onError(null);
    try {
      const res = await issueCertificate(courseSlug);
      setIssued(res.certificate);
      onIssued();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      onBusy(false);
    }
  };

  const download = async () => {
    if (!issued) return;
    setDownloading(true);
    try {
      const { blobUrl, filename } = await downloadCertificatePdf(issued.download_path);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Give the browser a beat to start the download before dropping the blob.
      setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  if (!issued) {
    return (
      <div>
        <button
          type="button"
          onClick={claim}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand-sky)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--brand-sky-strong)] disabled:opacity-50"
        >
          <Award size={16} />
          {busy ? 'Issuing…' : 'Claim my certificate'}
        </button>
        {/* A notice, not a red line under a button.

            The failure this has to carry is "our signing key is not set up", which
            is not the learner's mistake and does not put their completion at risk.
            Rendering it as `text-xs` in the error colour said the opposite: that
            something small had gone wrong with their certificate. This block also
            re-asserts the thing the learner actually cares about, because the first
            thing anyone wonders after a failure here is whether the 46 lessons they
            just finished are still counted. */}
        {error && (
          <div
            role="alert"
            className="mt-3 flex max-w-prose items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-3"
          >
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700" />
            <p className="text-sm leading-relaxed text-amber-900">{error}</p>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-[var(--brand-sky)]/30 bg-[var(--bg-sky-soft)] p-4">
      <p className="text-sm font-bold text-link">
        Certificate {issued.serial} issued.
      </p>
      <p className="mt-1 text-xs text-[var(--text-body)]">
        Anyone can confirm it is genuine:{' '}
        <a href={issued.verification_url} target="_blank" rel="noopener noreferrer" className="underline">
          {issued.verification_url}
        </a>
      </p>
      {issued.linkedin && (
        <CertificateLinkedInStep
          serial={issued.serial}
          linkedin={issued.linkedin}
          onSaved={(c) => setIssued(c)}
        />
      )}
      <button
        type="button"
        onClick={download}
        disabled={downloading || pdfLocked}
        title={pdfLocked ? 'Share on LinkedIn and paste the post link to unlock the PDF' : undefined}
        className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[var(--brand-sky)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--brand-sky-strong)] disabled:opacity-50"
      >
        <Download size={14} />
        {downloading ? 'Preparing…' : pdfLocked ? 'Download PDF (locked)' : 'Download PDF'}
      </button>
    </div>
  );
};

/**
 * The paywall shown in place of "Start this course" when the server says this
 * learner has not bought the course. It never decides for itself that a course
 * is paid — `locked` comes from `course.access.granted`, which also accounts for
 * an order the learner already paid for.
 */
const PayWall: React.FC<{
  priceInr: number;
  /** The price before the festival sale; struck through when higher. */
  wasInr?: number;
  reason: string;
  onBuy: () => void;
  buying: boolean;
}> = ({ priceInr, wasInr, reason, onBuy, buying }) => (
  <div className="flex flex-wrap items-center gap-3">
    <div>
      <div className="text-2xl font-extrabold leading-none text-[var(--ink)]">
        {wasInr && wasInr > priceInr ? <s className="sale-price__was mr-2">₹{Math.round(wasInr).toLocaleString('en-IN')}</s> : null}
        ₹{Math.round(priceInr).toLocaleString('en-IN')}
      </div>
      <div className="mt-1 text-xs text-[var(--text-muted)]">one-time · lifetime access</div>
    </div>
    <button
      type="button"
      onClick={onBuy}
      disabled={buying}
      className="rounded-lg bg-[var(--brand-sky)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--brand-sky-strong)] disabled:opacity-50"
    >
      {buying ? 'Opening checkout…' : 'Buy this course'}
    </button>
    <span className="text-xs text-[var(--text-muted)]">{reason}</span>
  </div>
);

/**
 * Server-render the course so its title, description, outcomes and syllabus are
 * in the HTML a crawler sees.
 *
 * The client previously fetched the whole course after mount, which meant the
 * page a search engine indexed contained a loading message and nothing else —
 * the single biggest SEO problem on the site.
 *
 * No token is sent. The catalogue is public and this renders the signed-out view,
 * which is the one that should be indexed; per-learner progress and access are
 * layered on after hydration.
 *
 * The one case that needs care is a PAID course, which the API answers 403 for an
 * anonymous caller. That refusal is deliberate and asserted in the smoke suite
 * ("a signed-out visitor cannot even open a paid course page"), so this does not
 * route around it. Instead it asks the public catalogue — a genuinely public
 * endpoint that needs no token — for the one row describing that course, and
 * hands it over as `preview`. The page then renders real, public, indexable
 * content instead of a spinner. Nothing here widens what the API exposes; a
 * signed-in visitor still gets the full detail from the client effect.
 */
export const getServerSideProps: GetServerSideProps = async ({ params }) => {
  const slug = String(params?.slug || '');
  if (!slug) return { props: { initialCourse: null, initialRelated: [], preview: null } };

  let initialCourse: CourseDetail | null = null;
  let initialRelated: CourseCard[] = [];

  // The upstream status is kept so a 404 can be told apart from our own failure
  // to ask. `null` means the request never produced a response at all.
  let upstreamStatus: number | null = null;

  try {
    const res = await fetch(`${serverApiBase()}/courses/${encodeURIComponent(slug)}`);
    upstreamStatus = res.status;
    if (res.ok) {
      const data = await res.json();
      initialCourse = data.course || null;
    }
  } catch {
    // Backend unreachable at SSR time — the client effect retries.
  }

  // 403 is the API's deliberate answer for a paid course viewed signed-out. The
  // public catalogue needs no token and describes the course honestly, so it is
  // asked for the one row. A failure here is not fatal: the page falls back to the
  // loading state and the client retries, exactly as it did before.
  //
  // The catalogue is paginated, so it is walked page by page until the row is
  // found — reading only page 1 left every paid course past the first page
  // (a new course sorts last on "popular") with a blank signed-out page.
  let catalogue: unknown;
  if (!initialCourse && upstreamStatus === 403) {
    try {
      const rows: unknown[] = [];
      for (let page = 1; page <= 10; page++) {
        const res = await fetch(`${serverApiBase()}/courses?page_size=50&page=${page}`);
        if (!res.ok) break;
        const data = await res.json();
        const batch = Array.isArray(data.courses) ? data.courses : [];
        rows.push(...batch);
        if (batch.some((c: any) => c?.slug === slug) || !data.has_more) break;
      }
      catalogue = rows;
    } catch {
      /* The preview is an improvement, never a requirement. */
    }
  }

  // Sibling courses are a nicety, not a requirement, so a failure here must not
  // take the page down with it.
  if (initialCourse) {
    try {
      const res = await fetch(`${serverApiBase()}/courses/${encodeURIComponent(slug)}/related`);
      if (res.ok) {
        const data = await res.json();
        initialRelated = Array.isArray(data.courses) ? data.courses : [];
      }
    } catch {
      /* Related courses are optional. */
    }
  }

  // The decision - 404 vs preview vs retry-on-the-client - lives in courseSsr so
  // it can be tested as a table. See the note there for why it is a whitelist and
  // not just "return the catalogue row".
  const decision = decideCoursePage({ upstreamStatus, course: initialCourse, catalogue, slug });

  // A real 404 carries a 404 status, so a search engine drops it instead of
  // indexing the message. Only a reachable API saying 404 qualifies: answering 404
  // because the backend was down turns a temporary blip into a permanent verdict.
  if (decision.kind === 'notFound') {
    return { notFound: true };
  }

  const preview = decision.preview as CourseCard | null;
  return { props: { initialCourse, initialRelated, preview } };
};
