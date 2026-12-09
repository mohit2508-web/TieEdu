import type { PlacementAuthority } from './access';
import { placementCan } from './permissions';
import { withCollege, type TenantQuery } from './tenant';
import { StudentsError } from './students';
import { MIN_GROUP } from './analytics';

/**
 * P6b: training vendors and what their programmes did.
 *
 * Programmes (placement_programme) and their members already exist; this adds
 * the screens and an honest return-on-investment view:
 *   - skill movement: members' verified test scores before vs after joining;
 *   - placement: members vs other students of the same season, compared
 *     within the same CGPA band (stronger students are often the ones picked
 *     for training, so a raw comparison flatters the vendor);
 *   - cost: the vendor fee per member and per placed member.
 * Correlation, not proof; the screen says so. Fees and ROI need impact.read
 * (TPO Head, management); a vendor trainer sees only their own vendor's
 * programmes, never fees.
 */

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const dateArg = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const parseRolls = (v: unknown): string[] =>
  [...new Set(String(v ?? '').split(/[\s,;]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z0-9/-]{2,30}$/.test(x)))].slice(0, 3000);

function needCollege(auth: PlacementAuthority): string {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  return auth.collegeId;
}
const ownVendor = (auth: PlacementAuthority): string | null => {
  if (auth.grant?.role !== 'vendor_trainer') return null;
  const v = (auth.grant?.scopes as any)?.vendor_id;
  return typeof v === 'string' && v ? v : '__none__';
};

