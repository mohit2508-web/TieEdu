import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { Wordmark } from './ui';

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

const NAV = [
  { href: '/org', label: 'Home' },
  { href: '/org/drives', label: 'Drives' },
  { href: '/org/page', label: 'Public page' },
  { href: '/org/members', label: 'People' },
  { href: '/org/agreement', label: 'Agreement' },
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
        <div className="flex min-h-screen items-center justify-center text-sm text-ink-soft">Checking your session…</div>
      ) : (
        <Ctx.Provider value={{ home, reload: () => void load() }}>
          <header className="border-b border-rule bg-card">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div>
                <Wordmark small />
                <p className="text-xs font-semibold text-ink-soft">{home.org.name}</p>
              </div>
              <nav aria-label="Organisation" className="flex flex-wrap gap-1">
                {NAV.map((n) => {
                  const active = n.href === '/org' ? router.pathname === '/org' : router.pathname.startsWith(n.href);
                  return (
                    <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${active ? 'bg-teal text-white' : 'text-ink hover:bg-paper'}`}>
                      {n.label}
                    </Link>
                  );
                })}
              </nav>
              <div className="text-right text-xs text-ink-soft">
                <p className="font-semibold text-ink">{home.me.name || home.me.email}</p>
                <p>{home.me.roleLabel}</p>
                <button onClick={logout} className="font-semibold text-teal underline">
                  Sign out
                </button>
              </div>
            </div>
          </header>
          <main className="mx-auto max-w-5xl px-5 py-8">{children}</main>
        </Ctx.Provider>
      )}
    </>
  );
}
