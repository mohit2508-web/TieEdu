import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft, Building2, CalendarClock, ClipboardCheck, DoorOpen, FileStack, Gauge, KeyRound, Library, Link2, ListChecks, LogOut, Menu, PenLine, ScanSearch,
  ScrollText, ShieldAlert, Trophy, Users, Warehouse, Briefcase, X, type LucideIcon,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { Avatar, Wordmark } from './ui';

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

type NavItem = { href: string; label: string; perm?: string; icon: LucideIcon };
const GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: '',
    items: [
      { href: '/ops', label: 'Home', icon: Gauge },
      { href: '/ops/tasks', label: 'Tasks', perm: 'ex.task.view', icon: ListChecks },
    ],
  },
  {
    title: 'Content',
    items: [
      { href: '/ops/banks', label: 'Question banks', perm: 'ex.item.view', icon: Library },
      { href: '/ops/review', label: 'Review queue', perm: 'ex.item.review', icon: ClipboardCheck },
      { href: '/ops/assessments', label: 'Assessments', perm: 'ex.assessment.view', icon: FileStack },
    ],
  },
  {
    title: 'Exams',
    items: [
      { href: '/ops/sittings', label: 'Exams', perm: 'ex.sitting.view', icon: CalendarClock },
      { href: '/ops/drives', label: 'Drives', perm: 'ex.drive.view', icon: Briefcase },
      { href: '/ops/contests', label: 'Contests', perm: 'ex.contest.manage', icon: Trophy },
      { href: '/ops/centres', label: 'Test centres', perm: 'ex.centre.manage', icon: Warehouse },
      { href: '/ops/door', label: 'Door check-in', perm: 'ex.centre.invigilate', icon: DoorOpen },
    ],
  },
  {
    title: 'After the exam',
    items: [
      { href: '/ops/integrity', label: 'Integrity review', perm: 'ex.integrity.review', icon: ShieldAlert },
      { href: '/ops/marking', label: 'Marking', perm: 'ex.marking.mark', icon: PenLine },
      { href: '/ops/leaks', label: 'Leak tracing', perm: 'ex.leak.trace', icon: ScanSearch },
    ],
  },
  {
    title: 'Administration',
    items: [
      { href: '/ops/orgs', label: 'Organisations', perm: 'ex.org.view', icon: Building2 },
      { href: '/ops/staff', label: 'Exam team', perm: 'ex.staff.view', icon: Users },
      { href: '/ops/access', label: 'Access register', perm: 'ex.access.request', icon: KeyRound },
      { href: '/ops/bridge', label: 'tieedu.in link', perm: 'ex.sitting.view', icon: Link2 },
      { href: '/ops/audit', label: 'Audit log', perm: 'ex.audit.view', icon: ScrollText },
    ],
  },
];

