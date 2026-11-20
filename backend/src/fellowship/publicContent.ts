/**
 * Fellowship HQ phase 9 — the public description of the Fellowship
 * (FELLOWSHIP_PORTAL_PLAN.md §5). One source of truth: the numbers shown to
 * the public (track rule, pass marks, the bar, the agents) are read from the
 * same constants the system enforces, so the website cannot drift from the
 * rules. Every sentence here passes the claims checker (a unit test reads it).
 */

import { BRIEFS, PASS_MARK } from './agentLab';
import { TRACK_RULE } from './scoring';
import { BAR } from './delivery';
import { BAR_CAPSTONE, BAR_FINAL_VIVA, BAR_MILESTONE_AVG, BAR_PRACTICAL, GRADE_RULES, VIVA_OUT_OF, AGENT_LAYER_MONTHS } from './certify';
import { GUARANTEE_ITEMS } from './ops';

export type TrackSlug = 'standard' | 'development' | 'fde';

const TRACK_TEXT: Record<TrackSlug, { title: string; short: string; fits: string; blocks: string[]; capstone: string; sample: { title: string; story: string; acceptance: string[] } }> = {
  standard: {
    title: 'Standard Track',
    short: 'IT infrastructure, cloud and automation, with practical AI agents for offices.',
    fits: 'Students who like systems, networks and keeping things running for a business.',
    blocks: [
      'Networking (subnets, routing, VLANs in Packet Tracer), Linux administration, shell scripting',
      'Cloud basics (AWS and Azure free tiers), data-centre operations, backups and monitoring, security basics with hands-on labs',
      'Automation with Python and Ansible; agentic layer: an email agent, an AI assistant and simple cloud agents built with workflow tools and templates',
      'Capstone: set up the IT and two agents for a small office from a client brief, then hand over support',
    ],
    capstone: 'IT set-up plus two agents for a small office, with a support hand-over.',
    sample: {
      title: 'Office network for a 12-person CA firm',
      story: 'A chartered accountant’s office is moving floors. They need staff and guest Wi-Fi kept apart, nightly backups of client files, and someone to tell them when a backup fails.',
      acceptance: ['Two VLANs with DHCP, and guest traffic cannot reach the file server', 'Nightly backup with a tested restore', 'An alert email when a backup fails', 'A one-page hand-over note the office manager can follow'],
    },
  },
  development: {
    title: 'Development Track',
    short: 'Full-stack web development, APIs and DevOps, with business agents built on real workflows.',
    fits: 'Students who like building products people use, front to back.',
    blocks: [
      'HTML and CSS, JavaScript and TypeScript, React, the Git workflow',
      'A Node.js or Java backend, REST APIs, SQL and Postgres, authentication, testing',
      'Docker, CI/CD with GitHub Actions, process automation; agentic layer: customer, HR and Tally agents built from standard workflows and prompts',
      'Capstone: a full-stack app plus an agent for a small business, with CI/CD and documentation',
    ],
    capstone: 'A full-stack app plus an agent for a small business, with CI/CD and documentation.',
    sample: {
      title: 'Order desk for a local bakery',
      story: 'A bakery takes orders on WhatsApp and paper. They want a simple order page, an order list for the kitchen, and an assistant that answers “where is my order?” without sharing other customers’ details.',
      acceptance: ['Customers place and track orders; the kitchen marks them ready', 'Automated tests run on every push', 'The assistant answers only about the asking customer’s own orders', 'A set-up guide and a 10-minute demo'],
    },
  },
  fde: {
    title: 'Forward Deployed Engineer Track',
    short: 'Data, machine learning and production AI systems built with and for a client.',
    fits: 'Students with strong coding and Python who want to build advanced AI systems for real organisations.',
    blocks: [
      'Python in depth, SQL, pandas, data cleaning, and a second language (Go or Java)',
      'Machine-learning basics, LLM APIs, embeddings and retrieval (RAG), data pipelines',
      'Multi-agent workflows, prompt and tool design, evaluation, deployment (Docker, cloud, logging, cost control)',
      'Capstone: an enterprise-grade agent system on a large dataset, with client-style reviews',
    ],
    capstone: 'An enterprise-grade agent system on a large dataset, reviewed the way a client would review it.',
    sample: {
      title: 'Policy assistant over 100,000 documents',
      story: 'An organisation’s staff cannot find answers in years of circulars and policies. They want an assistant that answers with citations, says when it does not know, and costs a known amount per question.',
      acceptance: ['Measured retrieval quality on a held-out question set', 'Every answer cites its sources; unknowns are refused', 'Login, tracing and a cost limit per user', 'An evaluation suite that runs in CI'],
    },
  },
};

