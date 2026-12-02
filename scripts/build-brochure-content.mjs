// Builds the content of the Phase 5 brochures (BOOKS_LIBRARY_PLAN.md) as structured blocks
// for the designed flipbooks. Every fact comes from a source that the website itself uses:
//   - the atlas (frontend/src/lib/atlas), the same data as /everything and the TiEEdu Book
//   - the live course catalogue (https://tieedu.in/api/courses), for course subtitles
//   - backend/src/data/aiFirstCourse, the AI.FIRST course as served on /courses/ai-first
//   - backend/src/data/companyProfiles2026.ts, the company pages on /company/<slug>
//   - docs/helpbooks/college-leadership-guide.html, for the college privacy and report rules
// Output: frontend/src/books/generated/brochures/<id>.json
//   node scripts/build-brochure-content.mjs [--from https://tieedu.in]
// Owner rules for public books: no rupee amounts (salary figures are left out too), no GLA
// Fellowship, no dates TiEEdu has not announced. The build refuses ₹ and "fellowship".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadAtlas } from '../docs/booklet/loadAtlas.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const OUT = path.join(root, 'frontend', 'src', 'books', 'generated', 'brochures');
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const base = (arg('--from') || 'https://tieedu.in').replace(/\/$/, '');

// ---- sources -------------------------------------------------------------------------
const { atlas: rawAtlas, publicAtlas } = loadAtlas();
const A = publicAtlas(rawAtlas);
const FEAT = new Map(A.features.map((f) => [f.id, f]));
const feat = (id) => {
  const f = FEAT.get(id);
  if (!f) throw new Error(`feature ${id} is not public in the atlas`);
  return f;
};

/** Transpiles backend data files into a temp folder (keeping their relative paths) and loads one. */
function loadBackend(files, entry) {
  const ts = createRequire(path.join(root, 'frontend', 'package.json'))('typescript');
  const src = path.join(root, 'backend', 'src', 'data');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tieedu-brochure-'));
  for (const rel of files) {
    const text = fs.readFileSync(path.join(src, rel), 'utf8');
    const out = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
    const dest = path.join(dir, rel.replace(/\.ts$/, '.js'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, out.outputText);
  }
  const mod = createRequire(path.join(dir, 'x.js'))(`./${entry}`);
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* temp folder */
  }
  return mod;
}

const aiFiles = ['nineBlocks.ts', ...fs.readdirSync(path.join(root, 'backend', 'src', 'data', 'aiFirstCourse')).map((f) => `aiFirstCourse/${f}`)];
const AIF = loadBackend(aiFiles, 'aiFirstCourse/index.js').getAIFirstCourse();
const { PROFILES } = loadBackend(['companyProfiles2026.ts'], 'companyProfiles2026.js');

async function liveCourses() {
  const out = [];
  for (let page = 1; page < 20; page++) {
    const r = await fetch(`${base}/api/courses?page=${page}`, { headers: { 'User-Agent': 'tieedu-books' } });
    if (!r.ok) throw new Error(`${base}/api/courses?page=${page}: HTTP ${r.status}`);
    const j = await r.json();
    out.push(...(j.courses || []));
    if (!j.has_more) return out;
  }
  throw new Error('too many pages');
}
const LIVE = new Map((await liveCourses()).map((c) => [c.slug, c]));

// ---- block helpers -------------------------------------------------------------------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const p = (html, cls) => ({ t: 'p', html, ...(cls ? { cls } : {}) });
const h3 = (html) => ({ t: 'h3', html });
const h4 = (html) => ({ t: 'h4', html });
const ul = (items) => ({ t: 'ul', items });
const steps = (items) => ({ t: 'ol', steps: true, items });
const table = (head, rows) => ({ t: 'table', head, rows });
const tip = (label, html) => ({ t: 'tip', label, html });
const note = (label, html) => ({ t: 'note', label, html });
const card = (blocks, hi) => ({ t: 'card', ...(hi ? { hi: true } : {}), blocks });
const two = (a, b) => ({ t: 'two', cols: [{ card: true, blocks: a }, { card: true, blocks: b }] });
const path_ = (href) => `<code class="tb-path">tieedu.in${href === '/' ? '' : esc(href)}</code>`;
const bold = (s) => `<b>${esc(s)}</b>`;
const featLine = (id) => {
  const f = feat(id);
  return `${bold(f.name)}: ${esc(f.what)} ${path_(f.href)}`;
};
const howTo = (id) => steps(feat(id).steps.map(esc));

