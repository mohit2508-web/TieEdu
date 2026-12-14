import React from 'react';
import Link from 'next/link';
import { fetchLesson } from '@/lib/coursesApi';
import { lessonHref } from '@/components/courses/CourseUi';
import type { CourseModule, CourseLessonView, CourseQuizQuestion } from '@/types';

const cleanModuleTitle = (t: string) => t.replace(/^Module\s+\d+\s*[—–:-]\s*/i, '');

/**
 * "Your path through the course": the modules as a numbered route, so a
 * visitor sees the whole journey at a glance. Scrolls sideways when a course
 * has many modules; the learner's current module is marked.
 */
export const CoursePathSection: React.FC<{ modules: CourseModule[]; currentModuleId?: string | null }> = ({
  modules,
  currentModuleId,
}) => {
  if (modules.length < 2) return null;
  return (
    <section aria-labelledby="path-heading" className="mt-16">
      <h2 id="path-heading" className="font-publisher text-[28px] font-semibold leading-tight text-[var(--ink)] sm:text-[32px]">
        Your path through the course
      </h2>
      <p className="mt-1 text-[17px] text-[var(--text-muted)]">
        {modules.length} modules, taken in order. Each ends with a short test.
      </p>
      <ol className="mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 [scrollbar-width:thin]">
        {modules.map((m, i) => {
          const current = m.id === currentModuleId;
          const lessons = (m.lessons || []).length;
          return (
            <li key={m.id} className="relative w-[220px] flex-none snap-start">
              {i < modules.length - 1 && (
                <span aria-hidden="true" className="absolute left-[54px] right-[-16px] top-[26px] border-t-2 border-dashed border-[var(--border-strong)]" />
              )}
              <span
                className={[
                  'relative flex h-[52px] w-[52px] items-center justify-center rounded-full font-display text-lg font-bold',
                  current || (!currentModuleId && i === 0)
                    ? 'bg-[var(--brand-sky)] text-[var(--ink)]'
                    : i === modules.length - 1
                      ? 'bg-[var(--brand-ink)] text-white'
                      : 'border-2 border-[var(--ink)] bg-[var(--bg-surface)] text-[var(--ink)]',
                ].join(' ')}
              >
                {i + 1}
              </span>
              <p className="mt-3 font-display text-[17px] font-semibold leading-snug text-[var(--ink)]">{cleanModuleTitle(m.title)}</p>
              <p className="mt-1 text-[15px] text-[var(--text-muted)]">
                {current ? 'You are here · ' : ''}
                {lessons} {lessons === 1 ? 'lesson' : 'lessons'}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

/**
 * "See how a lesson feels": the first lesson's real quick-check question.
 * Answers are only graded inside the lesson, so this shows the question and
 * its options and takes the visitor into the lesson to answer it.
 */
export const LessonPreviewSection: React.FC<{ courseSlug: string; lesson: CourseLessonView | null }> = ({ courseSlug, lesson }) => {
  const [question, setQuestion] = React.useState<CourseQuizQuestion | null>(null);
  // Quiz questions only reach signed-in learners; everyone else sees the
  // lesson's plain-words summary instead.
  const simple = lesson && 'simple_summary' in lesson ? (lesson as { simple_summary?: string | null }).simple_summary || '' : '';
  const [picked, setPicked] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (!lesson) return;
    let alive = true;
    fetchLesson(String(lesson.id))
      .then((r) => {
        const q = (r.lesson as { quiz?: { questions?: CourseQuizQuestion[] } }).quiz?.questions?.[0];
        if (alive && !r.locked && q) setQuestion(q);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [lesson]);

  if (!lesson) return null;
  const href = lessonHref(courseSlug, lesson.id);

  return (
    <section aria-labelledby="preview-heading" className="mt-16">
      <div className="flex flex-wrap items-center gap-9 rounded-[26px] bg-[var(--brand-ink)] p-6 text-[rgb(var(--rgb-on-hero))] sm:p-9">
        <div className="min-w-0 flex-[1_1_340px]">
          <h2 id="preview-heading" className="font-publisher text-[28px] font-semibold leading-tight text-[rgb(var(--rgb-on-hero))] sm:text-[32px]">
            See how a lesson feels
          </h2>
          <p className="mt-3 text-[17px] text-[rgb(var(--rgb-on-hero-muted))]">
            Short lessons in plain words, a real example, and a quick check at the end. Start with “{lesson.title}”.
          </p>
          <Link
            href={href}
            className="focus-ring mt-5 inline-flex min-h-[48px] items-center rounded-xl bg-[var(--brand-sky)] px-6 font-display text-base font-semibold text-[var(--ink)]"
          >
            Open lesson 1
          </Link>
        </div>
        {!question && (simple || lesson.summary) && (
          <div className="min-w-0 flex-[1_1_420px] rounded-2xl bg-[var(--bg-app)] p-5 text-[var(--ink)] shadow-[0_20px_40px_rgb(0_0_0/0.2)] sm:p-6">
            <p className="text-sm text-[var(--text-muted)]">Lesson 1 · In simple words</p>
            <p className="mt-1 font-display text-lg font-semibold leading-snug">{lesson.title}</p>
            <p className="mt-3 text-[17px] leading-relaxed text-[var(--text-body)]">{simple || lesson.summary}</p>
            <p className="mt-4 text-[15px] text-[var(--text-muted)]">Every lesson ends with a short quick check.</p>
          </div>
        )}
        {question && (
          <div className="min-w-0 flex-[1_1_420px] rounded-2xl bg-[var(--bg-app)] p-5 text-[var(--ink)] shadow-[0_20px_40px_rgb(0_0_0/0.2)] sm:p-6">
            <p className="text-sm text-[var(--text-muted)]">Lesson 1 · Quick check</p>
            <p className="mt-1 font-display text-lg font-semibold leading-snug">{question.prompt}</p>
            <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label="Answer options">
              {question.options.map((o, i) => (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={picked === i}
                  onClick={() => setPicked(i)}
                  className={[
                    'focus-ring min-h-[48px] rounded-xl border px-4 py-2 text-left text-base',
                    picked === i
                      ? 'border-2 border-[var(--brand-ink)] bg-[rgb(var(--rgb-secondary-soft))] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
                  ].join(' ')}
                >
                  {o}
                </button>
              ))}
            </div>
            {picked !== null && (
              <p className="mt-3 text-[15px]">
                <Link href={href} className="font-semibold text-link underline">
                  Check your answer in the lesson
                </Link>
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
