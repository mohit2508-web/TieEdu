import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  AlarmClock, ArrowRight, BadgeCheck, Building2, CalendarPlus, CheckCheck, ChevronRight, ClipboardCheck, FileStack, GraduationCap, KeyRound, Library, ListChecks, ScrollText, ShieldAlert, UserPlus, Users,
  type LucideIcon,
} from 'lucide-react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Notice, PageHead, Skeleton, Stat, Tag } from '@/components/ui';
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

function Home() {
  const me = useMe();
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Summary>('/ops/summary').then(setS, (e) => setError(errText(e)));
  }, []);
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  const todo: { label: string; n: number; href: string; icon: LucideIcon; bad?: boolean }[] = s
    ? [
        { label: 'Overdue tasks', n: s.overdueTasks, href: '/ops/tasks', icon: AlarmClock, bad: true },
        { label: 'Open tasks', n: s.openTasks, href: '/ops/tasks', icon: ListChecks },
        { label: 'Questions to review', n: s.itemsInReview, href: '/ops/review', icon: ClipboardCheck },
        { label: 'Assessments to publish', n: s.pendingPublish, href: '/ops/assessments', icon: FileStack },
        { label: 'Organisations waiting for verification', n: s.orgs.pending_verification || 0, href: '/ops/orgs?status=pending_verification', icon: Building2 },
        { label: 'Access requests waiting', n: s.pendingAccess, href: '/ops/access?status=pending', icon: KeyRound },
        { label: 'Role requests waiting for a super admin', n: s.pendingRoles, href: '/ops/staff', icon: Users },
      ]
    : [];
  const open = todo.filter((t) => t.n > 0);

  return (
    <>
      <PageHead eyebrow={today} title={`Hello, ${me.staff.name.split(' ')[0]}`} sub="What needs the exam team today. Every action in this console is recorded in the audit log." />
      {error && <Notice kind="error">{error}</Notice>}
      {!s && !error && <Skeleton lines={2} />}
      {s && (
        <div className="space-y-8">
          {s.warnings.map((w) => (
            <Notice key={w} kind="warn">
              {w}
            </Notice>
          ))}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <section aria-label="Needs action" className="card">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Needs your attention</h2>
                <Tag tone={open.length ? 'wait' : 'ok'}>{open.length ? `${open.length} to do` : 'All clear'}</Tag>
              </div>
              {open.length === 0 ? (
                <div className="mt-6 flex flex-col items-center py-6 text-center">
                  <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full bg-ok-soft text-ok">
                    <CheckCheck className="h-6 w-6" />
                  </span>
                  <p className="mt-3 font-semibold">Nothing is waiting</p>
                  <p className="mt-1 text-sm text-ink-soft">No tasks, reviews, approvals or requests right now.</p>
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-rule/60">
                  {open.map((t) => (
                    <li key={t.label}>
                      <Link href={t.href} className="group flex items-center gap-3 py-3">
                        <span aria-hidden className={`flex h-9 w-9 items-center justify-center rounded-xl ${t.bad ? 'bg-danger-soft text-danger' : 'bg-signal-soft text-signal-deep'}`}>
                          <t.icon className="h-4 w-4" />
                        </span>
                        <span className="flex-1 text-sm font-medium text-ink group-hover:text-teal">{t.label}</span>
                        <span className={`min-w-[2rem] rounded-full px-2 py-0.5 text-center text-sm font-semibold tabular-nums ${t.bad ? 'bg-danger text-white' : 'bg-sand text-ink'}`}>{t.n}</span>
                        <ChevronRight aria-hidden className="h-4 w-4 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-teal" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Quick actions" className="card">
              <h2 className="text-base font-semibold">Quick actions</h2>
              <div className="mt-3 grid gap-2">
                {[
                  { href: '/ops/sittings', label: 'Schedule an exam', icon: CalendarPlus, perm: 'ex.sitting.view' },
                  { href: '/ops/banks', label: 'Write questions', icon: Library, perm: 'ex.item.view' },
                  { href: '/ops/integrity', label: 'Review flagged attempts', icon: ShieldAlert, perm: 'ex.integrity.review' },
                  { href: '/ops/staff', label: 'Add someone to the exam team', icon: UserPlus, perm: 'ex.staff.view' },
                ]
                  .filter((a) => canDo(me, a.perm))
                  .map((a) => (
                    <Link key={a.href} href={a.href} className="group flex items-center gap-3 rounded-xl border border-rule/70 px-3.5 py-3 text-sm font-medium transition hover:border-teal/30 hover:bg-teal-tint">
                      <a.icon aria-hidden className="h-4 w-4 text-teal" />
                      <span className="flex-1">{a.label}</span>
                      <ArrowRight aria-hidden className="h-4 w-4 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-teal" />
                    </Link>
                  ))}
              </div>
            </section>
          </div>

          <section aria-label="Platform">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint">Platform</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <Stat label="Verified organisations" value={(s.orgs.verified || 0).toLocaleString('en-IN')} icon={BadgeCheck} href="/ops/orgs?status=verified" />
              <Stat label="Exam team members" value={s.staff.toLocaleString('en-IN')} icon={Users} href="/ops/staff" />
              <Stat label="Candidates" value={s.candidates.toLocaleString('en-IN')} icon={GraduationCap} />
              <Stat label="Audit entries" value={s.auditEntries.toLocaleString('en-IN')} icon={ScrollText} href="/ops/audit" />
            </div>
          </section>

          <section aria-label="How this console works" className="panel">
            <div className="grid gap-5 text-sm sm:grid-cols-3">
              {[
                [KeyRound, 'Two-factor for everyone', 'Every exam team and organisation account signs in with an authenticator app.'],
                [Users, 'Two people for key steps', 'Publishing, verifying organisations and releasing results need a second person.'],
                [ScrollText, 'Everything is recorded', 'Every action goes into a tamper-evident audit log that anyone on the team can check.'],
              ].map(([Icon, t, d]) => {
                const I = Icon as LucideIcon;
                return (
                  <div key={t as string} className="flex gap-3">
                    <I aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
                    <div>
                      <p className="font-semibold text-ink">{t as string}</p>
                      <p className="mt-0.5 leading-relaxed text-ink-soft">{d as string}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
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
