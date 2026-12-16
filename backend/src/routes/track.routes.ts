import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { loadDb, saveDb } from '../data/db';
import { rateLimit } from '../middleware/auth';
import { requireTrack, isHeadish, canWriteAsHead, TrackRole } from '../middleware/trackAuth';
import { isTrackConnectionFailure, TRACK_PG_ERROR, tqReady as tq } from '../track/db';
import * as store from '../track/store';
import {
  AttStatus, Index, Member, TestKind, adviceFor, buildIndex, buildOverview, isDate, istToday, addDays, studentMetrics, studentTrend,
  studentsIn, testsForBatch, validateWeights, weightsOf, thresholdsOf, PART_LABELS, BAND_LABELS, DEFAULT_THRESHOLDS,
} from '../track/engine';
import { EMAIL_RE, normalizePhone, parseAttendance, parseMarks, parseRoster, RosterKind } from '../track/importer';
import { attendanceCsv, callsCsv, marksCsv, overviewPdf, studentPdf, studentsCsv, trainersCsv } from '../track/reports';
import { issueAccountToken } from '../lib/accountTokens';
import { sendDriveEmail } from '../lib/driveEmail';
import { trackAiqRouter } from './trackAiq.routes';

/**
 * Campus Track API (CAMPUS_TRACK_PLAN.md §8). Mounted at /api/track.
 *
 * Scope rules, enforced here on every route:
 *  - head / viewer / super: the whole organisation (viewer is read-only);
 *  - trainer: only the batches they currently lead, and only those students;
 *  - student: only /me/* — their own data, minus internal notes and phones.
 */

export const trackRouter = Router();

// AIQ outreach (organisations of type 'aiq'): registrations, callers, volunteers.
trackRouter.use('/aiq', trackAiqRouter);

const HEADS: TrackRole[] = ['head', 'viewer', 'super'];
const STAFF: TrackRole[] = ['head', 'viewer', 'super', 'trainer'];
const WRITERS: TrackRole[] = ['head', 'super', 'trainer'];
/** Attendance, classes, tests and marks are entered by the programme head only (CSV upload). */
const DATA_WRITERS: TrackRole[] = ['head', 'super'];

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch((err: any) => {
    if (isTrackConnectionFailure(err)) return res.status(503).json({ error: TRACK_PG_ERROR });
    if (err?.status && err.status < 500) return res.status(err.status).json({ error: err.message });
    console.error('[Track] route failed:', req.method, req.path, err?.stack || err?.message);
    // TiEEdu admins see the real cause, so a setup problem can be diagnosed from the screen.
    const detail = req.user?.role === 'admin' ? ` (${String(err?.message || err).slice(0, 300)})` : '';
    if (!res.headersSent) res.status(500).json({ error: `Something went wrong. Please try again.${detail}` });
    else next(err);
  });
};

const fail = (status: number, message: string) => Object.assign(new Error(message), { status });
const str = (v: unknown, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max);
const today = () => istToday();

interface Ctx {
  orgId: string;
  idx: Index;
  role: TrackRole;
  member: Member | null;
  /** null = every batch. */
  batchIds: string[] | null;
}

async function ctx(req: Request): Promise<Ctx> {
  const t = req.trk!;
  if (!t.org) throw fail(400, 'Choose an organisation first.');
  const snap = await store.loadSnapshot(t.org.id);
  const idx = buildIndex(snap);
  let batchIds: string[] | null = null;
  if (t.role === 'trainer') {
    batchIds = [...idx.batchTrainer.entries()]
      .filter(([bid, mid]) => mid === t.member!.id && idx.batches.get(bid)?.status === 'active')
      .map(([bid]) => bid);
  } else if (t.role === 'student') batchIds = [];
  return { orgId: t.org.id, idx, role: t.role, member: t.member, batchIds };
}

/** Narrows a requested batch filter to what the caller may see. */
function scopeFor(c: Ctx, requested?: unknown): string[] | null {
  const want = str(requested, 80);
  if (!want) return c.batchIds;
  if (c.batchIds && !c.batchIds.includes(want)) throw fail(403, 'You do not have access to this batch.');
  if (!c.idx.batches.has(want)) throw fail(404, 'Batch not found.');
  return [want];
}

function assertStudentInScope(c: Ctx, studentId: string): Member {
  const m = c.idx.members.get(studentId);
  if (!m || m.role !== 'student') throw fail(404, 'Student not found.');
  if (c.batchIds) {
    const b = c.idx.studentBatch.get(studentId);
    if (!b || !c.batchIds.includes(b)) throw fail(403, 'This student is not in your batch.');
  }
  return m;
}

function assertBatchWritable(c: Ctx, batchId: string) {
  if (!c.idx.batches.has(batchId)) throw fail(404, 'Batch not found.');
  if (c.role === 'viewer' || c.role === 'student') throw fail(403, 'Your account is read-only.');
  if (c.batchIds && !c.batchIds.includes(batchId)) throw fail(403, 'This is not your batch.');
}

const requireHeadWrite = (c: Ctx) => {
  if (!canWriteAsHead(c.role)) throw fail(403, 'Only a programme head can do this.');
};

const actor = (req: Request) => req.trk!.actor;
const actorMemberId = (req: Request) => req.trk!.member?.id || `user:${req.trk!.actor.user_id}`;

// ---------------------------------------------------------------------------
// Public branding for the login page (name, logo, colour only)
// ---------------------------------------------------------------------------

trackRouter.get('/brand/:slug', rateLimit(60), wrap(async (req, res) => {
  const org = await store.getOrgBySlug(str(req.params.slug, 60).toLowerCase());
  if (!org || org.status !== 'active') return res.status(404).json({ error: 'Not found' });
  res.json({ name: org.name, short_name: org.short_name, logo_url: org.logo_url, theme_color: org.theme_color });
}));

// ---------------------------------------------------------------------------
// Who am I
// ---------------------------------------------------------------------------

