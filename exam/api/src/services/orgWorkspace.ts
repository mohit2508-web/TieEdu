import type { Db, Queryable } from '../db/db';
import { appendAudit } from '../audit/ledger';
import { newId } from '../lib/crypto';
import { emailOnDomain, isEmail, normaliseEmail } from '../auth/rules';
import { ORG_MEMBER_ROLES, type OrgMemberRole } from '../auth/permissions';
import { MAX_ORG_OWNERS, ORG_ROLE_LABELS, type OrgPermission } from '../auth/orgPermissions';
import { AGREEMENT_HASH, AGREEMENT_TEXT, AGREEMENT_VERSION } from '../content/agreement';
import { newMemberInvite, type OrgCtx } from './orgAuth';
import { revokeAllFor } from './sessions';
import { bad, conflict, forbidden, notFound, str } from './context';

/**
 * The organisation's own workspace (TIEEDU_EXAM_PORTAL_PLAN.md §4.1, §4.2):
 * its public page, its people, and the platform agreement. Drives arrive in E3b.
 */

export function requireOrgPerm(ctx: OrgCtx, p: OrgPermission) {
  if (!ctx.perms.has(p)) throw forbidden('Your role in this organisation does not allow this.');
}

const audit = (q: Queryable, ctx: OrgCtx, action: string, detail: Record<string, unknown> = {}) =>
  appendAudit(q, { actor_type: 'org_member', actor_id: ctx.memberId, action, target_type: 'org', target_id: ctx.orgId, detail, ip: ctx.ip }, ctx.now);

async function agreementAccepted(q: Queryable, orgId: string) {
  return (await q.query<{ accepted_at: Date; accepted_by: string }>('SELECT accepted_at, accepted_by FROM ex_org_agreement WHERE org_id = $1 AND version = $2', [orgId, AGREEMENT_VERSION])).rows[0] || null;
}

