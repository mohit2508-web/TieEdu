import { Router, Request, Response } from 'express';
import { requireHq, isPgConnectionFailure, HQ_UNAVAILABLE } from '../middleware/hqAuth';
import { HqError } from '../fellowship/store';
import {
  addCost,
  cancelInvoice,
  createInvoice,
  draftSchedule,
  financeOverview,
  getFinanceSettings,
  invoicePdf,
  issueInvoice,
  programmeFinance,
  recordPayment,
  requestCredit,
  setFinanceSettings,
} from '../fellowship/financeStore';
import { addCandidate, listCandidates, listTraining, moveCandidate, recordTraining, teamLoad } from '../fellowship/teamStore';
import { createMacro, listTickets, staffAction, staffCreateTicket, ticketDetail } from '../fellowship/supportStore';
import { nationalCsv, outcomeReportPdf, weeklyReport, weeklyReportPdf } from '../fellowship/reportStore';

/**
 * Fellowship HQ phase 8 — finance, people, support desk and reports
 * (FELLOWSHIP_PORTAL_PLAN.md §4.12–4.15). Mounted on /api/hq behind requireHqAuth.
 */
export const hqOpsRouter = Router();

const fail = (res: Response, err: any) => {
  if (err instanceof HqError) return res.status(err.status).json({ error: err.message });
  if (isPgConnectionFailure(err)) return res.status(503).json(HQ_UNAVAILABLE);
  if (err?.code === '23505') return res.status(409).json({ error: 'That already exists (for example the same payment reference twice).' });
  console.error('❌ [HQ ops]', err?.stack || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong in Fellowship HQ. Nothing was changed.' });
};
const run = (fn: (req: Request) => Promise<unknown>, status = 200) => async (req: Request, res: Response) => {
  try {
    res.status(status).json(await fn(req));
  } catch (err) {
    fail(res, err);
  }
};
const file = (fn: (req: Request) => Promise<{ pdf: Buffer; filename: string }>) => async (req: Request, res: Response) => {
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

// ---- finance
hqOpsRouter.get('/finance', requireHq('hq.finance.read'), run((req) => financeOverview(req.hq!)));
hqOpsRouter.get('/finance/settings', requireHq('hq.finance.read'), run(() => getFinanceSettings()));
hqOpsRouter.put('/finance/settings', requireHq('hq.finance.write'), run((req) => setFinanceSettings(req.hq!, req.body || {})));
hqOpsRouter.get('/finance/programmes/:id', requireHq('hq.finance.read'), run((req) => programmeFinance(req.hq!, req.params.id)));
hqOpsRouter.post('/finance/programmes/:id/schedule', requireHq('hq.finance.write'), run((req) => draftSchedule(req.hq!, req.params.id), 201));
hqOpsRouter.post('/finance/programmes/:id/invoices', requireHq('hq.finance.write'), run((req) => createInvoice(req.hq!, req.params.id, req.body || {}), 201));
hqOpsRouter.post('/finance/programmes/:id/credits', requireHq('hq.finance.write'), run((req) => requestCredit(req.hq!, req.params.id, req.body || {}), 201));
hqOpsRouter.post('/finance/programmes/:id/costs', requireHq('hq.finance.write'), run((req) => addCost(req.hq!, req.params.id, req.body || {}), 201));
hqOpsRouter.post('/finance/invoices/:iid/issue', requireHq('hq.finance.write'), run((req) => issueInvoice(req.hq!, req.params.iid, req.body || {})));
hqOpsRouter.post('/finance/invoices/:iid/cancel', requireHq('hq.finance.write'), run((req) => cancelInvoice(req.hq!, req.params.iid, s(req.body?.reason, 500))));
hqOpsRouter.post('/finance/invoices/:iid/payments', requireHq('hq.finance.write'), run((req) => recordPayment(req.hq!, req.params.iid, req.body || {}), 201));
hqOpsRouter.get('/finance/invoices/:iid/pdf', requireHq('hq.finance.read'), file((req) => invoicePdf(req.hq!, req.params.iid)));

// ---- people
hqOpsRouter.get('/team/load', requireHq('hq.team.read'), run((req) => teamLoad(req.hq!)));
hqOpsRouter.get('/team/candidates', requireHq('hq.team.read'), run(() => listCandidates()));
hqOpsRouter.post('/team/candidates', requireHq('hq.team.write'), run((req) => addCandidate(req.hq!, req.body || {}), 201));
hqOpsRouter.post('/team/candidates/:id/stage', requireHq('hq.team.write'), run((req) => moveCandidate(req.hq!, req.params.id, req.body || {})));
hqOpsRouter.get('/team/training', requireHq('hq.team.read'), run(() => listTraining()));
hqOpsRouter.post('/team/training', requireHq('hq.team.write'), run((req) => recordTraining(req.hq!, req.body || {}), 201));

// ---- support desk
hqOpsRouter.get('/support/tickets', requireHq('hq.support.work'), run((req) => listTickets(req.hq!, req.query)));
hqOpsRouter.post('/support/tickets', requireHq('hq.support.work'), run((req) => staffCreateTicket(req.hq!, req.body || {}), 201));
hqOpsRouter.get('/support/tickets/:id', requireHq('hq.support.work'), run((req) => ticketDetail(req.hq!, req.params.id)));
hqOpsRouter.post('/support/tickets/:id/action', requireHq('hq.support.work'), run((req) => staffAction(req.hq!, req.params.id, req.body || {})));
hqOpsRouter.post('/support/macros', requireHq('hq.support.manage'), run((req) => createMacro(req.hq!, req.body || {}), 201));

// ---- reports
hqOpsRouter.get('/reports/national.csv', requireHq('hq.dashboard.read'), async (req: Request, res: Response) => {
  try {
    const csv = await nationalCsv(req.hq!);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="fellowship-national-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send('﻿' + csv);
  } catch (err) {
    fail(res, err);
  }
});
hqOpsRouter.get('/reports/programmes/:id/weekly', requireHq('hq.colleges.read'), run((req) => weeklyReport(req.hq!, req.params.id)));
hqOpsRouter.get('/reports/programmes/:id/weekly.pdf', requireHq('hq.colleges.read'), file((req) => weeklyReportPdf(req.hq!, req.params.id)));
hqOpsRouter.get('/reports/programmes/:id/outcomes.pdf', requireHq('hq.colleges.read'), file((req) => outcomeReportPdf(req.hq!, req.params.id)));