trackRouter.get('/me', requireTrack(), wrap(async (req, res) => {
  const t = req.trk!;
  if (t.role === 'super' && !t.org) {
    return res.json({ role: 'super', orgs: await store.listOrgs(), home: '/track/admin', member: { id: null, name: t.actor.name, email: '' }, batches: [], read_only: false });
  }
  const c = await ctx(req);
  const p = c.idx.programme;
  const home = t.org.type === 'aiq' && t.role !== 'student'
    ? '/track/aiq'
    : t.role === 'student' ? '/track/me' : t.role === 'trainer' ? '/track/trainer' : '/track/head';
  res.json({
    role: t.role,
    home,
    member: t.member ? { id: t.member.id, name: t.member.name, email: t.member.email } : { id: null, name: t.actor.name, email: '' },
    org: { id: t.org.id, slug: t.org.slug, name: t.org.name, short_name: t.org.short_name, logo_url: t.org.logo_url, theme_color: t.org.theme_color, labels: t.org.labels || {}, type: t.org.type },
    programme: p ? { id: p.id, name: p.name, starts_on: p.starts_on, ends_on: p.ends_on, weights: weightsOf(p), thresholds: thresholdsOf(p) } : null,
    batches: (c.batchIds === null ? c.idx.snap.batches.filter((b) => b.status === 'active') : c.idx.snap.batches.filter((b) => c.batchIds!.includes(b.id)))
      .map((b) => ({ id: b.id, name: b.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    read_only: t.role === 'viewer',
    orgs: t.role === 'super' ? await store.listOrgs() : undefined,
  });
}));

// ---------------------------------------------------------------------------
// Dashboards
// ---------------------------------------------------------------------------

trackRouter.get('/overview', requireTrack(...STAFF), wrap(async (req, res) => {
  const c = await ctx(req);
  const scope = scopeFor(c, req.query.batch);
  const days = Number(req.query.days) || 30;
  const ov = buildOverview(c.idx, today(), scope, { trendDays: days, to: isDate(req.query.to) ? String(req.query.to) : undefined });
  res.json(ov);
}));

trackRouter.get('/students', requireTrack(...STAFF), wrap(async (req, res) => {
  const c = await ctx(req);
  const scope = scopeFor(c, req.query.batch);
  const ids = studentsIn(c.idx, scope);
  const rows = ids.map((s) => studentMetrics(c.idx, s, today())).filter(Boolean).map((m) => {
    const member = c.idx.members.get(m!.id)!;
    return { ...m, phone: member.phone, has_parent_phone: !!(member.parent1_phone || member.parent2_phone) };
  });
  rows.sort((a: any, b: any) => a.name.localeCompare(b.name));
  // Students not placed in any batch are listed for heads, so nobody is lost.
  const unplaced = c.batchIds === null
    ? c.idx.snap.members.filter((m) => m.role === 'student' && m.status === 'active' && !c.idx.studentBatch.has(m.id))
      .map((m) => ({ id: m.id, name: m.name, roll_no: m.roll_no, email: m.email }))
    : [];
  res.json({ students: rows, unplaced });
}));

trackRouter.get('/students/:id', requireTrack(...STAFF), wrap(async (req, res) => {
  const c = await ctx(req);
  const m = assertStudentInScope(c, req.params.id);
  const t = today();
  const metrics = studentMetrics(c.idx, m.id, t)!;
  const name = (id: string) => c.idx.members.get(id)?.name || (id.startsWith('user:') ? 'Programme head' : '');
  const history = c.idx.snap.students.filter((a) => a.member_id === m.id).sort((a, b) => (a.from_at < b.from_at ? 1 : -1))
    .map((a) => ({ batch: c.idx.batches.get(a.batch_id)?.name || '', from_at: a.from_at, to_at: a.to_at }));
  const roster = new Set(c.idx.batchStudents.get(metrics.batch_id || '') || []);
  res.json({
    member: {
      id: m.id, name: m.name, email: m.email, phone: m.phone, roll_no: m.roll_no, branch: m.branch, section: m.section, year: m.year,
      parent1_name: m.parent1_name, parent1_relation: m.parent1_relation, parent1_phone: m.parent1_phone,
      parent2_name: m.parent2_name, parent2_relation: m.parent2_relation, parent2_phone: m.parent2_phone,
      activated_at: m.activated_at, invite_sent_at: m.invite_sent_at,
    },
    metrics,
    trend: studentTrend(c.idx, m.id, t, 45),
    attendance: (c.idx.att.get(m.id) || []).slice().reverse().map((a) => ({ ...a, topic: c.idx.sessions.get(a.session_id)?.topic || '' })),
    tests: (c.idx.scores.get(m.id) || []).slice().reverse().map((s) => {
      const test = c.idx.tests.get(s.test_id)!;
      const raw = c.idx.snap.scores.find((x) => x.test_id === s.test_id && x.member_id === m.id);
      const peers = c.idx.snap.scores.filter((x) => x.test_id === s.test_id && roster.has(x.member_id));
      const avg = peers.length ? Math.round(peers.reduce((n, x) => n + (x.attempted && x.marks != null ? (Number(x.marks) / test.max_marks) * 100 : 0), 0) / peers.length) : null;
      return { test_id: s.test_id, title: s.title, kind: s.kind, date: s.date, marks: raw?.marks ?? null, max_marks: test.max_marks, pct: Math.round(s.pct), attempted: s.attempted, attentiveness: s.attentiveness, batch_avg: avg };
    }),
    calls: (c.idx.calls.get(m.id) || []).map((x) => ({ ...x, caller_name: name(x.caller_id) })),
    notes: (c.idx.notes.get(m.id) || []).map((x) => ({ ...x, author_name: name(x.author_id) })),
    history,
    labels: { parts: PART_LABELS, bands: BAND_LABELS },
  });
}));

trackRouter.get('/home', requireTrack('trainer', ...HEADS), wrap(async (req, res) => {
  const c = await ctx(req);
  const t = today();
  const scope = c.batchIds;
  const mid = c.member?.id || null;
  const sessionsToday = c.idx.snap.sessions.filter((s) => s.date === t && (!scope || scope.includes(s.batch_id)))
    .map((s) => ({ ...s, batch_name: c.idx.batches.get(s.batch_id)?.name || '', marked: c.idx.snap.attendance.some((a) => a.session_id === s.id) }));
  const myCalls = c.idx.snap.calls.filter((x) => (mid ? x.caller_id === mid : true));
  const sname = (id: string) => c.idx.members.get(id)?.name || '';
  const pending = myCalls.filter((x) => !!mid && x.status === 'pending_notes').map((x) => ({ ...x, student_name: sname(x.student_id) }));
  const followUps = myCalls.filter((x) => x.follow_up_on && !x.follow_up_done_at && x.follow_up_on <= t && (!scope || scope.includes(c.idx.studentBatch.get(x.student_id) || '')))
    .map((x) => ({ ...x, student_name: sname(x.student_id) })).sort((a, b) => ((a.follow_up_on || '') < (b.follow_up_on || '') ? -1 : 1));
  const upcoming = c.idx.snap.tests.filter((x) => x.date >= t && (x.batch_id === null || !scope || scope.includes(x.batch_id)))
    .sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 8)
    .map((x) => ({ id: x.id, title: x.title, kind: x.kind, date: x.date, batch_name: x.batch_id ? c.idx.batches.get(x.batch_id)?.name || '' : 'All batches' }));
  res.json({ today: t, sessions_today: sessionsToday, pending_calls: pending, follow_ups: followUps, upcoming_tests: upcoming });
}));

// ---------------------------------------------------------------------------
// Batches, trainers, members (heads)
// ---------------------------------------------------------------------------

trackRouter.get('/batches', requireTrack(...STAFF), wrap(async (req, res) => {
  const c = await ctx(req);
  const list = c.idx.snap.batches.filter((b) => !c.batchIds || c.batchIds.includes(b.id)).map((b) => {
    const tid = c.idx.batchTrainer.get(b.id) || null;
    return {
      id: b.id, name: b.name, status: b.status, trainer_id: tid, trainer_name: tid ? c.idx.members.get(tid)?.name || '' : '',
      students: (c.idx.batchStudents.get(b.id) || []).length,
      trainer_history: c.idx.snap.trainers.filter((a) => a.batch_id === b.id).sort((x, y) => (x.from_at < y.from_at ? 1 : -1))
        .map((a) => ({ name: c.idx.members.get(a.member_id)?.name || '', from_at: a.from_at, to_at: a.to_at })),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  res.json({ batches: list });
}));

trackRouter.post('/batches', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  const name = str(req.body?.name, 80);
  if (name.length < 1) throw fail(400, 'Give the batch a name.');
  if (c.idx.snap.batches.some((b) => b.status === 'active' && b.name.toLowerCase() === name.toLowerCase())) throw fail(409, 'A batch with this name already exists.');
  if (!c.idx.programme) throw fail(400, 'This organisation has no programme yet.');
  const id = await store.insertBatch(c.orgId, c.idx.programme.id, name);
  const trainer = str(req.body?.trainer_id, 60);
  if (trainer) {
    const tm = c.idx.members.get(trainer);
    if (!tm || tm.role !== 'trainer') throw fail(400, 'Trainer not found.');
    await store.assignTrainer(c.orgId, id, trainer);
  }
  await store.audit(c.orgId, actor(req), 'batch.create', 'batch', id, { name, trainer_id: trainer || null });
  res.status(201).json({ id });
}));

trackRouter.put('/batches/:id', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  const b = c.idx.batches.get(req.params.id);
  if (!b) throw fail(404, 'Batch not found.');
  const fields: { name?: string; status?: string } = {};
  if (req.body?.name !== undefined) {
    const name = str(req.body.name, 80);
    if (!name) throw fail(400, 'Give the batch a name.');
    fields.name = name;
  }
  if (req.body?.status !== undefined) {
    if (!['active', 'archived'].includes(req.body.status)) throw fail(400, 'Status must be active or archived.');
    if (req.body.status === 'archived' && (c.idx.batchStudents.get(b.id) || []).length) throw fail(409, 'Move the students to another batch before archiving.');
    fields.status = req.body.status;
  }
  await store.updateBatch(c.orgId, b.id, fields);
  await store.audit(c.orgId, actor(req), 'batch.update', 'batch', b.id, { before: { name: b.name, status: b.status }, after: fields });
  res.json({ ok: true });
}));

trackRouter.post('/batches/:id/trainer', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  const b = c.idx.batches.get(req.params.id);
  if (!b) throw fail(404, 'Batch not found.');
  const tid = str(req.body?.trainer_id, 60) || null;
  if (tid) {
    const tm = c.idx.members.get(tid);
    if (!tm || tm.role !== 'trainer' || tm.status !== 'active') throw fail(400, 'Choose an active trainer.');
  }
  const before = c.idx.batchTrainer.get(b.id) || null;
  if (before === tid) return res.json({ ok: true, unchanged: true });
  await store.assignTrainer(c.orgId, b.id, tid);
  await store.audit(c.orgId, actor(req), 'batch.assign_trainer', 'batch', b.id, { from: before, to: tid });
  res.json({ ok: true });
}));

trackRouter.post('/students/:id/move', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  const m = c.idx.members.get(req.params.id);
  if (!m || m.role !== 'student') throw fail(404, 'Student not found.');
  const to = str(req.body?.batch_id, 60) || null;
  if (to && c.idx.batches.get(to)?.status !== 'active') throw fail(400, 'Choose an active batch.');
  const from = c.idx.studentBatch.get(m.id) || null;
  if (from === to) return res.json({ ok: true, unchanged: true });
  await store.placeStudent(c.orgId, m.id, to);
  await store.audit(c.orgId, actor(req), 'student.move', 'member', m.id, { from, to });
  res.json({ ok: true });
}));

trackRouter.get('/members', requireTrack(...HEADS), wrap(async (req, res) => {
  const c = await ctx(req);
  const role = str(req.query.role, 20);
  const rows = c.idx.snap.members.filter((m) => !role || m.role === role || (role === 'head' && m.role === 'viewer')).map((m) => ({
    id: m.id, role: m.role, name: m.name, email: m.email, phone: m.phone, roll_no: m.roll_no, branch: m.branch, section: m.section,
    status: m.status, invite_sent_at: m.invite_sent_at, activated_at: m.activated_at,
    batch: m.role === 'student' ? c.idx.batches.get(c.idx.studentBatch.get(m.id) || '')?.name || '' : '',
    leads: m.role === 'trainer' ? [...c.idx.batchTrainer.entries()].filter(([, t]) => t === m.id).map(([b]) => c.idx.batches.get(b)?.name || '') : [],
  })).sort((a, b) => a.name.localeCompare(b.name));
  res.json({ members: rows });
}));

/**
 * Creates (or links) TiEEdu user accounts for new members, in one store write.
 * Students get a normal TiEEdu account, so the same login opens both this
 * portal and the main app. Trainers and heads are locked to the portal
 * (portal_scope 'track') unless they already had a TiEEdu account.
 */
