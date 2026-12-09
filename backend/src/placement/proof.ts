import type { PlacementAuthority } from './access';
import { placementCan } from './permissions';
import { withCollege, type TenantQuery } from './tenant';
import { StudentsError, studentScopeOf } from './students';
import { MIN_GROUP } from './analytics';
import { DOMAINS, SKILL_BY_ID } from './skills';

/**
 * P6b: placement numbers a college can show outside, backed by proof.
 *
 * - An offer counts in public numbers only once it is verified: Drive Room
 *   offers are verified at entry (the company's result list), any other offer
 *   when an officer records the proof they saw (offer letter, company mail).
 * - Published stats are a frozen snapshot the TPO Head approves; the public
 *   page and the embed show that snapshot with its date, never live numbers.
 * - Aggregates only. Groups under MIN_GROUP are folded; nothing is published
 *   for a batch under PUBLIC_MIN students seeking placement; salary figures
 *   need MIN_GROUP verified salaries. Counts are always shown with the rate.
 */
export const PUBLIC_MIN = 30;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return null;
  return s.length % 2 ? s[(s.length - 1) / 2] : Math.round(((s[s.length / 2 - 1] + s[s.length / 2]) / 2) * 100) / 100;
};
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');

function needCollege(auth: PlacementAuthority): string {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  return auth.collegeId;
}

