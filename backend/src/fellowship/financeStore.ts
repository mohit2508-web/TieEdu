import { getPool } from '../db/client';
import { HqAuthority, writeHqAudit } from './access';
import { HqError, createApproval, registerApprovalEffect } from './store';
import { inCollegeScope } from './rules';
import { istDay } from './delivery';
import {
  AGEING_BUCKETS,
  COST_KINDS,
  GUARANTEE_ITEMS,
  OVERDUE_ADVISOR_DAYS,
  OVERDUE_FINANCE_DAYS,
  ageingBucket,
  creditError,
  daysOverdue,
  financialYear,
  gstOf,
  invoiceNumber,
  margin,
  paymentStatus,
} from './ops';

/**
 * Fellowship HQ phase 8 — finance (FELLOWSHIP_PORTAL_PLAN.md §4.12).
 * Invoices come from the signed MoU's schedule (advance, mid-lab milestone,
 * outcome), get a sequential number when issued, and track payments and
 * ageing. Credit notes (guarantee misses) and refunds need the programme head.
 * Margin per college = invoiced − credits − refunds − costs (AI spend counted
 * automatically from the gateway).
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
const n = (v: any) => Number(v || 0);
const addDays = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function programmeFor(c: Q, actor: HqAuthority, id: string) {
  const r = await c.query(`SELECT p.*, pc.name AS college_name FROM fellow_programme p LEFT JOIN placement_college pc ON pc.college_id=p.college_id WHERE p.programme_id=$1`, [id]);
  if (!r.rows?.length || !inCollegeScope(actor, r.rows[0].college_id)) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}

// ---------------------------------------------------------------------------
// Settings (TiEEdu's legal name and GSTIN on invoices, the dollar rate for AI spend)
// ---------------------------------------------------------------------------

export interface FinanceSettings {
  legal_name: string;
  gstin: string;
  address: string;
  usd_inr: number;
}
const DEFAULT_FIN: FinanceSettings = { legal_name: '', gstin: '', address: '', usd_inr: 84 };

export async function getFinanceSettings(c: Q = getPool()): Promise<FinanceSettings> {
  const r = (await c.query(`SELECT value FROM fellow_setting WHERE key='finance'`)).rows?.[0];
  return r ? { ...DEFAULT_FIN, ...j<FinanceSettings>(r.value, DEFAULT_FIN) } : { ...DEFAULT_FIN };
}

export async function setFinanceSettings(actor: HqAuthority, input: any) {
  const s: FinanceSettings = { legal_name: str(input?.legal_name, 160), gstin: str(input?.gstin, 15).toUpperCase(), address: str(input?.address, 400), usd_inr: Number(input?.usd_inr) };
  if (s.legal_name.length < 3) throw new HqError(400, 'Give the legal name printed on invoices.');
  if (s.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s.gstin)) throw new HqError(400, 'That GSTIN does not look right (15 characters).');
  if (!(s.usd_inr > 40 && s.usd_inr < 200)) throw new HqError(400, 'Give the dollar rate used for AI spend (for example 84).');
  return tx(async (c) => {
    const before = await getFinanceSettings(c);
    await c.query(`INSERT INTO fellow_setting (key, value, updated_by) VALUES ('finance',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_by=$2, updated_at=NOW()`, [JSON.stringify(s), actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'finance.settings', object_type: 'setting', object_id: 'finance', before, after: s }, c);
    return s;
  });
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

async function invoicesOf(c: Q, pid: string, today: string) {
  const inv: any[] = (await c.query(`SELECT * FROM fellow_invoice WHERE programme_id=$1 ORDER BY due_on, created_at`, [pid])).rows || [];
  const pays = (await c.query(`SELECT p.* FROM fellow_payment p JOIN fellow_invoice i ON i.invoice_id=p.invoice_id WHERE i.programme_id=$1 ORDER BY p.received_on`, [pid])).rows || [];
  return inv.map((x: any) => {
    const paid = pays.filter((p: any) => p.invoice_id === x.invoice_id).reduce((a: number, p: any) => a + n(p.amount_inr), 0);
    const open = ['issued', 'part_paid'].includes(x.status);
    return {
      invoice_id: x.invoice_id,
      number: x.number,
      kind: x.kind,
      description: x.description,
      amount_inr: n(x.amount_inr),
      gst_inr: n(x.gst_inr),
      total_inr: n(x.total_inr),
      due_on: day(x.due_on),
      status: x.status,
      bill_to: x.bill_to,
      college_gstin: x.college_gstin,
      issued_at: iso(x.issued_at),
      paid_inr: paid,
      balance_inr: x.status === 'cancelled' || x.status === 'draft' ? 0 : n(x.total_inr) - paid,
      ageing: open ? ageingBucket(day(x.due_on)!, today) : null,
      days_overdue: open ? daysOverdue(day(x.due_on)!, today) : 0,
      payments: pays.filter((p: any) => p.invoice_id === x.invoice_id).map((p: any) => ({ payment_id: p.payment_id, amount_inr: n(p.amount_inr), received_on: day(p.received_on), method: p.method, reference: p.reference })),
    };
  });
}

async function moneyOf(c: Q, p: any, today: string) {
  const invoices = await invoicesOf(c, p.programme_id, today);
  const credits = (await c.query(`SELECT * FROM fellow_credit WHERE programme_id=$1 ORDER BY created_at DESC`, [p.programme_id])).rows || [];
  const costs = (await c.query(`SELECT * FROM fellow_cost WHERE programme_id=$1 ORDER BY month DESC, created_at DESC`, [p.programme_id])).rows || [];
  const fin = await getFinanceSettings(c);
  const llmUsd = n((await c.query(`SELECT COALESCE(SUM(usd),0) AS s FROM fellow_llm_usage WHERE programme_id=$1`, [p.programme_id])).rows[0].s);
  const llmInr = Math.round(llmUsd * fin.usd_inr);
  const live = invoices.filter((i) => i.status !== 'draft' && i.status !== 'cancelled');
  const approved = credits.filter((x: any) => x.status === 'approved');
  const sum = (rows: any[], k: string) => rows.reduce((a: number, r: any) => a + n(r[k]), 0);
  const ageing: Record<string, number> = Object.fromEntries(AGEING_BUCKETS.map((b) => [b, 0]));
  for (const i of live) if (i.ageing) ageing[i.ageing] += i.balance_inr;
  const costsTotal = sum(costs, 'amount_inr') + llmInr;
  return {
    invoices,
    credits: credits.map((x: any) => ({ credit_id: x.credit_id, kind: x.kind, guarantee_item: x.guarantee_item, guarantee_label: (GUARANTEE_ITEMS as any)[x.guarantee_item] || (x.guarantee_item === 'goodwill' ? 'Goodwill' : null), amount_inr: n(x.amount_inr), extra_weeks: x.extra_weeks, reason: x.reason, status: x.status, approval_id: x.approval_id, created_at: iso(x.created_at) })),
    costs: costs.map((x: any) => ({ cost_id: x.cost_id, kind: x.kind, month: day(x.month)!.slice(0, 7), amount_inr: n(x.amount_inr), note: x.note })),
    llm: { usd: Math.round(llmUsd * 100) / 100, inr: llmInr, usd_inr: fin.usd_inr },
    totals: {
      invoiced_inr: sum(live, 'amount_inr'),
      invoiced_with_gst_inr: sum(live, 'total_inr'),
      received_inr: sum(live, 'paid_inr'),
      outstanding_inr: sum(live, 'balance_inr'),
      overdue_inr: live.filter((i) => i.days_overdue > 0).reduce((a, i) => a + i.balance_inr, 0),
      ageing,
      ...margin({ invoiced: sum(live, 'amount_inr'), credits: sum(approved.filter((x: any) => x.kind === 'credit'), 'amount_inr'), refunds: sum(approved.filter((x: any) => x.kind === 'refund'), 'amount_inr'), costs: costsTotal }),
    },
  };
}

export async function financeOverview(actor: HqAuthority) {
  const c = getPool();
  const today = istDay();
  const ps = (await c.query(`SELECT p.*, pc.name AS college_name FROM fellow_programme p LEFT JOIN placement_college pc ON pc.college_id=p.college_id WHERE p.stage <> 'cancelled' ORDER BY pc.name, p.cohort_label`)).rows || [];
  const rows: any[] = [];
  for (const p of ps.filter((x: any) => inCollegeScope(actor, x.college_id))) {
    const m = await moneyOf(c, p, today);
    rows.push({ programme_id: p.programme_id, college: p.college_name, cohort: p.cohort_label, stage: p.stage, ...m.totals, invoices: m.invoices.length, pending_credits: m.credits.filter((x: any) => x.status === 'pending').length });
  }
  const add = (k: string) => rows.reduce((a, r: any) => a + n(r[k]), 0);
  const ageing: Record<string, number> = Object.fromEntries(AGEING_BUCKETS.map((b) => [b, rows.reduce((a, r: any) => a + n(r.ageing[b]), 0)]));
  return { programmes: rows, totals: { invoiced_inr: add('invoiced_inr'), received_inr: add('received_inr'), outstanding_inr: add('outstanding_inr'), overdue_inr: add('overdue_inr'), revenue_inr: add('revenue_inr'), costs_inr: add('costs_inr'), margin_inr: add('margin_inr'), ageing }, settings: await getFinanceSettings(c) };
}

export async function programmeFinance(actor: HqAuthority, pid: string) {
  const c = getPool();
  const p = await programmeFor(c, actor, pid);
  const m = await moneyOf(c, p, istDay());
  const mou = await signedMouFor(c, pid);
  return { programme: { programme_id: p.programme_id, college: p.college_name, cohort: p.cohort_label, lab_start: day(p.lab_start), lab_end: day(p.lab_end) }, ...m, schedule_available: !!mou, guarantee_items: Object.entries(GUARANTEE_ITEMS).map(([key, label]) => ({ key, label })), cost_kinds: COST_KINDS };
}

async function signedMouFor(c: Q, pid: string) {
  return (await c.query(
    `SELECT m.signed_on, m.version, pr.quote, pr.pricing FROM fellow_lead l JOIN fellow_mou m ON m.lead_id=l.lead_id AND m.status='signed' JOIN fellow_proposal pr ON pr.proposal_id=m.proposal_id WHERE l.programme_id=$1 ORDER BY m.version DESC LIMIT 1`,
    [pid]
  )).rows?.[0] || null;
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

/** Draft the three invoices of the MoU's schedule. Safe to run twice. */
export async function draftSchedule(actor: HqAuthority, pid: string) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const mou = await signedMouFor(c, pid);
    if (!mou) throw new HqError(409, 'No signed MoU is linked to this college. Add invoices by hand instead.');
    const q = j<any>(mou.quote, {});
    const gstPct = n(j<any>(mou.pricing, {}).gst_pct ?? 18);
    const signed = day(mou.signed_on) || istDay();
    const due: Record<string, string> = {
      advance: addDays(signed, 7),
      milestone: p.lab_start ? addDays(day(p.lab_start)!, 60) : addDays(signed, 90),
      outcome: p.lab_end ? addDays(day(p.lab_end)!, 30) : addDays(signed, 240),
    };
    const kinds = ['advance', 'milestone', 'outcome'];
    let made = 0;
    for (const [i, s] of (q.schedule || []).entries()) {
      const kind = kinds[i] || 'other';
      const amount = n(s.inr);
      if (!(amount > 0)) continue;
      const gst = gstOf(amount, gstPct);
      const r = await c.query(
        `INSERT INTO fellow_invoice (programme_id, kind, schedule_key, description, amount_inr, gst_pct, gst_inr, total_inr, due_on, bill_to, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (programme_id, schedule_key) WHERE schedule_key IS NOT NULL DO NOTHING RETURNING invoice_id`,
        [pid, kind, `mou-v${mou.version}-${kind}`, `TiEEdu Final Year Fellowship, ${p.cohort_label}: ${s.label.toLowerCase()} (${s.pct}% of ${q.students} students at Rs ${n(q.per_student_inr).toLocaleString('en-IN')})`, amount, gstPct, gst, amount + gst, due[kind] || addDays(signed, 30), p.college_name || '', actor.userId]
      );
      made += r.rowCount || 0;
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'invoice.schedule', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { drafted: made } }, c);
    return { drafted: made };
  });
}

