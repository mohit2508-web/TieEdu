import { Router, Request, Response, RequestHandler } from 'express';
import { requireAuth } from '../middleware/auth';
import { ModelRefusal } from '../agentkit/kit';
import { REFUSAL_STATUS, StudioError, checkModelRequest, studioGateway, usageToday } from '../agentkit/studioStore';
import { ProjectStore, StudioProjectError, createProject, listVersions, projectStore, restoreVersion, saveVersion, updateProject } from '../agentkit/projectStore';
import { GradeError, defaultGradeDeps, startGrade, type GradeDeps } from '../agentkit/gradeStore';
import { CoachError, coach } from '../agentkit/coach';
import { authoringStore, publicLabs, type AuthoringStore } from '../agentkit/authoringStore';
import type { ModelClient } from '../agentkit/kit';

/**
 * Pro Studio API (AGENTIC_PLAYGROUND_PLAN.md §5, phase 2). All signed in.
 *   POST   /api/studio/model                         one model call for an agent running in the browser
 *   GET    /api/studio/usage                         today's AI spend and limit
 *   GET    /api/studio/projects?lab=ID               my projects (newest first)
 *   POST   /api/studio/projects                      { lab_id, name, spec }
 *   PUT    /api/studio/projects/:id                  { name?, spec? } (autosave)
 *   DELETE /api/studio/projects/:id
 *   GET    /api/studio/projects/:id/versions
 *   POST   /api/studio/projects/:id/versions         { note, l1?, l2? } saves the current spec
 *   POST   /api/studio/projects/:id/versions/:vid/restore
 *   POST   /api/studio/projects/:id/grades               { level: 'L1' | 'L2' } trusted check on the server (202, runs in the background)
 *   GET    /api/studio/projects/:id/grades               my checks of this project
 *   GET    /api/studio/grades/:gradeId                   one check, with progress
 *   GET    /api/studio/labs                              published authored labs, public parts only (no sign-in)
 *   POST   /api/studio/coach                             explain a failed public question (AI Coach v1)
 *
 * Agents run in the learner's browser (tools, SQL, search); only model calls
 * come here, so TiEEdu's key never leaves the server.
 */
export function createStudioRouter(opts: { auth?: RequestHandler; store?: () => ProjectStore; grades?: () => GradeDeps; coachModel?: (userId: string) => ModelClient; authoring?: () => AuthoringStore } = {}) {
  const router = Router();
  const store = opts.store || projectStore;
  const gradeDeps = opts.grades || defaultGradeDeps;
  const authoring = opts.authoring || authoringStore;

  // Public: the lab catalogue learners browse before signing in. Hidden cases never appear here.
  router.get('/labs', (_req: Request, res: Response) => {
    publicLabs(authoring())
      .then((labs) => {
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.json({ labs });
      })
      .catch(() => res.status(500).json({ error: 'Could not load the labs.' }));
  });

  router.use(opts.auth || requireAuth);

  const fail = (res: Response, e: any, what: string) => {
    if (e instanceof StudioError || e instanceof StudioProjectError || e instanceof GradeError || e instanceof CoachError) return res.status(e.status).json({ error: e.message });
    if (e instanceof ModelRefusal) return res.status(REFUSAL_STATUS[e.code] || 400).json({ error: e.message, code: e.code });
    console.error(`[studio] ${what}`, e?.message || e);
    return res.status(what === 'model' ? 502 : 500).json({ error: what === 'model' ? 'The AI brain could not answer right now.' : 'That did not work. Try again.' });
  };
  const uid = (req: Request) => String(req.userId);
  // Express 4 does not catch rejected async handlers, so every route answers its own errors.
  const route = (what: string, fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    fn(req, res).catch((e) => fail(res, e, what));
  };

  router.get('/usage', route('usage', async (req, res) => res.json(await usageToday(uid(req)))));

  router.post(
    '/model',
    route('model', async (req, res) => {
      const { req: modelReq, band } = checkModelRequest(req.body);
      res.json(await studioGateway().clientFor({ learner: uid(req) }, band)(modelReq));
    }),
  );

  router.get('/projects', route('projects', async (req, res) => res.json({ projects: await store().list(uid(req), typeof req.query.lab === 'string' ? req.query.lab : undefined) })));
  router.post('/projects', route('projects', async (req, res) => res.status(201).json({ project: await createProject(store(), uid(req), req.body) })));
  router.put('/projects/:id', route('projects', async (req, res) => res.json({ project: await updateProject(store(), uid(req), req.params.id, req.body) })));
  router.delete(
    '/projects/:id',
    route('projects', async (req, res) => {
      if (!(await store().remove(uid(req), req.params.id))) throw new StudioProjectError(404, 'Project not found.');
      res.status(204).end();
    }),
  );
  router.get('/projects/:id/versions', route('versions', async (req, res) => res.json({ versions: await listVersions(store(), uid(req), req.params.id) })));
  router.post('/projects/:id/versions', route('versions', async (req, res) => res.status(201).json({ version: await saveVersion(store(), uid(req), req.params.id, req.body) })));
  router.post('/projects/:id/versions/:vid/restore', route('versions', async (req, res) => res.json({ project: await restoreVersion(store(), uid(req), req.params.id, req.params.vid) })));

  router.post(
    '/projects/:id/grades',
    route('grades', async (req, res) => {
      const { grade } = await startGrade(gradeDeps(), uid(req), req.params.id, req.body?.level);
      res.status(202).json({ grade });
    }),
  );
  router.get(
    '/projects/:id/grades',
    route('grades', async (req, res) => {
      const deps = gradeDeps();
      if (!(await deps.projects.get(uid(req), req.params.id))) throw new StudioProjectError(404, 'Project not found.');
      res.json({ grades: await deps.grades.list(uid(req), req.params.id) });
    }),
  );
  router.get(
    '/grades/:gradeId',
    route('grades', async (req, res) => {
      const g = await gradeDeps().grades.get(uid(req), req.params.gradeId);
      if (!g) throw new StudioProjectError(404, 'Check not found.');
      res.json({ grade: g });
    }),
  );

  router.post(
    '/coach',
    route('coach', async (req, res) => {
      const model = opts.coachModel ? opts.coachModel(uid(req)) : studioGateway().clientFor({ learner: uid(req) }, 'pro');
      res.json(await coach(model, req.body));
    }),
  );

  return router;
}

export const studioRouter = createStudioRouter();
