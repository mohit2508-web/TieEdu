import { q } from './db';
import {
  ProgrammeConfig, SyllabusRow, alertsFor, bandFor, cleanConfig, computeReadiness, currentWeek, daysBetween, daysLeft,
  entitlementActive, isScraping, istToday, itemVisible, markText, newId, parseRoster, quote, SCRAPE_WINDOW_MIN,
  templateConfig, tierFor, watermarkCode, readMark, markFor, PlanRow, ConfigTemplate,
} from './engine';
import { ppMarkSecret, newInviteToken, sha } from './auth';

/**
 * Company Readiness Programme — data operations (HACKWITHINFY_CAMPUS_PLAN.md §16–§19).
 * Routes stay thin; every rule lives here or in engine.ts.
 */

export class PpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

const nowIso = () => new Date().toISOString();
const j = (v: any, d: any) => (v == null ? d : typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return d; } })() : v);

export async function audit(actor: string, action: string, entity = '', entityId = '', detail: any = {}) {
  await q(`INSERT INTO pp_audit (id, actor, action, entity, entity_id, detail, at) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [newId('au'), actor, action, entity, entityId, JSON.stringify(detail), nowIso()]);
}

// ===========================================================================
// Programmes
// ===========================================================================

export interface Programme {
  id: string; slug: string; company: string; name: string; tagline: string; status: string;
  config: ProgrammeConfig; landing: any; disclaimer: string; copied_from: string | null; created_at: string; updated_at: string;
}

const rowProgramme = (r: any): Programme => ({ ...r, config: j(r.config, templateConfig('coding_contest')), landing: j(r.landing, {}) });

export async function getProgramme(idOrSlug: string): Promise<Programme | null> {
  const r = await q(`SELECT * FROM pp_programme WHERE id=$1 OR slug=$1`, [String(idOrSlug || '')]);
  return r.rows[0] ? rowProgramme(r.rows[0]) : null;
}

export async function listProgrammes(): Promise<Programme[]> {
  return (await q(`SELECT * FROM pp_programme ORDER BY created_at DESC`)).rows.map(rowProgramme);
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;

export async function createProgramme(actor: string, body: any): Promise<Programme> {
  const slug = String(body?.slug || '').trim().toLowerCase();
  if (!SLUG_RE.test(slug)) throw new PpError(400, 'Slug: lowercase letters, numbers and dashes (e.g. hackwithinfy-2027).');
  if (await getProgramme(slug)) throw new PpError(409, 'A programme with this slug already exists.');
  const company = String(body?.company || '').trim().slice(0, 80);
  const name = String(body?.name || '').trim().slice(0, 120);
  if (!company || !name) throw new PpError(400, 'Company and programme name are needed.');
  const tpl: ConfigTemplate = ['coding_contest', 'aptitude_mass', 'mixed'].includes(body?.template) ? body.template : 'coding_contest';
  let config = templateConfig(tpl);
  if (body?.config) {
    const c = cleanConfig(body.config);
    if ('errors' in c) throw new PpError(400, c.errors.join(' '));
    config = c.value;
  }
  const id = newId('pg');
  const now = nowIso();
  const disclaimer = String(body?.disclaimer || `${name} is run by ${company}. TiEEdu is not affiliated with ${company}.`).slice(0, 400);
  await q(
    `INSERT INTO pp_programme (id, slug, company, name, tagline, status, config, landing, disclaimer, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,'draft',$6,$7,$8,$9,$9)`,
    [id, slug, company, name, String(body?.tagline || '').slice(0, 200), JSON.stringify(config), JSON.stringify(body?.landing || {}), disclaimer, now]
  );
  await audit(actor, 'programme.create', 'programme', id, { slug });
  return (await getProgramme(id))!;
}

export async function updateProgramme(actor: string, id: string, body: any): Promise<Programme> {
  const p = await getProgramme(id);
  if (!p) throw new PpError(404, 'Programme not found.');
  let config = p.config;
  if (body?.config) {
    const c = cleanConfig(body.config);
    if ('errors' in c) throw new PpError(400, c.errors.join(' '));
    config = c.value;
  }
  const status = ['draft', 'published', 'archived'].includes(body?.status) ? body.status : p.status;
  await q(
    `UPDATE pp_programme SET company=$2, name=$3, tagline=$4, status=$5, config=$6, landing=$7, disclaimer=$8, updated_at=$9 WHERE id=$1`,
    [
      p.id,
      String(body?.company ?? p.company).slice(0, 80), String(body?.name ?? p.name).slice(0, 120), String(body?.tagline ?? p.tagline).slice(0, 200),
      status, JSON.stringify(config), JSON.stringify(body?.landing ?? p.landing), String(body?.disclaimer ?? p.disclaimer).slice(0, 400), nowIso(),
    ]
  );
  await audit(actor, 'programme.update', 'programme', p.id, { status });
  return (await getProgramme(p.id))!;
}

/** Copy a season (§19.3): same structure, syllabus links and plans; new slug and blank dates. */
export async function copyProgramme(actor: string, id: string, body: any): Promise<Programme> {
  const p = await getProgramme(id);
  if (!p) throw new PpError(404, 'Programme not found.');
  const copy = await createProgramme(actor, {
    slug: body?.slug, company: p.company, name: body?.name || p.name, tagline: p.tagline, disclaimer: p.disclaimer, landing: p.landing,
    config: { ...p.config, dates: p.config.dates.map((d) => ({ ...d, date: '' })) },
  });
  await q(`UPDATE pp_programme SET copied_from=$2 WHERE id=$1`, [copy.id, p.id]);
  await q(
    `INSERT INTO pp_syllabus (programme_id, item_id, week, tier, role, position, addon)
     SELECT $2, s.item_id, s.week, s.tier, s.role, s.position, s.addon FROM pp_syllabus s JOIN pp_item i ON i.id = s.item_id
      WHERE s.programme_id=$1 AND (i.locked_to IS NULL OR i.locked_to = '')`,
    [p.id, copy.id]
  );
  const plans = (await q(`SELECT * FROM pp_plan WHERE programme_id=$1`, [p.id])).rows;
  for (const pl of plans) {
    await q(
      `INSERT INTO pp_plan (id, programme_id, audience, kind, key, name, blurb, features, price_paise, validity_days, min_seats, volume, public_price, active, position, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [newId('pl'), copy.id, pl.audience, pl.kind, pl.key, pl.name, pl.blurb, JSON.stringify(j(pl.features, [])), pl.price_paise, pl.validity_days, pl.min_seats, JSON.stringify(j(pl.volume, [])), pl.public_price, pl.active, pl.position, nowIso()]
    );
  }
  await audit(actor, 'programme.copy', 'programme', copy.id, { from: p.id });
  return (await getProgramme(copy.id))!;
}

// ===========================================================================
// Content library + syllabus (§19.4)
// ===========================================================================

const ITEM_KINDS = ['lesson', 'problem', 'quiz', 'video'];

export async function upsertItem(actor: string, body: any, id?: string) {
  const kind = String(body?.kind || '');
  if (!ITEM_KINDS.includes(kind)) throw new PpError(400, `Kind must be one of ${ITEM_KINDS.join(', ')}.`);
  const title = String(body?.title || '').trim().slice(0, 200);
  if (!title) throw new PpError(400, 'Title is needed.');
  const data = body?.data && typeof body.data === 'object' ? body.data : {};
  if (kind === 'quiz') {
    const qs = Array.isArray(data.questions) ? data.questions : [];
    for (const [i, x] of qs.entries()) {
      if (!x || typeof x.q !== 'string' || !Array.isArray(x.options) || x.options.length < 2 || !Number.isInteger(x.answer) || x.answer < 0 || x.answer >= x.options.length) {
        throw new PpError(400, `Quiz question ${i + 1} needs q, options (2+) and answer (index).`);
      }
    }
  }
  const vals = [
    kind, title, String(body?.body_md || '').slice(0, 200_000), String(body?.video_url || '').slice(0, 500), JSON.stringify(data),
    JSON.stringify(Array.isArray(body?.skills) ? body.skills.map(String).slice(0, 20) : []), Math.max(0, Math.min(600, Number(body?.minutes) || 0)),
    body?.locked_to ? String(body.locked_to) : null, nowIso(),
  ];
  if (id) {
    const r = await q(`UPDATE pp_item SET kind=$2, title=$3, body_md=$4, video_url=$5, data=$6, skills=$7, minutes=$8, locked_to=$9, updated_at=$10 WHERE id=$1 RETURNING id`, [id, ...vals]);
    if (!r.rows.length) throw new PpError(404, 'Item not found.');
    await audit(actor, 'item.update', 'item', id);
    return getItem(id);
  }
  const nid = newId('it');
  await q(`INSERT INTO pp_item (id, kind, title, body_md, video_url, data, skills, minutes, locked_to, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)`, [nid, ...vals]);
  await audit(actor, 'item.create', 'item', nid, { kind });
  return getItem(nid);
}

export async function getItem(id: string) {
  const r = await q(`SELECT * FROM pp_item WHERE id=$1`, [id]);
  const i = r.rows[0];
  return i ? { ...i, data: j(i.data, {}), skills: j(i.skills, []) } : null;
}

export async function listItems(filter: { kind?: string; search?: string }) {
  const r = await q(`SELECT id, kind, title, skills, minutes, locked_to, updated_at FROM pp_item ORDER BY updated_at DESC LIMIT 1000`);
  const s = String(filter.search || '').toLowerCase();
  return r.rows
    .map((i) => ({ ...i, skills: j(i.skills, []) }))
    .filter((i) => (!filter.kind || i.kind === filter.kind) && (!s || i.title.toLowerCase().includes(s)));
}

