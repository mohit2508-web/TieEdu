import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { pp, PpApiError } from '@/lib/ppApi';
import { ppGo, ppHref } from '@/lib/ppHost';

/**
 * The prep portal frame (plan §16.2): the programme name, and only four tabs
 * (five when an add-on such as the Interview Sprint is unlocked). No site
 * navigation, feed, store or anything else to wander off to.
 */

export interface PpMe {
  account: { id: string; name: string; email: string; roll_no: string; terms_accepted_at: string };
  programmes: { slug: string; name: string; company: string; active: boolean; valid_until: string; source: string }[];
}

export const PpLink: React.FC<React.PropsWithChildren<{ href: string; className?: string; 'aria-current'?: any }>> = ({ href, children, ...rest }) => (
  <Link href={href} as={ppHref(href)} {...rest}>
    {children}
  </Link>
);

/** Loads the signed-in prep account; sends to the sign-in page when there is none. */
export function usePpMe(): { me: PpMe | null; loading: boolean; reload: () => void } {
  const router = useRouter();
  const [me, setMe] = useState<PpMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    pp<PpMe>('/auth/me')
      .then((m) => live && setMe(m))
      .catch((e) => {
        if (e instanceof PpApiError && e.status === 401) ppGo(router, `/pp/login?next=${encodeURIComponent(router.asPath)}`);
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { me, loading, reload: () => setTick((t) => t + 1) };
}

const TABS = [
  { key: 'today', label: 'Today', path: '', icon: 'M3 12l9-9 9 9M5 10v10h14V10' },
  { key: 'train', label: 'Train', path: '/train', icon: 'M4 5h7a3 3 0 013 3v11a2 2 0 00-2-2H4zM20 5h-7a3 3 0 00-3 3v11a2 2 0 012-2h8z' },
  { key: 'test', label: 'Test', path: '/test', icon: 'M9 5h6M9 3h6v4H9zM6 5H5a1 1 0 00-1 1v14a1 1 0 001 1h14a1 1 0 001-1V6a1 1 0 00-1-1h-1M8 13l3 3 5-6' },
  { key: 'track', label: 'Track', path: '/track', icon: 'M4 19V9M10 19V5M16 19v-7M22 19H2' },
];

export const PpShell: React.FC<React.PropsWithChildren<{ slug: string; tab: string; title: string; sections?: { key: string; label: string; unlocked: boolean }[] }>> = ({ slug, tab, title, sections = [], children }) => {
  const { me } = usePpMe();
  const router = useRouter();
  const programme = me?.programmes.find((p) => p.slug === slug);
  const extra = sections.filter((s) => s.unlocked).map((s) => ({ key: `section:${s.key}`, label: s.key === 'interview' ? 'Interview' : s.label, path: `/section/${s.key}`, icon: 'M8 10h8M8 14h5M21 12a8 8 0 01-11.6 7.1L3 21l1.9-6.4A8 8 0 1121 12z' }));
  const tabs = [...TABS, ...extra];
  const others = (me?.programmes || []).filter((p) => p.active && p.slug !== slug);

  // Before the router is ready the slug is empty; render no links until it is.
  if (!slug) return <div className="min-h-screen bg-[#f7f6f2] dark:bg-slate-950"><Loading /></div>;

  const signOut = async () => {
    await pp('/auth/logout', { method: 'POST' }).catch(() => undefined);
    ppGo(router, '/pp/login');
  };

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Head>
        <title>{`${title} · ${programme?.name || 'TiEEdu Prep'}`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="theme-color" content="#1e293b" />
      </Head>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <PpLink href={`/pp/${slug}`} className="flex min-w-0 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">T</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight">{programme?.name || '…'}</span>
              <span className="block truncate text-[11px] text-slate-500">TiEEdu Prep</span>
            </span>
          </PpLink>
          <nav className="ml-6 hidden gap-1 md:flex" aria-label="Sections">
            {tabs.map((t) => (
              <PpLink key={t.key} href={`/pp/${slug}${t.path}`} aria-current={t.key === tab ? 'page' : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${t.key === tab ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                {t.label}
              </PpLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {others.length > 0 && (
              <select aria-label="Switch programme" className="max-w-[9rem] rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                value={slug} onChange={(e) => ppGo(router, `/pp/${e.target.value}`, false)}>
                <option value={slug}>{programme?.name || slug}</option>
                {others.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
              </select>
            )}
            <details className="relative">
              <summary className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-full bg-slate-200 text-xs font-semibold dark:bg-slate-700" aria-label="Account">
                {(me?.account.name || '?').slice(0, 1).toUpperCase()}
              </summary>
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <div className="px-2 py-1.5">
                  <div className="font-medium">{me?.account.name}</div>
                  <div className="truncate text-xs text-slate-500">{me?.account.email}</div>
                </div>
                <PpLink href={`/pp/${slug}/doubts`} className="block rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">My doubts</PpLink>
                <PpLink href="/pp/account" className="block rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">Devices</PpLink>
                <button onClick={signOut} className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">Sign out</button>
              </div>
            </details>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-5 md:pb-12">{children}</main>
      {/* Phone tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900 md:hidden" aria-label="Sections">
        <div className="mx-auto flex max-w-md">
          {tabs.map((t) => (
            <PpLink key={t.key} href={`/pp/${slug}${t.path}`} aria-current={t.key === tab ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${t.key === tab ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>
              {t.label}
            </PpLink>
          ))}
        </div>
      </nav>
    </div>
  );
};

export const Card: React.FC<React.PropsWithChildren<{ className?: string }>> = ({ className = '', children }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</section>
);

export const Loading = () => <div className="py-16 text-center text-sm text-slate-500">Loading…</div>;

export const ErrorBox: React.FC<{ error: any }> = ({ error }) => {
  const noAccess = error?.code === 'no_access';
  return (
    <Card className="mt-6 text-center">
      <p className="font-medium">{noAccess ? 'Your access has ended' : 'Something went wrong'}</p>
      <p className="mt-1 text-sm text-slate-500">{error?.message || 'Please try again.'}</p>
    </Card>
  );
};

/** Load a /me/:slug/... resource with loading + error state. */
export function usePp<T>(path: string | null): { data: T | null; error: any; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<any>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setError(null);
    pp<T>(path).then((d) => live && setData(d)).catch((e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [path, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}
