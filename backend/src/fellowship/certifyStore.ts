import { getPool } from '../db/client';
import { User, loadDb, saveDb, Certificate } from '../data/db';
import { HqAuthority, writeHqAudit } from './access';
import { HqError, createApproval, registerApprovalEffect } from './store';
import { inCollegeScope } from './rules';
import { istDay } from './delivery';
import { stats } from './deliveryStore';
import { releasedScores } from './gradingStore';
import { BRIEFS, PASS_MARK } from './agentLab';
import { hasSandbox } from './sandboxes';
import { SIGNING_VERSION, signCertificate, verificationUrlFor } from '../lib/certificate';
import { generateSerial } from '../lib/courses';
import { events as msgEvents, sendToUser } from '../lib/messaging';
import {
  AGENT_LAYER_MONTHS,
  AgentEvidence,
  BarResult,
  EXTENSION_DAYS,
  GRADE_LABEL,
  Grade,
  TRACK_LABEL,
  addMonths,
  batchPreview,
  checkBar,
  deployCheck,
  evidenceKey,
  extensionBlocker,
  layerState,
  renewBlocker,
  renewedUntil,
} from './certify';

/**
 * Fellowship HQ phase 6 — certification (FELLOWSHIP_PORTAL_PLAN.md §4.10).
 * The system checks the seven-condition bar; the College Advisor proposes a
 * batch (a frozen snapshot); the programme head signs it (two-person rule)
 * and the bar is checked again at signing. Certificates are issued in the
 * existing signed-certificate ledger, so /verify works for them unchanged.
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
const trackAllowed = (a: HqAuthority, track: string | null) => !!track && (a.tracks === null || (a.tracks as string[]).includes(track));

async function programmeFor(c: Q, actor: HqAuthority, id: string) {
  const r = await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [id]);
  if (!r.rows?.length || !inCollegeScope(actor, r.rows[0].college_id)) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}
const labOver = (p: any) => !!p.lab_end && istDay() > day(p.lab_end)!;

// ---------------------------------------------------------------------------
// Evidence and the bar
// ---------------------------------------------------------------------------

interface StudentBar {
  enrol_id: string;
  roll_no: string;
  name: string;
  user_id: string | null;
  track: string | null;
  attendance_pct: number;
  hours: number;
  final_viva: number | null;
  capstone: { score: number; title: string; url: string } | null;
  practical: { score: number; at: string } | null;
  agents: AgentEvidence[];
  /** Last pass per brief (harness or mentor), for the 90-day check and renewals. */
  last_pass: Array<{ key: string; at: Date | null }>;
  bar: BarResult;
}

async function agentEvidence(c: Q, enrolId: string, track: string, manual: any[]) {
  const runs = (await c.query(`SELECT brief_key, summary, created_at FROM fellow_agent_run WHERE enrol_id=$1 AND mode IN ('graded','regression') AND status='done' ORDER BY created_at DESC`, [enrolId])).rows || [];
  const agents: AgentEvidence[] = [];
  const last: Array<{ key: string; at: Date | null }> = [];
  for (const b of BRIEFS.filter((x) => x.track === track)) {
    const mine = runs.filter((r: any) => r.brief_key === b.key).map((r: any) => ({ s: j<any>(r.summary, {}), at: new Date(r.created_at) }));
    const passes = mine.filter((r: any) => r.s.pass === true && r.s.total !== null);
    const m = manual.find((e: any) => e.kind === 'agent' && e.key === b.key);
    const mPass = m && Number(m.score) >= PASS_MARK[b.track];
    if (passes.length) {
      agents.push({ key: b.key, title: b.title, score: Math.max(...passes.map((p: any) => Number(p.s.total))), passed: true, source: 'harness' });
      last.push({ key: b.key, at: passes[0].at });
    } else if (m) {
      agents.push({ key: b.key, title: b.title, score: Number(m.score), passed: !!mPass, source: 'mentor' });
      last.push({ key: b.key, at: mPass ? new Date(m.recorded_at) : null });
    } else {
      const latest = mine[0];
      agents.push({ key: b.key, title: b.title, score: latest ? Number(latest.s.total ?? latest.s.provisional ?? 0) : null, passed: false, source: latest ? 'harness' : null });
      last.push({ key: b.key, at: null });
    }
  }
  return { agents, last };
}