// ---- 1. TiEEdu for Colleges ----------------------------------------------------------
function colleges() {
  const aud = A.audiences.find((a) => a.id === 'college');
  const tpo = feat('tpo');
  const ct = feat('campus-track');
  const pulse = feat('project-pulse');
  return {
    id: 'tieedu-for-colleges',
    title: 'TiEEdu for Colleges',
    who: 'For Vice-Chancellors, Directors, Deans, Principals, T&P Heads and Heads of Department',
    note: 'Facts in this brochure match the TPO Portal Handbook, the College Leadership Guide and the live site.',
    audience: 'college',
    chapters: [
      {
        title: 'What TiEEdu does for your college',
        blocks: [
          p(esc(aud.promise), 'lead'),
          p('TiEEdu prepares students for campus placements company by company: the real rounds, the questions asked, and skill tests in the actual pattern. Your placement cell gets one screen to see who is ready and who needs help.'),
          two(
            [h4('For your students'), ul(['Round-by-round preparation for each company, with readiness scores.', 'Daily practice, mock drives, mock interviews and an English confidence coach.', 'Courses for every branch, most of them free, each ending in a verifiable certificate.', 'Their college’s placement history and advice from seniors.'])],
            [h4('For your placement cell'), ul(['Batch readiness across target companies, in one screen.', 'Targeted nudges to students who need them, approved by the T&amp;P Head.', 'Placement history, year-on-year results and a report for management and NAAC.', 'Training batches, attendance and marks in Campus Track.'])]
          ),
        ],
      },
      {
        title: 'The 3T method for a whole batch',
        blocks: [
          p('Everything on TiEEdu follows one method: <b>Plan, Train, Test, Track</b>. For a college it means the same path for every student, and one place to see where each student stands.'),
          table(
            ['Stage', 'What it means', 'What your students use'],
            ['plan', 'train', 'test', 'track'].map((c) => {
              const cat = A.categories.find((x) => x.id === c);
              const list = A.features.filter((f) => f.category === c && f.for.includes('student') && f.status !== 'thin').slice(0, 5).map((f) => esc(f.name));
              return [bold(cat.label), esc(cat.line), list.join(', ')];
            })
          ),
          note('Where it starts', 'A student’s readiness for a company is built from their skill tests on that company’s interview rounds. The placement cell sees the same number the student sees.'),
        ],
      },
      {
        title: 'The TPO portal',
        blocks: [
          p(esc(tpo.what), 'lead'),
          p(`${esc(tpo.detail)} Sign in at ${path_('/tpo/login')}.`),
          h3('Who sees what'),
          table(
            ['Role', 'Can see', 'Cannot'],
            [
              ['T&amp;P Head and Officers', 'Batch readiness with names, campus drives, alerts, nudges and reports.', 'See students’ answers or attempt-level scores.'],
              ['Management (VC, Dean, Director)', 'The Dashboard, batch readiness by roll number, and the management / NAAC report.', 'See contact details, change anything, or message students.'],
              ['Head of Department', 'The Dashboard and batch readiness by roll number.', 'Change anything or message students.'],
            ]
          ),
          p('Access for management and HoDs is read-only by design: decisions stay with your placement cell, and nothing you open changes what students see.', 'small'),
          h3('Reading readiness'),
          table(
            ['Group', 'Meaning', 'What it usually calls for'],
            [
              ['Ready', 'Average readiness 70% or more', 'Mock drives and interview practice.'],
              ['In progress', '50–70%, practising', 'Keep the routine going; target weak rounds.'],
              ['At risk', 'Below 50%, or no practice for 14 days', 'A nudge from the placement cell; mentoring.'],
              ['Not started', 'No tests or lessons yet', 'Orientation; a first skill test.'],
            ]
          ),
          tip('A blank is not a zero', 'When a student has not tested for a company, their cell is empty. Averages only include real scores.'),
        ],
      },
      {
        title: 'Reports for management and NAAC',
        blocks: [
          p('In the Reports tab, choose a period (12 months by default) and, if you want, a batch. Preview it on screen and download a PDF.'),
          ul([
            '<b>Students and readiness</b>: how many are on TiEEdu, how many practised in the period, and the four readiness groups.',
            '<b>Readiness by branch.</b>',
            '<b>Practice in the period</b>: skill tests, lessons, practice days and certificates earned.',
            '<b>Placement results by year</b>: students selected per year and company, and the change from the previous year, as recorded by your placement cell.',
          ]),
          note('Using it for NAAC', 'The report is designed as supporting evidence for Criterion 5 (Student Support and Progression). It does not compute NAAC’s own metrics; your IQAC should use it alongside your official placement records.'),
          h3('How results are counted'),
          ul([
            'Placement results come only from what your placement cell records. A company with no number is listed, not counted as zero.',
            'Year-on-year change is shown only between two years that both have recorded numbers, and no percentage is calculated from zero.',
            'Practice counts real activity in the chosen period, for your college’s students only.',
          ]),
        ],
      },
      {
        title: 'Training and coursework tools',
        blocks: [
          h3(esc(ct.name)),
          p(`${esc(ct.what)} ${esc(ct.detail)}`),
          howTo('campus-track'),
          h3(esc(pulse.name)),
          p(esc(pulse.what)),
          howTo('project-pulse'),
          h3('For your students, at no cost'),
          ul(['skill-test', 'interview-course', 'mock-interview', 'english-coach', 'offer-check', 'pro-studio'].map(featLine)),
        ],
      },
      {
        title: 'How students’ privacy is protected',
        blocks: [
          table(
            ['Protection', 'Detail'],
            [
              ['No answers or attempt-level scores', 'The portal shows readiness, counts and last activity, never students’ answers.'],
              ['Names only where needed', 'Only the T&amp;P Head and Officers see names in batch readiness; others see roll numbers.'],
              ['No small-group numbers', 'Groups under 5 (reports, company averages) or 10 (public campus page, students’ Today screen) show no figures.'],
              ['Controlled messaging', 'Nudges need the T&amp;P Head’s approval, are limited to 2 per student a week, and students can turn them off.'],
              ['Student choice', 'Leaderboards, parent updates and recruiter visibility are each opt-in by the student.'],
              ['Audit', 'Role changes, nudge decisions and report downloads are logged.'],
            ]
          ),
          note('Reports carry totals only', 'No names, no roll numbers, no individual results. Any branch with fewer than 5 students is combined into “Other branches”. Every download is recorded in the audit log.'),
          h3('Your college’s public page'),
          p(`Your placement cell can turn on a public page at ${path_('/campus/<your-college>')}, in your college’s colours, for students and parents. It shows aggregates only, and none until at least 10 students have joined. It can be turned off at any time.`),
          h3('Recruiters'),
          p('Recruiters are verified by TiEEdu before they can search. Candidates stay anonymous until they accept a recruiter’s request.'),
        ],
      },
      {
        title: 'How to start',
        blocks: [
          steps(aud.firstSteps.map(esc)),
          p(`See it first: ${path_('/colleges')} has a live demo screen. Plans are shared on request.`),
          card([h4('Talk to TiEEdu'), p(`Email <b>${esc(A.contact.email)}</b> · Phone <b>${esc(A.contact.phone)}</b>`), p(`Read the full TPO Portal Handbook at ${path_('/books/tpo-handbook')}.`, 'small')], true),
        ],
      },
    ],
  };
}

