import { Router, Request, Response, RequestHandler, NextFunction } from 'express';
import { requireAuth } from '../middleware/auth';
import { createSchool, joinSchool, leaveSchool, newParentCodeFor, ownSchool, parentCards, parentConsent, parentView, removeClassFromSchool, renewInvite, schoolReport } from '../agentkit/familySchool';
import { ClassError, ClassStore, StudentRow, addStudents, classStore, classView, createClass, loginStudent, lookupClass, ownClass, recordPlacement, recordRun, studentFromToken, studentHome, studentWork, updateClass, updateStudent } from '../agentkit/classStore';

/**
 * Classrooms (AGENTIC_PLAYGROUND_PLAN.md §10.1, phase 4 part 1).
 *
 * Teachers (signed in):
 *   GET    /api/classroom/classes                     my classes
 *   POST   /api/classroom/classes                     { name, grade }
 *   GET    /api/classroom/classes/:id                 class, children (with pictures), progress, missions
 *   PATCH  /api/classroom/classes/:id                 { name?, grade?, real_brain?, assignments?, live? }
 *   DELETE /api/classroom/classes/:id
 *   POST   /api/classroom/classes/:id/students        { names: [] }
 *   PATCH  /api/classroom/classes/:id/students/:sid   { name?, new_pictures?, unlock? }
 *   DELETE /api/classroom/classes/:id/students/:sid
 *
 * Children (no account; a class token in the x-class-token header):
 *   POST   /api/classroom/join/lookup                 { code } → class name and first names
 *   POST   /api/classroom/join/login                  { code, student_id, pictures } → token
 *   GET    /api/classroom/me?at=<mission>             class settings, live mode, assignments, stars
 *   GET    /api/classroom/me/work/:mission            saved blocks
 *   POST   /api/classroom/me/runs                     { mission_id, work?, spec?, run?, hints? } → stars (scored here)
 *   POST   /api/classroom/me/placement                { answers } → band (scored here)
 *
 * Parents (no account; the parent code from the parent card):
 *   POST   /api/classroom/parent/view                 { code } → their own child's progress, screen time, consent
 *   POST   /api/classroom/parent/consent              { code, given, parent_name, relation }
 *
 * Teachers, more:
 *   GET    /api/classroom/classes/:id/parent-cards    first names, parent codes and QR codes to print
 *   POST   /api/classroom/classes/:id/school          { code } join a school
 *   DELETE /api/classroom/classes/:id/school          leave it
 *
 * Principals (signed in; aggregates only, never a child's name):
 *   GET    /api/classroom/schools                     my schools
 *   POST   /api/classroom/schools                     { name, city }
 *   GET    /api/classroom/schools/:id/report
 *   POST   /api/classroom/schools/:id/invite          new invite code
 *   DELETE /api/classroom/schools/:id/classes/:cid    remove a class from the school
 *   DELETE /api/classroom/schools/:id
 */

/** A loose per-IP limit: a whole classroom often shares one IP. Picture tries are limited per child. */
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

declare global {
  namespace Express {
    interface Request {
      classStudent?: StudentRow;
    }
  }
}

