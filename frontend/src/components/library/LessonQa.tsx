// ============================================================================
// Lesson Q&A (COURSE_LIBRARY_PLAN.md §10.3).
//
// Anyone can read. Enrolled learners, the course's authors and staff can ask
// and answer. An author's answers carry an "Author" mark and the author can pin
// the best ones, which then show at the top as the lesson's FAQ. Three reports
// from different people hide a post until a moderator looks at it.
// ============================================================================

import React from 'react';
import Link from 'next/link';
import { BadgeCheck, Flag, MessageCircleQuestion, Pin, Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  answerLessonQuestion,
  askLessonQuestion,
  fetchLessonQa,
  pinAnswer,
  reportAnswer,
  reportQuestion,
  type LessonQaResponse,
  type QaQuestion,
} from '@/lib/communityApi';

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * The Q&A frame: a plain section, or (in the lesson reader) a closed
 * `<details>` so the questions do not push the end of the lesson away.
 */
const Wrap: React.FC<{ collapsible?: boolean; id: string; title: React.ReactNode; children: React.ReactNode }> = ({
  collapsible,
  id,
  title,
  children,
}) =>
  collapsible ? (
    <details className="mt-10 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <summary id={id} className="focus-ring flex min-h-[56px] cursor-pointer items-center px-5">
        {title}
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  ) : (
    <section aria-labelledby={id} className="mt-10 border-t border-[var(--border-subtle)] pt-8">
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  );

export const LessonQa: React.FC<{ lessonId: string; courseSlug: string; collapsible?: boolean }> = ({
  lessonId,
  courseSlug,
  collapsible,
}) => {
  const { user } = useAuth();
  const [data, setData] = React.useState<LessonQaResponse | null>(null);
  const [ask, setAsk] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [open, setOpen] = React.useState(false);

  const load = React.useCallback(() => {
    fetchLessonQa(lessonId)
      .then(setData)
      .catch(() => setData(null));
  }, [lessonId]);
  React.useEffect(() => {
    setData(null);
    setAsk('');
    load();
  }, [load, user?.id]);

  const replace = (q: QaQuestion) => setData((d) => (d ? { ...d, questions: d.questions.map((x) => (x.id === q.id ? q : x)) } : d));

  const submitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await askLessonQuestion(lessonId, ask);
      setData((d) => (d ? { ...d, questions: [r.question, ...d.questions] } : d));
      setAsk('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post');
    } finally {
      setBusy(false);
    }
  };

  if (!data) return null;
  const count = data.questions.length;

  return (
    <Wrap
      collapsible={collapsible}
      id={`qa-${lessonId}`}
      title={
        <span className="inline-flex items-center gap-2 text-lg font-semibold text-[var(--ink)]">
          <MessageCircleQuestion size={20} aria-hidden className="text-link" /> Questions about this lesson
          <span className="text-base font-normal text-[var(--text-muted)]">({count})</span>
        </span>
      }
    >

      {data.pinned.length > 0 && (
        <div className="mt-4 space-y-3">
          {data.pinned.map((p, i) => (
            <div key={i} className="rounded-2xl border border-[var(--brand-sky)]/40 bg-[var(--bg-surface)] p-4">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-link">
                <Pin size={13} aria-hidden /> Pinned by the author
              </p>
              <p className="mt-1.5 font-bold text-[var(--ink)]">{p.question}</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--text-body)]">{p.answer}</p>
            </div>
          ))}
        </div>
      )}

      {data.can_post ? (
        <form onSubmit={submitQuestion} className="mt-5">
          <label htmlFor={`ask-${lessonId}`} className="sr-only">
            Ask a question
          </label>
          <textarea
            id={`ask-${lessonId}`}
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Stuck on something? Ask here — other learners and the author can answer."
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-base text-[var(--ink)] outline-none focus:border-[var(--brand-sky)]"
          />
          {error && <p className="mt-1 text-sm font-semibold text-danger">{error}</p>}
          <button
            type="submit"
            disabled={busy || ask.trim().length < 10}
            className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--brand-sky)] px-5 text-sm font-bold text-white disabled:opacity-50"
          >
            <Send size={15} aria-hidden /> Ask
          </button>
        </form>
      ) : (
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          {user ? (
            'Enrol in this course to ask and answer questions.'
          ) : (
            <>
              <Link href={`/login?next=/courses/${courseSlug}`} className="font-bold text-link hover:underline">
                Sign in
              </Link>{' '}
              and enrol to ask a question.
            </>
          )}
        </p>
      )}

      {count > 0 && (
        <>
          {!open && count > 2 && (
            <button type="button" onClick={() => setOpen(true)} className="mt-4 min-h-[44px] text-sm font-bold text-link hover:underline">
              Show all {count} questions
            </button>
          )}
          <ul className="mt-4 space-y-4">
            {(open ? data.questions : data.questions.slice(0, 2)).map((q) => (
              <QuestionItem key={q.id} q={q} canPost={data.can_post} isAuthor={data.is_author} signedIn={!!user} onChange={replace} />
            ))}
          </ul>
        </>
      )}
    </Wrap>
  );
};

