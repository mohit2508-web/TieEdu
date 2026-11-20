import { getPool } from '../db/client';
import { loadDb, saveDb } from '../data/db';
import { HqAuthority, writeHqAudit } from './access';
import { HqError, createApproval, registerApprovalEffect } from './store';
import { inCollegeScope } from './rules';
import { claimsGate } from './salesStore';
import { isSuppressed, queueFellowMail, validEmail } from './fellowMail';
import { sendToUser } from '../lib/messaging';
import { BULK_THRESHOLD, CAMPAIGN_AUDIENCES, CampaignAudience, capAllows } from './sales';

/**
 * Fellowship HQ phase 7 — student campaigns inside a signed college
 * (FELLOWSHIP_PORTAL_PLAN.md §4.3). There is no cold selling: only students
 * on the college's roll list are reached. Every text passes the claims
 * checker; a student gets at most 1 campaign message a day and 4 a week;
 * sends to more than 200 people need a second person.
 *
 * Registered students are reached through their TiEEdu notifications (in-app,
 * push and email, by their own settings); students not yet registered get an
 * email with an unsubscribe link.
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
const str = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);

async function programmeFor(c: Q, actor: HqAuthority, id: string) {
  const r = await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [id]);
  if (!r.rows?.length || !inCollegeScope(actor, r.rows[0].college_id)) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}

export const AUDIENCE_LABEL: Record<CampaignAudience, string> = {
  not_registered: 'On the roll list, not registered yet',
  registered_no_slot: 'Registered, no test slot booked',
  registered: 'Every registered student',
};

async function audience(c: Q, pid: string, a: CampaignAudience) {
  const where =
    a === 'not_registered'
      ? `e.status='listed'`
      : a === 'registered'
        ? `e.status='registered'`
        : `e.status='registered' AND NOT EXISTS (SELECT 1 FROM fellow_booking b WHERE b.enrol_id=e.enrol_id AND b.status='booked')`;
  return (await c.query(`SELECT e.enrol_id, e.name, e.email, e.user_id, e.status FROM fellow_enrolment e WHERE e.programme_id=$1 AND ${where}`, [pid])).rows || [];
}

function campaignView(r: any) {
  return { campaign_id: r.campaign_id, name: r.name, audience: r.audience, audience_label: AUDIENCE_LABEL[r.audience as CampaignAudience], subject: r.subject, body: r.body, cta: r.cta, status: r.status, recipients: r.recipients, stats: j(r.stats, {}), approval_id: r.approval_id, created_at: iso(r.created_at), sent_at: iso(r.sent_at) };
}

export async function listCampaigns(actor: HqAuthority, pid: string) {
  const c = getPool();
  await programmeFor(c, actor, pid);
  const rows = (await c.query(`SELECT * FROM fellow_campaign WHERE programme_id=$1 ORDER BY created_at DESC`, [pid])).rows || [];
  const sizes: Record<string, number> = {};
  for (const a of CAMPAIGN_AUDIENCES) sizes[a] = (await audience(c, pid, a)).length;
  return { campaigns: rows.map(campaignView), audiences: CAMPAIGN_AUDIENCES.map((a) => ({ key: a, label: AUDIENCE_LABEL[a], size: sizes[a] })), bulk_threshold: BULK_THRESHOLD };
}

export async function createCampaign(actor: HqAuthority, pid: string, input: any) {
  const name = str(input?.name, 120);
  const subject = str(input?.subject, 120);
  const body = str(input?.body, 4000);
  const aud = String(input?.audience || '') as CampaignAudience;
  if (name.length < 3) throw new HqError(400, 'Name the campaign.');
  if (!(CAMPAIGN_AUDIENCES as readonly string[]).includes(aud)) throw new HqError(400, 'Choose who receives it.');
  if (subject.length < 5) throw new HqError(400, 'Write a subject (5 characters or more).');
  if (body.length < 30) throw new HqError(400, 'Write the message (30 characters or more).');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    if (['setup', 'cancelled'].includes(p.stage)) throw new HqError(409, 'Campaigns start once the college is open for enrolment.');
    await claimsGate(c, `${subject}\n${body}`, input?.claims_approval_id, 'This message');
    const r = await c.query(
      `INSERT INTO fellow_campaign (programme_id, name, audience, subject, body, cta, claims_approval_id, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [pid, name, aud, subject, body, aud === 'registered_no_slot' ? 'book' : aud === 'not_registered' ? 'register' : 'page', input?.claims_approval_id || null, actor.userId]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'campaign.create', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { campaign: name, audience: aud } }, c);
    return campaignView(r.rows[0]);
  });
}

/** Send now, or ask for approval when it reaches more than BULK_THRESHOLD people. */
export async function sendCampaign(actor: HqAuthority, pid: string, cid: string, note: string) {
  const res = await tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const k = (await c.query(`SELECT * FROM fellow_campaign WHERE campaign_id=$1 AND programme_id=$2 FOR UPDATE`, [cid, pid])).rows?.[0];
    if (!k) throw new HqError(404, 'Campaign not found');
    if (k.status !== 'draft') throw new HqError(409, `This campaign is ${k.status}.`);
    const people = await audience(c, pid, k.audience);
    if (!people.length) throw new HqError(409, 'Nobody is in this audience right now.');
    if (people.length > BULK_THRESHOLD) {
      const a = await createApproval(actor, { kind: 'bulk_send', object_type: 'campaign', object_id: cid, college_id: p.college_id, summary: `Send "${k.name}" to ${people.length} students of ${p.cohort_label}`, payload: { subject: k.subject, body: k.body, audience: k.audience, recipients: people.length }, note: note || null }, c);
      await c.query(`UPDATE fellow_campaign SET status='pending', approval_id=$2, recipients=$3 WHERE campaign_id=$1`, [cid, a.approval_id, people.length]);
      return { status: 'pending', approval_id: a.approval_id, recipients: people.length, after: null as null | (() => void) };
    }
    const after = await materialise(c, p, k, actor.userId);
    return { status: 'sent', approval_id: null, recipients: people.length, after };
  });
  res.after?.();
  const { after: _a, ...out } = res;
  return out;
}

