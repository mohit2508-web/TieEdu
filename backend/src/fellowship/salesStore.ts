import crypto from 'crypto';
import { getPool } from '../db/client';
import { loadDb, saveDb } from '../data/db';
import { HqAuthority, writeHqAudit } from './access';
import { HqError, createApproval, registerApprovalEffect } from './store';
import { hqCan } from './permissions';
import { checkClaims } from './claims';
import { createProgramme, slugify } from './programmeStore';
import { isSuppressed, queueFellowMail, validEmail } from './fellowMail';
import {
  Clause,
  DEFAULT_PRICING,
  LAWFUL_BASES,
  LeadFacts,
  MOU_VERSION,
  PricingSettings,
  SALES_STAGES,
  SALES_STAGE_LABEL,
  STAGE_WEIGHT,
  STANDARD_MOU,
  SalesStage,
  SequenceStep,
  domainOf,
  exitCriteria,
  fillClauses,
  isSalesStage,
  leadStale,
  mouDiff,
  normAishe,
  pricingError,
  quote,
  sequenceError,
  sequenceText,
  stageMoveError,
} from './sales';

/**
 * Fellowship HQ phase 7 — the college sales CRM (FELLOWSHIP_PORTAL_PLAN.md §4.2).
 * Leads move one stage at a time and only when the stage's exit criteria are
 * met. Discounts need the sales manager; quotes below the floor and changed
 * MoU clauses need the programme head. Every text that leaves TiEEdu passes
 * the claims checker. A signed MoU raises the advance-invoice task; the
 * hand-over creates the college programme with its six-week checklist.
 */

type Q = { query: (text: string, params?: any[]) => Promise<any> };
async function tx<T>(fn: (c: Q) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}
const iso = (v: any) => (v ? new Date(v).toISOString() : null);
const j = <T>(v: any, fb: T): T => (v === null || v === undefined ? fb : typeof v === 'string' ? (JSON.parse(v) as T) : (v as T));
const day = (v: any): string | null => (!v ? null : typeof v === 'string' ? v.slice(0, 10) : new Date(new Date(v).getTime() - new Date(v).getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
const str = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);
const intOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : NaN);
const seesAll = (a: HqAuthority) => hqCan(a.permissions, 'hq.sales.manage') || hqCan(a.permissions, 'hq.deal.approve');

// ---------------------------------------------------------------------------
// Claims gate: blocked text never passes; warned text needs an approved claims
// override whose text is exactly this text.
// ---------------------------------------------------------------------------

export async function claimsGate(c: Q, text: string, approvalId: string | null | undefined, what: string) {
  const r = checkClaims(text);
  if (r.status === 'blocked') throw new HqError(422, `${what} promises something we cannot keep: "${r.blocked[0].match}". ${r.blocked[0].message}`);
  if (r.status === 'needs_approval') {
    const ok = approvalId ? (await c.query(`SELECT payload FROM fellow_approval WHERE approval_id=$1 AND kind='claims_override' AND state='approved'`, [approvalId])).rows?.[0] : null;
    if (!ok || j<any>(ok.payload, {}).text !== text) throw new HqError(422, `${what} has phrases a second person must clear ("${r.warnings[0].match}"). Send the exact text from the Claims checker and add the approval id once it is approved.`);
  }
}

// ---------------------------------------------------------------------------
// Pricing settings
// ---------------------------------------------------------------------------

export async function getPricing(c: Q = getPool()): Promise<PricingSettings & { updated_at: string | null; is_default: boolean }> {
  const r = (await c.query(`SELECT value, updated_at FROM fellow_setting WHERE key='pricing'`)).rows?.[0];
  return r ? { ...DEFAULT_PRICING, ...j<PricingSettings>(r.value, DEFAULT_PRICING), updated_at: iso(r.updated_at), is_default: false } : { ...DEFAULT_PRICING, updated_at: null, is_default: true };
}

export async function setPricing(actor: HqAuthority, input: any, reason: string) {
  const p: PricingSettings = {
    price_per_student_inr: Number(input?.price_per_student_inr),
    floor_per_student_inr: Number(input?.floor_per_student_inr),
    cost_per_student_inr: Number(input?.cost_per_student_inr),
    gst_pct: Number(input?.gst_pct ?? DEFAULT_PRICING.gst_pct),
    advance_pct: Number(input?.advance_pct),
    milestone_pct: Number(input?.milestone_pct),
    outcome_pct: Number(input?.outcome_pct),
  };
  const why = pricingError(p);
  if (why) throw new HqError(400, why);
  if (reason.trim().length < 5) throw new HqError(400, 'Say why the pricing is changing.');
  return tx(async (c) => {
    const before = await getPricing(c);
    await c.query(`INSERT INTO fellow_setting (key, value, updated_by) VALUES ('pricing',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_by=$2, updated_at=NOW()`, [JSON.stringify(p), actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'pricing.update', object_type: 'setting', object_id: 'pricing', before, after: p, reason }, c);
    return p;
  });
}

// ---------------------------------------------------------------------------
// Leads
// ---------------------------------------------------------------------------

async function leadFor(c: Q, actor: HqAuthority, id: string, lock = false) {
  const r = (await c.query(`SELECT * FROM fellow_lead WHERE lead_id=$1 ${lock ? 'FOR UPDATE' : ''}`, [id])).rows?.[0];
  if (!r || (!seesAll(actor) && r.owner_id !== actor.userId)) throw new HqError(404, 'Lead not found');
  return r;
}

async function factsFor(c: Q, lead: any): Promise<LeadFacts> {
  const [contacts, acts, prop, mou, prog] = await Promise.all([
    c.query(`SELECT decision_maker FROM fellow_lead_contact WHERE lead_id=$1`, [lead.lead_id]),
    c.query(`SELECT kind, case_study FROM fellow_lead_activity WHERE lead_id=$1`, [lead.lead_id]),
    c.query(`SELECT status FROM fellow_proposal WHERE lead_id=$1 AND status <> 'superseded' ORDER BY version DESC LIMIT 1`, [lead.lead_id]),
    c.query(`SELECT status FROM fellow_mou WHERE lead_id=$1 AND status <> 'superseded' ORDER BY version DESC LIMIT 1`, [lead.lead_id]),
    lead.programme_id ? c.query(`SELECT stage FROM fellow_programme WHERE programme_id=$1`, [lead.programme_id]) : Promise.resolve({ rows: [] }),
  ]);
  const a = acts.rows || [];
  return {
    has_decision_maker: (contacts.rows || []).some((x: any) => x.decision_maker),
    conversations: a.filter((x: any) => ['call', 'meeting', 'visit', 'demo'].includes(x.kind)).length,
    final_year_size: lead.final_year_size,
    lab_seats: lead.lab_seats,
    bandwidth_link_sent: !!lead.bandwidth_link_sent,
    budget_window: lead.budget_window || '',
    demo_held: a.some((x: any) => x.kind === 'demo'),
    case_study_shown: a.some((x: any) => x.kind === 'demo' && x.case_study),
    proposal: (prop.rows?.[0]?.status === 'rejected' ? 'none' : prop.rows?.[0]?.status) || 'none',
    mou: mou.rows?.[0]?.status || 'none',
    programme_linked: !!lead.programme_id,
    programme_stage: prog.rows?.[0]?.stage || null,
    outcome_report_shared: a.some((x: any) => x.kind === 'outcome_report'),
  };
}

