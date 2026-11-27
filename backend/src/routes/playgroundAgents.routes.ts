import { Router, Request, Response, RequestHandler } from 'express';
import { requireAuth } from '../middleware/auth';
import { KidAgentError, KidAgentStore, kidAgentStore, saveKidAgent } from '../agentkit/kidAgentStore';

/**
 * "My Agents" for the Agent Playground (plan §17, phase B), signed-in only.
 *   GET    /api/playground/agents        my agents (newest first)
 *   GET    /api/playground/agents/:id
 *   PUT    /api/playground/agents/:id    create or update; the newer copy wins
 *   DELETE /api/playground/agents/:id
 */
export function createPlaygroundAgentsRouter(opts: { auth?: RequestHandler; store?: () => KidAgentStore } = {}) {
  const router = Router();
  const store = opts.store || kidAgentStore;
  router.use(opts.auth || requireAuth);
  const uid = (req: Request) => String(req.userId);
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    fn(req, res).catch((e: any) => {
      if (e instanceof KidAgentError) return res.status(e.status).json({ error: e.message });
      console.error('[playground-agents]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  router.get('/', route(async (req, res) => res.json({ agents: await store().list(uid(req)) })));
  router.get('/:id', route(async (req, res) => {
    const a = await store().get(uid(req), req.params.id);
    if (!a) throw new KidAgentError(404, 'Agent not found.');
    res.json({ agent: a });
  }));
  router.put('/:id', route(async (req, res) => res.json(await saveKidAgent(store(), uid(req), req.params.id, req.body))));
  router.delete('/:id', route(async (req, res) => {
    if (!(await store().remove(uid(req), req.params.id))) throw new KidAgentError(404, 'Agent not found.');
    res.status(204).end();
  }));
  return router;
}

export const playgroundAgentsRouter = createPlaygroundAgentsRouter();