export async function setSyllabus(actor: string, programmeId: string, rows: any[]) {
  const p = await getProgramme(programmeId);
  if (!p) throw new PpError(404, 'Programme not found.');
  if (!Array.isArray(rows)) throw new PpError(400, 'Send a list of syllabus rows.');
  const tiers = new Set(['*', ...p.config.tiers.map((t) => t.key)]);
  const roles = new Set(['*', ...p.config.roles.map((t) => t.key)]);
  const clean: SyllabusRow[] = [];
  for (const [i, r] of rows.entries()) {
    const item = await getItem(String(r?.item_id || ''));
    if (!item) throw new PpError(400, `Row ${i + 1}: unknown item.`);
    if (item.locked_to && item.locked_to !== p.id) throw new PpError(400, `Row ${i + 1}: "${item.title}" is locked to another programme.`);
    const week = Math.max(0, Math.min(p.config.weeks, Number(r?.week) || 0));
    const tier = String(r?.tier || '*');
    const role = String(r?.role || '*');
    if (!tiers.has(tier)) throw new PpError(400, `Row ${i + 1}: tier "${tier}" is not in this programme.`);
    if (!roles.has(role)) throw new PpError(400, `Row ${i + 1}: role "${role}" is not in this programme.`);
    const addon = String(r?.addon || '');
    if (addon && !p.config.addons.some((a) => a.key === addon)) throw new PpError(400, `Row ${i + 1}: add-on "${addon}" is not in this programme.`);
    clean.push({ item_id: item.id, week, tier, role, position: Number(r?.position) || i, addon } as any);
  }
  await q(`DELETE FROM pp_syllabus WHERE programme_id=$1`, [p.id]);
  for (const r of clean) {
    await q(`INSERT INTO pp_syllabus (programme_id, item_id, week, tier, role, position, addon) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (programme_id, item_id) DO UPDATE SET week=$3, tier=$4, role=$5, position=$6, addon=$7`, [p.id, r.item_id, r.week, r.tier, r.role, r.position, (r as any).addon || '']);
  }
  await audit(actor, 'syllabus.set', 'programme', p.id, { rows: clean.length });
  return getSyllabus(p.id);
}

export async function getSyllabus(programmeId: string) {
  return (await q(
    `SELECT s.*, i.kind, i.title, i.minutes, i.data->>'summary' AS summary FROM pp_syllabus s JOIN pp_item i ON i.id=s.item_id WHERE s.programme_id=$1 ORDER BY s.week, s.position`,
    [programmeId]
  )).rows;
}

/**
 * Bulk content import (§16.5): one JSON with items + syllabus rows, so the
 * content team can hand over a whole week (or season) at once.
 */
export async function importContent(actor: string, programmeId: string, body: any) {
  const p = await getProgramme(programmeId);
  if (!p) throw new PpError(404, 'Programme not found.');
  const items = Array.isArray(body?.items) ? body.items : [];
  if (!items.length) throw new PpError(400, 'No items in the file.');
  const existing = await getSyllabus(p.id);
  const rows: any[] = existing.map((s: any) => ({ item_id: s.item_id, week: s.week, tier: s.tier, role: s.role, position: s.position, addon: s.addon }));
  let created = 0;
  for (const it of items) {
    const saved = await upsertItem(actor, { ...it, locked_to: it.locked ? p.id : null });
    created++;
    rows.push({ item_id: saved!.id, week: it.week ?? 0, tier: it.tier ?? '*', role: it.role ?? '*', addon: it.addon ?? '', position: rows.length });
  }
  await setSyllabus(actor, p.id, rows);
  return { created };
}

// ===========================================================================
// Cohorts, accounts, roster (§16.6)
// ===========================================================================

export async function createCohort(actor: string, body: any) {
  const p = await getProgramme(String(body?.programme_id || ''));
  if (!p) throw new PpError(404, 'Programme not found.');
  const kind = ['college', 'direct', 'demo'].includes(body?.kind) ? body.kind : 'college';
  const startsOn = String(body?.starts_on || '');
  const endsOn = String(body?.ends_on || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn) || !/^\d{4}-\d{2}-\d{2}$/.test(endsOn) || endsOn < startsOn) throw new PpError(400, 'Start and end dates (YYYY-MM-DD) are needed, end after start.');
  const name = String(body?.name || '').trim().slice(0, 120);
  if (!name) throw new PpError(400, 'Name the cohort (e.g. "GLA University · 2028 batch").');
  const id = newId('co');
  await q(
    `INSERT INTO pp_cohort (id, programme_id, kind, college_id, name, starts_on, ends_on, seats, plan_id, addons, addon_scope, fee_paise, paid_paise, target, status, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'active',$15)`,
    [
      id, p.id, kind, String(body?.college_id || ''), name, startsOn, endsOn, Math.max(0, Number(body?.seats) || 0), String(body?.plan_id || ''),
      JSON.stringify(Array.isArray(body?.addons) ? body.addons.map(String) : []), body?.addon_scope === 'all' ? 'all' : 'qualifiers',
      Math.max(0, Math.round(Number(body?.fee_paise) || 0)), Math.max(0, Math.round(Number(body?.paid_paise) || 0)), JSON.stringify(body?.target || {}), nowIso(),
    ]
  );
  await audit(actor, 'cohort.create', 'cohort', id, { programme: p.id, kind });
  return getCohort(id);
}

export async function getCohort(id: string) {
  const r = await q(`SELECT * FROM pp_cohort WHERE id=$1`, [id]);
  const c = r.rows[0];
  return c ? { ...c, addons: j(c.addons, []), target: j(c.target, {}), seats: Number(c.seats), fee_paise: Number(c.fee_paise), paid_paise: Number(c.paid_paise) } : null;
}

export async function updateCohort(actor: string, id: string, body: any) {
  const c = await getCohort(id);
  if (!c) throw new PpError(404, 'Cohort not found.');
  const status = ['active', 'paused', 'ended'].includes(body?.status) ? body.status : c.status;
  const endsOn = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.ends_on || '')) ? body.ends_on : c.ends_on;
  await q(
    `UPDATE pp_cohort SET status=$2, ends_on=$3, seats=$4, addons=$5, addon_scope=$6, fee_paise=$7, paid_paise=$8, target=$9, name=$10 WHERE id=$1`,
    [
      id, status, endsOn, Math.max(0, Number(body?.seats ?? c.seats) || 0), JSON.stringify(Array.isArray(body?.addons) ? body.addons.map(String) : c.addons),
      body?.addon_scope === 'all' || body?.addon_scope === 'qualifiers' ? body.addon_scope : c.addon_scope,
      Math.max(0, Math.round(Number(body?.fee_paise ?? c.fee_paise) || 0)), Math.max(0, Math.round(Number(body?.paid_paise ?? c.paid_paise) || 0)),
      JSON.stringify(body?.target ?? c.target), String(body?.name ?? c.name).slice(0, 120),
    ]
  );
  // College seats follow the contract end date (§17.2).
  await q(`UPDATE pp_entitlement SET valid_until=$2 WHERE source='college' AND ref_id=$1 AND revoked_at=''`, [id, `${endsOn}T23:59:59.999Z`]);
  if (Array.isArray(body?.addons) && c.addon_scope === 'all') {
    await q(`UPDATE pp_entitlement SET addons=$2 WHERE source='college' AND ref_id=$1`, [id, JSON.stringify(['core', ...body.addons.map(String)])]);
  }
  await audit(actor, 'cohort.update', 'cohort', id, { status });
  return getCohort(id);
}

export async function listCohorts(filter: { programme_id?: string; college_id?: string } = {}) {
  const r = await q(
    `SELECT c.*, p.name AS programme_name, p.slug AS programme_slug,
            (SELECT COUNT(*) FROM pp_member m WHERE m.cohort_id=c.id AND m.removed_at='') AS members
       FROM pp_cohort c JOIN pp_programme p ON p.id=c.programme_id ORDER BY c.created_at DESC`
  );
  return r.rows
    .filter((c) => (!filter.programme_id || c.programme_id === filter.programme_id) && (filter.college_id === undefined || c.college_id === filter.college_id))
    .map((c) => ({ ...c, members: Number(c.members), seats: Number(c.seats), fee_paise: Number(c.fee_paise), paid_paise: Number(c.paid_paise), addons: j(c.addons, []), target: j(c.target, {}) }));
}

async function ensureAccount(row: { email: string; name: string; roll_no?: string; branch?: string; phone?: string; college_id?: string }) {
  const ex = (await q(`SELECT id, password_hash FROM pp_account WHERE email=$1`, [row.email])).rows[0];
  if (ex) return { id: ex.id as string, created: false, hasPassword: !!ex.password_hash };
  const id = newId('ac');
  await q(
    `INSERT INTO pp_account (id, email, name, roll_no, branch, phone, college_id, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id, row.email, row.name, row.roll_no || '', row.branch || '', row.phone || '', row.college_id || '', nowIso()]
  );
  return { id, created: true, hasPassword: false };
}

/** A fresh one-time set-password link (7 days). Returned to the admin; emailing it is a separate click. */
export async function issueInvite(accountId: string): Promise<string> {
  const { token, hash } = newInviteToken();
  await q(`UPDATE pp_account SET invite_hash=$2, invite_expires=$3 WHERE id=$1`, [accountId, hash, new Date(Date.now() + 7 * 86_400_000).toISOString()]);
  return token;
}

async function addMember(cohort: any, accountId: string, tier = '', role = '') {
  await q(
    `INSERT INTO pp_member (cohort_id, account_id, programme_id, tier, role_key, joined_at) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (cohort_id, account_id) DO UPDATE SET removed_at=''`,
    [cohort.id, accountId, cohort.programme_id, tier, role, nowIso()]
  );
}

async function grant(accountId: string, programmeId: string, source: string, refId: string, addons: string[], from: string, until: string) {
  const ex = (await q(`SELECT id FROM pp_entitlement WHERE account_id=$1 AND programme_id=$2 AND source=$3 AND ref_id=$4`, [accountId, programmeId, source, refId])).rows[0];
  if (ex) {
    await q(`UPDATE pp_entitlement SET revoked_at='', valid_until=$2, addons=$3 WHERE id=$1`, [ex.id, until, JSON.stringify(addons)]);
    return ex.id;
  }
  const id = newId('en');
  await q(
    `INSERT INTO pp_entitlement (id, account_id, programme_id, source, ref_id, addons, valid_from, valid_until, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id, accountId, programmeId, source, refId, JSON.stringify(addons), from, until, nowIso()]
  );
  return id;
}

