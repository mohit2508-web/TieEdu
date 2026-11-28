import crypto from 'crypto';
import { tqReady as tq } from './db';
import type {
  Assign, Attendance, Batch, Call, Member, Note, Org, Programme, Score, Session, Snapshot, Test,
} from './engine';

/**
 * Campus Track — data access. Every function takes the organisation id as a
 * required argument and every WHERE clause includes it; the org id always comes
 * from the signed-in membership (middleware/trackAuth.ts), never from the
 * client. Table and column names below are code constants, never user input.
 */

export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
export const nowIso = () => new Date().toISOString();

const isJson = (v: unknown) => v !== null && typeof v === 'object' && !(v instanceof Date);

async function insert(table: string, row: Record<string, unknown>): Promise<void> {
  const cols = Object.keys(row);
  const params = cols.map((c) => (isJson(row[c]) ? JSON.stringify(row[c]) : row[c]));
  const marks = cols.map((c, i) => (isJson(row[c]) ? `$${i + 1}::jsonb` : `$${i + 1}`));
  await tq(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${marks.join(', ')})`, params);
}

async function upsertMany(table: string, rows: Record<string, unknown>[], conflict: string[], update: string[]): Promise<void> {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const params: unknown[] = [];
    const tuples = chunk.map((r) => `(${cols.map((c) => { params.push(r[c]); return `$${params.length}`; }).join(', ')})`);
    await tq(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES ${tuples.join(', ')}
       ON CONFLICT (${conflict.join(', ')}) DO UPDATE SET ${update.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}`,
      params,
    );
  }
}

async function patch(table: string, orgId: string, id: string, fields: Record<string, unknown>): Promise<void> {
  const cols = Object.keys(fields);
  if (!cols.length) return;
  const params = cols.map((c) => (isJson(fields[c]) ? JSON.stringify(fields[c]) : fields[c]));
  const sets = cols.map((c, i) => `${c} = $${i + 1}${isJson(fields[c]) ? '::jsonb' : ''}`);
  params.push(orgId, id);
  const orgCol = table === 'trk_org' ? 'id' : 'org_id';
  await tq(`UPDATE ${table} SET ${sets.join(', ')} WHERE ${orgCol} = $${params.length - 1} AND id = $${params.length}`, params);
}

// ---------------------------------------------------------------------------
// Snapshot cache — one organisation's rows, reloaded after any write.
// ---------------------------------------------------------------------------

const CACHE_MS = 15_000;
const cache = new Map<string, { at: number; snap: Promise<Snapshot> }>();

export function invalidate(orgId: string): void {
  cache.delete(orgId);
}

