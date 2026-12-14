import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ListChecks, Check, X, Lock, FileText } from 'lucide-react';
import { ContentBlockRenderer } from '@/components/blocks/ContentBlockRenderer';
import { TrackedVideoPlayer } from '@/components/courses/TrackedVideoPlayer';
import { LessonGlossary, SimpleSummary, lessonPlainText } from '@/components/reader/LessonExtras';
import { LessonQa } from '@/components/library/LessonQa';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { reportLessonProgress, submitLessonQuiz, type GradedQuizResponse } from '@/lib/coursesApi';
import type {
  CourseLessonView,
  CourseQuizQuestion,
  CourseQuizOutcome,
  CourseLessonBlock,
  LessonProgressResponse,
  LessonCompletionState,
  VideoProvider,
} from '@/types';

const BEAT_MS = 5000;

/**
 * A lesson the server actually opened: it carries blocks, a video, or a quiz.
 * `provider` and `video_id` matter as much as `embed_url` — the tracked player
 * needs to know which player's API to talk to.
 */
export const isOpenLesson = (
  l: CourseLessonView
): l is CourseLessonView & {
  blocks?: CourseLessonBlock[];
  video?: {
    provider?: VideoProvider;
    video_id?: string;
    embed_url?: string;
    url: string;
    title: string;
    duration_minutes?: number;
  } | null;
  quiz?: {
    id: string;
    question_count: number;
    passing_percent: number;
    questions?: CourseQuizQuestion[];
  } | null;
} => 'blocks' in l || 'video' in l || 'quiz' in l;

/**
 * The body of one lesson inside the lesson reader
 * (`pages/courses/[slug]/learn/[lessonId].tsx`): video, content blocks, quiz,
 * the words list and questions. The reader page owns the title, the top bar,
 * the reading settings and the one Previous / Next bar, so none of that is here.
 */
