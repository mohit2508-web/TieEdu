import type { Queryable } from '../db/db';
import { canonicalJson, sha256 } from '../lib/crypto';

/**
 * Hash-chained audit log (TIEEDU_EXAM_PORTAL_PLAN.md §5).
 *
 * Each row's hash covers its own fields AND the previous row's hash, so
 * changing or deleting any old row breaks every hash after it, and
 * `verifyAuditChain` says exactly where. The table also has a trigger that
 * refuses UPDATE, DELETE and TRUNCATE (db/schema.ts).
 *
 * `appendAudit` MUST run inside the same transaction as the change it records
 * (services call it from `db.tx`): it locks the single head row, so writers
 * queue up and the chain never forks, and a rolled-back change leaves no entry.
 */

export const GENESIS_HASH = sha256('tieedu-exam-audit-genesis-v1');

export type ActorType = 'staff' | 'candidate' | 'org_member' | 'system';

export interface AuditInput {
  actor_type: ActorType;
  actor_id: string | null;
  action: string;
  target_type?: string | null;
  target_id?: string | null;
  detail?: Record<string, unknown>;
  ip?: string | null;
}

export interface AuditRow {
  seq: number;
  at: string;
  actor_type: string;
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  detail: Record<string, unknown>;
  ip: string | null;
  prev_hash: string;
  hash: string;
}

export function auditHash(r: Omit<AuditRow, 'hash'>): string {
  return sha256(
    canonicalJson({
      seq: Number(r.seq),
      at: r.at,
      actor_type: r.actor_type,
      actor_id: r.actor_id ?? null,
      action: r.action,
      target_type: r.target_type ?? null,
      target_id: r.target_id ?? null,
      detail: r.detail ?? {},
      ip: r.ip ?? null,
      prev_hash: r.prev_hash,
    })
  );
}

export async function appendAudit(q: Queryable, e: AuditInput, now = new Date()): Promise<AuditRow> {
  const head = (await q.query<{ seq: string; hash: string }>('SELECT seq, hash FROM ex_audit_head WHERE id = 1 FOR UPDATE')).rows[0];
  if (!head) throw new Error('ex_audit_head is missing: run the migrations');
  const base: Omit<AuditRow, 'hash'> = {
    seq: Number(head.seq) + 1,
    at: now.toISOString(),
    actor_type: e.actor_type,
    actor_id: e.actor_id ?? null,
    action: e.action,
    target_type: e.target_type ?? null,
    target_id: e.target_id ?? null,
    // Round-trip through JSON so `undefined` and class instances hash the way they will be stored.
    detail: JSON.parse(JSON.stringify(e.detail ?? {})),
    ip: e.ip ?? null,
    prev_hash: head.hash,
  };
  const row: AuditRow = { ...base, hash: auditHash(base) };
  await q.query(
    `INSERT INTO ex_audit (seq, at, actor_type, actor_id, action, target_type, target_id, detail, ip, prev_hash, hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [row.seq, row.at, row.actor_type, row.actor_id, row.action, row.target_type, row.target_id, JSON.stringify(row.detail), row.ip, row.prev_hash, row.hash]
  );
  await q.query('UPDATE ex_audit_head SET seq = $1, hash = $2 WHERE id = 1', [row.seq, row.hash]);
  return row;
}

export interface ChainReport {
  ok: boolean;
  count: number;
  headSeq: number;
  /** First sequence number where the chain is broken, with the reason. */
  brokenAt?: number;
  reason?: string;
}

export async function verifyAuditChain(q: Queryable, batch = 1000): Promise<ChainReport> {
  let prev = GENESIS_HASH;
  let expectedSeq = 1;
  let count = 0;
  const startHead = (await q.query<{ seq: string }>('SELECT seq FROM ex_audit_head WHERE id = 1')).rows[0];
  const headSeqAtStart = Number(startHead?.seq ?? -1);
  for (;;) {
    const rows = (
      await q.query<AuditRow>(
        `SELECT seq, at, actor_type, actor_id, action, target_type, target_id, detail, ip, prev_hash, hash
         FROM ex_audit WHERE seq >= $1 ORDER BY seq LIMIT $2`,
        [expectedSeq, batch]
      )
    ).rows;
    for (const raw of rows) {
      const r = { ...raw, seq: Number(raw.seq), detail: typeof raw.detail === 'string' ? JSON.parse(raw.detail) : raw.detail };
      const headSeq = headSeqAtStart;
      if (r.seq !== expectedSeq) return { ok: false, count, headSeq, brokenAt: expectedSeq, reason: 'A row is missing.' };
      if (r.prev_hash !== prev) return { ok: false, count, headSeq, brokenAt: r.seq, reason: 'prev_hash does not match the previous row.' };
      if (auditHash(r) !== r.hash) return { ok: false, count, headSeq, brokenAt: r.seq, reason: 'The row was changed after it was written.' };
      prev = r.hash;
      expectedSeq += 1;
      count += 1;
    }
    if (rows.length < batch) break;
  }
  const head = (await q.query<{ seq: string; hash: string }>('SELECT seq, hash FROM ex_audit_head WHERE id = 1')).rows[0];
  const headSeq = Number(head?.seq ?? -1);
  if (!head || headSeq !== count || head.hash !== prev) {
    return { ok: false, count, headSeq, brokenAt: count + 1, reason: 'The head does not match the last row (rows were removed from the end).' };
  }
  return { ok: true, count, headSeq };
}

