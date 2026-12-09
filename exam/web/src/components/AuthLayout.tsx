import Link from 'next/link';
import type { ReactNode } from 'react';
import { CheckCircle2, ClipboardCheck, FileLock2, Fingerprint, KeyRound, Layers, ScrollText, ShieldCheck, Users, Wifi, type LucideIcon } from 'lucide-react';
import { Wordmark } from './ui';

type Audience = 'candidate' | 'staff' | 'org';

const ASIDE: Record<Audience, { kicker: string; title: string; points: [LucideIcon, string, string][] }> = {
  candidate: {
    kicker: 'For candidates',
    title: 'One Exam ID for every test, drive and contest.',
    points: [
      [ClipboardCheck, 'Practise first', 'A practice round before real exams, so nothing on the day is new.'],
      [Wifi, 'Nothing gets lost', 'Every answer is saved as you go, even if your internet drops.'],
      [Fingerprint, 'Proof of what you sent', 'A signed receipt for every exam you submit.'],
    ],
  },
  staff: {
    kicker: 'Exam team',
    title: 'The operations console for TiEEdu Exam.',
    points: [
      [KeyRound, 'Two-factor on every account', 'A password alone never opens this console.'],
      [ScrollText, 'Every action is recorded', 'A tamper-evident audit log that anyone can check.'],
      [Users, 'Two people for sensitive steps', 'Publishing, verifying and releasing need a second person.'],
    ],
  },
  org: {
    kicker: 'For colleges and companies',
    title: 'Run fair exams for your students and candidates.',
    points: [
      [FileLock2, 'Your questions stay yours', 'Private to your organisation, encrypted at rest.'],
      [Layers, 'The right level of checks', 'From practice tests to proctored and test-centre exams.'],
      [ShieldCheck, 'Results with two approvals', 'Nothing is released by one person alone.'],
    ],
  },
};

/** Sign-in and sign-up pages: a brand panel on the left (wide screens), the form on the right. */
export default function AuthLayout({ audience, children, footer }: { audience: Audience; children: ReactNode; footer?: ReactNode }) {
  const a = ASIDE[audience];
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-navy-950 text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)', backgroundSize: '22px 22px' }} />
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-navy-700/60 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-brass/20 blur-3xl" />
        <Link href="/" className="relative w-fit">
          <Wordmark light />
        </Link>
        <div className="relative max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brass-light">{a.kicker}</p>
          <p className="mt-3 font-display text-3xl font-semibold leading-tight xl:text-[2.1rem]">{a.title}</p>
          <div className="mt-10 space-y-6">
            {a.points.map(([Icon, t, d]) => (
              <div key={t} className="flex gap-4">
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon className="h-5 w-5 text-brass-light" />
                </span>
                <span>
                  <span className="block font-semibold">{t}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-white/70">{d}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-white/55">
          <CheckCircle2 aria-hidden className="h-3.5 w-3.5" />
          Every doubt about an attempt is checked by a person before any decision.
        </p>
      </aside>
      <main className="flex min-h-screen flex-col px-5 py-8 sm:px-8 lg:min-h-0 lg:justify-center lg:py-12">
        <div className="mb-8 lg:hidden">
          <Link href="/" className="inline-block">
            <Wordmark />
          </Link>
        </div>
        <div className="mx-auto w-full max-w-[26rem] flex-1 animate-fade-up lg:flex-none">{children}</div>
        {footer && <div className="mx-auto mt-8 w-full max-w-[26rem] text-center text-xs text-ink-faint">{footer}</div>}
      </main>
    </div>
  );
}
