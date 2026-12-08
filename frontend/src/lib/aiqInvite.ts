import { serverApiBase } from '@/lib/companyPagesApi';
import { clipInvite } from '@/lib/aiqOgCard';

/**
 * AIQ India 2027: who an invite link comes from (AIQ_NEXT_LEVEL_PLAN.md §0.2).
 * Server side only: used by the /aiq page's link-preview tags and by
 * /aiq/og.png. A referral names the inviter only when the backend allows it
 * (an adult who shows their name, see `inviterFirstName`); minors never.
 */

export interface AiqInvite {
  instCode: string;
  refCode: string;
  /** Institution name behind `?inst=`, if the code is known. */
  institution: string | null;
  /** Inviter's first name behind `?ref=`, if they may be named. */
  inviter: string | null;
}

export const cleanInviteCode = (v: unknown) =>
  String(Array.isArray(v) ? v[0] : v ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);

async function getJson(url: string): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1500);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupInvite(query: Record<string, unknown>, base = serverApiBase()): Promise<AiqInvite> {
  const instCode = cleanInviteCode(query.inst);
  const refCode = cleanInviteCode(query.ref);
  const [i, r] = await Promise.all([
    instCode ? getJson(`${base}/aiq/institution/${encodeURIComponent(instCode)}`) : null,
    refCode ? getJson(`${base}/aiq/invite/${encodeURIComponent(refCode)}`) : null,
  ]);
  return {
    instCode,
    refCode,
    institution: typeof i?.name === 'string' && i.name ? i.name : null,
    inviter: typeof r?.first_name === 'string' && r.first_name ? r.first_name : null,
  };
}

/** The line on the preview card: a named friend first, then the institution. */
export function inviteLine(inv: Pick<AiqInvite, 'institution' | 'inviter'>): string {
  if (inv.inviter) return clipInvite(`${inv.inviter} invited you`);
  if (inv.institution) return clipInvite(`Invited by ${inv.institution}`);
  return '';
}

/** Query string for /aiq/og.png that reproduces this invite, or '' for the default card. */
export function ogQuery(inv: AiqInvite): string {
  const p = new URLSearchParams();
  if (inv.inviter && inv.refCode) p.set('ref', inv.refCode);
  else if (inv.institution && inv.instCode) p.set('inst', inv.instCode);
  const s = p.toString();
  return s ? `?${s}` : '';
}
