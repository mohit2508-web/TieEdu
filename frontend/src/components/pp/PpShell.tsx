import React, { createContext, useContext, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { pp, PpApiError } from '@/lib/ppApi';
import { ppGo, ppHref } from '@/lib/ppHost';
import { PpAvatar } from './PpAvatar';
import s from './pp.module.css';

/**
 * The prep portal frame, Ivory & Emerald (design approved 2026-12-10).
 * Desktop: an emerald sidebar with the student's photo, name, track and the
 * five sections. Phone: a slim top bar and a bottom tab bar. Nothing else of
 * TiEEdu is reachable from here (plan §16.2).
 */

export interface PpMe {
  account: { id: string; name: string; email: string; roll_no: string; branch?: string; terms_accepted_at: string; photo_v?: string | null; college_label?: string };
  programmes: { slug: string; name: string; company: string; active: boolean; valid_until: string; source: string }[];
}

interface ShellData {
  programme: { slug: string; name: string; company: string };
  week: number;
  weeks: number;
  tier: { key: string; label: string; target: string } | null;
  sections: { key: string; label: string; unlocked: boolean }[];
}

export const PpLink: React.FC<React.PropsWithChildren<{ href: string; className?: string; 'aria-current'?: any; 'aria-label'?: string }>> = ({ href, children, ...rest }) => (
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

const ShellCtx = createContext<{ me: PpMe | null; shell: ShellData | null; reloadMe: () => void }>({ me: null, shell: null, reloadMe: () => undefined });
/** The account and programme frame data, for pages inside PpShell. */
export const usePpShell = () => useContext(ShellCtx);

const ICONS: Record<string, string> = {
  today: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z',
  train: 'M4 5h6a3 3 0 013 3v12a2 2 0 00-2-2H4zM20 5h-6a3 3 0 00-3 3v12a2 2 0 012-2h7z',
  test: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M8 13l3 3 5-6',
  track: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  section: 'M21 12a8 8 0 01-11.6 7.1L3 21l1.9-6.4A8 8 0 1121 12z',
};

const Icon: React.FC<{ d: string; size?: number; w?: number }> = ({ d, size = 20, w = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export const PpShell: React.FC<React.PropsWithChildren<{ slug: string; tab: string; title: string; wide?: boolean }>> = ({ slug, tab, title, wide, children }) => {
  const { me, reload: reloadMe } = usePpMe();
  const router = useRouter();
  const { data: shell } = usePp<ShellData>(slug ? `/me/${encodeURIComponent(slug)}/shell` : null);

  // Before the router is ready the slug is empty; render no links until it is.
  if (!slug) return <div className={s.root}><Loading /></div>;

  const tabs = [
    { key: 'today', label: 'Today', path: '', icon: ICONS.today },
    { key: 'train', label: 'Train', path: '/train', icon: ICONS.train },
    { key: 'test', label: 'Test', path: '/test', icon: ICONS.test },
    { key: 'track', label: 'Track', path: '/track', icon: ICONS.track },
    ...(shell?.sections || []).filter((x) => x.unlocked).map((x) => ({ key: `section:${x.key}`, label: x.key === 'interview' ? 'Interview' : x.label, path: `/section/${x.key}`, icon: ICONS.section })),
  ];
  const others = (me?.programmes || []).filter((p) => p.active && p.slug !== slug);
  const name = me?.account.name || '';
  const programmeName = shell?.programme.name || me?.programmes.find((p) => p.slug === slug)?.name || '';

  const signOut = async () => {
    await pp('/auth/logout', { method: 'POST' }).catch(() => undefined);
    ppGo(router, '/pp/login');
  };

  return (
    <ShellCtx.Provider value={{ me, shell, reloadMe }}>
      <div className={s.root}>
        <Head>
          <title>{`${title} · ${programmeName || 'TiEEdu Prep'}`}</title>
          <meta name="robots" content="noindex, nofollow" />
          <meta name="theme-color" content="#0e3b2e" />
        </Head>

        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[272px] flex-col gap-6 bg-[#0e3b2e] px-5 py-7 text-[#e8f2ec] lg:flex">
          <div className="flex items-center gap-2.5 px-1.5">
            <span className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-[#d9c36a] text-base font-extrabold text-[#0e3b2e]">T</span>
            <span className="text-base font-bold">TiEEdu Prep</span>
          </div>
          <PpLink href={`/pp/${slug}/profile`} aria-current={tab === 'profile' ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-2xl p-3 transition ${tab === 'profile' ? 'bg-[#1e5c49]' : 'bg-[#134a3a] hover:bg-[#1a5443]'}`}>
            <PpAvatar name={name || ' '} v={me?.account.photo_v} size={48} ring />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold">{name || ' '}</span>
              <span className="block truncate text-xs text-[#a9c7b9]">{shell?.tier ? `${shell.tier.label} track` : 'Your profile'}</span>
            </span>
          </PpLink>
          <nav className="flex flex-col gap-1" aria-label="Sections">
            {tabs.map((t) => {
              const on = t.key === tab;
              return (
                <PpLink key={t.key} href={`/pp/${slug}${t.path}`} aria-current={on ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-[11px] text-[15px] transition ${on ? 'bg-[#f4f5f1] font-bold text-[#0e3b2e]' : 'text-[#cfe3d9] hover:bg-[#134a3a]'}`}>
                  <Icon d={t.icon} w={on ? 2 : 1.8} />
                  {t.label}
                </PpLink>
              );
            })}
          </nav>
          <div className="mt-auto space-y-3 px-1.5">
            {others.length > 0 && (
              <select aria-label="Switch programme" value={slug} onChange={(e) => ppGo(router, `/pp/${e.target.value}`, false)}
                className="w-full rounded-xl border border-[#2b5e4d] bg-[#134a3a] px-3 py-2 text-sm text-[#e8f2ec]">
                <option value={slug}>{programmeName}</option>
                {others.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
              </select>
            )}
            <PpLink href={`/pp/${slug}/doubts`} className={`flex items-center gap-2 text-sm ${tab === 'doubts' ? 'font-bold text-white' : 'text-[#cfe3d9] hover:text-white'}`}>
              <Icon d="M8 10h8M8 14h5M21 12a8 8 0 01-11.6 7.1L3 21l1.9-6.4A8 8 0 1121 12z" size={16} />My doubts
            </PpLink>
            <div className="text-xs text-[#a9c7b9]">{programmeName}{shell ? ` · Week ${Math.max(0, shell.week)} of ${shell.weeks}` : ''}</div>
            <button type="button" onClick={() => void signOut()} className="text-xs font-semibold text-[#cfe3d9] underline-offset-2 hover:underline">Sign out</button>
          </div>
        </aside>

        {/* Phone top bar */}
        <header className="sticky top-0 z-30 flex items-center gap-3 bg-[#0e3b2e] px-4 py-3 text-white lg:hidden">
          <PpLink href={`/pp/${slug}/profile`} aria-label="Your profile"><PpAvatar name={name || ' '} v={me?.account.photo_v} size={38} ring /></PpLink>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-bold leading-tight">{programmeName || 'TiEEdu Prep'}</div>
            <div className="truncate text-[11px] text-[#a9c7b9]">{shell ? `Week ${Math.max(0, shell.week)} of ${shell.weeks}${shell.tier ? ` · ${shell.tier.label} track` : ''}` : ' '}</div>
          </div>
          <button type="button" onClick={() => void signOut()} aria-label="Sign out" className="grid h-10 w-10 place-items-center rounded-xl text-[#cfe3d9] hover:bg-[#134a3a]">
            <Icon d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
          </button>
        </header>

        <main className={`px-4 pb-28 pt-5 sm:px-6 lg:ml-[272px] lg:px-10 lg:pb-12 lg:pt-8 ${wide ? '' : 'max-w-[1240px] lg:max-w-none'}`}>
          <div className={wide ? '' : 'mx-auto max-w-[1168px]'}>{children}</div>
        </main>

        {/* Phone tab bar */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e3e8e4] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Sections">
          <div className="mx-auto flex max-w-md">
            {tabs.map((t) => {
              const on = t.key === tab;
              return (
                <PpLink key={t.key} href={`/pp/${slug}${t.path}`} aria-current={on ? 'page' : undefined}
                  className={`flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 text-[11px] ${on ? 'font-extrabold text-[#0e5e45]' : 'text-[#6f7f78]'}`}>
                  <Icon d={t.icon} size={22} w={on ? 2.1 : 1.8} />
                  {t.label}
                </PpLink>
              );
            })}
          </div>
        </nav>
      </div>
    </ShellCtx.Provider>
  );
};

export const Card: React.FC<React.PropsWithChildren<{ className?: string; as?: 'section' | 'div' }>> = ({ className = '', as = 'section', children }) => {
  const Tag = as;
  return <Tag className={`${s.card} p-5 sm:p-6 ${className}`}>{children}</Tag>;
};

export const Loading = () => <div className="py-20 text-center text-sm text-[#5c6e66]">Loading…</div>;

export const ErrorBox: React.FC<{ error: any }> = ({ error }) => {
  const noAccess = error?.code === 'no_access';
  return (
    <Card className="mt-6 text-center">
      <p className="text-lg font-bold">{noAccess ? 'Your access has ended' : 'Something went wrong'}</p>
      <p className="mt-1 text-sm text-[#5c6e66]">{error?.message || 'Please try again.'}</p>
    </Card>
  );
};

export const PageHead: React.FC<{ eyebrow?: string; title: string; right?: React.ReactNode }> = ({ eyebrow, title, right }) => (
  <header className="mb-6 flex flex-wrap items-end gap-4">
    <div className="min-w-0 flex-1">
      {eyebrow && <div className="text-sm text-[#5c6e66]">{eyebrow}</div>}
      <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.5px] sm:text-[32px]">{title}</h1>
    </div>
    {right}
  </header>
);

/** Kind → label and the card colours of the design. */
export const KIND: Record<string, { label: string; bg: string; fg: string; sub: string }> = {
  lesson: { label: 'Lesson', bg: 'bg-[#e3efe8]', fg: 'text-[#0e5e45]', sub: 'text-[#44574f]' },
  video: { label: 'Video', bg: 'bg-[#e3efe8]', fg: 'text-[#0e5e45]', sub: 'text-[#44574f]' },
  problem: { label: 'Problem', bg: 'bg-[#f6ecc8]', fg: 'text-[#6b5512]', sub: 'text-[#5c5130]' },
  quiz: { label: 'Quiz', bg: 'bg-[#e6ecf6]', fg: 'text-[#2f4f86]', sub: 'text-[#44506a]' },
};

export const ACTION: Record<string, string> = { lesson: 'Read now', video: 'Watch', problem: 'Start solving', quiz: 'Take quiz' };

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => new Date(iso).toLocaleDateString('en-IN', opts);

export const closesIn = (iso: string) => {
  const ms = Date.parse(iso) - Date.now();
  if (!(ms > 0)) return '';
  const h = Math.floor(ms / 3_600_000);
  return h >= 48 ? `Closes ${fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short' })}` : `Closes in ${h}h ${Math.floor((ms % 3_600_000) / 60_000)}m`;
};
