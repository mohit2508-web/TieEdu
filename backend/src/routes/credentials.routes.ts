// ============================================================================
// Library credentials, bundles and skill badges (COURSE_LIBRARY_PLAN.md §10.2).
// Mounted at /api/credentials.
//
//   GET  /                     published credentials (+ my progress when signed in)
//   GET  /badges/me            my subject badges (one per subject with a finished course)
//   GET  /:slug                one credential
//   POST /:slug/claim          issue the signed credential certificate
//
// A credential is an admin-defined set of courses ("AI Foundations": four AI
// courses). Finishing every course — lessons AND each course's own exam and
// project gates — issues one Ed25519-signed certificate through the same
// signing, verification and PDF path as course and track certificates.
//
// A bundle is the same set sold together. The discount is a real, admin-made
// coupon scoped to those courses (`bundle_coupon_code`): checkout already
// prices scoped coupons, so no new payment logic exists here.
// ============================================================================

import { Request, Response, Router } from 'express';
import { loadDb, saveDb, Course, Certificate } from '../data/db';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { totalXpForUser } from '../lib/xp';
import { certificateReadiness, completionState, generateSerial } from '../lib/courses';
import { SIGNING_VERSION, signCertificate, verificationUrlFor } from '../lib/certificate';
import { events as msgEvents, sendToUser } from '../lib/messaging';
import { courseSubjectIds, libraryLookup } from '../lib/library';

export const credentialsRouter = Router();

export interface LibraryCredential {
  id: string;
  slug: string;
  title: string;
  description: string;
  category_id: string | null;
  course_ids: string[];
  /** An existing coupon scoped to these courses; shown as the bundle offer. */
  bundle_coupon_code: string | null;
  published: boolean;
  created_at: string;
  updated_at: string;
}

const credentials = (db: any): LibraryCredential[] => (Array.isArray(db.library_credentials) ? db.library_credentials : []);
const courseById = (db: any, id: string): Course | undefined => ((db.courses || []) as Course[]).find((c) => c.id === id);

/** The bundle coupon, only when it is real, active, unexpired and scoped to every course in the set. */
export function liveBundleCoupon(db: any, cred: LibraryCredential) {
  if (!cred.bundle_coupon_code) return null;
  const coupon = ((db.coupons || []) as any[]).find((c) => c && c.code === cred.bundle_coupon_code);
  if (!coupon || coupon.is_active === false) return null;
  if (coupon.expires_at && Date.parse(coupon.expires_at) < Date.now()) return null;
  if (Number(coupon.max_uses) > 0 && Number(coupon.uses) >= Number(coupon.max_uses)) return null;
  // A bundle offer must be scoped to the bundle: every course in the set.
  const scoped: string[] = Array.isArray(coupon.applies_to_course_ids) ? coupon.applies_to_course_ids : [];
  if (!cred.course_ids.every((id) => scoped.includes(id))) return null;
  return {
    code: coupon.code as string,
    discount_percent: Number(coupon.discount_percent) || 0,
    discount_flat: Number(coupon.discount_flat) || 0,
  };
}

function credentialView(db: any, cred: LibraryCredential, userId: string | null) {
  const lib = libraryLookup(db);
  const courses = cred.course_ids.map((id) => courseById(db, id)).filter((c): c is Course => !!c && !!c.published);
  const rows = courses.map((c) => {
    const state = userId ? completionState(db, userId, c) : null;
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      level: c.level,
      is_free: c.is_free,
      price_inr: c.price_inr,
      complete: !!state?.is_complete,
      percent: state ? state.percent : 0,
    };
  });
  const cat = cred.category_id ? lib.catById.get(cred.category_id) : undefined;
  const issued = userId
    ? ((db.certificates || []) as Certificate[]).find((c) => c.user_id === userId && c.course_id === cred.id && c.status === 'active')
    : undefined;
  const paidTotal = rows.filter((r) => !r.is_free).reduce((s, r) => s + (Number(r.price_inr) || 0), 0);
  return {
    id: cred.id,
    slug: cred.slug,
    title: cred.title,
    description: cred.description,
    category: cat ? { id: cat.id, slug: cat.slug, name: cat.name, accent: cat.accent } : null,
    courses: rows,
    complete_count: rows.filter((r) => r.complete).length,
    total: rows.length,
    available: rows.length === cred.course_ids.length && rows.length > 0,
    bundle: paidTotal > 0 ? { list_total_inr: paidTotal, coupon: liveBundleCoupon(db, cred) } : null,
    certificate: issued
      ? { serial: issued.serial, issued_at: issued.issued_at, verification_url: verificationUrlFor(issued.serial), download_path: `/courses/certificates/${encodeURIComponent(issued.serial)}/download` }
      : null,
  };
}

credentialsRouter.get('/', optionalAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const userId = req.user?.id || null;
  const cat = String(req.query.cat || '');
  const rows = credentials(db)
    .filter((c) => c.published)
    .map((c) => credentialView(db, c, userId))
    .filter((v) => v.available && (!cat || v.category?.slug === cat || v.category?.id === cat));
  res.json({ status: 'success', credentials: rows });
});

