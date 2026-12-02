// Hand-written parts of the TiEEdu Book. Everything feature-level comes from the atlas;
// this file holds the story, the glossary and the team appendix.
// Facts: Phase 0 audit (docs/everything/PHASE0_AUDIT.md) and the about page. No invented numbers.

export const intro = {
  lead:
    'TiEEdu helps engineering students prepare for placements company by company — and gives parents, colleges, teachers, schools and recruiters a clear, honest view of that preparation.',
  problem: [
    'Most students prepare from scattered videos and old PDFs, and only find out what they were missing on the day of the test.',
    'TiEEdu puts the whole route in one place: what each company asks, round by round; courses for the skills behind it; practice in the real pattern; and a clear picture of where you stand at every step.',
    'For schools, the Agent Lab teaches children from Class 3 to 12 to build safe AI agents with blocks, in pretend worlds where every agent has safety rules it must never break.',
  ],
  principles: [
    { title: 'Proof over promises', text: 'Every certificate carries a public serial anyone can verify at tieedu.in/verify. Ratings come only from people who finished.' },
    { title: 'Honest numbers', text: 'Each company figure is marked as checked or still being verified. If we have no data for something, we show nothing rather than a made-up figure.' },
    { title: 'Accurate patterns, backed', text: 'If a round’s pattern was different from what TiEEdu showed, the accuracy guarantee refunds that company’s content (claim within 30 days).' },
    { title: 'Your data is yours', text: 'We never sell it. Optional cookies and marketing stay off until you say yes. Colleges see aggregates; recruiters see anonymous profiles until a student accepts.' },
  ],
  howToRead: [
    'Chapter 3 tells you which chapters are written for you.',
    'Every feature has the same layout: what it is, who it is for, how to start in three steps, and where to find it.',
    'Scan any QR code with your phone camera to open that page on tieedu.in.',
    'Tags show whether a feature is free for everyone and whether you need a free account or an institution sign-in.',
  ],
};

export const method = {
  lead:
    'Every TiEEdu feature sits on one route. Plan your target, train the skills, test yourself under real conditions, and track what to fix — then prove what you can do.',
  stages: {
    plan: 'Know the companies you are aiming for, their test dates and what to do first.',
    train: 'Learn the skills and each company’s exact pattern, round by round.',
    test: 'Practise in the real format and timing — daily, by topic, and as full mock drives.',
    track: 'See progress, learn from each attempt, and keep the habit going.',
  },
};

export const glossary = [
  ['3T', 'Plan · Train · Test · Track — the route every TiEEdu feature sits on.'],
  ['Prep hub', 'A company page with the full pattern, guides, prep modules and tests for that company.'],
  ['Company guide', 'A company page with CTC, rounds, eligibility and the hiring process, without prep modules yet.'],
  ['Module', 'One paid unit of company prep, such as technical or HR interview questions with model answers.'],
  ['Pack', 'All of a company’s modules together, at a lower price than buying them one by one.'],
  ['Readiness test', 'A short test before a course that lets you skip the parts you already know.'],
  ['Mock drive', 'A simulated placement drive: apply, take the assessment, sit the interview, see the result.'],
  ['Skill test', 'A free timed test on one skill that gives a score by topic and a verifiable certificate.'],
  ['Skill passport', 'One shareable page with all of a student’s verified skills.'],
  ['Serial', 'The unique code on every certificate, checked at tieedu.in/verify.'],
  ['Streak', 'The number of days in a row a student has learned or practised.'],
  ['TiE Coins', 'Points earned by practising, spent in the TiEEdu store.'],
  ['TPO', 'Training and Placement Officer — the college placement cell.'],
  ['Nudge', 'A message from the placement cell to students, sent only after the TPO Head approves it.'],
  ['Campus Track', 'The tracker a college uses to run its own training programme: batches, trainers, attendance, marks.'],
  ['Project Pulse', 'The coding-lab tool that shows teachers who really finished a task.'],
  ['AIQ India', 'TiEEdu’s free national AI quiz, held on Sunday 20 December 2026.'],
  ['Agent Lab', 'Where children and students build AI agents with blocks and run them in safe pretend worlds, from Class 3 to college.'],
  ['Agent Arcade', 'A game in the Agent Lab where learners try to trick each other’s agents into breaking a safety rule, so the maker can fix it.'],
];

// ---------------------------------------------------------------------------
// Team edition only.
// ---------------------------------------------------------------------------

/** Admin panel tabs, from docs/TieEdu_Sitemap_Complete.xlsx (4 Nov 2026). */
export const adminTabs = [
  ['Home', 'Dashboard', 'Today’s numbers and what needs attention'],
  ['Home', 'Analytics', 'Traffic, signups, conversions'],
  ['Students', 'Users & access', 'Student accounts and roles'],
  ['Students', 'Certificates', 'Issued certificates'],
  ['Students', 'XP ledger', 'XP points history'],
  ['Students', 'Guarantee claims', 'Accuracy guarantee claims'],
  ['Sales', 'Orders', 'All orders'],
  ['Sales', 'Payment verify', 'Manual payment verification'],
  ['Sales', 'Coupons & pricing', 'Coupons and course prices'],
  ['Content', 'Companies', 'Company hub manager'],
  ['Content', '3T status', 'Plan · Train · Test · Track status per company'],
  ['Content', 'Company content', 'Company page content'],
  ['Content', 'Pack editor', 'Prep pack editor'],
  ['Content', 'Courses', 'Course builder'],
  ['Content', 'Skill tests', 'Skill test question banks'],
  ['Content', 'Feed (Drops)', 'Feed posts'],
  ['Practice', 'Mock drives', 'Mock drive setup'],
  ['Practice', 'Candidate reports', 'Candidate reports'],
  ['Practice', 'Offer wall', 'Offer wall moderation'],
  ['Practice', 'Recruiters', 'Recruiter verification'],
  ['Messaging', 'Support inbox', 'Support tickets'],
  ['Messaging', 'Email', 'Email campaigns'],
  ['Messaging', 'App notifications', 'Push notifications'],
  ['Messaging', 'Broadcast', 'Broadcast messages'],
  ['Messaging', 'Message log', 'Sent message history'],
  ['Settings', 'Site settings', 'Site-wide settings'],
  ['Settings', 'Experiments', 'A/B experiments'],
];

/** Admin areas added after that sheet (from the API mounts in backend/src/server.ts). */
export const adminAdded = [
  'Store and TiE Coins',
  'Practice (DSA sheet, company sets, tests)',
  'Festival sales',
  'Placement drives and college requests',
  'Devices and client error log',
];

/** Fellowship HQ (/hq) — built on branch feat/fellowship-hq, not deployed on 24 Nov 2026. */
export const hqModules = [
  ['Approvals', 'Items waiting for a decision'],
  ['Audit log', 'Who changed what, and when'],
  ['Question bank', 'Questions and test blueprints'],
  ['Claims', 'Fellowship claims to review'],
  ['Colleges', 'Partner colleges, check-in screen'],
  ['Employers', 'Hiring partners and Demo Day'],
  ['Finance', 'Fees, payments and payouts'],
  ['People', 'Fellows and staff'],
  ['Sales', 'College CRM, proposals, MoU, sequences'],
  ['Support', 'Support desk'],
  ['Tasks', 'Team task list'],
  ['Team', 'Roles and access'],
];