export async function home(db: Db, ctx: OrgCtx) {
  requireOrgPerm(ctx, 'org.view');
  const org = (await db.query<{ slug: string; name: string; type: string; domain: string | null; status: string; verified_at: Date | null }>('SELECT slug, name, type, domain, status, verified_at FROM ex_org WHERE org_id = $1', [ctx.orgId])).rows[0];
  const page = (await db.query<{ status: string; hidden_reason: string | null; updated_at: Date }>('SELECT status, hidden_reason, updated_at FROM ex_org_page WHERE org_id = $1', [ctx.orgId])).rows[0];
  const members = (await db.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_org_member WHERE org_id = $1 AND status <> 'removed'`, [ctx.orgId])).rows[0];
  const agreement = await agreementAccepted(db, ctx.orgId);
  return {
    me: { name: ctx.name, email: ctx.email, role: ctx.role, roleLabel: ORG_ROLE_LABELS[ctx.role], permissions: [...ctx.perms] },
    org,
    page: page ? { status: page.status, hiddenReason: page.hidden_reason, updatedAt: page.updated_at } : { status: 'none' },
    members: Number(members?.n ?? 0),
    agreement: agreement ? { version: AGREEMENT_VERSION, acceptedAt: agreement.accepted_at } : null,
    nextSteps: [
      ...(org.status !== 'verified' ? ['The TiEEdu team is verifying your organisation. Your page goes public after that.'] : []),
      ...(!agreement ? ['The owner accepts the platform agreement.'] : []),
      ...(!page || page.status === 'draft' ? ['Fill in and publish your public page.'] : []),
    ],
  };
}

// ---------------------------------------------------------------------------
// Platform agreement
// ---------------------------------------------------------------------------

export async function getAgreement(db: Db, ctx: OrgCtx) {
  requireOrgPerm(ctx, 'org.view');
  const a = await agreementAccepted(db, ctx.orgId);
  return { version: AGREEMENT_VERSION, text: AGREEMENT_TEXT, hash: AGREEMENT_HASH, acceptedAt: a?.accepted_at ?? null };
}

export async function acceptAgreement(db: Db, ctx: OrgCtx, input: { version?: unknown; hash?: unknown }) {
  requireOrgPerm(ctx, 'org.agreement.accept');
  // The client sends back what it showed, so a stale screen cannot accept new terms.
  if (input.version !== AGREEMENT_VERSION || input.hash !== AGREEMENT_HASH) throw conflict('The agreement was updated. Reload the page and read the current version.');
  return db.tx(async (q) => {
    if (await agreementAccepted(q, ctx.orgId)) return { acceptedAt: (await agreementAccepted(q, ctx.orgId))!.accepted_at, already: true };
    await q.query('INSERT INTO ex_org_agreement (org_id, version, text_hash, accepted_by, accepted_at, ip) VALUES ($1,$2,$3,$4,$5,$6)', [ctx.orgId, AGREEMENT_VERSION, AGREEMENT_HASH, ctx.memberId, ctx.now, ctx.ip]);
    await audit(q, ctx, 'org.agreement_accepted', { version: AGREEMENT_VERSION, text_hash: AGREEMENT_HASH });
    return { acceptedAt: ctx.now, already: false };
  });
}

// ---------------------------------------------------------------------------
// Public page
// ---------------------------------------------------------------------------

const list = (v: unknown, maxItems: number, maxLen: number) =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,\n]/) : []).map((x) => String(x).trim().slice(0, maxLen)).filter(Boolean).slice(0, maxItems);

function cleanPage(raw: Record<string, unknown>) {
  const website = str(raw.website, 200);
  if (website && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(website)) throw bad('The website must start with https://');
  const roles = (Array.isArray(raw.roles) ? raw.roles : []).slice(0, 20).map((r: any) => ({ title: str(r?.title, 100), location: str(r?.location, 100), note: str(r?.note, 300) })).filter((r) => r.title);
  const faqs = (Array.isArray(raw.faqs) ? raw.faqs : []).slice(0, 15).map((f: any) => ({ q: str(f?.q, 200), a: str(f?.a, 1500) })).filter((f) => f.q && f.a);
  return {
    tagline: str(raw.tagline, 160),
    about: typeof raw.about === 'string' ? raw.about.trim().slice(0, 5000) : '',
    website,
    industry: str(raw.industry, 80),
    headquarters: str(raw.headquarters, 100),
    locations: list(raw.locations, 20, 60),
    size_band: ['', '1-50', '51-200', '201-1000', '1001-10000', '10000+'].includes(String(raw.size_band ?? '')) ? String(raw.size_band ?? '') : '',
    tech: list(raw.tech, 30, 40),
    roles,
    faqs,
  };
}

/** Words that must never appear on a page (plan §0 and §4.2: no fee claims, no fake guarantees). */
const BANNED = [/registration fee/i, /pay (a|the)?\s*fee/i, /guaranteed (job|placement|offer)/i, /100% (placement|job)/i];

export async function getPage(db: Db, ctx: OrgCtx) {
  requireOrgPerm(ctx, 'org.view');
  const p = (await db.query('SELECT * FROM ex_org_page WHERE org_id = $1', [ctx.orgId])).rows[0];
  const slug = (await db.query<{ slug: string }>('SELECT slug FROM ex_org WHERE org_id = $1', [ctx.orgId])).rows[0].slug;
  return { page: p || null, slug };
}

export async function savePage(db: Db, ctx: OrgCtx, raw: Record<string, unknown>) {
  requireOrgPerm(ctx, 'org.page.edit');
  const p = cleanPage(raw);
  const all = `${p.tagline} ${p.about} ${p.roles.map((r) => `${r.title} ${r.note}`).join(' ')} ${p.faqs.map((f) => `${f.q} ${f.a}`).join(' ')}`;
  const hit = BANNED.find((re) => re.test(all));
  if (hit) throw bad('The page mentions a fee or a guaranteed job. Hiring on TiEEdu Exam is free for candidates and no outcome can be guaranteed; remove that wording.');
  return db.tx(async (q) => {
    const cur = (await q.query<{ status: string }>('SELECT status FROM ex_org_page WHERE org_id = $1 FOR UPDATE', [ctx.orgId])).rows[0];
    const vals = [p.tagline, p.about, p.website, p.industry, p.headquarters, JSON.stringify(p.locations), p.size_band, JSON.stringify(p.tech), JSON.stringify(p.roles), JSON.stringify(p.faqs), ctx.memberId, ctx.now, ctx.orgId];
    if (cur) {
      await q.query(`UPDATE ex_org_page SET tagline=$1, about=$2, website=$3, industry=$4, headquarters=$5, locations=$6, size_band=$7, tech=$8, roles=$9, faqs=$10, updated_by=$11, updated_at=$12 WHERE org_id=$13`, vals);
    } else {
      await q.query(`INSERT INTO ex_org_page (tagline, about, website, industry, headquarters, locations, size_band, tech, roles, faqs, updated_by, updated_at, org_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`, vals);
    }
    await audit(q, ctx, 'org.page_saved', { status: cur?.status ?? 'draft', roles: p.roles.length });
    return { ok: true };
  });
}

export async function setPagePublished(db: Db, ctx: OrgCtx, publish: boolean) {
  requireOrgPerm(ctx, 'org.page.edit');
  return db.tx(async (q) => {
    const p = (await q.query<{ status: string; about: string; tagline: string }>('SELECT status, about, tagline FROM ex_org_page WHERE org_id = $1 FOR UPDATE', [ctx.orgId])).rows[0];
    if (!p) throw bad('Fill in the page first.');
    if (p.status === 'hidden') throw forbidden('The TiEEdu Exam team has hidden this page. Contact them.');
    if (publish) {
      if (ctx.orgStatus !== 'verified') throw conflict('Your organisation must be verified by the TiEEdu team before the page can go public.');
      if (!(await agreementAccepted(q, ctx.orgId))) throw conflict('The owner must accept the platform agreement first.');
      if (p.about.trim().length < 80 || !p.tagline.trim()) throw bad('Write a tagline and at least a short paragraph about your organisation before publishing.');
    }
    await q.query(`UPDATE ex_org_page SET status = $1, published_at = CASE WHEN $1 = 'published' THEN COALESCE(published_at, $2) ELSE published_at END, updated_at = $2 WHERE org_id = $3`, [publish ? 'published' : 'draft', ctx.now, ctx.orgId]);
    await audit(q, ctx, publish ? 'org.page_published' : 'org.page_unpublished');
    return { status: publish ? 'published' : 'draft' };
  });
}

// ---------------------------------------------------------------------------
// The organisation's people
// ---------------------------------------------------------------------------

export async function listMembers(db: Db, ctx: OrgCtx) {
  requireOrgPerm(ctx, 'org.view');
  const rows = (await db.query<{ member_id: string; email: string; name: string; role: OrgMemberRole; status: string; totp_enabled: boolean; last_login_at: Date | null }>(
    `SELECT member_id, email, name, role, status, totp_enabled, last_login_at FROM ex_org_member WHERE org_id = $1 AND status <> 'removed' ORDER BY created_at`, [ctx.orgId]
  )).rows;
  return rows.map((r) => ({ ...r, roleLabel: ORG_ROLE_LABELS[r.role] }));
}

export async function inviteMember(db: Db, ctx: OrgCtx, input: { email?: unknown; name?: unknown; role?: unknown }, webUrl: string) {
  requireOrgPerm(ctx, 'org.members.manage');
  const email = normaliseEmail(input.email);
  const role = input.role as OrgMemberRole;
  if (!isEmail(email)) throw bad('Enter a valid email.');
  if (!ORG_MEMBER_ROLES.includes(role)) throw bad('Pick a role.');
  return db.tx(async (q) => {
    const org = (await q.query<{ type: string; domain: string | null }>('SELECT type, domain FROM ex_org WHERE org_id = $1', [ctx.orgId])).rows[0];
    if (org.type === 'company' && org.domain && !emailOnDomain(email, org.domain)) throw bad(`People of your company must use an email on ${org.domain}.`);
    if (role === 'org_owner') {
      const owners = (await q.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_org_member WHERE org_id = $1 AND role = 'org_owner' AND status <> 'removed'`, [ctx.orgId])).rows[0];
      if (Number(owners?.n) >= MAX_ORG_OWNERS) throw conflict(`An organisation can have at most ${MAX_ORG_OWNERS} owners.`);
    }
    const taken = (await q.query<{ org_id: string }>(`SELECT org_id FROM ex_org_member WHERE email = $1 AND status <> 'removed'`, [email])).rows[0];
    if (taken) throw conflict(taken.org_id === ctx.orgId ? 'This person is already in your organisation.' : 'This email already belongs to another organisation on TiEEdu Exam.');
    const memberId = newId();
    await q.query(`INSERT INTO ex_org_member (member_id, org_id, email, name, role, status, added_by, created_at) VALUES ($1,$2,$3,$4,$5,'invited',$6,$7)`, [memberId, ctx.orgId, email, str(input.name, 120), role, ctx.memberId, ctx.now]);
    const token = await newMemberInvite(q, memberId, ctx.memberId, ctx.now);
    await audit(q, ctx, 'org.member_invited', { email, role });
    return { memberId, inviteUrl: `${webUrl}/org/invite/${token}` };
  });
}

