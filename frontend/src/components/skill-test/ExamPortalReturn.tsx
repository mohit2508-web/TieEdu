import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { fetchMyAttemptsForSkillApi, type SkillTestAttempt } from '@/lib/skillTestApi';

/**
 * E8b: the student comes back from TiEEdu Exam (exam.tieedu.in) after
 * submitting. The result arrives from TiEEdu Exam a few seconds later, so this
 * waits for it and then links to the usual result page.
 */
const POLL_MS = 4000;
const GIVE_UP_MS = 3 * 60_000;

export function ExamPortalReturn({ slug }: { slug: string }) {
  const [attempt, setAttempt] = useState<SkillTestAttempt | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const since = useRef(Date.now() - 30 * 60_000);

  useEffect(() => {
    let stop = false;
    const startedAt = Date.now();
    const look = async () => {
      try {
        const list = await fetchMyAttemptsForSkillApi(slug);
        const fresh = [...list].reverse().find((a: any) => a.examPortal && Date.parse(a.submittedAt || a.created_at) >= since.current);
        if (fresh) {
          if (!stop) setAttempt(fresh);
          return;
        }
      } catch {
        /* try again */
      }
      if (Date.now() - startedAt > GIVE_UP_MS) {
        if (!stop) setGaveUp(true);
        return;
      }
      if (!stop) setTimeout(look, POLL_MS);
    };
    void look();
    return () => {
      stop = true;
    };
  }, [slug]);

  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-signal-soft text-link" aria-hidden>
        ✓
      </div>
      <h1 className="mt-4 text-2xl font-bold text-heading">Test submitted on TiEEdu Exam</h1>
      {attempt ? (
        <>
          <p className="mt-2 text-sm text-text-light" data-testid="portal-result">
            You scored {attempt.score}%. Your certificate and topic report are ready.
          </p>
          <Link href={`/skill-test/${encodeURIComponent(slug)}/result/${encodeURIComponent(attempt.id)}`} className="mt-6 block w-full rounded-full bg-signal py-3.5 text-sm font-semibold text-on-primary hover:bg-signal transition-colors">
            See your result
          </Link>
        </>
      ) : gaveUp ? (
        <p className="mt-2 text-sm text-text-light">
          Your result is taking longer than usual. It will appear under <Link href="/skill-test/my-certificates" className="text-link underline">My certificates</Link> and in your skill passport as soon as it arrives. You do not need to take the test again.
        </p>
      ) : (
        <p className="mt-2 text-sm text-text-light" role="status">
          Getting your result from TiEEdu Exam… this usually takes a few seconds.
        </p>
      )}
    </main>
  );
}
