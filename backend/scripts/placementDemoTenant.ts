/**
 * Sample college for sales demos (TPO_PLACEMENT_CLOUD_PLAN.md P6a).
 *
 * Fills one college with made-up students so a TPO can see every Placement
 * Cloud screen with believable numbers: three batches (graduated 2025-26,
 * final year 2026-27, third year), semester results, verified skill levels,
 * offers, the companies that visit, and one open drive with a notice.
 *
 * Safety:
 *   - Dry run by default; nothing is written without --confirm.
 *   - The slug must start with "sample-". Only such colleges can be removed.
 *   - No real person: synthetic names, emails at students.example.org
 *     (a reserved domain that never delivers), phone numbers start with 00000
 *     (not a valid Indian mobile) and are stored only when PLACEMENT_PII_KEY is set.
 *   - Creates no sign-in accounts and sends no email. Invite demo staff from
 *     the admin Placement screen as usual.
 *   - Skill sync skips "sample-" colleges, so the made-up levels stay.
 *
 *   npx ts-node --transpile-only scripts/placementDemoTenant.ts --slug sample-demo --name "Sample Institute of Technology" [--students 480] --confirm
 *   npx ts-node --transpile-only scripts/placementDemoTenant.ts --slug sample-demo --remove --confirm
 */
// Reads backend/.env like the server does (DATABASE_URL, PLACEMENT_PII_KEY).
import 'dotenv/config';
import { getPool } from '../src/db/client';
import { withCollege } from '../src/placement/tenant';
import { encryptPii } from '../src/placement/pii';
import { DEMO_SLUG_PREFIX } from '../src/placement/skillSync';
import { createDrive, updateCandidates } from '../src/placement/drives';
import { createNotice } from '../src/placement/driveExtras';
import { invalidateCompanyFacts } from '../src/placement/companies';
import { levelsOf, type SkillEvidence } from '../src/placement/skills';
import { deleteCollegeData, findCollege } from '../src/placement/collegeData';
import { expandPlacementGrant, isPlacementRole, assignablePlacementRoles, type PlacementRole } from '../src/placement/permissions';
import { loadDb } from '../src/data/db';

const FIRST = ['Aarav', 'Ananya', 'Vihaan', 'Diya', 'Arjun', 'Isha', 'Kabir', 'Meera', 'Reyansh', 'Saanvi', 'Ayaan', 'Kavya', 'Ishaan', 'Riya', 'Rohan', 'Tara', 'Dev', 'Nisha', 'Aditya', 'Pooja', 'Karan', 'Sneha', 'Yash', 'Aditi', 'Rahul', 'Neha', 'Manav', 'Priya', 'Siddharth', 'Simran'];
const LAST = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Yadav', 'Mishra', 'Agarwal', 'Chauhan', 'Tiwari', 'Pandey', 'Saxena', 'Jain', 'Rawat', 'Kumar', 'Bansal', 'Mehta', 'Joshi', 'Arora'];
const BRANCHES = ['CSE', 'CSE', 'CSE', 'CSE-AI', 'IT', 'IT', 'ECE', 'EEE', 'ME', 'CE'];
const SKILLS_CS = ['quant', 'logical', 'verbal', 'data_interp', 'c', 'java', 'python', 'dsa_arrays', 'dsa_trees', 'dsa_dp', 'dsa_problem', 'oop', 'dbms', 'os', 'networks', 'html_css', 'frontend', 'git', 'spoken'];
const SKILLS_CORE = ['quant', 'logical', 'verbal', 'data_interp', 'c', 'python', 'spoken'];
const COMPANIES: [string, number, number][] = [
  // name, CTC LPA, minimum ability to land it
  ['Infosys', 3.6, 0.25], ['TCS', 3.6, 0.2], ['Accenture', 4.5, 0.3], ['Cognizant', 4.0, 0.3], ['Capgemini', 4.0, 0.3],
  ['Wipro', 3.5, 0.25], ['HCLTech', 4.3, 0.35], ['Deloitte', 7.6, 0.6], ['Zoho', 8.4, 0.7], ['Amazon', 18.0, 0.88],
];
const VISITS = ['infosys-systems-engineer', 'tcs-nqt', 'accenture', 'cognizant-genc', 'wipro-elite-nth', 'capgemini-exceller'];