// ---- 2. Company Prep Handbook --------------------------------------------------------
// A few company lines carry pay figures; these are the same lines without the amounts.
const NO_PAY = {
  'infosys-dse-sp': { tagline: 'Infosys’s premium fresher roles: Digital Specialist Engineer and Specialist Programmer' },
  'tech-mahindra': { tagline: 'Clear SuperCoder to move up to the higher offer', higher: 'Clearing SuperCoder lifts you to the higher offer' },
  'virtusa-coder': { tagline: 'The Power Coding round decides Coder or Power Coder' },
};
const ROUND_KIND = { mcq: 'Online test', coding: 'Coding', audio: 'Spoken', live_interview: 'Interview' };
function companyChapter(raw) {
  const c = { ...raw, ...(NO_PAY[raw.slug] || {}) };
  const blocks = [p(esc(c.tagline), 'lead')];
  const facts = [
    ['Programme', esc(c.program_type)],
    ['Roles', esc(c.roles.map((r) => r[0]).join(', '))],
    ['Degrees', esc(c.elig.degrees)],
    ['Batches', esc(c.elig.batches)],
    ['Academic cut-off', esc(c.elig.cutoff)],
    ['Backlogs', esc(c.elig.backlogs)],
    ['Education gap', esc(c.elig.gap)],
    ['When it usually opens', esc(c.window)],
    ['Training', esc(c.training)],
    ['Service agreement', /₹/.test(c.bond) ? 'A service agreement with a penalty is reported. Read the offer letter, and see the company page.' : esc(c.bond)],
  ].filter(([, v]) => v);
  blocks.push(table(['At a glance', ''], facts.map(([k, v]) => [bold(k), v])));
  blocks.push(h3('The rounds'));
  blocks.push(
    steps(
      c.rounds.map(([title, , kind, q, min, elim, topics]) => {
        const meta = [ROUND_KIND[kind] || kind, q ? `${q} ${kind === 'coding' ? 'problems' : 'questions'}` : '', min ? `${min} minutes` : '', elim ? 'elimination round' : ''].filter(Boolean).join(' · ');
        return `<b>${esc(title)}</b> <i>${esc(meta)}</i>${topics?.length ? `<br/>${esc(topics.join(', '))}` : ''}`;
      })
    )
  );
  if (c.oa_pattern?.length) {
    blocks.push(h3('Online test pattern'));
    blocks.push(table(['Section', 'Questions', 'Minutes', 'Difficulty'], c.oa_pattern.map(([s, q, m, d]) => [esc(s), esc(q), String(m), esc(d)])));
  }
  if (c.syllabus?.length) {
    blocks.push(h3('Syllabus'));
    for (const [s, topics] of c.syllabus) blocks.push(card([h4(esc(s)), ul(topics.map(esc))]));
  }
  if (c.higher) blocks.push(tip('Getting the higher role', esc(c.higher)));
  const checked = c.confidence !== 'low';
  blocks.push(note(checked ? 'Checked' : 'Being verified', `${esc(c.note)} The live page has the latest: ${path_(`/company/${c.slug}`)}`));
  return { title: c.name.replace(/\s*\(.*\)$/, ''), blocks };
}
function companies() {
  const order = A.companies.map((c) => c.slug);
  const list = [...PROFILES].sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
  const missing = list.filter((c) => !order.includes(c.slug));
  if (missing.length) throw new Error(`company profiles not in the atlas: ${missing.map((c) => c.slug).join(', ')}`);
  const depth = new Map(A.companies.map((c) => [c.slug, c]));
  return {
    id: 'company-prep-handbook',
    title: 'Company Prep Handbook',
    who: 'For students and freshers preparing for campus and off-campus hiring',
    note: 'Company facts come from the TiEEdu company pages. Pay figures are left out: they change by drive, so check the live page and the offer letter.',
    chapters: [
      {
        title: 'How to use this handbook',
        blocks: [
          p(`Know every round before you walk into it. This handbook covers the ${list.length} hiring programmes TiEEdu tracks: who can apply, each round in order, the online test pattern and syllabus where it is known, and how to reach the higher role.`, 'lead'),
          note('Checked or being verified', 'Every company is marked. <b>Checked</b> means the pattern was confirmed against recent notices and candidate reports. <b>Being verified</b> means part of it still comes from a single source. Companies change their process from drive to drive, so read the live page before your test.'),
          h3('How TiEEdu helps you prepare'),
          ul(['companies', 'practice', 'calendar', 'mock-drive', 'drive-day', 'guarantee'].map(featLine)),
          h3('A plan, year by year'),
          table(['When', 'Goal', 'Do this'], A.journey.map((j) => [bold(j.label), esc(j.goal), esc(j.doThis.join('; '))])),
        ],
      },
      {
        title: 'The companies at a glance',
        blocks: [
          table(
            ['Programme', 'Rounds', 'On TiEEdu', 'Status'],
            list.map((c) => [esc(c.name.replace(/\s*\(.*\)$/, '')), String(c.rounds.length), depth.get(c.slug).depth === 'full' ? 'Full prep hub' : 'Detailed guide', c.confidence === 'low' ? 'Being verified' : 'Checked'])
          ),
          p(`Full prep hubs add prep modules and tests in the real pattern. Every company page is at ${path_('/company/<name>')}; the list is at ${path_('/companies')}.`, 'small'),
        ],
      },
      ...list.map(companyChapter),
      {
        title: 'On the day, and after',
        blocks: [
          h3('On test day'),
          p(esc(feat('drive-day').what)),
          howTo('drive-day'),
          h3('If you get a no'),
          p(esc(feat('debrief').what)),
          howTo('debrief'),
          h3('Stay safe from fake offers'),
          p(`${esc(feat('offer-check').what)} ${path_('/offer-check')}`),
          tip('A real company never asks for money', 'No genuine employer asks you to pay a fee, send money by UPI, or buy a laptop to get an offer. If a message does, stop and check it.'),
        ],
      },
    ],
  };
}

