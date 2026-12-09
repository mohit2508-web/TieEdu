import Link from 'next/link';
import { ArrowRight, Briefcase, CalendarClock, ClipboardCheck, FileSignature, FileStack, Globe2, Library, ListTodo, Users, type LucideIcon } from 'lucide-react';
import OrgShell, { useOrg } from '@/components/OrgShell';
import { Notice, PageHead, StatusChip } from '@/components/ui';
import { fmtDate, human } from '@/lib/api';

/** Which console screens each organisation role gets (the API enforces the same). */
const CONSOLE_LINKS: { href: string; label: string; roles: string[]; icon: LucideIcon; desc: string }[] = [
  { href: '/ops/banks', label: 'Question bank', roles: ['org_owner', 'author', 'reviewer'], icon: Library, desc: 'Write questions, private to you.' },
  { href: '/ops/review', label: 'Review queue', roles: ['org_owner', 'reviewer'], icon: ClipboardCheck, desc: 'A second person checks each one.' },
  { href: '/ops/assessments', label: 'Assessments', roles: ['org_owner', 'author', 'reviewer', 'recruiter', 'org_viewer'], icon: FileStack, desc: 'Build tests from approved questions.' },
  { href: '/ops/sittings', label: 'Exams', roles: ['org_owner', 'recruiter', 'org_proctor', 'org_viewer'], icon: CalendarClock, desc: 'Schedule, invite and watch live.' },
];

function Home() {
  const { home } = useOrg();
  const o = home.org;
  const tiles: { href: string; label: string; icon: LucideIcon; value: string; sub?: string }[] = [
    { href: '/org/page', label: 'Public page', icon: Globe2, value: home.page.status === 'none' ? 'Not started' : human(home.page.status), sub: home.page.status === 'published' ? `/c/${o.slug}` : undefined },
    { href: '/org/members', label: 'People', icon: Users, value: String(home.members) },
    { href: '/org/agreement', label: 'Platform agreement', icon: FileSignature, value: home.agreement ? `Accepted ${fmtDate(home.agreement.acceptedAt)}` : 'Not accepted yet' },
  ];
  return (
    <>
      <PageHead eyebrow={human(o.type)} title={o.name} sub={o.domain || undefined} action={<StatusChip status={o.status} />} />
      <div className="space-y-6">
        {home.nextSteps.length > 0 && (
          <section className="rounded-2xl border border-signal/50 bg-signal-soft/40 p-5" aria-label="To finish setting up">
            <p className="flex items-center gap-2 font-semibold text-ink">
              <ListTodo aria-hidden className="h-4 w-4 text-signal-deep" /> To finish setting up
            </p>
            <ol className="mt-3 space-y-2 text-sm">
              {home.nextSteps.map((st, n) => (
                <li key={st} className="flex gap-3">
                  <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-card text-[11px] font-semibold text-signal-deep ring-1 ring-signal/40">
                    {n + 1}
                  </span>
                  <span>{st}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {home.page.status === 'hidden' && <Notice kind="error">The TiEEdu Exam team has hidden your public page: {home.page.hiddenReason}</Notice>}
        <div className="grid gap-4 md:grid-cols-3">
          {tiles.map((t) => (
            <Link key={t.href} href={t.href} className="group rounded-2xl border border-rule/80 bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft">{t.label}</p>
                <t.icon aria-hidden className="h-4 w-4 text-ink-faint group-hover:text-teal" />
              </div>
              <p className="mt-2 font-display text-lg font-semibold text-ink">{t.value}</p>
              {t.sub && <p className="mt-1 text-sm font-medium text-teal">{t.sub}</p>}
            </Link>
          ))}
        </div>
        <section aria-labelledby="console-h" className="card">
          <h2 id="console-h" className="text-lg font-semibold text-ink">Your own tests</h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-soft">
            Write your own questions, build assessments from them, and run {o.type === 'college' ? 'internal exams, mock tests and lab tests for your students' : 'your own assessments'}. Only {o.name} sees these questions.
            Every question is checked by a second person before it can be used, and an assessment is published only when a second person approves it.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CONSOLE_LINKS.filter((l) => l.roles.includes(home.me.role)).map((l) => (
              <Link key={l.href} href={l.href} aria-label={l.label} className="group rounded-xl border border-rule/80 p-4 transition hover:border-teal/30 hover:bg-teal-tint">
                <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-soft text-teal">
                  <l.icon className="h-4 w-4" />
                </span>
                <span className="mt-3 flex items-center gap-1 font-semibold text-ink group-hover:text-teal">
                  {l.label}
                  <ArrowRight aria-hidden className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
                </span>
                <span className="mt-0.5 block text-xs text-ink-soft">{l.desc}</span>
              </Link>
            ))}
          </div>
          {o.status !== 'verified' && <p className="mt-3 text-xs text-ink-soft">You can write questions now. Tests and exams open once TiEEdu has verified {o.name}.</p>}
        </section>
        <Link href="/org/drives" className="group flex items-center gap-4 rounded-2xl border border-rule/80 bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal text-white">
            <Briefcase className="h-5 w-5" />
          </span>
          <span className="flex-1">
            <span className="block font-semibold text-ink">Hiring drives</span>
            <span className="mt-0.5 block text-sm text-ink-soft">Set eligibility, rounds and exam slots; see who registered, shortlists and reports.</span>
          </span>
          <ArrowRight aria-hidden className="h-5 w-5 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-teal" />
        </Link>
      </div>
    </>
  );
}

export default function OrgHomePage() {
  return (
    <OrgShell title="Home">
      <Home />
    </OrgShell>
  );
}
