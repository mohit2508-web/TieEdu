import Link from 'next/link';
import { useEffect, useState } from 'react';
import OpsShell, { useMe } from '@/components/OpsShell';
import { Notice, PageHead } from '@/components/ui';
import { api, errText } from '@/lib/api';

interface Summary {
  orgs: Record<string, number>;
  staff: number;
  candidates: number;
  pendingRoles: number;
  pendingAccess: number;
  openTasks: number;
  overdueTasks: number;
  auditEntries: number;
  itemsInReview: number;
  pendingPublish: number;
  warnings: string[];
}

function Tile({ label, value, href, tone }: { label: string; value: number; href?: string; tone?: 'warn' | 'bad' }) {
  const body = (
    <div className={`card h-full ${tone === 'bad' && value > 0 ? 'border-danger/40' : tone === 'warn' && value > 0 ? 'border-signal' : ''}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</p>
      <p className={`mt-2 text-3xl font-bold ${tone === 'bad' && value > 0 ? 'text-danger' : 'text-ink'}`}>{value.toLocaleString('en-IN')}</p>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-xl hover:ring-2 hover:ring-signal/40">
      {body}
    </Link>
  ) : (
    body
  );
}

function Home() {
  const me = useMe();
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Summary>('/ops/summary').then(setS, (e) => setError(errText(e)));
  }, []);

  return (
    <>
      <PageHead title={`Hello, ${me.staff.name.split(' ')[0]}`} sub="What needs the exam team today. Every action in this console is recorded in the audit log." />
      {error && <Notice kind="error">{error}</Notice>}
      {s && (
        <div className="space-y-6">
          {s.warnings.map((w) => (
            <Notice key={w} kind="warn">
              {w}
            </Notice>
          ))}
          <section aria-label="Needs action" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Tile label="Open tasks" value={s.openTasks} href="/ops/tasks" tone="warn" />
            <Tile label="Overdue tasks" value={s.overdueTasks} href="/ops/tasks" tone="bad" />
            <Tile label="Orgs waiting for verification" value={s.orgs.pending_verification || 0} href="/ops/orgs?status=pending_verification" tone="warn" />
            <Tile label="Access requests waiting" value={s.pendingAccess} href="/ops/access?status=pending" tone="warn" />
            <Tile label="Questions to review" value={s.itemsInReview} href="/ops/review" tone="warn" />
            <Tile label="Assessments to publish" value={s.pendingPublish} href="/ops/assessments" tone="warn" />
          </section>
          <section aria-label="Platform" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Tile label="Verified organisations" value={s.orgs.verified || 0} href="/ops/orgs?status=verified" />
            <Tile label="Exam team members" value={s.staff} href="/ops/staff" />
            <Tile label="Candidates" value={s.candidates} />
            <Tile label="Audit entries" value={s.auditEntries} href="/ops/audit" />
          </section>
          {s.pendingRoles > 0 && <Notice kind="warn">{s.pendingRoles} role request(s) are waiting for a super admin to approve.</Notice>}
          <div className="card text-sm text-ink-soft">
            <p className="font-semibold text-ink">What this console covers today (phases E0–E1)</p>
            <p className="mt-1">
              Exam team accounts with two-factor, organisations with KYC and two-person verification, the access register, tasks that escalate, and a tamper-evident audit log.
              E1 adds question banks, review with blind solving, and assessments published by two people. Drives and proctoring arrive in the next phases (TIEEDU_EXAM_PORTAL_PLAN.md §13).
            </p>
          </div>
        </div>
      )}
    </>
  );
}

export default function OpsHome() {
  return (
    <OpsShell title="Home">
      <Home />
    </OpsShell>
  );
}