/** The bar for every registered student of a programme (or the listed ones). */
async function bars(c: Q, p: any, enrolIds: string[] | null = null): Promise<StudentBar[]> {
  const st = await stats(c, p, enrolIds);
  if (!st.length) return [];
  const ids = st.map((x) => x.enrol_id);
  const [ev, users, msTotals] = await Promise.all([
    c.query(`SELECT * FROM fellow_cert_evidence WHERE enrol_id = ANY($1::text[])`, [ids]),
    c.query(`SELECT enrol_id, user_id FROM fellow_enrolment WHERE enrol_id = ANY($1::text[])`, [ids]),
    c.query(`SELECT track, COUNT(*) AS n, MAX(number) AS last FROM fellow_milestone WHERE programme_id=$1 GROUP BY track`, [p.programme_id]),
  ]);
  const userOf = new Map((users.rows || []).map((u: any) => [u.enrol_id, u.user_id]));
  const out: StudentBar[] = [];
  for (const s of st) {
    const manual = (ev.rows || []).filter((e: any) => e.enrol_id === s.enrol_id);
    const cap = manual.find((e: any) => e.kind === 'capstone');
    const prac = manual.find((e: any) => e.kind === 'practical');
    const mt = (msTotals.rows || []).find((x: any) => x.track === s.track);
    const scores = s.track ? await releasedScores(c, s.enrol_id) : [];
    let finalViva: number | null = null;
    if (mt) {
      const sub = (await c.query(`SELECT s.* FROM fellow_submission s JOIN fellow_milestone m ON m.milestone_id=s.milestone_id WHERE s.enrol_id=$1 AND m.programme_id=$2 AND m.track=$3 AND m.number=$4`, [s.enrol_id, p.programme_id, s.track, Number(mt.last)])).rows?.[0];
      if (sub) {
        const v = (await c.query(`SELECT score FROM fellow_viva WHERE submission_id=$1`, [sub.submission_id])).rows?.[0];
        finalViva = v && v.score !== null ? Number(v.score) : null;
      }
    }
    const subs = (await c.query(`SELECT submission_id FROM fellow_submission WHERE enrol_id=$1`, [s.enrol_id])).rows || [];
    let integrity = false;
    for (const x of subs) {
      if ((await c.query(`SELECT 1 FROM fellow_integrity_case WHERE status='confirmed' AND confirmed_ids @> $1::jsonb LIMIT 1`, [JSON.stringify([x.submission_id])])).rows?.length) {
        integrity = true;
        break;
      }
    }
    const { agents, last } = s.track ? await agentEvidence(c, s.enrol_id, s.track, manual) : { agents: [], last: [] };
    const capstone = cap ? { score: Number(cap.score), title: cap.title, url: cap.url } : null;
    const practical = prac ? { score: Number(prac.score), at: iso(prac.recorded_at)! } : null;
    const bar = checkBar({
      track: s.track,
      attendance_pct: s.attendance_pct,
      hours: s.hours,
      milestones_total: mt ? Number(mt.n) : 0,
      milestone_scores: scores,
      capstone,
      final_viva: finalViva,
      integrity_confirmed: integrity,
      practical,
      agents,
      lab_over: labOver(p),
    });
    out.push({ enrol_id: s.enrol_id, roll_no: s.roll_no, name: s.name, user_id: (userOf.get(s.enrol_id) as string) || null, track: s.track, attendance_pct: s.attendance_pct, hours: s.hours, final_viva: finalViva, capstone, practical, agents, last_pass: last, bar });
  }
  return out;
}