function leadView(r: any) {
  return {
    lead_id: r.lead_id,
    name: r.name,
    city: r.city,
    state: r.state,
    university: r.university,
    aishe_code: r.aishe_code,
    website: r.website,
    approvals: r.approvals,
    branches: j<string[]>(r.branches, []),
    final_year_size: r.final_year_size,
    lab_seats: r.lab_seats,
    bandwidth_link_sent: !!r.bandwidth_link_sent,
    budget_window: r.budget_window,
    source: r.source,
    owner_email: r.owner_email,
    owner_id: r.owner_id,
    stage: r.stage as SalesStage,
    stage_label: SALES_STAGE_LABEL[r.stage as SalesStage],
    value_inr: Number(r.value_inr),
    expected_close: day(r.expected_close),
    next_step: r.next_step,
    next_step_at: iso(r.next_step_at),
    lost_reason: r.lost_reason,
    lost_note: r.lost_note,
    programme_id: r.programme_id,
    college_id: r.college_id,
    last_activity: iso(r.last_activity),
    stale: leadStale(new Date(r.last_activity), r.next_step_at ? new Date(r.next_step_at) : null, r.stage),
  };
}

export async function listLeads(actor: HqAuthority) {
  const c = getPool();
  const rows = (await c.query(seesAll(actor) ? `SELECT * FROM fellow_lead ORDER BY last_activity DESC LIMIT 1000` : `SELECT * FROM fellow_lead WHERE owner_id=$1 ORDER BY last_activity DESC LIMIT 1000`, seesAll(actor) ? [] : [actor.userId])).rows || [];
  const leads = rows.map(leadView);
  return { leads, forecast: forecastOf(rows), stages: SALES_STAGES.map((k) => ({ key: k, label: SALES_STAGE_LABEL[k] })) };
}

function forecastOf(rows: any[], now = new Date()) {
  const byStage = SALES_STAGES.map((k) => {
    const list = rows.filter((r) => r.stage === k);
    const value = list.reduce((a, r) => a + Number(r.value_inr || 0), 0);
    return { stage: k, label: SALES_STAGE_LABEL[k], count: list.length, value_inr: value, weighted_inr: Math.round(value * STAGE_WEIGHT[k]) };
  });
  const months: Array<{ month: string; weighted_inr: number; count: number }> = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
    const key = d.toISOString().slice(0, 7);
    const list = rows.filter((r) => r.expected_close && day(r.expected_close)!.slice(0, 7) === key && r.stage !== 'lost');
    months.push({ month: key, count: list.length, weighted_inr: Math.round(list.reduce((a, r) => a + Number(r.value_inr || 0) * STAGE_WEIGHT[r.stage as SalesStage], 0)) });
  }
  const open = rows.filter((r) => !['lost', 'onboarding', 'live', 'renewal'].includes(r.stage));
  return {
    by_stage: byStage,
    by_month: months,
    open_value_inr: open.reduce((a, r) => a + Number(r.value_inr || 0), 0),
    weighted_inr: Math.round(open.reduce((a, r) => a + Number(r.value_inr || 0) * STAGE_WEIGHT[r.stage as SalesStage], 0)),
  };
}

async function dedupe(c: Q, aishe: string | null, domain: string | null, exceptId: string | null = null) {
  const r = (await c.query(`SELECT lead_id, name FROM fellow_lead WHERE ((aishe_code IS NOT NULL AND aishe_code=$1) OR (domain IS NOT NULL AND domain=$2)) AND ($3::text IS NULL OR lead_id <> $3) LIMIT 1`, [aishe, domain, exceptId])).rows?.[0];
  if (r) throw new HqError(409, `This college is already in the pipeline as "${r.name}". Open that lead instead.`);
}

