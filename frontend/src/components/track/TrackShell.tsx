import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useTrackSession } from '@/lib/trackSession';
import { getAdminOrg, setAdminOrg, tget, TrackError, TrackMe, Role } from '@/lib/trackApi';
import { VIZ_CSS } from './charts';
import { Button, cx, ErrorNote, Skeleton, Toaster } from './ui';

/**
 * Campus Track portal shell (CAMPUS_TRACK_PLAN.md §9): the college's own
 * branding, a role-based rail, and nothing from the rest of TiEEdu.
 */

const TRACK_CSS = `
.trk-root { --trk-accent: #1F6F5C; }
.trk-accent-bg { background: var(--trk-accent); }
.trk-accent-text { color: var(--trk-accent); }
.trk-ring:focus { --tw-ring-color: color-mix(in srgb, var(--trk-accent) 35%, transparent); }
.trk-good { color: #0a7d0a; }
.trk-pill { box-shadow: inset 0 0 0 1px var(--pill-ring); background: var(--pill-bg); color: var(--pill-ink); }
.trk-pill-ready { --pill-bg: rgb(12 163 12 / .12); --pill-ring: rgb(12 163 12 / .3); --pill-ink: #0a6e0a; }
.trk-pill-on_track { --pill-bg: rgb(250 178 25 / .18); --pill-ring: rgb(250 178 25 / .45); --pill-ink: #7a5000; }
.trk-pill-at_risk { --pill-bg: rgb(208 59 59 / .12); --pill-ring: rgb(208 59 59 / .3); --pill-ink: #a52a2a; }
.trk-pill-not_started { --pill-bg: rgb(var(--rgb-text-muted) / .1); --pill-ring: rgb(var(--rgb-border-subtle)); --pill-ink: rgb(var(--rgb-text-muted)); }
:root[data-theme="dark"] .trk-good { color: #4fd04f; }
:root[data-theme="dark"] .trk-pill-ready { --pill-ink: #6fdc6f; }
:root[data-theme="dark"] .trk-pill-on_track { --pill-ink: #ffcf5c; }
:root[data-theme="dark"] .trk-pill-at_risk { --pill-ink: #ff8f8f; }
.trk-nav-active { background: color-mix(in srgb, var(--trk-accent) 12%, transparent); color: var(--trk-accent); font-weight: 600; }
:root[data-theme="dark"] .trk-nav-active { background: color-mix(in srgb, var(--trk-accent) 28%, transparent); color: rgb(var(--rgb-text-heading)); }
`;

interface Ctx { me: TrackMe; reload: () => Promise<void> }
const TrackCtx = createContext<Ctx | null>(null);
export const useTrack = (): Ctx => {
  const c = useContext(TrackCtx);
  if (!c) throw new Error('useTrack outside TrackShell');
  return c;
};

interface NavItem { href: string; label: string; icon: string }

function navFor(role: Role, hasOrg: boolean, orgType?: string): NavItem[] {
  if (role === 'student') return [{ href: '/track/me', label: 'My progress', icon: '◎' }];
  if (hasOrg && orgType === 'aiq') {
    // AIQ outreach: registrations, the callers' list and the volunteers' school/college visits.
    const aiq: NavItem[] = [
      { href: '/track/aiq', label: 'Registrations', icon: '▦' },
      { href: '/track/aiq/calls', label: 'Call list', icon: '☏' },
      { href: '/track/aiq/volunteers', label: 'Volunteers & visits', icon: '⚑' },
    ];
    if (role === 'trainer') return aiq;
    const more: NavItem[] = [
      { href: '/track/head/people', label: 'Callers & heads', icon: '⊕' },
      { href: '/track/head/settings', label: 'Settings & audit', icon: '⚙' },
    ];
    return role === 'super' ? [{ href: '/track/admin', label: 'Organisations', icon: '⌘' }, ...aiq, ...more] : [...aiq, ...more];
  }
  const shared: NavItem[] = [
    { href: '/track/students', label: 'Students', icon: '☰' },
    { href: '/track/attendance', label: 'Attendance', icon: '✓' },
    { href: '/track/tests', label: 'Tests & marks', icon: '✎' },
    { href: '/track/calls', label: 'Calls', icon: '☏' },
    { href: '/track/reports', label: 'Reports', icon: '⇩' },
  ];
  // Attendance and marks are uploaded by the programme head, so trainers do not see those pages.
  if (role === 'trainer') return [{ href: '/track/trainer', label: 'Home', icon: '⌂' }, ...shared.filter((x) => x.href !== '/track/attendance' && x.href !== '/track/tests')];
  const head: NavItem[] = [
    { href: '/track/head', label: 'Dashboard', icon: '▦' },
    ...shared.slice(0, 1),
    { href: '/track/head/batches', label: 'Batches & trainers', icon: '◫' },
    ...shared.slice(1),
    { href: '/track/head/people', label: 'People & import', icon: '⊕' },
    { href: '/track/head/settings', label: 'Settings & audit', icon: '⚙' },
  ];
  if (role === 'super') return [{ href: '/track/admin', label: 'Organisations', icon: '⌘' }, ...(hasOrg ? head : [])];
  return head;
}