const keyOf = (b: StudentBar) => evidenceKey({ track: b.track, grade: b.bar.grade, milestone_avg: b.bar.milestone_avg, hours: b.hours, capstone: b.capstone?.score ?? null, agents: b.agents });

function certView(r: any, last: Array<{ key: string; at: Date | null }> | null) {
  if (!r) return null;
  const until = new Date(r.layer_valid_until);
  return {
    serial: r.serial,
    status: r.status,
    grade: r.grade,
    track: r.track,
    issued_at: iso(r.issued_at),
    layer_valid_until: iso(r.layer_valid_until),
    layer_state: r.status === 'active' ? layerState(until) : null,
    deploy_check: r.status === 'active' && last ? deployCheck(new Date(r.issued_at), last) : null,
    revoked_at: iso(r.revoked_at),
    revoke_reason: r.revoke_reason || null,
    demand_opt_in: !!r.demand_opt_in,
    verification_url: verificationUrlFor(r.serial),
    download_path: `/courses/certificates/${encodeURIComponent(r.serial)}/download`,
  };
}

export async function certOverview(actor: HqAuthority, pid: string) {
  const c = getPool();
  const p = await programmeFor(c, actor, pid);
  const list = await bars(c, p);
  const certs = (await c.query(`SELECT * FROM fellow_certificate WHERE programme_id=$1 ORDER BY issued_at DESC`, [pid])).rows || [];
  const ext = (await c.query(`SELECT * FROM fellow_extension WHERE programme_id=$1`, [pid])).rows || [];
  const batches = (await c.query(`SELECT batch_id, status, preview, approval_id, created_at, signed_at, jsonb_array_length(students) AS n FROM fellow_cert_batch WHERE programme_id=$1 ORDER BY created_at DESC LIMIT 20`, [pid])).rows || [];
  const pendingRevokes = (await c.query(`SELECT object_id FROM fellow_approval WHERE kind='certificate_revoke' AND state='pending' AND college_id=$1`, [p.college_id])).rows || [];
  const revoking = new Set(pendingRevokes.map((x: any) => x.object_id));
  const rows = list.map((b) => {
    const active = certs.find((x: any) => x.enrol_id === b.enrol_id && x.status === 'active') || certs.find((x: any) => x.enrol_id === b.enrol_id);
    const e = ext.find((x: any) => x.enrol_id === b.enrol_id);
    return {
      enrol_id: b.enrol_id,
      roll_no: b.roll_no,
      name: b.name,
      track: b.track,
      eligible: b.bar.eligible,
      grade: b.bar.grade,
      milestone_avg: b.bar.milestone_avg,
      conditions: b.bar.conditions,
      failing: b.bar.failing,
      capstone: b.capstone,
      practical: b.practical ? { score: b.practical.score } : null,
      agents: b.agents,
      certificate: active ? { ...certView(active, b.last_pass)!, revoke_pending: revoking.has(active.serial) } : null,
      extension: e ? { status: e.status, due_at: iso(e.due_at), reason: e.reason } : null,
      extension_blocker: active?.status === 'active' ? 'Already certified.' : extensionBlocker(b.bar, labOver(p), !!e),
    };
  });
  return {
    lab_over: labOver(p),
    lab_end: day(p.lab_end),
    counts: {
      registered: rows.length,
      eligible: rows.filter((r) => r.eligible).length,
      certified: certs.filter((x: any) => x.status === 'active').length,
      ready_to_batch: rows.filter((r) => r.eligible && r.certificate?.status !== 'active').length,
    },
    rows,
    batches: batches.map((x: any) => ({ batch_id: x.batch_id, status: x.status, count: Number(x.n), preview: j(x.preview, {}), approval_id: x.approval_id, created_at: iso(x.created_at), signed_at: iso(x.signed_at) })),
  };
}

