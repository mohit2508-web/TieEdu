// ============================================================================
// "Find my course" (COURSE_LIBRARY_PLAN.md §10.1).
//
// Three questions — what you want, where you are, how much time you have —
// then one recommended course and a couple of alternatives, read from the real
// catalogue with the same filters the rail uses. When nothing matches, the
// filters relax one at a time (time first, then level) and the guide says so,
// rather than showing an empty result.
// ============================================================================

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';
import { fetchCourseCatalog } from '@/lib/coursesApi';
import { catalogQueryFor } from '@/lib/catalogState';
import { EMPTY_CATALOG_FILTERS, type CatalogFilters, type CourseCard } from '@/types';
import type { CategoryNode } from '@/types/library';
import { CourseRowCard } from '@/components/courses/CourseUi';

interface Goal {
  id: string;
  label: string;
  /** Category that must exist for the option to show; empty = always. */
  needs?: string;
  filters: Partial<CatalogFilters>;
  path?: string;
}

const GOALS: Goal[] = [
  { id: 'exams', label: 'Pass my university exams', needs: 'academic', filters: { cat: ['academic'] }, path: '/learn/academic' },
  { id: 'job', label: 'Get placed / get a job', filters: { ctype: ['career'] }, path: '/learn/professional' },
  { id: 'ai', label: 'Understand and use AI', needs: 'ai', filters: { cat: ['ai'] }, path: '/learn/ai' },
  { id: 'code', label: 'Learn to code', needs: 'programming', filters: { cat: ['programming'] }, path: '/learn/programming' },
  { id: 'tools', label: 'Learn a tool for work', needs: 'tools', filters: { cat: ['tools'] }, path: '/learn/tools' },
  { id: 'mind', label: 'Understand how people think', needs: 'mind', filters: { cat: ['mind'] }, path: '/learn/mind' },
  { id: 'life', label: 'Biology and biotech', needs: 'life-sciences', filters: { cat: ['life-sciences'] }, path: '/learn/life-sciences' },
  { id: 'grow', label: 'Grow at work', needs: 'professional', filters: { cat: ['professional'] }, path: '/learn/professional' },
  { id: 'curious', label: 'Just curious — something simple', filters: { audience: ['lifelong'] } },
];

const LEVELS = [
  { id: 'beginner', label: 'I am completely new to it' },
  { id: 'intermediate', label: 'I know the basics' },
  { id: 'advanced', label: 'I have real experience' },
];

const TIME = [
  { id: 'short', label: 'Under 2 hours a week', duration: ['short'] },
  { id: 'some', label: '2-5 hours a week', duration: ['short', 'medium'] },
  { id: 'lots', label: 'More than 5 hours a week', duration: [] as string[] },
];