export const LessonPlayer: React.FC<{
  lesson: CourseLessonView;
  courseSlug: string;
  /** True when the server will accept a progress/quiz write for this lesson. */
  canSubmit: boolean;
  /**
   * Apply server-returned lesson/course state. A heartbeat carries the full
   * `LessonProgressResponse`; a graded quiz carries the same `lesson` +
   * `progress` pair — that pair is what flips `is_complete`, so both routes go
   * through here rather than the quiz response being dropped on the floor.
   */
  onProgress: (p: Pick<LessonProgressResponse, 'lesson' | 'progress'>, lessonId?: number | string) => void;
  /** Re-fetch the lesson after a state change (e.g. a graded quiz). */
  onLessonUpdated: () => void;
  onSignInRequired: () => void;
  /** The course glossary; terms that appear in this lesson are listed under it. */
  glossary?: { term: string; meaning: string }[];
}> = ({ lesson, courseSlug, glossary, canSubmit, onProgress, onLessonUpdated, onSignInRequired }) => {
  const beatTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastBeatAt = useRef<number>(0);
  const [playing, setPlaying] = useState(false);
  const [rejectedNote, setRejectedNote] = useState<string | null>(null);
  const [beatError, setBeatError] = useState<string | null>(null);

  /**
   * The playhead and player duration, held in refs because the heartbeat reads
   * them on a timer rather than on render. `reportedDuration` is the real
   * duration the player reports (not a value we invented); the server still
   * bounds it, and `positionSeconds` is only ever a resume hint.
   */
  const reportedDuration = useRef<number>(0);
  const positionSeconds = useRef<number>(0);

  const state = lesson.state as LessonCompletionState;

  /**
   * A lesson with neither a video nor a quiz is gated on the learner actually
   * spending time reading it. Nothing on screen should have to be clicked for
   * that to progress, so the same heartbeat runs automatically while the lesson
   * is on screen. Video lessons are driven by real playback instead.
   */
  const readGated = (state?.requirements || []).some((r) => r.key === 'read' && !r.met);

  // One question at a time on phones: a long list of questions is the hardest
  // thing in a lesson to do on a small screen.
  const isMobile = useMediaQuery('(max-width: 767px)');

  // ---- watch-time heartbeats -------------------------------------------------
  // The player reports its own real duration and playhead, so this reflects
  // actual playback. The credit itself is still the server's to grant: it clamps
  // the delta against real elapsed time and the duration against the author's
  // estimate, and tells us how much it threw away — which we surface.
  const beat = useCallback(
    async (deltaSeconds: number) => {
      if (!canSubmit) return;
      setBeatError(null);
      try {
        const res = await reportLessonProgress(lesson.id, {
          delta_seconds: Math.max(0, Math.round(deltaSeconds)),
          duration_seconds: Math.round(reportedDuration.current),
          position_seconds: Math.round(positionSeconds.current),
        });
        // The lesson id travels with the response: a heartbeat is a round-trip,
        // so by the time it lands the student may be reading a different lesson.
        onProgress(res, lesson.id);
        if (typeof res.position_seconds === 'number') {
          positionSeconds.current = res.position_seconds;
        }
        if (res.rejected_seconds > 0) {
          setRejectedNote(
            `We credited ${Math.round(res.credited_seconds)}s and ignored ${Math.round(
              res.rejected_seconds
            )}s of the extra time — progress is capped at real time.`
          );
        } else {
          setRejectedNote(null);
        }
      } catch (e) {
        const msg = (e as Error).message;
        if (/sign in/i.test(msg)) onSignInRequired();
        else setBeatError(msg);
      }
    },
    [lesson.id, canSubmit, onProgress, onSignInRequired]
  );

  useEffect(() => {
    const running = (playing || readGated) && canSubmit;
    if (!running) {
      if (beatTimer.current) {
        clearInterval(beatTimer.current);
        beatTimer.current = null;
      }
      return;
    }
    lastBeatAt.current = Date.now();
    beatTimer.current = setInterval(() => {
      const now = Date.now();
      const delta = (now - lastBeatAt.current) / 1000;
      lastBeatAt.current = now;
      void beat(Math.min(delta, 20));
    }, BEAT_MS);
    return () => {
      if (beatTimer.current) clearInterval(beatTimer.current);
      beatTimer.current = null;
    };
  }, [playing, readGated, canSubmit, beat]);

  // A tab switch must not silently drop the seconds already earned. Flush the
  // pending beat so the watch time (and the resume point) is banked before the
  // page goes away. Also on unmount: moving between lessons tears this down
  // without ever hiding the document.
  useEffect(() => {
    const flush = () => {
      if (!canSubmit) return;
      if (!(playing || readGated)) return;
      const delta = (Date.now() - lastBeatAt.current) / 1000;
      if (delta <= 1) return;
      lastBeatAt.current = Date.now();
      void beat(Math.min(delta, 20));
    };
    const onVisibility = () => {
      if (document.hidden) flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      flush();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [playing, readGated, canSubmit, beat]);

  if (!state) return null;

  if (!isOpenLesson(lesson)) {
    return <LockNotice courseSlug={courseSlug} lesson={lesson} />;
  }

  const quiz = lesson.quiz;
  const video = lesson.video;
  const blockList: CourseLessonBlock[] = lesson.blocks || [];

  return (
    <article>
      <SimpleSummary text={'simple_summary' in lesson ? lesson.simple_summary : null} />

      {state.is_complete && (
        <Banner tone="success" icon={<Check size={15} strokeWidth={3} />}>
          Lesson complete. Nice work.
        </Banner>
      )}

      {video?.embed_url && video.provider && (
        <section className="mb-6">
          <TrackedVideoPlayer
            provider={video.provider}
            embedUrl={video.embed_url}
            title={video.title || lesson.title}
            watchedSeconds={state.video_watched_seconds || 0}
            durationSeconds={state.video_duration_seconds || 0}
            positionSeconds={state.video_position_seconds || 0}
            watchPercent={state.video_percent || 0}
            requiredPercent={state.watch_required_percent || 90}
            isComplete={state.video_ok}
            canSubmit={canSubmit}
            onSignInRequired={onSignInRequired}
            onPlayingChange={setPlaying}
            onTimeUpdate={(position, duration) => {
              if (duration > 0) reportedDuration.current = duration;
              positionSeconds.current = position;
            }}
          />
          {rejectedNote && (
            <p className="mt-2 rounded-lg bg-[var(--bg-sky-soft)] px-3 py-2 text-sm leading-relaxed text-link">
              {rejectedNote}
            </p>
          )}
          {beatError && <p className="mt-2 text-sm text-[var(--color-error)]">{beatError}</p>}
        </section>
      )}

      {blockList.length > 0 && (
        <section className="mb-8 space-y-5">
          {blockList.map((block) => (
            /* `data-block` lets the reader's CSS scale and calm each block
               without changing how blocks look elsewhere (vaults, guides). */
            <div key={block.id} data-block={block.block_type}>
              <ContentBlockRenderer block={block} />
            </div>
          ))}
        </section>
      )}

      {quiz?.questions && quiz.questions.length > 0 && (
        <QuizForm
          lessonId={lesson.id}
          quizId={quiz.id}
          questions={quiz.questions}
          passingPercent={quiz.passing_percent}
          alreadyPassed={state.quiz_ok}
          onGraded={(res) => {
            // The graded response carries the authoritative lesson state. Apply
            // it now so `is_complete` flips and Next unlocks here; the course
            // re-fetch follows for the outline rows and their lock flags.
            onProgress(res, lesson.id);
            onLessonUpdated();
          }}
          onSignInRequired={onSignInRequired}
          oneAtATime={isMobile}
        />
      )}

      {(glossary?.length || 0) > 0 && (
        <LessonGlossary
          glossary={glossary!}
          lessonText={lessonPlainText(blockList, [lesson.title, lesson.summary || ''])}
        />
      )}

      {readGated && canSubmit && (
        <p className="mb-6 flex items-center gap-2 rounded-lg bg-[var(--bg-sky-soft)] px-3 py-2 text-sm leading-relaxed text-link">
          <FileText size={15} className="shrink-0" />
          {state.read_percent >= 90
            ? 'Nearly there — keep reading to finish this lesson.'
            : 'This lesson counts the time you spend on it. Keep this tab open and reading; switching away stops the clock.'}
        </p>
      )}

      <LessonQa lessonId={lesson.id} courseSlug={courseSlug} collapsible />
    </article>
  );
};

// --- quiz -------------------------------------------------------------------

const QuizForm: React.FC<{
  lessonId: string;
  quizId: string;
  questions: CourseQuizQuestion[];
  passingPercent: number;
  alreadyPassed: boolean;
  /** Called after an attempt has been graded, so the parent can refresh state. */
  onGraded: (res: GradedQuizResponse) => void;
  onSignInRequired: () => void;
  /** Phones show one question at a time; desktop keeps the full list. */
  oneAtATime?: boolean;
}> = ({ lessonId, questions, passingPercent, alreadyPassed, onGraded, onSignInRequired, oneAtATime = false }) => {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [outcome, setOutcome] = useState<CourseQuizOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Focus mode: which question is on screen. Reset with the answers so a retry
  // starts at question one again.
  const [focusedQ, setFocusedQ] = useState(0);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await submitLessonQuiz(lessonId, answers);
      setOutcome(res.result);
      onGraded(res);
    } catch (e) {
      const msg = (e as Error).message;
      if (/sign in/i.test(msg)) onSignInRequired();
      else setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const answeredAll = questions.every((q) => answers[q.id] !== undefined);

  return (
    <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="mb-4 flex items-center gap-2">
        <ListChecks size={17} className="text-link" />
        <h3 className="text-base font-bold text-[var(--ink)]">
          {questions.length} questions
        </h3>
        <span className="text-xs text-[var(--text-muted)]">
          {passingPercent}% to pass
        </span>
      </div>

      {outcome ? (
        <div>
          <div
            className={[
              'rounded-xl px-4 py-3 text-sm font-bold',
              outcome.passed
                ? 'bg-[var(--bg-sky-soft)] text-[var(--color-success)]'
                : 'bg-[var(--color-error)]/5 text-[var(--color-error)]',
            ].join(' ')}
          >
            You scored {outcome.score_percent}%.{' '}
            {outcome.passed
              ? 'Passed — this lesson is done.'
              : `You need ${passingPercent}%. Have another go.`}
            {outcome.is_best_attempt && !outcome.passed && ` Best so far: ${outcome.best_percent}%.`}
          </div>

          <ol className="mt-4 space-y-4">
            {outcome.results.map((r, i) => (
              <li key={r.id} className="rounded-lg border border-[var(--border-subtle)] p-3">
                <p className="text-sm font-semibold text-[var(--ink)]">
                  {i + 1}. {r.prompt}
                </p>
                <p
                  className={[
                    'mt-1.5 flex items-center gap-1.5 text-xs font-bold',
                    r.correct ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]',
                  ].join(' ')}
                >
                  {r.correct ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}
                  {r.correct
                    ? 'Correct'
                    : `Correct answer: ${questions[i]?.options?.[r.correct_index] ?? '—'}`}
                </p>
                {r.explanation && (
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-body)]">
                    {r.explanation}
                  </p>
                )}
              </li>
            ))}
          </ol>

          {!outcome.passed && (
            <button
              type="button"
              onClick={() => { setOutcome(null); setAnswers({}); setFocusedQ(0); }}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border-strong)] px-4 py-2 text-xs font-bold text-[var(--ink)] hover:bg-[var(--bg-surface-hover)]"
            >
              Try again
            </button>
          )}
        </div>
      ) : (
        <div>
          {oneAtATime ? (
            <>
              <p className="mb-3 text-[15px] text-[var(--text-muted)]">
                Question {focusedQ + 1} of {questions.length}
              </p>
              {(() => {
                const q = questions[focusedQ];
                if (!q) return null;
                return (
                  <fieldset key={q.id} className="last:mb-0">
                    <legend className="mb-3 text-[17px] font-semibold leading-snug text-[var(--ink)]">
                      {focusedQ + 1}. {q.prompt}
                    </legend>
                    <div className="space-y-1.5">
                      {q.options.map((opt, oi) => {
                        const selected = answers[q.id] === oi;
                        return (
                          <label
                            key={oi}
                            className={[
                              'flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-base transition-colors',
                              selected
                                ? 'border-[var(--brand-sky)] bg-[var(--brand-sky-soft)]'
                                : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                            ].join(' ')}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              checked={selected}
                              onChange={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                              className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand-sky)]"
                            />
                            <span className="text-[var(--text-body)]">{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })()}

              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setFocusedQ((i) => Math.max(0, i - 1))}
                  disabled={focusedQ === 0}
                  className="focus-ring min-h-[44px] rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm font-bold text-[var(--ink)] disabled:opacity-40"
                >
                  Back
                </button>
                {focusedQ < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setFocusedQ((i) => Math.min(questions.length - 1, i + 1))}
                    disabled={answers[questions[focusedQ]?.id] === undefined}
                    className="focus-ring min-h-[44px] flex-1 rounded-lg bg-[var(--brand-sky)] px-4 py-2 text-base font-bold text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next question
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={submit}
                    disabled={!answeredAll || busy}
                    className="focus-ring min-h-[44px] flex-1 rounded-lg bg-[var(--brand-sky)] px-4 py-2 text-base font-bold text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy ? 'Marking…' : alreadyPassed ? 'Submit again' : 'Submit answers'}
                  </button>
                )}
              </div>
              {focusedQ === questions.length - 1 && !answeredAll && (
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  Answer every question to submit — use Back to fill any you skipped.
                </p>
              )}
            </>
          ) : (
            questions.map((q, qi) => (
              <fieldset key={q.id} className="mb-5 last:mb-0">
                <legend className="mb-3 text-[17px] font-semibold leading-snug text-[var(--ink)]">
                  {qi + 1}. {q.prompt}
                </legend>
                <div className="space-y-1.5">
                  {q.options.map((opt, oi) => {
                    const selected = answers[q.id] === oi;
                    return (
                      <label
                        key={oi}
                        className={[
                          'flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-base transition-colors',
                          selected
                            ? 'border-[var(--brand-sky)] bg-[var(--brand-sky-soft)]'
                            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                        ].join(' ')}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={selected}
                          onChange={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                          className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand-sky)]"
                        />
                        <span className="text-[var(--text-body)]">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))
          )}

          {error && <p className="mb-3 text-xs text-[var(--color-error)]">{error}</p>}

          {!oneAtATime && (
            <>
              <button
                type="button"
                onClick={submit}
                disabled={!answeredAll || busy}
                className="rounded-lg bg-[var(--brand-sky)] px-4 py-2 text-base font-bold text-[var(--ink)] transition-colors hover:bg-[var(--brand-sky-strong)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? 'Marking…' : alreadyPassed ? 'Submit again' : 'Submit answers'}
              </button>
              {!answeredAll && (
                <p className="mt-2 text-xs text-[var(--text-muted)]">Answer every question to submit.</p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};

// --- shared bits ------------------------------------------------------------

const Banner: React.FC<{ tone: 'success'; icon: React.ReactNode; children: React.ReactNode }> = ({
  tone,
  icon,
  children,
}) => (
  <div
    className={[
      'mb-5 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold',
      tone === 'success' ? 'bg-[var(--bg-sky-soft)] text-[var(--color-success)]' : '',
    ].join(' ')}
  >
    {icon}
    {children}
  </div>
);

const LockNotice: React.FC<{ courseSlug: string; lesson: CourseLessonView }> = ({ lesson }) => (
  <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center">
    <Lock size={22} className="mx-auto text-[var(--text-light)]" />
    <h3 className="mt-3 text-base font-bold text-[var(--ink)]">{lesson.title}</h3>
    <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
      This lesson unlocks when you finish the one before it. That order is the point — it is what
      the progress on your certificate is based on.
    </p>
  </div>
);