/** Scores the system cannot see: the week-8 practical, the capstone, and agents whose sandbox is not built. */
export async function recordEvidence(actor: HqAuthority, pid: string, input: { enrol_id: string; kind: string; key?: string; score: number; title?: string; url?: string; note?: string }) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const e = (await c.query(`SELECT e.enrol_id, e.roll_no, pl.track FROM fellow_enrolment e LEFT JOIN fellow_placement pl ON pl.enrol_id=e.enrol_id WHERE e.enrol_id=$1 AND e.programme_id=$2 AND e.status='registered'`, [input.enrol_id, pid])).rows?.[0];
    if (!e) throw new HqError(404, 'Student not found in this programme.');
    if (!trackAllowed(actor, e.track)) throw new HqError(403, 'This student is outside your tracks.');
    if ((await c.query(`SELECT 1 FROM fellow_certificate WHERE enrol_id=$1 AND status='active'`, [e.enrol_id])).rows?.length) throw new HqError(409, 'This student is already certified; evidence is frozen. Revoke first if it was wrong.');
    const kind = String(input.kind);
    if (!['practical', 'capstone', 'agent'].includes(kind)) throw new HqError(400, 'Choose practical, capstone or agent.');
    const score = Number(input.score);
    if (!Number.isFinite(score) || score < 0 || score > 100) throw new HqError(400, 'The score is out of 100.');
    let key = '';
    const title = String(input.title || '').trim().slice(0, 200);
    const url = String(input.url || '').trim().slice(0, 500);
    if (kind === 'capstone') {
      if (title.length < 3) throw new HqError(400, 'Give the capstone title; it is printed on the certificate.');
      if (!/^https:\/\/\S+$/.test(url)) throw new HqError(400, 'Give the capstone link (https); it is printed on the certificate.');
    }
    if (kind === 'agent') {
      const b = BRIEFS.find((x) => x.key === String(input.key || '').toUpperCase());
      if (!b || b.track !== e.track) throw new HqError(400, 'Choose an agent of this student’s track.');
      if (hasSandbox(b.sandbox)) throw new HqError(409, `${b.key} is scored by the evaluation harness. Run a graded evaluation instead.`);
      key = b.key;
    }
    const note = String(input.note || '').trim().slice(0, 2000);
    if (note.length < 5) throw new HqError(400, 'Say what you checked (a note is required).');
    const before = (await c.query(`SELECT score FROM fellow_cert_evidence WHERE enrol_id=$1 AND kind=$2 AND key=$3`, [e.enrol_id, kind, key])).rows?.[0];
    await c.query(
      `INSERT INTO fellow_cert_evidence (enrol_id, kind, key, score, title, url, note, recorded_by, recorded_email) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (enrol_id, kind, key) DO UPDATE SET score=$4, title=$5, url=$6, note=$7, recorded_by=$8, recorded_email=$9, recorded_at=NOW()`,
      [e.enrol_id, kind, key, score, title, url, note, actor.userId, actor.email]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'cert.evidence', object_type: 'enrolment', object_id: e.enrol_id, college_id: p.college_id, before: before ? { score: Number(before.score) } : null, after: { kind, key, score }, reason: note }, c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Batches (two-person)
// ---------------------------------------------------------------------------

async function nationalRate(c: Q, pid: string): Promise<number | null> {
  const r = (await c.query(
    `SELECT f.programme_id, COUNT(*) AS certified, (SELECT COUNT(*) FROM fellow_enrolment e WHERE e.programme_id=f.programme_id AND e.status='registered') AS registered
       FROM fellow_certificate f WHERE f.status='active' AND f.programme_id <> $1 GROUP BY f.programme_id`,
    [pid]
  )).rows || [];
  const rates = r.filter((x: any) => Number(x.registered) > 0).map((x: any) => (Number(x.certified) / Number(x.registered)) * 100);
  return rates.length ? Math.round((rates.reduce((a: number, b: number) => a + b, 0) / rates.length) * 10) / 10 : null;
}

