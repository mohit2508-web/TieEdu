import { NextResponse, type NextRequest } from 'next/server';
import { isTpoHostName, stripTpoPrefix } from '@/lib/tpoHost';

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

export function middleware(req: NextRequest) {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const { pathname, search } = req.nextUrl;

  if (isTpoHostName(host)) {
    if (pathname === '/robots.txt') {
      return new NextResponse('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    if (pathname === '/tpo' || pathname.startsWith('/tpo/')) {
      const url = req.nextUrl.clone();
      url.pathname = stripTpoPrefix(pathname);
      return NextResponse.redirect(url, 308);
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
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Pages only: no API, no Next internals, no files with an extension.
    '/((?!api/|_next/|.*\\.[a-zA-Z0-9]+$).*)',
    '/robots.txt',
  ],
};
