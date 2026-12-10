import type { AppProps } from 'next/app';
import Head from 'next/head';
import { useEffect } from 'react';
import { recordVisit } from '@/lib/engagement';
import { watchSystemTheme } from '@/lib/theme';
import { hideSplash } from '@/lib/splash';
import { useRouter } from 'next/router';
import '@/styles/globals.css';
import '@/styles/diwali.css';
import '@/styles/drops-fx.css';
import '@/styles/brand.css';
import '@/styles/ide-scope.css';
import '@/styles/playground.css';
import '@xyflow/react/dist/style.css';
// The type system (body, display, serif, mono), self-hosted via next/font.
// Replaces Carlito, the Calibri clone the whole site used to render in.
import { fontVariablesCss } from '@/styles/fonts';
import { TieEduLoader } from '@/components/common/TieEduLoader';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { ShellProvider } from '@/context/ShellContext';
import { AppShell } from '@/components/layout/AppShell';
import { RouteTransition } from '@/components/layout/RouteTransition';
import { PWAInstallPrompt } from '@/components/common/PWAInstallPrompt';
import { useLeadTracking } from '@/hooks/useLeadTracking';
import { useInvestorTracking } from '@/lib/investorTracking';
import { CookieConsent } from '@/components/legal/CookieConsent';
import { DeviceLimitSheet } from '@/components/auth/DeviceLimitSheet';
import { canonicalFor, isNoindexPath, SITE_ORIGIN } from '@/lib/seo';
import dynamic from 'next/dynamic';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { TrackScopeGuard, isTrackPath } from '@/components/track/TrackScopeGuard';
import { installTpoHostRouting, onTpoHost } from '@/lib/tpoHost';
import { installPrepHostRouting } from '@/lib/ppHost';