// ---- 3. Course Catalogue -------------------------------------------------------------
const BRANCH = [
  ['year1', 'First year'],
  ['cse', 'Computer Science (CSE)'],
  ['ece', 'Electronics (ECE)'],
  ['eee', 'Electrical (EEE)'],
  ['mech', 'Mechanical'],
  ['civil', 'Civil'],
  ['ai-ds', 'AI and Data Science'],
  ['career', 'Career skills, for every branch'],
];
const TIER = { foundation: 'Foundation', professional: 'Professional', premium: 'Premium' };
const LEVEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
function catalogue() {
  const courses = A.courses;
  const free = courses.filter((c) => c.priceInr == null);
  const tracks = feat('tracks');
  const chapters = [
    {
      title: 'How courses work',
      blocks: [
        p(`TiEEdu has ${courses.length} courses today, and ${free.length} of them are free. Every course ends in a certificate with a serial anyone can check.`, 'lead'),
        p(esc(feat('courses').detail)),
        table(
          ['Certificate tier', 'Courses'],
          ['foundation', 'professional', 'premium'].map((t) => [bold(TIER[t]), String(courses.filter((c) => c.certificate === t).length)])
        ),
        h3('Start where you are'),
        p(`${esc(feat('readiness').what)} Courses with a readiness test let you skip what you already know.`),
        howTo('courses'),
        note('Prices', `Most courses are free. A few are paid; the price is shown on the course page before you enrol at ${path_('/courses')}.`),
      ],
    },
    {
      title: 'Career tracks',
      blocks: [p(esc(tracks.what), 'lead'), p(esc(tracks.detail)), howTo('tracks')],
    },
  ];
  for (const [id, label] of BRANCH) {
    const list = courses.filter((c) => c.branch === id).sort((a, b) => Number(a.priceInr != null) - Number(b.priceInr != null) || a.title.localeCompare(b.title));
    if (!list.length) continue;
    chapters.push({
      title: label,
      blocks: list.map((c) => {
        const live = LIVE.get(c.slug);
        const sub = live?.subtitle && !/₹/.test(live.subtitle) ? live.subtitle : '';
        return card([
          h4(`${esc(c.title)}${c.priceInr == null ? ' <span class="tb-chip tb-free">Free</span>' : ''}`),
          ...(sub ? [p(esc(sub))] : []),
          p(`${LEVEL[c.level]} · about ${c.hours} hour${c.hours === 1 ? '' : 's'} · ${TIER[c.certificate]} certificate · ${path_(`/courses/${c.slug}`)}`, 'small'),
        ]);
      }),
    });
  }
  chapters.push({
    title: 'Prove what you learned',
    blocks: [ul(['certificates', 'verify', 'skill-test', 'skill-passport', 'talent'].map(featLine))],
  });
  return {
    id: 'course-catalogue',
    title: 'Course Catalogue',
    who: 'For students of every branch, and freshers',
    note: `The course list is read from the live catalogue (${courses.length} courses). Prices are not printed; see each course page.`,
    chapters,
  };
}