async function audit(q: TenantQuery, collegeId: string, table: string, record: string, field: string, value: string, by: string, reason: string) {
  await q(
    `INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [collegeId, table, record, field, value.slice(0, 4000), by, reason]
  );
}

export async function listTraining(auth: PlacementAuthority) {
  const collegeId = needCollege(auth);
  const money = placementCan(auth, 'placement.impact.read');
  const only = ownVendor(auth);
  return withCollege(collegeId, async (q) => {
    const v = await q(
      `SELECT vendor_id, name, contract_start, contract_end, fee::float AS fee FROM placement_vendor
        WHERE college_id = $1 AND ($2::text IS NULL OR vendor_id = $2) ORDER BY name`,
      [collegeId, only]
    );
    const p = await q(
      `SELECT p.programme_id, p.name, p.vendor_id, p.season_id, p.description,
              (SELECT COUNT(*) FROM placement_programme_member m WHERE m.college_id = p.college_id AND m.programme_id = p.programme_id AND m.left_on IS NULL)::int AS members
         FROM placement_programme p
        WHERE p.college_id = $1 AND ($2::text IS NULL OR p.vendor_id = $2) ORDER BY p.created_at DESC`,
      [collegeId, only]
    );
    return {
      vendors: v.rows.map((r: any) => ({ ...r, fee: money ? r.fee : null })),
      programmes: p.rows,
      can_manage_vendors: placementCan(auth, 'placement.settings.write'),
      can_edit: placementCan(auth, 'placement.training.write'),
      can_see_roi: money,
    };
  });
}

export async function createVendor(auth: PlacementAuthority, body: any) {
  const collegeId = needCollege(auth);
  const name = clean(body?.name, 120);
  if (name.length < 2) throw new StudentsError(400, 'Give the vendor a name');
  const fee = body?.fee === undefined || body?.fee === '' || body?.fee === null ? null : Number(body.fee);
  if (fee !== null && (!Number.isFinite(fee) || fee < 0 || fee > 1e10)) throw new StudentsError(400, 'Fee must be a number of rupees');
  return withCollege(collegeId, async (q) => {
    const r = await q(
      `INSERT INTO placement_vendor (college_id, name, contract_start, contract_end, fee) VALUES ($1,$2,$3,$4,$5) RETURNING vendor_id`,
      [collegeId, name, dateArg(body?.contract_start), dateArg(body?.contract_end), fee]
    );
    await audit(q, collegeId, 'placement_vendor', r.rows[0].vendor_id, 'created', JSON.stringify({ name, fee }), auth.userId, 'Training vendor added');
    return { vendor_id: r.rows[0].vendor_id };
  });
}

export async function createProgramme(auth: PlacementAuthority, body: any) {
  const collegeId = needCollege(auth);
  const name = clean(body?.name, 120);
  if (name.length < 2) throw new StudentsError(400, 'Give the programme a name');
  const only = ownVendor(auth);
  const vendorId = only || clean(body?.vendor_id, 80) || null;
  const season = typeof body?.season_id === 'string' && /^\d{4}-\d{2}$/.test(body.season_id) ? body.season_id : null;
  return withCollege(collegeId, async (q) => {
    if (vendorId) {
      const v = await q(`SELECT 1 FROM placement_vendor WHERE college_id = $1 AND vendor_id = $2`, [collegeId, vendorId]);
      if (!v.rows[0]) throw new StudentsError(404, 'Vendor not found');
    }
    const r = await q(
      `INSERT INTO placement_programme (college_id, name, vendor_id, season_id, description) VALUES ($1,$2,$3,$4,$5) RETURNING programme_id`,
      [collegeId, name, vendorId, season, clean(body?.description, 600) || null]
    );
    await audit(q, collegeId, 'placement_programme', r.rows[0].programme_id, 'created', JSON.stringify({ name, vendorId, season }), auth.userId, 'Training programme added');
    return { programme_id: r.rows[0].programme_id };
  });
}

async function loadProgramme(q: TenantQuery, collegeId: string, id: string, auth: PlacementAuthority) {
  const r = await q(`SELECT * FROM placement_programme WHERE college_id = $1 AND programme_id = $2`, [collegeId, String(id).slice(0, 80)]);
  const p = r.rows[0];
  const only = ownVendor(auth);
  if (!p || (only && p.vendor_id !== only)) throw new StudentsError(404, 'Programme not found');
  return p;
}

export async function updateMembers(auth: PlacementAuthority, id: string, body: any) {
  const collegeId = needCollege(auth);
  const rolls = parseRolls(body?.rolls);
  if (!rolls.length) throw new StudentsError(400, 'Paste at least one roll number');
  const remove = body?.action === 'remove';
  const on = dateArg(body?.date) || new Date().toISOString().slice(0, 10);
  return withCollege(collegeId, async (q) => {
    const p = await loadProgramme(q, collegeId, id, auth);
    const known = await q(`SELECT roll_no FROM placement_student WHERE college_id = $1 AND roll_no = ANY($2::text[])`, [collegeId, rolls]);
    const ok: string[] = known.rows.map((r: any) => r.roll_no);
    let changed = 0;
    if (ok.length) {
      const r = remove
        ? await q(
            `UPDATE placement_programme_member SET left_on = $4::date, reason = 'removed'
              WHERE college_id = $1 AND programme_id = $2 AND roll_no = ANY($3::text[]) AND left_on IS NULL RETURNING roll_no`,
            [collegeId, p.programme_id, ok, on]
          )
        : await q(
            `INSERT INTO placement_programme_member (college_id, programme_id, roll_no, joined_on)
             SELECT $1, $2, r, $4::date FROM unnest($3::text[]) AS r
             ON CONFLICT (college_id, programme_id, roll_no) DO UPDATE SET left_on = NULL, reason = NULL
             RETURNING roll_no`,
            [collegeId, p.programme_id, ok, on]
          );
      changed = r.rows.length;
    }
    await audit(q, collegeId, 'placement_programme_member', p.programme_id, remove ? 'removed' : 'added', JSON.stringify(ok), auth.userId, remove ? 'Programme members removed' : 'Programme members added');
    return { changed, not_found: rolls.filter((r) => !ok.includes(r)) };
  });
}

const BANDS: [string, number, number][] = [
  ['Below 6', 0, 6],
  ['6 – 6.99', 6, 7],
  ['7 – 7.99', 7, 8],
  ['8 and above', 8, 11],
];
const bandOf = (c: number | null) => (c == null ? null : BANDS.findIndex(([, lo, hi]) => c >= lo && c < hi));

export async function trainingRoi(auth: PlacementAuthority) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, async (q) => {
    const progs = await q(
      `SELECT p.programme_id, p.name, p.season_id, p.vendor_id, v.name AS vendor, v.fee::float AS fee
         FROM placement_programme p LEFT JOIN placement_vendor v ON v.vendor_id = p.vendor_id AND v.college_id = p.college_id
        WHERE p.college_id = $1 ORDER BY p.created_at DESC`,
      [collegeId]
    );
    const latest = await q(`SELECT max(season_id) AS s FROM placement_student_season WHERE college_id = $1`, [collegeId]);
    const out: any[] = [];
    const vendorPlaced = new Map<string, { members: Set<string>; placed: Set<string> }>();

    for (const p of progs.rows) {
      const season = p.season_id || latest.rows[0]?.s || null;
      const mem = await q(
        `SELECT roll_no, joined_on FROM placement_programme_member WHERE college_id = $1 AND programme_id = $2`,
        [collegeId, p.programme_id]
      );
      const members = new Map<string, string | null>(mem.rows.map((r: any) => [r.roll_no, r.joined_on ? String(r.joined_on instanceof Date ? r.joined_on.toISOString() : r.joined_on).slice(0, 10) : null]));

      // Skill movement: verified test scores before vs after joining.
      const ev = members.size
        ? await q(
            `SELECT roll_no, score_pct::float AS score, taken_at FROM placement_skill_evidence
              WHERE college_id = $1 AND roll_no = ANY($2::text[]) AND held = false`,
            [collegeId, [...members.keys()]]
          )
        : { rows: [] };
      const before: number[] = [];
      const after: number[] = [];
      const perStudent = new Map<string, { b: number[]; a: number[] }>();
      for (const e of ev.rows) {
        const joined = members.get(e.roll_no);
        if (!joined || !e.taken_at) continue;
        const t = new Date(e.taken_at).toISOString().slice(0, 10);
        const s = perStudent.get(e.roll_no) || { b: [], a: [] };
        (t < joined ? s.b : s.a).push(Number(e.score));
        perStudent.set(e.roll_no, s);
      }
      let both = 0;
      for (const s of perStudent.values()) {
        if (!s.b.length || !s.a.length) continue;
        both++;
        before.push(s.b.reduce((x, y) => x + y, 0) / s.b.length);
        after.push(s.a.reduce((x, y) => x + y, 0) / s.a.length);
      }
      const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
      const skill = both >= MIN_GROUP ? { students: both, before: avg(before), after: avg(after), change: Math.round(((avg(after) || 0) - (avg(before) || 0)) * 10) / 10 } : { students: both, before: null, after: null, change: null };

      // Placement: members vs others of the season, within CGPA bands.
      let placement: any = null;
      if (season) {
        const pool = await q(
          `SELECT ss.roll_no, ss.cpi::float AS cgpa, COALESCE(x.opt_out, ss.opted_out) AS opt,
                  EXISTS (SELECT 1 FROM placement_offer o WHERE o.college_id = ss.college_id AND o.roll_no = ss.roll_no AND o.season_id = $2) AS placed
             FROM placement_student_season ss
             LEFT JOIN placement_student_extra x ON x.college_id = ss.college_id AND x.roll_no = ss.roll_no
            WHERE ss.college_id = $1 AND ss.season_id = $2`,
          [collegeId, season]
        );
        const seeking = pool.rows.filter((r: any) => r.placed || !r.opt);
        const mRows = seeking.filter((r: any) => members.has(r.roll_no));
        const oRows = seeking.filter((r: any) => !members.has(r.roll_no));
        const mPlaced = mRows.filter((r: any) => r.placed).length;
        const oPlaced = oRows.filter((r: any) => r.placed).length;
        // Expected for members = others' rate in each member's CGPA band.
        let expected = 0;
        let comparable = 0;
        const bands = BANDS.map(([label], i) => {
          const m = mRows.filter((r: any) => bandOf(r.cgpa) === i);
          const o = oRows.filter((r: any) => bandOf(r.cgpa) === i);
          const oRate = o.length ? o.filter((r: any) => r.placed).length / o.length : null;
          if (oRate !== null && o.length >= MIN_GROUP) {
            expected += m.length * oRate;
            comparable += m.length;
          }
          return {
            band: label,
            members: m.length,
            members_rate: m.length >= MIN_GROUP ? pct(m.filter((r: any) => r.placed).length, m.length) : null,
            others: o.length,
            others_rate: o.length >= MIN_GROUP && oRate !== null ? Math.round(oRate * 1000) / 10 : null,
          };
        });
        const mComparablePlaced = mRows.filter((r: any) => {
          const i = bandOf(r.cgpa);
          if (i === null || i < 0) return false;
          const o = oRows.filter((x: any) => bandOf(x.cgpa) === i);
          return o.length >= MIN_GROUP && r.placed;
        }).length;
        placement = {
          season,
          members: mRows.length,
          members_placed: mPlaced,
          members_rate: mRows.length >= MIN_GROUP ? pct(mPlaced, mRows.length) : null,
          others: oRows.length,
          others_rate: oRows.length >= MIN_GROUP ? pct(oPlaced, oRows.length) : null,
          comparable,
          expected_rate: comparable >= MIN_GROUP ? pct(expected, comparable) : null,
          actual_rate: comparable >= MIN_GROUP ? pct(mComparablePlaced, comparable) : null,
          extra_placed: comparable >= MIN_GROUP ? Math.round((mComparablePlaced - expected) * 10) / 10 : null,
          bands,
        };
        if (p.vendor_id) {
          const vp = vendorPlaced.get(p.vendor_id) || { members: new Set<string>(), placed: new Set<string>() };
          for (const r of mRows) {
            vp.members.add(r.roll_no);
            if (r.placed) vp.placed.add(r.roll_no);
          }
          vendorPlaced.set(p.vendor_id, vp);
        }
      }
      out.push({ programme_id: p.programme_id, name: p.name, vendor: p.vendor, vendor_id: p.vendor_id, members: members.size, skill, placement });
    }

    const vendors = await q(`SELECT vendor_id, name, fee::float AS fee FROM placement_vendor WHERE college_id = $1 ORDER BY name`, [collegeId]);
    const cost = vendors.rows.map((v: any) => {
      const vp = vendorPlaced.get(v.vendor_id);
      const members = vp?.members.size || 0;
      const placed = vp?.placed.size || 0;
      const extra = out.filter((x) => x.vendor_id === v.vendor_id && x.placement?.extra_placed != null).reduce((n, x) => n + x.placement.extra_placed, 0);
      return {
        vendor_id: v.vendor_id,
        name: v.name,
        fee: v.fee,
        members,
        placed,
        per_member: v.fee != null && members ? Math.round(v.fee / members) : null,
        per_placed: v.fee != null && placed ? Math.round(v.fee / placed) : null,
        extra_placed: Math.round(extra * 10) / 10,
        per_extra: v.fee != null && extra >= 1 ? Math.round(v.fee / extra) : null,
      };
    });
    return { programmes: out, vendors: cost, min_group: MIN_GROUP };
  });
}