export async function removeMember(db: Db, ctx: OrgCtx, memberId: string) {
  requireOrgPerm(ctx, 'org.members.manage');
  if (memberId === ctx.memberId) throw bad('You cannot remove yourself.');
  return db.tx(async (q) => {
    const m = (await q.query<{ org_id: string; role: string; status: string; email: string }>('SELECT org_id, role, status, email FROM ex_org_member WHERE member_id = $1', [memberId])).rows[0];
    if (!m || m.org_id !== ctx.orgId || m.status === 'removed') throw notFound('Member not found.');
    await q.query(`UPDATE ex_org_member SET status = 'removed' WHERE member_id = $1`, [memberId]);
    await revokeAllFor(q, 'org', memberId, ctx.now);
    await audit(q, ctx, 'org.member_removed', { email: m.email, role: m.role });
    return { ok: true };
  });
}

export async function reinviteMember(db: Db, ctx: OrgCtx, memberId: string, webUrl: string) {
  requireOrgPerm(ctx, 'org.members.manage');
  return db.tx(async (q) => {
    const m = (await q.query<{ org_id: string; status: string; email: string }>('SELECT org_id, status, email FROM ex_org_member WHERE member_id = $1', [memberId])).rows[0];
    if (!m || m.org_id !== ctx.orgId) throw notFound('Member not found.');
    if (m.status !== 'invited') throw bad('This person has already joined.');
    const token = await newMemberInvite(q, memberId, ctx.memberId, ctx.now);
    await audit(q, ctx, 'org.member_reinvited', { email: m.email });
    return { inviteUrl: `${webUrl}/org/invite/${token}` };
  });
}