function ensureUsers(people: { email: string; name: string; role: string }[]): Map<string, { user_id: string; existing: boolean; locked: boolean }> {
  const db = loadDb();
  db.users = db.users || [];
  const byEmail = new Map<string, any>(db.users.map((u: any) => [String(u.email || '').toLowerCase(), u]));
  const out = new Map<string, { user_id: string; existing: boolean; locked: boolean }>();
  let changed = false;
  const at = new Date().toISOString();
  for (const p of people) {
    const hit = byEmail.get(p.email);
    if (hit) {
      if (!hit.track_member) { hit.track_member = true; changed = true; }
      out.set(p.email, { user_id: hit.id, existing: hit.portal_scope !== 'track' && !hit.track_created, locked: hit.portal_scope === 'track' });
      continue;
    }
    const staff = p.role !== 'student';
    const user: any = {
      id: `user-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      name: p.name,
      email: p.email,
      // Placeholder secret nobody knows; the person sets a real one from the invite link.
      password_hash: bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 4),
      role: 'user',
      xp: 0,
      streak: 0,
      track_created: true,
      track_member: true,
      onboarded_at: at,
      email_verified: false,
      created_at: at,
    };
    if (staff) user.portal_scope = 'track';
    db.users.push(user);
    byEmail.set(p.email, user);
    out.set(p.email, { user_id: user.id, existing: false, locked: staff });
    changed = true;
  }
  if (changed) saveDb(db);
  return out;
}

async function emailsInOtherOrgs(orgId: string, emails: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (let i = 0; i < emails.length; i += 500) {
    const chunk = emails.slice(i, i + 500);
    const r = await tq(`SELECT email FROM trk_member WHERE org_id <> $1 AND email = ANY($2)`, [orgId, chunk]);
    r.rows.forEach((x: any) => found.add(x.email));
  }
  return found;
}

trackRouter.post('/members', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  const role = str(req.body?.role, 20) as Member['role'];
  if (!['student', 'trainer', 'head', 'viewer'].includes(role)) throw fail(400, 'Choose a role.');
  const name = str(req.body?.name, 120);
  const email = str(req.body?.email, 160).toLowerCase();
  if (name.length < 2) throw fail(400, 'Enter a name.');
  if (!EMAIL_RE.test(email)) throw fail(400, 'Enter a valid email.');
  if (c.idx.snap.members.some((m) => m.email === email)) throw fail(409, 'This email is already in the programme.');
  if ((await emailsInOtherOrgs(c.orgId, [email])).size) throw fail(409, 'This email belongs to another organisation.');
  const phones: Record<string, string> = {};
  for (const k of ['phone', 'parent1_phone', 'parent2_phone']) {
    const p = normalizePhone(str(req.body?.[k], 30));
    if (p === null) throw fail(400, `${k.replace('_', ' ')} is not a valid mobile number.`);
    phones[k] = p;
  }
  const users = ensureUsers([{ email, name, role }]);
  const u = users.get(email)!;
  const id = await store.insertMember(c.orgId, {
    user_id: u.user_id, role, name, email, phone: phones.phone,
    roll_no: str(req.body?.roll_no, 40), branch: str(req.body?.branch, 60), section: str(req.body?.section, 20), year: str(req.body?.year, 10),
    parent1_name: str(req.body?.parent1_name, 120), parent1_relation: str(req.body?.parent1_relation, 30), parent1_phone: phones.parent1_phone,
    parent2_name: str(req.body?.parent2_name, 120), parent2_relation: str(req.body?.parent2_relation, 30), parent2_phone: phones.parent2_phone,
  });
  const batch = str(req.body?.batch_id, 60);
  if (batch && role === 'student') {
    if (c.idx.batches.get(batch)?.status !== 'active') throw fail(400, 'Choose an active batch.');
    await store.placeStudent(c.orgId, id, batch);
  }
  await store.audit(c.orgId, actor(req), 'member.create', 'member', id, { role, email, existing_account: u.existing });
  res.status(201).json({ id, existing_account: u.existing });
}));

trackRouter.put('/members/:id', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  const m = c.idx.members.get(req.params.id);
  if (!m) throw fail(404, 'Person not found.');
  const fields: Partial<Member> = {};
  for (const k of ['name', 'roll_no', 'branch', 'section', 'year', 'parent1_name', 'parent1_relation', 'parent2_name', 'parent2_relation'] as const) {
    if (req.body?.[k] !== undefined) (fields as any)[k] = str(req.body[k], k === 'name' || k.endsWith('_name') ? 120 : 60);
  }
  for (const k of ['phone', 'parent1_phone', 'parent2_phone'] as const) {
    if (req.body?.[k] === undefined) continue;
    const p = normalizePhone(str(req.body[k], 30));
    if (p === null) throw fail(400, `${k.replace('_', ' ')} is not a valid mobile number.`);
    fields[k] = p;
  }
  if (req.body?.status !== undefined) {
    if (!['active', 'inactive'].includes(req.body.status)) throw fail(400, 'Status must be active or inactive.');
    if (m.id === req.trk!.member?.id && req.body.status === 'inactive') throw fail(400, 'You cannot deactivate yourself.');
    fields.status = req.body.status;
  }
  if (req.body?.role !== undefined && m.role !== 'student') {
    if (!['trainer', 'head', 'viewer'].includes(req.body.role)) throw fail(400, 'Choose trainer, head or viewer.');
    fields.role = req.body.role;
  }
  if (fields.name !== undefined && fields.name.length < 2) throw fail(400, 'Enter a name.');
  await store.updateMember(c.orgId, m.id, fields);
  if (fields.status === 'inactive' && m.role === 'trainer') {
    for (const [bid, tid] of c.idx.batchTrainer) if (tid === m.id) await store.assignTrainer(c.orgId, bid, null);
  }
  const before: Record<string, unknown> = {};
  for (const k of Object.keys(fields)) before[k] = (m as any)[k];
  await store.audit(c.orgId, actor(req), 'member.update', 'member', m.id, { before, after: fields });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Roster import + invitations
// ---------------------------------------------------------------------------

trackRouter.post('/import/preview', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  const kind = str(req.body?.kind, 20) as RosterKind;
  if (!['students', 'trainers', 'heads'].includes(kind)) throw fail(400, 'Choose students, trainers or heads.');
  const parsed = parseRoster(kind, String(req.body?.csv || ''));
  const existing = new Map(c.idx.snap.members.map((m) => [m.email, m]));
  const other = await emailsInOtherOrgs(c.orgId, parsed.rows.map((r) => r.email));
  const db = loadDb();
  const tieeduEmails = new Set((db.users || []).filter((u: any) => u.portal_scope !== 'track' && !u.track_created).map((u: any) => String(u.email || '').toLowerCase()));
  const batchNames = new Set(c.idx.snap.batches.filter((b) => b.status === 'active').map((b) => b.name.toLowerCase()));
  const newBatches = [...new Set(parsed.rows.flatMap((r) => r.batches))].filter((b) => !batchNames.has(b.toLowerCase()));
  res.json({
    columns: parsed.columns,
    errors: [...parsed.errors, ...parsed.rows.filter((r) => other.has(r.email)).map((r) => ({ line: r.line, message: `${r.email} belongs to another organisation.` }))],
    warnings: parsed.warnings,
    total: parsed.rows.length,
    new_people: parsed.rows.filter((r) => !existing.has(r.email) && !other.has(r.email)).length,
    updates: parsed.rows.filter((r) => existing.has(r.email)).length,
    existing_tieedu_accounts: parsed.rows.filter((r) => tieeduEmails.has(r.email)).map((r) => r.email),
    new_batches: newBatches,
    sample: parsed.rows.slice(0, 8),
  });
}));

trackRouter.post('/import/commit', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  const kind = str(req.body?.kind, 20) as RosterKind;
  if (!['students', 'trainers', 'heads'].includes(kind)) throw fail(400, 'Choose students, trainers or heads.');
  if (!c.idx.programme) throw fail(400, 'This organisation has no programme yet.');
  const parsed = parseRoster(kind, String(req.body?.csv || ''));
  if (parsed.errors.length && !req.body?.skip_errors) return res.status(400).json({ error: 'Fix the errors in the file first, or import only the valid rows.', errors: parsed.errors });
  const other = await emailsInOtherOrgs(c.orgId, parsed.rows.map((r) => r.email));
  const rows = parsed.rows.filter((r) => !other.has(r.email));

  // Batches named in the file, created when missing.
  const batchByName = new Map(c.idx.snap.batches.filter((b) => b.status === 'active').map((b) => [b.name.toLowerCase(), b.id]));
  let batchesCreated = 0;
  for (const name of new Set(rows.flatMap((r) => r.batches))) {
    if (batchByName.has(name.toLowerCase())) continue;
    const id = await store.insertBatch(c.orgId, c.idx.programme.id, name);
    batchByName.set(name.toLowerCase(), id);
    batchesCreated++;
  }

  const existing = new Map(c.idx.snap.members.map((m) => [m.email, m]));
  const users = ensureUsers(rows.filter((r) => !existing.has(r.email)).map((r) => ({ email: r.email, name: r.name, role: r.role })));
  let created = 0;
  let updated = 0;
  const linked: string[] = [];
  for (const r of rows) {
    const fields = {
      name: r.name, phone: r.phone, roll_no: r.roll_no, branch: r.branch, section: r.section, year: r.year,
      parent1_name: r.parent1_name, parent1_relation: r.parent1_relation, parent1_phone: r.parent1_phone,
      parent2_name: r.parent2_name, parent2_relation: r.parent2_relation, parent2_phone: r.parent2_phone,
    };
    let memberId: string;
    const prev = existing.get(r.email);
    if (prev) {
      const keep: Record<string, string> = {};
      // Blank cells never wipe data already on file.
      for (const [k, v] of Object.entries(fields)) if (v) keep[k] = v;
      await store.updateMember(c.orgId, prev.id, keep as any);
      memberId = prev.id;
      updated++;
    } else {
      const u = users.get(r.email)!;
      if (u.existing) linked.push(r.email);
      memberId = await store.insertMember(c.orgId, { user_id: u.user_id, role: r.role, email: r.email, ...fields });
      created++;
    }
    if (kind === 'students' && r.batches[0]) {
      const bid = batchByName.get(r.batches[0].toLowerCase())!;
      if (c.idx.studentBatch.get(memberId) !== bid) await store.placeStudent(c.orgId, memberId, bid);
    }
    if (kind === 'trainers') {
      for (const bname of r.batches) {
        const bid = batchByName.get(bname.toLowerCase())!;
        if (c.idx.batchTrainer.get(bid) !== memberId) await store.assignTrainer(c.orgId, bid, memberId);
      }
    }
  }
  await store.audit(c.orgId, actor(req), 'import.commit', 'org', c.orgId, { kind, created, updated, batches_created: batchesCreated, skipped: parsed.errors.length + other.size });
  res.json({ created, updated, batches_created: batchesCreated, skipped: parsed.errors.length + other.size, linked_existing_accounts: linked });
}));

trackRouter.post('/invites', requireTrack('head', 'super'), rateLimit(20), wrap(async (req, res) => {
  const c = await ctx(req);
  const ids: string[] = Array.isArray(req.body?.member_ids) ? req.body.member_ids.map((x: unknown) => str(x, 60)) : [];
  const allPending = !!req.body?.all_pending;
  const role = str(req.body?.role, 20);
  const targets = c.idx.snap.members.filter((m) => m.status === 'active' && (
    allPending ? !m.activated_at && !m.invite_sent_at && (!role || m.role === role) : ids.includes(m.id)));
  if (!targets.length) return res.json({ sent: 0, failed: 0 });
  if (targets.length > 1000) throw fail(400, 'At most 1000 invitations at a time.');
  const org = c.idx.snap.org;
  const programme = c.idx.programme?.name || 'training programme';
  let sent = 0;
  let failed = 0;
  for (const m of targets) {
    const db = loadDb();
    const user = (db.users || []).find((u: any) => u.id === m.user_id);
    if (!user) { failed++; continue; }
    // A set-password link for accounts this portal created, until the person has signed in.
    const locked = user.portal_scope === 'track' || (!!user.track_created && !m.activated_at);
    let url = `/track/login?org=${encodeURIComponent(org.slug)}`;
    if (locked) {
      const token = issueAccountToken(db, user.id, 'reset', new Date(), 7 * 24 * 60);
      saveDb(db);
      url = `/track/set-password?token=${encodeURIComponent(token)}&org=${encodeURIComponent(org.slug)}`;
    }
    const roleLine = m.role === 'student' ? 'see your attendance, test marks, readiness score and remarks from your trainer'
      : m.role === 'trainer' ? 'mark attendance, enter test marks, call your students and track your batch'
        : 'track every batch, trainer and student, and download reports';
    const appUrl = `${(process.env.NEXT_PUBLIC_SITE_URL || 'https://tieedu.in').replace(/\/+$/, '')}/track/app?org=${encodeURIComponent(org.slug)}`;
    const ok = await sendDriveEmail({
      to: m.email,
      subject: `Your ${org.short_name || org.name} ${programme} login`,
      body: `Hello ${m.name.split(' ')[0]},\n\nYour account for the ${org.name} ${programme} portal is ready. Use it to ${roleLine}.\n\nYour login email is ${m.email}.${locked ? ' Click the button to set your password. The link works once and is valid for 7 days.' : ' Sign in with the password you already use for this email.'}${m.role === 'student' ? '\n\nThe same login also opens the full TiEEdu app at tieedu.in, with courses, practice and mock tests.' : ''}\n\nGet the app on your phone (no Play Store download needed, it installs from the browser in a few seconds): ${appUrl}`,
      driveName: org.name,
      url,
      ctaLabel: locked ? 'Set your password' : 'Open the portal',
      note: `${org.name} · You are getting this because your college added you to ${programme}.`,
    });
    if (ok) {
      sent++;
      await store.updateMember(c.orgId, m.id, { invite_sent_at: new Date().toISOString() });
    } else failed++;
  }
  await store.audit(c.orgId, actor(req), 'invites.send', 'org', c.orgId, { sent, failed, all_pending: allPending });
  res.json({ sent, failed });
}));

// ---------------------------------------------------------------------------
// Sessions and attendance
// ---------------------------------------------------------------------------

trackRouter.get('/sessions', requireTrack(...STAFF), wrap(async (req, res) => {
  const c = await ctx(req);
  const scope = scopeFor(c, req.query.batch);
  const counts = new Map<string, { present: number; absent: number; late: number; excused: number }>();
  for (const a of c.idx.snap.attendance) {
    const x = counts.get(a.session_id) || { present: 0, absent: 0, late: 0, excused: 0 };
    x[a.status]++;
    counts.set(a.session_id, x);
  }
  const rows = c.idx.snap.sessions.filter((s) => !scope || scope.includes(s.batch_id))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.created_at < b.created_at ? 1 : -1))
    .slice(0, 300)
    .map((s) => ({ ...s, batch_name: c.idx.batches.get(s.batch_id)?.name || '', counts: counts.get(s.id) || null }));
  res.json({ sessions: rows });
}));

const editWindowOk = (c: Ctx, date: string) => {
  if (canWriteAsHead(c.role)) return true;
  const hours = c.idx.thresholds.edit_window_hours || DEFAULT_THRESHOLDS.edit_window_hours;
  return date >= addDays(today(), -Math.ceil(hours / 24));
};

trackRouter.post('/sessions', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const batchId = str(req.body?.batch_id, 60);
  assertBatchWritable(c, batchId);
  const date = isDate(req.body?.date) ? req.body.date : today();
  if (date > addDays(today(), 7)) throw fail(400, 'A session can be at most 7 days ahead.');
  if (!editWindowOk(c, date)) throw fail(403, 'This date is outside the 48-hour window. Ask a programme head.');
  const id = await store.insertSession(c.orgId, { batch_id: batchId, date, topic: str(req.body?.topic, 160), created_by: actorMemberId(req) });
  await store.audit(c.orgId, actor(req), 'session.create', 'session', id, { batch_id: batchId, date });
  res.status(201).json({ id });
}));

function sessionInScope(c: Ctx, id: string) {
  const s = c.idx.sessions.get(id);
  if (!s) throw fail(404, 'Session not found.');
  if (c.batchIds && !c.batchIds.includes(s.batch_id)) throw fail(403, 'This session is not in your batch.');
  return s;
}

trackRouter.get('/sessions/:id', requireTrack(...STAFF), wrap(async (req, res) => {
  const c = await ctx(req);
  const s = sessionInScope(c, req.params.id);
  const rows = new Map(c.idx.snap.attendance.filter((a) => a.session_id === s.id).map((a) => [a.member_id, a]));
  const roster = new Set(c.idx.batchStudents.get(s.batch_id) || []);
  // Students marked in this session who have since moved are still shown.
  for (const mid of rows.keys()) roster.add(mid);
  const students = [...roster].map((mid) => c.idx.members.get(mid)).filter(Boolean).map((m) => ({
    id: m!.id, name: m!.name, roll_no: m!.roll_no, row: rows.get(m!.id) || null, in_batch: c.idx.studentBatch.get(m!.id) === s.batch_id,
  })).sort((a, b) => (a.roll_no && b.roll_no ? a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true }) : a.name.localeCompare(b.name)));
  res.json({
    session: { ...s, batch_name: c.idx.batches.get(s.batch_id)?.name || '' },
    students,
    editable: canWriteAsHead(c.role),
  });
}));

trackRouter.put('/sessions/:id', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const s = sessionInScope(c, req.params.id);
  assertBatchWritable(c, s.batch_id);
  if (!editWindowOk(c, s.date)) throw fail(403, 'This session is outside the 48-hour edit window. Ask a programme head.');
  const fields: { date?: string; topic?: string } = {};
  if (req.body?.topic !== undefined) fields.topic = str(req.body.topic, 160);
  if (req.body?.date !== undefined) {
    if (!isDate(req.body.date) || !editWindowOk(c, req.body.date)) throw fail(400, 'Choose a valid date within the edit window.');
    fields.date = req.body.date;
  }
  await store.updateSession(c.orgId, s.id, fields);
  await store.audit(c.orgId, actor(req), 'session.update', 'session', s.id, { before: { date: s.date, topic: s.topic }, after: fields });
  res.json({ ok: true });
}));

trackRouter.delete('/sessions/:id', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const s = sessionInScope(c, req.params.id);
  assertBatchWritable(c, s.batch_id);
  const marked = c.idx.snap.attendance.filter((a) => a.session_id === s.id).length;
  if (c.role === 'trainer' && (marked > 0 || !editWindowOk(c, s.date))) throw fail(403, 'Only a programme head can delete a session that has attendance.');
  await store.deleteSession(c.orgId, s.id);
  await store.audit(c.orgId, actor(req), 'session.delete', 'session', s.id, { date: s.date, batch_id: s.batch_id, rows: marked });
  res.json({ ok: true });
}));

const ATT_STATUSES: AttStatus[] = ['present', 'absent', 'late', 'excused'];
const rating = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw fail(400, 'Attentiveness must be 1 to 5.');
  return n;
};

trackRouter.put('/sessions/:id/attendance', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const s = sessionInScope(c, req.params.id);
  assertBatchWritable(c, s.batch_id);
  if (!editWindowOk(c, s.date)) throw fail(403, 'This session is outside the 48-hour edit window. Ask a programme head.');
  const input: any[] = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (!input.length) throw fail(400, 'Nothing to save.');
  const allowed = new Set(c.idx.batchStudents.get(s.batch_id) || []);
  for (const a of c.idx.snap.attendance) if (a.session_id === s.id) allowed.add(a.member_id);
  const at = new Date().toISOString();
  const by = actorMemberId(req);
  const prev = new Map(c.idx.snap.attendance.filter((a) => a.session_id === s.id).map((a) => [a.member_id, a]));
  const rows = input.slice(0, 1000).map((r) => {
    const mid = str(r?.member_id, 60);
    if (!allowed.has(mid)) throw fail(400, 'A student in the list is not in this batch.');
    const status = String(r?.status) as AttStatus;
    if (!ATT_STATUSES.includes(status)) throw fail(400, 'Status must be present, absent, late or excused.');
    return {
      member_id: mid,
      status,
      attentiveness: rating(r?.attentiveness),
      reason_code: status === 'absent' || status === 'excused' || status === 'late' ? str(r?.reason_code, 40) : '',
      reason_text: status === 'absent' || status === 'excused' || status === 'late' ? str(r?.reason_text, 300) : '',
      marked_by: by,
      marked_at: at,
    };
  });
  await store.saveAttendance(c.orgId, s.id, rows);
  const changes = rows.filter((r) => prev.has(r.member_id) && prev.get(r.member_id)!.status !== r.status)
    .map((r) => ({ member_id: r.member_id, from: prev.get(r.member_id)!.status, to: r.status }));
  await store.audit(c.orgId, actor(req), prev.size ? 'attendance.update' : 'attendance.mark', 'session', s.id, {
    date: s.date, rows: rows.length, absent: rows.filter((r) => r.status === 'absent').length, changes: changes.slice(0, 200),
  });
  res.json({ ok: true, saved: rows.length });
}));

// ---------------------------------------------------------------------------
// Attendance upload and the daily status board (programme head)
// ---------------------------------------------------------------------------

const noClassDays = (c: Ctx): string[] => {
  const v = (c.idx.programme?.thresholds as any)?.no_class_days;
  return Array.isArray(v) ? v.filter((d: unknown) => isDate(d)) : [];
};
const isSunday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0;

trackRouter.post('/attendance/upload', requireTrack(...DATA_WRITERS), rateLimit(30), wrap(async (req, res) => {
  const c = await ctx(req);
  requireHeadWrite(c);
  const day = isDate(req.body?.date) ? String(req.body.date) : null;
  const parsed = parseAttendance(String(req.body?.csv || ''), day);
  const errors = [...parsed.errors];
  const warnings: { line: number; message: string }[] = [];
  const lookup = new Map<string, string>();
  for (const m of c.idx.snap.members) {
    if (m.role !== 'student' || m.status !== 'active') continue;
    lookup.set(parsed.by === 'email' ? m.email.toLowerCase() : m.roll_no.trim().toLowerCase(), m.id);
  }
  const now = today();
  const groups = new Map<string, { batch_id: string; date: string; rows: Map<string, { status: AttStatus; reason: string }> }>();
  for (const r of parsed.rows) {
    const sid = lookup.get(r.key.toLowerCase());
    if (!sid) { errors.push({ line: r.line, message: `${r.key} is not a student in this programme.` }); continue; }
    const bid = c.idx.studentBatch.get(sid);
    if (!bid) { errors.push({ line: r.line, message: `${r.key} is not in a batch yet. Place the student first.` }); continue; }
    if (r.date > now) { errors.push({ line: r.line, message: `${r.date} is in the future.` }); continue; }
    const k = `${bid}|${r.date}`;
    if (!groups.has(k)) groups.set(k, { batch_id: bid, date: r.date, rows: new Map() });
    const g = groups.get(k)!;
    if (g.rows.has(sid)) warnings.push({ line: r.line, message: `${r.key} appears twice for ${r.date}; the last row is used.` });
    g.rows.set(sid, { status: r.status as AttStatus, reason: r.reason });
  }
  const sessionFor = (bid: string, date: string) => c.idx.snap.sessions
    .filter((s) => s.batch_id === bid && s.date === date)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))[0] || null;
  const summary = [...groups.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).map((g) => {
    const s = sessionFor(g.batch_id, g.date);
    const roster = c.idx.batchStudents.get(g.batch_id) || [];
    const statuses = [...g.rows.values()].map((x) => x.status);
    return {
      batch_id: g.batch_id,
      batch_name: c.idx.batches.get(g.batch_id)?.name || '',
      date: g.date,
      rows: g.rows.size,
      present: statuses.filter((x) => x === 'present' || x === 'late').length,
      absent: statuses.filter((x) => x === 'absent').length,
      not_in_file: roster.filter((sid) => !g.rows.has(sid)).length,
      replaces: !!s && c.idx.snap.attendance.some((a) => a.session_id === s.id),
    };
  });
  for (const g of summary) if (g.not_in_file) warnings.push({ line: 0, message: `${g.batch_name}, ${g.date}: ${g.not_in_file} student${g.not_in_file > 1 ? 's are' : ' is'} not in the file and stay unmarked.` });
  const matched = summary.reduce((n, g) => n + g.rows, 0);
  if (!req.body?.commit) return res.json({ layout: parsed.layout, matched, groups: summary, errors: errors.slice(0, 200), warnings: warnings.slice(0, 200) });
  if (!matched) throw fail(400, 'No rows matched a student. Check the roll numbers.');
  if (errors.length && !req.body?.skip_errors) return res.status(400).json({ error: 'Fix the errors first, or save only the matched rows.', errors: errors.slice(0, 200) });
  const at = new Date().toISOString();
  const by = actorMemberId(req);
  const topic = str(req.body?.topic, 160);
  let created = 0;
  for (const g of groups.values()) {
    const s = sessionFor(g.batch_id, g.date);
    let sid = s?.id;
    if (!sid) { sid = await store.insertSession(c.orgId, { batch_id: g.batch_id, date: g.date, topic, created_by: by }); created++; } else if (topic && !s?.topic) await store.updateSession(c.orgId, sid, { topic });
    await store.saveAttendance(c.orgId, sid, [...g.rows.entries()].map(([member_id, x]) => ({
      member_id, status: x.status, attentiveness: null, reason_code: '', reason_text: x.reason, marked_by: by, marked_at: at,
    })));
  }
  // A day uploaded is no longer a "no class" day.
  const nc = noClassDays(c);
  const uploadedDays = new Set([...groups.values()].map((g) => g.date));
  if (nc.some((d) => uploadedDays.has(d)) && c.idx.programme) {
    await store.updateProgramme(c.orgId, c.idx.programme.id, { thresholds: { ...(c.idx.programme.thresholds || {}), no_class_days: nc.filter((d) => !uploadedDays.has(d)) } as any });
  }
  await store.audit(c.orgId, actor(req), 'attendance.upload', 'org', c.orgId, {
    layout: parsed.layout, saved: matched, skipped: errors.length, classes_created: created, days: [...uploadedDays].sort().slice(0, 60),
  });
  res.json({ ok: true, saved: matched, skipped: errors.length, classes_created: created, groups: summary.length });
}));

/** Day by day: has each batch's attendance been uploaded? Plus tests still missing marks. */
trackRouter.get('/attendance/status', requireTrack(...HEADS), wrap(async (req, res) => {
  const c = await ctx(req);
  const now = today();
  const span = Math.min(Math.max(Number(req.query.days) || 14, 1), 62);
  const p = c.idx.programme;
  const nc = new Set(noClassDays(c));
  const batches = [...c.idx.batches.values()].filter((b) => b.status === 'active')
    .map((b) => ({ id: b.id, name: b.name, students: (c.idx.batchStudents.get(b.id) || []).length }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const marked = new Map<string, number>();
  for (const a of c.idx.snap.attendance) marked.set(a.session_id, (marked.get(a.session_id) || 0) + 1);
  const days: any[] = [];
  for (let i = 0; i < span; i++) {
    const date = addDays(now, -i);
    if (p?.starts_on && date < p.starts_on) break;
    if (p?.ends_on && date > p.ends_on) continue;
    const off = isSunday(date);
    const cells: Record<string, { status: 'done' | 'partial' | 'missing' | 'none'; marked: number; students: number; session_id: string | null }> = {};
    for (const b of batches) {
      const ss = c.idx.snap.sessions.filter((s) => s.batch_id === b.id && s.date === date);
      const n = ss.reduce((m, s) => Math.max(m, marked.get(s.id) || 0), 0);
      const sess = ss.find((s) => (marked.get(s.id) || 0) === n) || ss[0] || null;
      const status = !b.students ? 'none' : n >= b.students ? 'done' : n > 0 ? 'partial' : 'missing';
      cells[b.id] = { status, marked: n, students: b.students, session_id: sess?.id || null };
    }
    const vals = Object.values(cells).filter((x) => x.status !== 'none');
    days.push({
      date,
      off,
      no_class: nc.has(date),
      pending: off || nc.has(date) ? 0 : vals.filter((x) => x.status === 'missing' || x.status === 'partial').length,
      cells,
    });
  }
  const roster = new Set(studentsIn(c.idx, null));
  const marks_pending = c.idx.snap.tests.filter((t) => t.date <= now && t.date >= addDays(now, -30)).map((t) => {
    const eligible = t.batch_id ? (c.idx.batchStudents.get(t.batch_id) || []).length : roster.size;
    const entered = c.idx.snap.scores.filter((s) => s.test_id === t.id && (t.batch_id ? c.idx.studentBatch.get(s.member_id) === t.batch_id : roster.has(s.member_id))).length;
    return { id: t.id, title: t.title, kind: t.kind, date: t.date, batch_name: t.batch_id ? c.idx.batches.get(t.batch_id)?.name || '' : 'All batches', entered, eligible };
  }).filter((t) => t.eligible > 0 && t.entered < t.eligible).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 30);
  const todayRow = days.find((d) => d.date === now) || null;
  res.json({ today: now, batches, days, marks_pending, today_pending: todayRow && !todayRow.off && !todayRow.no_class ? todayRow.pending : 0 });
}));

/** Mark a date as "no class" (holiday, exam day) so it is not shown as pending. */
trackRouter.post('/attendance/no-class', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  requireHeadWrite(c);
  const p = c.idx.programme;
  if (!p) throw fail(400, 'This organisation has no programme yet.');
  const date = String(req.body?.date || '');
  if (!isDate(date)) throw fail(400, 'Choose a valid date.');
  const set = new Set(noClassDays(c));
  if (req.body?.no_class === false) set.delete(date); else set.add(date);
  const list = [...set].sort().slice(-400);
  await store.updateProgramme(c.orgId, p.id, { thresholds: { ...(p.thresholds || {}), no_class_days: list } as any });
  await store.audit(c.orgId, actor(req), req.body?.no_class === false ? 'attendance.class_day' : 'attendance.no_class', 'programme', p.id, { date });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Tests and marks
// ---------------------------------------------------------------------------

const KINDS: TestKind[] = ['daily', 'weekly', 'mock', 'company'];

trackRouter.get('/tests', requireTrack(...STAFF), wrap(async (req, res) => {
  const c = await ctx(req);
  const scope = scopeFor(c, req.query.batch);
  const roster = new Set(studentsIn(c.idx, scope));
  const list = c.idx.snap.tests.filter((t) => t.batch_id === null || !scope || scope.includes(t.batch_id))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.created_at < b.created_at ? 1 : -1))
    .slice(0, 400)
    .map((t) => {
      const rows = c.idx.snap.scores.filter((s) => s.test_id === t.id && roster.has(s.member_id));
      const eligible = t.batch_id ? (c.idx.batchStudents.get(t.batch_id) || []).filter((s) => roster.has(s)).length : roster.size;
      const pcts = rows.map((s) => (s.attempted && s.marks != null ? (Number(s.marks) / t.max_marks) * 100 : 0));
      return {
        ...t,
        batch_name: t.batch_id ? c.idx.batches.get(t.batch_id)?.name || '' : 'All batches',
        entered: rows.length,
        eligible,
        avg_pct: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
        editable: canWriteAsHead(c.role),
      };
    });
  res.json({ tests: list });
}));

function readTestInput(body: any, partial: boolean) {
  const out: Record<string, any> = {};
  if (!partial || body?.title !== undefined) {
    const title = str(body?.title, 140);
    if (!title) throw fail(400, 'Give the test a title.');
    out.title = title;
  }
  if (!partial || body?.kind !== undefined) {
    if (!KINDS.includes(body?.kind)) throw fail(400, 'Type must be daily, weekly, mock or company.');
    out.kind = body.kind;
  }
  if (!partial || body?.date !== undefined) {
    if (!isDate(body?.date)) throw fail(400, 'Choose a date.');
    out.date = body.date;
  }
  if (!partial || body?.max_marks !== undefined) {
    const mm = Number(body?.max_marks);
    if (!Number.isFinite(mm) || mm <= 0 || mm > 10000) throw fail(400, 'Maximum marks must be a positive number.');
    out.max_marks = mm;
  }
  if (!partial || body?.pass_pct !== undefined) {
    const pp = body?.pass_pct === undefined || body?.pass_pct === '' ? 40 : Number(body.pass_pct);
    if (!Number.isFinite(pp) || pp < 0 || pp > 100) throw fail(400, 'Pass mark must be 0 to 100%.');
    out.pass_pct = pp;
  }
  if (!partial || body?.company_tag !== undefined) out.company_tag = str(body?.company_tag, 60);
  return out;
}

trackRouter.post('/tests', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  if (!c.idx.programme) throw fail(400, 'This organisation has no programme yet.');
  const batchId = str(req.body?.batch_id, 60) || null;
  if (batchId) assertBatchWritable(c, batchId);
  else requireHeadWrite(c);
  const data = readTestInput(req.body, false);
  const id = await store.insertTest(c.orgId, { programme_id: c.idx.programme.id, batch_id: batchId, created_by: actorMemberId(req), ...(data as any) });
  await store.audit(c.orgId, actor(req), 'test.create', 'test', id, { ...data, batch_id: batchId });
  res.status(201).json({ id });
}));

function testInScope(c: Ctx, id: string, write: boolean) {
  const t = c.idx.tests.get(id);
  if (!t) throw fail(404, 'Test not found.');
  if (c.batchIds && t.batch_id !== null && !c.batchIds.includes(t.batch_id)) throw fail(403, 'This test is not for your batch.');
  if (write) {
    if (c.role === 'viewer') throw fail(403, 'Your account is read-only.');
    if (c.role === 'trainer' && t.batch_id === null) throw fail(403, 'Only a programme head can change a test for all batches.');
  }
  return t;
}

trackRouter.put('/tests/:id', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const t = testInScope(c, req.params.id, true);
  const data = readTestInput(req.body, true);
  await store.updateTest(c.orgId, t.id, data as any);
  await store.audit(c.orgId, actor(req), 'test.update', 'test', t.id, { before: { title: t.title, date: t.date, max_marks: t.max_marks, kind: t.kind }, after: data });
  res.json({ ok: true });
}));

trackRouter.delete('/tests/:id', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const t = testInScope(c, req.params.id, true);
  const rows = c.idx.snap.scores.filter((s) => s.test_id === t.id).length;
  if (c.role === 'trainer' && rows > 0) throw fail(403, 'Only a programme head can delete a test that has marks.');
  await store.deleteTest(c.orgId, t.id);
  await store.audit(c.orgId, actor(req), 'test.delete', 'test', t.id, { title: t.title, date: t.date, rows });
  res.json({ ok: true });
}));

/** Students whose marks the caller may enter for this test. */
function markableStudents(c: Ctx, t: { batch_id: string | null }): string[] {
  const batches = t.batch_id ? [t.batch_id] : c.batchIds === null ? [...c.idx.batchStudents.keys()] : c.batchIds;
  return studentsIn(c.idx, batches.filter((b) => !c.batchIds || c.batchIds.includes(b)));
}

trackRouter.get('/tests/:id', requireTrack(...STAFF), wrap(async (req, res) => {
  const c = await ctx(req);
  const t = testInScope(c, req.params.id, false);
  const filter = str(req.query.batch, 60);
  let ids = markableStudents(c, t);
  if (filter) ids = ids.filter((s) => c.idx.studentBatch.get(s) === filter);
  const scores = new Map(c.idx.snap.scores.filter((s) => s.test_id === t.id).map((s) => [s.member_id, s]));
  const students = ids.map((s) => c.idx.members.get(s)!).map((m) => ({
    id: m.id, name: m.name, roll_no: m.roll_no, batch_name: c.idx.batches.get(c.idx.studentBatch.get(m.id) || '')?.name || '', score: scores.get(m.id) || null,
  })).sort((a, b) => a.batch_name.localeCompare(b.batch_name) || (a.roll_no && b.roll_no ? a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true }) : a.name.localeCompare(b.name)));
  const editable = canWriteAsHead(c.role);
  res.json({ test: { ...t, batch_name: t.batch_id ? c.idx.batches.get(t.batch_id)?.name || '' : 'All batches' }, students, editable });
}));

trackRouter.put('/tests/:id/scores', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const t = testInScope(c, req.params.id, false);
  if (c.role === 'viewer') throw fail(403, 'Your account is read-only.');
  const allowed = new Set(markableStudents(c, t));
  const input: any[] = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (!input.length) throw fail(400, 'Nothing to save.');
  const at = new Date().toISOString();
  const by = actorMemberId(req);
  const save: any[] = [];
  const clear: string[] = [];
  for (const r of input.slice(0, 3000)) {
    const mid = str(r?.member_id, 60);
    if (!allowed.has(mid)) throw fail(400, 'A student in the list is not in your batch.');
    if (r?.clear) { clear.push(mid); continue; }
    const attempted = r?.attempted !== false;
    let marks: number | null = null;
    if (attempted) {
      marks = Number(r?.marks);
      if (r?.marks === '' || r?.marks === null || r?.marks === undefined || !Number.isFinite(marks) || marks < 0 || marks > t.max_marks) {
        throw fail(400, `Marks must be from 0 to ${t.max_marks}.`);
      }
    }
    save.push({ member_id: mid, marks, attempted, attentiveness: rating(r?.attentiveness), entered_by: by, entered_at: at });
  }
  await store.saveScores(c.orgId, t.id, save);
  if (clear.length) await store.deleteScores(c.orgId, t.id, clear);
  const prev = new Map(c.idx.snap.scores.filter((s) => s.test_id === t.id).map((s) => [s.member_id, s]));
  const changed = save.filter((r) => prev.has(r.member_id) && (prev.get(r.member_id)!.marks !== r.marks || prev.get(r.member_id)!.attempted !== r.attempted))
    .map((r) => ({ member_id: r.member_id, from: prev.get(r.member_id)!.marks, to: r.marks }));
  await store.audit(c.orgId, actor(req), 'marks.save', 'test', t.id, { saved: save.length, cleared: clear.length, changed: changed.slice(0, 200) });
  res.json({ ok: true, saved: save.length, cleared: clear.length });
}));

trackRouter.post('/tests/:id/scores-csv', requireTrack(...DATA_WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const t = testInScope(c, req.params.id, false);
  if (c.role === 'viewer') throw fail(403, 'Your account is read-only.');
  const parsed = parseMarks(String(req.body?.csv || ''), t.max_marks);
  const allowed = markableStudents(c, t);
  const lookup = new Map<string, string>();
  for (const sid of allowed) {
    const m = c.idx.members.get(sid)!;
    lookup.set(parsed.by === 'email' ? m.email : m.roll_no.trim().toLowerCase(), sid);
  }
  const errors = [...parsed.errors];
  const rows: any[] = [];
  for (const r of parsed.rows) {
    const sid = lookup.get(parsed.by === 'email' ? r.key : r.key.toLowerCase());
    if (!sid) { errors.push({ line: r.line, message: `${r.key} is not a student in ${t.batch_id ? 'this batch' : 'your batches'}.` }); continue; }
    rows.push({ member_id: sid, marks: r.marks, attempted: r.attempted });
  }
  if (!req.body?.commit) return res.json({ matched: rows.length, errors, preview: rows.slice(0, 10) });
  if (errors.length && !req.body?.skip_errors) return res.status(400).json({ error: 'Fix the errors first, or save only the matched rows.', errors });
  const at = new Date().toISOString();
  const by = actorMemberId(req);
  await store.saveScores(c.orgId, t.id, rows.map((r) => ({ ...r, attentiveness: null, entered_by: by, entered_at: at })));
  await store.audit(c.orgId, actor(req), 'marks.upload', 'test', t.id, { saved: rows.length, skipped: errors.length });
  res.json({ ok: true, saved: rows.length, skipped: errors.length });
}));

// ---------------------------------------------------------------------------
// Calls and notes
// ---------------------------------------------------------------------------

const OUTCOMES = ['connected', 'no_answer', 'busy', 'switched_off', 'wrong_number'];
const SPOKE_TO = ['student', 'father', 'mother', 'guardian', 'parent'];

trackRouter.post('/calls', requireTrack(...WRITERS), rateLimit(120), wrap(async (req, res) => {
  const c = await ctx(req);
  if (c.role === 'viewer') throw fail(403, 'Your account is read-only.');
  const m = assertStudentInScope(c, str(req.body?.student_id, 60));
  const target = str(req.body?.target, 20) || 'student';
  let phone = m.phone;
  let spoke = 'student';
  if (target === 'parent1') { phone = m.parent1_phone; spoke = (m.parent1_relation || 'parent').toLowerCase(); }
  else if (target === 'parent2') { phone = m.parent2_phone; spoke = (m.parent2_relation || 'parent').toLowerCase(); }
  if (!phone) throw fail(400, 'There is no phone number on file for this contact.');
  if (!SPOKE_TO.includes(spoke)) spoke = 'parent';
  const call = await store.insertCall(c.orgId, { student_id: m.id, caller_id: actorMemberId(req), spoke_to: spoke });
  await store.audit(c.orgId, actor(req), 'call.start', 'call', call.id, { student_id: m.id, spoke_to: spoke });
  res.status(201).json({ call, phone });
}));

trackRouter.get('/calls', requireTrack(...STAFF), wrap(async (req, res) => {
  const c = await ctx(req);
  const roster = new Set(studentsIn(c.idx, scopeFor(c, req.query.batch)));
  const mine = req.query.mine === '1' ? actorMemberId(req) : null;
  const pending = req.query.pending === '1';
  const rows = c.idx.snap.calls.filter((x) => roster.has(x.student_id) && (!mine || x.caller_id === mine) && (!pending || x.status === 'pending_notes'))
    .sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).slice(0, 500)
    .map((x) => ({ ...x, student_name: c.idx.members.get(x.student_id)?.name || '', caller_name: c.idx.members.get(x.caller_id)?.name || 'Programme head' }));
  res.json({ calls: rows });
}));

trackRouter.put('/calls/:id', requireTrack(...WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const call = c.idx.snap.calls.find((x) => x.id === req.params.id);
  if (!call) throw fail(404, 'Call not found.');
  assertStudentInScope(c, call.student_id);
  if (!canWriteAsHead(c.role) && call.caller_id !== actorMemberId(req)) throw fail(403, 'Only the person who made the call can edit it.');
  const fields: Record<string, any> = {};
  if (req.body?.outcome !== undefined) {
    if (!OUTCOMES.includes(req.body.outcome)) throw fail(400, 'Choose how the call went.');
    fields.outcome = req.body.outcome;
  }
  if (req.body?.spoke_to !== undefined) {
    if (!SPOKE_TO.includes(req.body.spoke_to)) throw fail(400, 'Choose who you spoke to.');
    fields.spoke_to = req.body.spoke_to;
  }
  if (req.body?.duration_min !== undefined) {
    const d = req.body.duration_min === null || req.body.duration_min === '' ? null : Number(req.body.duration_min);
    if (d !== null && (!Number.isFinite(d) || d < 0 || d > 600)) throw fail(400, 'Duration must be 0 to 600 minutes.');
    fields.duration_min = d === null ? null : Math.round(d * 10) / 10;
  }
  if (req.body?.notes !== undefined) fields.notes = text(req.body.notes, 3000);
  if (req.body?.reason_code !== undefined) fields.reason_code = str(req.body.reason_code, 40);
  if (req.body?.visible_to_student !== undefined) fields.visible_to_student = !!req.body.visible_to_student;
  if (req.body?.follow_up_on !== undefined) {
    if (req.body.follow_up_on && !isDate(req.body.follow_up_on)) throw fail(400, 'Choose a valid follow-up date.');
    fields.follow_up_on = req.body.follow_up_on || null;
    if (!req.body.follow_up_on) fields.follow_up_done_at = null;
  }
  if (req.body?.follow_up_done) fields.follow_up_done_at = new Date().toISOString();
  const outcome = fields.outcome ?? call.outcome;
  if (outcome) fields.status = 'done';
  await store.updateCall(c.orgId, call.id, fields);
  await store.audit(c.orgId, actor(req), 'call.update', 'call', call.id, { fields: Object.keys(fields) });
  res.json({ ok: true });
}));

trackRouter.post('/notes', requireTrack(...WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  if (c.role === 'viewer') throw fail(403, 'Your account is read-only.');
  const m = assertStudentInScope(c, str(req.body?.student_id, 60));
  const body = text(req.body?.text, 2000);
  if (body.length < 2) throw fail(400, 'Write the remark first.');
  const kind = ['general', 'praise', 'concern', 'absence'].includes(req.body?.kind) ? req.body.kind : 'general';
  const id = await store.insertNote(c.orgId, { student_id: m.id, author_id: actorMemberId(req), kind, text: body, visible_to_student: !!req.body?.visible_to_student });
  await store.audit(c.orgId, actor(req), 'note.create', 'note', id, { student_id: m.id, kind, visible_to_student: !!req.body?.visible_to_student });
  res.status(201).json({ id });
}));

trackRouter.delete('/notes/:id', requireTrack(...WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const note = c.idx.snap.notes.find((x) => x.id === req.params.id);
  if (!note) throw fail(404, 'Remark not found.');
  assertStudentInScope(c, note.student_id);
  if (!canWriteAsHead(c.role) && note.author_id !== actorMemberId(req)) throw fail(403, 'Only the author can delete this remark.');
  await store.deleteNote(c.orgId, note.id);
  await store.audit(c.orgId, actor(req), 'note.delete', 'note', note.id, { student_id: note.student_id, text: note.text.slice(0, 200) });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Student view — own data only
// ---------------------------------------------------------------------------

trackRouter.get('/me/summary', requireTrack('student'), wrap(async (req, res) => {
  const c = await ctx(req);
  const me = req.trk!.member!;
  const t = today();
  const m = studentMetrics(c.idx, me.id, t)!;
  const roster = new Set(c.idx.batchStudents.get(m.batch_id || '') || []);
  const name = (id: string) => c.idx.members.get(id)?.name || 'Programme team';
  res.json({
    me: { name: me.name, roll_no: me.roll_no, branch: me.branch, batch: m.batch_name, trainer: m.trainer_name },
    programme: c.idx.programme ? { name: c.idx.programme.name, starts_on: c.idx.programme.starts_on, ends_on: c.idx.programme.ends_on } : null,
    readiness: { score: m.readiness, band: m.band, change_7d: m.change_7d, parts: m.parts, labels: PART_LABELS, ready_at: c.idx.thresholds.ready, on_track_at: c.idx.thresholds.on_track },
    advice: adviceFor(m, c.idx.thresholds),
    trend: studentTrend(c.idx, me.id, t, 45),
    attendance: {
      pct: m.attendance_pct, present: m.present, absent: m.absent, late: m.late, excused: m.excused, sessions: m.sessions,
      rows: (c.idx.att.get(me.id) || []).slice().reverse().map((a) => ({ date: a.date, status: a.status, topic: c.idx.sessions.get(a.session_id)?.topic || '', reason: [a.reason_code, a.reason_text].filter(Boolean).join(' - ') })),
    },
    tests: (c.idx.scores.get(me.id) || []).slice().reverse().map((s) => {
      const test = c.idx.tests.get(s.test_id)!;
      const raw = c.idx.snap.scores.find((x) => x.test_id === s.test_id && x.member_id === me.id);
      const peers = c.idx.snap.scores.filter((x) => x.test_id === s.test_id && roster.has(x.member_id));
      const avg = peers.length >= 5 ? Math.round(peers.reduce((n, x) => n + (x.attempted && x.marks != null ? (Number(x.marks) / test.max_marks) * 100 : 0), 0) / peers.length) : null;
      return { title: s.title, kind: s.kind, date: s.date, marks: s.attempted ? raw?.marks ?? null : null, max_marks: test.max_marks, pct: s.attempted ? Math.round(s.pct) : null, attempted: s.attempted, batch_avg: avg };
    }),
    upcoming: c.idx.snap.tests.filter((x) => x.date >= t && (x.batch_id === null || x.batch_id === m.batch_id)).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 5)
      .map((x) => ({ title: x.title, kind: x.kind, date: x.date })),
    remarks: (c.idx.notes.get(me.id) || []).filter((x) => x.visible_to_student).map((x) => ({ date: x.created_at, by: name(x.author_id), kind: x.kind, text: x.text })),
    calls: (c.idx.calls.get(me.id) || []).filter((x) => x.visible_to_student && x.status === 'done').map((x) => ({
      date: x.started_at, by: name(x.caller_id), spoke_to: x.spoke_to, outcome: x.outcome, reason: x.reason_code, notes: x.notes,
    })),
  });
}));

// ---------------------------------------------------------------------------
// Programme settings + audit (heads)
// ---------------------------------------------------------------------------

trackRouter.put('/programme', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  const p = c.idx.programme;
  if (!p) throw fail(400, 'This organisation has no programme yet.');
  const fields: Record<string, any> = {};
  if (req.body?.weights !== undefined) {
    const v = validateWeights(req.body.weights);
    if (!v.ok) throw fail(400, v.error);
    fields.weights = v.weights;
  }
  if (req.body?.name !== undefined) {
    const nm = str(req.body.name, 120);
    if (!nm) throw fail(400, 'Give the programme a name.');
    fields.name = nm;
  }
  for (const k of ['starts_on', 'ends_on'] as const) {
    if (req.body?.[k] === undefined) continue;
    if (req.body[k] && !isDate(req.body[k])) throw fail(400, 'Choose a valid date.');
    fields[k] = req.body[k] || '';
  }
  if (req.body?.thresholds !== undefined) {
    const th = { ...thresholdsOf(p) } as Record<string, number>;
    for (const [k, v] of Object.entries(req.body.thresholds || {})) {
      if (!(k in th)) continue;
      const nv = Number(v);
      if (!Number.isFinite(nv) || nv < 0 || nv > 1000) throw fail(400, `Invalid value for ${k}.`);
      th[k] = nv;
    }
    if (th.on_track >= th.ready) throw fail(400, 'The On track mark must be below the Ready mark.');
    fields.thresholds = { ...th, no_class_days: noClassDays(c) };
  }
  await store.updateProgramme(c.orgId, p.id, fields);
  await store.audit(c.orgId, actor(req), 'programme.update', 'programme', p.id, { before: { weights: weightsOf(p), name: p.name }, after: fields });
  res.json({ ok: true });
}));

trackRouter.get('/audit', requireTrack(...HEADS), wrap(async (req, res) => {
  const c = await ctx(req);
  res.json({ audit: await store.listAudit(c.orgId, Number(req.query.limit) || 300) });
}));

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

const REPORTS = ['programme.pdf', 'students.csv', 'behind.csv', 'trainers.csv', 'attendance.csv', 'marks.csv', 'calls.csv', 'student.pdf', 'me.pdf'];

trackRouter.get('/reports/:name', requireTrack(), rateLimit(60), wrap(async (req, res) => {
  const name = String(req.params.name);
  if (!REPORTS.includes(name)) throw fail(404, 'Unknown report.');
  const c = await ctx(req);
  const t = today();
  const who = req.trk!.actor.name;
  const org = c.idx.snap.org;
  const stamp = t;
  const fileBase = (s: string) => `${(org.short_name || org.slug).replace(/[^A-Za-z0-9-]+/g, '-')}-${s}-${stamp}`;

  const sendCsv = (body: string, file: string) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${file}.csv"`);
    res.send(body);
  };
  const sendPdf = (bytes: Uint8Array, file: string) => {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${file}.pdf"`);
    res.send(Buffer.from(bytes));
  };

  if (name === 'me.pdf') {
    if (c.role !== 'student') throw fail(403, 'This report is for students.');
    const bytes = await studentPdf(c.idx, req.trk!.member!.id, t, { staffCopy: false, generatedBy: who });
    await store.audit(c.orgId, actor(req), 'report.download', 'report', name, {});
    return sendPdf(bytes!, fileBase('my-report'));
  }
  if (c.role === 'student') throw fail(403, 'You do not have access to this report.');

  // Scope: a batch, a trainer's batches (heads only), or everything the caller may see.
  let scope = scopeFor(c, req.query.batch);
  let scopeLabel = scope && scope.length === 1 ? `Batch ${c.idx.batches.get(scope[0])?.name || ''}` : c.role === 'trainer' ? 'My batches' : 'All batches';
  const trainerId = str(req.query.trainer, 60);
  if (trainerId) {
    if (!isHeadish(c.role)) throw fail(403, 'Only programme heads can download a trainer report.');
    const tm = c.idx.members.get(trainerId);
    if (!tm || tm.role !== 'trainer') throw fail(404, 'Trainer not found.');
    scope = [...c.idx.batchTrainer.entries()].filter(([, x]) => x === trainerId).map(([b]) => b);
    scopeLabel = `Trainer ${tm.name}`;
  }
  const batchList = scope ?? c.idx.snap.batches.filter((b) => b.status === 'active').map((b) => b.id);
  const from = isDate(req.query.from) ? String(req.query.from) : undefined;
  const to = isDate(req.query.to) ? String(req.query.to) : undefined;

  if (name === 'student.pdf') {
    const sid = str(req.query.id, 60);
    assertStudentInScope(c, sid);
    const bytes = await studentPdf(c.idx, sid, t, { staffCopy: true, generatedBy: who });
    await store.audit(c.orgId, actor(req), 'report.download', 'report', name, { student_id: sid });
    const s = c.idx.members.get(sid)!;
    return sendPdf(bytes!, fileBase(`student-${(s.roll_no || s.name).replace(/[^A-Za-z0-9-]+/g, '-')}`));
  }

  const ov = buildOverview(c.idx, t, batchList, { trendDays: Number(req.query.days) || 30, from, to });
  await store.audit(c.orgId, actor(req), 'report.download', 'report', name, { scope: scopeLabel, from, to });

  switch (name) {
    case 'programme.pdf': {
      const heading = trainerId ? 'Trainer report' : scope && scope.length === 1 ? 'Batch report' : 'Programme report';
      return sendPdf(await overviewPdf(c.idx, ov, { heading, scope: scopeLabel, generatedBy: who }), fileBase(heading.toLowerCase().replace(/ /g, '-')));
    }
    case 'students.csv': return sendCsv(studentsCsv(ov.students), fileBase('students'));
    case 'behind.csv': return sendCsv(studentsCsv(ov.behind), fileBase('students-behind'));
    case 'trainers.csv': return sendCsv(trainersCsv(ov), fileBase('trainers'));
    case 'attendance.csv': return sendCsv(attendanceCsv(c.idx, batchList), fileBase('attendance-register'));
    case 'marks.csv': return sendCsv(marksCsv(c.idx, batchList), fileBase('marks'));
    case 'calls.csv': return sendCsv(callsCsv(c.idx, new Set(studentsIn(c.idx, batchList))), fileBase('call-log'));
  }
  throw fail(404, 'Unknown report.');
}));

