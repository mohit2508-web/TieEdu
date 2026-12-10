import { q } from './db';
import { newId } from './engine';

/**
 * First programme (§2, §19): HackWithInfy 2027, created as a DRAFT so nothing
 * shows on tieedu.in until the owner publishes it in Network Control.
 *
 * - Dates are last season's pattern (registration opened 6 Feb in 2025 and
 *   2026, Round 1 in early March). Confirm them against the official notice.
 * - Plans are created with price 0 and switched OFF: the owner sets prices
 *   in Network Control → Pricing (D18) and switches them on.
 * - Content comes from the owner's team (D16). Only two orientation lessons
 *   are seeded so the portal is not empty in demos.
 *
 * Runs only when the slug is missing; never overwrites owner edits.
 */
export async function seedPpProgrammes(): Promise<number> {
  const slug = 'hackwithinfy-2027';
  if ((await q(`SELECT 1 FROM pp_programme WHERE slug=$1`, [slug])).rows.length) return 0;
  const now = new Date().toISOString();
  const id = newId('pg');
  const config = {
    dates: [
      { key: 'registration', label: 'Registration opens', date: '2027-02-06' },
      { key: 'round1', label: 'Round 1', date: '2027-03-06' },
      { key: 'interviews', label: 'Interviews', date: '2027-04-15' },
    ],
    primary_date: 'round1',
    roles: [
      { key: 'sp', label: 'Specialist / Power Programmer', blurb: 'Usually for candidates who fully solve 2–3 problems.' },
      { key: 'dse', label: 'Digital Specialist Engineer', blurb: 'Usually for candidates who fully solve about 2 problems.' },
      { key: 'se', label: 'Systems Engineer', blurb: 'Usually for candidates with 1 full solve and partial scores.' },
    ],
    rounds: [
      { key: 'r1', label: 'Round 1: online coding', type: 'coding', detail: '3 problems (easy, medium, hard) in 3 hours, partial scoring on test cases.' },
      { key: 'iv', label: 'Interview', type: 'interview', detail: 'Technical + HR for candidates who qualify.' },
    ],
    tiers: [
      { key: 'A', label: 'Power', min_pct: 60, daily_quota: 5, target: 'Fully solve 2–3 problems' },
      { key: 'B', label: 'Core', min_pct: 30, daily_quota: 4, target: 'Fully solve 2 problems' },
      { key: 'C', label: 'Foundation', min_pct: 0, daily_quota: 3, target: 'Fully solve 1 + partial scores' },
    ],
    weeks: 12,
    readiness: {
      parts: [
        { key: 'tests', weight: 45 },
        { key: 'mastery', weight: 25 },
        { key: 'consistency', weight: 15 },
        { key: 'practice', weight: 15 },
      ],
      bands: [
        { key: 'power', label: 'Power-ready', min: 80 },
        { key: 'dse', label: 'DSE-ready', min: 60 },
        { key: 'se', label: 'SE-ready', min: 40 },
        { key: 'building', label: 'Building', min: 0 },
      ],
    },
    addons: [{ key: 'interview', label: 'Interview Sprint' }],
    week_titles: [
      'Onboarding and the diagnostic', 'Complexity, arrays, prefix sums and hashing', 'Sorting, two pointers and binary search',
      'Strings, recursion and backtracking', 'Greedy, intervals and heaps', 'Dynamic programming 1', 'Dynamic programming 2',
      'Graphs: BFS, DFS, topological sort, DSU', 'Shortest paths, MST and trees', 'Number theory and bits',
      'Segment trees, or the greedy and DP clinic', 'Full mocks and partial-score strategy', 'Grand mock and the test-day plan',
    ],
  };
  const landing = {
    headline: 'Get your whole batch ready for HackWithInfy',
    points: [
      'A diagnostic test puts every student on the right track (Power, Core or Foundation)',
      '12-week syllabus: greedy, DP, graphs, number theory and contest strategy',
      'A Round-1-style mock every week on TiEEdu Exam: 3 problems, 3 hours, partial scoring',
      'One readiness score per student, visible to the student and to the TPO',
    ],
    promise: 'We commit to measurable readiness, not to selections. Infosys decides who is selected.',
  };
  await q(
    `INSERT INTO pp_programme (id, slug, company, name, tagline, status, config, landing, disclaimer, created_at, updated_at)
     VALUES ($1,$2,'Infosys','HackWithInfy 2027',$3,'draft',$4,$5,$6,$7,$7)`,
    [
      id, slug, 'A 12-week Plan · Train · Test · Track programme for the 2028 batch',
      JSON.stringify(config), JSON.stringify(landing),
      'HackWithInfy is a programme of Infosys Ltd. TiEEdu is not affiliated with Infosys.', now,
    ]
  );

  const plans: [string, string, string, string, string, string[], number][] = [
    ['university', 'plan', 'self-run', 'Self-run', 'Your faculty teach; we give the platform, content, mocks and TPO dashboard.', ['Full content library', 'Weekly mocks on TiEEdu Exam', 'TPO dashboard + Monday report'], 100],
    ['university', 'plan', 'hybrid', 'Hybrid', 'Self-run plus 2 live TiEEdu classes a week and doubt support.', ['Everything in Self-run', '2 live classes a week', 'Doubt support within 12 hours', 'Faculty training session'], 100],
    ['university', 'plan', 'full', 'Full delivery', 'Hybrid plus an on-campus TiEEdu trainer for bootcamp weeks.', ['Everything in Hybrid', 'On-campus trainer for bootcamp weeks'], 100],
    ['university', 'addon', 'interview', 'Interview Sprint', 'Two weeks of technical + HR interview prep for students who clear Round 1.', ['Technical + HR prep', '1 live mock interview per student', 'Interview readiness score'], 0],
    ['individual', 'plan', 'self-paced', 'Self-paced', 'All content, practice and weekly mocks with your readiness score.', ['Full content', 'All mocks', 'Readiness track'], 0],
    ['individual', 'plan', 'plus', 'Plus', 'Self-paced plus live classes and doubt support.', ['Everything in Self-paced', 'Live classes', 'Doubt support'], 0],
    ['individual', 'addon', 'interview', 'Interview Sprint', 'Technical + HR interview prep with live mock interviews.', ['Technical + HR prep', '2 live mock interviews', 'Interview readiness score'], 0],
  ];
  let pos = 0;
  for (const [audience, kind, key, name, blurb, features, minSeats] of plans) {
    await q(
      `INSERT INTO pp_plan (id, programme_id, audience, kind, key, name, blurb, features, price_paise, validity_days, min_seats, volume, public_price, active, position, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,0,$9,'[]',$10,FALSE,$11,$12)`,
      [newId('pl'), id, audience, kind, key, name, blurb, JSON.stringify(features), minSeats, audience === 'individual', pos++, now]
    );
  }

  const lessons = [
    {
      title: 'How this programme works',
      body: `## Welcome\n\nThis programme follows four steps: **Plan, Train, Test, Track**.\n\n1. **Plan.** Your diagnostic test puts you on a track (Power, Core or Foundation). Your daily problem target depends on it.\n2. **Train.** Every week opens new lessons and problem sets. Finish them in order.\n3. **Test.** Every Sunday there is a mock on TiEEdu Exam that works like Round 1: 3 problems, 3 hours, partial scoring.\n4. **Track.** Your readiness score updates after every mock. The Track tab shows what will raise it fastest.\n\n> Register on the official HackWithInfy site when registration opens. Without registering you cannot take Round 1, however well you prepare. Mark it done on your Today tab.`,
    },
    {
      title: 'Round 1 strategy: three problems, three hours',
      body: `## Read all three problems first\n\nSpend the first 10 minutes reading every problem and its constraints. Start with the one you are most sure about, not always the first one.\n\n## Constraints tell you the algorithm\n\n| n up to | What usually fits |\n|---|---|\n| 10–20 | Brute force, bitmasks |\n| 1,000–5,000 | O(n²) |\n| 100,000–1,000,000 | O(n log n) or O(n) |\n\n## Partial scores are real points\n\nIf the full solution is not coming, write a correct brute force for the small test cases. Points for partial solutions add up.\n\n## Common mistakes\n\n- Integer overflow: use 64-bit integers (\`long long\` in C++, \`long\` in Java).\n- Forgetting the modulo on every step.\n- Slow input reading on large inputs.`,
    },
  ];
  pos = 0;
  for (const l of lessons) {
    const iid = newId('it');
    await q(`INSERT INTO pp_item (id, kind, title, body_md, minutes, created_at, updated_at) VALUES ($1,'lesson',$2,$3,8,$4,$4)`, [iid, l.title, l.body, now]);
    await q(`INSERT INTO pp_syllabus (programme_id, item_id, week, tier, role, position, addon) VALUES ($1,$2,0,'*','*',$3,'')`, [id, iid, pos++]);
  }
  return 1;
}
