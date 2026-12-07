import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { Wordmark } from './ui';

export interface Me {
  staff: { staffId: string; email: string; name: string; roles: { role: string; label: string }[] };
  permissions: string[];
  assignableRoles: string[];
  /** E8a: set when an organisation's own person (college, company) uses the console. */
  org?: { orgId: string; name: string; type: string; status: string; role: string };
}

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext)!;
export const canDo = (me: Me, p: string) => me.permissions.includes('*') || me.permissions.includes(p);
/** True when the console is used by an organisation (it sees only its own records). */
export const isOrgMode = (me: Me) => !!me.org;

/** What an organisation's people get in the console: their own bank, assessments and exams. */
const ORG_NAV = new Set(['/ops/banks', '/ops/review', '/ops/assessments', '/ops/sittings']);
/** Exact console pages an organisation may open (the API refuses the rest anyway). */
const ORG_PAGES = new Set(['/ops/banks', '/ops/banks/[id]', '/ops/items/[id]', '/ops/review', '/ops/review/[id]', '/ops/assessments', '/ops/assessments/[id]', '/ops/sittings', '/ops/sittings/[id]']);
const ORG_ROLE_LABELS: Record<string, string> = { org_owner: 'Owner', recruiter: 'Recruiter / exam manager', author: 'Question author', reviewer: 'Question reviewer', org_proctor: 'Proctor', org_viewer: 'Viewer' };

const NAV: { href: string; label: string; perm?: string }[] = [
  { href: '/ops', label: 'Home' },
  { href: '/ops/tasks', label: 'Tasks', perm: 'ex.task.view' },
  { href: '/ops/orgs', label: 'Organisations', perm: 'ex.org.view' },
  { href: '/ops/banks', label: 'Question banks', perm: 'ex.item.view' },
  { href: '/ops/review', label: 'Review queue', perm: 'ex.item.review' },
  { href: '/ops/assessments', label: 'Assessments', perm: 'ex.assessment.view' },
  { href: '/ops/sittings', label: 'Exams', perm: 'ex.sitting.view' },
  { href: '/ops/drives', label: 'Drives', perm: 'ex.drive.view' },
  { href: '/ops/contests', label: 'Contests', perm: 'ex.contest.manage' },
  { href: '/ops/integrity', label: 'Integrity review', perm: 'ex.integrity.review' },
  { href: '/ops/marking', label: 'Marking', perm: 'ex.marking.mark' },
  { href: '/ops/leaks', label: 'Leak tracing', perm: 'ex.leak.trace' },
  { href: '/ops/centres', label: 'Test centres', perm: 'ex.centre.manage' },
  { href: '/ops/door', label: 'Door check-in', perm: 'ex.centre.invigilate' },
  { href: '/ops/bridge', label: 'tieedu.in link', perm: 'ex.sitting.view' },
  { href: '/ops/access', label: 'Access register', perm: 'ex.access.request' },
  { href: '/ops/staff', label: 'Exam team', perm: 'ex.staff.view' },
  { href: '/ops/audit', label: 'Audit log', perm: 'ex.audit.view' },
];

/** Every /ops page: checks the staff session, shows the side menu by permission. */
export default function OpsShell({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const checked = useRef(false);

  // Once per page load. Depending on `router` would re-run on every route
  // change and fire a second redirect that aborts the first.
  useEffect(() => {
    if (!router.isReady || checked.current) return;
    checked.current = true;
    api<Me>('/console/me').then(setMe, (e) => {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) router.replace(`/ops/login?next=${encodeURIComponent(router.asPath)}`);
    });
  }, [router.isReady, router]);

  const logout = async () => {
    if (me?.org) {
      await api('/org/auth/logout', { body: {} }).catch(() => {});
      router.replace('/org/login');
      return;
    }
    await api('/staff/auth/logout', { body: {} }).catch(() => {});
    router.replace('/ops/login');
  };
  const nav = !me ? [] : me.org ? [{ href: '/org', label: '← Organisation home' }, ...NAV.filter((n) => ORG_NAV.has(n.href) && (!n.perm || canDo(me, n.perm)))] : NAV.filter((n) => !n.perm || canDo(me, n.perm));

  return (
    <>
      <Head>
        <title>{`${title} · ${me?.org ? `${me.org.name} · TiEEdu Exam` : 'TiEEdu Exam Ops'}`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      {!me ? (
        <div className="flex min-h-screen items-center justify-center text-sm text-ink-soft">Checking your session…</div>
      ) : (
        <MeContext.Provider value={me}>
          <div className="min-h-screen md:flex">
            <aside className="border-b border-rule bg-card md:min-h-screen md:w-60 md:border-b-0 md:border-r">
              <div className="px-5 py-4">
                <Wordmark small />
                {me.org ? (
                  <>
                    <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-ink-soft">Exam console</p>
                    <p className="text-sm font-semibold text-ink" data-testid="console-org">{me.org.name}</p>
                  </>
                ) : (
                  <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-ink-soft">Ops console</p>
                )}
              </div>
              <nav aria-label="Ops" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
                {nav.map((n) => {
                  const active = n.href === '/ops' ? router.pathname === '/ops' : router.pathname.startsWith(n.href);
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      aria-current={active ? 'page' : undefined}
                      className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${active ? 'bg-teal text-white' : 'text-ink hover:bg-paper'}`}
                    >
                      {n.label}
                    </Link>
                  );
                })}
              </nav>
              <div className="hidden border-t border-rule px-5 py-4 text-xs text-ink-soft md:block">
                <p className="font-semibold text-ink">{me.staff.name}</p>
                <p className="truncate">{me.staff.email}</p>
                <p className="mt-1">{me.org ? ORG_ROLE_LABELS[me.org.role] || me.org.role : me.staff.roles.map((r) => r.label).join(', ')}</p>
                <button onClick={logout} className="mt-3 font-semibold text-teal underline">
                  Sign out
                </button>
              </div>
            </aside>
            <main className="flex-1 px-5 py-8 md:px-10">
              <div className="mx-auto max-w-6xl">
                {me.org && !ORG_PAGES.has(router.pathname) ? (
                  <div className="card max-w-xl space-y-2" data-testid="org-blocked">
                    <p className="font-semibold">This screen is for the TiEEdu exam team.</p>
                    <p className="text-sm text-ink-soft">{me.org.name} can use the question bank, tests and exams from the menu.</p>
                    <Link href="/org" className="text-sm font-semibold text-teal underline">
                      Back to {me.org.name}
                    </Link>
                  </div>
                ) : (
                  children
                )}
              </div>
              <button onClick={logout} className="mt-10 text-sm font-semibold text-teal underline md:hidden">
                Sign out
              </button>
            </main>
          </div>
        </MeContext.Provider>
      )}
    </>
  );
}