export async function createInvoice(actor: HqAuthority, pid: string, input: any) {
  const amount = Math.round(Number(input?.amount_inr));
  const desc = str(input?.description, 300);
  const dueOn = String(input?.due_on || '').slice(0, 10);
  if (!(amount > 0)) throw new HqError(400, 'The amount (before GST) must be more than zero.');
  if (desc.length < 5) throw new HqError(400, 'Describe what the invoice is for.');
  if (!DATE_RE.test(dueOn)) throw new HqError(400, 'Give the due date.');
  const gstPct = Number(input?.gst_pct ?? 18);
  if (!(gstPct >= 0 && gstPct <= 28)) throw new HqError(400, 'GST looks wrong.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const gst = gstOf(amount, gstPct);
    const r = await c.query(`INSERT INTO fellow_invoice (programme_id, kind, description, amount_inr, gst_pct, gst_inr, total_inr, due_on, bill_to, created_by) VALUES ($1,'other',$2,$3,$4,$5,$6,$7,$8,$9) RETURNING invoice_id`, [pid, desc, amount, gstPct, gst, amount + gst, dueOn, p.college_name || '', actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'invoice.create', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { amount, due_on: dueOn } }, c);
    return { invoice_id: r.rows[0].invoice_id };
  });
}

async function invoiceFor(c: Q, actor: HqAuthority, id: string, lock = false) {
  const i = (await c.query(`SELECT * FROM fellow_invoice WHERE invoice_id=$1 ${lock ? 'FOR UPDATE' : ''}`, [id])).rows?.[0];
  if (!i) throw new HqError(404, 'Invoice not found');
  const p = await programmeFor(c, actor, i.programme_id);
  return { i, p };
}