export async function createLead(actor: HqAuthority, input: any) {
  const name = str(input?.name, 160);
  if (name.length < 3) throw new HqError(400, 'Give the college name.');
  const nextStep = str(input?.next_step, 300);
  const nextAt = input?.next_step_at ? new Date(String(input.next_step_at)) : null;
  if (!nextStep || !nextAt || Number.isNaN(nextAt.getTime())) throw new HqError(400, 'Every lead needs a next step and its date.');
  const size = intOrNull(input?.final_year_size);
  const seats = intOrNull(input?.lab_seats);
  if (Number.isNaN(size as number) || Number.isNaN(seats as number)) throw new HqError(400, 'Batch size and lab seats are whole numbers.');
  return tx(async (c) => {
    const aishe = normAishe(input?.aishe_code);
    const domain = domainOf(input?.website);
    await dedupe(c, aishe, domain);
    let owner = { id: actor.userId, email: actor.email };
    if (input?.owner_email && String(input.owner_email).toLowerCase() !== actor.email.toLowerCase()) {
      if (!hqCan(actor.permissions, 'hq.sales.manage')) throw new HqError(403, 'Only a sales manager assigns leads to someone else.');
      owner = await salesPerson(c, String(input.owner_email));
    }
    const r = await c.query(
      `INSERT INTO fellow_lead (name, city, state, university, aishe_code, website, domain, approvals, branches, final_year_size, lab_seats, budget_window, source, owner_id, owner_email, next_step, next_step_at, expected_close, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
      [name, str(input?.city, 80), str(input?.state, 80), str(input?.university, 160), aishe, str(input?.website, 300), domain, str(input?.approvals, 300), JSON.stringify(Array.isArray(input?.branches) ? input.branches.map((b: any) => str(b, 40)).filter(Boolean).slice(0, 30) : []), size, seats, str(input?.budget_window, 120), str(input?.source, 40) || 'manual', owner.id, owner.email, nextStep, nextAt, input?.expected_close ? String(input.expected_close).slice(0, 10) : null, actor.userId]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'lead.create', object_type: 'lead', object_id: r.rows[0].lead_id, after: { name, owner: owner.email } }, c);
    return leadView(r.rows[0]);
  });
}

/** A person who can own leads (has a sales grant). */
async function salesPerson(c: Q, email: string) {
  const g = (await c.query(`SELECT user_id, email, hq_role, permissions FROM fellow_access WHERE LOWER(email)=LOWER($1) AND status='active' AND (expires_at IS NULL OR expires_at > NOW())`, [email])).rows || [];
  const ok = g.find((x: any) => ['sales_exec', 'sales_manager', 'fellowship_advisor', 'hq_owner'].includes(x.hq_role) || j<string[]>(x.permissions, []).includes('hq.sales.write'));
  if (!ok) throw new HqError(400, 'That person has no sales access in HQ.');
  return { id: ok.user_id, email: ok.email };
}

export async function updateLead(actor: HqAuthority, id: string, input: any) {
  return tx(async (c) => {
    const l = await leadFor(c, actor, id, true);
    const next: any = { ...l };
    for (const k of ['name', 'city', 'state', 'university', 'website', 'approvals', 'budget_window', 'next_step']) if (input?.[k] !== undefined) next[k] = str(input[k], k === 'name' || k === 'university' ? 160 : 300);
    if (input?.aishe_code !== undefined) next.aishe_code = normAishe(input.aishe_code);
    next.domain = domainOf(next.website);
    for (const k of ['final_year_size', 'lab_seats']) if (input?.[k] !== undefined) {
      const v = intOrNull(input[k]);
      if (Number.isNaN(v as number)) throw new HqError(400, 'Batch size and lab seats are whole numbers.');
      next[k] = v;
    }
    if (input?.bandwidth_link_sent !== undefined) next.bandwidth_link_sent = !!input.bandwidth_link_sent;
    if (Array.isArray(input?.branches)) next.branches = JSON.stringify(input.branches.map((b: any) => str(b, 40)).filter(Boolean).slice(0, 30));
    else next.branches = JSON.stringify(j<string[]>(l.branches, []));
    if (input?.next_step_at !== undefined) {
      const d = new Date(String(input.next_step_at));
      if (Number.isNaN(d.getTime())) throw new HqError(400, 'The next step needs a date.');
      next.next_step_at = d;
    }
    if (input?.expected_close !== undefined) next.expected_close = input.expected_close ? String(input.expected_close).slice(0, 10) : null;
    if (!next.next_step || !next.next_step_at) throw new HqError(400, 'A lead cannot sit without a next step and its date.');
    if (input?.owner_email !== undefined && String(input.owner_email).toLowerCase() !== String(l.owner_email).toLowerCase()) {
      if (!hqCan(actor.permissions, 'hq.sales.manage')) throw new HqError(403, 'Only a sales manager reassigns a lead.');
      const o = await salesPerson(c, String(input.owner_email));
      next.owner_id = o.id;
      next.owner_email = o.email;
    }
    await dedupe(c, next.aishe_code, next.domain, id);
    await c.query(
      `UPDATE fellow_lead SET name=$2, city=$3, state=$4, university=$5, aishe_code=$6, website=$7, domain=$8, approvals=$9, branches=$10, final_year_size=$11, lab_seats=$12, bandwidth_link_sent=$13, budget_window=$14, next_step=$15, next_step_at=$16, expected_close=$17, owner_id=$18, owner_email=$19, last_activity=NOW(), stale_alerted=NULL, stale_escalated=NULL WHERE lead_id=$1`,
      [id, next.name, next.city, next.state, next.university, next.aishe_code, next.website, next.domain, next.approvals, next.branches, next.final_year_size, next.lab_seats, next.bandwidth_link_sent, next.budget_window, next.next_step, next.next_step_at, next.expected_close, next.owner_id, next.owner_email]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'lead.update', object_type: 'lead', object_id: id, before: { owner: l.owner_email, next_step: l.next_step }, after: { owner: next.owner_email, next_step: next.next_step } }, c);
    return { ok: true };
  });
}

export async function addContact(actor: HqAuthority, id: string, input: any) {
  const name = str(input?.name, 120);
  if (name.length < 2) throw new HqError(400, 'Give the contact’s name.');
  const email = str(input?.email, 200).toLowerCase();
  if (email && !validEmail(email)) throw new HqError(400, 'That email address is not valid.');
  const basis = String(input?.lawful_basis || '');
  if (!(LAWFUL_BASES as readonly string[]).includes(basis)) throw new HqError(400, 'Record the lawful basis for contacting this person (consent or legitimate interest).');
  const note = str(input?.basis_note, 300);
  if (basis === 'legitimate_interest' && note.length < 10) throw new HqError(400, 'For legitimate interest, note why (for example, "Public TPO contact on the college website").');
  return tx(async (c) => {
    await leadFor(c, actor, id, true);
    const r = await c.query(
      `INSERT INTO fellow_lead_contact (lead_id, name, role, email, phone, decision_maker, lawful_basis, basis_note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING contact_id`,
      [id, name, str(input?.role, 80), email, str(input?.phone, 30), !!input?.decision_maker, basis, note]
    );
    await c.query(`UPDATE fellow_lead SET last_activity=NOW(), stale_alerted=NULL, stale_escalated=NULL WHERE lead_id=$1`, [id]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'lead.contact', object_type: 'lead', object_id: id, after: { contact: name, basis } }, c);
    return { contact_id: r.rows[0].contact_id };
  });
}

const ACTIVITY_KINDS = ['call', 'meeting', 'email', 'visit', 'note', 'demo', 'reference_visit', 'outcome_report'];

export async function addActivity(actor: HqAuthority, id: string, input: any) {
  const kind = String(input?.kind || '');
  if (!ACTIVITY_KINDS.includes(kind)) throw new HqError(400, 'Choose call, meeting, email, visit, note, demo, reference visit or outcome report.');
  const text = str(input?.text, 3000);
  if (text.length < 3) throw new HqError(400, 'Write what happened.');
  const at = input?.at ? new Date(String(input.at)) : new Date();
  if (Number.isNaN(at.getTime())) throw new HqError(400, 'The date is not valid.');
  if (kind !== 'reference_visit' && at.getTime() > Date.now() + 3_600_000) throw new HqError(400, 'Log things that happened. Plan future steps as the next step (or book a reference visit).');
  return tx(async (c) => {
    await leadFor(c, actor, id, true);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, at, case_study, actor_id, actor_email) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, kind, text, at, kind === 'demo' && !!input?.case_study, actor.userId, actor.email]);
    const sets: string[] = ['last_activity=NOW()', 'stale_alerted=NULL', 'stale_escalated=NULL'];
    const params: any[] = [id];
    if (input?.next_step && input?.next_step_at) {
      const d = new Date(String(input.next_step_at));
      if (Number.isNaN(d.getTime())) throw new HqError(400, 'The next step needs a date.');
      params.push(str(input.next_step, 300), d);
      sets.push(`next_step=$${params.length - 1}`, `next_step_at=$${params.length}`);
    }
    await c.query(`UPDATE fellow_lead SET ${sets.join(', ')} WHERE lead_id=$1`, params);
    return { ok: true };
  });
}

export async function moveLeadStage(actor: HqAuthority, id: string, to: string, reason: string, lostReason: string | null) {
  if (!isSalesStage(to)) throw new HqError(400, 'Unknown stage.');
  return tx(async (c) => {
    const l = await leadFor(c, actor, id, true);
    const why = stageMoveError(l.stage, to, await factsFor(c, l), reason, lostReason);
    if (why) throw new HqError(409, why);
    await c.query(`UPDATE fellow_lead SET stage=$2, lost_reason=$3, lost_note=$4, last_activity=NOW(), stale_alerted=NULL, stale_escalated=NULL WHERE lead_id=$1`, [id, to, to === 'lost' ? lostReason : null, to === 'lost' ? reason.trim() : null]);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, actor_id, actor_email) VALUES ($1,'stage',$2,$3,$4)`, [id, `${SALES_STAGE_LABEL[l.stage as SalesStage]} → ${SALES_STAGE_LABEL[to]}${reason.trim() ? `: ${reason.trim()}` : ''}`, actor.userId, actor.email]);
    if (to === 'lost') await c.query(`UPDATE fellow_sequence_enrol SET status='stopped', stop_reason='lead lost' WHERE lead_id=$1 AND status='active'`, [id]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'lead.stage', object_type: 'lead', object_id: id, before: { stage: l.stage }, after: { stage: to }, reason: reason || null }, c);
    return { stage: to };
  });
}