// ---------------------------------------------------------------------------
// Public directory (no sign-in)
// ---------------------------------------------------------------------------

interface PublicRow {
  slug: string; name: string; type: string; domain: string | null; verified_at: Date; tagline: string; about: string; website: string; industry: string;
  headquarters: string; locations: string[]; size_band: string; tech: string[]; roles: { title: string; location: string; note: string }[]; faqs: { q: string; a: string }[]; published_at: Date; updated_at: Date;
}

const PUBLIC_SQL = `SELECT o.slug, o.name, o.type, o.domain, o.verified_at, p.tagline, p.about, p.website, p.industry, p.headquarters, p.locations, p.size_band, p.tech, p.roles, p.faqs, p.published_at, p.updated_at
  FROM ex_org o JOIN ex_org_page p ON p.org_id = o.org_id WHERE o.status = 'verified' AND p.status = 'published' AND o.type <> 'tieedu'`;

export async function publicDirectory(db: Db, f: { type?: unknown; q?: unknown }) {
  const params: unknown[] = [];
  let sql = PUBLIC_SQL;
  if (f.type === 'company' || f.type === 'college') {
    params.push(f.type);
    sql += ` AND o.type = $${params.length}`;
  }
  if (typeof f.q === 'string' && f.q.trim()) {
    params.push(`%${f.q.trim().toLowerCase().slice(0, 60)}%`);
    sql += ` AND (LOWER(o.name) LIKE $${params.length} OR LOWER(p.industry) LIKE $${params.length} OR LOWER(p.headquarters) LIKE $${params.length})`;
  }
  const rows = (await db.query<PublicRow>(`${sql} ORDER BY o.name LIMIT 200`, params)).rows;
  return rows.map((r) => ({ slug: r.slug, name: r.name, type: r.type, tagline: r.tagline, industry: r.industry, headquarters: r.headquarters, roles: (r.roles || []).length, verifiedAt: r.verified_at }));
}