export interface SampleOptions {
  slug: string;
  name: string;
  perBatch: number;
  seed?: number;
}

export interface SampleSummary {
  college_id: string;
  students: number;
  terms: number;
  skill_levels: number;
  offers: number;
  drive_id: string | null;
}

export function checkSlug(slug: string): string | null {
  if (!slug.startsWith(DEMO_SLUG_PREFIX)) return `The slug must start with "${DEMO_SLUG_PREFIX}" (got "${slug}")`;
  if (!/^[a-z0-9-]{8,48}$/.test(slug)) return 'The slug may use a-z, 0-9 and "-" (8 to 48 characters)';
  return null;
}

export async function seedSampleCollege(opts: SampleOptions): Promise<SampleSummary> {
  const bad = checkSlug(opts.slug);
  if (bad) throw new Error(bad);
  const pool = getPool();
  const existing = await pool.query(`SELECT college_id FROM placement_college WHERE slug = $1`, [opts.slug]);
  if (existing.rows[0]) throw new Error(`"${opts.slug}" already exists. Remove it first with --remove --confirm.`);
  const ins = await pool.query(`INSERT INTO placement_college (slug, name, short_name, created_by) VALUES ($1,$2,$3,'sample-script') RETURNING college_id`, [
    opts.slug,
    opts.name,
    opts.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 6).toUpperCase(),
  ]);
  const col: string = ins.rows[0].college_id;

  let s = opts.seed ?? 20261209;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const withPhone = !!process.env.PLACEMENT_PII_KEY;
  const out: SampleSummary = { college_id: col, students: 0, terms: 0, skill_levels: 0, offers: 0, drive_id: null };

  // Batch: admission year, terms done, season it was placed in (null = not yet).
  const batches: [number, number, string | null][] = [[2022, 8, '2025-26'], [2023, 6, '2026-27'], [2024, 4, null]];
  const finalYear: string[] = [];

  await withCollege(col, async (q) => {
    await q(`INSERT INTO placement_season (college_id, season_id, status, start_date, end_date) VALUES ($1,'2025-26','locked','2025-07-01','2026-06-30'), ($1,'2026-27','open','2026-07-01',NULL)`, [col]);
    const companyId = new Map<string, string>();
    for (const [n] of COMPANIES) {
      const r = await q(`INSERT INTO placement_company (college_id, canonical_name) VALUES ($1,$2) RETURNING company_id`, [col, n]);
      companyId.set(n, r.rows[0].company_id);
    }

    for (const [year, terms, season] of batches) {
      const st: any[][] = [[], [], [], [], [], [], [], []];
      const tm: any[][] = [[], [], [], [], []];
      const ss: any[][] = [[], [], [], [], [], []];
      const sl: any[][] = [[], [], [], [], [], []];
      const se: any[][] = [[], [], [], [], [], [], [], []];
      const of: any[][] = [[], [], [], [], []];
      const ex: any[][] = [[], [], []];
      for (let i = 0; i < opts.perBatch; i++) {
        const branch = BRANCHES[i % BRANCHES.length];
        const roll = `${String(year).slice(2)}${branch.replace('-', '')}${String(i + 1).padStart(4, '0')}`;
        const first = pick(FIRST);
        const name = `${first} ${pick(LAST)}`;
        const ability = rnd();
        st[0].push(roll); st[1].push(name); st[2].push(i % 2 ? 'F' : 'M'); st[3].push(branch); st[4].push(String(year));
        st[5].push(`${first.toLowerCase()}.${roll.toLowerCase()}@students.example.org`);
        st[6].push(withPhone ? encryptPii('00000' + String(10000 + Math.floor(rnd() * 89999))) : null);
        st[7].push(pick(['Uttar Pradesh', 'Rajasthan', 'Haryana', 'Delhi', 'Madhya Pradesh', 'Bihar']));

        let sum = 0, cg = 0, live = 0, dip = rnd() < 0.12 ? 2 + Math.floor(rnd() * (terms - 1)) : 0;
        for (let t = 1; t <= terms; t++) {
          let sg = 5.6 + ability * 3.4 + (rnd() - 0.5) * 1.1;
          if (dip && t >= dip) sg -= 1.0;
          sg = Math.max(4.5, Math.min(9.8, sg));
          sum += sg; cg = sum / t;
          live = Math.max(0, live + (sg < 5.6 && rnd() < 0.5 ? 1 : 0) - (live && rnd() < 0.4 ? 1 : 0));
          tm[0].push(roll); tm[1].push(t); tm[2].push(Number(sg.toFixed(2))); tm[3].push(Number(cg.toFixed(2))); tm[4].push(live);
        }
        out.students++; out.terms += terms;

        const cs = ['CSE', 'CSE-AI', 'IT'].includes(branch);
        const tested = rnd() < (season === '2025-26' ? 0.35 : 0.85);
        if (tested) {
          // Ten weeks of 3T training: 2–4 tests per skill, scores rising as the
          // student trains. Levels come from these tests with the real rules,
          // so the progress view and today's levels agree.
          const ev: SkillEvidence[] = [];
          const gain = 8 + rnd() * 22;
          for (const k of cs ? SKILLS_CS : SKILLS_CORE) {
            if (rnd() > 0.75) continue;
            const base = Math.max(12, Math.min(88, 22 + ability * 52 + (rnd() - 0.5) * 16));
            const n = 2 + Math.floor(rnd() * 3);
            const proctoredLast = rnd() < 0.45;
            for (let i = 0; i < n; i++) {
              const frac = n === 1 ? 1 : i / (n - 1);
              const daysAgo = Math.round(70 - frac * 66 + rnd() * 3);
              const score = Math.max(5, Math.min(98, Math.round(base + gain * frac + (rnd() - 0.5) * 8)));
              const id = `sample-${roll}-${k}-${i}`;
              ev.push({
                skill_id: k, ref: id, attempt_id: id, test_slug: `3t-${k}`, test_name: 'TiEEdu 3T test', part: null,
                score_pct: score, source: proctoredLast && i === n - 1 ? 'exam' : 'practice', held: false,
                taken_at: new Date(Date.now() - daysAgo * 86400000).toISOString(),
              });
            }
          }
          for (const e of ev) {
            se[0].push(roll); se[1].push(e.ref); se[2].push(e.skill_id); se[3].push(e.attempt_id); se[4].push(e.test_slug); se[5].push(e.score_pct); se[6].push(e.source); se[7].push(e.taken_at);
          }
          for (const l of levelsOf(ev)) {
            sl[0].push(roll); sl[1].push(l.skill_id); sl[2].push(l.level); sl[3].push(l.score); sl[4].push(l.evidence); sl[5].push(l.proctored);
          }
        }
        if (!season) continue;
        if (season === '2026-27') finalYear.push(roll);
        const eligible = cg >= 6 && live === 0;
        ss[0].push(roll); ss[1].push(season); ss[2].push(Number((68 + ability * 28).toFixed(1))); ss[3].push(Number((62 + ability * 32).toFixed(1))); ss[4].push(Number(cg.toFixed(2))); ss[5].push(live);
        if (i % 23 === 5) { ex[0].push(roll); ex[1].push(rnd() < 0.7 ? 'higher_studies' : 'entrepreneurship'); ex[2].push(rnd() < 0.7 ? 'GATE / MS abroad' : 'Own start-up'); continue; }
        const chance = season === '2025-26' ? 0.45 + ability * 0.5 : 0.15 + ability * 0.45;
        if (eligible && rnd() < chance) {
          const fits = COMPANIES.filter(([, , min]) => ability >= min);
          const [cn, ctc] = fits[fits.length - 1 - Math.floor(rnd() * Math.min(3, fits.length))] || COMPANIES[1];
          const month = season === '2025-26' ? pick(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']) : pick(['2026-09', '2026-10', '2026-11']);
          of[0].push(roll); of[1].push(season); of[2].push(companyId.get(cn)); of[3].push(ctc); of[4].push(`${month}-${String(1 + Math.floor(rnd() * 27)).padStart(2, '0')}`);
        }
      }
      await q(
        `INSERT INTO placement_student (college_id, roll_no, name, gender, course, branch, admission_year, email, mobile, state)
         SELECT $1, r, n, g, 'B.Tech', b, y, e, m, st FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[]) AS t(r, n, g, b, y, e, m, st)`,
        [col, ...st]
      );
      await q(`INSERT INTO placement_academic_term (college_id, roll_no, term_no, sgpa, cgpa, backlogs_live, source) SELECT $1, *, 'sample' FROM unnest($2::text[], $3::int[], $4::float[], $5::float[], $6::int[])`, [col, ...tm]);
      if (ss[0].length) await q(`INSERT INTO placement_student_season (college_id, roll_no, season_id, year_of_study, class10_pct, class12_pct, cpi, backlogs) SELECT $1, r, se, '4', c10, c12, c, b FROM unnest($2::text[], $3::text[], $4::float[], $5::float[], $6::float[], $7::int[]) AS t(r, se, c10, c12, c, b)`, [col, ...ss]);
      if (se[0].length) {
        await q(
          `INSERT INTO placement_skill_evidence (college_id, roll_no, ref, skill_id, attempt_id, test_slug, test_name, score_pct, source, held, taken_at)
           SELECT $1, r, rf, k, a, ts, 'TiEEdu 3T test', sc, src, false, t::timestamptz FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::int[], $8::text[], $9::text[]) AS x(r, rf, k, a, ts, sc, src, t)`,
          [col, ...se]
        );
      }
      if (sl[0].length) await q(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored, last_at) SELECT $1, r, k, l, sc, 'medium', e, p, NOW() - (random() * INTERVAL '90 days') FROM unnest($2::text[], $3::text[], $4::int[], $5::int[], $6::int[], $7::int[]) AS t(r, k, l, sc, e, p)`, [col, ...sl]);
      if (of[0].length) await q(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa, offer_date, verified_at, verified_by, proof)
         SELECT $1, r, se, c, ctc, d::date, v, CASE WHEN v IS NULL THEN NULL ELSE 'sample-script' END, CASE WHEN v IS NULL THEN NULL ELSE 'Offer letter seen (sample data)' END
           FROM (SELECT *, CASE WHEN se = '2025-26' OR random() < 0.7 THEN NOW() END AS v FROM unnest($2::text[], $3::text[], $4::text[], $5::float[], $6::text[]) AS t(r, se, c, ctc, d)) x`, [col, ...of]);
      if (ex[0].length) await q(`INSERT INTO placement_student_extra (college_id, roll_no, opt_out, opt_out_reason) SELECT $1, * FROM unnest($2::text[], $3::text[], $4::text[])`, [col, ...ex]);
      out.skill_levels += sl[0].length;
      out.offers += of[0].length;
    }
    for (const id of VISITS) await q(`INSERT INTO placement_company_campus (college_id, dna_id, visits) VALUES ($1,$2,true) ON CONFLICT DO NOTHING`, [col, id]);
    await q(
      `INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'placement_college',$1,'sample','created','sample-script','Sample college for demos')`,
      [col]
    );
  });

  invalidateCompanyFacts(col);
  const auth: any = { userId: 'sample-script', grants: [], collegeId: col, grant: { role: 'tpo_head', scopes: {} }, permissions: expandPlacementGrant({ role: 'tpo_head' }), colleges: [] };
  const soon = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
  const regBy = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const drive = await createDrive(auth, { dna_id: 'accenture', drive_date: soon, register_by: regBy });
  out.drive_id = drive.id;
  await updateCandidates(auth, drive.id, { action: 'register', rolls: finalYear.filter((_, i) => i % 3 === 0).join(' ') });
  await createNotice(auth, drive.id, { audience: 'registered', title: 'Pre-placement talk', body: 'Seminar Hall 2, 10:00. Carry your college ID.' });
  return out;
}

