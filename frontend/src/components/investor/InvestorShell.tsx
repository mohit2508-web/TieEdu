'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  BarChart3, Building2, Eye, FileText, Gauge, Globe2, IndianRupee, Lock, LogOut, Megaphone, Moon, RefreshCw, Settings2, Sparkles, Sun, TriangleAlert, Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { readTheme, setTheme } from '@/lib/theme';
import { InvError, InvestorMe, RANGES, RangeKey, Snapshot, investorMe, investorSnapshot } from '@/lib/investorApi';
import { VizStyle } from './Charts';

/**
 * Chrome, guard and shared data for every /investor screen
 * (INVESTOR_DASHBOARD_PLAN.md §5).
 *
 * One snapshot per period feeds every screen; it is kept for 30 seconds
 * in memory so moving between screens is instant, and refreshed every 60
 * seconds while the tab is visible. The investor side has no write action
 * anywhere — the server refuses them too.
 */

interface Ctx {
  me: InvestorMe | null;
  range: RangeKey;
  setRange: (r: RangeKey) => void;
  as: string | null;
  setAs: (id: string | null) => void;
  snap: Snapshot | null;
  error: string | null;
  loading: boolean;
  refresh: () => void;
}

const InvestorCtx = createContext<Ctx | null>(null);
export const useInvestor = (): Ctx => {
  const c = useContext(InvestorCtx);
  if (!c) throw new Error('useInvestor outside InvestorPage');
  return c;
};

const memo = new Map<string, { at: number; snap: Snapshot }>();
const SS_RANGE = 'tieedu_inv_range';
const SS_AS = 'tieedu_inv_as';

const NAV = [
  { href: '/investor', label: 'Overview', icon: Gauge },
  { href: '/investor/revenue', label: 'Revenue', icon: IndianRupee },
  { href: '/investor/deals', label: 'Schools & colleges', icon: Building2 },
  { href: '/investor/reach', label: 'Website reach', icon: Globe2 },
  { href: '/investor/product', label: 'Learners', icon: Users },
  { href: '/investor/updates', label: 'Updates', icon: Megaphone },
  { href: '/investor/report', label: 'Monthly report', icon: FileText, print: true },
  { href: '/investor/manage', label: 'Manage', icon: Settings2, admin: true },
];

const Center: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 bg-app-warm text-center">{children}</div>
);

