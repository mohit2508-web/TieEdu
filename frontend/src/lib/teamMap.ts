/**
 * Who does what at TiEEdu: one map of every team, the portals it works in and
 * the exact role names each portal uses for it.
 *
 * Read-only reference for the admin console ("Teams" tab). The role ids below
 * are copied from the real catalogues so an owner can grant the right one:
 *   - tieedu.in /admin      backend/src/data/db.ts StaffRole + lib/rbac.ts
 *   - exam.tieedu.in        exam/api/src/auth/permissions.ts
 *   - tpo.tieedu.in         backend/src/placement/permissions.ts
 *   - Campus Track (/track) backend/src/middleware/trackAuth.ts
 *   - Fellowship HQ (/hq)   backend/src/fellowship/permissions.ts
 *   - School platform       school-platform/prisma/schema.prisma
 * When a catalogue gains or renames a role, update this file in the same commit.
 */

export type PortalId = 'admin' | 'exam' | 'tpo' | 'prep' | 'track' | 'schools' | 'hq' | 'console';

export interface Portal {
  id: PortalId;
  name: string;
  where: string;
  what: string;
}

export const PORTALS: Portal[] = [
  { id: 'admin', name: 'Admin console', where: 'tieedu.in/admin', what: 'The main website: students, courses, companies, sales, messaging, settings.' },
  { id: 'exam', name: 'TiEEdu Exam', where: 'exam.tieedu.in', what: 'Proctored exams for companies, colleges and contests: question banks, live proctoring, marking, results.' },
  { id: 'tpo', name: 'TPO Placement Cloud', where: 'tpo.tieedu.in', what: 'College placement cell: students, drives, readiness, reports. Network Control (/tpo/network) is TiEEdu’s view of every college.' },
  { id: 'prep', name: 'Campus prep programme', where: 'prep.tieedu.in + tpo.tieedu.in', what: 'Season contracts with colleges (HackWithInfy first): 12-week training, weekly mocks, doubt support, TPO progress view.' },
  { id: 'track', name: 'Campus Track', where: 'tieedu.in/track', what: 'Batches, trainers, attendance and marks for a college’s training programme.' },
  { id: 'schools', name: 'Schools & Agent Lab', where: 'tieedu.in/schools + school platform', what: 'School sales leads, Agent Lab classes, principal / teacher / parent / student sign-ins.' },
  { id: 'hq', name: 'Fellowship HQ', where: 'tieedu.in/hq', what: 'GLA Fellowship programme ops: colleges, sales, assessment items, tracks, mentors, tasks.' },
  { id: 'console', name: 'Investor console', where: 'tieedu.in/console', what: 'Read-only business dashboard for investors.' },
];

export interface RoleRef {
  portal: PortalId;
  /** The exact id to pick when granting access in that portal. */
  id: string;
  label: string;
}

export interface Team {
  id: string;
  name: string;
  /** Team this one reports to (null = top of the tree). */
  reportsTo: string | null;
  summary: string;
  duties: string[];
  roles: RoleRef[];
  /** Admin console tabs this team mostly works in. */
  adminTabs: string[];
  /** true for people on the customer side (college / school / company), not TiEEdu staff. */
  external?: boolean;
}

