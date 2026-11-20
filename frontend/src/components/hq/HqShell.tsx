'use client';

import React, { useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { HqProvider, useHq } from '@/context/HqContext';
import { BellRing, BookOpenCheck, Building2, CheckSquare, ClipboardList, Home, Lock, LogOut, ScrollText, ServerCrash, ShieldCheck, Users, Briefcase, TrendingUp, Wallet, UserCog, LifeBuoy } from 'lucide-react';

/**
 * Chrome and entry guard for every `/hq/*` screen (FELLOWSHIP_PORTAL_PLAN.md §3).
 *
 * Fellowship HQ is the team's operations portal, separate from /admin and
 * /tpo. Navigation lists only modules that exist and that the person's role
 * can open: a menu of "soon" items reads as unfinished, and a greyed item a
 * role can never open is noise. Later phases add their modules here.
 *
 * Desktop: a left rail. Phone: a scrollable strip under the header.
 */

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Shown when the person holds any of these. */
  permission: string | string[];
}

const NAV: NavItem[] = [
  { href: '/hq', label: 'Home', icon: Home, permission: 'hq.home.read' },
  { href: '/hq/colleges', label: 'Colleges', icon: Building2, permission: 'hq.colleges.read' },
  { href: '/hq/bank', label: 'Question bank', icon: BookOpenCheck, permission: ['hq.items.write', 'hq.items.review', 'hq.items.read', 'hq.items.manage'] },
  { href: '/hq/sales', label: 'Sales', icon: TrendingUp, permission: 'hq.sales.read' },
  { href: '/hq/employers', label: 'Employers', icon: Briefcase, permission: 'hq.demand.read' },
  { href: '/hq/finance', label: 'Finance', icon: Wallet, permission: 'hq.finance.read' },
  { href: '/hq/team', label: 'Team', icon: UserCog, permission: 'hq.team.read' },
  { href: '/hq/support', label: 'Support desk', icon: LifeBuoy, permission: 'hq.support.work' },
  { href: '/hq/tasks', label: 'Tasks', icon: ClipboardList, permission: 'hq.home.read' },
  { href: '/hq/approvals', label: 'Approvals', icon: CheckSquare, permission: 'hq.home.read' },
  { href: '/hq/claims', label: 'Claims checker', icon: ShieldCheck, permission: 'hq.claims.check' },
  { href: '/hq/people', label: 'People and access', icon: Users, permission: 'hq.people.read' },
  { href: '/hq/audit', label: 'Audit log', icon: ScrollText, permission: 'hq.audit.read' },
];

const Center: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 bg-[var(--bg-app)] text-center">{children}</div>
);

const Gate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, errorMessage, refresh } = useHq();
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && status === 'signed-out') router.replace(`/login?next=${encodeURIComponent(router.asPath || '/hq')}`);
  }, [loading, status, router]);

  if (loading || status === 'loading' || status === 'signed-out') {
    return (
      <Center>
        <div className="w-9 h-9 border-[3px] border-money/40 border-t-signal rounded-full animate-spin" />
        <p className="text-sm font-semibold text-[--text-muted]">Opening Fellowship HQ…</p>
      </Center>
    );
  }
  if (status === 'denied') {
    return (
      <Center>
        <div className="w-12 h-12 rounded-2xl bg-signal-soft border border-signal/30 flex items-center justify-center">
          <Lock className="w-6 h-6 text-danger" />
        </div>
        <h1 className="display-2">No Fellowship HQ access</h1>
        <p className="text-base text-[--text-muted] max-w-[440px]">
          This account has no HQ role yet. Ask the Fellowship Advisor or the HQ owner to grant you access from People and access.
        </p>
        <p className="text-sm text-[--text-muted]">
          Signed in as <span className="font-semibold">{user?.email}</span>
        </p>
        <button onClick={() => router.replace('/')} className="btn btn-primary py-3 px-5 text-sm focus-ring">
          Go to TiEEdu home
        </button>
      </Center>
    );
  }
  if (status === 'error') {
    return (
      <Center>
        <div className="w-12 h-12 rounded-2xl bg-warning-soft border border-money/40 flex items-center justify-center">
          <ServerCrash className="w-6 h-6 text-amber-deep" />
        </div>
        <h1 className="display-2">Fellowship HQ is unavailable</h1>
        <p className="text-base text-[--text-muted] max-w-[460px]">
          {errorMessage || 'The HQ database is not responding.'} This is infrastructure, not your account; your access is unchanged.
        </p>
        <button onClick={() => void refresh()} className="btn btn-primary py-3 px-5 text-sm focus-ring">
          Try again
        </button>
      </Center>
    );
  }
  return <>{children}</>;
};