export async function proposeBatch(actor: HqAuthority, pid: string, note: string) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    if (!labOver(p)) throw new HqError(409, 'Certificates are proposed after the last lab day, when attendance and hours are final.');
    if ((await c.query(`SELECT 1 FROM fellow_cert_batch WHERE programme_id=$1 AND status='pending'`, [pid])).rows?.length) throw new HqError(409, 'A batch is already waiting to be signed.');
    const list = await bars(c, p);
    const certified = new Set(((await c.query(`SELECT enrol_id FROM fellow_certificate WHERE programme_id=$1 AND status='active'`, [pid])).rows || []).map((x: any) => x.enrol_id));
    const ready = list.filter((b) => b.bar.eligible && !certified.has(b.enrol_id));
    if (!ready.length) throw new HqError(409, 'No student meets all seven conditions and is waiting for a certificate.');
    const preview = batchPreview(
      ready.map((b) => ({ enrol_id: b.enrol_id, track: b.track!, grade: b.bar.grade!, milestone_avg: b.bar.milestone_avg!, hours: b.hours, attendance_pct: b.attendance_pct, final_viva: b.final_viva })),
      list.length,
      await nationalRate(c, pid)
    );
    const flagged = new Map(preview.flags.map((f) => [f.enrol_id, f.reason]));
    const students = ready.map((b) => ({ enrol_id: b.enrol_id, roll_no: b.roll_no, name: b.name, track: b.track, grade: b.bar.grade, milestone_avg: b.bar.milestone_avg, hours: b.hours, flag: flagged.get(b.enrol_id) || null, key: keyOf(b) }));
    const ins = await c.query(`INSERT INTO fellow_cert_batch (programme_id, students, preview, proposed_by) VALUES ($1,$2,$3,$4) RETURNING batch_id`, [pid, JSON.stringify(students), JSON.stringify(preview), actor.userId]);
    const batchId = ins.rows[0].batch_id;
    const approval = await createApproval(
      actor,
      {
        kind: 'certificate_batch',
        object_type: 'cert_batch',
        object_id: batchId,
        college_id: p.college_id,
        summary: `Sign ${students.length} Fellowship certificates for ${p.cohort_label}`,
        payload: { count: students.length, by_track: preview.by_track, by_grade: preview.by_grade, flags: preview.flags.length, college_outlier: preview.college_outlier },
        note: note || null,
      },
      c
    );
    await c.query(`UPDATE fellow_cert_batch SET approval_id=$2 WHERE batch_id=$1`, [batchId, approval.approval_id]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'cert_batch.propose', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { batch_id: batchId, count: students.length } }, c);
    return { batch_id: batchId, approval_id: approval.approval_id, preview };
  });
}