export async function leadDetail(actor: HqAuthority, id: string) {
  const c = getPool();
  const l = await leadFor(c, actor, id);
  const [contacts, acts, props, mous, seqs] = await Promise.all([
    c.query(`SELECT * FROM fellow_lead_contact WHERE lead_id=$1 ORDER BY created_at`, [id]),
    c.query(`SELECT * FROM fellow_lead_activity WHERE lead_id=$1 ORDER BY at DESC, created_at DESC LIMIT 200`, [id]),
    c.query(`SELECT * FROM fellow_proposal WHERE lead_id=$1 ORDER BY version DESC`, [id]),
    c.query(`SELECT mou_id, version, proposal_id, cohort, std_version, clauses, diff, status, approval_id, signed_by_name, signed_on, signed_at, created_at FROM fellow_mou WHERE lead_id=$1 ORDER BY version DESC`, [id]),
    c.query(`SELECT e.*, s.name FROM fellow_sequence_enrol e JOIN fellow_sequence s ON s.sequence_id=e.sequence_id WHERE e.lead_id=$1 ORDER BY e.started_at DESC`, [id]),
  ]);
  const facts = await factsFor(c, l);
  const db = loadDb();
  return {
    lead: leadView(l),
    exit_criteria: exitCriteria(l.stage, facts),
    contacts: (contacts.rows || []).map((x: any) => ({ contact_id: x.contact_id, name: x.name, role: x.role, email: x.email, phone: x.phone, decision_maker: x.decision_maker, lawful_basis: x.lawful_basis, basis_note: x.basis_note, unsubscribed: x.email ? isSuppressed(db, x.email) : false })),
    activities: (acts.rows || []).map((a: any) => ({ kind: a.kind, text: a.text, at: iso(a.at), case_study: a.case_study, actor_email: a.actor_email })),
    proposals: (props.rows || []).map((p: any) => ({ proposal_id: p.proposal_id, version: p.version, status: p.status, quote: j(p.quote, {}), notes: p.notes, approval_id: p.approval_id, created_at: iso(p.created_at), sent_at: iso(p.sent_at) })),
    mous: (mous.rows || []).map((m: any) => ({ mou_id: m.mou_id, version: m.version, cohort: m.cohort, std_version: m.std_version, clauses: j(m.clauses, []), diff: j(m.diff, {}), status: m.status, approval_id: m.approval_id, signed_by_name: m.signed_by_name, signed_on: day(m.signed_on), signed_at: iso(m.signed_at) })),
    sequences: (seqs.rows || []).map((s: any) => ({ seq_enrol_id: s.seq_enrol_id, name: s.name, contact_id: s.contact_id, step: s.step, status: s.status, stop_reason: s.stop_reason, next_at: iso(s.next_at) })),
  };
}

// ---------------------------------------------------------------------------
// Proposals
// ---------------------------------------------------------------------------

export async function createProposal(actor: HqAuthority, id: string, input: any) {
  return tx(async (c) => {
    const l = await leadFor(c, actor, id, true);
    if (!['demo', 'proposal', 'negotiation'].includes(l.stage)) throw new HqError(409, 'Proposals are made after the demo (stages Meeting / demo, Proposal or Negotiation).');
    const notes = str(input?.notes, 3000);
    if (notes) await claimsGate(c, notes, input?.claims_approval_id, 'The proposal note');
    const pricing = await getPricing(c);
    let q;
    try {
      q = quote({ students: Number(input?.students), discount_pct: Number(input?.discount_pct || 0) }, pricing);
    } catch (e: any) {
      throw new HqError(400, e.message);
    }
    const prev = (await c.query(`SELECT proposal_id, approval_id, status FROM fellow_proposal WHERE lead_id=$1 AND status IN ('pending','approved','sent')`, [id])).rows || [];
    for (const p of prev) {
      await c.query(`UPDATE fellow_proposal SET status='superseded' WHERE proposal_id=$1`, [p.proposal_id]);
      if (p.status === 'pending' && p.approval_id) await c.query(`UPDATE fellow_approval SET state='withdrawn', decided_at=NOW() WHERE approval_id=$1 AND state='pending'`, [p.approval_id]);
    }
    const version = Number((await c.query(`SELECT COALESCE(MAX(version),0) AS v FROM fellow_proposal WHERE lead_id=$1`, [id])).rows[0].v) + 1;
    const status = q.approval === 'none' ? 'approved' : 'pending';
    const { updated_at: _u, is_default: _d, ...pricingSnap } = pricing;
    const ins = await c.query(`INSERT INTO fellow_proposal (lead_id, version, inputs, quote, pricing, notes, status, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING proposal_id`, [id, version, JSON.stringify({ students: q.students, discount_pct: q.discount_pct }), JSON.stringify(q), JSON.stringify(pricingSnap), notes, status, actor.userId]);
    const pid = ins.rows[0].proposal_id;
    let approvalId: string | null = null;
    if (q.approval !== 'none') {
      const a = await createApproval(
        actor,
        {
          kind: q.approval === 'programme_head' ? 'price_floor' : 'proposal_discount',
          object_type: 'proposal',
          object_id: pid,
          college_id: null,
          summary: `${l.name}: ${q.students} students at ${q.per_student_inr.toLocaleString('en-IN')} per student (${q.discount_pct}% off${q.below_floor ? ', below the floor' : ''})`,
          payload: { lead: l.name, students: q.students, discount_pct: q.discount_pct, per_student_inr: q.per_student_inr, floor_per_student_inr: pricing.floor_per_student_inr, margin_pct: q.margin_pct, subtotal_inr: q.subtotal_inr },
          note: str(input?.reason, 1000) || null,
        },
        c
      );
      approvalId = a.approval_id;
      await c.query(`UPDATE fellow_proposal SET approval_id=$2 WHERE proposal_id=$1`, [pid, approvalId]);
    }
    await c.query(`UPDATE fellow_lead SET value_inr=$2, last_activity=NOW(), stale_alerted=NULL, stale_escalated=NULL WHERE lead_id=$1`, [id, q.subtotal_inr]);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, actor_id, actor_email) VALUES ($1,'proposal',$2,$3,$4)`, [id, `Proposal v${version}: ${q.students} students, ${q.discount_pct}% discount${status === 'pending' ? ' (waiting for approval)' : ''}`, actor.userId, actor.email]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'proposal.create', object_type: 'lead', object_id: id, after: { version, students: q.students, discount_pct: q.discount_pct, approval: q.approval } }, c);
    return { proposal_id: pid, version, status, approval_id: approvalId, quote: q };
  });
}

for (const kind of ['proposal_discount', 'price_floor'] as const) {
  registerApprovalEffect(kind, {
    approved: async (c, approval) => {
      const r = await c.query(`UPDATE fellow_proposal SET status='approved' WHERE proposal_id=$1 AND approval_id=$2 AND status='pending'`, [approval.object_id, approval.approval_id]);
      if (!r.rowCount) throw new HqError(409, 'This proposal is no longer waiting for this approval (a newer version replaced it).');
    },
    closed: async (c, approval) => {
      await c.query(`UPDATE fellow_proposal SET status='rejected' WHERE proposal_id=$1 AND approval_id=$2 AND status='pending'`, [approval.object_id, approval.approval_id]);
    },
  });
}

async function proposalFor(c: Q, actor: HqAuthority, proposalId: string) {
  const p = (await c.query(`SELECT * FROM fellow_proposal WHERE proposal_id=$1`, [proposalId])).rows?.[0];
  if (!p) throw new HqError(404, 'Proposal not found');
  const l = await leadFor(c, actor, p.lead_id);
  return { p, l };
}

export async function markProposalSent(actor: HqAuthority, proposalId: string) {
  return tx(async (c) => {
    const { p, l } = await proposalFor(c, actor, proposalId);
    if (p.status !== 'approved') throw new HqError(409, p.status === 'pending' ? 'This proposal is waiting for approval.' : `This proposal is ${p.status}.`);
    await c.query(`UPDATE fellow_proposal SET status='sent', sent_at=NOW() WHERE proposal_id=$1`, [proposalId]);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, actor_id, actor_email) VALUES ($1,'proposal',$2,$3,$4)`, [l.lead_id, `Proposal v${p.version} sent to the college`, actor.userId, actor.email]);
    await c.query(`UPDATE fellow_lead SET last_activity=NOW(), stale_alerted=NULL, stale_escalated=NULL WHERE lead_id=$1`, [l.lead_id]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'proposal.sent', object_type: 'lead', object_id: l.lead_id, after: { version: p.version } }, c);
    return { ok: true };
  });
}

