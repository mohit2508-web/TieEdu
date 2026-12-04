import Link from 'next/link';
import OrgShell, { useOrg } from '@/components/OrgShell';
import { Notice, PageHead, StatusChip } from '@/components/ui';
import { fmtDate, human } from '@/lib/api';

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
        <div className="card text-sm text-ink-soft">
          <p className="font-semibold text-ink">Coming next</p>
          <p className="mt-1">Hiring drives with rounds, registration and eligibility, then results, shortlists and reports. The TiEEdu Exam team will tell you when your workspace gets them.</p>
        </div>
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