async function audit(q: TenantQuery, collegeId: string, table: string, record: string, field: string, value: string, by: string, reason: string) {
  await q(
    `INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [collegeId, table, record, field, value.slice(0, 4000), by, reason]
  );
}

async function latestSeason(q: TenantQuery, collegeId: string): Promise<string | null> {
  const r = await q(
    `SELECT season_id FROM placement_season WHERE college_id = $1
     UNION SELECT DISTINCT season_id FROM placement_student_season WHERE college_id = $1
     ORDER BY 1 DESC LIMIT 1`,
    [collegeId]
  );
  return r.rows[0]?.season_id ?? null;
}

const seasonArg = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}$/.test(s) ? s : null);

// ---------------------------------------------------------------------------
// Offers: list and verify
// ---------------------------------------------------------------------------
export async function listOffers(auth: PlacementAuthority, query: { season?: unknown; status?: unknown }) {
  const collegeId = needCollege(auth);
  const status = query.status === 'verified' || query.status === 'all' ? query.status : 'unverified';
  const named = placementCan(auth, 'placement.students.read') && studentScopeOf(auth).kind !== 'none';
  return withCollege(collegeId, async (q) => {
    const season = seasonArg(query.season) || (await latestSeason(q, collegeId));
    const r = await q(
      `SELECT o.offer_id, o.roll_no, s.name, s.branch, c.canonical_name AS company, o.ctc_lpa::float AS ctc_lpa, o.offer_date, o.source,
              o.verified_at, o.verified_by, o.proof
         FROM placement_offer o
         JOIN placement_company c ON c.company_id = o.company_id
         LEFT JOIN placement_student s ON s.college_id = o.college_id AND s.roll_no = o.roll_no
        WHERE o.college_id = $1 AND o.season_id = $2
          AND ($3 = 'all' OR ($3 = 'verified') = (o.verified_at IS NOT NULL))
        ORDER BY o.verified_at IS NOT NULL, c.canonical_name, o.roll_no
        LIMIT 1000`,
      [collegeId, season, status]
    );
    const counts = await q(
      `SELECT COUNT(*)::int AS all, COUNT(verified_at)::int AS verified FROM placement_offer WHERE college_id = $1 AND season_id = $2`,
      [collegeId, season]
    );
    const seasons = (await q(`SELECT DISTINCT season_id FROM placement_offer WHERE college_id = $1 ORDER BY 1 DESC`, [collegeId])).rows.map((x: any) => x.season_id);
    return {
      season,
      seasons,
      status,
      total: counts.rows[0]?.all || 0,
      verified: counts.rows[0]?.verified || 0,
      offers: r.rows.map((x: any) => ({ ...x, name: named ? x.name : null })),
    };
  });
}

export async function verifyOffers(auth: PlacementAuthority, body: any) {
  const collegeId = needCollege(auth);
  const ids: string[] = Array.isArray(body?.offer_ids) ? body.offer_ids.filter((x: unknown) => typeof x === 'string').slice(0, 500) : [];
  if (!ids.length) throw new StudentsError(400, 'Pick at least one offer');
  const undo = body?.undo === true;
  const proof = clean(body?.proof, 200);
  if (!undo && proof.length < 3) throw new StudentsError(400, 'Say what you checked (for example: offer letter seen, company result mail)');
  return withCollege(collegeId, async (q) => {
    const r = undo
      ? await q(
          `UPDATE placement_offer SET verified_at = NULL, verified_by = NULL, proof = NULL, updated_at = NOW()
            WHERE college_id = $1 AND offer_id = ANY($2::text[]) AND verified_at IS NOT NULL RETURNING offer_id`,
          [collegeId, ids]
        )
      : await q(
          `UPDATE placement_offer SET verified_at = NOW(), verified_by = $3, proof = $4, updated_at = NOW()
            WHERE college_id = $1 AND offer_id = ANY($2::text[]) AND verified_at IS NULL RETURNING offer_id`,
          [collegeId, ids, auth.userId, proof]
        );
    const done = r.rows.map((x: any) => x.offer_id);
    if (done.length) await audit(q, collegeId, 'placement_offer', 'verify', undo ? 'unverified' : 'verified', JSON.stringify({ ids: done, proof }), auth.userId, undo ? 'Offer proof withdrawn' : 'Offer proof recorded');
    return { changed: done.length };
  });
}

// ---------------------------------------------------------------------------
// Verified stats
// ---------------------------------------------------------------------------
export interface VerifiedStats {
  season: string;
  recorded: boolean;
  students: number;
  opted_out: number;
  seeking: number;
  placed: number;
  rate: number | null;
  offers_recorded: number;
  offers_verified: number;
  median_ctc: number | null;
  average_ctc: number | null;
  highest_ctc: number | null;
  salaries: number;
  recruiters: number;
  top_recruiters: { name: string; offers: number }[];
  branches: { branch: string; seeking: number; placed: number; rate: number | null }[];
}

export async function verifiedStats(q: TenantQuery, collegeId: string, season: string): Promise<VerifiedStats> {
  const rows = await q(
    `SELECT ss.roll_no, coalesce(nullif(s.branch,''),'No branch') AS branch,
            COALESCE(x.opt_out, ss.opted_out) AS opt,
            (SELECT COUNT(*) FROM placement_offer o WHERE o.college_id = ss.college_id AND o.roll_no = ss.roll_no AND o.season_id = $2)::int AS recorded,
            (SELECT COUNT(*) FROM placement_offer o WHERE o.college_id = ss.college_id AND o.roll_no = ss.roll_no AND o.season_id = $2 AND o.verified_at IS NOT NULL)::int AS verified,
            (SELECT MAX(o.ctc_lpa) FROM placement_offer o WHERE o.college_id = ss.college_id AND o.roll_no = ss.roll_no AND o.season_id = $2 AND o.verified_at IS NOT NULL)::float AS best
       FROM placement_student_season ss
       LEFT JOIN placement_student s ON s.college_id = ss.college_id AND s.roll_no = ss.roll_no
       LEFT JOIN placement_student_extra x ON x.college_id = ss.college_id AND x.roll_no = ss.roll_no
      WHERE ss.college_id = $1 AND ss.season_id = $2`,
    [collegeId, season]
  );
  const list = rows.rows.map((r: any) => ({ branch: String(r.branch), opt: r.opt as string | null, recorded: Number(r.recorded), verified: Number(r.verified), best: r.best == null ? null : Number(r.best) }));
  const placedRows = list.filter((r) => r.verified > 0);
  const opted = list.filter((r) => r.verified === 0 && !!r.opt).length;
  const seeking = list.length - opted;
  const salaries = placedRows.map((r) => r.best).filter((x): x is number => x != null);
  const showPay = salaries.length >= MIN_GROUP;

  const rec = await q(
    `SELECT c.canonical_name AS name, COUNT(*)::int AS offers
       FROM placement_offer o JOIN placement_company c ON c.company_id = o.company_id
      WHERE o.college_id = $1 AND o.season_id = $2 AND o.verified_at IS NOT NULL
      GROUP BY c.canonical_name ORDER BY offers DESC, name`,
    [collegeId, season]
  );

  const byBranch = new Map<string, { seeking: number; placed: number }>();
  for (const r of list) {
    if (r.verified === 0 && r.opt) continue;
    const b = byBranch.get(r.branch) || { seeking: 0, placed: 0 };
    b.seeking++;
    if (r.verified > 0) b.placed++;
    byBranch.set(r.branch, b);
  }
  const branches: VerifiedStats['branches'] = [];
  const other = { seeking: 0, placed: 0 };
  for (const [branch, b] of [...byBranch.entries()].sort((a, z) => z[1].seeking - a[1].seeking)) {
    if (b.seeking < MIN_GROUP) {
      other.seeking += b.seeking;
      other.placed += b.placed;
    } else branches.push({ branch, seeking: b.seeking, placed: b.placed, rate: pct(b.placed, b.seeking) });
  }
  if (other.seeking >= MIN_GROUP) branches.push({ branch: 'Other branches', seeking: other.seeking, placed: other.placed, rate: pct(other.placed, other.seeking) });

  return {
    season,
    recorded: list.length > 0,
    students: list.length,
    opted_out: opted,
    seeking,
    placed: placedRows.length,
    rate: pct(placedRows.length, seeking),
    offers_recorded: list.reduce((n, r) => n + r.recorded, 0),
    offers_verified: list.reduce((n, r) => n + r.verified, 0),
    median_ctc: showPay ? median(salaries) : null,
    average_ctc: showPay ? Math.round((salaries.reduce((a, b) => a + b, 0) / salaries.length) * 100) / 100 : null,
    highest_ctc: showPay ? Math.max(...salaries) : null,
    salaries: salaries.length,
    recruiters: rec.rows.length,
    top_recruiters: rec.rows.slice(0, 15).map((r: any) => ({ name: r.name, offers: Number(r.offers) })),
    branches,
  };
}

// ---------------------------------------------------------------------------
// Publish (TPO Head) and the public view
// ---------------------------------------------------------------------------
export async function statsOverview(auth: PlacementAuthority, seasonIn?: unknown) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, async (q) => {
    const seasons = (await q(`SELECT DISTINCT season_id FROM placement_student_season WHERE college_id = $1 ORDER BY 1 DESC`, [collegeId])).rows.map((r: any) => r.season_id);
    const season = seasonArg(seasonIn) || seasons[0] || (await latestSeason(q, collegeId));
    if (!season) return { seasons: [], season: null, live: null, published: [], can_publish: false, reason: 'No batch recorded yet', public_min: PUBLIC_MIN };
    const live = await verifiedStats(q, collegeId, season);
    const pub = await q(`SELECT season_id, snapshot, published_by, published_at FROM pc_stats_publish WHERE college_id = $1 ORDER BY season_id DESC`, [collegeId]);
    const reason = !live.recorded ? 'No batch recorded for this season' : live.seeking < PUBLIC_MIN ? `Needs at least ${PUBLIC_MIN} students seeking placement (has ${live.seeking})` : live.placed === 0 ? 'No verified offers yet' : null;
    const slug = (await q(`SELECT slug FROM placement_college WHERE college_id = $1`, [collegeId])).rows[0]?.slug || null;
    return {
      slug,
      seasons,
      season,
      live,
      published: pub.rows,
      can_publish: placementCan(auth, 'placement.nudges.approve') && !reason,
      reason,
      public_min: PUBLIC_MIN,
    };
  });
}

export async function publishStats(auth: PlacementAuthority, body: any) {
  const collegeId = needCollege(auth);
  const season = seasonArg(body?.season);
  if (!season) throw new StudentsError(400, 'Pick a season');
  return withCollege(collegeId, async (q) => {
    if (body?.unpublish === true) {
      const r = await q(`DELETE FROM pc_stats_publish WHERE college_id = $1 AND season_id = $2 RETURNING season_id`, [collegeId, season]);
      if (r.rows.length) await audit(q, collegeId, 'pc_stats_publish', season, 'published', 'removed', auth.userId, 'Public placement stats taken down');
      return { published: false };
    }
    const live = await verifiedStats(q, collegeId, season);
    if (!live.recorded) throw new StudentsError(400, 'No batch recorded for this season');
    if (live.seeking < PUBLIC_MIN) throw new StudentsError(400, `Needs at least ${PUBLIC_MIN} students seeking placement (has ${live.seeking})`);
    if (live.placed === 0) throw new StudentsError(400, 'No verified offers yet');
    const snapshot = { ...live, as_of: new Date().toISOString().slice(0, 10) };
    await q(
      `INSERT INTO pc_stats_publish (college_id, season_id, snapshot, published_by, published_at) VALUES ($1,$2,$3::jsonb,$4,NOW())
       ON CONFLICT (college_id, season_id) DO UPDATE SET snapshot = EXCLUDED.snapshot, published_by = EXCLUDED.published_by, published_at = NOW()`,
      [collegeId, season, JSON.stringify(snapshot), auth.userId]
    );
    await audit(q, collegeId, 'pc_stats_publish', season, 'published', JSON.stringify({ placed: live.placed, seeking: live.seeking }), auth.userId, 'Public placement stats published');
    return { published: true, snapshot };
  });
}

/** No sign-in. Only published snapshots of an active college. */
export async function publicStats(slugIn: unknown) {
  const slug = typeof slugIn === 'string' && /^[a-z0-9-]{2,64}$/.test(slugIn) ? slugIn : null;
  if (!slug) throw new StudentsError(404, 'Not found');
  const { getPool } = await import('../db/client');
  const c = await getPool().query(`SELECT college_id, name, short_name, slug, theme_color FROM placement_college WHERE slug = $1 AND status = 'active'`, [slug]);
  const col = c.rows[0];
  if (!col) throw new StudentsError(404, 'Not found');
  const pub = await withCollege(col.college_id, (q) =>
    q(`SELECT season_id, snapshot, published_at FROM pc_stats_publish WHERE college_id = $1 ORDER BY season_id DESC LIMIT 4`, [col.college_id])
  );
  if (!pub.rows.length) throw new StudentsError(404, 'Not found');
  return {
    college: { name: col.name, short_name: col.short_name || null, slug: col.slug, theme_color: col.theme_color || null },
    seasons: pub.rows.map((r: any) => {
      const s = typeof r.snapshot === 'string' ? JSON.parse(r.snapshot) : r.snapshot;
      return {
        season: r.season_id,
        as_of: s.as_of,
        students: s.students,
        opted_out: s.opted_out,
        seeking: s.seeking,
        placed: s.placed,
        rate: s.rate,
        offers_verified: s.offers_verified,
        median_ctc: s.median_ctc,
        highest_ctc: s.highest_ctc,
        recruiters: s.recruiters,
        top_recruiters: s.top_recruiters,
        branches: s.branches,
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Recruiter brochure (aggregates only)
// ---------------------------------------------------------------------------
const PROFILE_FIELDS: Record<string, number> = {
  intro: 900,
  contact_name: 80,
  contact_role: 80,
  contact_email: 120,
  contact_phone: 30,
  website: 160,
  address: 240,
};

export async function saveProfile(auth: PlacementAuthority, body: any) {
  const collegeId = needCollege(auth);
  const profile: Record<string, any> = {};
  for (const [k, max] of Object.entries(PROFILE_FIELDS)) profile[k] = clean(body?.[k], max);
  if (profile.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.contact_email)) throw new StudentsError(400, 'Contact email does not look right');
  if (profile.website && !/^https:\/\/[^\s]+$/.test(profile.website)) throw new StudentsError(400, 'Website must start with https://');
  profile.highlights = (Array.isArray(body?.highlights) ? body.highlights : []).map((h: unknown) => clean(h, 140)).filter(Boolean).slice(0, 6);
  return withCollege(collegeId, async (q) => {
    await q(
      `INSERT INTO pc_college_profile (college_id, profile, updated_by, updated_at) VALUES ($1,$2::jsonb,$3,NOW())
       ON CONFLICT (college_id) DO UPDATE SET profile = EXCLUDED.profile, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [collegeId, JSON.stringify(profile), auth.userId]
    );
    await audit(q, collegeId, 'pc_college_profile', collegeId, 'profile', JSON.stringify(profile), auth.userId, 'Brochure details updated');
    return { profile };
  });
}

