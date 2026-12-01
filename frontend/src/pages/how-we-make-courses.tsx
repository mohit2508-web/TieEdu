// /how-we-make-courses — the editorial process behind every course (COURSE_LIBRARY_PLAN.md §10.6).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { BadgeCheck, BookOpenCheck, FileSearch, Flag, PenLine, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { LibraryBreadcrumbs } from '@/components/library/LibraryUi';

const STEPS = [
  {
    icon: PenLine,
    title: 'A named author writes it',
    body: 'Every course has a real author whose name, background and other courses you can see. We check who they are and what they know before their course is listed, and they agree to be named.',
  },
  {
    icon: FileSearch,
    title: 'A subject expert reviews it',
    body: 'University and AI courses are checked by a second expert in the subject. Their name appears on the course as the reviewer.',
  },
  {
    icon: Sparkles,
    title: 'An editor makes it plain',
    body: 'Every lesson opens with a short "In simple words" summary, hard words get a one-line meaning, and jargon is explained the first time it appears — so anyone can follow, at any age.',
  },
  {
    icon: BookOpenCheck,
    title: 'It must pass our quality bar',
    body: 'Before a course is published it is scored against a checklist: clear outcomes, real practice and quizzes in every module, a final test, captions on videos, a free first lesson. Courses below the bar are not published.',
  },
  {
    icon: Flag,
    title: 'Learners help keep it right',
    body: 'Anyone can report a mistake from any lesson. We read every report, fix what is wrong, and write the fix in the course\'s corrections log.',
  },
  {
    icon: ShieldCheck,
    title: 'Numbers are real',
    body: 'Learner counts, ratings and completions come from real records. A course with no reviews shows no rating — never a made-up one.',
  },
];

export default function HowWeMakeCourses() {
  return (
    <>
      <Head>
        <title>How we make courses · TiEEdu</title>
        <meta
          name="description"
          content="How every TiEEdu course is made: a named author, an expert reviewer, plain-language editing, a quality bar, learner corrections and only real numbers."
        />
        <link key="canonical" rel="canonical" href="https://tieedu.in/how-we-make-courses" />
      </Head>
      <main className="mx-auto w-full max-w-[960px] px-5 pb-24 pt-10 sm:px-8">
        <LibraryBreadcrumbs items={[{ label: 'Courses', href: '/courses' }, { label: 'How we make courses' }]} />
        <header className="mt-6">
          <p className="text-xs font-bold uppercase tracking-widest text-link">Our standards</p>
          <h1 className="mt-2 font-display text-4xl font-bold leading-tight text-heading sm:text-5xl">How we make courses</h1>
          <p className="mt-4 text-lg leading-relaxed text-body">
            A course is only worth your time if you can trust it. This is what happens before — and after — a course goes live.
          </p>
        </header>
        <ol className="mt-10 space-y-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-4 rounded-3xl border border-line bg-card p-6 shadow-edge-neutral">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-signal-soft text-link">
                <step.icon size={22} aria-hidden />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-muted">Step {i + 1}</p>
                <h2 className="mt-1 font-display text-xl font-bold text-heading">{step.title}</h2>
                <p className="mt-2 text-base leading-relaxed text-body">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/authors" className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[var(--brand-sky)] px-6 font-bold text-white">
            <Users size={18} aria-hidden /> Meet our authors
          </Link>
          <Link href="/teach-on-tieedu" className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-line px-6 font-bold text-heading hover:border-[var(--brand-sky)]">
            <BadgeCheck size={18} aria-hidden /> Write a course with us
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