const QuestionItem: React.FC<{
  q: QaQuestion;
  canPost: boolean;
  isAuthor: boolean;
  signedIn: boolean;
  onChange: (q: QaQuestion) => void;
}> = ({ q, canPost, isAuthor, signedIn, onChange }) => {
  const [reply, setReply] = React.useState('');
  const [showReply, setShowReply] = React.useState(false);
  const [reported, setReported] = React.useState<Set<string>>(new Set());

  const send = async () => {
    try {
      const r = await answerLessonQuestion(q.id, reply);
      onChange(r.question);
      setReply('');
      setShowReply(false);
    } catch {
      /* the button stays enabled to retry */
    }
  };

  const flag = async (kind: 'q' | 'a', id: string) => {
    try {
      if (kind === 'q') await reportQuestion(id);
      else await reportAnswer(id);
      setReported((s) => new Set(s).add(id));
    } catch {
      /* ignore */
    }
  };

  return (
    <li className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <p className="text-xs text-[var(--text-muted)]">
        <span className="font-bold text-[var(--ink)]">{q.user_name}</span> · {when(q.created_at)}
      </p>
      <p className="mt-1 whitespace-pre-line text-base text-[var(--ink)]">{q.body}</p>
      {q.answers.length > 0 && (
        <ul className="mt-3 space-y-3 border-l-2 border-[var(--border-subtle)] pl-4">
          {q.answers.map((a) => (
            <li key={a.id}>
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <span className="font-bold text-[var(--ink)]">{a.user_name}</span>
                {a.is_author && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-signal-soft px-2 py-0.5 text-[13px] font-semibold text-link">
                    <BadgeCheck size={12} aria-hidden /> Author
                  </span>
                )}
                {a.is_staff && !a.is_author && <span className="rounded-full bg-[var(--bg-surface-hover)] px-2 py-0.5 text-[13px] font-semibold">TiEEdu team</span>}
                {a.pinned && (
                  <span className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-link">
                    <Pin size={11} aria-hidden /> Pinned
                  </span>
                )}
                · {when(a.created_at)}
              </p>
              <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-[var(--text-body)]">{a.body}</p>
              <div className="mt-1 flex gap-3">
                {isAuthor && (
                  <button
                    type="button"
                    onClick={() => pinAnswer(a.id).then((r) => onChange(r.question)).catch(() => undefined)}
                    className="min-h-[32px] text-xs font-bold text-link hover:underline"
                  >
                    {a.pinned ? 'Unpin' : 'Pin as lesson FAQ'}
                  </button>
                )}
                {signedIn && !a.mine && (
                  <button
                    type="button"
                    disabled={a.reported_by_me || reported.has(a.id)}
                    onClick={() => flag('a', a.id)}
                    className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-danger disabled:opacity-60"
                  >
                    <Flag size={11} aria-hidden /> {a.reported_by_me || reported.has(a.id) ? 'Reported' : 'Report'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap gap-3">
        {canPost && (
          <button type="button" onClick={() => setShowReply((v) => !v)} className="min-h-[36px] text-sm font-bold text-link hover:underline">
            Answer
          </button>
        )}
        {signedIn && !q.mine && (
          <button
            type="button"
            disabled={q.reported_by_me || reported.has(q.id)}
            onClick={() => flag('q', q.id)}
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-danger disabled:opacity-60"
          >
            <Flag size={12} aria-hidden /> {q.reported_by_me || reported.has(q.id) ? 'Reported' : 'Report'}
          </button>
        )}
      </div>
      {showReply && (
        <div className="mt-2">
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            rows={3}
            maxLength={4000}
            aria-label="Your answer"
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand-sky)]"
          />
          <button
            type="button"
            onClick={send}
            disabled={reply.trim().length < 4}
            className="mt-1.5 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[var(--brand-sky)] px-4 text-sm font-bold text-white disabled:opacity-50"
          >
            <Send size={14} aria-hidden /> Post answer
          </button>
        </div>
      )}
    </li>
  );
};