export async function brochureData(auth: PlacementAuthority, seasonIn?: unknown) {
  const collegeId = needCollege(auth);
  const college = auth.colleges.find((c) => c.college_id === collegeId);
  return withCollege(collegeId, async (q) => {
    const seasons = (await q(`SELECT DISTINCT season_id FROM placement_student_season WHERE college_id = $1 ORDER BY 1 DESC`, [collegeId])).rows.map((r: any) => r.season_id);
    const season = seasonArg(seasonIn) || seasons[0] || null;
    const prof = await q(`SELECT profile FROM pc_college_profile WHERE college_id = $1`, [collegeId]);
    const profile = prof.rows[0]?.profile ? (typeof prof.rows[0].profile === 'string' ? JSON.parse(prof.rows[0].profile) : prof.rows[0].profile) : {};

    let batch = null;
    let skills: { domain: string; good: number; pct: number | null }[] = [];
    let proctored = 0;
    if (season) {
      const b = await q(
        `SELECT coalesce(nullif(s.branch,''),'No branch') AS branch, ss.cpi::float AS cgpa, coalesce(ss.backlogs,0)::int AS backlogs
           FROM placement_student_season ss LEFT JOIN placement_student s ON s.college_id = ss.college_id AND s.roll_no = ss.roll_no
          WHERE ss.college_id = $1 AND ss.season_id = $2`,
        [collegeId, season]
      );
      const rows = b.rows as { branch: string; cgpa: number | null; backlogs: number }[];
      const byBranch = new Map<string, number>();
      for (const r of rows) byBranch.set(r.branch, (byBranch.get(r.branch) || 0) + 1);
      const branches: { branch: string; students: number }[] = [];
      let other = 0;
      for (const [branch, n] of [...byBranch.entries()].sort((a, z) => z[1] - a[1])) {
        if (n < MIN_GROUP) other += n;
        else branches.push({ branch, students: n });
      }
      if (other) branches.push({ branch: 'Other branches', students: other });
      const band = (lo: number, hi: number) => rows.filter((r) => r.cgpa != null && r.cgpa >= lo && r.cgpa < hi).length;
      batch = {
        season,
        students: rows.length,
        branches,
        cgpa: [
          { band: '8.0 and above', students: band(8, 11) },
          { band: '7.0 – 7.99', students: band(7, 8) },
          { band: '6.0 – 6.99', students: band(6, 7) },
          { band: 'Below 6.0', students: band(0, 6) },
        ],
        no_backlog: rows.filter((r) => r.backlogs === 0).length,
      };

      const lv = await q(
        `SELECT l.roll_no, l.skill_id, l.level, l.proctored
           FROM placement_skill_level l JOIN placement_student_season ss ON ss.college_id = l.college_id AND ss.roll_no = l.roll_no AND ss.season_id = $2
          WHERE l.college_id = $1 AND l.level >= 3`,
        [collegeId, season]
      );
      const good = new Map<string, Set<string>>();
      const pro = new Set<string>();
      for (const r of lv.rows) {
        const d = SKILL_BY_ID.get(r.skill_id)?.domain;
        if (!d) continue;
        if (!good.has(d)) good.set(d, new Set());
        good.get(d)!.add(r.roll_no);
        if (Number(r.proctored) > 0) pro.add(r.roll_no);
      }
      proctored = pro.size;
      skills = DOMAINS.map((d) => {
        const n = good.get(d.id)?.size || 0;
        return { domain: d.name, good: n >= MIN_GROUP ? n : 0, pct: n >= MIN_GROUP ? pct(n, rows.length) : null };
      }).filter((x) => x.good > 0);
    }

    const prev = seasons.find((s: string) => season && s < season) || null;
    const record = prev ? await verifiedStats(q, collegeId, prev) : null;
    const visiting = await q(
      `SELECT d.company FROM placement_company_campus c JOIN placement_company_dna d ON d.id = c.dna_id WHERE c.college_id = $1 AND c.visits = true ORDER BY d.company`,
      [collegeId]
    );
    const past = await q(
      `SELECT DISTINCT c.canonical_name AS name FROM placement_offer o JOIN placement_company c ON c.company_id = o.company_id
        WHERE o.college_id = $1 AND o.verified_at IS NOT NULL ORDER BY 1 LIMIT 40`,
      [collegeId]
    );
    const recruiters = [...new Set([...past.rows.map((r: any) => r.name), ...visiting.rows.map((r: any) => r.company)])].sort((a, b) => a.localeCompare(b));
    return {
      college: { name: college?.name || 'Your college', short_name: (college as any)?.short_name || null },
      profile,
      can_edit: placementCan(auth, 'placement.settings.write'),
      seasons,
      batch,
      skills,
      proctored_students: proctored >= MIN_GROUP ? proctored : null,
      record: record && record.recorded && record.placed > 0 ? record : null,
      recruiters,
      generated_on: new Date().toISOString().slice(0, 10),
    };
  });
}