async function materialise(c: Q, p: any, k: any, actorId: string): Promise<() => void> {
  const people = await audience(c, p.programme_id, k.audience);
  const now = new Date();
  const db = loadDb();
  const stats = { queued: 0, notified: 0, skipped_cap: 0, skipped_unsubscribed: 0, skipped_no_email: 0 };
  const notify: Array<{ user_id: string }> = [];
  const url = `/fellowship/c/${p.slug}`;
  const ctaLabel = k.cta === 'register' ? 'Register for the Fellowship' : k.cta === 'book' ? 'Book your test slot' : 'Open your Fellowship page';
  for (const s of people) {
    const prev = ((await c.query(`SELECT created_at FROM fellow_campaign_send WHERE enrol_id=$1 AND status='queued' AND created_at > $2`, [s.enrol_id, new Date(now.getTime() - 7 * 86_400_000)])).rows || []).map((x: any) => new Date(x.created_at));
    let status = 'queued';
    let channel = s.user_id ? 'notification' : 'email';
    if (!capAllows(prev, now)) status = 'skipped_cap';
    else if (!s.user_id) {
      if (!s.email || !validEmail(s.email)) status = 'skipped_no_email';
      else if (isSuppressed(db, s.email)) status = 'skipped_unsubscribed';
      else {
        const id = queueFellowMail(db, { to: s.email, name: s.name, subject: k.subject, body: k.body, ctaUrl: url, ctaLabel, note: `TiEEdu Final Year Fellowship at ${p.cohort_label}. You are on your college's final-year list.`, source: `fellowship:${p.programme_id}`, tags: [`fellowship-${p.slug}`] });
        if (!id) status = 'skipped_unsubscribed';
      }
    } else {
      notify.push({ user_id: s.user_id });
    }
    if (status !== 'queued') channel = 'none';
    await c.query(`INSERT INTO fellow_campaign_send (campaign_id, enrol_id, channel, status, created_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [k.campaign_id, s.enrol_id, channel, status, now]);
    if (status === 'queued') {
      if (channel === 'email') stats.queued++;
      else stats.notified++;
    } else (stats as any)[status]++;
  }
  await c.query(`UPDATE fellow_campaign SET status='sent', sent_at=$2, recipients=$3, stats=$4 WHERE campaign_id=$1`, [k.campaign_id, now, people.length, JSON.stringify(stats)]);
  await writeHqAudit({ actor_id: actorId, actor_email: '', action: 'campaign.send', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { campaign: k.name, ...stats } }, c);
  saveDb(db);
  return () => {
    for (const n of notify) {
      void Promise.resolve(
        sendToUser(n.user_id, { type: 'fellowship.campaign', topic: 'learning', transactional: false, title: k.subject, body: k.body, url, ctaLabel, dedupe: `fcamp:${k.campaign_id}` } as any)
      ).catch(() => undefined);
    }
  };
}

registerApprovalEffect('bulk_send', {
  approved: async (c, approval, actor) => {
    const k = (await c.query(`SELECT * FROM fellow_campaign WHERE campaign_id=$1 FOR UPDATE`, [approval.object_id])).rows?.[0];
    if (!k || k.status !== 'pending' || k.approval_id !== approval.approval_id) throw new HqError(409, 'This campaign is no longer waiting for this approval.');
    if (k.subject !== approval.payload?.subject || k.body !== approval.payload?.body) throw new HqError(409, 'The message changed after the request.');
    const p = (await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [k.programme_id])).rows[0];
    return materialise(c, p, k, actor.userId);
  },
  closed: async (c, approval) => {
    await c.query(`UPDATE fellow_campaign SET status='draft', approval_id=NULL WHERE campaign_id=$1 AND approval_id=$2 AND status='pending'`, [approval.object_id, approval.approval_id]);
  },
});

export async function cancelCampaign(actor: HqAuthority, pid: string, cid: string) {
  return tx(async (c) => {
    await programmeFor(c, actor, pid);
    const k = (await c.query(`SELECT * FROM fellow_campaign WHERE campaign_id=$1 AND programme_id=$2 FOR UPDATE`, [cid, pid])).rows?.[0];
    if (!k || !['draft', 'pending'].includes(k.status)) throw new HqError(409, 'Only a draft or waiting campaign can be cancelled.');
    if (k.approval_id) await c.query(`UPDATE fellow_approval SET state='withdrawn', decided_at=NOW() WHERE approval_id=$1 AND state='pending'`, [k.approval_id]);
    await c.query(`UPDATE fellow_campaign SET status='cancelled' WHERE campaign_id=$1`, [cid]);
    return { ok: true };
  });
}