/** One badge per subject in which the learner has finished at least one course. */
credentialsRouter.get('/badges/me', requireAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const lib = libraryLookup(db);
  const userId = req.user!.id;
  const bySubject = new Map<string, { courses: string[]; last: string }>();
  for (const c of (db.courses || []) as Course[]) {
    if (!c.published) continue;
    const p = db.course_progress?.[userId]?.[c.id];
    if (!p?.completed_at) continue;
    for (const s of courseSubjectIds(c)) {
      const row = bySubject.get(s) || { courses: [], last: '' };
      row.courses.push(c.title);
      if (p.completed_at > row.last) row.last = p.completed_at;
      bySubject.set(s, row);
    }
  }
  const badges = [...bySubject.entries()]
    .map(([id, v]) => {
      const s = lib.subById.get(id);
      const cat = s ? lib.catById.get(s.category_id) : undefined;
      if (!s || !cat) return null;
      return {
        subject: { id: s.id, slug: s.slug, name: s.name },
        category: { id: cat.id, slug: cat.slug, name: cat.name, accent: cat.accent, icon: cat.icon },
        courses: v.courses,
        earned_at: v.last,
      };
    })
    .filter(Boolean)
    .sort((a: any, b: any) => (a.earned_at < b.earned_at ? 1 : -1));
  res.json({ status: 'success', badges });
});

credentialsRouter.get('/:slug', optionalAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const cred = credentials(db).find((c) => c.slug === req.params.slug && c.published);
  if (!cred) return res.status(404).json({ error: 'Credential not found' });
  res.json({ status: 'success', credential: credentialView(db, cred, req.user?.id || null) });
});

credentialsRouter.post('/:slug/claim', requireAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const userId = req.user!.id;
  const cred = credentials(db).find((c) => c.slug === req.params.slug && c.published);
  if (!cred) return res.status(404).json({ error: 'Credential not found' });

  const existing = ((db.certificates || []) as Certificate[]).find((c) => c.user_id === userId && c.course_id === cred.id && c.status === 'active');
  if (existing) return res.json({ status: 'success', already_issued: true, credential: credentialView(db, cred, userId) });

  const members = cred.course_ids.map((id) => courseById(db, id));
  if (members.some((c) => !c || !c.published) || members.length === 0) {
    return res.status(403).json({ error: 'This credential includes a course that is not available yet.' });
  }
  let lessonsCompleted = 0;
  let lessonsRequired = 0;
  const notDone: string[] = [];
  const missing: string[] = [];
  const skills: string[] = [];
  for (const c of members as Course[]) {
    const state = completionState(db, userId, c);
    lessonsCompleted += state.completed;
    lessonsRequired += state.total;
    if (!state.is_complete) notDone.push(c.title);
    const readiness = certificateReadiness(db, userId, c);
    if (!readiness.ready) missing.push(...readiness.missing.map((m) => `${c.title}: ${m}`));
    for (const o of c.outcomes || []) if (o && skills.length < 6 && !skills.includes(o)) skills.push(o);
  }
  if (notDone.length) return res.status(403).json({ error: `Finish every course first — still open: ${notDone.join(', ')}.` });
  if (missing.length) return res.status(403).json({ error: 'Complete the final exams and projects of every course first.', missing });

  let serial = generateSerial();
  for (let attempt = 0; ((db.certificates || []) as Certificate[]).some((c) => c.serial === serial); attempt++) {
    if (attempt >= 5) return res.status(503).json({ error: 'Could not allocate a unique certificate serial — please retry' });
    serial = generateSerial();
  }
  const issuedAt = new Date().toISOString();
  const recipientName = req.user!.name || 'TiEEdu Learner';
  const fields = {
    serial,
    user_id: userId,
    recipient_email: req.user!.email,
    recipient_name: recipientName,
    course_id: cred.id,
    course_title: `${cred.title} — TiEEdu Credential`,
    issued_at: issuedAt,
    lessons_completed: lessonsCompleted,
    lessons_required: lessonsRequired,
    xp_at_issue: totalXpForUser(db, userId),
    tier: 'career_track' as const,
    score_percent: null,
    skills,
    project_title: null,
    project_url: null,
    exam_passed_at: null,
  };
  try {
    const signed = signCertificate(fields);
    const certificate: Certificate = {
      id: `cert-${Date.now()}-${serial.slice(-6)}`,
      serial,
      user_id: userId,
      course_id: cred.id,
      course_title: fields.course_title,
      recipient_name: recipientName,
      recipient_email: req.user!.email,
      issued_at: issuedAt,
      xp_at_issue: fields.xp_at_issue,
      lessons_completed: lessonsCompleted,
      lessons_required: lessonsRequired,
      tier: 'career_track',
      score_percent: null,
      skills,
      project_title: null,
      project_url: null,
      exam_passed_at: null,
      distinction: false,
      signing_version: SIGNING_VERSION,
      signature: signed.signature,
      signing_key_id: signed.keyId,
      status: 'active',
      revoked_reason: '',
      revoked_at: null,
    };
    db.certificates = db.certificates || [];
    db.certificates.push(certificate);
    saveDb(db);
    void sendToUser(userId, msgEvents.courseCertificate(certificate));
    return res.status(201).json({ status: 'success', already_issued: false, credential: credentialView(db, cred, userId) });
  } catch (e: any) {
    console.error(`credential claim failed: ${e?.message || e}`);
    return res.status(503).json({ error: 'Certificates cannot be issued right now — please try again later.' });
  }
});