const BLOCK_WEEKS = ['Weeks 1–4', 'Weeks 5–8', 'Weeks 9–12', 'Weeks 13–16'];

function entryRule(t: TrackSlug): string {
  if (t === 'fde') return `TRACK Score ${TRACK_RULE.fde.track} or more, coding ${TRACK_RULE.fde.coding} or more, and Python and AI ${TRACK_RULE.fde.python_ai} or more.`;
  if (t === 'development') return `TRACK Score ${TRACK_RULE.development.track} or more, coding ${TRACK_RULE.development.coding} or more, and web ${TRACK_RULE.development.web} or more.`;
  return 'Every other student starts here, and anyone can move up at the week-4 and week-8 reviews.';
}

export function trackPublic(t: TrackSlug) {
  const x = TRACK_TEXT[t];
  return {
    slug: t,
    title: x.title,
    short: x.short,
    fits: x.fits,
    entry_rule: entryRule(t),
    blocks: x.blocks.map((text, i) => ({ weeks: BLOCK_WEEKS[i], text })),
    agents: BRIEFS.filter((b) => b.track === t).map((b) => ({ key: b.key, title: b.title, summary: b.summary })),
    agent_pass_mark: PASS_MARK[t],
    capstone: x.capstone,
    sample_brief: x.sample,
  };
}

export const isTrackSlug = (v: unknown): v is TrackSlug => v === 'standard' || v === 'development' || v === 'fde';