// Diwali Utsav 2026: its own chunk, renders nothing outside the sale window.
const FestivalLayer = dynamic(() => import('@/components/festival/FestivalLayer').then((m) => m.FestivalLayer), { ssr: false });

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();
  // tpo.tieedu.in: keep "/tpo" out of the address bar. During render, so it is
  // in place before any page effect redirects (lib/tpoHost.ts).
  if (typeof window !== 'undefined') installTpoHostRouting(router);
  if (typeof window !== 'undefined') installPrepHostRouting(router);

  // The school segment is a separate PWA identity (its own manifest, icon and
  // "app" on the home screen). There is exactly one manifest <link> on the
  // page at a time; on /school the school manifest wins, everywhere else the
  // platform manifest does. The `$`-prefixed key makes next/head treat these
  // as one slot (see unique() in next/dist/shared/lib/head.js) instead of
  // letting both links coexist — browsers only honour the first.
  const noindex = isNoindexPath(router.pathname) || isNoindexPath(router.asPath);

  const isSchoolRoute =
    router.pathname === '/school' || router.pathname.startsWith('/school/');
  // Campus Track is its own portal: own manifest, none of the site's overlays.
  const isTrackRoute = isTrackPath(router.pathname);
  // The prep portal (prep.tieedu.in) is distraction-free: none of the site's overlays.
  const isPrepRoute = router.pathname === '/pp' || router.pathname.startsWith('/pp/');

  // Email identity + page-view beacons (EMAIL_MARKETING_PLAN.md Phase 3).
  // Server decides what is actually recorded — no cookie, no tracking.
  useLeadTracking(router);
  // Anonymous reach counts + investor ref links (INVESTOR_DASHBOARD_PLAN.md §3–4), Analytics consent only.
  useInvestorTracking(router);

  // Counts this browser session as one visit; popups only appear to returning visitors.
  useEffect(() => recordVisit(), []);
  // Follow OS light/dark changes on every page, not only where the footer switch is.
  useEffect(() => watchSystemTheme(), []);
  // The app-open splash (installed app only) lifts away once the app is up and its intro has played.
  useEffect(() => hideSplash(), []);

  // Every full page navigation must land at the TOP — not at the middle/bottom
  // of the previous scroll. Shallow route changes (?m/?q in-page syncs) are
  // intentionally left alone so the reader/catalog position is preserved.
  useEffect(() => {
    const scrollToTop = (url: string, opts?: { shallow?: boolean }) => {
      if (opts?.shallow) return;
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
    };
    router.events.on('routeChangeComplete', scrollToTop);
    return () => router.events.off('routeChangeComplete', scrollToTop);
  }, [router]);

  /*
    Register the service worker (Phase 0 — MOBILE_APP_UI_PLAN.md §0.5).
    Production only, and after `load`, so it never competes with the first
    paint. The worker itself decides what is cacheable; see the never-cache
    list in `public/sw.js` for the entitlement/money routes.

    `TieEduLoader` is not used as the readiness signal here: on a cold visit
    `load` can fire while the auth call is still in flight, and holding the
    registration until then would delay the very install prompt we want early.
  */
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    // The placement portal host is a staff workbench, not the student PWA.
    if (onTpoHost()) return;

    const register = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // A failed registration must never break the app; it only means no
        // offline shell, which is a degraded experience, not a broken one.
      });
    };

    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);

  return (
    <AuthProvider>
      {/* Font families as :root variables, so portalled overlays share them too. */}
      <style dangerouslySetInnerHTML={{ __html: fontVariablesCss }} />
      <Head>
        <link
          key="m$manifest"
          rel="manifest"
          href={isTrackRoute ? '/track-manifest.webmanifest' : isSchoolRoute ? '/school-manifest.webmanifest' : '/manifest.json'}
        />
        {/*
          The single viewport tag (Phase 0 — MOBILE_APP_UI_PLAN.md §0.1 / §0.5).

          It lives here, in `next/head`, and NOT in `_document.tsx`'s `<Head>`, and
          that is the whole fix for a duplicate that had been shipping:

          - `next/document`'s `<Head>` does not dedupe. Next's Pages Router seeds
            every page head with `defaultHead()` (`next/dist/shared/lib/head.js`),
            which pushes `<meta name="viewport" content="width=device-width">`.
            Adding ours there produced two tags, and the outcome depended on
            browser precedence between them, which is not specified — so
            `viewport-fit=cover` may simply have been ignored, quietly disabling
            every `env(safe-area-inset-*)` value AppShell relies on. Next 14 also
            warns against viewport tags in `_document` for exactly this reason.
          - `next/head` *does* dedupe. Its `unique()` keys `<meta>` on the `name`
            prop, and `reduceComponents` evaluates the user head before
            `defaultHead()`, so ours is kept and the default is dropped. Result is
            exactly one tag, deterministically, in every browser.

          `viewport-fit=cover` is what makes an installed app paint edge-to-edge
          instead of letterboxed, and it is the switch that makes
          `env(safe-area-inset-*)` return non-zero values.
        */}
        <meta
          name="viewport"
          key="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        {/* Site-wide SEO (lib/seo, SEO_GROWTH_PLAN §2): private pages are kept out
            of search results; every public page gets a clean canonical, which a
            page overrides by using the same key. */}
        {noindex ? (
          <meta name="robots" content="noindex, nofollow" key="robots" />
        ) : (
          <link rel="canonical" href={canonicalFor(router.asPath)} key="canonical" />
        )}
        <meta property="og:site_name" content="TiEEdu" key="og:site_name" />
        {/* Fallback share image; a page with its own sets the same key. */}
        <meta property="og:image" content={`${SITE_ORIGIN}/email/logo.png`} key="og:image" />
        <meta name="twitter:card" content="summary_large_image" key="twitter:card" />
      </Head>
      {/*
        Order matters. `CartProvider` and `ShellProvider` sit inside `AuthProvider`
        so the shell can read the user for role-gated destinations, and outside
        `AppShell` so a page can reach the same cart the header badge reads.
        This is the only place the chrome is mounted — pages render content.
      */}
      <CartProvider>
        <ShellProvider>
          <TieEduLoader />
          <AppShell>
            {/*
              Phase 1 — MOBILE_APP_UI_PLAN.md §1.4. Inside `AppShell` rather than
              around it: the header, tab bar and overlays are the persistent frame,
              and animating them on every route change would slide the navigation
              off screen and back once per page — the exact "web page" tell §1.4
              exists to remove. Only the page between them moves.
            */}
            <RouteTransition>
              <ErrorBoundary area="app" resetKey={router.asPath}>
                <Component {...pageProps} />
              </ErrorBoundary>
            </RouteTransition>
            {!isTrackRoute && !isPrepRoute && <PWAInstallPrompt />}
          </AppShell>
          <TrackScopeGuard />
          {/* Outside AppShell so it also shows on shell-less pages (login, welcome). */}
          {/* The prep portal sets only its essential sign-in cookie: no consent banner over the content. */}
          {!isTrackRoute && !isPrepRoute && <CookieConsent />}
          <DeviceLimitSheet />
          {!isTrackRoute && !isPrepRoute && <FestivalLayer />}
        </ShellProvider>
      </CartProvider>
    </AuthProvider>
  );
}