// ---- 4. AI.FIRST ---------------------------------------------------------------------
function aiFirst() {
  const c = AIF;
  const fw = c.framework;
  const lessons = c.modules.reduce((n, m) => n + m.lessons.length, 0);
  const atlasHours = A.courses.find((x) => x.slug === 'ai-first').hours;
  const rd = c.readiness;
  const pillarOf = (mid) => fw.pillars.find((pl) => pl.module_ids.includes(mid));
  return {
    id: 'ai-first',
    title: 'AI.FIRST',
    who: 'For students of every branch, freshers and professionals',
    note: 'Everything in this guide is drawn from the AI.FIRST course itself, as served on tieedu.in/courses/ai-first.',
    chapters: [
      {
        title: 'Why AI.FIRST',
        blocks: [
          p(esc(c.subtitle), 'lead'),
          p(`AI.FIRST is TiEEdu’s flagship AI course: ${c.modules.length} modules, ${lessons} lessons, about ${atlasHours} hours, and a premium certificate you earn by passing an exam and defending a capstone.`),
          h3('Who it is for'),
          ul(c.audience.map(esc)),
          h3('What you need'),
          ul(c.prerequisites.map(esc)),
        ],
      },
      {
        title: fw.title,
        blocks: [
          p(esc(fw.intro), 'lead'),
          table(
            ['Pillar', 'Modules'],
            fw.pillars.map((pl) => [`<b>${esc(pl.letter)} · ${esc(pl.name)}</b><br/>${esc(pl.tagline)}`, esc(pl.module_ids.map((id) => c.modules.find((m) => m.id === id).title.replace(/^Module (\d+) — /, '$1 ')).join(' · '))])
          ),
          h3('Every module: learn, do, prove, defend'),
          steps(fw.steps.map((s) => `<b>${esc(s.title)}</b> ${esc(s.text)}`)),
          h3('Principles'),
          ul(fw.principles.map((s) => `<b>${esc(s.title)}.</b> ${esc(s.text)}`)),
        ],
      },
      {
        title: 'The twelve modules',
        blocks: [
          p('Every lesson follows the same nine-step shape: objective, a real-world hook, the concept, a diagram, a worked example, a practice task, common mistakes, an interview angle and a summary. Each ends with a graded quiz.', 'small'),
          ...c.modules.map((m) => {
            const pl = pillarOf(m.id);
            return card([
              h4(`${esc(m.title)} <span class="tb-chip">${esc(pl.letter)} · ${esc(pl.name)}</span>`),
              p(esc(m.summary.replace(/^[A-Z] · [A-Za-z]+\.\s*/, ''))),
              ul(m.lessons.map((l) => `${esc(l.title)} <i>· ${l.duration_minutes} min</i>`)),
            ]);
          }),
        ],
      },
      {
        title: 'The readiness test: study only what you need',
        blocks: [
          p(`Before you enrol, you can sit a ${rd.duration_minutes}-minute secure test: fullscreen, timed, with copy and paste blocked. It has ${rd.per_module} questions from each of Modules 1 to ${c.modules.length - rd.untestable_module_ids.length}.`, 'lead'),
          ul([
            'Answer every question of a module correctly and that module is <b>tested out</b>: its lessons are marked complete and you do not have to study them.',
            `Test out ${Math.min(...rd.offer_tiers.map((t) => t.min_tested_out))} or more modules and a shorter personalised path opens at a lower price, shown on the course page.`,
            `Module ${c.modules.length} cannot be tested out: it is where you build and defend your capstone.`,
            `You can take the test up to ${rd.max_attempts} times, ${rd.retake_cooldown_hours} hours apart.`,
            `Score below ${rd.foundation_below_percent}% and TiEEdu suggests starting with the gentler <b>AI Literacy for Everyone</b> course first.`,
          ]),
        ],
      },
      {
        title: 'Three pathways, twelve proofs of work',
        blocks: [
          p('Each module ends with a proof of work in three versions. Pick the pathway that fits you; together the twelve proofs become your portfolio.', 'lead'),
          table(
            ['Pathway', 'What you make'],
            [
              ['<b>Explorer</b>', 'No code. Practical toolkits, checklists and verified research for real people.'],
              ['<b>Builder</b>', 'Writes and ships code: evaluated apps, workflows and agents.'],
              ['<b>Leader</b>', 'The memo, policy or plan a team would actually use.'],
            ]
          ),
        ],
      },
      {
        title: 'The exam, the capstone and your credential',
        blocks: [
          table(
            ['Final exam', ''],
            [
              ['Questions', `${c.exam.question_count}, drawn from a bank of ${c.exam.bank.length}`],
              ['Time', `${c.exam.duration_minutes} minutes`],
              ['Pass mark', `${c.exam.passing_percent}%`],
              ['Distinction', `${c.exam.distinction_percent}% or more on your first attempt`],
              ['Retake', `After ${c.exam.retake_cooldown_hours} hours`],
            ]
          ),
          h3(esc(c.project.title)),
          p(esc(c.project.brief)),
          p(esc(c.project.submission_hint), 'small'),
          h3('Three credentials'),
          ul([
            '<b>AI.FIRST Certified</b>: pass the final exam and submit the defended capstone.',
            `<b>AI.FIRST Certified with Distinction</b>: ${c.exam.distinction_percent}% or more on your first exam attempt.`,
            '<b>Verified proof-of-work portfolio</b>: the capstone link and the twelve proofs your certificate stands on.',
          ]),
          p(`Anyone can check a TiEEdu certificate at ${path_('/verify')}.`, 'small'),
        ],
      },
      {
        title: 'What you will be able to do',
        blocks: [
          ul(c.outcomes.map(esc)),
          h3('Interview questions it prepares you for'),
          ul(c.exam_prep.important_questions.map(esc)),
          h3('Made for India'),
          p('Worked examples use Indian colleges, placement cells, UPI, the DPDP Act, RBI and the cybercrime helpline 1930. Fast-moving facts such as model names, prices and regulation dates are dated and hedged, and you are taught to re-check them.'),
        ],
      },
      {
        title: 'How to start',
        blocks: [howTo('ai-first'), p(`Open the course at ${path_('/courses/ai-first')}. The price is shown on the course page.`)],
      },
    ],
  };
}