function ago(iso: string | undefined, now: number): string {
  if (!iso) return '';
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

const Provider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const [me, setMe] = useState<InvestorMe | null>(null);
  const [meErr, setMeErr] = useState<InvError | null>(null);
  const [range, setRangeState] = useState<RangeKey>('30d');
  const [as, setAsState] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    try {
      const r = sessionStorage.getItem(SS_RANGE) as RangeKey | null;
      if (r && RANGES.some((x) => x.key === r)) setRangeState(r);
      setAsState(sessionStorage.getItem(SS_AS) || null);
    } catch {
      /* private mode */
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    investorMe()
      .then((m) => {
        setMe(m);
        // An admin's stored preview must still be an active investor.
        if (m.kind === 'admin') setAsState((cur) => (cur && m.investors?.some((i) => i.id === cur) ? cur : null));
      })
      .catch((e: InvError) => setMeErr(e));
  }, [authLoading, user]);

  const load = useCallback(
    async (force = false) => {
      if (!me) return;
      const key = `${range}|${as || ''}`;
      const hit = memo.get(key);
      if (!force && hit && Date.now() - hit.at < 30_000) {
        setSnap(hit.snap);
        return;
      }
      const id = ++reqId.current;
      setLoading(true);
      try {
        const s = await investorSnapshot(range, me.kind === 'admin' ? as : null);
        memo.set(key, { at: Date.now(), snap: s });
        if (id === reqId.current) {
          setSnap(s);
          setError(null);
        }
      } catch (e: any) {
        if (id === reqId.current) setError(e.message);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [me, range, as]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const setRange = (r: RangeKey) => {
    setRangeState(r);
    try {
      sessionStorage.setItem(SS_RANGE, r);
    } catch {
      /* ignore */
    }
  };
  const setAs = (id: string | null) => {
    setAsState(id);
    try {
      if (id) sessionStorage.setItem(SS_AS, id);
      else sessionStorage.removeItem(SS_AS);
    } catch {
      /* ignore */
    }
  };

  const value = useMemo<Ctx>(
    () => ({ me, range, setRange, as, setAs, snap, error, loading, refresh: () => void load(true) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me, range, as, snap, error, loading, load]
  );

  return (
    <InvestorCtx.Provider value={value}>
      <Gate meErr={meErr}>{children}</Gate>
    </InvestorCtx.Provider>
  );
};

const Gate: React.FC<{ meErr: InvError | null; children: React.ReactNode }> = ({ meErr, children }) => {
  const { user, loading } = useAuth();
  const { me } = useInvestor();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(router.asPath || '/investor')}`);
  }, [loading, user, router]);

  if (meErr) {
    const verify = meErr.code === 'verify_email';
    return (
      <Center>
        <div className="w-12 h-12 rounded-2xl bg-signal-soft border border-signal/30 flex items-center justify-center">
          <Lock className="w-6 h-6 text-danger" />
        </div>
        <h1 className="display-2">{verify ? 'Verify your email first' : 'No investor access'}</h1>
        <p className="text-base text-[--text-muted] max-w-[460px]">
          {verify
            ? 'For your security, the investor dashboard opens only after TiEEdu has confirmed you own this email address.'
            : meErr.status === 403
              ? 'This account is not on the investor list. If you are an investor, ask the TiEEdu team to add the email you sign in with.'
              : meErr.message}
        </p>
        {user?.email && (
          <p className="text-sm text-[--text-muted]">
            Signed in as <span className="font-semibold">{user.email}</span>
          </p>
        )}
        <Link href={verify ? '/verify-email' : '/'} className="btn btn-primary py-3 px-5 text-sm focus-ring">
          {verify ? 'Verify email' : 'Go to TiEEdu home'}
        </Link>
      </Center>
    );
  }
  if (loading || !user || !me) {
    return (
      <Center>
        <div className="w-9 h-9 border-[3px] border-money/40 border-t-signal rounded-full animate-spin" />
        <p className="text-sm font-semibold text-[--text-muted]">Opening the investor dashboard…</p>
      </Center>
    );
  }
  return <>{children}</>;
};

const ThemeButton: React.FC = () => {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.getAttribute('data-theme') === 'dark'), []);
  return (
    <button
      onClick={() => {
        const next = !dark;
        setTheme(next ? 'dark' : 'light');
        setDark(next);
      }}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={readTheme() === 'system' ? 'Following your device' : undefined}
      className="w-8 h-8 rounded-lg flex items-center justify-center text-body hover:bg-surface-hover focus-ring shrink-0"
    >
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};

export const RangePicker: React.FC = () => {
  const { range, setRange } = useInvestor();
  return (
    <div role="radiogroup" aria-label="Period" className="inline-flex items-center rounded-xl border border-line bg-[var(--bg-surface)] p-0.5">
      {RANGES.map((r) => (
        <button
          key={r.key}
          role="radio"
          aria-checked={range === r.key}
          onClick={() => setRange(r.key)}
          className={`px-2.5 py-1 rounded-[10px] text-xs font-bold tabular-nums focus-ring transition-colors ${
            range === r.key ? 'bg-brand-ink text-white' : 'text-[--text-muted] hover:text-heading'
          }`}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
};

const Shell: React.FC<{ title: string; wide?: boolean; children: React.ReactNode }> = ({ title, children }) => {
  const router = useRouter();
  const { logout } = useAuth();
  const { me, snap, as, setAs, loading, refresh, error } = useInvestor();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);
  const isAdmin = me?.kind === 'admin';
  const canPrint = isAdmin || me?.can_print;
  const items = NAV.filter((n) => (n.admin ? isAdmin : n.print ? canPrint : true));
  const isActive = (href: string) => (href === '/investor' ? router.pathname === '/investor' : router.pathname.startsWith(href));
  const who = me?.investor;
  const down = snap && (['hq', 'schools'] as const).filter((k) => snap.sources[k] === 'down');

  return (
    <div className="min-h-screen flex flex-col bg-app-warm print:bg-white">
      <VizStyle />
      <header className="sticky top-0 z-40 border-b border-line bg-[var(--bg-surface)]/90 backdrop-blur-xl print:hidden">
        <div className="px-4 h-14 flex items-center gap-3">
          <Link href="/investor" className="flex items-center gap-2 min-w-0 focus-ring rounded-md">
            <span className="w-8 h-8 rounded-xl bg-brand-ink text-white flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block font-display text-[15px] font-extrabold tracking-tight text-brand-ink whitespace-nowrap">TiEEdu Investor Room</span>
              <span className="block text-[11px] font-semibold text-[--text-muted] truncate">{title}</span>
            </span>
          </Link>
          <div className="flex-1" />
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold text-[--text-muted]" aria-live="polite">
            <span className={`w-2 h-2 rounded-full ${error ? 'bg-danger' : 'bg-success animate-pulse'}`} aria-hidden />
            {error ? 'Not updating' : `Live · updated ${ago(snap?.generated_at, now)}`}
          </span>
          <button onClick={refresh} aria-label="Refresh now" className="w-8 h-8 rounded-lg flex items-center justify-center text-body hover:bg-surface-hover focus-ring">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {isAdmin && (
            <label className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-[--text-muted]">
              <Eye className="w-4 h-4" aria-hidden />
              <span className="sr-only">View as</span>
              <select
                value={as || ''}
                onChange={(e) => setAs(e.target.value || null)}
                className="rounded-lg border border-line bg-[var(--bg-surface)] text-heading text-xs font-bold px-2 py-1 focus-ring"
              >
                <option value="">Owner view (all)</option>
                {me?.investors?.map((i) => (
                  <option key={i.id} value={i.id}>
                    As {i.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ThemeButton />
          <button
            onClick={async () => {
              await logout();
              router.replace('/login?next=/investor');
            }}
            aria-label="Sign out"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-danger hover:bg-signal-soft focus-ring shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
        <nav className="lg:hidden px-2 overflow-x-auto no-scrollbar" aria-label="Investor sections">
          <ul className="flex items-center gap-1 min-w-max pb-2">
            {items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold whitespace-nowrap focus-ring ${active ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}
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
        <aside className="hidden lg:flex flex-col w-[244px] shrink-0 border-r border-line bg-[var(--bg-surface)] print:hidden">
          <nav className="sticky top-14 p-3 flex flex-col gap-4" aria-label="Investor sections">
            <ul className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold focus-ring ${active ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="rounded-2xl border border-line p-3 text-[--text-muted] space-y-1.5 [&_p]:text-xs [&_p]:leading-relaxed">
              <p className="flex items-center gap-1.5 font-bold text-heading">
                <Lock className="w-3.5 h-3.5" /> View only
              </p>
              <p>Every number is counted live from TiEEdu&apos;s own records. Student identities are never shown.</p>
              {who && (
                <p className="pt-1">
                  Signed in for <span className="font-semibold text-heading">{who.name}</span>
                  {who.firm ? `, ${who.firm}` : ''}
                </p>
              )}
            </div>
          </nav>
        </aside>
        <main className="flex-1 min-w-0">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6 space-y-4">
            {snap?.test_data && (
              <Banner tone="warn">Test data: test payments are included on this server. Real investors never see this setting.</Banner>
            )}
            {isAdmin && as && who && (
              <Banner tone="info">
                You are seeing exactly what {who.name} sees. <button className="underline font-bold focus-ring rounded" onClick={() => setAs(null)}>Back to owner view</button>
              </Banner>
            )}
            {down && down.length > 0 && (
              <Banner tone="warn">Some institution data could not be read just now ({down.join(', ')}). Those numbers are left out, not counted as zero. Try refreshing in a minute.</Banner>
            )}
            {error && !snap && <Banner tone="warn">{error}</Banner>}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export const Banner: React.FC<{ tone: 'warn' | 'info'; children: React.ReactNode }> = ({ tone, children }) => (
  <div
    role="status"
    className={`flex items-start gap-2 rounded-2xl border px-4 py-2.5 text-sm print:hidden ${
      tone === 'warn' ? 'border-money/40 bg-warning-soft text-heading' : 'border-signal/30 bg-signal-soft text-heading'
    }`}
  >
    {tone === 'warn' ? <TriangleAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-deep" /> : <Sparkles className="w-4 h-4 mt-0.5 shrink-0 text-signal" />}
    <div>{children}</div>
  </div>
);

/** Wrap every /investor page in this: data provider, guard, shell, noindex. */
export const InvestorPage: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <Provider>
    <Head>
      <title>{`${title} · TiEEdu Investor Room`}</title>
      <meta name="robots" content="noindex, nofollow" />
    </Head>
    <Shell title={title}>{children}</Shell>
  </Provider>
);

// ---------------------------------------------------------------------------
// Shared building blocks for the screens
// ---------------------------------------------------------------------------

export const PageHead: React.FC<{ title: string; lead?: string; right?: React.ReactNode; eyebrow?: string }> = ({ title, lead, right, eyebrow }) => {
  const { snap } = useInvestor();
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pt-1">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[--text-muted]">{eyebrow ?? (snap?.range.label || 'Loading')}</p>
        <h1 className="font-display text-[28px] sm:text-[32px] leading-tight font-extrabold tracking-tight text-heading">{title}</h1>
        {lead && <p className="mt-1 text-sm text-[--text-muted] max-w-[640px]">{lead}</p>}
      </div>
      <div className="flex items-center gap-2 print:hidden">{right ?? <RangePicker />}</div>
    </div>
  );
};

export const Card: React.FC<{ title?: string; sub?: string; action?: React.ReactNode; className?: string; children: React.ReactNode }> = ({ title, sub, action, className = '', children }) => (
  <section className={`rounded-3xl border border-line bg-[var(--bg-surface)] p-5 shadow-[0_1px_0_rgba(0,0,0,0.02)] ${className}`}>
    {(title || action) && (
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          {title && <h2 className="font-display text-base font-extrabold text-heading">{title}</h2>}
          {sub && <p className="text-xs text-[--text-muted] mt-0.5">{sub}</p>}
        </div>
        {action}
      </div>
    )}
    {children}
  </section>
);

export const Change: React.FC<{ pct: number | null; invert?: boolean }> = ({ pct, invert }) => {
  if (pct === null || pct === undefined) return <span className="text-xs font-semibold text-[--text-muted]">no earlier period</span>;
  const up = pct >= 0;
  const good = invert ? !up : up;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-bold tabular-nums ${pct === 0 ? 'text-[--text-muted]' : good ? 'text-success' : 'text-danger'}`}>
      <span aria-hidden>{pct === 0 ? '•' : up ? '▲' : '▼'}</span>
      <span>
        {Math.abs(pct)}%<span className="sr-only">{up ? ' up' : ' down'}</span>
      </span>
      <span className="font-semibold text-[--text-muted] ml-1">vs previous</span>
    </span>
  );
};

export const Skeleton: React.FC<{ h?: number }> = ({ h = 120 }) => (
  <div className="rounded-3xl border border-line bg-[var(--bg-surface)] animate-pulse" style={{ height: h }} />
);

/** Small table toggle: every chart has its numbers one click away. */
export const TableToggle: React.FC<{ open: boolean; onToggle: () => void }> = ({ open, onToggle }) => (
  <button onClick={onToggle} className="text-xs font-bold text-link focus-ring rounded print:hidden" aria-pressed={open}>
    {open ? 'Show chart' : 'Show table'}
  </button>
);
