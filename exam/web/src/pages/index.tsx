import Head from 'next/head';
import Link from 'next/link';
import { Wordmark } from '@/components/ui';

/**
 * exam.tieedu.in home. E0 placeholder: what the portal is, with honest claims
 * only (plan §0: never "0% cheating" or "100% cheat-proof").
 */
export default function Home() {
  return (
    <>
      <Head>
        <title>TiEEdu Exam: assessments and hiring drives by TiEEdu</title>
        <meta name="description" content="TiEEdu Exam runs hiring assessments, college exams and contests with proctoring and a full record of every attempt." />
      </Head>
      <header className="border-b border-rule bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Wordmark />
          <nav className="flex gap-3 text-sm font-semibold">
            <Link href="/contests" className="text-teal underline">
              Contests
            </Link>
            <Link href="/companies" className="text-teal underline">
              Organisations
            </Link>
            <Link href="/org/login" className="text-teal underline">
              For organisations
            </Link>
            <Link href="/login" className="text-teal underline">
              Candidate sign in
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-16">
        <p className="text-sm font-semibold uppercase tracking-wide text-teal">Coming soon</p>
        <h1 className="mt-2 max-w-3xl text-4xl font-bold leading-tight">One place for every TiEEdu assessment, company hiring drive, college exam and contest.</h1>
        <p className="mt-4 max-w-2xl text-lg text-ink-soft">
          Companies map their hiring rounds, colleges run their exams, and candidates use one Exam ID everywhere. Exams are proctored with AI and human review, and every attempt is recorded so any doubt can be checked.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/signup" className="btn-primary">
            Get your Exam ID
          </Link>
          <Link href="/login" className="btn-ghost">
            Sign in
          </Link>
        </div>
        <section className="mt-16 grid gap-4 md:grid-cols-3" aria-label="What is coming">
          {[
            ['For companies', 'A verified company page, hiring drives with rounds, your own questions or the TiEEdu library, and a shortlist you can trust.'],
            ['For colleges', 'Internal exams and placement screening for your students, with reports that respect their privacy.'],
            ['For candidates', 'One profile and one Exam ID for every drive, a practice test before every exam, and a signed scorecard you can share.'],
          ].map(([t, d]) => (
            <div key={t} className="card">
              <h2 className="font-bold">{t}</h2>
              <p className="mt-2 text-sm text-ink-soft">{d}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="border-t border-rule py-6 text-center text-xs text-ink-soft">
        TiEEdu Exam is part of <a href="https://tieedu.in" className="underline">TiEEdu</a>.
      </footer>
    </>
  );
}