/** Issue: the invoice gets the next number of the financial year and can no longer be edited. */
export async function issueInvoice(actor: HqAuthority, id: string, input: any) {
  return tx(async (c) => {
    const { i, p } = await invoiceFor(c, actor, id, true);
    if (i.status !== 'draft') throw new HqError(409, `This invoice is already ${i.status}.`);
    const fin = await getFinanceSettings(c);
    if (!fin.legal_name) throw new HqError(409, 'Set TiEEdu’s legal name (and GSTIN) in finance settings before issuing invoices.');
    const billTo = str(input?.bill_to, 300) || i.bill_to;
    const gstin = str(input?.college_gstin, 15).toUpperCase();
    if (billTo.length < 3) throw new HqError(400, 'Who is the invoice addressed to?');
    if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) throw new HqError(400, 'The college GSTIN does not look right.');
    const fy = financialYear(new Date());
    const seq = (await c.query(`INSERT INTO fellow_invoice_seq (fy, last) VALUES ($1, 1) ON CONFLICT (fy) DO UPDATE SET last = fellow_invoice_seq.last + 1 RETURNING last`, [fy])).rows[0].last;
    const number = invoiceNumber(fy, Number(seq));
    await c.query(`UPDATE fellow_invoice SET status='issued', number=$2, bill_to=$3, college_gstin=$4, issued_at=NOW() WHERE invoice_id=$1`, [id, number, billTo, gstin]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'invoice.issue', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { number, total: n(i.total_inr) } }, c);
    return { number };
  });
}