export async function removeSampleCollege(slug: string): Promise<{ removed: boolean; rows: number }> {
  const bad = checkSlug(slug);
  if (bad) throw new Error(bad);
  const c = await findCollege(slug);
  if (!c) return { removed: false, rows: 0 };
  const r = await deleteCollegeData(c.college_id);
  return { removed: true, rows: r.rows };
}

/**
 * Gives an existing TiEEdu account a role in a sample college, so the owner
 * can open the demo on tpo.tieedu.in. Same row as the admin "direct grant";
 * sample colleges only; no email is sent.
 */
export async function grantSampleAccess(slug: string, emailIn: string, roleIn: string = 'tpo_head', db: any = loadDb()): Promise<{ status: 'created' | 'exists'; email: string; role: string }> {
  const bad = checkSlug(slug);
  if (bad) throw new Error(bad);
  const email = emailIn.toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`"${emailIn}" is not an email address`);
  if (!isPlacementRole(roleIn) || !assignablePlacementRoles().includes(roleIn)) throw new Error(`Unknown role "${roleIn}". Use one of: ${assignablePlacementRoles().join(', ')}`);
  const role = roleIn as PlacementRole;
  const c = await findCollege(slug);
  if (!c) throw new Error(`No college "${slug}". Create it first with --confirm.`);
  const user = (db.users || []).find((u: any) => String(u.email || '').toLowerCase() === email && !u.disabled);
  if (!user) throw new Error(`No TiEEdu account for ${email}. Sign up on tieedu.in with this email first.`);
  const pool = getPool();
  const have = await pool.query(`SELECT access_id FROM placement_access WHERE user_id = $1 AND college_id = $2`, [user.id, c.college_id]);
  if (have.rows[0]) return { status: 'exists', email, role };
  await pool.query(
    `INSERT INTO placement_access (user_id, college_id, email, name, placement_role, scopes, permissions, status, invited_by)
     VALUES ($1,$2,$3,$4,$5,'{}','[]','active','sample-script')`,
    [user.id, c.college_id, email, user.name || '', role]
  );
  await withCollege(c.college_id, (q) =>
    q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'placement_access',$2,'status','active','sample-script',$3)`, [
      c.college_id,
      user.id,
      `sample college access (${role})`,
    ])
  );
  return { status: 'created', email, role };
}

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
}

async function main() {
  const slug = arg('slug') || 'sample-institute';
  const name = arg('name') || 'Sample Institute of Technology';
  const perBatch = Math.max(30, Math.min(5000, Number(arg('students') || 480)));
  const confirm = process.argv.includes('--confirm');
  const remove = process.argv.includes('--remove');
  const grantEmails = (arg('grant-email') || '').split(',').map((x) => x.trim()).filter(Boolean);
  const grantRole = arg('grant-role') || 'tpo_head';
  const bad = checkSlug(slug);
  if (bad) throw new Error(bad);
  const exists = !!(await findCollege(slug).catch(() => null));
  if (!confirm) {
    if (remove) console.log(`Dry run: would remove the sample college "${slug}" and every placement row it owns.`);
    else if (!exists)
      console.log(`Dry run: would create "${name}" (${slug}) with ${perBatch} students in each of 3 batches (${perBatch * 3} in all), semester results, skill levels, offers for 2025-26 and 2026-27, 6 visiting companies and one open Accenture drive.
