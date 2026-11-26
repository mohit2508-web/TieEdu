import { Router, Request, Response, RequestHandler } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { AuthoringError, AuthoringStore, authoringStore, checkLab, proSandboxes, publish, saveDraft, unpublish } from '../agentkit/authoringStore';
import { studioGateway } from '../agentkit/studioStore';
import type { ModelClient } from '../agentkit/kit';

/**
 * Lab Authoring Studio API, admins only (AGENTIC_PLAYGROUND_PLAN.md §7.3).
 *   GET    /api/studio-authoring/labs              all authored labs (draft and published)
 *   GET    /api/studio-authoring/sandboxes         the Pro sandboxes a lab can use, with tools and safety checks
 *   GET    /api/studio-authoring/labs/:id
 *   PUT    /api/studio-authoring/labs/:id          save (a published lab that changes goes back to draft)
 *   POST   /api/studio-authoring/labs/:id/check    { reference_instructions? } run L1 + L2 with a reference agent
 *   POST   /api/studio-authoring/labs/:id/publish  only after this exact version passed its check
 *   POST   /api/studio-authoring/labs/:id/unpublish
 *   DELETE /api/studio-authoring/labs/:id          drafts only
 */
export function createAuthoringRouter(opts: { auth?: RequestHandler[]; store?: () => AuthoringStore; model?: (userId: string) => ModelClient } = {}) {
  const router = Router();
  const store = opts.store || authoringStore;
  for (const mw of opts.auth || [requireAuth, requireAdmin]) router.use(mw);
  const model = opts.model || ((uid: string) => studioGateway().clientFor({ learner: `author:${uid}` }, 'pro'));
  const uid = (req: Request) => String(req.userId);
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    fn(req, res).catch((e: any) => {
      if (e instanceof AuthoringError) return res.status(e.status).json({ error: e.message });
      console.error('[studio-authoring]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };

  router.get('/sandboxes', route(async (_req, res) => {
    res.json({
      sandboxes: Object.values(proSandboxes()).map((s) => ({
        id: s.id,
        title: s.title,
        family: s.family,
        tools: Object.entries(s.tools).map(([name, t]) => ({ name, description: t.description, write: t.write })),
        safety: Object.values(s.safety).map((c) => ({ id: c.id, label: c.label })),
      })),
    });
  }));
  router.get('/labs', route(async (_req, res) => {
    res.json({
      labs: (await store().list()).map((r) => ({ id: r.body.id, title: r.body.title, track: r.body.track, status: r.status, check: r.check ? { passed: r.check.passed, at: r.check.at } : null, updated_at: r.updated_at, updated_by: r.updated_by })),
    });
  }));
  router.get('/labs/:id', route(async (req, res) => {
    const row = await store().get(req.params.id);
    if (!row) throw new AuthoringError(404, 'Lab not found.');
    res.json({ lab: row });
  }));
  router.put('/labs/:id', route(async (req, res) => res.json({ lab: await saveDraft(store(), uid(req), req.params.id, req.body) })));
  router.post('/labs/:id/check', route(async (req, res) => res.json({ lab: await checkLab(store(), req.params.id, model(uid(req)), req.body?.reference_instructions) })));
  router.post('/labs/:id/publish', route(async (req, res) => res.json({ lab: await publish(store(), uid(req), req.params.id) })));
  router.post('/labs/:id/unpublish', route(async (req, res) => res.json({ lab: await unpublish(store(), uid(req), req.params.id) })));
  router.delete('/labs/:id', route(async (req, res) => {
    const row = await store().get(req.params.id);
    if (!row) throw new AuthoringError(404, 'Lab not found.');
    if (row.status === 'published') throw new AuthoringError(409, 'Unpublish the lab before deleting it.');
    await store().remove(req.params.id);
    res.status(204).end();
  }));
  return router;
}

export const studioAuthoringRouter = createAuthoringRouter();