// ---- 5. Agent Lab for Parents --------------------------------------------------------
function parentsLab() {
  const lab = feat('agent-lab');
  return {
    id: 'agent-lab-for-parents',
    title: 'Agent Lab for Parents',
    who: 'For parents and guardians of children in Class 3 to 12',
    note: 'The Agent Lab is free to use. Facts in this guide match the Agent Lab for Schools book and the live Lab.',
    chapters: [
      {
        title: 'What your child does in the Agent Lab',
        blocks: [
          p(esc(lab.what), 'lead'),
          p('An AI agent is a helper that decides what to do and then does it. In the Agent Lab, your child snaps blocks together to give an agent its rules, then watches it work in a pretend world they already know: a home, a street, a school library or a canteen. Every world has safety rules the agent must never break.'),
          p('Each block glows as it runs, so your child sees exactly what the agent is “thinking”. Mistakes become funny Glitches to catch, never red error text.'),
          tip('No coding needed', 'Explorers use picture blocks. Older students move on to flowcharts and, later, Python.'),
        ],
      },
      {
        title: 'Five stages that grow with your child',
        blocks: [
          table(
            ['Stage', 'Class', 'After a year, your child can…'],
            [
              ['<b>Explorer</b>', '3 to 5', 'Break a job into ordered steps; use if/else and repeat; spot when to ask a grown-up first; explain a “never” rule and why.'],
              ['<b>Builder</b>', '6 to 8', 'Build agents that remember and use tools; keep personal details private by design; test an agent and fix the bug; work in a squad.'],
              ['<b>Maker</b>', '9 to 10', 'Answer from sources and admit “I don’t know”; defend against hidden instructions and scams; write tests; judge fairness and hand-offs.'],
              ['<b>Creator</b>', '11 to 12 (coming)', 'Design agents that plan and call APIs; move between flowcharts and Python; use real AI safely within limits.'],
              ['<b>Pro</b>', 'College', 'Engineering labs in Pro Studio: build agents, pass hidden tests and export the code.'],
            ]
          ),
        ],
      },
      {
        title: 'The worlds',
        blocks: [
          table(
            ['World', 'Stage', 'What the agent does'],
            [
              ['Tiko’s Home', 'Explorer', 'Feed Bruno, water the plants, keep the door safe, ask a grown-up first.'],
              ['Tiko’s Street', 'Explorer', 'Traffic lights, safe crossings, a lost-and-found and the bus bell.'],
              ['The School Library', 'Builder', 'Find and lend books, never share another student’s phone number.'],
              ['The School Canteen', 'Builder', 'Take orders, handle sold-out items, protect a friend with an allergy.'],
              ['School Help Desk', 'Maker', 'Answer from the handbook with sources; hand urgent cases to a person.'],
              ['School Inbox', 'Maker', 'Sort messages, spot prize scams, raise emergencies to the principal.'],
              ['Scheme Finder', 'Maker', 'Match families to schemes honestly; never ask for Aadhaar.'],
              ['Study Planner', 'Maker', 'Plan exam weeks, hard subjects first, no cramming, rest time.'],
              ['Trip Shopper', 'Maker', 'Plan a class trip within its budget, from trusted sellers, asking before big spends.'],
            ]
          ),
          p('Children also play in the Agent Arcade, where they try to trick agents other learners built into breaking a safety rule. Every trick found becomes a private “fix me” note for the maker.'),
        ],
      },
      {
        title: 'Safety, built in',
        blocks: [
          table(
            ['Safeguard', 'What it means for your child'],
            [
              ['No real AI for young children', 'Explorer and Builder agents run on simple, predictable brains.'],
              ['Safety rules in every world', 'Breaking a “never” rule costs stars.'],
              ['No open chat', 'Squads use preset messages and join by code only. Your child cannot talk to strangers.'],
              ['Guardian consent first', 'Nothing a child makes is shared without a guardian’s yes.'],
              ['People review everything', 'Every published agent and mission is checked.'],
              ['Lab names, not real names', 'Safe made-up names; no photos or contact details.'],
              ['Scores checked on our server', 'Stars and certificates are re-run, so they cannot be faked.'],
              ['Built for Indian privacy law', 'Designed around the DPDP Act 2023.'],
            ]
          ),
          note('Never a money game', 'Every reward is earned by building better, safer agents, never by spending money.'),
        ],
      },
      {
        title: 'What you see as a parent',
        blocks: [
          ul([
            '<b>Consent first.</b> Nothing is shared without a guardian’s yes.',
            '<b>A weekly summary</b>, opt-in, and off with one click.',
            '<b>Replay cards</b> of what your child built, saved on the device and shared only if your family chooses.',
            '<b>The Agent Passport</b>: levels, badges, collected cards and the worlds your child has finished.',
          ]),
          p('Children move a robot of their own, My Bot, around a light 3D Agent City. On slow phones it shows a simple map instead.'),
        ],
      },
      {
        title: 'Try it together at home',
        blocks: [
          p(`The Agent Lab is free. Open ${path_('/playground')} on any modern browser, in English or Hindi.`, 'lead'),
          howTo('agent-lab'),
          h3('Then trick an agent together'),
          howTo('agent-arcade'),
          h3('Questions parents ask'),
          table(
            ['Question', 'Answer'],
            [
              ['Does my child need to know coding?', 'No. Explorers use picture blocks; older students move to flowcharts and Python.'],
              ['Can my child talk to strangers?', 'No. There is no open chat; teamwork uses preset messages.'],
              ['Do we need to pay for an AI account?', 'No. Real AI for older students runs through TiEEdu, with limits.'],
              ['Which devices and languages?', 'Any modern browser; English and Hindi today.'],
            ]
          ),
        ],
      },
      {
        title: 'What is coming next',
        blocks: [
          p('The Agent Lab grows every term. These are planned, not yet live:'),
          two(
            [h4('Next'), ul(['A Teacher’s Room for every school', 'Real AI through a safety filter', 'The Creator stage, Class 11–12', 'Explorer and Builder certificates', 'Seasons for the whole school'])],
            [h4('Later'), ul(['School dashboard and reports', 'More Indian languages', 'Voice narration for Class 3', 'An Agent Olympiad', 'Bazaar and Debate modes'])]
          ),
          h3('Bring the Agent Lab to your child’s school'),
          p(`Share the Agent Lab for Schools book with the school: ${path_('/books/agent-lab-for-schools')}. Schools can contact TiEEdu at <b>${esc(A.contact.email)}</b> or <b>${esc(A.contact.phone)}</b> to plan a two-week pilot.`),
        ],
      },
    ],
  };
}

// ---- write ---------------------------------------------------------------------------
fs.mkdirSync(OUT, { recursive: true });
for (const build of [colleges, companies, catalogue, aiFirst, parentsLab]) {
  const doc = build();
  doc.chapters = doc.chapters.map((c, i) => ({ number: i + 1, ...c }));
  const all = JSON.stringify(doc);
  if (/₹/.test(all)) throw new Error(`${doc.id}: a rupee amount is not allowed in a public book (${all.slice(all.indexOf('₹') - 80, all.indexOf('₹') + 20)})`);
  if (/fellowship/i.test(all)) throw new Error(`${doc.id}: the GLA Fellowship is not shown in public books`);
  fs.writeFileSync(path.join(OUT, `${doc.id}.json`), JSON.stringify(doc, null, 1) + '\n');
  const blocks = doc.chapters.reduce((n, c) => n + c.blocks.length, 0);
  console.log(`${doc.id}: ${doc.chapters.length} chapters · ${blocks} blocks`);
}
