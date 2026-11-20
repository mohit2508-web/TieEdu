import { Router, Request, Response } from 'express';
import { requireHq, isPgConnectionFailure, HQ_UNAVAILABLE } from '../middleware/hqAuth';
import { HqError } from '../fellowship/store';
import { quote } from '../fellowship/sales';
import {
  addActivity,
  addContact,
  archiveSequence,
  createLead,
  createMou,
  createProposal,
  createSequence,
  editMou,
  enrolContact,
  getPricing,
  handOver,
  leadDetail,
  listLeads,
  listSequences,
  markProposalSent,
  moveLeadStage,
  mouPdf,
  proposalPdf,
  setPricing,
  signMou,
  stopEnrolment,
  updateLead,
} from '../fellowship/salesStore';

/**
 * Fellowship HQ phase 7 — the college sales CRM (FELLOWSHIP_PORTAL_PLAN.md §4.2).
 * Mounted at /api/hq/sales behind requireHqAuth. Sales executives see only
 * their own leads (enforced in salesStore).
 */
export const hqSalesRouter = Router();

const fail = (res: Response, err: any) => {
  if (err instanceof HqError) return res.status(err.status).json({ error: err.message });
  if (isPgConnectionFailure(err)) return res.status(503).json(HQ_UNAVAILABLE);
  if (err?.code === '23505') return res.status(409).json({ error: 'That would create a duplicate. Refresh and check what already exists.' });
  console.error('❌ [HQ sales]', err?.stack || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong in Fellowship HQ. Nothing was changed.' });
};
const run = (fn: (req: Request) => Promise<unknown>, status = 200) => async (req: Request, res: Response) => {
  try {
    res.status(status).json(await fn(req));
  } catch (err) {
    fail(res, err);
  }
};
const pdf = (fn: (req: Request) => Promise<{ pdf: Buffer; filename: string }>) => async (req: Request, res: Response) => {
  try {
    const out = await fn(req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(out.pdf);
  } catch (err) {
    fail(res, err);
  }
};
const s = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max);

hqSalesRouter.get('/', requireHq('hq.sales.read'), run((req) => listLeads(req.hq!)));
hqSalesRouter.post('/leads', requireHq('hq.sales.write'), run((req) => createLead(req.hq!, req.body || {}), 201));
hqSalesRouter.get('/leads/:id', requireHq('hq.sales.read'), run((req) => leadDetail(req.hq!, req.params.id)));
hqSalesRouter.patch('/leads/:id', requireHq('hq.sales.write'), run((req) => updateLead(req.hq!, req.params.id, req.body || {})));
hqSalesRouter.post('/leads/:id/contacts', requireHq('hq.sales.write'), run((req) => addContact(req.hq!, req.params.id, req.body || {}), 201));
hqSalesRouter.post('/leads/:id/activities', requireHq('hq.sales.write'), run((req) => addActivity(req.hq!, req.params.id, req.body || {}), 201));
hqSalesRouter.post('/leads/:id/stage', requireHq('hq.sales.write'), run((req) => moveLeadStage(req.hq!, req.params.id, s(req.body?.stage, 30), s(req.body?.reason, 1000), req.body?.lost_reason ? s(req.body.lost_reason, 30) : null)));
hqSalesRouter.post('/leads/:id/proposals', requireHq('hq.sales.write'), run((req) => createProposal(req.hq!, req.params.id, req.body || {}), 201));
hqSalesRouter.post('/proposals/:pid/sent', requireHq('hq.sales.write'), run((req) => markProposalSent(req.hq!, req.params.pid)));
hqSalesRouter.get('/proposals/:pid/pdf', requireHq('hq.sales.read'), pdf((req) => proposalPdf(req.hq!, req.params.pid)));
hqSalesRouter.post('/leads/:id/mou', requireHq('hq.sales.write'), run((req) => createMou(req.hq!, req.params.id, s(req.body?.cohort, 80)), 201));
hqSalesRouter.put('/mou/:mid', requireHq('hq.sales.write'), run((req) => editMou(req.hq!, req.params.mid, req.body || {})));
hqSalesRouter.post('/mou/:mid/sign', requireHq('hq.sales.write'), run((req) => signMou(req.hq!, req.params.mid, req.body || {})));
hqSalesRouter.get('/mou/:mid/pdf', requireHq('hq.sales.read'), pdf((req) => mouPdf(req.hq!, req.params.mid)));
hqSalesRouter.get('/mou/:mid/signed', requireHq('hq.sales.read'), pdf((req) => mouPdf(req.hq!, req.params.mid, true)));
hqSalesRouter.post('/leads/:id/handover', requireHq('hq.colleges.write'), run((req) => handOver(req.hq!, req.params.id, req.body || {}), 201));
hqSalesRouter.post('/leads/:id/sequences', requireHq('hq.sales.write'), run((req) => enrolContact(req.hq!, req.params.id, s(req.body?.contact_id, 64), s(req.body?.sequence_id, 64)), 201));
hqSalesRouter.post('/sequence-enrolments/:id/stop', requireHq('hq.sales.write'), run((req) => stopEnrolment(req.hq!, req.params.id, s(req.body?.reason, 200))));
hqSalesRouter.get('/sequences', requireHq('hq.sales.read'), run(() => listSequences()));
hqSalesRouter.post('/sequences', requireHq('hq.sales.manage'), run((req) => createSequence(req.hq!, req.body || {}), 201));
hqSalesRouter.post('/sequences/:id/archive', requireHq('hq.sales.manage'), run((req) => archiveSequence(req.hq!, req.params.id)));
hqSalesRouter.get('/pricing', requireHq('hq.sales.read'), run(() => getPricing()));
hqSalesRouter.put('/pricing', requireHq('hq.pricing.write'), run((req) => setPricing(req.hq!, req.body || {}, s(req.body?.reason, 500))));
/** The pricing calculator, for the proposal form preview. */
hqSalesRouter.get(
  '/quote',
  requireHq('hq.sales.read'),
  run(async (req) => {
    try {
      return quote({ students: Number(req.query.students), discount_pct: Number(req.query.discount_pct || 0) }, await getPricing());
    } catch (e: any) {
      throw e instanceof HqError ? e : new HqError(400, e.message);
    }
  })
);