/** Every /ops page: checks the staff session, shows the side menu by permission. */
export default function OpsShell({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [drawer, setDrawer] = useState(false);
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
  useEffect(() => setDrawer(false), [router.asPath]);

  const logout = async () => {
    if (me?.org) {
      await api('/org/auth/logout', { body: {} }).catch(() => {});
      router.replace('/org/login');
      return;
    }
    await api('/staff/auth/logout', { body: {} }).catch(() => {});
    router.replace('/ops/login');
  };
  const allowed = (n: NavItem) => !!me && (!n.perm || canDo(me, n.perm)) && (!me.org || ORG_NAV.has(n.href));
  const groups = !me
    ? []
    : me.org
      ? [{ title: '', items: [{ href: '/org', label: '← Organisation home', icon: ArrowLeft } as NavItem] }, { title: 'Exams', items: GROUPS.flatMap((g) => g.items).filter(allowed) }]
      : GROUPS.map((g) => ({ ...g, items: g.items.filter(allowed) })).filter((g) => g.items.length);
  const roleText = me ? (me.org ? ORG_ROLE_LABELS[me.org.role] || me.org.role : me.staff.roles.map((r) => r.label).join(', ')) : '';

  const navList = (
    <nav aria-label="Ops" className="space-y-5">
      {groups.map((g, gi) => (
        <div key={gi}>
          {g.title && <p className="mb-1.5 px-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8593AB]">{g.title}</p>}
          <div className="space-y-0.5">
            {g.items.map((n) => {
              const active = n.href === '/ops' ? router.pathname === '/ops' : n.href === '/org' ? false : router.pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? 'page' : undefined}
                  className={`group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition ${active ? 'bg-white/[0.09] text-white' : 'text-[#B7C1D2] hover:bg-white/[0.05] hover:text-white'}`}
                >
                  {active && <span aria-hidden className="absolute -left-3 bottom-2 top-2 w-[3px] rounded-r-full bg-gradient-to-b from-brass-light to-brass" />}
                  <n.icon aria-hidden className={`h-4 w-4 shrink-0 ${active ? 'text-brass-light' : 'text-[#7D8BA3] group-hover:text-[#C5CDDA]'}`} />
                  {n.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <div>
      <Wordmark small light />
      {me?.org ? (
        <>
          <p className="mt-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8593AB]">Exam console</p>
          <p className="text-sm font-semibold text-white" data-testid="console-org">
            {me.org.name}
          </p>
        </>
      ) : (
        <p className="mt-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8593AB]">Ops console</p>
      )}
    </div>
  );

  const userCard = me && (
    <div className="flex items-center gap-3">
      <Avatar name={me.staff.name} />
      <div className="min-w-0 flex-1 text-xs">
        <p className="truncate font-semibold text-white">{me.staff.name}</p>
        <p className="truncate text-[#7D8BA3]">{me.staff.email}</p>
        <p className="mt-0.5 truncate text-brass-light">{roleText}</p>
      </div>
    </div>
  );

  return (
    <>
      <Head>
        <title>{`${title} · ${me?.org ? `${me.org.name} · TiEEdu Exam` : 'TiEEdu Exam Ops'}`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      {!me ? (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-sm text-ink-soft">
          <Wordmark />
          <p className="flex items-center gap-2">
            <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal" /> Checking your session…
          </p>
        </div>
      ) : (
        <MeContext.Provider value={me}>
          <div className="min-h-screen lg:flex">
            {/* Wide screens: fixed side menu */}
            <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:bg-navy-900">
              <div className="px-5 pb-4 pt-5">{brand}</div>
              <div className="flex-1 overflow-y-auto px-3 pb-4">{navList}</div>
              <div className="border-t border-white/[0.07] p-4">
                {userCard}
                <button onClick={logout} className="btn btn-sm mt-3 w-full border border-white/15 text-[#C5CDDA] hover:border-white/30 hover:text-white">
                  <LogOut aria-hidden className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            </aside>
            {/* Small screens: top bar + drawer */}
            <div className="sticky top-0 z-30 flex h-14 items-center justify-between bg-navy-900 px-4 lg:hidden">
              <Wordmark small light />
              <button type="button" className="btn btn-sm border border-white/15 text-white" aria-expanded={drawer} aria-controls="ops-drawer" onClick={() => setDrawer(true)}>
                <Menu aria-hidden className="h-4 w-4" />
                Menu
              </button>
            </div>
            {drawer && (
              <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
                <button type="button" aria-label="Close menu" className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]" onClick={() => setDrawer(false)} />
                <div id="ops-drawer" className="absolute inset-y-0 left-0 flex w-[17rem] max-w-[85vw] animate-fade-up flex-col bg-navy-900 shadow-lift">
                  <div className="flex items-start justify-between px-5 pb-4 pt-5">
                    {brand}
                    <button type="button" className="btn btn-sm -mr-2 text-white" onClick={() => setDrawer(false)}>
                      <X aria-hidden className="h-4 w-4" />
                      <span className="sr-only">Close menu</span>
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto px-3 pb-4">{navList}</div>
                  <div className="border-t border-white/[0.07] p-4">{userCard}</div>
                </div>
              </div>
            )}
            <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
              <div className="mx-auto max-w-6xl animate-fade-up">
                {me.org && !ORG_PAGES.has(router.pathname) ? (
                  <div className="card max-w-xl space-y-2" data-testid="org-blocked">
                    <p className="font-semibold">This screen is for the TiEEdu exam team.</p>
                    <p className="text-sm text-ink-soft">{me.org.name} can use the question bank, tests and exams from the menu.</p>
                    <Link href="/org" className="link text-sm">
                      Back to {me.org.name}
                    </Link>
                  </div>
                ) : (
                  children
                )}
              </div>
              <button onClick={logout} className="btn-ghost btn-sm mt-12 lg:hidden">
                <LogOut aria-hidden className="h-3.5 w-3.5" />
                Sign out
              </button>
            </main>
          </div>
        </MeContext.Provider>
      )}
    </>
  );
}