export async function publicPage(db: Db, slug: string) {
  const r = (await db.query<PublicRow>(`${PUBLIC_SQL} AND o.slug = $1`, [String(slug).slice(0, 80)])).rows[0];
  if (!r) throw notFound('Page not found.');
  return { ...r, domain: r.domain };
}

// ---------------------------------------------------------------------------
// The exam team's side
// ---------------------------------------------------------------------------

/** Staff send the first login invite (usually to the owner) after verification. */
export async function staffInviteMember(q: Queryable, staffId: string, orgId: string, memberId: string, webUrl: string, now: Date, ip: string | null) {
  const m = (await q.query<{ org_id: string; status: string; email: string; password_hash: string | null }>('SELECT org_id, status, email, password_hash FROM ex_org_member WHERE member_id = $1', [memberId])).rows[0];
  if (!m || m.org_id !== orgId || m.status === 'removed') throw notFound('Member not found.');
  if (m.status === 'active' && m.password_hash) throw bad('This person has already joined.');
  if (m.status !== 'invited') await q.query(`UPDATE ex_org_member SET status = 'invited' WHERE member_id = $1`, [memberId]);
  const token = await newMemberInvite(q, memberId, staffId, now);
  await appendAudit(q, { actor_type: 'staff', actor_id: staffId, action: 'org.member_login_invited', target_type: 'org', target_id: orgId, detail: { email: m.email }, ip }, now);
  return { inviteUrl: `${webUrl}/org/invite/${token}` };
}

export async function staffHidePage(q: Queryable, staffId: string, orgId: string, hide: boolean, reason: string, now: Date, ip: string | null) {
  const p = (await q.query<{ status: string }>('SELECT status FROM ex_org_page WHERE org_id = $1 FOR UPDATE', [orgId])).rows[0];
  if (!p) throw notFound('This organisation has no page yet.');
  if (hide && reason.length < 5) throw bad('Write why the page is hidden (the organisation will see it).');
  await q.query(`UPDATE ex_org_page SET status = $1, hidden_reason = $2, updated_at = $3 WHERE org_id = $4`, [hide ? 'hidden' : 'draft', hide ? reason : null, now, orgId]);
  await appendAudit(q, { actor_type: 'staff', actor_id: staffId, action: hide ? 'org.page_hidden' : 'org.page_unhidden', target_type: 'org', target_id: orgId, detail: { reason: reason || undefined }, ip }, now);
  return { status: hide ? 'hidden' : 'draft' };
}
