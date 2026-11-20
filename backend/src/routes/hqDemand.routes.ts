import { Router, Request, Response } from 'express';
import { requireHq, isPgConnectionFailure, HQ_UNAVAILABLE } from '../middleware/hqAuth';
import { HqError } from '../fellowship/store';
import { addEmployerActivity, createEmployer, employerDetail, listEmployers, moveEmployerStage, updateEmployer } from '../fellowship/demandStore';

/**
 * Fellowship HQ phase 6 — employer CRM (FELLOWSHIP_PORTAL_PLAN.md §4.11).
 * Mounted at /api/hq/employers behind requireHqAuth. Employers are national,
 * not per college; the partnerships manager owns the pipeline.
 */
export const hqDemandRouter = Router();

const run = (fn: (req: Request) => Promise<unknown>, status = 200) => async (req: Request, res: Response) => {
  try {
    res.status(status).json(await fn(req));
  } catch (err: any) {
    if (err instanceof HqError) return res.status(err.status).json({ error: err.message });
    if (isPgConnectionFailure(err)) return res.status(503).json(HQ_UNAVAILABLE);
    if (err?.code === '23505') return res.status(409).json({ error: 'An employer with that name already exists.' });
    console.error('❌ [HQ employers]', err?.stack || err?.message || err);
    return res.status(500).json({ error: 'Something went wrong in Fellowship HQ. Nothing was changed.' });
  }
};
const str = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max);

hqDemandRouter.get('/', requireHq('hq.demand.read'), run(() => listEmployers()));
hqDemandRouter.post('/', requireHq('hq.demand.manage'), run((req) => createEmployer(req.hq!, req.body || {}), 201));
hqDemandRouter.get('/:id', requireHq('hq.demand.read'), run((req) => employerDetail(req.params.id)));
hqDemandRouter.patch('/:id', requireHq('hq.demand.manage'), run((req) => updateEmployer(req.hq!, req.params.id, req.body || {})));
hqDemandRouter.post('/:id/stage', requireHq('hq.demand.manage'), run((req) => moveEmployerStage(req.hq!, req.params.id, str(req.body?.stage, 20), str(req.body?.reason, 1000))));
hqDemandRouter.post('/:id/activity', requireHq('hq.demand.manage'), run((req) => addEmployerActivity(req.hq!, req.params.id, str(req.body?.kind, 20), str(req.body?.text, 3000)), 201));
