import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { Briefcase, FileSignature, Globe2, Home, LogOut, Users, type LucideIcon } from 'lucide-react';
import { Avatar, Wordmark } from './ui';

export interface OrgHome {
  me: { name: string; email: string; role: string; roleLabel: string; permissions: string[] };
  org: { slug: string; name: string; type: string; domain: string | null; status: string; verified_at: string | null };
  page: { status: string; hiddenReason?: string | null };
  members: number;
  agreement: { version: string; acceptedAt: string } | null;
  nextSteps: string[];
}

const Ctx = createContext<{ home: OrgHome; reload: () => void } | null>(null);
export const useOrg = () => useContext(Ctx)!;
export const orgCan = (h: OrgHome, p: string) => h.me.permissions.includes(p);

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/org', label: 'Home', icon: Home },
  { href: '/org/drives', label: 'Drives', icon: Briefcase },
  { href: '/org/page', label: 'Public page', icon: Globe2 },
  { href: '/org/members', label: 'People', icon: Users },
  { href: '/org/agreement', label: 'Agreement', icon: FileSignature },
];

/** Every /org page: checks the organisation session, shows the menu. */
export default function OrgShell({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const [home, setHome] = useState<OrgHome | null>(null);
  const checked = useRef(false);
  const load = () =>
    api<OrgHome>('/org/home').then(setHome, (e) => {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) router.replace(`/org/login?next=${encodeURIComponent(router.asPath)}`);
    });
  useEffect(() => {
    if (!router.isReady || checked.current) return;
    checked.current = true;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);
  const logout = async () => {
    await api('/org/auth/logout', { body: {} }).catch(() => {});
    router.replace('/org/login');
  };
  return (
    <>
      <Head>
        <title>{`${title} · ${home?.org.name || 'Organisation'} · TiEEdu Exam`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      {!home ? (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-sm text-ink-soft">
          <Wordmark />
          <p className="flex items-center gap-2">
            <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal" /> Checking your session…
          </p>
        </div>
      ) : (
        <Ctx.Provider value={{ home, reload: () => void load() }}>
          <header className="sticky top-0 z-30 bg-navy-900/95 backdrop-blur-md">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
              <div className="flex items-center gap-3">
                <Wordmark small light />
                <span aria-hidden className="hidden h-6 w-px bg-white/15 sm:block" />
                <span className="flex items-center gap-2">
                  <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-xs font-bold text-brass-light ring-1 ring-white/15">
                    {home.org.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-[14rem] truncate text-sm font-semibold text-white">{home.org.name}</span>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="hidden text-right text-xs leading-tight sm:block">
                  <p className="font-semibold text-white">{home.me.name || home.me.email}</p>
                  <p className="text-brass-light">{home.me.roleLabel}</p>
                </div>
                <Avatar name={home.me.name || home.me.email} size="sm" />
                <button onClick={logout} className="btn btn-sm border border-white/15 text-[#C5CDDA] hover:border-white/30 hover:text-white">
                  <LogOut aria-hidden className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            </div>
            <nav aria-label="Organisation" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4">
              {NAV.map((n) => {
                const active = n.href === '/org' ? router.pathname === '/org' : router.pathname.startsWith(n.href);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative inline-flex shrink-0 items-center gap-2 px-3 pb-2.5 pt-1.5 text-sm font-medium transition ${active ? 'text-white after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:rounded-full after:bg-brass' : 'text-[#A9B3C4] hover:text-white'}`}
                  >
                    <n.icon aria-hidden className="h-4 w-4" />
                    {n.label}
                  </Link>
                );
              })}
            </nav>
          </header>
          <main className="mx-auto max-w-6xl animate-fade-up px-5 py-8 sm:py-10">{children}</main>
        </Ctx.Provider>
      )}
    </>
  );
}
