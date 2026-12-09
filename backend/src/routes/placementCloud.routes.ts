import { Router, Request, Response } from 'express';
import { rateLimit } from '../middleware/auth';
import { requirePlacementAuth, requirePlacementScope } from '../middleware/placementAuth';
import { cleanListQuery, getStudent360, listStudents, revealContact, securityOverview, StudentsError } from '../placement/students';
import { commitAcademics, previewAcademics } from '../placement/academics';
import { placementOverview } from '../placement/overview';
import { placementRlsStatus } from '../db/placementCloudMigrate';
import { piiEncryptionOn } from '../placement/pii';
import {
  clearStepUpCookie,
  enable as enable2fa,
  rolesNeed2fa,
  setStepUpCookie,
  startSetup,
  stepUpOf,
  twofaEnforced,
  twofaStatus,
  TwofaError,
  verify as verify2fa,
} from '../placement/twofa';

/**
 * Placement Cloud API (TPO_PLACEMENT_CLOUD_PLAN.md, phase P1). Mounted at
 * /api/placement next to the P0 placement router. Every route: a session,
 * an active placement grant, a resolved college and one exact permission;
 * row scope (branch / mentees) is applied inside placement/students.ts.
 */
export const placementCloudRouter = Router();

const fail = (res: Response, err: any) => {
  if (err instanceof StudentsError) return res.status(err.status).json({ error: err.message });
  if (err instanceof TwofaError) return res.status(err.status).json({ error: err.message, code: err.code });
  const code = err?.code || '';
  if (['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '57P03'].includes(code)) {
    return res.status(503).json({ error: 'Placement data store unavailable. Try again in a minute.' });
  }
  console.error('❌ [PlacementCloud]', err?.stack || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong on our side' });
};

const handle = (fn: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
  try {
    const out = await fn(req, res);
    if (!res.headersSent) res.json(out);
  } catch (err) {
    fail(res, err);
  }
};

placementCloudRouter.get(
  '/students',
  requirePlacementAuth,
  requirePlacementScope('placement.students.read'),
  rateLimit(120),
  handle((req) => listStudents(req.placement!, cleanListQuery(req.query as Record<string, unknown>)))
);

placementCloudRouter.get(
  '/students/:roll',
  requirePlacementAuth,
  requirePlacementScope('placement.students.read'),
  rateLimit(120),
  handle((req) => getStudent360(req.placement!, req.params.roll))
);

placementCloudRouter.post(
  '/students/:roll/reveal',
  requirePlacementAuth,
  requirePlacementScope('placement.students.pii'),
  rateLimit(30),
  handle((req) => revealContact(req.placement!, req.params.roll, req.body?.field))
);

placementCloudRouter.post(
  '/academics/preview',
  requirePlacementAuth,
  requirePlacementScope('placement.imports.write'),
  rateLimit(20),
  handle((req) => previewAcademics(req.placement!, req.body))
);

placementCloudRouter.post(
  '/academics/commit',
  requirePlacementAuth,
  requirePlacementScope('placement.imports.write'),
  rateLimit(10),
  handle((req) => commitAcademics(req.placement!, req.body))
);

placementCloudRouter.get(
  '/security/overview',
  requirePlacementAuth,
  requirePlacementScope('placement.audit.read'),
  handle(async (req) => {
    const rls = await placementRlsStatus().catch(() => ({ role: '', effective: false, reason: 'Could not read the database role' }));
    return {
      ...(await securityOverview(req.placement!)),
      walls: {
        tenant_from_login: true,
        row_level_security: rls.effective,
        row_level_security_note: rls.reason,
        contact_encryption: piiEncryptionOn(),
      },
    };
  })
);

// ---------------------------------------------------------------------------
// Two-step sign-in (placement/twofa.ts). Gated only by requirePlacementAuth,
// never by requirePlacementScope: these routes are how a person gets past it.
// ---------------------------------------------------------------------------

placementCloudRouter.get(
  '/2fa/status',
  requirePlacementAuth,
  handle(async (req) => {
    const auth = req.placement!;
    const required = twofaEnforced() && rolesNeed2fa(auth.grants.map((g) => g.role));
    return { required, verified: stepUpOf(req, auth.userId) !== null, ...(await twofaStatus(auth.userId)) };
  })
);

placementCloudRouter.post(
  '/2fa/setup',
  requirePlacementAuth,
  rateLimit(5),
  handle((req) => startSetup(req.placement!.userId, String((req.user as any)?.email || '')))
);

placementCloudRouter.post(
  '/2fa/enable',
  requirePlacementAuth,
  rateLimit(10),
  handle(async (req, res) => {
    const out = await enable2fa(req.placement!.userId, req.body?.code);
    setStepUpCookie(res, req.placement!.userId);
    return out;
  })
);

placementCloudRouter.post(
  '/2fa/verify',
  requirePlacementAuth,
  rateLimit(10),
  handle(async (req, res) => {
    const out = await verify2fa(req.placement!.userId, req.body?.code);
    setStepUpCookie(res, req.placement!.userId);
    return { ok: true, ...out };
  })
);

placementCloudRouter.post(
  '/2fa/signout',
  requirePlacementAuth,
  handle(async (_req, res) => {
    clearStepUpCookie(res);
    return { ok: true };
  })
);

// ---------------------------------------------------------------------------
// Command Center (aggregates; names only for roles with student access)
// ---------------------------------------------------------------------------

placementCloudRouter.get(
  '/overview',
  requirePlacementAuth,
  requirePlacementScope('placement.dashboard.read'),
  rateLimit(60),
  handle((req) => placementOverview(req.placement!))
);