/** CSV roster → accounts + members + college entitlements. Never sends email. */
export async function importRoster(actor: string, cohortId: string, csv: string) {
  const c = await getCohort(cohortId);
  if (!c) throw new PpError(404, 'Cohort not found.');
  const { rows, errors } = parseRoster(String(csv || ''));
  if (!rows.length) throw new PpError(400, errors[0] || 'No students found in the file.');
  const current = Number((await q(`SELECT COUNT(*) AS n FROM pp_member WHERE cohort_id=$1 AND removed_at=''`, [c.id])).rows[0].n);
  if (c.seats > 0 && current + rows.length > c.seats) {
    const already = (await q(`SELECT a.email FROM pp_member m JOIN pp_account a ON a.id=m.account_id WHERE m.cohort_id=$1 AND m.removed_at=''`, [c.id])).rows.map((r) => r.email);
    const fresh = rows.filter((r) => !already.includes(r.email)).length;
    if (current + fresh > c.seats) throw new PpError(400, `This cohort has ${c.seats} seats; ${current} are used and the file adds ${fresh}.`);
  }
  const addons = ['core', ...(c.addon_scope === 'all' ? c.addons : [])];
  const invites: { email: string; name: string; link_token: string }[] = [];
  let created = 0;
  for (const r of rows) {
    const acc = await ensureAccount({ ...r, college_id: c.college_id });
    if (acc.created) created++;
    await addMember(c, acc.id);
    await grant(acc.id, c.programme_id, c.kind === 'demo' ? 'trial' : 'college', c.id, addons, `${c.starts_on}T00:00:00.000Z`, `${c.ends_on}T23:59:59.999Z`);
    if (!acc.hasPassword) invites.push({ email: r.email, name: r.name, link_token: await issueInvite(acc.id) });
  }
  await audit(actor, 'roster.import', 'cohort', c.id, { rows: rows.length, created });
  return { added: rows.length, created, errors, invites };
}

export async function removeMember(actor: string, cohortId: string, accountId: string) {
  await q(`UPDATE pp_member SET removed_at=$3 WHERE cohort_id=$1 AND account_id=$2`, [cohortId, accountId, nowIso()]);
  await q(`UPDATE pp_entitlement SET revoked_at=$3 WHERE ref_id=$1 AND account_id=$2 AND source IN ('college','trial')`, [cohortId, accountId, nowIso()]);
  await audit(actor, 'member.remove', 'cohort', cohortId, { account: accountId });
}

/** Interview Sprint for qualifiers only (§18.2, D23): the TPO/admin grants it per student. */
export async function grantAddon(actor: string, cohortId: string, accountIds: string[], addon: string) {
  const c = await getCohort(cohortId);
  if (!c) throw new PpError(404, 'Cohort not found.');
  if (!c.addons.includes(addon)) throw new PpError(400, 'This cohort has not bought that add-on.');
  let n = 0;
  for (const id of accountIds) {
    const e = (await q(`SELECT id, addons FROM pp_entitlement WHERE account_id=$1 AND ref_id=$2`, [id, c.id])).rows[0];
    if (!e) continue;
    const set = new Set<string>(j(e.addons, []));
    set.add(addon);
    await q(`UPDATE pp_entitlement SET addons=$2 WHERE id=$1`, [e.id, JSON.stringify([...set])]);
    n++;
  }
  await audit(actor, 'addon.grant', 'cohort', c.id, { addon, n });
  return { granted: n };
}

export async function setPasswordWithInvite(token: string, password: string) {
  const r = await q(`SELECT id, invite_expires FROM pp_account WHERE invite_hash=$1`, [sha(String(token || ''))]);
  const a = r.rows[0];
  if (!a || !a.invite_expires || a.invite_expires < nowIso()) throw new PpError(400, 'This link has expired or was already used. Ask for a new one.');
  const { hashPassword } = await import('./auth');
  await q(`UPDATE pp_account SET password_hash=$2, invite_hash='', invite_expires='', token_version=token_version+1 WHERE id=$1`, [a.id, await hashPassword(password)]);
  await q(`UPDATE pp_session SET revoked_at=$2 WHERE account_id=$1 AND revoked_at=''`, [a.id, nowIso()]);
  return { ok: true };
}

// ===========================================================================
// Student context: who am I in which programme
// ===========================================================================

export interface StudentCtx {
  accountId: string;
  programme: Programme;
  cohort: any | null;
  member: any | null;
  tier: string;
  role: string;
  week: number;
  today: string;
  addons: string[];
}

export async function myProgrammes(accountId: string) {
  const now = nowIso();
  const ents = (await q(`SELECT e.*, p.slug, p.name, p.company, p.status AS p_status FROM pp_entitlement e JOIN pp_programme p ON p.id=e.programme_id WHERE e.account_id=$1`, [accountId])).rows;
  const out = new Map<string, any>();
  for (const e of ents) {
    const ctx = await entCtx(e);
    const ok = entitlementActive({ ...e, addons: j(e.addons, []) }, now, ctx);
    const prev = out.get(e.programme_id);
    if (!prev || (ok && !prev.active)) out.set(e.programme_id, { slug: e.slug, name: e.name, company: e.company, active: ok, valid_until: e.valid_until, source: e.source });
  }
  return [...out.values()];
}

async function entCtx(e: any) {
  if (e.source !== 'college' && e.source !== 'trial') return undefined;
  const c = (await q(`SELECT status FROM pp_cohort WHERE id=$1`, [e.ref_id])).rows[0];
  const m = (await q(`SELECT removed_at FROM pp_member WHERE cohort_id=$1 AND account_id=$2`, [e.ref_id, e.account_id])).rows[0];
  return { cohortStatus: c?.status || 'ended', memberRemoved: !m || !!m.removed_at };
}

/** Throws 403 unless the account may see this programme right now (§17.2). */
export async function studentCtx(accountId: string, slug: string): Promise<StudentCtx> {
  const p = await getProgramme(slug);
  if (!p || p.status === 'archived') throw new PpError(404, 'Programme not found.');
  const now = nowIso();
  const ents = (await q(`SELECT * FROM pp_entitlement WHERE account_id=$1 AND programme_id=$2`, [accountId, p.id])).rows;
  const checked = [];
  for (const e of ents) {
    const ee = { ...e, addons: j(e.addons, []) };
    checked.push({ e: ee, ok: entitlementActive(ee, now, await entCtx(e)) });
  }
  const live = checked.filter((x) => x.ok);
  if (!live.length) throw new PpError(403, 'Your access to this programme has ended. Contact your TPO, or buy it on tieedu.in.', 'no_access');
  const addons = [...new Set(live.flatMap((x) => x.e.addons as string[]))];
  // Prefer the college cohort; fall back to any cohort (direct buyers sit in TiEEdu Direct).
  const mem = (await q(
    `SELECT m.*, c.starts_on, c.status AS c_status FROM pp_member m JOIN pp_cohort c ON c.id=m.cohort_id WHERE m.account_id=$1 AND m.programme_id=$2 AND m.removed_at='' ORDER BY (c.kind='college') DESC, m.joined_at`,
    [accountId, p.id]
  )).rows[0] || null;
  const cohort = mem ? await getCohort(mem.cohort_id) : null;
  const today = istToday();
  const week = cohort ? Math.min(p.config.weeks, currentWeek(cohort.starts_on, today)) : p.config.weeks;
  return { accountId, programme: p, cohort, member: mem, tier: mem?.tier || '', role: mem?.role_key || '', week, today, addons };
}

/**
 * The syllabus rows this student may see. Core rows need the 'core' right and
 * open week by week; add-on rows (e.g. Interview Sprint) need that add-on and
 * open all at once.
 */
async function visibleSyllabus(ctx: StudentCtx, section: string | null = null) {
  const rows = await getSyllabus(ctx.programme.id);
  const tier = ctx.tier || tierFor(ctx.programme.config, null);
  return rows
    .filter((r: any) => (section === null ? true : (r.addon || '') === section))
    .filter((r: any) => ctx.addons.includes(r.addon || 'core'))
    .map((r: any) => {
      const week = r.addon ? 0 : r.week;
      return { ...r, open: itemVisible({ ...r, week }, tier, ctx.role, r.addon ? 99 : ctx.week), mine: itemVisible({ ...r, week: 0 }, tier, ctx.role, 99) };
    })
    .filter((r: any) => r.mine);
}

