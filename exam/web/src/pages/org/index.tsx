import Link from 'next/link';
import OrgShell, { useOrg } from '@/components/OrgShell';
import { Notice, PageHead, StatusChip } from '@/components/ui';
import { fmtDate, human } from '@/lib/api';

/** Which console screens each organisation role gets (the API enforces the same). */
const CONSOLE_LINKS = [
  { href: '/ops/banks', label: 'Question bank', roles: ['org_owner', 'author', 'reviewer'] },
  { href: '/ops/review', label: 'Review queue', roles: ['org_owner', 'reviewer'] },
  { href: '/ops/assessments', label: 'Assessments', roles: ['org_owner', 'author', 'reviewer', 'recruiter', 'org_viewer'] },
  { href: '/ops/sittings', label: 'Exams', roles: ['org_owner', 'recruiter', 'org_proctor', 'org_viewer'] },
];

function Home() {
  const { home } = useOrg();
  const o = home.org;
  return (
    <>
      <PageHead title={o.name} sub={`${human(o.type)}${o.domain ? ` · ${o.domain}` : ''}`} action={<StatusChip status={o.status} />} />
      <div className="space-y-6">
        {home.nextSteps.length > 0 && (
          <Notice kind="warn">
            <p className="font-semibold">To finish setting up</p>
            <ul className="mt-1 list-disc pl-5">
              {home.nextSteps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Notice>
        )}
        {home.page.status === 'hidden' && <Notice kind="error">The TiEEdu Exam team has hidden your public page: {home.page.hiddenReason}</Notice>}
        <div className="grid gap-4 md:grid-cols-3">
          <Link href="/org/page" className="card block hover:ring-2 hover:ring-signal/40">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Public page</p>
            <p className="mt-2 text-lg font-bold">{home.page.status === 'none' ? 'Not started' : human(home.page.status)}</p>
            {home.page.status === 'published' && <p className="mt-1 text-sm text-teal underline">/c/{o.slug}</p>}
          </Link>
          <Link href="/org/members" className="card block hover:ring-2 hover:ring-signal/40">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">People</p>
            <p className="mt-2 text-lg font-bold">{home.members}</p>
          </Link>
          <Link href="/org/agreement" className="card block hover:ring-2 hover:ring-signal/40">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Platform agreement</p>
            <p className="mt-2 text-lg font-bold">{home.agreement ? `Accepted ${fmtDate(home.agreement.acceptedAt)}` : 'Not accepted yet'}</p>
          </Link>
        </div>
        <section aria-labelledby="console-h" className="card">
          <h2 id="console-h" className="font-semibold text-ink">Your own tests</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Write your own questions, build assessments from them, and run {o.type === 'college' ? 'internal exams, mock tests and lab tests for your students' : 'your own assessments'}. Only {o.name} sees these questions.
            Every question is checked by a second person before it can be used, and an assessment is published only when a second person approves it.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {CONSOLE_LINKS.filter((l) => l.roles.includes(home.me.role)).map((l) => (
              <Link key={l.href} href={l.href} className="btn-ghost">
                {l.label}
              </Link>
            ))}
          </div>
          {o.status !== 'verified' && <p className="mt-2 text-xs text-ink-soft">You can write questions now. Tests and exams open once TiEEdu has verified {o.name}.</p>}
        </section>
        <Link href="/org/drives" className="card block hover:ring-2 hover:ring-signal/40">
          <p className="font-semibold text-ink">Hiring drives</p>
          <p className="mt-1 text-sm text-ink-soft">Set eligibility, rounds and exam slots; see who registered, shortlists and reports.</p>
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
