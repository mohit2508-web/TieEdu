/**
 * Placement Cloud P2: Skill Passport. The pure rules (taxonomy, evidence,
 * levels) and the sync on real SQL (PGlite, real migrations).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const pg = new PGlite();
const wrap = (r: any) => ({ rows: r.rows, rowCount: r.affectedRows ?? r.rows.length });
const run = async (t: string, p?: any[]) => {
  try {
    return wrap(await pg.query(t, p));
  } catch (e) {
    if (process.env.SQLDEBUG) console.log('SQLFAIL', JSON.stringify(p), t.replace(/\s+/g, ' ').slice(0, 1500));
    throw e;
  }
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
const client = require('../src/db/client');
client.getPool = () => ({ query: run, connect: async () => ({ query: run, release: () => undefined }) });

import { SKILLS, DOMAINS, evidenceFromAttempt, levelOf, levelsOf, taxonomy, type SkillEvidence } from '../src/placement/skills';
import * as base from '../src/db/placementMigrate';
import * as cloud from '../src/db/placementCloudMigrate';
import { syncCollegeSkills } from '../src/placement/skillSync';
import { skillSummary } from '../src/placement/skillSummary';
import { getStudent360, listStudents, cleanListQuery } from '../src/placement/students';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const NOW = Date.parse('2026-12-09T10:00:00Z');
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
const att = (id: string, pct: number, extra: Record<string, unknown> = {}) => ({ id, status: 'submitted', percentage: pct, score: pct, submittedAt: daysAgo(10), ...extra });
const ev = (skill: string, pct: number, source: 'exam' | 'practice', age = 10, held = false): SkillEvidence => ({
  skill_id: skill, ref: `${skill}:${pct}:${source}:${age}:${Math.random()}`, attempt_id: 'a', test_slug: 't', test_name: 'T', part: null, score_pct: pct, source, held, taken_at: daysAgo(age),
});

test('taxonomy: 34 skills, 8 domains, unique ids, every domain used, no test mapped twice', () => {
  assert.equal(SKILLS.length, 34);
  assert.equal(DOMAINS.length, 8);
  assert.equal(new Set(SKILLS.map((s) => s.id)).size, SKILLS.length);
  for (const d of DOMAINS) assert.ok(SKILLS.some((s) => s.domain === d.id), d.id);
  const tests = SKILLS.flatMap((s) => s.tests || []);
  assert.equal(new Set(tests).size, tests.length, 'one test slug feeds one skill');
  assert.equal(taxonomy().rules.practice_only_max_level, 3);
});

test('evidence: whole score, company-mock sections, DSA topics, no double vote, practice vs exam, flagged held', () => {
  const react = evidenceFromAttempt(att('r1', 82), 'react', 'React JS');
  assert.deepEqual(react.map((e) => [e.skill_id, e.score_pct, e.source]), [['frontend', 82, 'practice']]);
  const mock = evidenceFromAttempt(
    att('m1', 70, {
      examPortal: { flagged: false },
      topicPerformance: [
        { topicName: 'Mathematical Ability', correct: 8, total: 10, percentage: 80 },
        { topicName: 'Reasoning Ability', correct: 6, total: 10, percentage: 60 },
        { topicName: 'Verbal Ability', correct: 9, total: 10, percentage: 90 },
        { topicName: 'Pseudo Code', correct: 2, total: 5, percentage: 40 },
        { topicName: 'Puzzle Solving', correct: 1, total: 2, percentage: 50 },
      ],
    }),
    'infosys-se-online-assessment',
    'Infosys SE mock'
  );
  assert.deepEqual(mock.map((e) => `${e.skill_id}:${e.score_pct}:${e.source}`).sort(), ['dsa_problem:40:exam', 'logical:60:exam', 'quant:80:exam', 'verbal:90:exam']);
  const dsa = evidenceFromAttempt(att('d1', 65, { topicPerformance: [{ topicName: 'Arrays', total: 5, correct: 4 }, { topicName: 'Trees', total: 5, correct: 2 }, { topicName: 'Graphs', total: 5, correct: 3 }] }), 'dsa', 'DSA');
  assert.deepEqual(dsa.map((e) => `${e.skill_id}:${e.score_pct}`), ['dsa_problem:65', 'dsa_arrays:80', 'dsa_trees:40', 'dsa_trees:60']);
  const sql = evidenceFromAttempt(att('s1', 70, { topicPerformance: [{ topicName: 'SQL Joins', total: 6, correct: 6 }] }), 'sql', 'SQL');
  assert.deepEqual(sql.map((e) => e.skill_id), ['dbms'], 'a topic named SQL inside the SQL test does not vote twice');
  assert.equal(evidenceFromAttempt(att('x', 90, { status: 'in_progress' }), 'react', 'React').length, 0);
  assert.equal(evidenceFromAttempt(att('f', 95, { examPortal: { flagged: true } }), 'java', 'Java')[0].held, true);
});

test('levels: bands, proctored weight, fading, practice cap at 3, expert needs two proctored, held ignored', () => {
  assert.equal(levelOf('java', [ev('java', 63, 'practice')], NOW)!.level, 3);
  const cap = levelOf('java', [ev('java', 95, 'practice'), ev('java', 92, 'practice')], NOW)!;
  assert.deepEqual([cap.level, cap.capped], [3, true], 'practice alone stops at Good');
  const one = levelOf('java', [ev('java', 95, 'exam')], NOW)!;
  assert.deepEqual([one.level, one.capped], [4, true], 'Expert needs two proctored results');
  assert.equal(levelOf('java', [ev('java', 95, 'exam'), ev('java', 91, 'exam')], NOW)!.level, 5);
  const mix = levelOf('java', [ev('java', 50, 'practice'), ev('java', 80, 'exam')], NOW)!;
  assert.equal(mix.score, 70, 'exam weighs twice a practice test: (0.5*50 + 1*80) / 1.5');
  const fade = levelOf('java', [ev('java', 40, 'exam', 360), ev('java', 80, 'exam', 0)], NOW)!;
  assert.equal(fade.score, 72, 'a year-old score counts a quarter: (0.25*40 + 1*80) / 1.25');
  assert.equal(levelOf('java', [ev('java', 99, 'exam', 600)], NOW), null, 'older than 540 days is dropped');
  assert.equal(levelOf('java', [ev('java', 99, 'exam', 1, true)], NOW), null, 'flagged result held out');
  assert.equal(levelOf('java', [ev('java', 20, 'exam')], NOW)!.level, 0);
  assert.equal(levelOf('java', [ev('java', 70, 'practice')], NOW)!.confidence, 'low');
  assert.equal(levelOf('java', [ev('java', 70, 'exam'), ev('java', 72, 'exam')], NOW)!.confidence, 'high');
  assert.equal(levelsOf([ev('java', 70, 'exam'), ev('python', 30, 'exam')], NOW).length, 2);
});

const auth = (role: PlacementRole, college = 'col-a'): any => ({
  userId: `u-${role}`, grants: [], collegeId: college,
  grant: { role, scopes: role === 'hod' ? { branches: ['ECE'] } : {} },
  permissions: expandPlacementGrant({ role }), colleges: [],
});

test('live: sync links roster to accounts, stores evidence and levels, filters and 360 use them', async () => {
  for (const fn of [base.ensurePlacementCollegeTable, base.ensurePlacementAccessTable, base.ensurePlacementStudentLinkTable, base.ensurePlacementSeasonTable, base.ensurePlacementStudentTable, base.ensurePlacementStudentSeasonTable, base.ensurePlacementCompanyTable, base.ensurePlacementDriveTable, base.ensurePlacementOfferTable, base.ensurePlacementVendorTable, base.ensurePlacementProgrammeTables, base.ensurePlacementAuditTable]) await fn();
  await cloud.ensurePlacementAcademicTermTable();
  await cloud.ensurePlacementStudentExtraTable();
  await cloud.ensurePlacementViewLogTable();
  await cloud.ensurePlacementSkillTables();
  await cloud.ensurePlacementCompanyDnaTables();
  await cloud.ensurePlacementDriveRoomTables();
  await cloud.ensurePlacementDriveExtraTables();
  await cloud.ensurePlacementVaultTables();
  await cloud.ensurePlacementProofTables();
  await cloud.ensurePlacementRecruiterTables();
  await cloud.ensurePlacementDataRightsTables();
  await cloud.ensurePlacementCloudRls();

  await run(`INSERT INTO placement_student (college_id, roll_no, name, branch, email) VALUES
    ('col-a','R1','Asha','CSE','asha@college.in'), ('col-a','R2','Bharat','ECE',NULL), ('col-a','R3','Chitra','CSE',NULL), ('col-b','R9','Other','CSE','asha@college.in')`);
  await run(`INSERT INTO placement_student_link (college_id, roll_no, user_id) VALUES ('col-a','R2','u2')`);
  const db = {
    users: [{ id: 'u1', email: 'ASHA@college.in' }, { id: 'u2', email: 'b@x.in' }],
    skills: [{ id: 'sk-react', slug: 'react', name: 'React JS' }, { id: 'sk-java', slug: 'java', name: 'Java' }, { id: 'sk-inf', slug: 'infosys-se-online-assessment', name: 'Infosys SE mock' }],
    attempts: [
      { id: 'a1', userId: 'u1', skillId: 'sk-react', status: 'submitted', percentage: 85, submittedAt: daysAgo(5), examPortal: { flagged: false } },
      { id: 'a2', userId: 'u1', skillId: 'sk-react', status: 'submitted', percentage: 81, submittedAt: daysAgo(20), examPortal: { flagged: false } },
      { id: 'a3', userId: 'u1', skillId: 'sk-java', status: 'submitted', percentage: 64, submittedAt: daysAgo(30) },
      { id: 'a4', userId: 'u2', skillId: 'sk-inf', status: 'submitted', percentage: 60, submittedAt: daysAgo(3), topicPerformance: [{ topicName: 'Verbal Ability', total: 10, correct: 8, percentage: 80 }] },
      { id: 'a5', userId: 'u9', skillId: 'sk-java', status: 'submitted', percentage: 99, submittedAt: daysAgo(3) },
    ],
  };
  const r = await syncCollegeSkills('col-a', { db, now: NOW });
  assert.deepEqual([r.students, r.linked, r.evidence, r.levels], [3, 2, 4, 3], 'R1 by email (case-insensitive), R2 by link, R3 has no account');
  const again = await syncCollegeSkills('col-a', { db, now: NOW });
  assert.equal(again.evidence, 4, 'a re-sync replaces, never duplicates');

  const officer = auth('tpo_officer');
  const s = await getStudent360(officer, 'R1');
  const react = s.skills.levels.find((l: any) => l.skill_id === 'frontend');
  assert.equal(react.level, 4, 'two proctored React results around 83% = Strong');
  assert.equal(react.name, 'Frontend frameworks');
  assert.equal(s.skills.levels.find((l: any) => l.skill_id === 'java').level, 3);
  assert.equal(s.skills.evidence.length, 3);

  const filtered = await listStudents(officer, cleanListQuery({ skill: 'frontend', min_level: '4', sort: 'skill', dir: 'desc' }));
  assert.deepEqual(filtered.students.map((x: any) => [x.roll_no, x.skill_level]), [['R1', 4]]);
  assert.equal(cleanListQuery({ skill: 'not-a-skill' }).skill, undefined, 'unknown skill ids are dropped');
  const hod = await listStudents(auth('hod'), cleanListQuery({ skill: 'verbal', min_level: '1' }));
  assert.deepEqual(hod.students.map((x: any) => x.roll_no), ['R2'], 'scope still applies under a skill filter');

  const sum = await skillSummary(auth('management'));
  assert.equal(sum.tested, 2);
  assert.equal(sum.coverage, 66.7);
  assert.equal(sum.skills.find((x) => x.id === 'frontend')!.levels[4], 1);
  assert.ok(sum.last_sync.at);
  assert.equal(sum.heatmap.rows.find((x) => x.branch === 'CSE')!.cells[DOMAINS.findIndex((d) => d.id === 'web')]!.avg, 4);

  const other = await skillSummary(auth('tpo_head', 'col-b'));
  assert.equal(other.tested, 0, "college B's student with the same email is not synced by college A");
});

test("student passport: own levels, next tests only for core skills below Good with a live test", async () => {
  const { studentPassport } = await import('../src/placement/skills');
  const skillById = new Map([
    ['sk-q', { slug: 'quantitative-aptitude', name: 'Quant' }],
    ['sk-v', { slug: 'verbal-ability', name: 'Verbal' }],
    ['sk-dsa', { slug: 'dsa', name: 'DSA' }],
  ]);
  const active = new Set(['quantitative-aptitude', 'verbal-ability', 'dsa', 'oop', 'dbms', 'logical-reasoning']);
  const p = studentPassport(
    [
      { id: 'a', skillId: 'sk-q', status: 'submitted', percentage: 70, submittedAt: daysAgo(2) },
      { id: 'b', skillId: 'sk-v', status: 'submitted', percentage: 30, submittedAt: daysAgo(2) },
    ] as any,
    skillById,
    active,
    NOW
  );
  assert.deepEqual(p.levels.map((l) => [l.skill_id, l.level]).sort(), [['quant', 3], ['verbal', 1]]);
  assert.deepEqual(p.next.map((n: any) => [n.skill_id, n.test_slug]), [['logical', 'logical-reasoning'], ['verbal', 'verbal-ability'], ['dsa_problem', 'dsa'], ['oop', 'oop']]);
  assert.match((p.next[1] as any).reason, /Basic now/);
});