Phone numbers: ${process.env.PLACEMENT_PII_KEY ? 'made-up 00000 numbers, encrypted' : 'none (PLACEMENT_PII_KEY not set)'}.`);
    else console.log(`"${slug}" already exists.`);
    for (const e of grantEmails) console.log(`Would give ${e} the role ${grantRole} in "${slug}".`);
    console.log('Add --confirm to do it.');
    return;
  }
  if (remove) {
    const r = await removeSampleCollege(slug);
    console.log(r.removed ? `Removed "${slug}" (${r.rows} rows).` : `No college "${slug}".`);
    return;
  }
  if (!exists) {
    const r = await seedSampleCollege({ slug, name, perBatch });
    console.log(`Created "${name}" (${slug}, ${r.college_id}): ${r.students} students, ${r.terms} semester rows, ${r.skill_levels} skill levels, ${r.offers} offers, drive ${r.drive_id}.`);
  } else console.log(`"${slug}" already exists; kept as it is.`);
  for (const e of grantEmails) {
    const g = await grantSampleAccess(slug, e, grantRole);
    console.log(g.status === 'created' ? `${g.email} is now ${g.role} of "${slug}". Sign in at https://tpo.tieedu.in/login with that account.` : `${g.email} already had access to "${slug}".`);
  }
  if (!grantEmails.length) console.log('Next: add --grant-email you@example.com to open it on tpo.tieedu.in.');
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(e?.message || e);
      process.exit(1);
    });
}