export async function cancelInvoice(actor: HqAuthority, id: string, reason: string) {
  return tx(async (c) => {
    const { i, p } = await invoiceFor(c, actor, id, true);
    if (!['draft', 'issued'].includes(i.status)) throw new HqError(409, 'Only an unpaid invoice can be cancelled. Use a credit note or refund instead.');
    if ((await c.query(`SELECT 1 FROM fellow_payment WHERE invoice_id=$1`, [id])).rows?.length) throw new HqError(409, 'This invoice has payments; use a credit note or refund instead.');
    if (reason.trim().length < 5) throw new HqError(400, 'Say why the invoice is cancelled.');
    await c.query(`UPDATE fellow_invoice SET status='cancelled', notes=$2 WHERE invoice_id=$1`, [id, reason.trim()]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'invoice.cancel', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, before: { status: i.status }, after: { number: i.number }, reason }, c);
    return { ok: true };
  });
}

export async function recordPayment(actor: HqAuthority, id: string, input: any) {
  const amount = Math.round(Number(input?.amount_inr));
  const on = String(input?.received_on || '').slice(0, 10);
  const method = String(input?.method || '');
  const ref = str(input?.reference, 80);
  if (!(amount > 0)) throw new HqError(400, 'The amount must be more than zero.');
  if (!DATE_RE.test(on) || on > istDay()) throw new HqError(400, 'Give the date the money arrived (not in the future).');
  if (!['bank', 'upi', 'cheque', 'other'].includes(method)) throw new HqError(400, 'Choose bank transfer, UPI, cheque or other.');
  if (ref.length < 4) throw new HqError(400, 'Give the bank or UPI reference, so the payment can be traced.');
  return tx(async (c) => {
    const { i, p } = await invoiceFor(c, actor, id, true);
    if (!['issued', 'part_paid'].includes(i.status)) throw new HqError(409, i.status === 'draft' ? 'Issue the invoice before recording payments.' : `This invoice is ${i.status}.`);
    const paid = n((await c.query(`SELECT COALESCE(SUM(amount_inr),0) AS s FROM fellow_payment WHERE invoice_id=$1`, [id])).rows[0].s);
    const balance = n(i.total_inr) - paid;
    if (amount > balance) throw new HqError(400, `That is more than the balance of ₹${balance.toLocaleString('en-IN')}. Check the amount.`);
    await c.query(`INSERT INTO fellow_payment (invoice_id, amount_inr, received_on, method, reference, recorded_by) VALUES ($1,$2,$3,$4,$5,$6)`, [id, amount, on, method, ref, actor.userId]);
    const status = paymentStatus(n(i.total_inr), paid + amount, i.status);
    await c.query(`UPDATE fellow_invoice SET status=$2 WHERE invoice_id=$1`, [id, status]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'payment.record', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { invoice: i.number, amount, reference: ref, status } }, c);
    return { status, balance_inr: balance - amount };
  });
}

