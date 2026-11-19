import { Router, Request, Response } from 'express';
import { requireHq, isPgConnectionFailure, HQ_UNAVAILABLE } from '../middleware/hqAuth';
import { hqCan } from '../fellowship/permissions';
import { HqError } from '../fellowship/store';
import { DEFAULT_BLUEPRINT, DOMAIN_LABELS, SECTIONS, blueprintTotals } from '../fellowship/assessment';
import {
  bankSummary,
  blindSolve,
  blueprintReadiness,
  createItem,
  itemDetail,
  languageCheck,
  listBlueprints,
  listItems,
  listPassages,
  requestPublish,
  retireItem,
  reviewQueue,
  saveBlueprint,
  savePassage,
  setPassageStatus,
  submitItem,
  updateItem,
} from '../fellowship/assessmentStore';

import { pilotStatistics, promoteItems } from '../fellowship/testStore';
/**
 * Fellowship HQ phase 2a — item bank, reviews, passages, blueprints
 * (FELLOWSHIP_PORTAL_PLAN.md §4.6). Mounted at /api/hq/assessment.
 */

export const hqItemsRouter = Router();

const fail = (res: Response, err: any) => {
  if (err instanceof HqError) return res.status(err.status).json({ error: err.message });
  if (isPgConnectionFailure(err)) return res.status(503).json(HQ_UNAVAILABLE);
  console.error('❌ [HQ assessment]', err?.stack || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong in Fellowship HQ. Nothing was changed.' });
};
const s = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max);

/** Anyone who works on the bank in any way. */
const anyBank = (req: Request, res: Response, next: () => void) => {
  const p = req.hq!.permissions;
  if (['hq.items.write', 'hq.items.review', 'hq.items.read', 'hq.items.manage'].some((x) => hqCan(p, x))) return next();
  return res.status(403).json({ error: 'Your role does not work on the question bank.' });
};

hqItemsRouter.get('/meta', anyBank, (_req: Request, res: Response) => {
  res.json({ sections: SECTIONS, domains: DOMAIN_LABELS, default_blueprint: DEFAULT_BLUEPRINT, default_totals: blueprintTotals(DEFAULT_BLUEPRINT) });
});

hqItemsRouter.get('/items', anyBank, async (req: Request, res: Response) => {
  try {
    res.json(
      await listItems(req.hq!, {
        mine: req.query.mine === '1',
        status: s(req.query.status, 20) || undefined,
        section: s(req.query.section, 4) || undefined,
        domain: s(req.query.domain, 40) || undefined,
        difficulty: s(req.query.difficulty, 10) || undefined,
        q: s(req.query.q, 100) || undefined,
        offset: Number(req.query.offset) || 0,
      })
    );
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.get('/summary', requireHq('hq.items.read'), async (_req: Request, res: Response) => {
  try {
    res.json({ rows: await bankSummary() });
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/items', requireHq('hq.items.write'), async (req: Request, res: Response) => {
  try {
    res.status(201).json({ item: await createItem(req.hq!, req.body || {}) });
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.get('/items/:id', anyBank, async (req: Request, res: Response) => {
  try {
    res.json(await itemDetail(req.hq!, req.params.id));
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.put('/items/:id', requireHq('hq.items.write'), async (req: Request, res: Response) => {
  try {
    res.json({ item: await updateItem(req.hq!, req.params.id, req.body?.item || {}, s(req.body?.reason, 500)) });
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/items/:id/submit', requireHq('hq.items.write'), async (req: Request, res: Response) => {
  try {
    res.json({ item: await submitItem(req.hq!, req.params.id, req.body?.confirm_not_duplicate === true) });
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.get('/queue', requireHq('hq.items.review'), async (req: Request, res: Response) => {
  try {
    res.json({ queue: await reviewQueue(req.hq!) });
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/items/:id/blind-solve', requireHq('hq.items.review'), async (req: Request, res: Response) => {
  try {
    const v = req.body?.verdict === 'pass' || req.body?.verdict === 'return' ? req.body.verdict : null;
    res.json(await blindSolve(req.hq!, req.params.id, req.body?.answer, v, s(req.body?.notes, 2000)));
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/items/:id/language-check', requireHq('hq.items.review'), async (req: Request, res: Response) => {
  try {
    res.json(await languageCheck(req.hq!, req.params.id, req.body?.verdict, s(req.body?.notes, 2000)));
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/items/:id/retire', requireHq('hq.items.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await retireItem(req.hq!, req.params.id, s(req.body?.reason, 500)));
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.get('/passages', anyBank, async (_req: Request, res: Response) => {
  try {
    res.json({ passages: await listPassages() });
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/passages', requireHq('hq.items.write'), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await savePassage(req.hq!, null, s(req.body?.title, 200), String(req.body?.body ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.put('/passages/:id', requireHq('hq.items.write'), async (req: Request, res: Response) => {
  try {
    res.json(await savePassage(req.hq!, req.params.id, s(req.body?.title, 200), String(req.body?.body ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/passages/:id/status', requireHq('hq.items.manage'), async (req: Request, res: Response) => {
  try {
    const st = req.body?.status;
    if (st !== 'approved' && st !== 'retired') return res.status(400).json({ error: 'Status must be approved or retired.' });
    res.json(await setPassageStatus(req.hq!, req.params.id, st, s(req.body?.reason, 500)));
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.get('/blueprints', anyBank, async (_req: Request, res: Response) => {
  try {
    res.json({ blueprints: await listBlueprints() });
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/blueprints', requireHq('hq.items.manage'), async (req: Request, res: Response) => {
  try {
    res.status(201).json({ blueprint: await saveBlueprint(req.hq!, null, { name: s(req.body?.name, 120), purpose: s(req.body?.purpose, 10), spec: req.body?.spec }) });
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.put('/blueprints/:id', requireHq('hq.items.manage'), async (req: Request, res: Response) => {
  try {
    res.json({ blueprint: await saveBlueprint(req.hq!, req.params.id, { name: s(req.body?.name, 120), purpose: s(req.body?.purpose, 10), spec: req.body?.spec }) });
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.get('/blueprints/:id/readiness', anyBank, async (req: Request, res: Response) => {
  try {
    res.json(await blueprintReadiness(req.params.id));
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/blueprints/:id/request-publish', requireHq('hq.items.manage'), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await requestPublish(req.hq!, req.params.id, s(req.body?.note, 1000)));
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Phase 2b: pilot statistics and promotion to live
// ---------------------------------------------------------------------------


hqItemsRouter.post('/pilot-stats', requireHq('hq.results.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await pilotStatistics(req.hq!, s(req.body?.programme_id, 64)));
  } catch (err) {
    fail(res, err);
  }
});

hqItemsRouter.post('/promote', requireHq('hq.results.manage'), async (req: Request, res: Response) => {
  try {
    const ids = Array.isArray(req.body?.item_ids) ? req.body.item_ids.map((x: unknown) => s(x, 64)).slice(0, 2000) : [];
    if (!ids.length) return res.status(400).json({ error: 'Choose items to promote.' });
    res.json(await promoteItems(req.hq!, ids));
  } catch (err) {
    fail(res, err);
  }
});