export async function proposalPdf(actor: HqAuthority, proposalId: string): Promise<{ pdf: Buffer; filename: string }> {
  const c = getPool();
  const { p, l } = await proposalFor(c, actor, proposalId);
  const { buildProposalPdf } = await import('./salesPdf');
  const pdf = await buildProposalPdf({ college: l.name, city: l.city, version: p.version, created_at: new Date(p.created_at), quote: j(p.quote, {} as any), notes: p.notes, draft: !['approved', 'sent'].includes(p.status) });
  return { pdf, filename: `TiEEdu-Fellowship-Proposal-${l.name.replace(/[^A-Za-z0-9]+/g, '-')}-v${p.version}.pdf` };
}

// ---------------------------------------------------------------------------
// MoU
// ---------------------------------------------------------------------------

async function standardFor(c: Q, l: any, proposalId: string, cohort: string): Promise<Clause[]> {
  const p = (await c.query(`SELECT quote FROM fellow_proposal WHERE proposal_id=$1`, [proposalId])).rows[0];
  const q = j<any>(p.quote, {});
  return fillClauses(STANDARD_MOU, { college: l.name, cohort, students: q.students, per_student_inr: q.per_student_inr, subtotal_inr: q.subtotal_inr, schedule: q.schedule });
}

export async function createMou(actor: HqAuthority, id: string, cohort: string) {
  return tx(async (c) => {
    const l = await leadFor(c, actor, id, true);
    if (!['proposal', 'negotiation'].includes(l.stage)) throw new HqError(409, 'The MoU is drafted at the Proposal or Negotiation stage.');
    const sent = (await c.query(`SELECT proposal_id FROM fellow_proposal WHERE lead_id=$1 AND status='sent' ORDER BY version DESC LIMIT 1`, [id])).rows?.[0];
    if (!sent) throw new HqError(409, 'Send an approved proposal first; the MoU takes its numbers from it.');
    const label = str(cohort, 80);
    if (label.length < 3) throw new HqError(400, 'Name the cohort, for example "Final year 2026-27".');
    const clauses = await standardFor(c, l, sent.proposal_id, label);
    const prev = (await c.query(`SELECT mou_id, approval_id, status FROM fellow_mou WHERE lead_id=$1 AND status IN ('draft','pending','approved')`, [id])).rows || [];
    for (const m of prev) {
      await c.query(`UPDATE fellow_mou SET status='superseded' WHERE mou_id=$1`, [m.mou_id]);
      if (m.status === 'pending' && m.approval_id) await c.query(`UPDATE fellow_approval SET state='withdrawn', decided_at=NOW() WHERE approval_id=$1 AND state='pending'`, [m.approval_id]);
    }
    if ((await c.query(`SELECT 1 FROM fellow_mou WHERE lead_id=$1 AND status='signed'`, [id])).rows?.length) throw new HqError(409, 'The MoU is already signed.');
    const version = Number((await c.query(`SELECT COALESCE(MAX(version),0) AS v FROM fellow_mou WHERE lead_id=$1`, [id])).rows[0].v) + 1;
    const diff = mouDiff(clauses, clauses);
    const r = await c.query(`INSERT INTO fellow_mou (lead_id, version, proposal_id, cohort, std_version, clauses, diff, status, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,'approved',$8) RETURNING mou_id`, [id, version, sent.proposal_id, label, MOU_VERSION, JSON.stringify(clauses), JSON.stringify(diff), actor.userId]);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, actor_id, actor_email) VALUES ($1,'mou',$2,$3,$4)`, [id, `Standard MoU v${version} drafted`, actor.userId, actor.email]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'mou.create', object_type: 'lead', object_id: id, after: { version } }, c);
    return { mou_id: r.rows[0].mou_id, version };
  });
}

async function mouFor(c: Q, actor: HqAuthority, mouId: string, lock = false) {
  const m = (await c.query(`SELECT * FROM fellow_mou WHERE mou_id=$1 ${lock ? 'FOR UPDATE' : ''}`, [mouId])).rows?.[0];
  if (!m) throw new HqError(404, 'MoU not found');
  const l = await leadFor(c, actor, m.lead_id, lock);
  return { m, l };
}
// JSONB does not keep key order, so hash a fixed shape, not the objects as read back.
const clausesHash = (cl: Clause[]) => crypto.createHash('sha256').update(JSON.stringify(cl.map((c) => [c.id, c.title, c.text]))).digest('hex');

/** Change clauses. Any difference from the standard needs the programme head. */
export async function editMou(actor: HqAuthority, mouId: string, input: any) {
  return tx(async (c) => {
    const { m, l } = await mouFor(c, actor, mouId, true);
    if (!['draft', 'pending', 'approved'].includes(m.status)) throw new HqError(409, `This MoU is ${m.status}.`);
    const clauses: Clause[] = Array.isArray(input?.clauses)
      ? input.clauses.map((x: any) => ({ id: str(x?.id, 40) || `extra-${crypto.randomBytes(3).toString('hex')}`, title: str(x?.title, 120), text: str(x?.text, 4000) })).filter((x: Clause) => x.title && x.text)
      : [];
    if (!clauses.length) throw new HqError(400, 'The MoU needs its clauses.');
    for (const cl of clauses) {
      const r = checkClaims(`${cl.title}\n${cl.text}`);
      if (r.status === 'blocked') throw new HqError(422, `Clause "${cl.title}" promises something we cannot keep: "${r.blocked[0].match}".`);
    }
    const warned = clauses.filter((cl) => checkClaims(`${cl.title}\n${cl.text}`).status === 'needs_approval');
    if (warned.length) await claimsGate(c, warned.map((cl) => `${cl.title}\n${cl.text}`).join('\n\n'), input?.claims_approval_id, `Clause "${warned[0].title}"`);
    const std = await standardFor(c, l, m.proposal_id, m.cohort);
    const diff = mouDiff(clauses, std);
    if (m.status === 'pending' && m.approval_id) await c.query(`UPDATE fellow_approval SET state='withdrawn', decided_at=NOW() WHERE approval_id=$1 AND state='pending'`, [m.approval_id]);
    let status = 'approved';
    let approvalId: string | null = null;
    if (!diff.standard) {
      const note = str(input?.reason, 1000);
      if (note.length < 10) throw new HqError(400, 'Explain why the clauses differ from the standard MoU; the programme head reads this.');
      status = 'pending';
      const a = await createApproval(
        actor,
        {
          kind: 'mou_clause',
          object_type: 'mou',
          object_id: mouId,
          college_id: null,
          summary: `${l.name}: MoU v${m.version} with ${diff.changed.length} changed, ${diff.added.length} added, ${diff.removed.length} removed clauses`,
          payload: { lead: l.name, diff, changed: clauses.filter((x) => diff.changed.includes(x.id) || diff.added.includes(x.id)), standard: std.filter((x) => diff.changed.includes(x.id) || diff.removed.includes(x.id)), hash: clausesHash(clauses) },
          note,
        },
        c
      );
      approvalId = a.approval_id;
    }
    await c.query(`UPDATE fellow_mou SET clauses=$2, diff=$3, status=$4, approval_id=$5 WHERE mou_id=$1`, [mouId, JSON.stringify(clauses), JSON.stringify(diff), status, approvalId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'mou.edit', object_type: 'lead', object_id: l.lead_id, after: { version: m.version, diff } }, c);
    return { status, diff, approval_id: approvalId };
  });
}

registerApprovalEffect('mou_clause', {
  approved: async (c, approval) => {
    const m = (await c.query(`SELECT * FROM fellow_mou WHERE mou_id=$1 FOR UPDATE`, [approval.object_id])).rows?.[0];
    if (!m || m.status !== 'pending' || m.approval_id !== approval.approval_id) throw new HqError(409, 'This MoU is no longer waiting for this approval.');
    if (clausesHash(j<Clause[]>(m.clauses, [])) !== approval.payload?.hash) throw new HqError(409, 'The clauses changed after the request. Ask again.');
    await c.query(`UPDATE fellow_mou SET status='approved' WHERE mou_id=$1`, [m.mou_id]);
  },
  closed: async (c, approval) => {
    await c.query(`UPDATE fellow_mou SET status='draft' WHERE mou_id=$1 AND approval_id=$2 AND status='pending'`, [approval.object_id, approval.approval_id]);
  },
});

export async function mouPdf(actor: HqAuthority, mouId: string, signed = false): Promise<{ pdf: Buffer; filename: string }> {
  const c = getPool();
  const { m, l } = await mouFor(c, actor, mouId);
  const name = l.name.replace(/[^A-Za-z0-9]+/g, '-');
  if (signed) {
    if (!m.signed_pdf) throw new HqError(404, 'No signed copy uploaded.');
    return { pdf: Buffer.from(m.signed_pdf, 'base64'), filename: `TiEEdu-Fellowship-MoU-${name}-signed.pdf` };
  }
  const { buildMouPdf } = await import('./salesPdf');
  const pdf = await buildMouPdf({ college: l.name, version: m.version, std_version: m.std_version, clauses: j<Clause[]>(m.clauses, []), draft: m.status !== 'approved' && m.status !== 'signed' });
  return { pdf, filename: `TiEEdu-Fellowship-MoU-${name}-v${m.version}.pdf` };
}

/** Upload the signed PDF. Moves the lead to MoU signed and raises the advance-invoice task. */
export async function signMou(actor: HqAuthority, mouId: string, input: any) {
  const b64 = String(input?.pdf_base64 || '').replace(/^data:application\/pdf;base64,/, '');
  const buf = Buffer.from(b64, 'base64');
  if (buf.length < 100 || buf.slice(0, 4).toString() !== '%PDF') throw new HqError(400, 'Upload the signed MoU as a PDF.');
  if (buf.length > 5 * 1024 * 1024) throw new HqError(413, 'The PDF is larger than 5 MB.');
  const by = str(input?.signed_by_name, 120);
  if (by.length < 3) throw new HqError(400, 'Who signed for the college?');
  const on = String(input?.signed_on || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || new Date(on).getTime() > Date.now() + 86_400_000) throw new HqError(400, 'Give the signing date.');
  return tx(async (c) => {
    const { m, l } = await mouFor(c, actor, mouId, true);
    if (m.status !== 'approved') throw new HqError(409, m.status === 'pending' ? 'The changed clauses are waiting for the programme head.' : `This MoU is ${m.status}.`);
    if (l.stage !== 'negotiation') throw new HqError(409, 'Move the lead to Negotiation before recording the signed MoU.');
    await c.query(`UPDATE fellow_mou SET status='signed', signed_pdf=$2, signed_by_name=$3, signed_on=$4, signed_at=NOW() WHERE mou_id=$1`, [mouId, buf.toString('base64'), by, on]);
    await c.query(`UPDATE fellow_lead SET stage='mou_signed', last_activity=NOW(), stale_alerted=NULL, stale_escalated=NULL WHERE lead_id=$1`, [l.lead_id]);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, actor_id, actor_email) VALUES ($1,'mou',$2,$3,$4)`, [l.lead_id, `MoU v${m.version} signed by ${by} on ${on}${j<any>(m.diff, {}).standard ? '' : ' (with approved changes)'}`, actor.userId, actor.email]);
    const q = j<any>((await c.query(`SELECT quote FROM fellow_proposal WHERE proposal_id=$1`, [m.proposal_id])).rows[0].quote, {});
    const adv = (q.schedule || [])[0];
    const fin = (await c.query(`SELECT user_id, email FROM fellow_access WHERE hq_role='finance' AND status='active' ORDER BY created_at LIMIT 1`)).rows?.[0];
    const owner = fin ? { id: fin.user_id, email: fin.email } : { id: l.owner_id, email: l.owner_email };
    await c.query(
      `INSERT INTO fellow_task (title, detail, owner_id, owner_email, created_by, due_at, escalate_to) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [`Raise the advance invoice for ${l.name}`, `MoU v${m.version} signed on ${on}. Advance: ${adv ? `${adv.pct}% = Rs ${Number(adv.inr).toLocaleString('en-IN')} before GST` : 'see the proposal'}.`, owner.id, owner.email, actor.userId, new Date(Date.now() + 3 * 86_400_000), l.owner_id !== owner.id ? l.owner_id : null]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'mou.signed', object_type: 'lead', object_id: l.lead_id, before: { stage: l.stage }, after: { stage: 'mou_signed', version: m.version, signed_by: by } }, c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Hand-over: the college programme (with its checklist) is created
// ---------------------------------------------------------------------------

export async function handOver(actor: HqAuthority, id: string, input: any) {
  const c0 = getPool();
  const l = await leadFor(c0, actor, id);
  if (l.stage !== 'mou_signed') throw new HqError(409, 'Hand over after the MoU is signed.');
  if (l.programme_id) throw new HqError(409, 'This college is already handed over.');
  const mou = (await c0.query(`SELECT cohort FROM fellow_mou WHERE lead_id=$1 AND status='signed' ORDER BY version DESC LIMIT 1`, [id])).rows?.[0];
  // Step 1: the college record. It must exist before an advisor can be granted it.
  let collegeId = str(input?.college_id, 64) || l.college_id || '';
  if (collegeId) {
    if (!(await c0.query(`SELECT 1 FROM placement_college WHERE college_id=$1`, [collegeId])).rows?.length) throw new HqError(400, 'Unknown college.');
  } else {
    collegeId = await tx(async (c) => {
      const slug = slugify(str(input?.slug, 60) || l.name);
      if (!slug) throw new HqError(400, 'The college needs a web address (slug).');
      if ((await c.query(`SELECT 1 FROM placement_college WHERE slug=$1`, [slug])).rows?.length) throw new HqError(409, `A college with the address "${slug}" already exists. Choose it instead.`);
      const ins = await c.query(`INSERT INTO placement_college (slug, name, short_name, created_by) VALUES ($1,$2,$3,$4) RETURNING college_id`, [slug, l.name, str(input?.short_name, 24), actor.userId]);
      await c.query(`UPDATE fellow_lead SET college_id=$2 WHERE lead_id=$1`, [id, ins.rows[0].college_id]);
      await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'college.create', object_type: 'college', object_id: ins.rows[0].college_id, college_id: ins.rows[0].college_id, after: { name: l.name, slug, from_lead: id } }, c);
      return ins.rows[0].college_id as string;
    });
  }
  // Step 2: the programme (with its six-week checklist), owned by the College Advisor.
  let prog: any;
  try {
    prog = await createProgramme(actor, {
      college_id: collegeId,
      cohort_label: str(input?.cohort_label, 80) || mou?.cohort || '',
      advisor_email: str(input?.advisor_email, 200),
      test_date: input?.test_date || null,
      lab_start: input?.lab_start || null,
      lab_end: input?.lab_end || null,
      branches: j<string[]>(l.branches, []),
    });
  } catch (e: any) {
    if (e instanceof HqError && /College Advisor grant/.test(e.message)) {
      throw new HqError(409, `The college record for ${l.name} is ready. Give ${str(input?.advisor_email, 200) || 'the advisor'} a College Advisor grant for it in People and access, then hand over again.`);
    }
    throw e;
  }
  return tx(async (c) => {
    await c.query(`UPDATE fellow_lead SET programme_id=$2, college_id=$3, stage='onboarding', last_activity=NOW(), stale_alerted=NULL, stale_escalated=NULL WHERE lead_id=$1`, [id, prog.programme_id, collegeId]);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, actor_id, actor_email) VALUES ($1,'stage',$2,$3,$4)`, [id, `Handed over to ${str(input?.advisor_email, 200)}; college programme created with its checklist`, actor.userId, actor.email]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'lead.handover', object_type: 'lead', object_id: id, college_id: collegeId, after: { programme_id: prog.programme_id } }, c);
    return { programme_id: prog.programme_id, college_id: collegeId };
  });
}