export function loadSnapshot(orgId: string): Promise<Snapshot> {
  const hit = cache.get(orgId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.snap;
  const snap = readSnapshot(orgId);
  cache.set(orgId, { at: Date.now(), snap });
  snap.catch(() => cache.delete(orgId));
  return snap;
}

async function readSnapshot(orgId: string): Promise<Snapshot> {
  const q = (sql: string) => tq(sql, [orgId]).then((r) => r.rows);
  const [orgRows, programmes, members, batches, trainers, students, sessions, attendance, tests, scores, calls, notes] = await Promise.all([
    q('SELECT * FROM trk_org WHERE id = $1'),
    q('SELECT * FROM trk_programme WHERE org_id = $1 ORDER BY created_at'),
    q('SELECT * FROM trk_member WHERE org_id = $1'),
    q('SELECT * FROM trk_batch WHERE org_id = $1'),
    q('SELECT * FROM trk_batch_trainer WHERE org_id = $1'),
    q('SELECT * FROM trk_batch_student WHERE org_id = $1'),
    q('SELECT * FROM trk_session WHERE org_id = $1'),
    q('SELECT * FROM trk_attendance WHERE org_id = $1'),
    q('SELECT * FROM trk_test WHERE org_id = $1'),
    q('SELECT * FROM trk_score WHERE org_id = $1'),
    q('SELECT * FROM trk_call WHERE org_id = $1'),
    q('SELECT * FROM trk_note WHERE org_id = $1'),
  ]);
  if (!orgRows[0]) throw Object.assign(new Error('Organisation not found'), { status: 404 });
  const num = (v: any) => (v == null ? null : Number(v));
  return {
    org: orgRows[0] as Org,
    programmes: programmes as Programme[],
    members: members as Member[],
    batches: batches as Batch[],
    trainers: trainers as Assign[],
    students: students as Assign[],
    sessions: sessions as Session[],
    attendance: attendance.map((a: any) => ({ ...a, attentiveness: num(a.attentiveness) })) as Attendance[],
    tests: tests.map((t: any) => ({ ...t, max_marks: Number(t.max_marks), pass_pct: Number(t.pass_pct) })) as Test[],
    scores: scores.map((s: any) => ({ ...s, marks: num(s.marks), attentiveness: num(s.attentiveness), attempted: !!s.attempted })) as Score[],
    calls: calls.map((c: any) => ({ ...c, duration_min: num(c.duration_min), visible_to_student: !!c.visible_to_student })) as Call[],
    notes: notes.map((n: any) => ({ ...n, visible_to_student: !!n.visible_to_student })) as Note[],
  };
}

// ---------------------------------------------------------------------------
// Organisations, programmes, members
// ---------------------------------------------------------------------------

export async function membershipsForUser(userId: string): Promise<Member[]> {
  const r = await tq(`SELECT * FROM trk_member WHERE user_id = $1 AND status = 'active' ORDER BY created_at`, [userId]);
  return r.rows as Member[];
}

export async function getOrg(orgId: string): Promise<Org | null> {
  const r = await tq('SELECT * FROM trk_org WHERE id = $1', [orgId]);
  return (r.rows[0] as Org) || null;
}

export async function getOrgBySlug(slug: string): Promise<Org | null> {
  const r = await tq('SELECT * FROM trk_org WHERE slug = $1', [slug]);
  return (r.rows[0] as Org) || null;
}

export async function listOrgs(): Promise<(Org & { members: number })[]> {
  const r = await tq(`SELECT o.*, (SELECT COUNT(*) FROM trk_member m WHERE m.org_id = o.id) AS members FROM trk_org o ORDER BY o.created_at`);
  return r.rows.map((o: any) => ({ ...o, members: Number(o.members) }));
}

export async function createOrg(input: {
  slug: string; name: string; short_name: string; type: string; logo_url: string; theme_color: string; labels: Record<string, string>;
  programme_name: string; starts_on: string; ends_on: string;
}): Promise<{ org_id: string; programme_id: string }> {
  const org_id = newId('org');
  const programme_id = newId('prg');
  const at = nowIso();
  await insert('trk_org', {
    id: org_id, slug: input.slug, name: input.name, short_name: input.short_name, type: input.type,
    logo_url: input.logo_url, theme_color: input.theme_color, labels: input.labels, status: 'active', created_at: at,
  });
  await insert('trk_programme', {
    id: programme_id, org_id, name: input.programme_name, starts_on: input.starts_on, ends_on: input.ends_on,
    weights: {}, thresholds: {}, status: 'active', created_at: at,
  });
  return { org_id, programme_id };
}

export async function updateOrg(orgId: string, fields: Partial<Pick<Org, 'name' | 'short_name' | 'logo_url' | 'theme_color' | 'labels' | 'status'>>) {
  await patch('trk_org', orgId, orgId, fields as any);
  invalidate(orgId);
}

export async function updateProgramme(orgId: string, programmeId: string, fields: Partial<Pick<Programme, 'name' | 'starts_on' | 'ends_on' | 'weights' | 'thresholds'>>) {
  await patch('trk_programme', orgId, programmeId, fields as any);
  invalidate(orgId);
}

export type MemberInput = Omit<Member, 'id' | 'org_id' | 'created_at' | 'invite_sent_at' | 'activated_at' | 'status'> & { status?: string };

export async function insertMember(orgId: string, m: MemberInput): Promise<string> {
  const id = newId('mem');
  await insert('trk_member', {
    id, org_id: orgId, user_id: m.user_id, role: m.role, name: m.name, email: m.email, phone: m.phone,
    roll_no: m.roll_no, branch: m.branch, section: m.section, year: m.year,
    parent1_name: m.parent1_name, parent1_relation: m.parent1_relation, parent1_phone: m.parent1_phone,
    parent2_name: m.parent2_name, parent2_relation: m.parent2_relation, parent2_phone: m.parent2_phone,
    status: m.status || 'active', invite_sent_at: null, activated_at: null, created_at: nowIso(),
  });
  invalidate(orgId);
  return id;
}

export async function updateMember(orgId: string, id: string, fields: Partial<Member>) {
  const allowed = ['name', 'phone', 'roll_no', 'branch', 'section', 'year', 'parent1_name', 'parent1_relation', 'parent1_phone',
    'parent2_name', 'parent2_relation', 'parent2_phone', 'status', 'role', 'invite_sent_at', 'activated_at'];
  const clean: Record<string, unknown> = {};
  for (const k of allowed) if (k in fields) clean[k] = (fields as any)[k];
  await patch('trk_member', orgId, id, clean);
  invalidate(orgId);
}

export async function markActivated(userId: string): Promise<void> {
  await tq(`UPDATE trk_member SET activated_at = $1 WHERE user_id = $2 AND activated_at IS NULL`, [nowIso(), userId]);
  for (const k of cache.keys()) cache.delete(k);
}

// ---------------------------------------------------------------------------
// Batches and assignments (history kept: rows are closed, never deleted)
// ---------------------------------------------------------------------------

export async function insertBatch(orgId: string, programmeId: string, name: string): Promise<string> {
  const id = newId('bat');
  await insert('trk_batch', { id, org_id: orgId, programme_id: programmeId, name, status: 'active', created_at: nowIso() });
  invalidate(orgId);
  return id;
}

export async function updateBatch(orgId: string, id: string, fields: { name?: string; status?: string }) {
  await patch('trk_batch', orgId, id, fields);
  invalidate(orgId);
}

export async function assignTrainer(orgId: string, batchId: string, memberId: string | null): Promise<void> {
  const at = nowIso();
  await tq(`UPDATE trk_batch_trainer SET to_at = $1 WHERE org_id = $2 AND batch_id = $3 AND to_at IS NULL`, [at, orgId, batchId]);
  if (memberId) await insert('trk_batch_trainer', { id: newId('bt'), org_id: orgId, batch_id: batchId, member_id: memberId, from_at: at, to_at: null });
  invalidate(orgId);
}

export async function placeStudent(orgId: string, memberId: string, batchId: string | null): Promise<void> {
  const at = nowIso();
  await tq(`UPDATE trk_batch_student SET to_at = $1 WHERE org_id = $2 AND member_id = $3 AND to_at IS NULL`, [at, orgId, memberId]);
  if (batchId) await insert('trk_batch_student', { id: newId('bs'), org_id: orgId, batch_id: batchId, member_id: memberId, from_at: at, to_at: null });
  invalidate(orgId);
}

// ---------------------------------------------------------------------------
// Sessions and attendance
// ---------------------------------------------------------------------------

export async function insertSession(orgId: string, s: { batch_id: string; date: string; topic: string; created_by: string }): Promise<string> {
  const id = newId('ses');
  await insert('trk_session', { id, org_id: orgId, ...s, created_at: nowIso() });
  invalidate(orgId);
  return id;
}

export async function updateSession(orgId: string, id: string, fields: { date?: string; topic?: string }) {
  await patch('trk_session', orgId, id, fields);
  invalidate(orgId);
}

export async function deleteSession(orgId: string, id: string): Promise<void> {
  await tq('DELETE FROM trk_attendance WHERE org_id = $1 AND session_id = $2', [orgId, id]);
  await tq('DELETE FROM trk_session WHERE org_id = $1 AND id = $2', [orgId, id]);
  invalidate(orgId);
}

export async function saveAttendance(orgId: string, sessionId: string, rows: Omit<Attendance, 'org_id' | 'session_id'>[]): Promise<void> {
  await upsertMany(
    'trk_attendance',
    rows.map((r) => ({ org_id: orgId, session_id: sessionId, ...r })),
    ['session_id', 'member_id'],
    ['status', 'attentiveness', 'reason_code', 'reason_text', 'marked_by', 'marked_at'],
  );
  invalidate(orgId);
}

// ---------------------------------------------------------------------------
// Tests and scores
// ---------------------------------------------------------------------------

export async function insertTest(orgId: string, t: Omit<Test, 'id' | 'org_id' | 'created_at'>): Promise<string> {
  const id = newId('tst');
  await insert('trk_test', { id, org_id: orgId, ...t, created_at: nowIso() });
  invalidate(orgId);
  return id;
}

export async function updateTest(orgId: string, id: string, fields: Partial<Pick<Test, 'title' | 'company_tag' | 'date' | 'max_marks' | 'pass_pct' | 'kind'>>) {
  await patch('trk_test', orgId, id, fields as any);
  invalidate(orgId);
}

export async function deleteTest(orgId: string, id: string): Promise<void> {
  await tq('DELETE FROM trk_score WHERE org_id = $1 AND test_id = $2', [orgId, id]);
  await tq('DELETE FROM trk_test WHERE org_id = $1 AND id = $2', [orgId, id]);
  invalidate(orgId);
}

export async function saveScores(orgId: string, testId: string, rows: Omit<Score, 'org_id' | 'test_id'>[]): Promise<void> {
  await upsertMany(
    'trk_score',
    rows.map((r) => ({ org_id: orgId, test_id: testId, ...r })),
    ['test_id', 'member_id'],
    ['marks', 'attempted', 'attentiveness', 'entered_by', 'entered_at'],
  );
  invalidate(orgId);
}

export async function deleteScores(orgId: string, testId: string, memberIds: string[]): Promise<void> {
  for (const m of memberIds) await tq('DELETE FROM trk_score WHERE org_id = $1 AND test_id = $2 AND member_id = $3', [orgId, testId, m]);
  invalidate(orgId);
}

// ---------------------------------------------------------------------------
// Calls and notes
// ---------------------------------------------------------------------------

export async function insertCall(orgId: string, c: Pick<Call, 'student_id' | 'caller_id' | 'spoke_to'>): Promise<Call> {
  const at = nowIso();
  const row: Call = {
    id: newId('cal'), org_id: orgId, ...c, started_at: at, duration_min: null, outcome: '', reason_code: '', notes: '',
    follow_up_on: null, follow_up_done_at: null, visible_to_student: true, status: 'pending_notes', updated_at: at,
  };
  await insert('trk_call', row as any);
  invalidate(orgId);
  return row;
}

export async function updateCall(orgId: string, id: string, fields: Partial<Call>) {
  const allowed = ['duration_min', 'outcome', 'reason_code', 'notes', 'follow_up_on', 'follow_up_done_at', 'visible_to_student', 'status', 'spoke_to'];
  const clean: Record<string, unknown> = { updated_at: nowIso() };
  for (const k of allowed) if (k in fields) clean[k] = (fields as any)[k];
  await patch('trk_call', orgId, id, clean);
  invalidate(orgId);
}

export async function insertNote(orgId: string, n: Omit<Note, 'id' | 'org_id' | 'created_at'>): Promise<string> {
  const id = newId('not');
  await insert('trk_note', { id, org_id: orgId, ...n, created_at: nowIso() });
  invalidate(orgId);
  return id;
}

export async function deleteNote(orgId: string, id: string): Promise<void> {
  await tq('DELETE FROM trk_note WHERE org_id = $1 AND id = $2', [orgId, id]);
  invalidate(orgId);
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------

export async function audit(orgId: string, actor: { user_id: string; name: string }, action: string, entity: string, entityId: string, detail: Record<string, unknown> = {}): Promise<void> {
  try {
    await insert('trk_audit', {
      id: newId('aud'), org_id: orgId, actor_user: actor.user_id, actor_name: actor.name, action, entity, entity_id: entityId, detail, at: nowIso(),
    });
  } catch (err: any) {
    console.error('[Track] audit write failed:', err?.message);
  }
}

export async function listAudit(orgId: string, limit = 300): Promise<any[]> {
  const r = await tq(`SELECT * FROM trk_audit WHERE org_id = $1 ORDER BY at DESC LIMIT ${Math.max(1, Math.min(1000, Math.floor(limit)))}`, [orgId]);
  return r.rows;
}
