import type { NextRouter } from 'next/router';

/**
 * Placement Cloud lives at its own host, tpo.tieedu.in (owner's rule,
 * 2026-12-09). The pages stay in src/pages/tpo; middleware.ts rewrites
 * tpo.tieedu.in/<path> → /tpo/<path>. In the browser this module keeps the
 * address bar clean: every router.push / router.replace / <Link> to "/tpo/x"
 * shows "/x" on the tpo host. On tieedu.in nothing changes.
 *
 * Hosts come from NEXT_PUBLIC_TPO_HOSTS (comma list, build-time) and default
 * to tpo.tieedu.in plus tpo.localhost for local checks.
 */

export const TPO_HOSTS = (process.env.NEXT_PUBLIC_TPO_HOSTS || 'tpo.tieedu.in,tpo.localhost')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

export const isTpoHostName = (host: string | null | undefined): boolean =>
  !!host && TPO_HOSTS.includes(host.split(':')[0].toLowerCase());

export const onTpoHost = (): boolean => typeof window !== 'undefined' && isTpoHostName(window.location.host);

/** "/tpo" → "/", "/tpo/students?x=1" → "/students?x=1"; anything else unchanged. */
export function stripTpoPrefix(path: string): string {
  if (path === '/tpo') return '/';
  if (path.startsWith('/tpo/')) return path.slice(4);
  if (path.startsWith('/tpo?') || path.startsWith('/tpo#')) return '/' + path.slice(4);
  return path;
}

/** The main site for links that leave the portal (student sign-in, campus page, skill tests). */
export function mainSiteUrl(path: string): string {
  if (!onTpoHost()) return path;
  const configured = process.env.NEXT_PUBLIC_MAIN_SITE_URL;
  if (configured) return configured.replace(/\/+$/, '') + path;
  const { protocol, host } = window.location;
  // tpo.localhost:3066 → localhost:3066 for local checks; tpo.tieedu.in → tieedu.in
  return `${protocol}//${host.replace(/^tpo\./, '')}${path}`;
}

type Url = string | { pathname?: string | null; [k: string]: unknown };

const cleanAs = (url: Url): Url => {
  if (typeof url === 'string') return stripTpoPrefix(url);
  if (url && typeof url === 'object' && typeof url.pathname === 'string') return { ...url, pathname: stripTpoPrefix(url.pathname) };
  return url;
};

const PATCHED = Symbol.for('tieedu.tpoHostRouting');

/**
 * Called during render in _app (so it is in place before any child effect
 * redirects). Idempotent. Only acts on the tpo host.
 */
export function installTpoHostRouting(router: NextRouter): void {
  if (!onTpoHost() || !router) return;
  const r = router as NextRouter & { [PATCHED]?: boolean };
  if (r[PATCHED]) return;
  const push = r.push.bind(r);
  const replace = r.replace.bind(r);
  r.push = ((url: Url, as?: Url, opts?: any) => push(url as any, cleanAs((as ?? url) as Url) as any, opts)) as NextRouter['push'];
  r.replace = ((url: Url, as?: Url, opts?: any) => replace(url as any, cleanAs((as ?? url) as Url) as any, opts)) as NextRouter['replace'];
  r[PATCHED] = true;
}