export async function sectionView(ctx: StudentCtx, addon: string) {
  if (!ctx.addons.includes(addon)) {
    const label = ctx.programme.config.addons.find((a) => a.key === addon)?.label || 'This add-on';
    return { locked: true, label, items: [] };
  }
  const rows = await visibleSyllabus(ctx, addon);
  const done = new Map((await q(`SELECT item_id, score FROM pp_progress WHERE account_id=$1 AND programme_id=$2`, [ctx.accountId, ctx.programme.id])).rows.map((r) => [r.item_id, r.score]));
  return {
    locked: false,
    label: ctx.programme.config.addons.find((a) => a.key === addon)?.label || addon,
    items: rows.map((i: any) => ({ id: i.item_id, kind: i.kind, title: i.title, minutes: i.minutes, done: done.has(i.item_id), score: done.get(i.item_id) ?? null })),
  };
}

export async function trainView(ctx: StudentCtx) {
  const rows = await visibleSyllabus(ctx, '');
  const done = new Map((await q(`SELECT item_id, score FROM pp_progress WHERE account_id=$1 AND programme_id=$2`, [ctx.accountId, ctx.programme.id])).rows.map((r) => [r.item_id, r.score]));
  const weeks: any[] = [];
  for (let w = 0; w <= ctx.programme.config.weeks; w++) {
    const items = rows.filter((r: any) => r.week === w);
    if (!items.length) continue;
    const open = w <= ctx.week;
    weeks.push({
      week: w,
      title: ctx.programme.config.week_titles?.[w] || '',
      opens_on: !open && ctx.cohort ? new Date(Date.parse(ctx.cohort.starts_on + 'T00:00:00Z') + w * 7 * 86_400_000).toISOString().slice(0, 10) : null,
      open,
      total: items.length,
      done: items.filter((i: any) => done.has(i.item_id)).length,
      // A locked week shows only counts, never titles (no bulk preview of content).
      items: open ? items.map((i: any) => ({ id: i.item_id, kind: i.kind, title: i.title, minutes: i.minutes, tier: i.tier, summary: i.summary || '', done: done.has(i.item_id), score: done.get(i.item_id) ?? null })) : [],
    });
  }
  const open = weeks.filter((w) => w.open);
  return { week: ctx.week, weeks_total: ctx.programme.config.weeks, tier: ctx.tier, weeks, done: open.reduce((n, w) => n + w.done, 0), total: open.reduce((n, w) => n + w.total, 0) };
}

/** One lesson/problem/quiz with watermark + scraping guard (§17.4). */
export async function openItem(ctx: StudentCtx, itemId: string, viewer: { name: string; roll_no: string; email: string }) {
  const rows = await visibleSyllabus(ctx);
  const row = rows.find((r: any) => r.item_id === itemId);
  if (!row || !row.open) throw new PpError(404, 'This lesson is not open for you yet.');
  const since = new Date(Date.now() - SCRAPE_WINDOW_MIN * 60_000).toISOString();
  const n = Number((await q(`SELECT COUNT(*) AS n FROM pp_view WHERE account_id=$1 AND at > $2`, [ctx.accountId, since])).rows[0].n);
  if (isScraping(n)) {
    const flagged = (await q(`SELECT 1 FROM pp_flag WHERE account_id=$1 AND kind='scraping' AND at > $2`, [ctx.accountId, since])).rows.length;
    if (!flagged) await q(`INSERT INTO pp_flag (id, account_id, kind, detail, at) VALUES ($1,$2,'scraping',$3,$4)`, [newId('fl'), ctx.accountId, JSON.stringify({ views: n, window_min: SCRAPE_WINDOW_MIN }), nowIso()]);
    throw new PpError(429, 'You are opening pages very fast. Take a short break and try again in a few minutes.', 'slow_down');
  }
  const item = await getItem(itemId);
  if (!item) throw new PpError(404, 'Not found.');
  const secret = ppMarkSecret();
  const wm = watermarkCode(secret, ctx.accountId, itemId, ctx.today);
  await q(`INSERT INTO pp_view (id, account_id, item_id, wm, at) VALUES ($1,$2,$3,$4,$5)`, [newId('vw'), ctx.accountId, itemId, wm, nowIso()]);
  const prog = (await q(`SELECT status, score FROM pp_progress WHERE account_id=$1 AND item_id=$2`, [ctx.accountId, itemId])).rows[0];
  const data = { ...item.data };
  // Hidden tests never leave the server; solutions only after an attempt.
  delete data.hidden_tests;
  if (!prog) delete data.solution;
  if (item.kind === 'quiz') {
    data.questions = (data.questions || []).map((x: any) => ({ q: x.q, options: x.options, ...(prog ? { answer: x.answer, why: x.why || '' } : {}) }));
  }
  return {
    id: item.id, kind: item.kind, title: item.title, minutes: item.minutes, week: row.week,
    body_md: markText(item.body_md || '', ctx.accountId, secret),
    video_url: item.video_url ? `/api/pp/me/${encodeURIComponent(ctx.programme.slug)}/video/${encodeURIComponent(item.id)}` : '',
    data,
    done: !!prog, score: prog?.score ?? null,
    watermark: { name: viewer.name, roll: viewer.roll_no || viewer.email, code: wm, day: ctx.today },
    week_title: row.addon ? '' : ctx.programme.config.week_titles?.[row.week] || '',
    section: row.addon || '',
    ...positionOf(rows, row),
  };
}

function positionOf(rows: any[], row: any) {
  const same = rows.filter((r: any) => r.open && (r.addon || '') === (row.addon || '') && (row.addon ? true : r.week === row.week));
  const i = same.findIndex((r: any) => r.item_id === row.item_id);
  const nx = same[i + 1] || null;
  return { position: { index: i + 1, total: same.length }, next: nx ? { id: nx.item_id, kind: nx.kind, title: nx.title, minutes: nx.minutes } : null };
}

export async function markItem(ctx: StudentCtx, itemId: string, body: any) {
  const rows = await visibleSyllabus(ctx);
  const row = rows.find((r: any) => r.item_id === itemId && r.open);
  if (!row) throw new PpError(404, 'This lesson is not open for you yet.');
  const item = await getItem(itemId);
  let score: number | null = null;
  if (item!.kind === 'quiz') {
    const qs = item!.data.questions || [];
    const ans = Array.isArray(body?.answers) ? body.answers : [];
    if (!qs.length) throw new PpError(400, 'This quiz has no questions yet.');
    const right = qs.filter((x: any, i: number) => Number(ans[i]) === x.answer).length;
    score = Math.round((right / qs.length) * 100);
  }
  await q(
    `INSERT INTO pp_progress (account_id, item_id, programme_id, status, score, at) VALUES ($1,$2,$3,'done',$4,$5)
     ON CONFLICT (account_id, item_id) DO UPDATE SET score = GREATEST(COALESCE(pp_progress.score, 0), COALESCE($4, 0)), at=$5`,
    [ctx.accountId, itemId, ctx.programme.id, score, nowIso()]
  );
  return { ok: true, score };
}

// ===========================================================================
// Tests on exam.tieedu.in (§16.4)
// ===========================================================================