export async function invoicePdf(actor: HqAuthority, id: string): Promise<{ pdf: Buffer; filename: string }> {
  const c = getPool();
  const { i, p } = await invoiceFor(c, actor, id);
  if (i.status === 'draft') throw new HqError(409, 'Issue the invoice first; drafts have no number.');
  const fin = await getFinanceSettings(c);
  const paid = n((await c.query(`SELECT COALESCE(SUM(amount_inr),0) AS s FROM fellow_payment WHERE invoice_id=$1`, [id])).rows[0].s);
  const { buildInvoicePdf } = await import('./opsPdf');
  const pdf = await buildInvoicePdf({ fin, number: i.number, issued: new Date(i.issued_at), due: day(i.due_on)!, bill_to: i.bill_to, college_gstin: i.college_gstin, description: i.description, amount: n(i.amount_inr), gst_pct: n(i.gst_pct), gst: n(i.gst_inr), total: n(i.total_inr), paid, cancelled: i.status === 'cancelled', cohort: p.cohort_label });
  return { pdf, filename: `${String(i.number).replace(/\//g, '-')}.pdf` };
}

// ---------------------------------------------------------------------------
// Credits and refunds (two-person)
// ---------------------------------------------------------------------------

export async function requestCredit(actor: HqAuthority, pid: string, input: any) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const kind = String(input?.kind || '');
    const amount = Math.round(Number(input?.amount_inr));
    const reason = str(input?.reason, 2000);
    const item = input?.guarantee_item ? String(input.guarantee_item) : null;
    const paid = n((await c.query(`SELECT COALESCE(SUM(pm.amount_inr),0) AS s FROM fellow_payment pm JOIN fellow_invoice i ON i.invoice_id=pm.invoice_id WHERE i.programme_id=$1`, [pid])).rows[0].s);
    const refunded = n((await c.query(`SELECT COALESCE(SUM(amount_inr),0) AS s FROM fellow_credit WHERE programme_id=$1 AND kind='refund' AND status IN ('approved','pending')`, [pid])).rows[0].s);
    const why = creditError(kind, amount, reason, item, paid - refunded);
    if (why) throw new HqError(400, why);
    const weeks = Math.max(0, Math.min(8, Math.floor(Number(input?.extra_weeks) || 0)));
    const ins = await c.query(`INSERT INTO fellow_credit (programme_id, invoice_id, kind, guarantee_item, amount_inr, extra_weeks, reason, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING credit_id`, [pid, str(input?.invoice_id, 64) || null, kind, kind === 'credit' ? item : null, amount, weeks, reason, actor.userId]);
    const a = await createApproval(
      actor,
      {
        kind: kind === 'refund' ? 'refund' : 'credit_note',
        object_type: 'credit',
        object_id: ins.rows[0].credit_id,
        college_id: p.college_id,
        summary: `${kind === 'refund' ? 'Refund' : 'Credit note'} of ₹${amount.toLocaleString('en-IN')} to ${p.college_name || p.cohort_label}${weeks ? ` and ${weeks} free extra weeks` : ''}`,
        payload: { amount_inr: amount, kind, guarantee_item: item, extra_weeks: weeks, reason },
      },
      c
    );
    await c.query(`UPDATE fellow_credit SET approval_id=$2 WHERE credit_id=$1`, [ins.rows[0].credit_id, a.approval_id]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `${kind}.request`, object_type: 'programme', object_id: pid, college_id: p.college_id, after: { amount, item, weeks }, reason }, c);
    return { credit_id: ins.rows[0].credit_id, approval_id: a.approval_id };
  });
}

