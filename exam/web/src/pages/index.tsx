import Head from 'next/head';
import Link from 'next/link';
import {
  ArrowRight, BadgeCheck, Building2, Camera, CheckCircle2, ClipboardCheck, Cloud, FileCheck2, Fingerprint, GraduationCap, Lock, MonitorCheck, ScrollText, ShieldCheck, Sparkles, UserCheck, Users, Warehouse,
  type LucideIcon,
} from 'lucide-react';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';

/**
 * exam.tieedu.in home. Honest claims only (plan §0: never "0% cheating" or
 * "100% cheat-proof"): we describe the checks, not promises about outcomes.
 */

const TRUST: [LucideIcon, string, string][] = [
  [Cloud, 'Answers saved as you go', 'Even when the internet drops, nothing typed is lost.'],
  [Users, 'Two people for every key step', 'Publishing, releasing results and verifying organisations.'],
  [ScrollText, 'A record anyone can check', 'Every action goes into a tamper-evident audit log.'],
  [UserCheck, 'People decide, not software', 'Flags are reviewed by a person before any decision.'],
];

const AUDIENCES: { icon: LucideIcon; title: string; lead: string; points: string[]; cta: [string, string] }[] = [
  {
    icon: Building2,
    title: 'Companies',
    lead: 'Hiring drives with rounds you design.',
    points: ['A verified company page', 'Your own questions or the TiEEdu library', 'A shortlist with every attempt on record'],
    cta: ['Organisation sign in', '/org/login'],
  },
  {
    icon: GraduationCap,
    title: 'Colleges',
    lead: 'Internal exams and placement screening.',
    points: ['Your question bank, private to you', 'Class lists in, results out', 'Reports that respect student privacy'],
    cta: ['Organisation sign in', '/org/login'],
  },
  {
    icon: Fingerprint,
    title: 'Candidates',
    lead: 'One Exam ID for every exam.',
    points: ['A practice round before real exams', 'A signed receipt for what you submit', 'Certificates you can share and anyone can verify'],
    cta: ['Get your Exam ID', '/signup'],
  },
];

const LEVELS: { code: string; icon: LucideIcon; name: string; what: string; use: string }[] = [
  { code: 'L0', icon: ClipboardCheck, name: 'Practice', what: 'A plain, timed exam.', use: 'Practice rounds and quizzes' },
  { code: 'L1', icon: MonitorCheck, name: 'Secure mode', what: 'Full screen, with tab switches, copy-paste and second screens recorded.', use: 'Class tests, screening' },
  { code: 'L2', icon: Camera, name: 'Proctored', what: 'Camera, microphone and screen share, with an ID check and pictures for people to review.', use: 'Hiring from home' },
  { code: 'L3', icon: Lock, name: 'Locked browser', what: 'Safe Exam Browser keeps the computer on the exam only.', use: 'College exams on own laptops' },
  { code: 'L4', icon: Warehouse, name: 'Test centre', what: 'Lab PCs, ID check at the door and invigilators in the room.', use: 'The highest stakes' },
];

const STEPS: [string, string][] = [
  ['Get your Exam ID', 'Sign up once. Organisations register you with it, or you join with an exam code.'],
  ['Check your device', 'Run the system check and the practice round on the device you will use.'],
  ['Take the exam', 'The timer runs on our server and every answer is saved as you go.'],
  ['Keep your receipt', 'A signed fingerprint of what you sent, and results when the organisation releases them.'],
];