const Shell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const router = useRouter();
  const { logout } = useAuth();
  const { me, can } = useHq();
  const items = NAV.filter((i) => (Array.isArray(i.permission) ? i.permission.some((p) => can(p)) : can(i.permission)));
  const roleLabel = me?.roles.map((r) => r.label).join(' · ') || '';
  const isActive = (href: string) => (href === '/hq' ? router.pathname === '/hq' : router.pathname.startsWith(href));

  return (
    <div className="min-h-screen flex flex-col bg-app-warm">
      <header className="sticky top-0 z-40 border-b border-line bg-[var(--bg-surface)]/90 backdrop-blur-xl">
        <div className="px-4 h-12 flex items-center gap-3">
          <Link href="/hq" className="flex items-baseline gap-2 min-w-0 focus-ring rounded-md">
            <span className="font-display text-base font-extrabold tracking-tight text-brand-ink whitespace-nowrap">Fellowship HQ</span>
            <span className="text-sm font-semibold text-[--text-muted] truncate hidden sm:inline">/ {title}</span>
          </Link>
          <div className="flex-1" />
          <div className="hidden md:flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold text-body truncate max-w-[180px]">{me?.user.name || me?.user.email}</span>
            {roleLabel && (
              <span className="px-2 py-0.5 rounded-full bg-signal-soft text-brand-ink text-xs font-semibold truncate max-w-[260px]">{roleLabel}</span>
            )}
          </div>
          <button
            onClick={async () => {
              await logout();
              router.replace('/login?next=/hq');
            }}
            aria-label="Sign out"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-danger hover:bg-signal-soft focus-ring shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
        {/* Phone: scrollable strip */}
        <nav className="lg:hidden px-2 overflow-x-auto no-scrollbar" aria-label="HQ sections">
          <ul className="flex items-center gap-1 min-w-max pb-1.5">
            {items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold whitespace-nowrap focus-ring ${
                      active ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <div className="flex-1 flex min-w-0">
        {/* Desktop: left rail */}
        <aside className="hidden lg:block w-[232px] shrink-0 border-r border-line bg-[var(--bg-surface)]">
          <nav className="sticky top-12 p-3" aria-label="HQ sections">
            <ul className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold focus-ring ${
                        active ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>
        <main className="flex-1 min-w-0">
          <div className="mx-auto max-w-[1100px] px-4 py-6">{children}</div>
        </main>
      </div>
    </div>
  );
};

/** Wrap every /hq page in this: provider, guard, shell, noindex. */
export const HqPage: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <HqProvider>
    <Head>
      <title>{`${title} — Fellowship HQ`}</title>
      <meta name="robots" content="noindex, nofollow" />
    </Head>
    <Gate>
      <Shell title={title}>{children}</Shell>
    </Gate>
  </HqProvider>
);

// ---------------------------------------------------------------------------
// Small shared pieces for HQ screens
// ---------------------------------------------------------------------------

export const Panel: React.FC<{ title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }> = ({
  title,
  action,
  children,
  className = '',
}) => (
  <section className={`rounded-2xl border border-line bg-[var(--bg-surface)] ${className}`}>
    {(title || action) && (
      <div className="flex items-center justify-between gap-3 px-5 pt-4">
        {title && <h2 className="font-display text-base font-bold text-heading">{title}</h2>}
        {action}
      </div>
    )}
    <div className="p-5">{children}</div>
  </section>
);

export const PageTitle: React.FC<{ title: string; lead?: string; action?: React.ReactNode }> = ({ title, lead, action }) => (
  <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
    <div className="min-w-0">
      <h1 className="font-display text-2xl font-bold text-heading">{title}</h1>
      {lead && <p className="text-sm text-[--text-muted] mt-1 max-w-[680px]">{lead}</p>}
    </div>
    {action}
  </div>
);

export const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-sm text-[--text-muted] py-6 text-center">{children}</p>
);

