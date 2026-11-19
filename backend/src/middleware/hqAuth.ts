import { Request, Response, NextFunction } from 'express';
import { requireAuth } from './auth';
import { buildHqAuthority, HqAuthority, loadHqGrants } from '../fellowship/access';
import { assertKnownHqPermission, hqCan } from '../fellowship/permissions';

/**
 * Fellowship HQ guards (FELLOWSHIP_PORTAL_PLAN.md §2).
 *
 * A separate gate from requireAdmin and requirePlacementAuth: "session AND an
 * active fellow_access grant". An /admin or /tpo account without an HQ grant
 * gets 403 here, and an HQ grant opens nothing outside /api/hq.
 *
 * A PostgreSQL outage answers 503 with a plain message, never 403: HQ has no
 * JSON fallback, and "you lost access" would be the wrong story.
 */

declare global {
  namespace Express {
    interface Request {
      hq?: HqAuthority;
    }
  }
}

export const isPgConnectionFailure = (err: any): boolean => {
  const code = err?.code || '';
  const message = String(err?.message || '');
  return (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'ETIMEDOUT' ||
    code === '57P03' ||
    code === '42P01' || // table missing: migrations did not run
    message.includes('Connection') ||
    message.includes('timeout') ||
    message.includes('DATABASE_URL')
  );
};

export const HQ_UNAVAILABLE = { error: 'Fellowship HQ data store unavailable (PostgreSQL). Your access is unchanged; try again shortly.' };

export function requireHqAuth(req: Request, res: Response, next: NextFunction) {
  const proceed = async () => {
    if (!req.user) return;
    try {
      const grants = await loadHqGrants(req.user.id);
      if (!grants.length) return res.status(403).json({ error: 'Fellowship HQ access required' });
      req.hq = buildHqAuthority(req.user.id, req.user.email, grants);
      next();
    } catch (err: any) {
      if (isPgConnectionFailure(err)) return res.status(503).json(HQ_UNAVAILABLE);
      console.error('❌ [HQ] authority resolution failed:', err?.stack || err?.message);
      return res.status(500).json({ error: 'Could not resolve HQ access' });
    }
  };
  requireAuth(req, res, () => {
    void proceed();
  });
}

export function requireHq(permission: string) {
  assertKnownHqPermission(permission);
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.hq) return res.status(403).json({ error: 'Fellowship HQ access required' });
    if (!hqCan(req.hq.permissions, permission)) return res.status(403).json({ error: `Your role does not include ${permission}` });
    next();
  };
}