export function fellowshipPublic() {
  return {
    pillars: [
      { title: 'Entry assessment', text: 'One 150-minute test in the college lab: problem-solving, technical fundamentals in six domains, coding judged on hidden tests, and learning agility. Every student gets a different paper drawn from the same blueprint. Results are double-scored and released only after a second person checks them.' },
      { title: 'Track mapping', text: 'A written rule, published in advance, maps each student to a track from the TRACK Score and domain scores. Students are reviewed at weeks 4 and 8 and can move up when their milestones show it.' },
      { title: 'About 500 hours of practice', text: '16 weeks, 6 days a week, 5.5 hours a day in the college lab, in pods of 10 with a mentor. Real briefs from real organisations, 8 graded milestones, vivas, and AI agents evaluated against hidden test cases.' },
      { title: 'Certification', text: 'A certificate only when all seven published conditions are met. It lists the evidence (hours, milestone average, capstone, every agent’s score) and has a public verify page.' },
    ],
    lab_day: [
      ['9:00–9:15', 'Check-in and pod stand-up'],
      ['9:15–11:00', 'Concept sprint: a short lesson, then a guided lab'],
      ['11:00–13:00', 'Work on this week’s real-world brief'],
      ['14:00–15:30', 'Brief work, mentor reviews and pair debugging'],
      ['15:30–16:00', 'Commit, daily log and check-out'],
    ],
    tracks: (['standard', 'development', 'fde'] as TrackSlug[]).map((t) => {
      const p = trackPublic(t);
      return { slug: p.slug, title: p.title, short: p.short, entry_rule: p.entry_rule, agents: p.agents.map((a) => a.title) };
    }),
    bar: [
      `Attendance of at least ${BAR.attendance_pct}% of lab days`,
      `At least ${BAR.hours} logged practice hours`,
      `A milestone average of at least ${BAR_MILESTONE_AVG}, with every milestone released`,
      `A capstone score of at least ${BAR_CAPSTONE}`,
      `A final viva of at least ${BAR_FINAL_VIVA} out of ${VIVA_OUT_OF}`,
      'No confirmed integrity case',
      `The week-8 technical practical passed (${BAR_PRACTICAL} or more) and every agent of the track passed its evaluation`,
    ],
    grades: `Distinction: milestone average and capstone of ${GRADE_RULES.distinction.milestone_avg} or more, and every agent at ${GRADE_RULES.distinction.agent} or more. Merit: milestone average and capstone of ${GRADE_RULES.merit.milestone_avg} or more. Otherwise Pass.`,
    agent_layer: `The agent layer of a certificate is valid for ${AGENT_LAYER_MONTHS} months and is renewed by passing the agent evaluations again.`,
    ladder: [
      { level: 'What TiEEdu commits to', items: Object.values(GUARANTEE_ITEMS), note: 'If we miss one of these, the college gets a fee credit and the affected students get free extra weeks.' },
      { level: 'What happens when the student and college do their part', items: ['A certificate for every student who meets the published bar', 'A track move when milestone results show it'] },
      { level: 'Targets we publish results for', items: ['Interviews arranged with verified employers', 'Demo Day slots for certified Fellows who opt in'], note: 'Numbers are published after each cohort ends, from outcomes the students confirm themselves.' },
      { level: 'What we never promise', items: ['A job, a placement or an offer', 'A salary or any earnings', 'An interview without selection'] },
    ],
    faq: [
      { q: 'Who can join?', a: 'Final-year students of a college that runs the Fellowship with TiEEdu. Students register with their college roll number; there is no open enrolment.' },
      { q: 'How is my track decided?', a: 'By the published track rule, from your entry-test scores. The rule is the same for every student and every college, and you can move up at the week-4 and week-8 reviews.' },
      { q: 'Can I use AI tools?', a: 'Yes, openly. You are graded on whether your work runs, meets the brief and is well built, and in the viva on whether you can explain it and change it.' },
      { q: 'What if I miss lab days for an exam or an interview?', a: 'Approved absences (exams, interviews, illness with a note) do not count against your attendance. Ask your College Advisor before or after the absence.' },
      { q: 'Does the certificate get me a job?', a: 'No certificate can promise that. It shows verified evidence of what you built. Certified Fellows who opt in can be seen by verified employers and can book a Demo Day slot.' },
      { q: 'Who sees my scores?', a: 'You do, and your mentors. Your college sees totals for the batch, never your individual scores. Employers see an anonymous card only if you opt in after certification, and your contact details only if you accept an interview.' },
      { q: 'How can someone check my certificate?', a: 'Every certificate has a serial and a public verify page that shows the evidence and whether it is current. Anyone can check it without an account.' },
    ],
  };
}

/** Every public sentence, for the claims-checker test. */
export function allPublicText(): string[] {
  const f = fellowshipPublic();
  const tracks = (['standard', 'development', 'fde'] as TrackSlug[]).map(trackPublic);
  return [
    ...f.pillars.flatMap((p) => [p.title, p.text]),
    ...f.lab_day.map((x) => x[1]),
    ...f.bar,
    f.grades,
    f.agent_layer,
    ...f.ladder.flatMap((l) => [l.level, ...l.items, l.note || '']),
    ...f.faq.flatMap((x) => [x.q, x.a]),
    ...tracks.flatMap((t) => [t.title, t.short, t.fits, t.entry_rule, t.capstone, ...t.blocks.map((b) => b.text), t.sample_brief.title, t.sample_brief.story, ...t.sample_brief.acceptance]),
  ].filter(Boolean);
}