export const ErrorNote: React.FC<{ message: string | null }> = ({ message }) =>
  message ? (
    <p role="alert" className="text-sm font-semibold text-danger bg-signal-soft border border-signal/30 rounded-xl px-3 py-2">
      {message}
    </p>
  ) : null;

export const inputCls =
  'w-full h-10 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-sm text-heading focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10';

export const textareaCls =
  'w-full rounded-xl border border-line bg-[var(--bg-surface)] px-3 py-2 text-sm text-heading focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10';

const IST = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const IST_DAY = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
export const fmtDateTime = (iso: string | null) => (iso ? IST.format(new Date(iso)) : '—');
export const fmtDate = (iso: string | null) => (iso ? IST_DAY.format(new Date(iso)) : '—');

const STATUS_STYLE: Record<string, string> = {
  signed: 'bg-success-soft text-success',
  confirmed: 'bg-success-soft text-success',
  accepted: 'bg-success-soft text-success',
  met: 'bg-success-soft text-success',
  requested: 'bg-signal-soft text-brand-ink',
  revoked: 'bg-warning-soft text-danger',
  declined: 'bg-surface-hover text-body',
  disputed: 'bg-warning-soft text-amber-deep',
  lapsed: 'bg-surface-hover text-body',
  no_show: 'bg-warning-soft text-amber-deep',
  not_started: 'bg-surface-hover text-body',
  in_progress: 'bg-signal-soft text-brand-ink',
  blocked: 'bg-warning-soft text-amber-deep',
  done: 'bg-success-soft text-success',
  pending: 'bg-signal-soft text-brand-ink',
  approved: 'bg-success-soft text-success',
  rejected: 'bg-warning-soft text-danger',
  withdrawn: 'bg-surface-hover text-body',
  expired: 'bg-surface-hover text-body',
  active: 'bg-success-soft text-success',
  disabled: 'bg-surface-hover text-body',
  overdue: 'bg-warning-soft text-danger',
  listed: 'bg-surface-hover text-body',
  registered: 'bg-success-soft text-success',
  open: 'bg-success-soft text-success',
  closed: 'bg-surface-hover text-body',
  cancelled: 'bg-surface-hover text-danger',
  setup: 'bg-surface-hover text-body',
  enrolment: 'bg-signal-soft text-brand-ink',
  testing: 'bg-warning-soft text-amber-deep',
  lab: 'bg-success-soft text-success',
  completed: 'bg-success-soft text-success',
  in_review: 'bg-signal-soft text-brand-ink',
  language_check: 'bg-signal-soft text-brand-ink',
  returned: 'bg-warning-soft text-amber-deep',
  live: 'bg-success-soft text-success',
  retired: 'bg-surface-hover text-body',
  draft: 'bg-surface-hover text-body',
  published: 'bg-success-soft text-success',
};

const STATUS_LABEL: Record<string, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  blocked: 'Blocked',
  done: 'Done',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  expired: 'Expired',
  active: 'Active',
  disabled: 'Disabled',
  overdue: 'Overdue',
  listed: 'Listed',
  registered: 'Registered',
  open: 'Open',
  closed: 'Closed',
  cancelled: 'Cancelled',
  setup: 'Setting up',
  enrolment: 'Enrolment open',
  testing: 'Testing',
  lab: 'Lab running',
  completed: 'Completed',
  in_review: 'Blind solve',
  language_check: 'Language check',
  returned: 'Returned',
  live: 'Live',
  retired: 'Retired',
  draft: 'Draft',
  published: 'Published',
  signed: 'Signed',
  revoked: 'Revoked',
  requested: 'Requested',
  accepted: 'Accepted',
  declined: 'Declined',
  no_show: 'No show',
  confirmed: 'Confirmed',
  disputed: 'Disputed',
  lapsed: 'Lapsed',
  met: 'Met',
};

export const StatusPill: React.FC<{ status: string }> = ({ status }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${STATUS_STYLE[status] || 'bg-surface-hover text-body'}`}>
    {STATUS_LABEL[status] || status}
  </span>
);

export const AlertIcon = BellRing;