// ---------------------------------------------------------------------------
// Email sequences to college contacts
// ---------------------------------------------------------------------------

function parseSteps(input: any): SequenceStep[] {
  return Array.isArray(input) ? input.map((s: any) => ({ day: Number(s?.day), subject: String(s?.subject || '').trim(), body: String(s?.body || '').trim() })) : [];
}

export async function listSequences() {
  const r = (await getPool().query(`SELECT s.*, (SELECT COUNT(*) FROM fellow_sequence_enrol e WHERE e.sequence_id=s.sequence_id AND e.status='active') AS active FROM fellow_sequence s ORDER BY s.created_at DESC`)).rows || [];
  return { sequences: r.map((s: any) => ({ sequence_id: s.sequence_id, name: s.name, steps: j(s.steps, []), status: s.status, active: Number(s.active), created_at: iso(s.created_at) })) };
}

export async function createSequence(actor: HqAuthority, input: any) {
  const name = str(input?.name, 120);
  if (name.length < 3) throw new HqError(400, 'Name the sequence.');
  const steps = parseSteps(input?.steps);
  const why = sequenceError(steps);
  if (why) throw new HqError(400, why);
  return tx(async (c) => {
    await claimsGate(c, sequenceText(steps), input?.claims_approval_id, 'This sequence');
    const r = await c.query(`INSERT INTO fellow_sequence (name, steps, claims_approval_id, created_by) VALUES ($1,$2,$3,$4) RETURNING sequence_id`, [name, JSON.stringify(steps), input?.claims_approval_id || null, actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'sequence.create', object_type: 'sequence', object_id: r.rows[0].sequence_id, after: { name, steps: steps.length } }, c);
    return { sequence_id: r.rows[0].sequence_id };
  });
}