function ExamPreview() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-[30rem] select-none">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-teal-soft via-paper to-signal-soft/70 blur-2xl" />
      <div className="overflow-hidden rounded-3xl border border-rule/80 bg-card shadow-lift">
        <div className="flex items-center justify-between border-b border-rule/70 bg-sand/40 px-5 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Graduate hiring · Round 1</p>
            <p className="text-sm font-semibold text-ink">Aptitude and reasoning</p>
          </div>
          <span className="rounded-lg bg-teal-soft px-2.5 py-1 font-mono text-sm font-semibold text-teal">24:18</span>
        </div>
        <div className="space-y-3 px-5 py-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Question 7 of 30</p>
          <p className="text-[15px] font-medium leading-relaxed text-ink">A train covers 120 km in 2 hours. What is its average speed?</p>
          {['40 km/h', '60 km/h', '80 km/h'].map((o, i) => (
            <div key={o} className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${i === 1 ? 'border-teal bg-teal-tint font-medium text-teal-deep' : 'border-rule/80 text-ink-soft'}`}>
              <span className={`flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold ${i === 1 ? 'bg-teal text-white' : 'bg-sand text-ink-soft'}`}>{'ABC'[i]}</span>
              {o}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-rule/70 px-5 py-3 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-ok">
            <CheckCircle2 className="h-3.5 w-3.5" /> All answers saved
          </span>
          <span className="flex items-center gap-1.5 text-ink-faint">
            <ShieldCheck className="h-3.5 w-3.5" /> Secure mode
          </span>
        </div>
      </div>
      <div className="absolute -bottom-6 -left-4 hidden items-center gap-3 rounded-2xl border border-rule/80 bg-card px-4 py-3 shadow-lift sm:flex">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ok-soft text-ok">
          <FileCheck2 className="h-5 w-5" />
        </span>
        <div className="text-xs">
          <p className="font-semibold text-ink">Receipt issued</p>
          <p className="font-mono text-ink-faint">43fd d079 4423 …</p>
        </div>
      </div>
      <div className="absolute -right-3 -top-5 hidden items-center gap-2 rounded-full border border-rule/80 bg-card px-3 py-1.5 text-xs font-semibold text-ink shadow-card sm:flex">
        <BadgeCheck className="h-4 w-4 text-teal" /> Verified organisation
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <Head>
        <title>TiEEdu Exam: assessments and hiring drives by TiEEdu</title>
        <meta name="description" content="TiEEdu Exam runs hiring assessments, college exams and contests with the right level of checks and a full record of every attempt." />
      </Head>
      <PublicHeader />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.5]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #EBDDC6 1px, transparent 0)', backgroundSize: '26px 26px', maskImage: 'linear-gradient(to bottom, black, transparent 85%)' }} />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 sm:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:pb-28">
            <div className="animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-teal/15 bg-teal-tint px-3 py-1 text-xs font-semibold text-teal">
                <Sparkles aria-hidden className="h-3.5 w-3.5" /> Exams by TiEEdu
              </span>
              <h1 className="mt-5 text-[2.35rem] font-semibold leading-[1.1] text-ink sm:text-5xl sm:leading-[1.08] lg:text-[3.4rem]">
                Fair exams, <span className="text-teal">run well.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">
                One place for every TiEEdu assessment, company hiring drive, college exam and contest. Candidates use one Exam ID everywhere, and every attempt is recorded so any doubt can be checked.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className="btn-primary btn-lg">
                  Get your Exam ID
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
                <Link href="/login?next=/exams" className="btn-ghost btn-lg">
                  I have an exam code
                </Link>
              </div>
              <p className="mt-6 flex items-center gap-2 text-sm text-ink-faint">
                <Building2 aria-hidden className="h-4 w-4" />
                A college or company?{' '}
                <Link href="/org/login" className="link">
                  Run your exams here
                </Link>
              </p>
            </div>
            <ExamPreview />
          </div>
        </section>

        {/* Trust strip */}
        <section aria-label="How we keep exams fair" className="border-y border-rule/70 bg-card">
          <div className="mx-auto grid max-w-6xl gap-px bg-rule/60 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map(([Icon, t, d]) => (
              <div key={t} className="flex gap-3.5 bg-card px-5 py-6">
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-soft text-teal">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-ink">{t}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">{d}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Audiences */}
        <section className="mx-auto max-w-6xl px-5 py-20 sm:py-24" aria-labelledby="who">
          <div className="max-w-2xl">
            <p className="eyebrow">Who it is for</p>
            <h2 id="who" className="mt-2 text-3xl font-semibold leading-tight text-ink sm:text-4xl">
              Built for the people on both sides of the exam.
            </h2>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {AUDIENCES.map((a) => (
              <div key={a.title} className="group flex flex-col rounded-3xl border border-rule/80 bg-card p-7 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
                <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal text-white shadow-[0_6px_16px_-6px_rgba(11,79,74,0.6)]">
                  <a.icon className="h-6 w-6" />
                </span>
                <h3 className="mt-5 text-xl font-semibold text-ink">{a.title}</h3>
                <p className="mt-1 text-ink-soft">{a.lead}</p>
                <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                  {a.points.map((p) => (
                    <li key={p} className="flex gap-2.5 text-ink">
                      <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                      {p}
                    </li>
                  ))}
                </ul>
                <Link href={a.cta[1]} className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-teal">
                  {a.cta[0]}
                  <ArrowRight aria-hidden className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Levels */}
        <section className="bg-teal-deep text-white" aria-labelledby="levels">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
            <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-signal">Levels of checks</p>
                <h2 id="levels" className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">
                  The right checks for each exam.
                </h2>
                <p className="mt-5 leading-relaxed text-white/75">
                  No online exam can stop every kind of cheating, and we do not claim to. Each level makes cheating harder and records what happens. Flags are reviewed by a person, and nobody is failed by software alone.
                </p>
                <Link href="/security" className="mt-7 inline-flex items-center gap-1.5 font-semibold text-signal hover:text-white">
                  How we keep exams fair
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              </div>
              <ol className="space-y-3">
                {LEVELS.map((l) => (
                  <li key={l.code} className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:bg-white/[0.07] sm:p-5">
                    <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-signal ring-1 ring-white/10">
                      <l.icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white/80">{l.code}</span>
                        <span className="font-semibold">{l.name}</span>
                        <span className="text-xs text-white/50">· {l.use}</span>
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-white/70">{l.what}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* Steps */}
        <section className="mx-auto max-w-6xl px-5 py-20 sm:py-24" aria-labelledby="how">
          <div className="max-w-2xl">
            <p className="eyebrow">For candidates</p>
            <h2 id="how" className="mt-2 text-3xl font-semibold leading-tight text-ink sm:text-4xl">
              How an exam works.
            </h2>
          </div>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="relative rounded-3xl border border-rule/80 bg-card p-6 shadow-card">
                <span className="font-display text-4xl font-semibold text-teal/15">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="mt-2 text-lg font-semibold text-ink">{t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-5">
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal to-teal-deep px-7 py-12 text-white shadow-lift sm:px-12 sm:py-14">
            <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-signal/20 blur-3xl" />
            <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <h2 className="text-2xl font-semibold leading-tight sm:text-3xl">Have an exam coming up?</h2>
                <p className="mt-2 text-white/75">Get your Exam ID, run the system check, and try the practice round. It takes five minutes.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link href="/signup" className="btn-signal btn-lg">
                  Get your Exam ID
                </Link>
                <Link href="/system-check" className="btn btn-lg border border-white/25 text-white hover:bg-white/10">
                  Run the system check
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
