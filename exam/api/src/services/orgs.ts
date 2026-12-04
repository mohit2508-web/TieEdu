import type { Db, Queryable } from '../db/db';
import { ORG_MEMBER_ROLES, ORG_TYPES, type OrgMemberRole, type OrgType } from '../auth/permissions';
import {
  canMoveOrg,
  checkerProblem,
  isEmail,
  normaliseDomain,
  normaliseEmail,
  slugify,
  verificationProblems,
  type OrgKyc,
  type OrgStatus,
} from '../auth/rules';
import { newId } from '../lib/crypto';
import { HOUR, audit, bad, closeTasksFor, conflict, forbidden, notFound, openTask, requirePerm, str, type StaffCtx } from './context';

/**
 * Organisations: companies, colleges, TiEEdu, contest hosts
 * (TIEEDU_EXAM_PORTAL_PLAN.md §3.1, §4.2). E0 covers the record, KYC and the
 * two-person verification. Org people get their own sign-in in E3; until then
 * members are a list of who the org says its people are.
 */

export interface OrgRow {
  org_id: string;
  slug: string;
  name: string;
  type: OrgType;
  domain: string | null;
  status: OrgStatus;
  kyc: OrgKyc | string;
  status_reason: string | null;
  created_by: string | null;
  submitted_by: string | null;
  submitted_at: Date | null;
  verified_by: string | null;
  verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const KYC_FIELDS: (keyof OrgKyc)[] = ['gstin', 'cin', 'aishe_code', 'affiliation', 'owner_name', 'owner_email', 'owner_phone', 'contact_note'];

function cleanKyc(raw: unknown): OrgKyc {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: OrgKyc = {};
  for (const k of KYC_FIELDS) {
    const v = str(src[k], k === 'contact_note' ? 1000 : 200);
    if (!v) continue;
    out[k] = k === 'gstin' || k === 'cin' || k === 'aishe_code' ? v.toUpperCase() : k === 'owner_email' ? normaliseEmail(v) : v;
  }
  return out;
}

export const parseKyc = (k: OrgKyc | string): OrgKyc => (typeof k === 'string' ? JSON.parse(k || '{}') : k || {});

const view = (o: OrgRow) => ({ ...o, kyc: parseKyc(o.kyc), problems: verificationProblems({ ...o, kyc: parseKyc(o.kyc) }) });

async function loadOrg(q: Queryable, orgId: string, lock = false): Promise<OrgRow> {
  const o = (await q.query<OrgRow>(`SELECT * FROM ex_org WHERE org_id = $1${lock ? ' FOR UPDATE' : ''}`, [orgId])).rows[0];
  if (!o) throw notFound('Organisation not found.');
  return o;
}

export async function listOrgs(db: Db, ctx: StaffCtx, f: { status?: unknown; type?: unknown; q?: unknown }) {
  requirePerm(ctx, 'ex.org.view');
  const where: string[] = [];
  const params: unknown[] = [];
  if (typeof f.status === 'string' && f.status) { params.push(f.status); where.push(`status = $${params.length}`); }
  if (typeof f.type === 'string' && f.type) { params.push(f.type); where.push(`type = $${params.length}`); }
  if (typeof f.q === 'string' && f.q.trim()) { params.push(`%${f.q.trim().toLowerCase()}%`); where.push(`(LOWER(name) LIKE $${params.length} OR slug LIKE $${params.length} OR COALESCE(domain,'') LIKE $${params.length})`); }
  const rows = (await db.query<OrgRow>(`SELECT * FROM ex_org ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY updated_at DESC LIMIT 500`, params)).rows;
  return rows.map(view);
}

export async function getOrg(db: Db, ctx: StaffCtx, orgId: string) {
  requirePerm(ctx, 'ex.org.view');
  const o = await loadOrg(db, orgId);
  const members = (await db.query(`SELECT * FROM ex_org_member WHERE org_id = $1 AND status <> 'removed' ORDER BY created_at`, [orgId])).rows;
  const history = (await db.query(`SELECT seq, at, actor_type, actor_id, action, detail FROM ex_audit WHERE target_type = 'org' AND target_id = $1 ORDER BY seq DESC LIMIT 100`, [orgId])).rows;
  const page = (await db.query('SELECT status, hidden_reason, tagline, updated_at FROM ex_org_page WHERE org_id = $1', [orgId])).rows[0] || null;
  const agreement = (await db.query('SELECT version, accepted_at FROM ex_org_agreement WHERE org_id = $1 ORDER BY accepted_at DESC LIMIT 1', [orgId])).rows[0] || null;
  return { org: view(o), members: members.map((m: any) => ({ ...m, password_hash: undefined, totp_secret_enc: undefined, recovery_codes: undefined, joined: !!m.password_hash })), history, page, agreement };
}

export async function createOrg(db: Db, ctx: StaffCtx, input: { name: unknown; type: unknown; domain?: unknown; slug?: unknown; kyc?: unknown }) {
  requirePerm(ctx, 'ex.org.manage');
  const name = str(input.name, 160);
  if (name.length < 2) throw bad('Enter the organisation name.');
  if (!ORG_TYPES.includes(input.type as OrgType) || input.type === 'tieedu') throw bad('Pick a type: company, college or contest host.');
  const slug = slugify(str(input.slug) || name);
  if (slug.length < 2) throw bad('The page address (slug) is too short.');
  const domain = normaliseDomain(input.domain) || null;
  return db.tx(async (q) => {
    if ((await q.query('SELECT 1 FROM ex_org WHERE slug = $1', [slug])).rows.length) throw conflict(`The page address "${slug}" is taken. Choose another.`);
    const orgId = newId();
    const kyc = cleanKyc(input.kyc);
    await q.query(`INSERT INTO ex_org (org_id, slug, name, type, domain, kyc, created_by, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)`, [
      orgId, slug, name, input.type, domain, JSON.stringify(kyc), ctx.staffId, ctx.now,
    ]);
    await audit(q, ctx, { action: 'org.created', target_type: 'org', target_id: orgId, detail: { name, type: input.type, slug, domain } });
    return view(await loadOrg(q, orgId));
  });
}

export async function updateOrg(db: Db, ctx: StaffCtx, orgId: string, input: { name?: unknown; domain?: unknown; kyc?: unknown }) {
  requirePerm(ctx, 'ex.org.manage');
  return db.tx(async (q) => {
    const o = await loadOrg(q, orgId, true);
    if (o.type === 'tieedu') throw forbidden('The TiEEdu organisation is managed by the platform.');
    if (o.status === 'pending_verification') throw conflict('This organisation is waiting for verification. Reject it first to make changes.');
    if (o.status === 'verified') throw conflict('A verified organisation cannot change its KYC here. Suspend and re-submit if its details changed.');
    const changes: Record<string, unknown> = {};
    const name = input.name === undefined ? o.name : str(input.name, 160);
    if (name.length < 2) throw bad('Enter the organisation name.');
    if (name !== o.name) changes.name = name;
    const domain = input.domain === undefined ? o.domain : normaliseDomain(input.domain) || null;
    if (domain !== o.domain) changes.domain = domain;
    const kyc = input.kyc === undefined ? parseKyc(o.kyc) : cleanKyc(input.kyc);
    if (JSON.stringify(kyc) !== JSON.stringify(parseKyc(o.kyc))) changes.kyc_fields = Object.keys(kyc);
    await q.query('UPDATE ex_org SET name = $1, domain = $2, kyc = $3, updated_at = $4 WHERE org_id = $5', [name, domain, JSON.stringify(kyc), ctx.now, orgId]);
    if (Object.keys(changes).length) await audit(q, ctx, { action: 'org.updated', target_type: 'org', target_id: orgId, detail: changes });
    return view(await loadOrg(q, orgId));
  });
}

async function move(q: Queryable, ctx: StaffCtx, o: OrgRow, to: OrgStatus, extra: { reason?: string } = {}) {
  if (!canMoveOrg(o.status, to)) throw conflict(`An organisation cannot go from ${o.status.replace('_', ' ')} to ${to.replace('_', ' ')}.`);
  if (to === 'pending_verification') {
    await q.query(`UPDATE ex_org SET status = $1, submitted_by = $2, submitted_at = $3, status_reason = NULL, updated_at = $3 WHERE org_id = $4`, [to, ctx.staffId, ctx.now, o.org_id]);
  } else if (to === 'verified') {
    await q.query(`UPDATE ex_org SET status = $1, verified_by = $2, verified_at = $3, status_reason = NULL, updated_at = $3 WHERE org_id = $4`, [to, ctx.staffId, ctx.now, o.org_id]);
  } else {
    await q.query(`UPDATE ex_org SET status = $1, status_reason = $2, updated_at = $3 WHERE org_id = $4`, [to, extra.reason || null, ctx.now, o.org_id]);
  }
}

/** Maker: the onboarding person checked the documents and sends it for a second check. */
export async function submitOrg(db: Db, ctx: StaffCtx, orgId: string, input: { note?: unknown }) {
  requirePerm(ctx, 'ex.org.manage');
  return db.tx(async (q) => {
    const o = await loadOrg(q, orgId, true);
    if (o.type === 'tieedu') throw forbidden('The TiEEdu organisation is managed by the platform.');
    const problems = verificationProblems({ ...o, kyc: parseKyc(o.kyc) });
    if (problems.length) throw bad(`Fix these first: ${problems.join(' ')}`);
    await move(q, ctx, o, 'pending_verification');
    await openTask(q, { kind: 'verify_org', title: `Verify ${o.name}`, ref_type: 'org', ref_id: orgId, assignee_role: 'onboarding', dueInMs: 24 * HOUR }, ctx.now);
    await audit(q, ctx, { action: 'org.submitted', target_type: 'org', target_id: orgId, detail: { note: str(input.note, 1000) || undefined } });
    return view(await loadOrg(q, orgId));
  });
}

/** Checker: a different person verifies or rejects. */
export async function decideOrg(db: Db, ctx: StaffCtx, orgId: string, approve: boolean, input: { reason?: unknown; note?: unknown }) {
  requirePerm(ctx, 'ex.org.verify');
  const reason = str(input.reason, 1000);
  if (!approve && reason.length < 5) throw bad('Write the reason for rejecting (the organisation will see it).');
  return db.tx(async (q) => {
    const o = await loadOrg(q, orgId, true);
    const problem = checkerProblem(o.submitted_by, ctx.staffId);
    if (problem) throw forbidden(problem);
    await move(q, ctx, o, approve ? 'verified' : 'rejected', { reason });
    await closeTasksFor(q, 'org', orgId, 'verify_org', ctx.staffId, ctx.now);
    await audit(q, ctx, { action: approve ? 'org.verified' : 'org.rejected', target_type: 'org', target_id: orgId, detail: { maker: o.submitted_by, reason: reason || undefined, note: str(input.note, 1000) || undefined } });
    return view(await loadOrg(q, orgId));
  });
}

export async function suspendOrg(db: Db, ctx: StaffCtx, orgId: string, input: { reason?: unknown }) {
  requirePerm(ctx, 'ex.org.verify');
  if (!ctx.roles.some((r) => r === 'super_admin' || r === 'ops_manager')) throw forbidden('Only the Ops Manager or a super admin can suspend an organisation.');
  const reason = str(input.reason, 1000);
  if (reason.length < 5) throw bad('Write the reason for suspending.');
  return db.tx(async (q) => {
    const o = await loadOrg(q, orgId, true);
    if (o.type === 'tieedu') throw forbidden('The TiEEdu organisation cannot be suspended.');
    await move(q, ctx, o, 'suspended', { reason });
    await audit(q, ctx, { action: 'org.suspended', target_type: 'org', target_id: orgId, detail: { reason } });
    return view(await loadOrg(q, orgId));
  });
}

export async function addMember(db: Db, ctx: StaffCtx, orgId: string, input: { email?: unknown; name?: unknown; role?: unknown }) {
  requirePerm(ctx, 'ex.org.manage');
  const email = normaliseEmail(input.email);
  if (!isEmail(email)) throw bad('Enter a valid email.');
  if (!ORG_MEMBER_ROLES.includes(input.role as OrgMemberRole)) throw bad('Pick a valid role.');
  return db.tx(async (q) => {
    const o = await loadOrg(q, orgId);
    if (o.type === 'company' && o.domain && !email.endsWith(`@${o.domain}`) && !email.endsWith(`.${o.domain}`)) {
      throw bad(`Company members must use an email on ${o.domain}.`);
    }
    const existing = (await q.query<{ member_id: string; status: string }>('SELECT member_id, status FROM ex_org_member WHERE org_id = $1 AND email = $2', [orgId, email])).rows[0];
    let memberId = existing?.member_id;
    if (existing && existing.status !== 'removed') throw conflict('This person is already a member.');
    if ((await q.query(`SELECT 1 FROM ex_org_member WHERE email = $1 AND org_id <> $2 AND status <> 'removed'`, [email, orgId])).rows.length) {
      throw conflict('This email already belongs to another organisation on TiEEdu Exam.');
    }
    if (existing) {
      await q.query(`UPDATE ex_org_member SET role = $1, name = $2, status = 'invited', added_by = $3, created_at = $4 WHERE member_id = $5`, [input.role, str(input.name, 120), ctx.staffId, ctx.now, existing.member_id]);
    } else {
      memberId = newId();
      await q.query(`INSERT INTO ex_org_member (member_id, org_id, email, name, role, added_by, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [memberId, orgId, email, str(input.name, 120), input.role, ctx.staffId, ctx.now]);
    }
    await audit(q, ctx, { action: 'org.member_added', target_type: 'org', target_id: orgId, detail: { email, role: input.role } });
    return { memberId };
  });
}

export async function removeMember(db: Db, ctx: StaffCtx, orgId: string, memberId: string) {
  requirePerm(ctx, 'ex.org.manage');
  return db.tx(async (q) => {
    const m = (await q.query<{ email: string; status: string }>('SELECT email, status FROM ex_org_member WHERE org_id = $1 AND member_id = $2', [orgId, memberId])).rows[0];
    if (!m || m.status === 'removed') throw notFound('Member not found.');
    await q.query(`UPDATE ex_org_member SET status = 'removed' WHERE member_id = $1`, [memberId]);
    await audit(q, ctx, { action: 'org.member_removed', target_type: 'org', target_id: orgId, detail: { email: m.email } });
    return { ok: true };
  });
}
