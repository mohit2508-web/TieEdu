import type { Db, Queryable } from '../db/db';
import { canonicalJson, newId, sha256 } from '../lib/crypto';
import { checkerProblem } from '../auth/rules';
import {
  BANK_MULTIPLE,
  DIFFICULTIES,
  EMPTY_BLUEPRINT,
  blueprintTotals,
  coverage,
  previewDraws,
  validateBlueprint,
  type BlueprintSpec,
  type PoolItem,
} from '../content/rules';
import { TIEEDU_ORG, canUseOrgContent, parseTopics, type Topic } from './content';
import { HOUR, audit, bad, closeTasksFor, conflict, forbidden, notFound, openTask, requirePerm, str, type StaffCtx } from './context';

/**
 * Assessments: a blueprint over approved questions, published only after a
 * second person checks it (TIEEDU_EXAM_PORTAL_PLAN.md §4.4, §5).
 *
 * Publishing freezes a VERSION: the blueprint plus the exact question
 * versions in its pool. Drives (E3) and the runner (E2) use a version, so
 * edits after publishing never change a paper someone has taken.
 */

interface AssessmentRow {
  assessment_id: string;
  org_id: string;
  title: string;
  description: string;
  spec: BlueprintSpec | string;
  status: 'draft' | 'pending_publish' | 'archived';
  latest_version: number | null;
  publish_requested_by: string | null;
  publish_requested_at: Date | null;
  publish_note: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

const parseSpec = (s: BlueprintSpec | string): BlueprintSpec => (typeof s === 'string' ? JSON.parse(s) : s);

async function loadAssessment(q: Queryable, ctx: StaffCtx, id: string, lock = false): Promise<AssessmentRow & { spec: BlueprintSpec }> {
  const a = (await q.query<AssessmentRow>(`SELECT * FROM ex_assessment WHERE assessment_id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
  if (!a) throw notFound('Assessment not found.');
  if (!(await canUseOrgContent(q, ctx, a.org_id))) throw forbidden("This organisation's assessments are confidential. Ask for question-bank access first.");
  return { ...a, spec: parseSpec(a.spec) };
}

/** Banks a blueprint of this org may draw from: its own active banks + TiEEdu library banks. */
async function usableBanks(q: Queryable, orgId: string) {
  const rows = (
    await q.query<{ bank_id: string; org_id: string; name: string; topics: Topic[] | string; is_library: boolean }>(
      `SELECT bank_id, org_id, name, topics, is_library FROM ex_bank WHERE status = 'active' AND (org_id = $1 OR (org_id = $2 AND is_library = TRUE)) ORDER BY is_library, name`,
      [orgId, TIEEDU_ORG]
    )
  ).rows;
  return rows.map((b) => ({ ...b, topics: parseTopics(b.topics) }));
}

/** Approved, not retired, at their approved version, from the given banks. */
async function loadPool(q: Queryable, bankIds: string[]): Promise<PoolItem[]> {
  if (!bankIds.length) return [];
  const rows = (
    await q.query<{ item_id: string; version: number; bank_id: string; topic: string; difficulty: PoolItem['difficulty']; kind: PoolItem['kind']; passage_id: string | null; p_value: string | null }>(
      `SELECT i.item_id, v.version, i.bank_id, v.topic, v.difficulty, v.kind, v.passage_id, st.p_value
       FROM ex_item i
       JOIN ex_item_version v ON v.item_id = i.item_id AND v.version = i.approved_version
       LEFT JOIN ex_item_stat st ON st.item_id = i.item_id AND st.version = v.version AND st.n >= 30
       WHERE i.bank_id = ANY($1) AND i.status <> 'retired' AND i.approved_version IS NOT NULL`,
      [bankIds]
    )
  ).rows;
  return rows.map((r) => ({ ...r, version: Number(r.version), p_value: r.p_value === null ? null : Number(r.p_value) }));
}

/** Everything a publish decision needs, computed fresh. */
async function evaluate(q: Queryable, orgId: string, spec: BlueprintSpec) {
  const banks = await usableBanks(q, orgId);
  const bankMap = new Map(banks.map((b) => [b.bank_id, { topics: b.topics.map((t) => t.key) }]));
  const errors = validateBlueprint(spec, bankMap);
  const used = [...new Set(spec.sections.flatMap((s) => s.slots.map((sl) => sl.bank_id)))].filter((id) => bankMap.has(id));
  const pool = await loadPool(q, used);
  const cov = errors.length ? [] : coverage(spec, pool);
  const preview = errors.length || cov.some((c) => !c.ok) ? null : previewDraws(spec, pool, spec.variety === 'fixed' ? 1 : 20);
  const blockers = [...errors];
  const short = cov.filter((c) => !c.ok);
  if (short.length) {
    blockers.push(
      `Not enough approved questions: ${short.map((c) => `${c.section} / ${c.topic} (${c.difficulty}) has ${c.eligible}, needs ${c.needed}`).join('; ')}. ` +
        (spec.variety === 'randomised' ? `Randomised papers need ${BANK_MULTIPLE.randomised}× the questions they draw.` : '')
    );
  }
  const warnings: string[] = [];
  if (preview && spec.variety === 'randomised' && !preview.within_3pct) warnings.push(`Papers differ in difficulty by up to ${Math.round(preview.max_deviation * 100)}% (target 3%). Add more questions at the thin levels.`);
  if (preview && preview.overlap > 0.6) warnings.push(`Two candidates share about ${Math.round(preview.overlap * 100)}% of their questions. More questions in the pool lowers the copying risk.`);
  if (spec.variety === 'fixed') warnings.push('Fixed paper: every candidate gets the same questions (order shuffled). A leak helps everyone after it; prefer randomised for hiring.');
  return { errors: blockers, warnings, coverage: cov, preview, totals: blueprintTotals(spec), banks, pool };
}

// ---------------------------------------------------------------------------

export async function listAssessments(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.assessment.view');
  const rows = (
    await db.query<AssessmentRow & { org_name: string }>(`SELECT a.*, o.name AS org_name FROM ex_assessment a JOIN ex_org o ON o.org_id = a.org_id ORDER BY a.updated_at DESC`)
  ).rows;
  const allowed = new Map<string, boolean>();
  const out = [];
  for (const a of rows) {
    if (!allowed.has(a.org_id)) allowed.set(a.org_id, await canUseOrgContent(db, ctx, a.org_id));
    if (!allowed.get(a.org_id)) continue;
    const spec = parseSpec(a.spec);
    out.push({ ...a, spec: undefined, totals: blueprintTotals(spec), sections: spec.sections.length });
  }
  return out;
}

export async function createAssessment(db: Db, ctx: StaffCtx, input: { orgId?: unknown; title?: unknown; description?: unknown }) {
  requirePerm(ctx, 'ex.assessment.write');
  const orgId = ctx.orgScope ?? (str(input.orgId) || TIEEDU_ORG);
  const title = str(input.title, 160);
  if (title.length < 3) throw bad('Give the assessment a title.');
  return db.tx(async (q) => {
    const org = (await q.query<{ status: string }>('SELECT status FROM ex_org WHERE org_id = $1', [orgId])).rows[0];
    if (!org) throw notFound('Organisation not found.');
    if (org.status !== 'verified') throw bad('Assessments can only be built for a verified organisation.');
    if (!(await canUseOrgContent(q, ctx, orgId))) throw forbidden('Ask for question-bank access to this organisation first.');
    const id = newId();
    await q.query(
      `INSERT INTO ex_assessment (assessment_id, org_id, title, description, spec, created_by, updated_by, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$6,$7,$7)`,
      [id, orgId, title, str(input.description, 2000), JSON.stringify(EMPTY_BLUEPRINT), ctx.staffId, ctx.now]
    );
    await audit(q, ctx, { action: 'assessment.created', target_type: 'assessment', target_id: id, detail: { org_id: orgId, title } });
    return { assessmentId: id };
  });
}

function cleanSpec(raw: any): BlueprintSpec {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    variety: s.variety === 'fixed' ? 'fixed' : 'randomised',
    shuffle_options: s.shuffle_options !== false,
    partial_multi: s.partial_multi === true,
    timed_sections: s.timed_sections === true,
    sections: (Array.isArray(s.sections) ? s.sections : []).slice(0, 12).map((x: any, i: number) => ({
      key: str(x?.key, 20) || `s${i + 1}`,
      title: str(x?.title, 120),
      minutes: Math.round(Number(x?.minutes) || 0),
      marks: { correct: Number(x?.marks?.correct ?? 1), wrong: Number(x?.marks?.wrong ?? 0) },
      passage: x?.passage === true,
      slots: (Array.isArray(x?.slots) ? x.slots : []).slice(0, 60).map((sl: any) => ({
        bank_id: str(sl?.bank_id),
        topic: str(sl?.topic, 40),
        difficulty: (DIFFICULTIES as readonly string[]).includes(sl?.difficulty) ? sl.difficulty : 'medium',
        count: Math.round(Number(sl?.count) || 0),
      })),
    })),
  };
}

export async function getAssessment(db: Db, ctx: StaffCtx, id: string) {
  requirePerm(ctx, 'ex.assessment.view');
  const a = await loadAssessment(db, ctx, id);
  const ev = await evaluate(db, a.org_id, a.spec);
  const versions = (
    await db.query(
      `SELECT v.version, v.spec_hash, v.created_at, v.checks, r.name AS requested_by_name, p.name AS approved_by_name, jsonb_array_length(v.pool) AS pool_size
       FROM ex_assessment_version v LEFT JOIN ex_person r ON r.person_id = v.requested_by LEFT JOIN ex_person p ON p.person_id = v.approved_by
       WHERE v.assessment_id = $1 ORDER BY v.version DESC`,
      [id]
    )
  ).rows;
  const latest = versions[0] as { spec_hash?: string } | undefined;
  return {
    assessment: a,
    banks: ev.banks,
    checks: { errors: ev.errors, warnings: ev.warnings, coverage: ev.coverage, preview: ev.preview ? { ...ev.preview, draws: ev.preview.draws.slice(0, 5) } : null, totals: ev.totals },
    versions,
    changedSincePublish: latest ? latest.spec_hash !== sha256(canonicalJson(a.spec)) : null,
  };
}

export async function updateAssessment(db: Db, ctx: StaffCtx, id: string, input: { title?: unknown; description?: unknown; spec?: unknown }) {
  requirePerm(ctx, 'ex.assessment.write');
  return db.tx(async (q) => {
    const a = await loadAssessment(q, ctx, id, true);
    if (a.status === 'pending_publish') throw conflict('Publishing has been requested. Withdraw the request to edit.');
    if (a.status === 'archived') throw conflict('This assessment is archived.');
    const title = input.title === undefined ? a.title : str(input.title, 160);
    if (title.length < 3) throw bad('Give the assessment a title.');
    const spec = input.spec === undefined ? a.spec : cleanSpec(input.spec);
    await q.query('UPDATE ex_assessment SET title = $1, description = $2, spec = $3, updated_by = $4, updated_at = $5 WHERE assessment_id = $6', [
      title, input.description === undefined ? a.description : str(input.description, 2000), JSON.stringify(spec), ctx.staffId, ctx.now, id,
    ]);
    await audit(q, ctx, { action: 'assessment.saved', target_type: 'assessment', target_id: id, detail: { title, spec_hash: sha256(canonicalJson(spec)), totals: blueprintTotals(spec) } });
    return { ok: true };
  });
}

/** Maker: asks for publishing. Blocked while any check fails. */
export async function requestPublish(db: Db, ctx: StaffCtx, id: string, input: { note?: unknown }) {
  requirePerm(ctx, 'ex.assessment.write');
  return db.tx(async (q) => {
    const a = await loadAssessment(q, ctx, id, true);
    if (a.status !== 'draft') throw conflict('Only a draft can be sent for publishing.');
    const ev = await evaluate(q, a.org_id, a.spec);
    if (ev.errors.length) throw bad(`Fix these first: ${ev.errors.join(' ')}`);
    await q.query(`UPDATE ex_assessment SET status = 'pending_publish', publish_requested_by = $1, publish_requested_at = $2, publish_note = $3, updated_at = $2 WHERE assessment_id = $4`, [
      ctx.staffId, ctx.now, str(input.note, 1000) || null, id,
    ]);
    await openTask(q, { kind: 'publish_assessment', title: `Check and publish "${a.title}"`, ref_type: 'assessment', ref_id: id, assignee_role: 'ops_manager', dueInMs: 48 * HOUR }, ctx.now);
    await audit(q, ctx, { action: 'assessment.publish_requested', target_type: 'assessment', target_id: id, detail: { spec_hash: sha256(canonicalJson(a.spec)), pool: ev.pool.length } });
    return { status: 'pending_publish' };
  });
}

export async function withdrawPublish(db: Db, ctx: StaffCtx, id: string) {
  requirePerm(ctx, 'ex.assessment.write');
  return db.tx(async (q) => {
    const a = await loadAssessment(q, ctx, id, true);
    if (a.status !== 'pending_publish') throw conflict('There is no publish request to withdraw.');
    await q.query(`UPDATE ex_assessment SET status = 'draft', publish_requested_by = NULL, publish_requested_at = NULL, updated_at = $1 WHERE assessment_id = $2`, [ctx.now, id]);
    await closeTasksFor(q, 'assessment', id, 'publish_assessment', ctx.staffId, ctx.now);
    await audit(q, ctx, { action: 'assessment.publish_withdrawn', target_type: 'assessment', target_id: id });
    return { status: 'draft' };
  });
}

/**
 * Checker: a different person from the requester AND from whoever last
 * changed the blueprint. Approving freezes a new version with its pool.
 */
export async function decidePublish(db: Db, ctx: StaffCtx, id: string, approve: boolean, input: { note?: unknown }) {
  requirePerm(ctx, 'ex.assessment.publish');
  const note = str(input.note, 1000);
  if (!approve && note.length < 5) throw bad('Say what must change before it can be published.');
  return db.tx(async (q) => {
    const a = await loadAssessment(q, ctx, id, true);
    if (a.status !== 'pending_publish') throw conflict('This assessment is not waiting to be published.');
    const problem = checkerProblem(a.publish_requested_by, ctx.staffId, [a.updated_by]);
    if (problem) throw forbidden(problem.includes('yourself') ? 'You changed this blueprint, so a different person must publish it.' : problem);
    if (!approve) {
      await q.query(`UPDATE ex_assessment SET status = 'draft', publish_note = $1, updated_at = $2 WHERE assessment_id = $3`, [note, ctx.now, id]);
      await closeTasksFor(q, 'assessment', id, 'publish_assessment', ctx.staffId, ctx.now);
      await audit(q, ctx, { action: 'assessment.publish_rejected', target_type: 'assessment', target_id: id, detail: { note } });
      return { status: 'draft' };
    }
    const ev = await evaluate(q, a.org_id, a.spec);
    if (ev.errors.length) throw bad(`It can no longer be published: ${ev.errors.join(' ')}`);
    const version = (a.latest_version || 0) + 1;
    const specHash = sha256(canonicalJson(a.spec));
    // The pool is limited to what the blueprint can actually draw.
    const pool = ev.pool
      .filter((p) => a.spec.sections.some((s) => s.slots.some((sl) => sl.bank_id === p.bank_id && sl.topic === p.topic && sl.difficulty === p.difficulty)))
      .map((p) => ({ item_id: p.item_id, version: p.version, bank_id: p.bank_id, topic: p.topic, difficulty: p.difficulty, kind: p.kind, passage_id: p.passage_id }));
    await q.query(
      `INSERT INTO ex_assessment_version (assessment_id, version, spec, pool, checks, spec_hash, requested_by, approved_by, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, version, JSON.stringify(a.spec), JSON.stringify(pool), JSON.stringify({ warnings: ev.warnings, totals: ev.totals, preview: ev.preview && { average: ev.preview.average, max_deviation: ev.preview.max_deviation, overlap: ev.preview.overlap } }), specHash, a.publish_requested_by, ctx.staffId, ctx.now]
    );
    await q.query(`UPDATE ex_assessment SET status = 'draft', latest_version = $1, publish_requested_by = NULL, publish_requested_at = NULL, publish_note = $2, updated_at = $3 WHERE assessment_id = $4`, [version, note || null, ctx.now, id]);
    await closeTasksFor(q, 'assessment', id, 'publish_assessment', ctx.staffId, ctx.now);
    await audit(q, ctx, { action: 'assessment.published', target_type: 'assessment', target_id: id, detail: { version, spec_hash: specHash, pool: pool.length, maker: a.publish_requested_by } });
    return { status: 'published', version };
  });
}

/** A published version as E2/E3 will read it. */
export async function getPublishedVersion(q: Queryable, assessmentId: string, version: number) {
  const v = (await q.query<{ spec: BlueprintSpec | string; pool: PoolItem[] | string; spec_hash: string }>('SELECT spec, pool, spec_hash FROM ex_assessment_version WHERE assessment_id = $1 AND version = $2', [assessmentId, version])).rows[0];
  if (!v) return null;
  return { spec: parseSpec(v.spec), pool: (typeof v.pool === 'string' ? JSON.parse(v.pool) : v.pool) as Omit<PoolItem, 'p_value'>[], spec_hash: v.spec_hash };
}