for (const kind of ['credit_note', 'refund'] as const) {
  registerApprovalEffect(kind, {
    approved: async (c, approval, actor) => {
      const r = (await c.query(`SELECT * FROM fellow_credit WHERE credit_id=$1 FOR UPDATE`, [approval.object_id])).rows?.[0];
      if (!r || r.status !== 'pending' || r.approval_id !== approval.approval_id) throw new HqError(409, 'This request is no longer waiting for this approval.');
      await c.query(`UPDATE fellow_credit SET status='approved', decided_at=NOW() WHERE credit_id=$1`, [r.credit_id]);
      const p = (await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [r.programme_id])).rows[0];
      // The other half of the guarantee: affected students get free extra weeks, planned by the College Advisor.
      if (r.extra_weeks > 0) {
        await c.query(`INSERT INTO fellow_task (title, detail, owner_id, owner_email, created_by, college_id, object_type, object_id, due_at) VALUES ($1,$2,$3,$4,$5,$6,'programme',$7,$8)`, [
          `Plan ${r.extra_weeks} free extra weeks for the affected students`,
          `Approved with the credit note: ${r.reason}`,
          p.advisor_id,
          p.advisor_email,
          actor.userId,
          p.college_id,
          p.programme_id,
          new Date(Date.now() + 7 * 86_400_000),
        ]);
      }
      await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `${r.kind}.approved`, object_type: 'programme', object_id: r.programme_id, college_id: p.college_id, after: { amount: n(r.amount_inr), weeks: r.extra_weeks } }, c);
    },
    closed: async (c, approval) => {
      await c.query(`UPDATE fellow_credit SET status='rejected', decided_at=NOW() WHERE credit_id=$1 AND approval_id=$2 AND status='pending'`, [approval.object_id, approval.approval_id]);
    },
  });
}

// ---------------------------------------------------------------------------
// Costs
// ---------------------------------------------------------------------------

export async function addCost(actor: HqAuthority, pid: string, input: any) {
  const kind = String(input?.kind || '');
  const month = String(input?.month || '').slice(0, 7);
  const amount = Math.round(Number(input?.amount_inr));
  if (!(COST_KINDS as readonly string[]).includes(kind) || kind === 'llm') throw new HqError(400, 'Choose mentors, TAs, travel, venue or other. AI spend is counted automatically.');
  if (!/^\d{4}-\d{2}$/.test(month)) throw new HqError(400, 'Choose the month.');
  if (!(amount > 0)) throw new HqError(400, 'The amount must be more than zero.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    await c.query(`INSERT INTO fellow_cost (programme_id, kind, month, amount_inr, note, recorded_by) VALUES ($1,$2,$3,$4,$5,$6)`, [pid, kind, `${month}-01`, amount, str(input?.note, 300), actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'cost.add', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { kind, month, amount } }, c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Sweep: overdue invoices (finance at 7 days, the College Advisor at 15)
// ---------------------------------------------------------------------------

export async function runFinanceSweep(now = new Date()) {
  const c = getPool();
  const today = istDay(now);
  const rows = (await c.query(`SELECT i.*, p.advisor_id, p.college_id, p.cohort_label FROM fellow_invoice i JOIN fellow_programme p ON p.programme_id=i.programme_id WHERE i.status IN ('issued','part_paid')`)).rows || [];
  const finance = (await c.query(`SELECT user_id FROM fellow_access WHERE status='active' AND hq_role='finance'`)).rows || [];
  let fin = 0;
  let adv = 0;
  for (const i of rows) {
    const d = daysOverdue(day(i.due_on)!, today);
    if (d >= OVERDUE_FINANCE_DAYS && !i.reminded_finance_at) {
      for (const f of finance) await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, college_id, severity) VALUES ($1,'invoice_overdue',$2,'invoice',$3,$4,'warning')`, [f.user_id, `Invoice ${i.number} (${i.cohort_label}) is ${d} days overdue`, i.invoice_id, i.college_id]);
      await c.query(`UPDATE fellow_invoice SET reminded_finance_at=$2 WHERE invoice_id=$1`, [i.invoice_id, now]);
      fin++;
    }
    if (d >= OVERDUE_ADVISOR_DAYS && !i.reminded_advisor_at && i.advisor_id) {
      await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, college_id, severity) VALUES ($1,'invoice_overdue',$2,'invoice',$3,$4,'warning')`, [i.advisor_id, `Invoice ${i.number} is ${d} days overdue; please follow up with the college`, i.invoice_id, i.college_id]);
      await c.query(`UPDATE fellow_invoice SET reminded_advisor_at=$2 WHERE invoice_id=$1`, [i.invoice_id, now]);
      adv++;
    }
  }
  return { finance_alerts: fin, advisor_alerts: adv };
}