export const TEAMS: Team[] = [
  {
    id: 'owner',
    name: 'Founder / Owner',
    reportsTo: null,
    summary: 'Final say on everything. Holds super admin in every portal.',
    duties: [
      'Creates staff accounts and grants roles in every portal',
      'Approves prices, offers, deals and anything public',
      'Runs Network Control (all colleges) and the exam super admin console',
      'Danger actions: deletes, data exports, key rotation',
    ],
    roles: [
      { portal: 'admin', id: 'super_admin', label: 'Super admin' },
      { portal: 'exam', id: 'super_admin', label: 'Exam Super Admin' },
      { portal: 'tpo', id: 'super_admin', label: 'Platform super admin' },
      { portal: 'track', id: 'super', label: 'Super' },
      { portal: 'hq', id: 'hq_owner', label: 'HQ owner' },
      { portal: 'schools', id: 'SUPER_ADMIN', label: 'Platform super admin' },
    ],
    adminTabs: ['Dashboard', 'Users & access', 'Site settings', 'College access (TPO)'],
  },
  {
    id: 'ops',
    name: 'Operations',
    reportsTo: 'owner',
    summary: 'Keeps every portal running day to day.',
    duties: [
      'Runs the admin console on the owner’s behalf (everything except danger actions)',
      'Plans exam days: schedules, centres, staff on duty',
      'Watches site errors, launch checklists and server health',
      'Onboards new organisations to the exam portal (KYC)',
    ],
    roles: [
      { portal: 'admin', id: 'admin', label: 'Admin' },
      { portal: 'exam', id: 'ops_manager', label: 'Exam Ops Manager' },
      { portal: 'exam', id: 'onboarding', label: 'Org Onboarding / KYC' },
      { portal: 'schools', id: 'OPS', label: 'Ops' },
    ],
    adminTabs: ['Dashboard', 'Analytics', 'Site errors', 'Experiments', 'Events'],
  },
  {
    id: 'sales',
    name: 'Sales & Partnerships',
    reportsTo: 'owner',
    summary: 'Brings in colleges, schools and companies, and signs the deals.',
    duties: [
      'Follows up school leads (principal, director, teacher, parent enquiries)',
      'Sells TPO Placement Cloud and the campus prep season to colleges',
      'Gives a college TPO access once the deal is signed',
      'Brings companies and contest hosts to the exam portal',
      'Fellowship sales and partner colleges',
    ],
    roles: [
      { portal: 'hq', id: 'sales_manager', label: 'Sales manager' },
      { portal: 'hq', id: 'sales_exec', label: 'Sales executive' },
      { portal: 'hq', id: 'partnerships_manager', label: 'Partnerships manager' },
      { portal: 'hq', id: 'college_advisor', label: 'College Advisor' },
    ],
    adminTabs: ['School leads', 'College access (TPO)', 'Coupons & pricing', 'Recruiters'],
  },
  {
    id: 'finance',
    name: 'Finance',
    reportsTo: 'owner',
    summary: 'Money in and out: orders, payments, invoices, refunds.',
    duties: [
      'Verifies manual payments and checks orders',
      'Manages coupons and pricing (with owner approval)',
      'Exam portal billing and Fellowship finance',
      'Guarantee claims payout check',
    ],
    roles: [
      { portal: 'admin', id: 'finance', label: 'Finance' },
      { portal: 'exam', id: 'finance', label: 'Finance' },
      { portal: 'hq', id: 'finance', label: 'Finance' },
    ],
    adminTabs: ['Orders', 'Payment verify', 'Coupons & pricing', 'Guarantee claims', 'Diwali sale'],
  },
  {
    id: 'content',
    name: 'Content',
    reportsTo: 'owner',
    summary: 'Writes and publishes everything students read, watch and practise.',
    duties: [
      'Company pages, 3T packs, courses, course library, PDFs',
      'Drops (reels), events, books and guides',
      'Coding practice problems and skill tests',
      'Agent Lab missions and school courses',
    ],
    roles: [
      { portal: 'admin', id: 'content_editor', label: 'Content editor' },
      { portal: 'admin', id: 'instructor', label: 'Instructor (own courses only)' },
      { portal: 'hq', id: 'content_lead', label: 'Content lead' },
      { portal: 'hq', id: 'content_editor', label: 'Content editor' },
      { portal: 'schools', id: 'CONTENT_ADMIN', label: 'Content admin' },
    ],
    adminTabs: ['Companies', 'Company content', 'Pack editor', '3T status', 'Courses', 'Course library', 'Skill tests', 'Coding practice', 'Drops', 'Events'],
  },
  {
    id: 'assessment',
    name: 'Exam & Assessment',
    reportsTo: 'ops',
    summary: 'Builds question banks and runs fair, proctored exams.',
    duties: [
      'Writes and reviews questions (exam portal and Fellowship item bank)',
      'Live proctoring and centre invigilation on exam day',
      'Marks written, file and audio answers',
      'Reviews integrity flags before results go out',
      'Auditor checks everything read-only',
    ],
    roles: [
      { portal: 'exam', id: 'content_lead', label: 'Content Lead' },
      { portal: 'exam', id: 'question_editor', label: 'Question Editor' },
      { portal: 'exam', id: 'proctor_lead', label: 'Proctor Lead' },
      { portal: 'exam', id: 'proctor', label: 'Live Proctor' },
      { portal: 'exam', id: 'invigilator', label: 'Centre Invigilator' },
      { portal: 'exam', id: 'marker', label: 'Marker' },
      { portal: 'exam', id: 'integrity_reviewer', label: 'Integrity Reviewer' },
      { portal: 'exam', id: 'auditor', label: 'Auditor (read-only)' },
      { portal: 'hq', id: 'assessment_lead', label: 'Assessment lead' },
      { portal: 'hq', id: 'item_writer', label: 'Item writer' },
      { portal: 'hq', id: 'item_reviewer', label: 'Item reviewer' },
    ],
    adminTabs: ['Mock drives', 'Candidate reports', 'AIQ India 2026'],
  },
  {
    id: 'training',
    name: 'Training & Delivery',
    reportsTo: 'ops',
    summary: 'Teaches students: campus seasons, live classes, doubts, mentoring.',
    duties: [
      'Runs the 12-week campus prep season (live classes, bootcamp weeks)',
      'Answers the doubt queue within 12 hours',
      'Takes attendance and marks in Campus Track',
      'Train-the-trainer sessions for college faculty',
      'Fellowship tracks, mentors and TAs; Project Pulse reviews',
    ],
    roles: [
      { portal: 'tpo', id: 'master_trainer', label: 'Master Trainer' },
      { portal: 'tpo', id: 'vendor_trainer', label: 'Vendor Trainer' },
      { portal: 'track', id: 'trainer', label: 'Trainer' },
      { portal: 'hq', id: 'track_lead', label: 'Track lead' },
      { portal: 'hq', id: 'mentor', label: 'Mentor' },
      { portal: 'hq', id: 'ta', label: 'Teaching assistant' },
      { portal: 'hq', id: 'fellowship_advisor', label: 'Fellowship Advisor (programme head)' },
    ],
    adminTabs: ['Studio labs', 'Gallery review', 'Agent Store'],
  },
  {
    id: 'support',
    name: 'Support & Community',
    reportsTo: 'ops',
    summary: 'Answers students, parents and colleges; keeps the community safe.',
    duties: [
      'Support inbox, email, app notifications and broadcasts',
      'Blocks or unblocks accounts when needed',
      'Moderates interview reports and offer wall posts',
      'Candidate help on exam day',
    ],
    roles: [
      { portal: 'admin', id: 'support', label: 'Support' },
      { portal: 'admin', id: 'moderator', label: 'Moderator' },
      { portal: 'exam', id: 'support', label: 'Candidate Support' },
      { portal: 'hq', id: 'support_agent', label: 'Support agent' },
    ],
    adminTabs: ['Support inbox', 'Email', 'App notifications', 'Broadcast', 'Message log', 'Candidate reports', 'Offer wall'],
  },
  {
    id: 'data',
    name: 'Data & Growth',
    reportsTo: 'owner',
    summary: 'Reads the numbers and tells the team what is working.',
    duties: [
      'Analytics, device and order reports',
      'Student exports by college for campaigns',
      'Investor console figures',
      'Rewards: TiE Coins and store stock',
    ],
    roles: [
      { portal: 'admin', id: 'analyst', label: 'Analyst' },
      { portal: 'admin', id: 'viewer', label: 'Viewer (read-only)' },
      { portal: 'hq', id: 'viewer', label: 'Viewer (read-only)' },
    ],
    adminTabs: ['Analytics', 'Users & access', 'TiE Coins', 'Rewards & store', 'XP ledger', 'Certificates'],
  },
  {
    id: 'investors',
    name: 'Investors',
    reportsTo: 'owner',
    summary: 'Read-only view of the business. Added by the owner.',
    duties: ['See the investor console only: reach, revenue, growth'],
    roles: [{ portal: 'console', id: 'investor', label: 'Investor (read-only)' }],
    adminTabs: [],
    external: true,
  },
  {
    id: 'college',
    name: 'College side (customer)',
    reportsTo: 'sales',
    summary: 'People at a partner college. They see only their own college.',
    duties: [
      'TPO Head approves student nudges and runs placement',
      'Management sees aggregate reports only (no student names)',
      'HoD and faculty mentors follow their own students',
      'Students practise, take mocks and see their readiness',
    ],
    roles: [
      { portal: 'tpo', id: 'management', label: 'Management (VC / Dean)' },
      { portal: 'tpo', id: 'tpo_head', label: 'Training & Placement Head' },
      { portal: 'tpo', id: 'tpo_officer', label: 'T&P Officer' },
      { portal: 'tpo', id: 'data_officer', label: 'Placement Data Officer' },
      { portal: 'tpo', id: 'hod', label: 'Department HoD' },
      { portal: 'tpo', id: 'faculty_mentor', label: 'Faculty Mentor' },
      { portal: 'tpo', id: 'student', label: 'Student' },
      { portal: 'track', id: 'head', label: 'Head' },
      { portal: 'track', id: 'viewer', label: 'Viewer' },
      { portal: 'track', id: 'student', label: 'Student' },
      { portal: 'prep', id: 'tpo', label: 'College TPO (via tpo.tieedu.in)' },
      { portal: 'prep', id: 'student', label: 'Student' },
    ],
    adminTabs: [],
    external: true,
  },
  {
    id: 'school',
    name: 'School side (customer)',
    reportsTo: 'sales',
    summary: 'People at a partner school using Agent Lab and the school platform.',
    duties: [
      'Principal / school admin manages the school, teachers and plan',
      'Teachers run classes and check work',
      'Parents give consent and follow progress',
      'Students learn and build agents',
    ],
    roles: [
      { portal: 'schools', id: 'SCHOOL_ADMIN', label: 'School admin / principal' },
      { portal: 'schools', id: 'TEACHER', label: 'Teacher' },
      { portal: 'schools', id: 'PARENT', label: 'Parent' },
      { portal: 'schools', id: 'STUDENT', label: 'Student' },
    ],
    adminTabs: [],
    external: true,
  },
  {
    id: 'examorg',
    name: 'Exam organisation side (customer)',
    reportsTo: 'sales',
    summary: 'A company, college or contest host running its own exams on exam.tieedu.in.',
    duties: [
      'Org owner manages its people and plan',
      'Recruiters invite candidates and read results',
      'Authors and reviewers build the org’s own questions',
      'Org proctors watch their own sessions',
    ],
    roles: [
      { portal: 'exam', id: 'org_owner', label: 'Org owner' },
      { portal: 'exam', id: 'recruiter', label: 'Recruiter' },
      { portal: 'exam', id: 'author', label: 'Author' },
      { portal: 'exam', id: 'reviewer', label: 'Reviewer' },
      { portal: 'exam', id: 'org_proctor', label: 'Org proctor' },
      { portal: 'exam', id: 'org_viewer', label: 'Org viewer' },
    ],
    adminTabs: [],
    external: true,
  },
];

export const portalName = (id: PortalId) => PORTALS.find((p) => p.id === id)?.name || id;