export async function createTest(actor: string, body: any) {
  const p = await getProgramme(String(body?.programme_id || ''));
  if (!p) throw new PpError(404, 'Programme not found.');
  const kind = ['diagnostic', 'quiz', 'weekly', 'mock', 'grand', 'interview'].includes(body?.kind) ? body.kind : 'weekly';
  const title = String(body?.title || '').trim().slice(0, 160);
  if (!title) throw new PpError(400, 'Title is needed.');
  const examRef = String(body?.exam_ref || '').trim();
  if (examRef && !/^[A-Za-z0-9_-]{8,64}$/.test(examRef)) throw new PpError(400, 'Paste the exam id from TiEEdu Exam (Exams → the test → its id).');
  const id = newId('ts');
  await q(
    `INSERT INTO pp_test (id, programme_id, cohort_id, title, kind, week, exam_ref, opens_at, closes_at, addon, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, p.id, String(body?.cohort_id || ''), title, kind, Math.max(0, Number(body?.week) || 0), examRef, String(body?.opens_at || ''), String(body?.closes_at || ''), kind === 'interview' ? String(body?.addon || 'interview') : String(body?.addon || ''), nowIso()]
  );
  await audit(actor, 'test.create', 'test', id, { kind });
  return (await q(`SELECT * FROM pp_test WHERE id=$1`, [id])).rows[0];
}

export async function listTests(programmeId: string) {
  return (await q(`SELECT * FROM pp_test WHERE programme_id=$1 ORDER BY week, opens_at, created_at`, [programmeId])).rows;
}

export async function testsView(ctx: StudentCtx) {
  const now = nowIso();
  const tests = (await listTests(ctx.programme.id)).filter((t: any) => !t.cohort_id || t.cohort_id === ctx.cohort?.id);
  const results = new Map((await q(`SELECT * FROM pp_result WHERE account_id=$1`, [ctx.accountId])).rows.map((r) => [r.test_id, r]));
  return tests.map((t: any) => {
    const res = results.get(t.id);
    const locked = !ctx.addons.includes(t.addon || 'core');
    const state = res ? 'done' : t.opens_at && now < t.opens_at ? 'upcoming' : t.closes_at && now > t.closes_at ? 'closed' : 'open';
    return {
      id: t.id, title: t.title, kind: t.kind, week: t.week, opens_at: t.opens_at, closes_at: t.closes_at,
      state: locked ? 'locked' : state, addon: t.addon || null, on_exam_portal: !!t.exam_ref,
      result: res ? { pct: res.pct, at: res.at, flagged: res.flagged, parts: (j(res.detail, {}).parts || []) as { title: string; state: 'full' | 'partial' | 'none' }[] } : null,
    };
  });
}

/** Exam sections → per-problem state for the Test tab (full / partial / none). */
function cleanParts(sections: any[] | null | undefined) {
  return (Array.isArray(sections) ? sections : []).slice(0, 20).map((x: any, i: number) => {
    const score = Number(x?.score) || 0;
    const max = Number(x?.max) || 0;
    return { title: String(x?.title || `Part ${i + 1}`).slice(0, 80), state: max > 0 && score >= max ? 'full' : score > 0 ? 'partial' : 'none' };
  });
}

/** The prep drive id on the bridge: launches carry drive_id = PP_DRIVE, test_id = pp_test.id. */
export const PP_DRIVE = '__prep_programme__';

export async function prepareLaunch(ctx: StudentCtx, testId: string) {
  const t = (await q(`SELECT * FROM pp_test WHERE id=$1 AND programme_id=$2`, [testId, ctx.programme.id])).rows[0];
  if (!t || (t.cohort_id && t.cohort_id !== ctx.cohort?.id)) throw new PpError(404, 'Test not found.');
  if (!ctx.addons.includes(t.addon || 'core')) throw new PpError(403, 'This test is part of an add-on you have not unlocked.', 'addon');
  const now = nowIso();
  if (t.opens_at && now < t.opens_at) throw new PpError(409, 'This test has not opened yet.');
  if (t.closes_at && now > t.closes_at) throw new PpError(409, 'This test has closed.');
  if ((await q(`SELECT 1 FROM pp_result WHERE test_id=$1 AND account_id=$2`, [t.id, ctx.accountId])).rows.length) throw new PpError(409, 'You have already taken this test.');
  if (!t.exam_ref) throw new PpError(409, 'This test is not linked to TiEEdu Exam yet. Tell your trainer.');
  return t;
}

/** Result from the exam bridge (idempotent on the test + account). */
export async function recordResult(accountId: string, testId: string, r: { provider_attempt_id?: string; score: number | null; max_score: number | null; pct: number | null; flagged?: boolean; source?: string; sections?: any[] | null }) {
  const t = (await q(`SELECT * FROM pp_test WHERE id=$1`, [testId])).rows[0];
  if (!t) return { status: 'failed', error: 'unknown test' };
  let pct = r.pct;
  if ((pct === null || !Number.isFinite(pct)) && r.score !== null && r.max_score) pct = (r.score / r.max_score) * 100;
  if (pct === null || !Number.isFinite(pct)) return { status: 'failed', error: 'no score' };
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  const ins = await q(
    `INSERT INTO pp_result (test_id, account_id, provider_attempt_id, score, max_score, pct, flagged, source, at, detail) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (test_id, account_id) DO NOTHING RETURNING test_id`,
    [testId, accountId, r.provider_attempt_id || '', r.score, r.max_score, p, !!r.flagged, r.source || 'exam', nowIso(), JSON.stringify({ parts: cleanParts(r.sections) })]
  );
  if (!ins.rows.length) return { status: 'processed', duplicate: true };
  // The diagnostic sets the tier (§5.1).
  if (t.kind === 'diagnostic') {
    const prog = await getProgramme(t.programme_id);
    if (prog) await q(`UPDATE pp_member SET tier=$3 WHERE account_id=$1 AND programme_id=$2 AND (tier='' OR tier IS NULL)`, [accountId, t.programme_id, tierFor(prog.config, p)]);
  }
  return { status: 'processed' };
}

// ===========================================================================
// Readiness for one student or a whole cohort (§5.4)
// ===========================================================================

async function readinessInputs(programme: Programme, accountIds: string[], startsOn: string, today: string, tierOf: Map<string, string>, roleOf: Map<string, string>, cutoffIso?: string) {
  if (!accountIds.length) return new Map<string, any>();
  const syl = await getSyllabus(programme.id);
  const week = Math.min(programme.config.weeks, currentWeek(startsOn, today));
  const ids = accountIds;
  const before = (r: any) => !cutoffIso || r.at < cutoffIso;
  const prog = (await q(`SELECT account_id, item_id, score, at FROM pp_progress WHERE programme_id=$1 AND account_id = ANY($2)`, [programme.id, ids])).rows.filter(before);
  const res = (await q(`SELECT r.account_id, r.pct, r.at, t.kind FROM pp_result r JOIN pp_test t ON t.id=r.test_id WHERE t.programme_id=$1 AND r.account_id = ANY($2) ORDER BY r.at`, [programme.id, ids])).rows.filter(before);
  const out = new Map<string, any>();
  for (const id of ids) {
    const tier = tierOf.get(id) || tierFor(programme.config, null);
    const vis = syl.filter((r: any) => !r.addon && itemVisible(r, tier, roleOf.get(id) || '', week));
    const mine = prog.filter((p) => p.account_id === id);
    const doneIds = new Map(mine.map((p) => [p.item_id, p.score]));
    const quizzes = vis.filter((r: any) => r.kind === 'quiz');
    const problems = vis.filter((r: any) => r.kind === 'problem');
    const results = res.filter((r) => r.account_id === id).map((r) => ({ kind: r.kind, pct: Number(r.pct), at: r.at }));
    const active = new Set<string>([...mine.map((p) => istToday(Date.parse(p.at))), ...results.map((r) => istToday(Date.parse(r.at)))]);
    out.set(id, {
      results,
      quizzesReleased: quizzes.length,
      quizzesPassed: quizzes.filter((r: any) => Number(doneIds.get(r.item_id) ?? -1) >= 60).length,
      problemsReleased: problems.length,
      problemsDone: problems.filter((r: any) => doneIds.has(r.item_id)).length,
      activeDays: [...active],
      today,
      daysInProgramme: Math.max(0, daysBetween(startsOn, today)),
    });
  }
  return out;
}

export async function trackView(ctx: StudentCtx) {
  const startsOn = ctx.cohort?.starts_on || ctx.today;
  const inputs = await readinessInputs(ctx.programme, [ctx.accountId], startsOn, ctx.today, new Map([[ctx.accountId, ctx.tier]]), new Map([[ctx.accountId, ctx.role]]));
  const input = inputs.get(ctx.accountId);
  const r = computeReadiness(ctx.programme.config, input);
  const tests = await testsView(ctx);
  return {
    readiness: r,
    target: nextBandTarget(ctx.programme.config, input, r.score),
    rank: await batchRank(ctx),
    bands: ctx.programme.config.readiness.bands,
    tier: ctx.tier ? ctx.programme.config.tiers.find((t) => t.key === ctx.tier) || null : null,
    history: input.results,
    tests: tests.filter((t: any) => t.result),
    active_days: input.activeDays.sort(),
  };
}

/**
 * The next band up and the mock score that would reach it, if one mock can
 * (plan §5.4: "what raises your score fastest", made concrete).
 */
export function nextBandTarget(config: ProgrammeConfig, input: any, score: number | null) {
  const bands = [...config.readiness.bands].sort((a, b) => a.min - b.min);
  const next = bands.find((b) => score !== null && b.min > score) || (score === null ? bands.find((b) => b.min > 0) : null);
  if (!next) return null;
  const hasMockPart = config.readiness.parts.some((p) => p.key === 'tests');
  let mockPct: number | null = null;
  if (hasMockPart) {
    for (let pct = 0; pct <= 100; pct += 5) {
      const r = computeReadiness(config, { ...input, results: [...input.results, { kind: 'weekly', pct, at: '9999' }] });
      if (r.score !== null && r.score >= next.min) { mockPct = pct; break; }
    }
  }
  return { band: next.label, min: next.min, points: score === null ? null : next.min - score, mock_pct: mockPct };
}

/**
 * The student's rank in their own batch by readiness (names of others never
 * leave the server), and how it moved over the last 7 days.
 */
export async function batchRank(ctx: StudentCtx): Promise<{ rank: number; total: number; change: number | null } | null> {
  if (!ctx.cohort) return null;
  const members = (await q(`SELECT account_id, tier, role_key FROM pp_member WHERE cohort_id=$1 AND removed_at=''`, [ctx.cohort.id])).rows;
  if (members.length < 2) return null;
  const ids = members.map((m) => m.account_id);
  const tierOf = new Map(members.map((m) => [m.account_id, m.tier]));
  const roleOf = new Map(members.map((m) => [m.account_id, m.role_key]));
  const rankAt = async (today: string, cutoff?: string) => {
    const inputs = await readinessInputs(ctx.programme, ids, ctx.cohort.starts_on, today, tierOf, roleOf, cutoff);
    const scores = ids.map((id) => ({ id, s: computeReadiness(ctx.programme.config, inputs.get(id)).score }));
    const mine = scores.find((x) => x.id === ctx.accountId)?.s ?? null;
    if (mine === null) return null;
    return 1 + scores.filter((x) => x.s !== null && (x.s as number) > mine).length;
  };
  const now = await rankAt(ctx.today);
  if (now === null) return null;
  const weekAgo = new Date(Date.parse(ctx.today + 'T00:00:00Z') - 7 * 86_400_000);
  const then = await rankAt(weekAgo.toISOString().slice(0, 10), weekAgo.toISOString());
  return { rank: now, total: members.length, change: then === null ? null : then - now };
}

// ===========================================================================
// Profile and photo (redesign, 2026-12-10)
// ===========================================================================

const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
export const PHOTO_MAX_BYTES = 350_000;

export async function getProfile(accountId: string) {
  const a = (await q(`SELECT id, email, name, roll_no, branch, phone, college_id, linkedin, github, code_lang, photo_updated_at FROM pp_account WHERE id=$1`, [accountId])).rows[0];
  if (!a) throw new PpError(404, 'Account not found.');
  const college = a.college_id ? (await q(`SELECT name FROM pp_cohort WHERE college_id=$1 AND kind='college' ORDER BY created_at DESC LIMIT 1`, [a.college_id])).rows[0]?.name || '' : '';
  return { ...a, college_label: college.split(' · ')[0] || '', has_photo: !!a.photo_updated_at };
}

const cleanUrl = (v: unknown, host: string) => {
  const s = String(v ?? '').trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').slice(0, 120);
  if (!s) return '';
  if (!s.toLowerCase().startsWith(host)) throw new PpError(400, `Use a ${host} link.`);
  return s;
};

export async function updateProfile(accountId: string, body: any) {
  const phone = String(body?.phone ?? '').replace(/[^0-9+ ]/g, '').trim().slice(0, 16);
  const lang = ['', 'C++', 'Java', 'Python'].includes(body?.code_lang) ? body.code_lang : '';
  await q(`UPDATE pp_account SET phone=$2, linkedin=$3, github=$4, code_lang=$5 WHERE id=$1`, [
    accountId, phone, cleanUrl(body?.linkedin, 'linkedin.com'), cleanUrl(body?.github, 'github.com'), lang,
  ]);
  return getProfile(accountId);
}

/** The browser resizes and crops; the server only checks type and size. */
export async function setPhoto(accountId: string, dataUrl: unknown) {
  const m = PHOTO_RE.exec(String(dataUrl || ''));
  if (!m) throw new PpError(400, 'Use a JPG, PNG or WebP picture.');
  const bytes = Math.floor((m[2].length * 3) / 4);
  if (bytes > PHOTO_MAX_BYTES) throw new PpError(400, 'That picture is too large. Try a smaller one.');
  await q(`UPDATE pp_account SET photo=$2, photo_updated_at=$3 WHERE id=$1`, [accountId, String(dataUrl), nowIso()]);
  return { ok: true, updated_at: nowIso() };
}

export async function removePhoto(accountId: string) {
  await q(`UPDATE pp_account SET photo='', photo_updated_at='' WHERE id=$1`, [accountId]);
  return { ok: true };
}

export async function photoOf(accountId: string): Promise<{ type: string; body: Buffer } | null> {
  const a = (await q(`SELECT photo FROM pp_account WHERE id=$1`, [accountId])).rows[0];
  const m = a && PHOTO_RE.exec(a.photo || '');
  return m ? { type: `image/${m[1]}`, body: Buffer.from(m[2], 'base64') } : null;
}

/** May this college see this student's photo? Only if the student is in one of its batches. */
export async function accountInCollege(accountId: string, collegeId: string) {
  return (await q(`SELECT 1 FROM pp_member m JOIN pp_cohort c ON c.id=m.cohort_id WHERE m.account_id=$1 AND c.college_id=$2 AND c.kind='college' AND m.removed_at=''`, [accountId, collegeId])).rows.length > 0;
}

export async function todayView(ctx: StudentCtx) {
  const train = await trainView(ctx);
  const thisWeek = train.weeks.find((w: any) => w.week === ctx.week) || null;
  const tests = await testsView(ctx);
  // Core tests first: an open mock beats an open mock interview.
  const core = tests.filter((t: any) => t.kind !== 'interview');
  const nextTest = core.find((t: any) => t.state === 'open') || core.find((t: any) => t.state === 'upcoming') || tests.find((t: any) => t.state === 'open') || null;
  const track = await trackView(ctx);
  const tier = ctx.programme.config.tiers.find((t) => t.key === ctx.tier) || null;
  const dl = daysLeft(ctx.programme.config, ctx.today);
  const reg = ctx.programme.config.dates.find((d) => d.key === 'registration');
  // Streak: consecutive active days ending today or yesterday.
  const days = new Set(track.active_days);
  let streak = 0;
  for (let k = days.has(ctx.today) ? 0 : 1; k < 400; k++) {
    const d = new Date(Date.parse(ctx.today + 'T00:00:00Z') - k * 86_400_000).toISOString().slice(0, 10);
    if (!days.has(d)) break;
    streak++;
  }
  const todo = (thisWeek?.items || []).filter((i: any) => !i.done).slice(0, Math.max(3, tier?.daily_quota || 3));
  return {
    programme: { slug: ctx.programme.slug, name: ctx.programme.name, company: ctx.programme.company, disclaimer: ctx.programme.disclaimer },
    countdown: dl,
    week: ctx.week, weeks: ctx.programme.config.weeks,
    tier, daily_quota: tier?.daily_quota || 3,
    this_week: thisWeek ? { done: thisWeek.done, total: thisWeek.total } : null,
    todo, next_test: nextTest, streak,
    readiness: track.readiness,
    target: track.target,
    rank: track.rank,
    week_title: ctx.programme.config.week_titles?.[Math.max(0, ctx.week)] || '',
    last_mock: [...track.history].reverse().find((h: any) => ['weekly', 'mock', 'grand'].includes(h.kind))?.pct ?? null,
    registration: reg ? { label: reg.label, date: reg.date, done: !!ctx.member?.registered_ext } : null,
    addons: ctx.addons,
    sections: ctx.programme.config.addons.map((a) => ({ key: a.key, label: a.label, unlocked: ctx.addons.includes(a.key) })),
  };
}

export async function markRegistered(ctx: StudentCtx, note: string) {
  if (!ctx.member) throw new PpError(409, 'You are not in a batch for this programme.');
  await q(`UPDATE pp_member SET registered_ext=$3 WHERE cohort_id=$1 AND account_id=$2`, [ctx.member.cohort_id, ctx.accountId, `${nowIso()} ${String(note || '').slice(0, 200)}`.trim()]);
  return { ok: true };
}

/** A cohort's progress table — used by Network Control and the college TPO (§6). */
export async function cohortProgress(cohortId: string) {
  const c = await getCohort(cohortId);
  if (!c) throw new PpError(404, 'Cohort not found.');
  const p = (await getProgramme(c.programme_id))!;
  const today = istToday();
  const members = (await q(
    `SELECT m.account_id, m.tier, m.role_key, m.registered_ext, m.joined_at, a.photo_updated_at, a.name, a.email, a.roll_no, a.branch, a.last_login_at
       FROM pp_member m JOIN pp_account a ON a.id=m.account_id WHERE m.cohort_id=$1 AND m.removed_at='' ORDER BY a.name`,
    [c.id]
  )).rows;
  const ids = members.map((m) => m.account_id);
  const inputs = await readinessInputs(p, ids, c.starts_on, today, new Map(members.map((m) => [m.account_id, m.tier])), new Map(members.map((m) => [m.account_id, m.role_key])));
  const tests = (await listTests(p.id)).filter((t: any) => (!t.cohort_id || t.cohort_id === c.id) && ['weekly', 'mock', 'grand'].includes(t.kind));
  const closedMocks = tests.filter((t: any) => t.closes_at && t.closes_at < nowIso()).sort((a: any, b: any) => (a.closes_at < b.closes_at ? -1 : 1));
  const lastMock = closedMocks[closedMocks.length - 1] || null;
  // Only this batch's members count (a programme-wide mock has results from every batch).
  const memberIds = new Set(ids);
  const tookLast = lastMock ? new Set((await q(`SELECT account_id FROM pp_result WHERE test_id=$1`, [lastMock.id])).rows.map((r) => r.account_id).filter((id) => memberIds.has(id))) : null;
  const reg = p.config.dates.find((d) => d.key === 'registration');
  const rows = members.map((m) => {
    const inp = inputs.get(m.account_id);
    const r = computeReadiness(p.config, inp);
    // Score drop: readiness with vs without the newest mock.
    let drop = 0;
    const mocks = inp.results.filter((x: any) => ['weekly', 'mock', 'grand'].includes(x.kind));
    if (mocks.length >= 2 && r.score !== null) {
      const before = computeReadiness(p.config, { ...inp, results: inp.results.filter((x: any) => x !== mocks[mocks.length - 1]) });
      if (before.score !== null) drop = Math.max(0, before.score - r.score);
    }
    const lastActive = inp.activeDays.sort().pop() || null;
    return {
      account_id: m.account_id, name: m.name, email: m.email, roll_no: m.roll_no, branch: m.branch, tier: m.tier, role: m.role_key, photo_v: m.photo_updated_at || null,
      score: r.score, band: r.band, parts: r.parts.map((x) => ({ key: x.key, value: x.value })),
      last_active: lastActive, registered: !!m.registered_ext, last_login: m.last_login_at,
      alerts: alertsFor({ lastActiveDay: lastActive, today, missedLastMock: !!tookLast && !tookLast.has(m.account_id) && (!m.joined_at || m.joined_at < lastMock.closes_at), scoreDrop: drop, registeredExt: !!m.registered_ext, registrationDue: reg?.date || null }),
    };
  });
  const bands = p.config.readiness.bands.map((b) => ({ ...b, count: rows.filter((r) => r.band?.key === b.key).length }));
  const scored = rows.filter((r) => r.score !== null);
  return {
    cohort: { id: c.id, name: c.name, kind: c.kind, starts_on: c.starts_on, ends_on: c.ends_on, seats: c.seats, status: c.status, addons: c.addons, addon_scope: c.addon_scope, target: c.target },
    programme: { id: p.id, slug: p.slug, name: p.name, company: p.company, weeks: p.config.weeks, tiers: p.config.tiers },
    week: Math.min(p.config.weeks, currentWeek(c.starts_on, today)),
    countdown: daysLeft(p.config, today),
    totals: {
      students: rows.length,
      scored: scored.length,
      avg: scored.length ? Math.round(scored.reduce((n, r) => n + (r.score as number), 0) / scored.length) : null,
      registered: rows.filter((r) => r.registered).length,
      attention: rows.filter((r) => r.alerts.length).length,
      last_mock_turnout: lastMock && rows.length ? Math.round(((tookLast?.size || 0) / rows.length) * 100) : null,
    },
    bands,
    tiers: p.config.tiers.map((t) => ({ key: t.key, label: t.label, count: rows.filter((r) => r.tier === t.key).length })),
    students: rows,
  };
}

// ===========================================================================
// Pricing, public page, checkout (§17.3, §18)
// ===========================================================================

const rowPlan = (p: any) => ({ ...p, price_paise: Number(p.price_paise), validity_days: Number(p.validity_days), min_seats: Number(p.min_seats), features: j(p.features, []), volume: j(p.volume, []) });

export async function listPlans(programmeId: string) {
  return (await q(`SELECT * FROM pp_plan WHERE programme_id=$1 ORDER BY audience, kind DESC, position`, [programmeId])).rows.map(rowPlan);
}

export async function upsertPlan(actor: string, programmeId: string, body: any, id?: string) {
  const p = await getProgramme(programmeId);
  if (!p) throw new PpError(404, 'Programme not found.');
  const audience = ['university', 'individual'].includes(body?.audience) ? body.audience : null;
  const kind = ['plan', 'addon'].includes(body?.kind) ? body.kind : null;
  if (!audience || !kind) throw new PpError(400, 'Audience (university/individual) and kind (plan/addon) are needed.');
  const key = String(body?.key || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const name = String(body?.name || '').trim().slice(0, 80);
  if (!key || !name) throw new PpError(400, 'Key and name are needed.');
  const price = Math.round(Number(body?.price_paise));
  if (!Number.isFinite(price) || price < 0) throw new PpError(400, 'Price must be 0 or more (in paise).');
  const volume = (Array.isArray(body?.volume) ? body.volume : []).map((v: any) => ({ min: Math.max(1, Math.round(Number(v?.min) || 0)), price_paise: Math.max(0, Math.round(Number(v?.price_paise) || 0)) })).filter((v: any) => v.min > 1);
  const vals = [
    audience, kind, key, name, String(body?.blurb || '').slice(0, 300), JSON.stringify((Array.isArray(body?.features) ? body.features : []).map(String).slice(0, 20)),
    price, Math.max(0, Math.round(Number(body?.validity_days) || 0)), Math.max(0, Math.round(Number(body?.min_seats) || 0)), JSON.stringify(volume),
    body?.public_price !== false, body?.active !== false, Math.round(Number(body?.position) || 0), nowIso(),
  ];
  if (id) {
    const r = await q(
      `UPDATE pp_plan SET audience=$3, kind=$4, key=$5, name=$6, blurb=$7, features=$8, price_paise=$9, validity_days=$10, min_seats=$11, volume=$12, public_price=$13, active=$14, position=$15, updated_at=$16 WHERE id=$1 AND programme_id=$2 RETURNING id`,
      [id, p.id, ...vals]
    );
    if (!r.rows.length) throw new PpError(404, 'Plan not found.');
  } else {
    id = newId('pl');
    await q(
      `INSERT INTO pp_plan (id, programme_id, audience, kind, key, name, blurb, features, price_paise, validity_days, min_seats, volume, public_price, active, position, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [id, p.id, ...vals]
    );
  }
  await audit(actor, 'plan.save', 'plan', id!, { price });
  return rowPlan((await q(`SELECT * FROM pp_plan WHERE id=$1`, [id])).rows[0]);
}

