import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, Copy, Gauge, IdCard, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import CandidateShell, { type Candidate } from '@/components/CandidateShell';
import { DefList } from '@/components/ui';

/** The candidate's account: the Exam ID, contact details, links to data and privacy. */
function AccountView({ c }: { c: Candidate }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(c.examId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }, () => {});
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="eyebrow">Account</p>
        <h1 className="mt-1 text-3xl font-semibold">Hello, {c.name.split(' ')[0]}</h1>
      </div>

      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal to-teal-deep p-7 text-white shadow-lift">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-signal/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)', backgroundSize: '18px 18px' }} />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-white/70">
              <IdCard aria-hidden className="h-4 w-4" /> Your Exam ID
            </p>
            <p className="mt-2 font-mono text-4xl font-bold tracking-wider">{c.examId}</p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-white/75">Use this ID for every drive, exam and contest on TiEEdu Exam. It will be printed on your admit cards.</p>
          </div>
          <button type="button" onClick={copy} className="btn border border-white/25 text-white hover:bg-white/10">
            {copied ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy ID'}
          </button>
        </div>
      </div>

      <div className="card">
        <p className="mb-2 font-semibold">Your details</p>
        <DefList
          items={[
            [<span key="n" className="flex items-center gap-2"><UserRound aria-hidden className="h-4 w-4" /> Name</span>, c.name],
            [<span key="e" className="flex items-center gap-2"><Mail aria-hidden className="h-4 w-4" /> Email</span>, c.email],
            ...(c.phone ? ([[<span key="p" className="flex items-center gap-2"><Phone aria-hidden className="h-4 w-4" /> Mobile</span>, c.phone]] as [ReactNode, ReactNode][]) : []),
          ]}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { href: '/exams', icon: ArrowRight, t: 'Go to my exams', d: 'Join with a code or continue an exam.' },
          { href: '/profile', icon: ShieldCheck, t: 'Profile and your data', d: 'College details, download or delete your data.' },
          { href: '/system-check', icon: Gauge, t: 'System check', d: 'Make sure your device is ready.' },
        ].map((x) => (
          <Link key={x.href} href={x.href} className="group rounded-2xl border border-rule/80 bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
            <x.icon aria-hidden className="h-5 w-5 text-teal" />
            <p className="mt-3 font-semibold text-ink group-hover:text-teal">{x.t}</p>
            <p className="mt-1 text-sm text-ink-soft">{x.d}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function Account() {
  return <CandidateShell title="My account">{(c) => <AccountView c={c} />}</CandidateShell>;
}