const xml = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** A small SVG a college can put on its own website as an image (no script, no frame). */
export async function publicBadge(slugIn: unknown): Promise<string> {
  const data = await publicStats(slugIn);
  const s = data.seasons[0];
  const name = data.college.short_name || data.college.name;
  const line1 = `${s.placed} of ${s.seeking} students placed`;
  const line2 = `${name} · ${s.season}${s.median_ctc != null ? ` · median ${s.median_ctc} LPA` : ''}`;
  const w = Math.max(300, Math.min(520, 24 + Math.max(line1.length * 9.2, line2.length * 6.6)));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="76" viewBox="0 0 ${Math.round(w)} 76" role="img" aria-label="${xml(`${line1}. ${line2}. Verified offers, TiEEdu Placement Cloud.`)}">
  <rect width="100%" height="100%" rx="10" fill="#0E1B2A"/>
  <rect width="6" height="76" rx="3" fill="#2BB3A3"/>
  <text x="20" y="28" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">${xml(line1)}</text>
  <text x="20" y="48" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="12" fill="#C9D4E0">${xml(line2)}</text>
  <text x="20" y="66" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="10.5" fill="#7FD1C6">Verified offers · as of ${xml(s.as_of)} · TiEEdu Placement Cloud</text>
</svg>`;
}
