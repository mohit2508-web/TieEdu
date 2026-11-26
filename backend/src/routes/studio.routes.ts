import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { ModelRefusal } from '../agentkit/kit';
import { REFUSAL_STATUS, StudioError, checkModelRequest, studioGateway, usageToday } from '../agentkit/studioStore';

/**
 * Pro Studio API (AGENTIC_PLAYGROUND_PLAN.md §5, phase 2).
 *   POST /api/studio/model   one model call for an agent running in the browser
 *                            (the AI brain). Budget, rate limit and personal-data
 *                            checks happen in the gateway. Signed in.
 *   GET  /api/studio/usage   today's AI spend and limit for the signed-in learner.
 *
 * Agents run in the learner's browser (tools, SQL, search); only model calls
 * come here, so TiEEdu's key never leaves the server.
 */
export const studioRouter = Router();

studioRouter.use(requireAuth);

studioRouter.get('/usage', async (req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await usageToday(String(req.userId)));
  } catch (e: any) {
    console.error('[studio] usage', e?.message || e);
    res.status(500).json({ error: 'Could not read your AI usage. Try again.' });
  }
});

studioRouter.post('/model', async (req: Request, res: Response) => {
  try {
    const { req: modelReq, band } = checkModelRequest(req.body);
    const client = studioGateway().clientFor({ learner: String(req.userId) }, band);
    const out = await client(modelReq);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(out);
  } catch (e: any) {
    if (e instanceof StudioError) return res.status(e.status).json({ error: e.message });
    if (e instanceof ModelRefusal) return res.status(REFUSAL_STATUS[e.code] || 400).json({ error: e.message, code: e.code });
    console.error('[studio] model', e?.message || e);
    res.status(502).json({ error: 'The AI brain could not answer right now.' });
  }
});
