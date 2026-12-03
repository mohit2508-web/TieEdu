/**
 * Words and numbers for /schools (SCHOOLS_LANDING_PAGE_PLAN.md). Counts come
 * from the Agent Lab code, never typed by hand. No prices, no launch dates,
 * no school names or quotes until they are real (owner's rules, plan §8).
 */

import { BADGES, BANDS, FREE_WORLDS, MISSIONS, UNITS } from '@/lib/agentkit';

export const SCHOOLS_CONTACT = {
  email: 'contact@tieedu.in',
  phone: '+91 90272 32332',
  tel: 'tel:+919027232332',
  whatsapp: 'https://wa.me/919027232332?text=' + encodeURIComponent('Hello TiEEdu, I would like a demo of the AI Lab for our school.'),
};

export const SCHOOL_STATS = [
  { n: MISSIONS.length, label: 'missions' },
  { n: FREE_WORLDS.length, label: 'worlds' },
  { n: UNITS.length, label: 'ready lesson units' },
  { n: BADGES.length, label: 'badges' },
];

/** What each band builds; band names and classes come from the kit. */
const BAND_TEXT: Record<string, { builds: string; skills: string }> = {
  explorer: { builds: 'Helpers that keep a pretend home safe, open the door only for family and ask a grown-up first.', skills: 'Sequences, if-then, safety rules' },
  builder: { builds: 'Agents for the city, the school and the canteen: rules, memory, teams of agents that hand work over.', skills: 'Logic, memory, teamwork, testing' },
  maker: { builds: 'A school help desk, an inbox sorter, a study planner, a trip shopper with a budget — with tests and privacy.', skills: 'Grounding, privacy, human in the loop' },
  creator: { builds: 'From flow diagrams to real code. Students design missions for others and publish their best agents.', skills: 'Design, code, evaluation' },
  pro: { builds: 'Real AI agents for real problems, tested on hidden questions — the road to college and careers.', skills: 'Real AI, tools, quality checks' },
};
export const LADDER = BANDS.map((b) => ({ ...b, ...(BAND_TEXT[b.id] || { builds: '', skills: '' }) }));

export type Status = 'live' | 'coming';
export interface Offer {
  title: string;
  text: string;
  status: Status;
}

/** Everything a partner school gets. "coming" = being built; never shown as live. */
export const EVERYTHING: { group: string; items: Offer[] }[] = [
  {
    group: 'For students',
    items: [
      { title: 'Agent Lab, Class 3–12', text: 'Build AI helpers with blocks, then flow diagrams, then real code.', status: 'live' },
      { title: 'Agent Arcade', text: 'Trick an agent to find its weak spot — and learn AI safety by doing.', status: 'live' },
      { title: 'Weekly Arena and Agent Jam', text: 'House-vs-house contests scored on secret test days.', status: 'live' },
      { title: 'Signed certificates', text: 'QR-verified certificates anyone can check on tieedu.in.', status: 'live' },
      { title: 'Python practice in the browser', text: 'Class 11–12 practicals with nothing to install.', status: 'live' },
      { title: 'English Coach', text: 'Daily spoken-English practice.', status: 'live' },
    ],
  },
  {
    group: 'For teachers',
    items: [
      { title: 'Class in two minutes', text: 'Add students by first name and print picture login cards.', status: 'live' },
      { title: 'Live class view', text: 'See every child’s stars and who is stuck, while the period runs.', status: 'live' },
      { title: 'Lesson plans, slides, printables', text: 'For every mission — ready for the smart board.', status: 'live' },
      { title: 'AI Teacher Assistant', text: 'Question papers, worksheets, lesson plans and report-card remarks.', status: 'coming' },
    ],
  },
  {
    group: 'For the school',
    items: [
      { title: 'Your own school website', text: 'A premium site with admissions form and a live AI Lab wall.', status: 'coming' },
      { title: 'Admission leads list', text: 'Every enquiry in one place, with where it came from.', status: 'coming' },
      { title: 'Principal dashboard', text: 'Whole-school view and a monthly PDF report for management.', status: 'coming' },
      { title: 'Social media posts', text: 'Weekly ready posts from real student work, with your logo.', status: 'coming' },
      { title: 'Reception screen', text: 'A live “AI Lab” display for visiting parents.', status: 'coming' },
      { title: 'Free AI workshop kit', text: 'Invite children of your area to your campus.', status: 'coming' },
    ],
  },
  {
    group: 'For parents',
    items: [
      { title: 'Consent first', text: 'Nothing is shared or shown publicly without a parent’s yes.', status: 'live' },
      { title: 'Sunday progress email', text: 'What their child built this week (parents opt in).', status: 'live' },
      { title: 'Replay cards', text: 'A 10-second video of the child’s agent saving the day.', status: 'live' },
    ],
  },
];

