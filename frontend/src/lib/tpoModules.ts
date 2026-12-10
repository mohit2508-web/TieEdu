/**
 * Which parts of the TPO portal are switched on.
 *
 * Default ("readiness" mode, the launch scope): company readiness only. The
 * TPO sees, company by company, which students are ready, almost ready or
 * building, what to train next, and loads the student list. Everything else
 * (drives, offers, vault, accreditation, recruiters, pool drives, …) stays in
 * the code but is hidden from the menu, and its pages send the user home.
 *
 * Build with NEXT_PUBLIC_TPO_MODULES=all to switch the full portal back on.
 */

export const TPO_FULL = (process.env.NEXT_PUBLIC_TPO_MODULES || '').trim().toLowerCase() === 'all';

/** Menu items shown in readiness mode (ids from TPO_NAV_ITEMS). Imports is TiEEdu's job. */
export const READINESS_NAV = new Set(['dashboard', 'programmes', 'companies', 'students', 'security']);
export const READINESS_NAV_TIEEDU = new Set([...READINESS_NAV, 'imports', 'network']);

/** Pages reachable in readiness mode (with their sub-pages). */
const READINESS_PATHS = ['/tpo/programmes', '/tpo/companies', '/tpo/students', '/tpo/security', '/tpo/login', '/tpo/invite'];

export function tpoPathAllowed(pathname: string, isTieedu = false): boolean {
  if (TPO_FULL || pathname === '/tpo') return true;
  const paths = isTieedu ? [...READINESS_PATHS, '/tpo/imports', '/tpo/network'] : READINESS_PATHS;
  return paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** The company the readiness home opens on until the TPO picks another. */
export const DEFAULT_FOCUS_COMPANY = 'infosys-hackwithinfy';
