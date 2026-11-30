import { Router, Request, Response, RequestHandler } from 'express';
import { requireAuth } from '../middleware/auth';
import { kidAgentStore } from '../agentkit/kidAgentStore';
import { labStore, LabError, siteCoins } from '../agentkit/labStore';
import { CertDeps, issueMakerCert, labCertStore, makerCertStatus, myMakerCertPdf, takeMakerCheck } from '../agentkit/labCertStore';

/**
 * Agent Lab band certificates (Maker first).
 *   GET  /api/labcert/maker          where I stand: missions, Test Bench, Maker Check, my certificate
 *   POST /api/labcert/maker/check    { answers: number[] } → scored here; a pass counts once
 *   POST /api/labcert/maker          { name } → the signed certificate, once
 *   GET  /api/labcert/maker/pdf      my certificate as a PDF
 * Public verification goes through /api/courses/verify/:serial (TLAB- serials).
 */

function ipLimit(perMinute: number): RequestHandler {
  const buckets = new Map<string, { n: number; reset: number }>();
  return (req, res, next) => {
    const key = `${req.ip}|${req.path}`;
    const t = Date.now();
    const b = buckets.get(key);
    if (!b || b.reset < t) {
      if (buckets.size > 5000) buckets.clear();
      buckets.set(key, { n: 1, reset: t + 60_000 });
      return next();
    }
    if (++b.n > perMinute) return res.status(429).json({ error: 'Too many tries. Wait a minute.' });
    next();
  };
}

const defaultDeps = (): CertDeps => ({ certs: labCertStore(), lab: { store: labStore(), agentCount: async (uid) => (await kidAgentStore().list(uid)).length, coins: siteCoins } });

export function createLabCertRouter(opts: { auth?: RequestHandler; deps?: () => CertDeps; limits?: boolean } = {}) {
  const router = Router();
  const deps = opts.deps || defaultDeps;
  const auth = opts.auth || requireAuth;
  const pass: RequestHandler = (_q, _s, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    fn(req, res).catch((e: any) => {
      if (e instanceof LabError) return res.status(e.status).json({ error: e.message });
      console.error('[labcert]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  const uid = (req: Request) => String(req.userId);
  router.get('/maker', auth, lim(60), route(async (req, res) => res.json(await makerCertStatus(deps(), uid(req)))));
  router.post('/maker/check', auth, lim(10), route(async (req, res) => res.json(await takeMakerCheck(deps(), uid(req), req.body))));
  router.post('/maker', auth, lim(5), route(async (req, res) => res.json(await issueMakerCert(deps(), uid(req), req.body))));
  router.get('/maker/pdf', auth, lim(20), route(async (req, res) => {
    const { pdf, filename } = await myMakerCertPdf(deps(), uid(req));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdf);
  }));
  return router;
}

export const labCertRouter = createLabCertRouter();
