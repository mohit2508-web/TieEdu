import { NextResponse, type NextRequest } from 'next/server';
import { isTpoHostName, stripTpoPrefix } from '@/lib/tpoHost';
import { isPrepHostName, stripPpPrefix } from '@/lib/ppHost';

/**
 * tpo.tieedu.in — TiEEdu Placement Cloud on its own host (TPO_PLACEMENT_CLOUD_PLAN.md).
 *
 * On the tpo host:
 *   /            → renders /tpo (Command Center)
 *   /students    → renders /tpo/students, and so on for every portal page
 *   /tpo/...     → 308 to the clean address (old links keep working)
 *   anything else that is not a portal page → the portal's 404, never the main site
 *   robots.txt   → disallow all; every page also carries X-Robots-Tag: noindex
 *
 * On tieedu.in, once NEXT_PUBLIC_TPO_PORTAL_URL is set at build time (after the
 * DNS record and certificate exist), /tpo/... redirects to the portal host.
 * Until then tieedu.in/tpo keeps working exactly as before.
 *
 * API calls (/api), Next assets (/_next) and public files are never touched.
 */

const PORTAL_URL = (process.env.NEXT_PUBLIC_TPO_PORTAL_URL || '').replace(/\/+$/, '');

/**
 * Main-site pages the portal links to (cookie banner, footer, sign-in help).
 * On the tpo host they go to the same page on the main site instead of the
 * portal's 404.
 */
const MAIN_SITE_PAGES = new Set(['/privacy', '/terms', '/cookies', '/refund-policy', '/contact', '/about', '/forgot-password', '/reset-password', '/signup', '/verify-email']);

function mainSiteOrigin(req: NextRequest, host: string): string {
  const configured = (process.env.NEXT_PUBLIC_MAIN_SITE_URL || '').replace(/\/+$/, '');
  if (configured) return configured;
  const proto = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '') || 'https';
  return `${proto}://${host.replace(/^(tpo|prep)\./i, '')}`;
}

export function middleware(req: NextRequest) {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const { pathname, search } = req.nextUrl;

  // prep.tieedu.in — the student prep portal (plan §16.1). Same pattern as the
  // tpo host: only portal pages, never the main site, never indexed.
  if (isPrepHostName(host)) {
    if (pathname === '/robots.txt') {
      return new NextResponse('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    if (pathname === '/pp' || pathname.startsWith('/pp/')) {
      const url = req.nextUrl.clone();
      url.pathname = stripPpPrefix(pathname);
      return NextResponse.redirect(url, 308);
    }
    if (MAIN_SITE_PAGES.has(pathname) && pathname !== '/forgot-password' && pathname !== '/reset-password' && pathname !== '/signup') {
      return new NextResponse(null, { status: 307, headers: { Location: `${mainSiteOrigin(req, host)}${pathname}${search}` } });
    }
    const url = req.nextUrl.clone();
    url.pathname = pathname === '/' ? '/pp' : `/pp${pathname}`;
    const res = NextResponse.rewrite(url);
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return res;
  }

  if (isTpoHostName(host)) {
    if (pathname === '/robots.txt') {
      return new NextResponse('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    if (pathname === '/tpo' || pathname.startsWith('/tpo/')) {
      const url = req.nextUrl.clone();
      url.pathname = stripTpoPrefix(pathname);
      return NextResponse.redirect(url, 308);
    }
    if (MAIN_SITE_PAGES.has(pathname)) {
      // A plain Location header: NextResponse.redirect would shorten a URL on
      // what Next thinks is its own origin to a path, which loops on this host.
      return new NextResponse(null, { status: 307, headers: { Location: `${mainSiteOrigin(req, host)}${pathname}${search}` } });
    }
    const url = req.nextUrl.clone();
    url.pathname = pathname === '/' ? '/tpo' : `/tpo${pathname}`;
    const res = NextResponse.rewrite(url);
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return res;
  }

  if (PORTAL_URL && (pathname === '/tpo' || pathname.startsWith('/tpo/'))) {
    return NextResponse.redirect(`${PORTAL_URL}${stripTpoPrefix(pathname)}${search}`, 308);
  }

  /*
   * The home page for visitors who are not signed in is a static file,
   * public/landing/index.html, served exactly as it was approved (owner,
   * 2026-12-17). A signed-in student still gets the Today screen from
   * pages/index.tsx.
   *
   * "Signed in" means the refresh cookie is present. It is httpOnly, so only
   * the server can see it, and the backend clears it when a refresh fails, so
   * an expired session falls through to the landing on the next full load.
   * Client-side navigation (x-nextjs-data) must reach the page itself;
   * pages/index.tsx then reloads a signed-out visitor onto the landing.
   */
  if (pathname === '/' && !req.cookies.has('tieedu_refresh') && !req.headers.get('x-nextjs-data')) {
    const url = req.nextUrl.clone();
    url.pathname = '/landing/index.html';
    return NextResponse.rewrite(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Pages only: no API, no Next internals, no files with an extension.
    '/((?!api/|_next/|.*\\.[a-zA-Z0-9]+$).*)',
    '/robots.txt',
  ],
};