export const ADMISSION_FLOW = [
  { n: '01', title: 'Free AI workshop', text: 'Children from your area come to your campus for a Saturday AI workshop.' },
  { n: '02', title: 'Leads to your school', text: 'Every parent who registers lands in your admission leads list.' },
  { n: '03', title: 'Open House wow', text: 'Your students demo their AI agents to visiting parents.' },
  { n: '04', title: 'Admission', text: 'Parents choose the school that is already teaching tomorrow’s skill.' },
  { n: '05', title: 'Parents stay', text: 'Weekly progress emails and term reports show value every month.' },
];

export const PERIOD = [
  { min: 5, title: 'Story', text: 'Tiko has a problem in today’s world.' },
  { min: 10, title: 'Show', text: 'The teacher opens the mission slide on the smart board.' },
  { min: 20, title: 'Build and test', text: 'Children build, run, fail, fix — and earn stars.' },
  { min: 5, title: 'Share', text: 'Best agents on the board, badges, exit question.' },
];

export const SAFETY = [
  { title: 'No email or phone for children', text: 'Children log in with a class code and three pictures.' },
  { title: 'No open chat', text: 'Teams talk only with ready-made, friendly messages. No direct messages.' },
  { title: 'Parents decide', text: 'Nothing is shown publicly without a parent’s consent.' },
  { title: 'First name and initial only', text: 'That is all anyone else ever sees of a child.' },
  { title: 'Safety is the lesson', text: 'Every world has safety rules: ask first, keep secrets secret, never guess.' },
  { title: 'No ads, nothing to buy', text: 'Children cannot buy anything in the Lab.' },
];

export const STEPS = [
  { n: '1', title: 'Free demo', text: '30 minutes, online or at your school, for the principal and the computer teacher.' },
  { n: '2', title: 'Pilot', text: 'Start with one or two classes and see the results for yourself.' },
  { n: '3', title: 'Teacher onboarding', text: 'We set up your classes and train your teachers.' },
  { n: '4', title: 'Full launch', text: 'Whole-school rollout, events and term reviews.' },
];

export const COMPARE: { row: string; us: boolean; coding: boolean | 'some'; none: boolean }[] = [
  { row: 'Children build real AI agents, not just apps', us: true, coding: false, none: false },
  { row: 'AI safety taught inside every mission', us: true, coding: false, none: false },
  { row: 'One ladder from Class 3 to 12', us: true, coding: 'some', none: false },
  { row: 'Lesson plans, slides and live class view', us: true, coding: 'some', none: false },
  { row: 'Weekly progress for parents', us: true, coding: false, none: false },
  { row: 'Signed, QR-verified certificates', us: true, coding: 'some', none: false },
  { row: 'Runs in any browser, low-end PCs too', us: true, coding: 'some', none: false },
  { row: 'Helps you grow admissions', us: true, coding: false, none: false },
];

export const FAQ: { q: string; a: string }[] = [
  { q: 'Which classes is it for?', a: 'Class 3 to Class 12, in levels: Explorer (3–5), Builder (6–8), Maker (9–10) and Creator (11–12). Each child starts at the right level after a short placement check.' },
  { q: 'Do we need new computers?', a: 'No. It runs in any modern browser on your existing lab PCs, laptops or tablets, and the 3D map switches to a simple 2D map on older machines.' },
  { q: 'Do our teachers need to know coding or AI?', a: 'No. Every mission comes with a lesson plan, slides and printables, and the live class view shows who is stuck. We onboard your teachers before you start.' },
  { q: 'How much time does it need?', a: 'One 40-minute period a week fits most timetables. Many schools use their existing computer period.' },
  { q: 'Is it safe for young children?', a: 'Yes. Children need no email or phone, there is no open chat, and nothing is shown publicly without a parent’s consent. Only a first name and initial are ever shown.' },
  { q: 'Is there a certificate?', a: 'Yes. Students earn digitally signed certificates with a QR code that anyone can verify on tieedu.in.' },
  { q: 'Does it work in Hindi?', a: 'The Explorer and Builder missions can be switched to Hindi. More languages are planned.' },
  { q: 'How is it priced?', a: 'Every school is different — size, classes and what you want to start with. Book a demo and we will send a proposal made for your school.' },
  { q: 'Can we try it first?', a: 'Yes. Try the first mission on this page right now, and start with a pilot for one or two classes before a full rollout.' },
];