export function TrackShell({ title, roles, children, wide = true, actions }: {
  title: string; roles?: Role[]; children: React.ReactNode; wide?: boolean; actions?: React.ReactNode;
}) {
  const router = useRouter();
  const { user, loading, logout } = useTrackSession();
  const [me, setMe] = useState<TrackMe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setMe(await tget<TrackMe>('/me'));
    } catch (e: any) {
      if (e instanceof TrackError && e.status === 401) return;
      setError(e?.message || 'Could not open the portal.');
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      const next = encodeURIComponent(router.asPath);
      void router.replace(`/track/login?next=${next}`);
      return;
    }
    void load();
  }, [loading, user, load]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setDrawer(false), [router.asPath]);

  // Wrong page for this role → the role's home.
  useEffect(() => {
    if (!me || !roles || roles.includes(me.role)) return;
    void router.replace(me.home);
  }, [me, roles, router]);

  const accent = me?.org?.theme_color || '#1F6F5C';
  const items = useMemo(() => (me ? navFor(me.role, !!me.org, me.org?.type) : []), [me]);
  const orgName = me?.org?.name || 'Training portal';
  const allowed = !roles || (me && roles.includes(me.role));
  const needsOrg = me?.role === 'super' && !me.org && router.pathname !== '/track/admin';

  const signOut = async () => {
    setAdminOrg(null);
    await logout();
    void router.replace('/track/login');
  };

  const Rail = (
    <nav className="flex flex-col gap-0.5" aria-label="Portal">
      {items.map((it) => {
        const active = router.pathname === it.href || (it.href !== '/track/head' && it.href !== '/track/aiq' && router.pathname.startsWith(`${it.href}/`));
        return (
          <Link key={it.href} href={it.href}
            className={cx('flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-body transition hover:bg-paper', active && 'trk-nav-active')}>
            <span aria-hidden className="w-4 text-center text-[13px] opacity-80">{it.icon}</span>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="trk-root trk-viz min-h-screen bg-paper text-body" style={{ ['--trk-accent' as any]: accent }}>
      <Head>
        <title>{`${title} · ${me?.org?.short_name || orgName}`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="theme-color" content={accent} />
      </Head>
      <style dangerouslySetInnerHTML={{ __html: TRACK_CSS + VIZ_CSS + '@media (display-mode: standalone){.trk-getapp{display:none}}' }} />

      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-line bg-card/95 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
          {me?.role !== 'student' && (
            <button className="rounded-lg p-2 text-heading hover:bg-paper lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">☰</button>
          )}
          <Link href={me?.home || '/track'} className="flex min-w-0 items-center gap-2.5">
            {me?.org?.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={me.org.logo_url} alt="" className="h-8 w-8 rounded-lg object-contain" />
            ) : (
              <span className="trk-accent-bg grid h-8 w-8 place-items-center rounded-lg text-sm font-bold text-white">{(me?.org?.short_name || 'T').slice(0, 1)}</span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight text-heading">{orgName}</span>
              <span className="block truncate text-[11px] leading-tight text-muted">{me?.programme?.name || 'Training portal'}</span>
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            {me?.read_only && <span className="hidden rounded-full bg-paper px-2.5 py-1 text-[11px] text-muted sm:inline">View only</span>}
            {me?.role === 'super' && me.org && (
              <span className="hidden rounded-full bg-paper px-2.5 py-1 text-[11px] text-muted sm:inline">Admin view: {me.org.short_name}</span>
            )}
            <span className="hidden text-right sm:block">
              <span className="block text-sm font-medium leading-tight text-heading">{me?.member?.name || user?.name}</span>
              <span className="block text-[11px] capitalize leading-tight text-muted">{me ? (me.role === 'super' ? 'TiEEdu admin' : me.role === 'viewer' ? 'Programme head (view only)' : me.role === 'head' ? (me.org?.type === 'aiq' ? 'Campaign head' : 'Programme head') : me.role === 'trainer' && me.org?.type === 'aiq' ? 'Caller' : me.role) : ''}</span>
            </span>
            {me?.role === 'student' && (
              <Link href="/" className="whitespace-nowrap rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-heading hover:bg-paper">TiEEdu app</Link>
            )}
            <Link href={`/track/app${me?.org?.slug ? `?org=${encodeURIComponent(me.org.slug)}` : ''}`} className="trk-getapp whitespace-nowrap rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-heading hover:bg-paper">Get the app</Link>
            <Button size="sm" variant="ghost" className="whitespace-nowrap" onClick={signOut}>Sign out</Button>
          </div>
        </div>
      </header>

      <div className="flex">
        {me?.role !== 'student' && (
          <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 overflow-y-auto border-r border-line bg-card px-3 py-4 lg:block">
            {Rail}
            <div className="mt-6 px-3 text-[11px] text-muted">Powered by TiEEdu</div>
          </aside>
        )}

        <main className={cx('min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6', !wide && 'mx-auto max-w-3xl')}>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <h1 className="text-xl font-bold text-heading sm:text-2xl">{title}</h1>
            {actions && allowed && me && <div className="flex flex-wrap gap-2">{actions}</div>}
          </div>
          {error && <ErrorNote error={error} onRetry={load} />}
          {!error && (!me || !allowed) && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
              <Skeleton className="h-72" />
            </div>
          )}
          {needsOrg && <ErrorNote error="Choose an organisation on the Organisations page first." />}
          {!error && me && allowed && !needsOrg && <TrackCtx.Provider value={{ me, reload: load }}>{children}</TrackCtx.Provider>}
          {me?.role === 'student' && <div className="mt-10 text-center text-[11px] text-muted">Powered by TiEEdu</div>}
        </main>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button className="absolute inset-0 bg-black/40" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto bg-card px-3 py-4 shadow-2xl">
            <div className="mb-3 px-3 text-sm font-semibold text-heading">{orgName}</div>
            {Rail}
          </div>
        </div>
      )}
      <Toaster />
    </div>
  );
}

/** Admin "acting as" helper. */
export const adminOrg = getAdminOrg;