export async function archiveSequence(actor: HqAuthority, sid: string) {
  return tx(async (c) => {
    await c.query(`UPDATE fellow_sequence SET status='archived' WHERE sequence_id=$1`, [sid]);
    await c.query(`UPDATE fellow_sequence_enrol SET status='stopped', stop_reason='sequence archived' WHERE sequence_id=$1 AND status='active'`, [sid]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'sequence.archive', object_type: 'sequence', object_id: sid }, c);
    return { ok: true };
  });
}

export async function enrolContact(actor: HqAuthority, leadId: string, contactId: string, sequenceId: string) {
  return tx(async (c) => {
    const l = await leadFor(c, actor, leadId, true);
    if (l.stage === 'lost') throw new HqError(409, 'This lead is lost.');
    const ct = (await c.query(`SELECT * FROM fellow_lead_contact WHERE contact_id=$1 AND lead_id=$2`, [contactId, leadId])).rows?.[0];
    if (!ct) throw new HqError(404, 'Contact not found');
    if (!ct.email) throw new HqError(400, 'This contact has no email address.');
    if (isSuppressed(loadDb(), ct.email)) throw new HqError(409, 'This person unsubscribed. They are not emailed again.');
    const s = (await c.query(`SELECT * FROM fellow_sequence WHERE sequence_id=$1 AND status='active'`, [sequenceId])).rows?.[0];
    if (!s) throw new HqError(404, 'Sequence not found');
    const steps = j<SequenceStep[]>(s.steps, []);
    const r = await c.query(`INSERT INTO fellow_sequence_enrol (sequence_id, contact_id, lead_id, next_at, created_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (sequence_id, contact_id) DO NOTHING RETURNING seq_enrol_id`, [sequenceId, contactId, leadId, new Date(Date.now() + steps[0].day * 86_400_000), actor.userId]);
    if (!r.rows?.length) throw new HqError(409, 'This contact has already been in this sequence.');
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'sequence.enrol', object_type: 'lead', object_id: leadId, after: { sequence: s.name, contact: ct.name, basis: ct.lawful_basis } }, c);
    return { seq_enrol_id: r.rows[0].seq_enrol_id };
  });
}

export async function stopEnrolment(actor: HqAuthority, seqEnrolId: string, reason: string) {
  return tx(async (c) => {
    const e = (await c.query(`SELECT * FROM fellow_sequence_enrol WHERE seq_enrol_id=$1`, [seqEnrolId])).rows?.[0];
    if (!e) throw new HqError(404, 'Not found');
    await leadFor(c, actor, e.lead_id);
    await c.query(`UPDATE fellow_sequence_enrol SET status='stopped', stop_reason=$2 WHERE seq_enrol_id=$1 AND status='active'`, [seqEnrolId, str(reason, 200) || 'stopped by hand']);
    return { ok: true };
  });
}