/** The tieedu.in programme page (§17.3). University prices only if the owner made them public (D21). */
export async function publicProgramme(slug: string) {
  const p = await getProgramme(slug);
  if (!p || p.status !== 'published') throw new PpError(404, 'Programme not found.');
  const plans = (await listPlans(p.id)).filter((x) => x.active).map((x) => ({
    id: x.id, audience: x.audience, kind: x.kind, key: x.key, name: x.name, blurb: x.blurb, features: x.features,
    validity_days: x.validity_days, min_seats: x.audience === 'university' ? x.min_seats : undefined,
    price_paise: x.audience === 'individual' || x.public_price ? x.price_paise : null,
    volume: x.audience === 'university' && x.public_price ? x.volume : undefined,
  }));
  const c = p.config;
  return {
    slug: p.slug, name: p.name, company: p.company, tagline: p.tagline, disclaimer: p.disclaimer, landing: p.landing,
    dates: c.dates.filter((d) => d.date), roles: c.roles, rounds: c.rounds, weeks: c.weeks,
    tiers: c.tiers.map((t) => ({ key: t.key, label: t.label, target: t.target })),
    syllabus: (await getSyllabus(p.id)).reduce((acc: Record<number, number>, r: any) => ({ ...acc, [r.week]: (acc[r.week] || 0) + 1 }), {}),
    plans,
  };
}

