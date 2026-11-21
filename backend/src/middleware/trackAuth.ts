import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET, requireAuth } from './auth';
import { loadDb } from '../data/db';
import { getOrg, getOrgBySlug, markActivated, membershipsForUser } from '../track/store';
import { isTrackConnectionFailure, TRACK_PG_ERROR } from '../track/db';
import type { Member, Org } from '../track/engine';

/**
 * Campus Track guards (CAMPUS_TRACK_PLAN.md §4).
 *
 * 1. `trackScopeLock` runs before every API route. An account with
 *    `portal_scope: 'track'` may call only the Campus Track API and the
 *    sign-in endpoints; every other API answers 403. This is what makes
 *    "they see nothing else of TiEEdu" true even for someone typing URLs.
 * 2. `requireTrack(...roles)` resolves the organisation and role from the
 *    signed-in user's membership row. The org never comes from the client,
 *    except for a TiEEdu admin with no membership, who may pick one with
 *    `?org=<slug>` (support and setup).
 */

export type TrackRole = 'head' | 'viewer' | 'trainer' | 'student' | 'super';

declare global {
  namespace Express {
    interface Request {
      trk?: {
        org: Org;
        member: Member | null;
        role: TrackRole;
        actor: { user_id: string; name: string };
      };
    }
  }
}

const ALLOWED_FOR_TRACK = [
  /^\/api\/track(\/|$)/,
  /^\/api\/auth\/(login|refresh|logout|me|forgot|reset|change-password)(\/|$|\?)/,
  /^\/api\/devices(\/|$)/,
  /^\/api\/client-errors(\/|$)/,
  /^\/api\/health(\/|$)/,
];

export function isAllowedForTrack(path: string): boolean {
  return ALLOWED_FOR_TRACK.some((re) => re.test(path));
}

export function trackScopeLock(req: Request, res: Response, next: NextFunction) {
  const path = req.path || req.url || '';
  if (!path.startsWith('/api/') || isAllowedForTrack(path)) return next();
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token || !JWT_SECRET) return next();
  let sub: string | null = null;
  try {
    sub = (jwt.verify(token, JWT_SECRET) as { sub: string }).sub;
  } catch {
    return next(); // the route's own guard answers an expired token
  }
  const user = (loadDb().users || []).find((u: any) => u.id === sub);
  if (user?.portal_scope === 'track') {
    return res.status(403).json({ error: 'This account can only use its training portal.', portal: 'track' });
  }
  next();
}

const ROLE_RANK: Record<string, number> = { student: 0, trainer: 1, viewer: 2, head: 3, super: 4 };
export const isHeadish = (role: TrackRole) => role === 'head' || role === 'viewer' || role === 'super';
export const canWriteAsHead = (role: TrackRole) => role === 'head' || role === 'super';

export function requireTrack(...roles: TrackRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      void (async () => {
        try {
          const user = req.user!;
          const memberships = await membershipsForUser(user.id);
          let member: Member | null = null;
          let org: Org | null = null;
          let role: TrackRole;

          if (memberships.length) {
            // A person belongs to one organisation; the highest role wins if listed twice.
            member = [...memberships].sort((a, b) => (ROLE_RANK[b.role] ?? 0) - (ROLE_RANK[a.role] ?? 0))[0];
            org = await getOrg(member.org_id);
            role = member.role as TrackRole;
          } else if (user.role === 'admin') {
            const pick = String(req.query.org || req.headers['x-track-org'] || '').trim();
            org = pick ? (await getOrgBySlug(pick)) || (await getOrg(pick)) : null;
            // With no org picked, routes that need one answer 400 "Choose an organisation first".
            role = 'super';
          } else {
            return res.status(403).json({ error: 'This account is not part of any training programme.' });
          }

          if (org && org.status !== 'active' && role !== 'super') return res.status(403).json({ error: 'This programme is not active.' });
          if (roles.length && !roles.includes(role)) return res.status(403).json({ error: 'You do not have access to this page.' });

          req.trk = { org: org as Org, member, role, actor: { user_id: user.id, name: user.name } };
          if (member && !member.activated_at) void markActivated(user.id).catch(() => {});
          next();
        } catch (err: any) {
          console.error('[Track] auth failed:', err?.stack || err?.message);
          // TiEEdu admins see the real cause, so a setup problem can be diagnosed from the screen.
          const detail = req.user?.role === 'admin' ? ` Details: ${String(err?.message || err).slice(0, 300)}` : '';
          if (isTrackConnectionFailure(err)) return res.status(503).json({ error: `${TRACK_PG_ERROR}${detail}` });
          return res.status(500).json({ error: `Could not open the training portal.${detail}` });
        }
      })();
    });
  };
}