/** Send due sequence emails. Stops on unsubscribe, on a lost lead, and once the lead reaches the proposal. */
export async function runSequences(now = new Date()): Promise<{ sent: number; stopped: number }> {
  const c = getPool();
  const due = (await c.query(
    `SELECT e.*, s.steps, s.status AS seq_status, ct.name AS contact_name, ct.email, l.name AS college, l.stage FROM fellow_sequence_enrol e
       JOIN fellow_sequence s ON s.sequence_id=e.sequence_id JOIN fellow_lead_contact ct ON ct.contact_id=e.contact_id JOIN fellow_lead l ON l.lead_id=e.lead_id
      WHERE e.status='active' AND e.next_at <= $1 LIMIT 500`,
    [now]
  )).rows || [];
  if (!due.length) return { sent: 0, stopped: 0 };
  const db = loadDb();
  let sent = 0;
  let stopped = 0;
  const stageIdx = (s: string) => SALES_STAGES.indexOf(s as SalesStage);
  for (const e of due) {
    const steps = j<SequenceStep[]>(e.steps, []);
    let stop: string | null = null;
    if (e.seq_status !== 'active') stop = 'sequence archived';
    else if (e.stage === 'lost') stop = 'lead lost';
    else if (stageIdx(e.stage) >= stageIdx('proposal')) stop = 'lead reached the proposal';
    else if (isSuppressed(db, e.email)) stop = 'unsubscribed';
    if (stop) {
      await c.query(`UPDATE fellow_sequence_enrol SET status='stopped', stop_reason=$2 WHERE seq_enrol_id=$1`, [e.seq_enrol_id, stop]);
      stopped++;
      continue;
    }
    const st = steps[e.step];
    // The full name as recorded ("Ms Iyer", "Dr Rao"): college contacts are addressed formally.
    const fill = (t: string) => t.replace(/\{\{\s*name\s*\}\}/g, String(e.contact_name).trim()).replace(/\{\{\s*college\s*\}\}/g, e.college);
    const id = queueFellowMail(db, { to: e.email, name: e.contact_name, subject: fill(st.subject), body: fill(st.body), ctaUrl: '/fellowship/colleges', ctaLabel: 'How the Fellowship works', note: 'TiEEdu Final Year Fellowship · You get this because of your role at your college.', source: 'fellowship:sales' });
    if (!id) {
      await c.query(`UPDATE fellow_sequence_enrol SET status='stopped', stop_reason='address cannot be mailed' WHERE seq_enrol_id=$1`, [e.seq_enrol_id]);
      stopped++;
      continue;
    }
    sent++;
    const next = e.step + 1;
    if (next >= steps.length) await c.query(`UPDATE fellow_sequence_enrol SET step=$2, status='done' WHERE seq_enrol_id=$1`, [e.seq_enrol_id, next]);
    else await c.query(`UPDATE fellow_sequence_enrol SET step=$2, next_at=$3 WHERE seq_enrol_id=$1`, [e.seq_enrol_id, next, new Date(new Date(e.started_at).getTime() + steps[next].day * 86_400_000)]);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, actor_id, actor_email) VALUES ($1,'email',$2,'system','sequence')`, [e.lead_id, `Sequence email ${e.step + 1} of ${steps.length} queued to ${e.contact_name}: ${fill(st.subject)}`]);
  }
  saveDb(db);
  return { sent, stopped };
}

// ---------------------------------------------------------------------------
// Website "Book a call" form
// ---------------------------------------------------------------------------

const FREE_MAIL = /@(gmail|yahoo|outlook|hotmail|rediffmail|icloud|proton(mail)?|live|aol)\./i;

export async function websiteLead(input: any) {
  if (input?.company_website) return { ok: true }; // honeypot: bots fill every field
  const college = str(input?.college_name, 160);
  const name = str(input?.name, 120);
  const email = str(input?.email, 200).toLowerCase();
  if (college.length < 3 || name.length < 2) throw new HqError(400, 'Give your name and your college.');
  if (!validEmail(email)) throw new HqError(400, 'Give a valid email address so we can reply.');
  if (input?.consent !== true) throw new HqError(400, 'Tick the box so we may contact you about this request.');
  const size = intOrNull(input?.final_year_size);
  const domain = domainOf(input?.website) || (FREE_MAIL.test(email) ? null : email.split('@')[1]);
  return tx(async (c) => {
    const existing = domain ? (await c.query(`SELECT * FROM fellow_lead WHERE domain=$1`, [domain])).rows?.[0] : null;
    let lead = existing;
    if (!lead) {
      const owner = (await c.query(`SELECT user_id, email FROM fellow_access WHERE status='active' AND hq_role IN ('sales_manager','fellowship_advisor','hq_owner') ORDER BY CASE hq_role WHEN 'sales_manager' THEN 0 WHEN 'fellowship_advisor' THEN 1 ELSE 2 END, created_at LIMIT 1`)).rows?.[0];
      lead = (await c.query(
        `INSERT INTO fellow_lead (name, city, website, domain, final_year_size, source, owner_id, owner_email, next_step, next_step_at, created_by) VALUES ($1,$2,$3,$4,$5,'website',$6,$7,'Call back about the website request',$8,'website') RETURNING *`,
        [college, str(input?.city, 80), str(input?.website, 300), domain, Number.isNaN(size as number) ? null : size, owner?.user_id || null, owner?.email || '', new Date(Date.now() + 2 * 86_400_000)]
      )).rows[0];
    }
    const known = (await c.query(`SELECT 1 FROM fellow_lead_contact WHERE lead_id=$1 AND LOWER(email)=$2`, [lead.lead_id, email])).rows?.length;
    if (!known) await c.query(`INSERT INTO fellow_lead_contact (lead_id, name, role, email, phone, lawful_basis, basis_note) VALUES ($1,$2,$3,$4,$5,'consent','Asked for a call on the website form')`, [lead.lead_id, name, str(input?.role, 80), email, str(input?.phone, 30)]);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, actor_id, actor_email) VALUES ($1,'website',$2,'website','')`, [lead.lead_id, `Website request from ${name}${input?.role ? ` (${str(input.role, 80)})` : ''}: ${str(input?.message, 1500) || 'no message'}`]);
    await c.query(`UPDATE fellow_lead SET last_activity=NOW() WHERE lead_id=$1`, [lead.lead_id]);
    if (lead.owner_id) await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, severity) VALUES ($1,'website_lead',$2,'lead',$3,'info')`, [lead.owner_id, `${college} asked for a call on the website`, lead.lead_id]);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Sweep: stale leads (owner, then the sales manager 3 days later), lab started → Live
// ---------------------------------------------------------------------------

export async function runSalesSweep(now = new Date()) {
  const c = getPool();
  let live = 0;
  const ob = (await c.query(`SELECT l.lead_id FROM fellow_lead l JOIN fellow_programme p ON p.programme_id=l.programme_id WHERE l.stage='onboarding' AND p.stage IN ('lab','completed')`)).rows || [];
  for (const x of ob) {
    await c.query(`UPDATE fellow_lead SET stage='live', last_activity=$2 WHERE lead_id=$1`, [x.lead_id, now]);
    await c.query(`INSERT INTO fellow_lead_activity (lead_id, kind, text, actor_id, actor_email) VALUES ($1,'stage','Onboarding → Live: the lab has started','system','')`, [x.lead_id]);
    live++;
  }
  const leads = (await c.query(`SELECT * FROM fellow_lead WHERE stage NOT IN ('lost','live','renewal')`)).rows || [];
  const managers = (await c.query(`SELECT user_id FROM fellow_access WHERE status='active' AND hq_role='sales_manager'`)).rows || [];
  let alerted = 0;
  let escalated = 0;
  for (const l of leads) {
    const why = leadStale(new Date(l.last_activity), l.next_step_at ? new Date(l.next_step_at) : null, l.stage, now);
    if (!why) continue;
    if (!l.stale_alerted && l.owner_id) {
      await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, severity) VALUES ($1,'lead_stale',$2,'lead',$3,'warning')`, [l.owner_id, `${l.name}: ${why.toLowerCase()}`, l.lead_id]);
      await c.query(`UPDATE fellow_lead SET stale_alerted=$2 WHERE lead_id=$1`, [l.lead_id, now]);
      alerted++;
    } else if (l.stale_alerted && !l.stale_escalated && now.getTime() - new Date(l.stale_alerted).getTime() >= 3 * 86_400_000) {
      for (const m of managers.filter((x: any) => x.user_id !== l.owner_id)) await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, severity) VALUES ($1,'lead_stale',$2,'lead',$3,'warning')`, [m.user_id, `${l.name} (${l.owner_email}): ${why.toLowerCase()} for 3 more days`, l.lead_id]);
      await c.query(`UPDATE fellow_lead SET stale_escalated=$2 WHERE lead_id=$1`, [l.lead_id, now]);
      escalated++;
    }
  }
  const seq = await runSequences(now);
  return { live, alerted, escalated, ...seq };
}