// ---------------------------------------------------------------------------
// TiEEdu super admin: organisations
// ---------------------------------------------------------------------------

trackRouter.get('/admin/orgs', requireTrack('super'), wrap(async (_req, res) => {
  res.json({ orgs: await store.listOrgs() });
}));

trackRouter.post('/admin/orgs', requireTrack('super'), wrap(async (req, res) => {
  const name = str(req.body?.name, 120);
  const slug = str(req.body?.slug, 40).toLowerCase();
  if (name.length < 2) throw fail(400, 'Enter the organisation name.');
  if (!/^[a-z0-9][a-z0-9-]{1,38}$/.test(slug)) throw fail(400, 'Short code: 2-40 lowercase letters, numbers or dashes.');
  if (await store.getOrgBySlug(slug)) throw fail(409, 'This short code is taken.');
  const type = ['college', 'company', 'training_institute', 'aiq'].includes(req.body?.type) ? req.body.type : 'college';
  const color = /^#[0-9a-fA-F]{6}$/.test(req.body?.theme_color || '') ? req.body.theme_color : '#1F6F5C';
  const logo = str(req.body?.logo_url, 500);
  if (logo && !/^https:\/\//.test(logo) && !logo.startsWith('/')) throw fail(400, 'Logo must be an https:// link.');
  const labels = type === 'company' ? { student: 'Trainee', trainer: 'Mentor', head: 'L&D Head' }
    : type === 'aiq' ? { student: 'Volunteer', trainer: 'Caller', head: 'Campaign Head' }
      : { student: 'Student', trainer: 'Trainer', head: 'Programme Head' };
  const programme = str(req.body?.programme_name, 120) || 'Placement Preparation Programme';
  const r = await store.createOrg({
    slug, name, short_name: str(req.body?.short_name, 40) || name, type, logo_url: logo, theme_color: color, labels,
    programme_name: programme, starts_on: isDate(req.body?.starts_on) ? req.body.starts_on : '', ends_on: isDate(req.body?.ends_on) ? req.body.ends_on : '',
  });
  await store.audit(r.org_id, actor(req), 'org.create', 'org', r.org_id, { slug, name });
  res.status(201).json(r);
}));

trackRouter.put('/admin/orgs/:id', requireTrack('super'), wrap(async (req, res) => {
  const org = await store.getOrg(req.params.id);
  if (!org) throw fail(404, 'Organisation not found.');
  const fields: Record<string, any> = {};
  if (req.body?.name !== undefined) fields.name = str(req.body.name, 120);
  if (req.body?.short_name !== undefined) fields.short_name = str(req.body.short_name, 40);
  if (req.body?.logo_url !== undefined) {
    const logo = str(req.body.logo_url, 500);
    if (logo && !/^https:\/\//.test(logo) && !logo.startsWith('/')) throw fail(400, 'Logo must be an https:// link.');
    fields.logo_url = logo;
  }
  if (req.body?.theme_color !== undefined) {
    if (!/^#[0-9a-fA-F]{6}$/.test(req.body.theme_color)) throw fail(400, 'Colour must look like #1F6F5C.');
    fields.theme_color = req.body.theme_color;
  }
  if (req.body?.status !== undefined) {
    if (!['active', 'paused'].includes(req.body.status)) throw fail(400, 'Status must be active or paused.');
    fields.status = req.body.status;
  }
  await store.updateOrg(org.id, fields);
  await store.audit(org.id, actor(req), 'org.update', 'org', org.id, fields);
  res.json({ ok: true });
}));