registerApprovalEffect('certificate_batch', {
  approved: async (c, approval, actor) => {
    const b = (await c.query(`SELECT * FROM fellow_cert_batch WHERE batch_id=$1 FOR UPDATE`, [approval.object_id])).rows?.[0];
    if (!b || b.status !== 'pending' || b.approval_id !== approval.approval_id) throw new HqError(409, 'This batch is no longer waiting for this approval.');
    const p = (await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [b.programme_id])).rows[0];
    const snap = j<any[]>(b.students, []);
    const now = await bars(c, p, snap.map((s) => s.enrol_id));
    const changed = snap.filter((s) => {
      const x = now.find((y) => y.enrol_id === s.enrol_id);
      return !x || !x.bar.eligible || keyOf(x) !== s.key;
    });
    if (changed.length) throw new HqError(409, `${changed.length} students changed since the batch was proposed (${changed.slice(0, 5).map((s) => s.roll_no).join(', ')}). Reject this batch and propose a new one.`);

    const db = loadDb();
    db.certificates = db.certificates || [];
    const issued: Certificate[] = [];
    for (const x of now) {
      if ((await c.query(`SELECT 1 FROM fellow_certificate WHERE enrol_id=$1 AND status='active'`, [x.enrol_id])).rows?.length) continue;
      const user = (db.users || []).find((u: any) => u.id === x.user_id);
      if (!user) throw new HqError(409, `${x.roll_no} has no TiEEdu account any more. Remove them from the batch and propose again.`);
      let serial = generateSerial();
      for (let i = 0; db.certificates.some((k: Certificate) => k.serial === serial); i++) {
        if (i > 5) throw new HqError(503, 'Could not allocate a unique certificate serial. Try again.');
        serial = generateSerial();
      }
      const issuedAt = new Date().toISOString();
      const grade = x.bar.grade as Grade;
      const track = x.track!;
      const skills = [
        `Grade: ${GRADE_LABEL[grade]}`,
        `Practice hours: ${Math.floor(x.hours)}`,
        `Milestone average: ${x.bar.milestone_avg}`,
        `Capstone: ${x.capstone!.score}`,
        `Technical practical: ${x.practical!.score}`,
        ...x.agents.map((a) => `${a.key} ${a.title}: ${a.score}`),
      ];
      const fields = {
        serial,
        user_id: user.id,
        recipient_email: user.email,
        recipient_name: x.name,
        course_id: `fellowship:${p.programme_id}:${track}`,
        course_title: `TiEEdu Fellow · ${TRACK_LABEL[track] || track} track · ${p.cohort_label}`,
        issued_at: issuedAt,
        lessons_completed: 7,
        lessons_required: 7,
        xp_at_issue: 0,
        tier: 'fellowship',
        score_percent: x.bar.milestone_avg,
        skills,
        project_title: x.capstone!.title,
        project_url: x.capstone!.url,
        exam_passed_at: x.practical!.at,
      };
      const signed = signCertificate(fields);
      const validUntil = addMonths(new Date(issuedAt), AGENT_LAYER_MONTHS).toISOString();
      const cert: Certificate = {
        id: `cert-${Date.now()}-${serial.slice(-6)}`,
        serial,
        user_id: user.id,
        course_id: fields.course_id,
        course_title: fields.course_title,
        recipient_name: x.name,
        recipient_email: user.email,
        issued_at: issuedAt,
        xp_at_issue: 0,
        lessons_completed: 7,
        lessons_required: 7,
        tier: 'fellowship' as any,
        score_percent: fields.score_percent,
        skills,
        project_title: fields.project_title,
        project_url: fields.project_url,
        exam_passed_at: fields.exam_passed_at,
        distinction: grade === 'distinction',
        signing_version: SIGNING_VERSION,
        signature: signed.signature,
        signing_key_id: signed.keyId,
        status: 'active',
        revoked_reason: '',
        revoked_at: null,
        layer_valid_until: validUntil,
      };
      await c.query(
        `INSERT INTO fellow_certificate (serial, enrol_id, programme_id, batch_id, user_id, track, grade, issued_at, layer_valid_until) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [serial, x.enrol_id, p.programme_id, b.batch_id, user.id, track, grade, issuedAt, validUntil]
      );
      await c.query(`UPDATE fellow_extension SET status='met', closed_at=NOW() WHERE enrol_id=$1 AND status='open'`, [x.enrol_id]);
      db.certificates.push(cert);
      issued.push(cert);
    }
    await c.query(`UPDATE fellow_cert_batch SET status='signed', signed_at=NOW() WHERE batch_id=$1`, [b.batch_id]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'cert_batch.sign', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { batch_id: b.batch_id, issued: issued.length, serials: issued.map((k) => k.serial) } }, c);
    // The ledger write is last: if it fails, the whole approval rolls back.
    saveDb(db);
    // Notify only after the approval commits.
    return () => {
      for (const k of issued) void Promise.resolve(sendToUser(k.user_id, msgEvents.courseCertificate(k))).catch(() => undefined);
    };
  },
  closed: async (c, approval) => {
    await c.query(`UPDATE fellow_cert_batch SET status='closed' WHERE batch_id=$1 AND approval_id=$2 AND status='pending'`, [approval.object_id, approval.approval_id]);
  },
});

// ---------------------------------------------------------------------------
// Revoke (two-person), renew, extension rounds
// ---------------------------------------------------------------------------

export async function requestRevoke(actor: HqAuthority, pid: string, serial: string, reason: string) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const f = (await c.query(`SELECT * FROM fellow_certificate WHERE serial=$1 AND programme_id=$2`, [String(serial).toUpperCase(), pid])).rows?.[0];
    if (!f) throw new HqError(404, 'Certificate not found in this programme.');
    if (f.status !== 'active') throw new HqError(409, 'This certificate is already revoked.');
    if (!trackAllowed(actor, f.track)) throw new HqError(403, 'This certificate is outside your tracks.');
    if (reason.trim().length < 10) throw new HqError(400, 'Give the reason in a full sentence; it is shown on the public verify page.');
    if ((await c.query(`SELECT 1 FROM fellow_approval WHERE kind='certificate_revoke' AND object_id=$1 AND state='pending'`, [f.serial])).rows?.length) throw new HqError(409, 'A revoke request for this certificate is already waiting.');
    const a = await createApproval(actor, { kind: 'certificate_revoke', object_type: 'certificate', object_id: f.serial, college_id: p.college_id, summary: `Revoke Fellowship certificate ${f.serial}`, payload: { reason: reason.trim() } }, c);
    return { approval_id: a.approval_id };
  });
}

registerApprovalEffect('certificate_revoke', {
  approved: async (c, approval, actor) => {
    const f = (await c.query(`SELECT * FROM fellow_certificate WHERE serial=$1 FOR UPDATE`, [approval.object_id])).rows?.[0];
    if (!f || f.status !== 'active') throw new HqError(409, 'This certificate is no longer active.');
    const reason = String(approval.payload?.reason || '').trim();
    const at = new Date().toISOString();
    await c.query(`UPDATE fellow_certificate SET status='revoked', revoked_at=$2, revoke_reason=$3, demand_opt_in=FALSE WHERE serial=$1`, [f.serial, at, reason]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'certificate.revoke', object_type: 'certificate', object_id: f.serial, college_id: approval.college_id, before: { status: 'active' }, after: { status: 'revoked' }, reason }, c);
    const db = loadDb();
    const cert = (db.certificates || []).find((k: Certificate) => k.serial === f.serial);
    if (cert) {
      cert.status = 'revoked';
      cert.revoked_reason = reason;
      cert.revoked_at = at;
      saveDb(db);
    }
  },
});

export async function renewLayer(actor: HqAuthority, pid: string, serial: string) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const f = (await c.query(`SELECT * FROM fellow_certificate WHERE serial=$1 AND programme_id=$2 FOR UPDATE`, [String(serial).toUpperCase(), pid])).rows?.[0];
    if (!f || f.status !== 'active') throw new HqError(404, 'Active certificate not found.');
    const manual = (await c.query(`SELECT * FROM fellow_cert_evidence WHERE enrol_id=$1`, [f.enrol_id])).rows || [];
    const { last } = await agentEvidence(c, f.enrol_id, f.track, manual);
    const until = new Date(f.layer_valid_until);
    const why = renewBlocker(until, last);
    if (why) throw new HqError(409, why);
    const next = renewedUntil(until).toISOString();
    await c.query(`UPDATE fellow_certificate SET layer_valid_until=$2 WHERE serial=$1`, [f.serial, next]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'certificate.renew', object_type: 'certificate', object_id: f.serial, college_id: p.college_id, before: { layer_valid_until: iso(until) }, after: { layer_valid_until: next } }, c);
    const db = loadDb();
    const cert = (db.certificates || []).find((k: Certificate) => k.serial === f.serial);
    if (cert) {
      cert.layer_valid_until = next;
      saveDb(db);
    }
    return { layer_valid_until: next };
  });
}

export async function openExtension(actor: HqAuthority, pid: string, enrolId: string, reason: string) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    if (reason.trim().length < 5) throw new HqError(400, 'Say why the student gets an extension round.');
    const [b] = await bars(c, p, [enrolId]);
    if (!b) throw new HqError(404, 'Student not found in this programme.');
    const had = !!(await c.query(`SELECT 1 FROM fellow_extension WHERE enrol_id=$1`, [enrolId])).rows?.length;
    const why = extensionBlocker(b.bar, labOver(p), had);
    if (why) throw new HqError(409, why);
    const due = new Date(Date.now() + EXTENSION_DAYS * 86_400_000);
    await c.query(`INSERT INTO fellow_extension (enrol_id, programme_id, reason, conditions, due_at, created_by) VALUES ($1,$2,$3,$4,$5,$6)`, [enrolId, pid, reason.trim(), JSON.stringify(b.bar.failing), due, actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'cert.extension', object_type: 'enrolment', object_id: enrolId, college_id: p.college_id, after: { failing: b.bar.failing, due_at: due.toISOString() }, reason }, c);
    return { due_at: due.toISOString() };
  });
}

/** Extensions past their date lapse; the advisor is told. */
export async function lapseExtensions(now = new Date()): Promise<number> {
  const c = getPool();
  const r = await c.query(
    `UPDATE fellow_extension x SET status='lapsed', closed_at=$1 WHERE status='open' AND due_at < $1
      RETURNING x.enrol_id, x.programme_id, (SELECT advisor_id FROM fellow_programme p WHERE p.programme_id=x.programme_id) AS advisor_id, (SELECT roll_no FROM fellow_enrolment e WHERE e.enrol_id=x.enrol_id) AS roll_no`,
    [now]
  );
  for (const x of r.rows || []) {
    if (x.advisor_id) await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, severity) VALUES ($1,'extension_lapsed',$2,'enrolment',$3,'info')`, [x.advisor_id, `${x.roll_no}'s extension round ended without meeting the bar`, x.enrol_id]);
  }
  return r.rows?.length || 0;
}

// ---------------------------------------------------------------------------
// Student view
// ---------------------------------------------------------------------------

async function studentContext(c: Q, user: User, slug: string) {
  const p = (await c.query(`SELECT * FROM fellow_programme WHERE slug=$1`, [String(slug || '').toLowerCase()])).rows?.[0];
  if (!p) throw new HqError(404, 'Programme not found');
  const e = (await c.query(`SELECT e.* FROM fellow_enrolment e WHERE e.programme_id=$1 AND e.user_id=$2 AND e.status='registered'`, [p.programme_id, user.id])).rows?.[0];
  if (!e) throw new HqError(403, 'You are not registered in this programme.');
  return { p, e };
}

export async function myCertification(user: User, slug: string) {
  const c = getPool();
  const { p, e } = await studentContext(c, user, slug);
  const [b] = await bars(c, p, [e.enrol_id]);
  const f = (await c.query(`SELECT * FROM fellow_certificate WHERE enrol_id=$1 ORDER BY (status='active') DESC, issued_at DESC LIMIT 1`, [e.enrol_id])).rows?.[0];
  const x = (await c.query(`SELECT status, due_at FROM fellow_extension WHERE enrol_id=$1`, [e.enrol_id])).rows?.[0];
  return {
    lab_over: labOver(p),
    track: b?.track || null,
    conditions: b?.bar.conditions || [],
    eligible: !!b?.bar.eligible,
    grade: b?.bar.grade || null,
    agents: b?.agents || [],
    certificate: certView(f, b?.last_pass || null),
    extension: x ? { status: x.status, due_at: iso(x.due_at) } : null,
  };
}

/** The student chooses whether verified employers may see their anonymous Fellow card. */
export async function setDemandOptIn(user: User, slug: string, on: boolean) {
  const c = getPool();
  const { e } = await studentContext(c, user, slug);
  const r = await c.query(`UPDATE fellow_certificate SET demand_opt_in=$2 WHERE enrol_id=$1 AND status='active'`, [e.enrol_id, on]);
  if (!r.rowCount) throw new HqError(409, 'You can opt in once you are a certified Fellow.');
  return { demand_opt_in: on };
}