export const FindMyCourse: React.FC<{ open: boolean; onClose: () => void; categories: CategoryNode[] }> = ({ open, onClose, categories }) => {
  const [step, setStep] = React.useState(0);
  const [goal, setGoal] = React.useState<Goal | null>(null);
  const [level, setLevel] = React.useState<string | null>(null);
  const [, setTime] = React.useState<(typeof TIME)[number] | null>(null);
  const [result, setResult] = React.useState<{ courses: CourseCard[]; relaxed: string | null; query: string } | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setStep(0);
    setGoal(null);
    setLevel(null);
    setTime(null);
    setResult(null);
  }, [open]);

  const have = new Set(categories.map((c) => c.slug));
  const goals = GOALS.filter((g) => !g.needs || have.has(g.needs) || categories.length === 0);

  const run = async (g: Goal, lv: string, t: (typeof TIME)[number]) => {
    setLoading(true);
    const base: CatalogFilters = { ...EMPTY_CATALOG_FILTERS, ...g.filters } as CatalogFilters;
    const attempts: { f: CatalogFilters; relaxed: string | null }[] = [
      { f: { ...base, level: [lv], duration: t.duration }, relaxed: null },
      { f: { ...base, level: [lv] }, relaxed: 'We had nothing that short, so these may take longer.' },
      { f: { ...base }, relaxed: 'We had nothing at your exact level yet, so these are the closest.' },
    ];
    for (const a of attempts) {
      try {
        const r = await fetchCourseCatalog({ ...a.f });
        if (r.courses.length) {
          setResult({ courses: r.courses.slice(0, 3), relaxed: a.relaxed, query: catalogQueryFor(a.f) });
          setLoading(false);
          setStep(3);
          return;
        }
      } catch {
        break;
      }
    }
    setResult({ courses: [], relaxed: null, query: catalogQueryFor(base) });
    setLoading(false);
    setStep(3);
  };

  if (!open) return null;
  const opt =
    'flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-left text-base font-bold text-[var(--ink)] transition-colors hover:border-[var(--brand-sky)] focus-ring';

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Find my course">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/45" />
      <div className="absolute inset-x-0 bottom-0 mx-auto max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-[var(--bg-surface)] p-6 pb-[calc(1.5rem+var(--safe-bottom,0px))] sm:inset-0 sm:m-auto sm:h-fit sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-link">
            <Compass size={15} aria-hidden /> Find my course {step < 3 ? `· ${step + 1} of 3` : ''}
          </p>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--bg-surface-hover)]">
            <X size={18} />
          </button>
        </div>
        {step < 3 && (
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--bg-surface-hover)]">
            <div className="h-full rounded-full bg-[var(--brand-sky)] transition-all" style={{ width: `${((step + 1) / 3) * 100}%` }} />
          </div>
        )}

        {step === 0 && (
          <>
            <h2 className="mt-5 font-display text-2xl font-bold text-[var(--ink)]">What do you want to do?</h2>
            <div className="mt-4 space-y-2">
              {goals.map((g) => (
                <button key={g.id} type="button" className={opt} onClick={() => { setGoal(g); setStep(1); }}>
                  {g.label} <ArrowRight size={18} aria-hidden className="text-link" />
                </button>
              ))}
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h2 className="mt-5 font-display text-2xl font-bold text-[var(--ink)]">Where are you now?</h2>
            <div className="mt-4 space-y-2">
              {LEVELS.map((l) => (
                <button key={l.id} type="button" className={opt} onClick={() => { setLevel(l.id); setStep(2); }}>
                  {l.label} <ArrowRight size={18} aria-hidden className="text-link" />
                </button>
              ))}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="mt-5 font-display text-2xl font-bold text-[var(--ink)]">How much time can you give?</h2>
            <div className="mt-4 space-y-2">
              {TIME.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={opt}
                  disabled={loading}
                  onClick={() => {
                    setTime(t);
                    if (goal && level) void run(goal, level, t);
                  }}
                >
                  {t.label} <ArrowRight size={18} aria-hidden className="text-link" />
                </button>
              ))}
            </div>
            {loading && <p className="mt-3 text-sm text-[var(--text-muted)]">Finding the best match…</p>}
          </>
        )}
        {step === 3 && result && (
          <>
            <h2 className="mt-5 font-display text-2xl font-bold text-[var(--ink)]">
              {result.courses.length ? 'Start here' : 'Nothing yet — but it is on our list'}
            </h2>
            {result.relaxed && <p className="mt-1 text-sm text-[var(--text-muted)]">{result.relaxed}</p>}
            {result.courses.length > 0 ? (
              <div className="mt-4 space-y-3" onClick={onClose}>
                {result.courses.map((c, i) => (
                  <div key={c.id}>
                    {i === 1 && <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-widest text-[var(--text-muted)]">Or try</p>}
                    <CourseRowCard course={c} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-base text-[var(--text-body)]">
                We do not have a course for this yet. We record what learners ask for, and new courses are being written now.
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href={`/courses${result.query}`} onClick={onClose} className="inline-flex min-h-[44px] items-center rounded-full bg-[var(--brand-sky)] px-5 text-sm font-bold text-white">
                See all matches
              </Link>
              {goal?.path && have.has(goal.path.split('/')[2]) && (
                <Link href={goal.path} onClick={onClose} className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-subtle)] px-5 text-sm font-bold text-[var(--ink)]">
                  Explore the whole category
                </Link>
              )}
            </div>
          </>
        )}
        {step > 0 && step < 3 && (
          <button type="button" onClick={() => setStep(step - 1)} className="mt-4 inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-[var(--text-muted)]">
            <ArrowLeft size={15} aria-hidden /> Back
          </button>
        )}

      </div>
    </div>
  );
};