export async function createLead(body: any) {
  const college = String(body?.college || '').trim().slice(0, 160);
  const contact = String(body?.contact_name || '').trim().slice(0, 120);
  const email = String(body?.email || '').trim().toLowerCase().slice(0, 160);
  if (!college || !contact || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new PpError(400, 'College, your name and a valid email are needed.');
  const id = newId('ld');
  const now = nowIso();
  await q(
    `INSERT INTO pp_lead (id, programme_id, college, contact_name, email, phone, city, students, message, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)`,
    [id, String(body?.programme_id || ''), college, contact, email, String(body?.phone || '').replace(/[^0-9+ -]/g, '').slice(0, 20), String(body?.city || '').slice(0, 80), Math.max(0, Math.min(100000, Number(body?.students) || 0)), String(body?.message || '').slice(0, 1000), now]
  );
  return { ok: true, id };
}

/** Quote + "your college already gives you this" check (§17.3). */
export async function startPurchase(slug: string, body: any) {
  const p = await getProgramme(slug);
  if (!p || p.status !== 'published') throw new PpError(404, 'Programme not found.');
  const email = String(body?.email || '').trim().toLowerCase();
  const name = String(body?.name || '').trim().slice(0, 120);
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new PpError(400, 'Your name and a valid email are needed.');
  const plans = await listPlans(p.id);
  const plan = plans.find((x) => x.id === body?.plan_id && x.active && x.audience === 'individual');
  if (!plan) throw new PpError(400, 'Pick a plan.');
  const addonIds: string[] = Array.isArray(body?.addon_ids) ? body.addon_ids.map(String) : [];
  const addons = plans.filter((x) => addonIds.includes(x.id) && x.active && x.audience === 'individual' && x.kind === 'addon' && x.id !== plan.id);
  const acc = (await q(`SELECT id FROM pp_account WHERE email=$1`, [email])).rows[0];
  if (acc && plan.kind === 'plan') {
    const covered = (await myProgrammes(acc.id)).find((x) => x.slug === p.slug && x.active && x.source === 'college');
    if (covered) throw new PpError(409, 'Your college already gives you this programme. Sign in on prep.tieedu.in or ask your TPO.', 'college_covers');
  }
  const qt = quote(plan as PlanRow, addons as PlanRow[], 1);
  if (qt.error) throw new PpError(400, qt.error);
  const id = newId('pu');
  await q(
    `INSERT INTO pp_purchase (id, email, name, phone, programme_id, plan_id, addon_ids, lines, amount_paise, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [id, email, name, String(body?.phone || '').replace(/[^0-9+]/g, '').slice(0, 15), p.id, plan.id, JSON.stringify(addons.map((a) => a.id)), JSON.stringify(qt.lines), qt.total_paise, nowIso()]
  );
  return { purchase_id: id, amount_paise: qt.total_paise, lines: qt.lines, plan: { id: plan.id, name: plan.name }, addons: addons.map((a) => ({ id: a.id, name: a.name })) };
}

export async function setPurchaseOrder(id: string, orderId: string, gateway: string) {
  await q(`UPDATE pp_purchase SET order_id=$2, gateway=$3 WHERE id=$1`, [id, orderId, gateway]);
}

/**
 * Paid → account + entitlement + TiEEdu Direct cohort (§17.3). Idempotent.
 * Returns a set-password token when the account has no password yet.
 */
export async function fulfilPurchase(purchaseId: string, paymentId: string) {
  const pu = (await q(`SELECT * FROM pp_purchase WHERE id=$1`, [purchaseId])).rows[0];
  if (!pu) throw new PpError(404, 'Purchase not found.');
  if (pu.status === 'paid') return { already: true, account_id: pu.account_id, invite: null as string | null };
  const p = (await getProgramme(pu.programme_id))!;
  const plans = await listPlans(p.id);
  const plan = plans.find((x) => x.id === pu.plan_id)!;
  const addonPlans = plans.filter((x) => j(pu.addon_ids, []).includes(x.id));
  const acc = await ensureAccount({ email: pu.email, name: pu.name, phone: pu.phone });
  const now = new Date();
  const primary = p.config.dates.find((d) => d.key === p.config.primary_date && d.date);
  // Validity: the plan's days, or (D18 default) until the main exam date + 30 days.
  const until = plan.validity_days > 0
    ? new Date(now.getTime() + plan.validity_days * 86_400_000)
    : primary ? new Date(Date.parse(primary.date + 'T23:59:59Z') + 30 * 86_400_000) : new Date(now.getTime() + 180 * 86_400_000);
  // 'core' = the main programme content; add-ons (e.g. 'interview') open their own sections.
  const addonKeys = [...(plan.kind === 'plan' ? ['core'] : []), ...addonPlans.map((a) => a.key), ...(plan.kind === 'addon' ? [plan.key] : [])];
  if (plan.kind === 'plan') {
    let direct = (await q(`SELECT id FROM pp_cohort WHERE programme_id=$1 AND kind='direct' AND status='active' ORDER BY created_at DESC`, [p.id])).rows[0];
    if (!direct) {
      const start = istToday();
      const c = await createCohort('system', { programme_id: p.id, kind: 'direct', name: `TiEEdu Direct · ${p.name}`, starts_on: start, ends_on: istToday(until.getTime()) });
      direct = { id: c!.id };
    }
    const c = await getCohort(direct.id);
    await addMember(c, acc.id);
  }
  // Add-ons bought alone extend an existing entitlement's add-ons.
  await grant(acc.id, p.id, 'purchase', pu.id, addonKeys, now.toISOString(), until.toISOString());
  await q(`UPDATE pp_purchase SET status='paid', payment_id=$2, paid_at=$3, account_id=$4 WHERE id=$1`, [pu.id, paymentId, now.toISOString(), acc.id]);
  await audit('system', 'purchase.paid', 'purchase', pu.id, { amount: Number(pu.amount_paise) });
  const invite = acc.hasPassword ? null : await issueInvite(acc.id);
  return { already: false, account_id: acc.id, invite };
}

// ===========================================================================
// Network Control (§7)
// ===========================================================================

export async function networkOverview() {
  const [progs, cohorts, accounts, purchases, leads, flags] = await Promise.all([
    q(`SELECT status, COUNT(*) AS n FROM pp_programme GROUP BY status`),
    listCohorts(),
    q(`SELECT COUNT(*) AS n FROM pp_account`),
    q(`SELECT status, COUNT(*) AS n, COALESCE(SUM(amount_paise),0) AS amt FROM pp_purchase GROUP BY status`),
    q(`SELECT stage, COUNT(*) AS n FROM pp_lead GROUP BY stage`),
    q(`SELECT COUNT(*) AS n FROM pp_flag WHERE resolved_at=''`),
  ]);
  const paid = purchases.rows.find((r) => r.status === 'paid');
  const colleges = cohorts.filter((c) => c.kind === 'college');
  return {
    programmes: Object.fromEntries(progs.rows.map((r) => [r.status, Number(r.n)])),
    colleges: colleges.length,
    active_colleges: colleges.filter((c) => c.status === 'active').length,
    students: Number(accounts.rows[0].n),
    college_fees_paise: colleges.reduce((n, c) => n + c.fee_paise, 0),
    college_paid_paise: colleges.reduce((n, c) => n + c.paid_paise, 0),
    individual: { count: Number(paid?.n || 0), revenue_paise: Number(paid?.amt || 0) },
    leads: Object.fromEntries(leads.rows.map((r) => [r.stage, Number(r.n)])),
    open_flags: Number(flags.rows[0].n),
    renewals_due: colleges.filter((c) => c.status === 'active' && daysBetween(istToday(), c.ends_on) <= 30).map((c) => ({ id: c.id, name: c.name, ends_on: c.ends_on })),
  };
}

export async function listPurchases(filter: { programme_id?: string; status?: string }) {
  const r = await q(
    `SELECT pu.*, p.name AS programme_name, pl.name AS plan_name FROM pp_purchase pu JOIN pp_programme p ON p.id=pu.programme_id LEFT JOIN pp_plan pl ON pl.id=pu.plan_id ORDER BY pu.created_at DESC LIMIT 2000`
  );
  const names = new Map((await q(`SELECT id, name FROM pp_plan`)).rows.map((x) => [x.id, x.name]));
  return r.rows
    .filter((x) => (!filter.programme_id || x.programme_id === filter.programme_id) && (!filter.status || x.status === filter.status))
    .map((x) => ({ ...x, amount_paise: Number(x.amount_paise), addons: j(x.addon_ids, []).map((id: string) => names.get(id) || id), lines: j(x.lines, []) }));
}

export async function listLeads() {
  return (await q(`SELECT * FROM pp_lead ORDER BY created_at DESC LIMIT 2000`)).rows;
}

const LEAD_STAGES = ['new', 'demo', 'proposal', 'signed', 'lost'];
export async function updateLead(actor: string, id: string, body: any) {
  const stage = LEAD_STAGES.includes(body?.stage) ? body.stage : null;
  const r = await q(`UPDATE pp_lead SET stage=COALESCE($2, stage), notes=COALESCE($3, notes), updated_at=$4 WHERE id=$1 RETURNING *`, [id, stage, body?.notes == null ? null : String(body.notes).slice(0, 2000), nowIso()]);
  if (!r.rows.length) throw new PpError(404, 'Lead not found.');
  await audit(actor, 'lead.update', 'lead', id, { stage });
  return r.rows[0];
}

export async function listFlags(open = true) {
  return (await q(
    `SELECT f.*, a.name, a.email, a.roll_no, a.college_id FROM pp_flag f JOIN pp_account a ON a.id=f.account_id ${open ? `WHERE f.resolved_at=''` : ''} ORDER BY f.at DESC LIMIT 500`
  )).rows.map((f) => ({ ...f, detail: j(f.detail, {}) }));
}

export async function resolveFlag(actor: string, id: string) {
  await q(`UPDATE pp_flag SET resolved_at=$2, resolved_by=$3 WHERE id=$1`, [id, nowIso(), actor]);
}

/** Leak tracer (§17.4): a watermark code, or pasted text carrying the hidden mark. */
export async function traceLeak(input: { code?: string; text?: string }) {
  const code = String(input.code || '').trim().toUpperCase();
  if (code) {
    const r = await q(`SELECT v.account_id, v.item_id, v.at, a.name, a.email, a.roll_no, a.college_id, i.title FROM pp_view v JOIN pp_account a ON a.id=v.account_id JOIN pp_item i ON i.id=v.item_id WHERE v.wm=$1 ORDER BY v.at LIMIT 20`, [code]);
    return { by: 'code', matches: r.rows };
  }
  const mark = readMark(String(input.text || ''));
  if (mark.length < 8) return { by: 'text', matches: [], note: 'No hidden mark found in this text (it may have been retyped or cleaned).' };
  const secret = ppMarkSecret();
  const accs = (await q(`SELECT id, name, email, roll_no, college_id FROM pp_account`)).rows;
  // 8 bits: several accounts can share a mark; the list is narrowed, not proven.
  return { by: 'text', mark, matches: accs.filter((a) => markFor(a.id, secret) === mark).slice(0, 50), note: 'The hidden mark narrows the list; check it with the visible watermark code where possible.' };
}

export async function revokeSessions(actor: string, accountId: string) {
  await q(`UPDATE pp_session SET revoked_at=$2 WHERE account_id=$1 AND revoked_at=''`, [accountId, nowIso()]);
  await q(`UPDATE pp_account SET token_version=token_version+1 WHERE id=$1`, [accountId]);
  await audit(actor, 'account.signout_all', 'account', accountId);
}

export async function setAccountStatus(actor: string, accountId: string, status: string) {
  if (!['active', 'disabled'].includes(status)) throw new PpError(400, 'Status must be active or disabled.');
  await q(`UPDATE pp_account SET status=$2, token_version=token_version+1 WHERE id=$1`, [accountId, status]);
  await audit(actor, 'account.status', 'account', accountId, { status });
}

export async function findAccounts(search: string) {
  const s = `%${String(search || '').toLowerCase()}%`;
  return (await q(`SELECT id, email, name, roll_no, branch, college_id, status, last_login_at, created_at FROM pp_account WHERE LOWER(email) LIKE $1 OR LOWER(name) LIKE $1 OR LOWER(roll_no) LIKE $1 ORDER BY created_at DESC LIMIT 100`, [s])).rows;
}

// Doubts (§5.2)
export async function askDoubt(ctx: StudentCtx, body: any) {
  const question = String(body?.question || '').trim().slice(0, 2000);
  if (question.length < 5) throw new PpError(400, 'Write your doubt in a sentence or two.');
  const open = Number((await q(`SELECT COUNT(*) AS n FROM pp_doubt WHERE account_id=$1 AND answered_at=''`, [ctx.accountId])).rows[0].n);
  if (open >= 10) throw new PpError(429, 'You have 10 open doubts. Wait for answers before asking more.');
  const id = newId('db');
  await q(`INSERT INTO pp_doubt (id, account_id, programme_id, item_id, question, at) VALUES ($1,$2,$3,$4,$5,$6)`, [id, ctx.accountId, ctx.programme.id, String(body?.item_id || ''), question, nowIso()]);
  return { ok: true, id };
}

export async function myDoubts(ctx: StudentCtx) {
  return (await q(`SELECT id, item_id, question, answer, at, answered_at FROM pp_doubt WHERE account_id=$1 AND programme_id=$2 ORDER BY at DESC LIMIT 50`, [ctx.accountId, ctx.programme.id])).rows;
}

export async function doubtQueue(programmeId?: string) {
  return (await q(`SELECT d.*, a.name, a.email, i.title AS item_title FROM pp_doubt d JOIN pp_account a ON a.id=d.account_id LEFT JOIN pp_item i ON i.id=d.item_id WHERE d.answered_at='' ORDER BY d.at LIMIT 500`)).rows
    .filter((d) => !programmeId || d.programme_id === programmeId);
}

export async function answerDoubt(actor: string, id: string, answer: string) {
  const a = String(answer || '').trim().slice(0, 4000);
  if (!a) throw new PpError(400, 'Write an answer.');
  await q(`UPDATE pp_doubt SET answer=$2, answered_by=$3, answered_at=$4 WHERE id=$1`, [id, a, actor, nowIso()]);
  return { ok: true };
}

export { bandFor };