export function createClassroomRouter(opts: { auth?: RequestHandler; store?: () => ClassStore; limits?: boolean; siteUrl?: string } = {}) {
  const router = Router();
  const store = opts.store || classStore;
  const auth = opts.auth || requireAuth;
  const limits = opts.limits !== false;
  const uid = (req: Request) => String(req.userId);
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    fn(req, res).catch((e: any) => {
      if (e instanceof ClassError) return res.status(e.status).json({ error: e.message });
      console.error('[classroom]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  const student = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const st = await studentFromToken(store(), req.header('x-class-token'));
      if (!st) return res.status(401).json({ error: 'Join your class again.' });
      req.classStudent = st;
      next();
    } catch (e) {
      next(e);
    }
  };
  const pass: RequestHandler = (_req, _res, next) => next();

  // ---- children ----
  router.post('/join/lookup', limits ? ipLimit(120) : pass, route(async (req, res) => res.json(await lookupClass(store(), req.body?.code))));
  router.post('/join/login', limits ? ipLimit(240) : pass, route(async (req, res) => res.json(await loginStudent(store(), req.body?.code, req.body?.student_id, req.body?.pictures))));
  router.get('/me', student, route(async (req, res) => res.json(await studentHome(store(), req.classStudent!, req.query.at))));
  router.get('/me/work/:mission', student, route(async (req, res) => res.json({ work: await studentWork(store(), req.classStudent!, req.params.mission) })));
  router.post('/me/runs', student, route(async (req, res) => res.json(await recordRun(store(), req.classStudent!, req.body))));
  router.post('/me/placement', student, route(async (req, res) => res.json({ placement: await recordPlacement(store(), req.classStudent!, req.body?.answers) })));

  // ---- parents ----
  router.post('/parent/view', limits ? ipLimit(30) : pass, route(async (req, res) => res.json(await parentView(store(), req.body?.code))));
  router.post('/parent/consent', limits ? ipLimit(30) : pass, route(async (req, res) => res.json({ consent: await parentConsent(store(), req.body?.code, req.body) })));

  // ---- principals ----
  router.get('/schools', auth, route(async (req, res) => {
    const schools = await store().listSchools(uid(req));
    const counts = await Promise.all(schools.map((sc) => store().classesBySchool(sc.school_id).then((x) => x.length)));
    res.json({ schools: schools.map((sc, i) => ({ ...sc, classes: counts[i] })) });
  }));
  router.post('/schools', auth, route(async (req, res) => res.status(201).json({ school: await createSchool(store(), uid(req), req.body) })));
  router.get('/schools/:id/report', auth, route(async (req, res) => res.json(await schoolReport(store(), uid(req), req.params.id))));
  router.post('/schools/:id/invite', auth, route(async (req, res) => res.json({ school: await renewInvite(store(), uid(req), req.params.id) })));
  router.delete('/schools/:id/classes/:cid', auth, route(async (req, res) => {
    await removeClassFromSchool(store(), uid(req), req.params.id, req.params.cid);
    res.status(204).end();
  }));
  router.delete('/schools/:id', auth, route(async (req, res) => {
    await ownSchool(store(), uid(req), req.params.id);
    await store().removeSchool(req.params.id);
    res.status(204).end();
  }));

  // ---- teachers ----
  router.get('/classes/:id/parent-cards', auth, route(async (req, res) => res.json(await parentCards(store(), uid(req), req.params.id, opts.siteUrl || process.env.SITE_URL || 'https://tieedu.in'))));
  router.post('/classes/:id/school', auth, route(async (req, res) => res.json(await joinSchool(store(), uid(req), req.params.id, req.body?.code))));
  router.delete('/classes/:id/school', auth, route(async (req, res) => {
    await leaveSchool(store(), uid(req), req.params.id);
    res.status(204).end();
  }));
  router.get('/classes', auth, route(async (req, res) => {
    const classes = await store().listClasses(uid(req));
    const counts = await Promise.all(classes.map((c) => store().listStudents(c.class_id).then((x) => x.length)));
    res.json({ classes: classes.map((c, i) => ({ ...c, students: counts[i] })) });
  }));
  router.post('/classes', auth, route(async (req, res) => res.status(201).json({ class: await createClass(store(), uid(req), req.body) })));
  router.get('/classes/:id', auth, route(async (req, res) => res.json(await classView(store(), uid(req), req.params.id))));
  router.patch('/classes/:id', auth, route(async (req, res) => res.json({ class: await updateClass(store(), uid(req), req.params.id, req.body) })));
  router.delete('/classes/:id', auth, route(async (req, res) => {
    await ownClass(store(), uid(req), req.params.id);
    await store().removeClass(req.params.id);
    res.status(204).end();
  }));
  router.post('/classes/:id/students', auth, route(async (req, res) => res.status(201).json({ students: await addStudents(store(), uid(req), req.params.id, req.body?.names) })));
  router.patch('/classes/:id/students/:sid', auth, route(async (req, res) => {
    if (req.body?.new_parent_code) await newParentCodeFor(store(), uid(req), req.params.id, req.params.sid);
    res.json({ student: await updateStudent(store(), uid(req), req.params.id, req.params.sid, req.body) });
  }));
  router.delete('/classes/:id/students/:sid', auth, route(async (req, res) => {
    await ownClass(store(), uid(req), req.params.id);
    const st = await store().getStudent(req.params.sid);
    if (!st || st.class_id !== req.params.id) throw new ClassError(404, 'Student not found.');
    await store().removeStudent(st.student_id);
    res.status(204).end();
  }));
  return router;
}

export const classroomRouter = createClassroomRouter();
