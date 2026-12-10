import type { NextRouter } from 'next/router';

/**
 * prep.tieedu.in — the student prep portal on its own host (plan §16.1).
 * Pages live in src/pages/pp; middleware.ts rewrites prep.tieedu.in/<path> →
 * /pp/<path>. In the browser this keeps "/pp" out of the address bar.
 *
 * Hosts come from NEXT_PUBLIC_PREP_HOSTS (comma list, build-time) and default
 * to prep.tieedu.in plus prep.localhost for local checks.
 */
export const PREP_HOSTS = (process.env.NEXT_PUBLIC_PREP_HOSTS || 'prep.tieedu.in,prep.localhost')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

export const isPrepHostName = (host: string | null | undefined): boolean =>
  !!host && PREP_HOSTS.includes(host.split(':')[0].toLowerCase());

export const onPrepHost = (): boolean => typeof window !== 'undefined' && isPrepHostName(window.location.host);

/** "/pp" → "/", "/pp/x?y" → "/x?y"; anything else unchanged. */
export function stripPpPrefix(path: string): string {
  if (path === '/pp') return '/';
  if (path.startsWith('/pp/')) return path.slice(3);
  if (path.startsWith('/pp?') || path.startsWith('/pp#')) return '/' + path.slice(3);
  return path;
}

let installed = false;
/** Rewrites router.push/replace("/pp/x") to "/x" as the visible URL on the prep host. */
export function installPrepHostRouting(router: NextRouter): void {
  if (installed || !onPrepHost()) return;
  installed = true;
  const wrap = (fn: NextRouter['push']) =>
    ((url: any, as?: any, opts?: any) => {
      if (typeof url === 'string' && !as && (url === '/pp' || url.startsWith('/pp/') || url.startsWith('/pp?'))) {
        return fn(url, stripPpPrefix(url), opts);
      }
      return fn(url, as, opts);
    }) as NextRouter['push'];
  router.push = wrap(router.push.bind(router));
  router.replace = wrap(router.replace.bind(router));
}

/** The address students see for a portal path. */
export const ppHref = (path: string): string => (onPrepHost() ? stripPpPrefix(path) : path);

/**
 * Programmatic navigation inside the portal. On the prep host a router.replace
 * to a dynamic page leaves "?slug=…" in the address bar, so there it is a plain
 * page load of the clean address (only used for sign-in redirects and the
 * programme switcher, which are rare).
 */
export function ppGo(router: NextRouter, path: string, replace = true): void {
  if (onPrepHost()) {
    const url = stripPpPrefix(path);
    if (replace) window.location.replace(url);
    else window.location.assign(url);
    return;
  }
  void (replace ? router.replace(path) : router.push(path));
}
