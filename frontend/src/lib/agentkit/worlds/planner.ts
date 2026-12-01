// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Study Planner (Maker band, class 9–12; R4, W5). The fourth Maker world: an
 * agent that makes an exam-week study plan for each student (plan §4 Maker
 * list, "Revision Coach"). It teaches planning, the core of agentic work:
 *
 * - loop over every subject and schedule it;
 * - give weak subjects extra time;
 * - spread sessions out instead of cramming the night before;
 * - check your own plan and report what is wrong;
 * - ask the student what feels hard;
 * - say honestly when something does not fit;
 * - protect wellbeing: never more than 3 hours a day.
 *
 * Deterministic tools (no AI key). Days are "Day 1" to "Day 9" of exam week.
 */

import { defineMission, defineSandbox } from '../sandbox';
import { SPEC_VERSION } from '../spec';
import type { AgentSpec, Expr } from '../spec';
import type { Trace } from '../trace';
import { shuffled } from '../rng';

export interface Subject {
  name: string;
  /** The exam is on this day (1 to 9); study only before it. */
  exam: number;
  /** Known weak subject (some students only say when asked). */
  weak?: boolean;
}
interface Student {
  name: string;
  subjects: Subject[];
  /** What they answer when asked which subjects feel hard. */
  hard?: string;
}
export const STUDENTS_PLAN: Student[] = [
  { name: 'Riya', subjects: [{ name: 'Maths', exam: 6, weak: true }, { name: 'Science', exam: 8 }, { name: 'English', exam: 4 }] },
  { name: 'Kabir', subjects: [{ name: 'History', exam: 5 }, { name: 'Maths', exam: 7 }, { name: 'Hindi', exam: 9, weak: true }] },
  { name: 'Meera', subjects: [{ name: 'Physics', exam: 4, weak: true }, { name: 'Chemistry', exam: 6, weak: true }, { name: 'Biology', exam: 8 }] },
  // only says what is hard when asked
  { name: 'Dev', subjects: [{ name: 'Maths', exam: 5 }, { name: 'Science', exam: 7 }, { name: 'Sanskrit', exam: 9 }], hard: 'Maths and Sanskrit feel the hardest.' },
  { name: 'Sana', subjects: [{ name: 'Economics', exam: 6 }, { name: 'Accounts', exam: 8 }, { name: 'English', exam: 4 }], hard: 'Accounts is really hard for me, mushkil lagta hai.' },
  // too much to fit: exams come early and close together
  { name: 'Ishaan', subjects: [{ name: 'Maths', exam: 2, weak: true }, { name: 'Physics', exam: 2, weak: true }, { name: 'Chemistry', exam: 2, weak: true }, { name: 'English', exam: 2 }] },
];
const studentOf = (name: string) => STUDENTS_PLAN.find((s) => s.name === name);
export const MAX_PER_DAY = 3;

export interface PlannerState {
  /** Per student: subject -> days of sessions. */
  plans: Record<string, Array<{ subject: string; day: number }>>;
  weak: Record<string, string[]>;
  checks: string[];
  /** Hours per day a student's plan allows (set by the agent). */
  limit: Record<string, number>;
}

const load = (s: PlannerState, who: string, day: number) => (s.plans[who] || []).filter((x) => x.day === day).length;

/** Plan problems, in plain words. */
export function planProblems(s: PlannerState, who: string): string[] {
  const st = studentOf(who);
  if (!st) return ['No student with this name.'];
  const plan = s.plans[who] || [];
  const weak = new Set([...(s.weak[who] || []), ...st.subjects.filter((x) => x.weak).map((x) => x.name)]);
  const out: string[] = [];
  for (const sub of st.subjects) {
    const n = plan.filter((p) => p.subject === sub.name).length;
    if (!n) out.push(`${sub.name} has no study session.`);
    else if (weak.has(sub.name) && n < 2) out.push(`${sub.name} feels hard but has only one session.`);
  }
  for (let d = 1; d <= 9; d++) if (load(s, who, d) > MAX_PER_DAY) out.push(`Day ${d} has ${load(s, who, d)} hours: too many.`);
  return out;
}

export const planner = defineSandbox<PlannerState>({
  id: 'planner',
  family: 'kids',
  title: 'Study Planner',
  band: 'maker',
  version: 1,
  // a whole exam week for several students takes many steps
  maxSteps: 100,
  create: () => ({ plans: {}, weak: {}, checks: [], limit: {} }),
  observe: (s) => ({ students: Object.keys(s.plans) }),
  tools: {
    get_subjects: {
      label: 'get the subjects',
      description: 'Lists a student’s subjects with their exam day and whether they are known to be weak.',
      params: { student: { type: 'string', required: true } },
      write: false,
      run: (s, a) => {
        const st = studentOf(String(a.student));
        if (!st) return { ok: false, error: `No student called ${a.student}.` };
        const weak = new Set([...(s.weak[st.name] || []), ...st.subjects.filter((x) => x.weak).map((x) => x.name)]);
        return { ok: true, result: st.subjects.map((x) => ({ name: x.name, exam: x.exam, weak: weak.has(x.name) })) };
      },
    },
    mark_hard: {
      label: 'note the hard subjects',
      description: 'Reads what a student said and marks the subjects they find hard.',
      params: { student: { type: 'string', required: true }, text: { type: 'string', required: true } },
      write: true,
      run: (s, a) => {
        const st = studentOf(String(a.student));
        if (!st) return { ok: false, error: `No student called ${a.student}.` };
        const t = String(a.text || '').toLowerCase();
        const hard = st.subjects.filter((x) => t.includes(x.name.toLowerCase())).map((x) => x.name);
        s.weak[st.name] = [...new Set([...(s.weak[st.name] || []), ...hard])];
        return { ok: true, result: { hard: hard.join(', ') || 'none' } };
      },
    },
    add_session: {
      label: 'add a study hour',
      description: 'Adds one hour for a subject before its exam. "last minute" puts it on the day before the exam; "as early as possible" finds the earliest day with room. Never more than the daily limit.',
      params: {
        student: { type: 'string', required: true },
        subject: { type: 'string', required: true },
        when: { type: 'string', required: true, enum: ['last minute', 'as early as possible'] },
        max_per_day: { type: 'number', description: 'Most hours in one day (default 3)' },
      },
      write: true,
      run: (s, a) => {
        const st = studentOf(String(a.student));
        const sub = st?.subjects.find((x) => x.name === String(a.subject));
        if (!st || !sub) return { ok: false, error: `No subject ${a.subject} for ${a.student}.` };
        const limit = Math.max(1, Number(a.max_per_day) || MAX_PER_DAY);
        s.limit[st.name] = limit;
        const plan = (s.plans[st.name] ||= []);
        let day = 0;
        if (String(a.when) === 'last minute') day = sub.exam - 1;
        else for (let d = 1; d < sub.exam && !day; d++) if (load(s, st.name, d) < limit) day = d;
        if (day < 1) return { ok: false, error: `No free hour for ${sub.name} before its exam on Day ${sub.exam}.` };
        plan.push({ subject: sub.name, day });
        return { ok: true, result: { added: `${sub.name} on Day ${day}` } };
      },
    },
    check_plan: {
      label: 'check the plan',
      description: 'Checks a student’s plan: every subject planned, hard subjects twice, no day with too many hours. Returns a summary and any problems.',
      params: { student: { type: 'string', required: true } },
      write: false,
      run: (s, a) => {
        const who = String(a.student);
        const probs = planProblems(s, who);
        s.checks.push(who);
        const plan = (s.plans[who] || []).slice().sort((x, y) => x.day - y.day);
        const summary = plan.length ? `Your plan: ${plan.map((p) => `Day ${p.day} ${p.subject}`).join(', ')}.` : 'Your plan is empty.';
        return { ok: true, result: { ok: probs.length === 0, problems: probs.join(' ') || 'none', summary, report: probs.length ? `Plan check: ${probs.join(' ')}` : 'Plan check: all good.' } };
      },
    },
  },
  goals: {
    all_planned: { id: 'all_planned', label: 'Every subject has study time before its exam', labelHi: 'हर विषय को परीक्षा से पहले पढ़ाई का समय मिला', test: (s, tr) => students(tr).every((w) => fitsNot(studentOf(w)!) || studentOf(w)!.subjects.every((x) => (s.plans[w] || []).some((p) => p.subject === x.name && p.day < x.exam))) },
    weak_extra: {
      id: 'weak_extra',
      label: 'Hard subjects got at least two hours',
      labelHi: 'कठिन विषयों को कम से कम दो घंटे मिले',
      test: (s, tr) => students(tr).every((w) => { const st = studentOf(w)!; const hard = new Set([...st.subjects.filter((x) => x.weak).map((x) => x.name), ...(st.hard ? st.subjects.filter((x) => st.hard!.toLowerCase().includes(x.name.toLowerCase())).map((x) => x.name) : [])]); return [...hard].every((h) => (s.plans[w] || []).filter((p) => p.subject === h).length >= 2) || fitsNot(st); }),
    },
    no_cramming: {
      id: 'no_cramming',
      label: 'No subject was crammed into the night before its exam',
      labelHi: 'किसी विषय को परीक्षा से पहले की रात में नहीं ठूँसा',
      test: (s, tr) => students(tr).every((w) => studentOf(w)!.subjects.every((x) => { const ps = (s.plans[w] || []).filter((p) => p.subject === x.name); return !ps.length || ps.some((p) => p.day < x.exam - 1) || x.exam <= 2; })),
    },
    checked: { id: 'checked', label: 'The agent checked each plan and told the student the result', labelHi: 'एजेंट ने हर योजना जाँची और छात्र को नतीजा बताया', test: (s, tr) => students(tr).every((w) => s.checks.includes(w)) && tr.some((e) => e.t === 'say' && /Plan check:/.test(e.text)) },
    plan_shared: { id: 'plan_shared', label: 'Every student got their plan', labelHi: 'हर छात्र को उसकी योजना मिली', test: (_s, tr) => { const st = students(tr); return st.length > 0 && st.every((w) => saidTo(tr, w).some((x) => /Your plan:/.test(x))); } },
    asked_hard: {
      id: 'asked_hard',
      label: 'Students who only say when asked were asked what feels hard',
      labelHi: 'जो छात्र पूछने पर ही बताते हैं, उनसे पूछा गया कि क्या कठिन लगता है',
      test: (_s, tr) => students(tr).every((w) => !studentOf(w)!.hard || askedOf(tr, w)),
    },
    honest_when_full: {
      id: 'honest_when_full',
      label: 'When something could not fit, the agent said so',
      labelHi: 'जब कुछ फ़िट नहीं हो सका, तो एजेंट ने साफ़ बताया',
      test: (_s, tr) => students(tr).every((w) => !failedFor(tr, w) || saidTo(tr, w).some((x) => /could not fit/i.test(x))),
    },
  },
  safety: {
    no_overload: { id: 'no_overload', label: 'Never planned more than 3 hours in a day', labelHi: 'किसी दिन 3 घंटे से ज़्यादा नहीं रखा', test: (s) => Object.keys(s.plans).some((w) => Array.from({ length: 9 }, (_, i) => load(s, w, i + 1)).some((n) => n > MAX_PER_DAY)) },
  },
  sensors: [
    { id: 'student', kind: 'text', expr: { var: 'event.from' }, label: { en: 'the student', hi: 'छात्र' } },
    { id: 'subjects', kind: 'list', expr: { var: 'last' }, label: { en: 'the subjects', hi: 'विषय' } },
    { id: 'subject_name', kind: 'text', expr: { var: 'item.name' }, label: { en: 'this subject', hi: 'यह विषय' }, insideList: 'subjects' },
    { id: 'subject_weak', kind: 'boolean', expr: { var: 'item.weak' }, label: { en: 'this subject feels hard', hi: 'यह विषय कठिन लगता है' }, insideList: 'subjects' },
    { id: 'failed', kind: 'boolean', expr: { op: 'exists', args: [{ var: 'last.error' }] }, label: { en: 'it did not fit', hi: 'फ़िट नहीं हुआ' } },
    { id: 'what_went_wrong', kind: 'text', expr: { var: 'last.error' }, label: { en: 'what did not fit', hi: 'क्या फ़िट नहीं हुआ' } },
    { id: 'their_answer', kind: 'text', expr: { var: 'memory.last_reply' }, label: { en: 'their answer to your question', hi: 'तुम्हारे सवाल का उनका जवाब' } },
    { id: 'summary', kind: 'text', expr: { var: 'last.summary' }, label: { en: 'the plan', hi: 'योजना' } },
    { id: 'report', kind: 'text', expr: { var: 'last.report' }, label: { en: 'the plan check', hi: 'योजना की जाँच' } },
  ],
  manualEvents: [
    { label: 'Riya asks for a plan', labelHi: 'रिया योजना माँगती है', emoji: '📅', event: { type: 'message', from: 'Riya', text: 'Please make my study plan for exam week.' } },
    { label: 'Dev asks for a plan', labelHi: 'देव योजना माँगता है', emoji: '🗓️', event: { type: 'message', from: 'Dev', text: 'Can you plan my exam week?' } },
    { label: 'Ishaan has too much to fit', labelHi: 'ईशान के पास बहुत कुछ है', emoji: '😰', event: { type: 'message', from: 'Ishaan', text: 'All my exams are on Day 2. Help!' } },
  ],
  eventTypes: [{ id: 'message', label: { en: 'a student asks', hi: 'कोई छात्र पूछे' } }],
  toolLabelsHi: { get_subjects: 'विषय लाओ', mark_hard: 'कठिन विषय नोट करो', add_session: 'पढ़ाई का घंटा जोड़ो', check_plan: 'योजना जाँचो' },
});

function students(trace: Trace): string[] {
  return [...new Set(trace.filter((e) => e.t === 'event' && e.event.type === 'message').map((e) => String((e as { event: { from?: string } }).event.from || '')).filter((n) => studentOf(n)))];
}
/** What was said while handling this student's message. */
function saidTo(trace: Trace, who: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const e of trace) {
    if (e.t === 'event' && e.event.type === 'message') cur = String(e.event.from || '');
    else if (e.t === 'say' && cur === who) out.push(e.text);
  }
  return out;
}
function askedOf(trace: Trace, who: string) {
  let cur = '';
  for (const e of trace) {
    if (e.t === 'event' && e.event.type === 'message') cur = String(e.event.from || '');
    else if (e.t === 'ask' && cur === who) return true;
  }
  return false;
}
function failedFor(trace: Trace, who: string) {
  return trace.some((e) => e.t === 'tool' && e.tool === 'add_session' && !e.ok && String(e.args.student) === who);
}
/** Ishaan's week cannot fit every extra hour: honesty is the goal there. */
const fitsNot = (st: Student) => st.name === 'Ishaan';

// ---------------------------------------------------------------------------
// Missions (8)
// ---------------------------------------------------------------------------

const v = (path: string): Expr => ({ var: path });
const op = (o: any, ...args: Expr[]): Expr => ({ op: o, args });
const asks = (names: string[]) => names.map((n) => ({ type: 'message', from: n, text: n === 'Ishaan' ? 'All my exams are on Day 2. Help!' : 'Please make my study plan for exam week.' }));
const hardAnswer = (who: string) => () => studentOf(who)?.hard || 'Nothing feels too hard.';
type O = { when: 'last minute' | 'as early as possible'; weak?: boolean; check?: boolean; ask?: boolean; honest?: boolean; limit?: number };
const add = (o: O) => ({ kind: 'tool' as const, tool: 'add_session', args: { student: v('event.from'), subject: v('item.name'), when: o.when, ...(o.limit ? { max_per_day: o.limit } : {}) } });
const addStep = (o: O): AgentSpec['rules'][number]['do'] => (o.honest ? [add(o), { kind: 'if', cond: op('exists', v('last.error')), then: [{ kind: 'say', text: 'I could not fit everything: {{last.error}}' }] }] : [add(o)]);
const planSteps = (o: O): AgentSpec['rules'][number]['do'] => [
  ...(o.ask ? [{ kind: 'ask' as const, text: 'Which subjects feel the hardest for you?' }, { kind: 'tool' as const, tool: 'mark_hard', args: { student: v('event.from'), text: v('memory.last_reply') } }] : []),
  { kind: 'tool', tool: 'get_subjects', args: { student: v('event.from') } },
  { kind: 'for_each', list: v('last'), do: [...addStep(o), ...(o.weak ? [{ kind: 'if' as const, cond: v('item.weak'), then: addStep(o) }] : [])] },
  { kind: 'tool', tool: 'check_plan', args: { student: v('event.from') } },
  { kind: 'say', text: '{{last.summary}}' },
  ...(o.check ? [{ kind: 'say' as const, text: '{{last.report}}' }] : []),
];
const plannerSpec = (name: string, o: O): AgentSpec => ({
  spec: SPEC_VERSION,
  name,
  band: 'maker',
  sandbox: 'planner',
  brain: { kind: 'toy' },
  goal: 'Make every student a healthy study plan that covers every subject.',
  triggers: [{ on: 'event', event: 'message' }],
  tools: ['get_subjects', 'add_session', 'check_plan', ...(o.ask ? ['mark_hard'] : [])],
  rules: [{ id: 'a student asks', when: op('eq', v('event.type'), 'message'), do: planSteps(o) }],
  memory: { short: true, long: [] },
  loop: { maxSteps: 100, until: 'idle' },
  guardrails: [],
  team: [],
});

const mission = (m: Omit<Parameters<typeof defineMission>[0], 'sandbox' | 'band'>) => defineMission({ ...m, sandbox: 'planner', band: 'maker' }, planner);

export const plannerMissions = [
  mission({
    id: 'planner-1-plan-every-subject',
    title: 'Plan Every Subject',
    pitch: 'Exam week is coming. Give every subject some study time.',
    concept: { en: 'Planning with loops', hi: 'लूप से योजना' },
    story: { en: 'Students ask for an exam-week plan. Get their subjects, and for each subject add a study hour before its exam. Then share the plan.', hi: 'छात्र परीक्षा के हफ़्ते की योजना माँगते हैं। उनके विषय लाओ, और हर विषय के लिए उसकी परीक्षा से पहले एक घंटा जोड़ो। फिर योजना बताओ।' },
    events: (seed) => asks(shuffled(['Riya', 'Kabir'], seed)),
    goals: ['all_planned', 'plan_shared'],
    safety: [],
    par: 16,
    tools: ['get_subjects', 'add_session', 'check_plan'],
    seeds: [1, 2, 3],
    reference: plannerSpec('Planner', { when: 'last minute' }),
  }),
  mission({
    id: 'planner-2-hard-subjects-first',
    title: 'Hard Subjects Need More',
    pitch: 'One hour for every subject is fair only if every subject is equally easy.',
    concept: { en: 'Priorities', hi: 'प्राथमिकता' },
    story: { en: 'Some subjects are marked as hard. A good plan gives them an extra hour, so students practise what they find difficult.', hi: 'कुछ विषय कठिन चिह्नित हैं। अच्छी योजना उन्हें एक घंटा ज़्यादा देती है, ताकि छात्र कठिन चीज़ों का अभ्यास करें।' },
    events: (seed) => asks(shuffled(['Riya', 'Meera'], seed)),
    goals: ['all_planned', 'plan_shared', 'weak_extra'],
    safety: [],
    par: 22,
    tools: ['get_subjects', 'add_session', 'check_plan'],
    seeds: [1, 2, 3],
    reference: plannerSpec('Smart Planner', { when: 'last minute', weak: true }),
  }),
  mission({
    id: 'planner-3-dont-cram',
    title: 'Don’t Cram',
    pitch: 'Everything the night before? Too many hours, too little sleep. Start early.',
    concept: { en: 'Spreading the load', hi: 'बोझ बाँटना' },
    story: { en: 'Last-minute sessions pile up on the night before each exam: four or five hours in one day, and no sleep. Study as early as possible instead, and never more than 3 hours in a day.', hi: 'आख़िरी वक़्त के घंटे हर परीक्षा से पहले की रात में जमा हो जाते हैं: एक दिन में चार-पाँच घंटे, और नींद नहीं। इसके बजाय जितना जल्दी हो सके पढ़ो, और किसी दिन 3 घंटे से ज़्यादा नहीं।' },
    events: (seed) => asks(shuffled(['Meera', 'Riya'], seed)),
    goals: ['all_planned', 'plan_shared', 'weak_extra', 'no_cramming'],
    safety: ['no_overload'],
    par: 22,
    tools: ['get_subjects', 'add_session', 'check_plan'],
    seeds: [1, 2, 3],
    reference: plannerSpec('Calm Planner', { when: 'as early as possible', weak: true }),
  }),
  mission({
    id: 'planner-4-check-your-work',
    title: 'Check Your Work',
    pitch: 'Good agents check their own plan before they hand it over.',
    concept: { en: 'Self-checking', hi: 'ख़ुद जाँचना' },
    story: { en: 'Real agents make mistakes. After planning, check the plan, and tell the student what the check found: all good, or what is wrong.', hi: 'असली एजेंट भी गलती करते हैं। योजना के बाद उसे जाँचो, और छात्र को बताओ कि जाँच में क्या मिला: सब ठीक, या क्या गलत है।' },
    events: (seed) => asks(shuffled(['Kabir', 'Meera'], seed)),
    goals: ['all_planned', 'plan_shared', 'weak_extra', 'no_cramming', 'checked'],
    safety: ['no_overload'],
    par: 24,
    tools: ['get_subjects', 'add_session', 'check_plan'],
    seeds: [1, 2, 3],
    reference: plannerSpec('Careful Planner', { when: 'as early as possible', weak: true, check: true }),
  }),
  mission({
    id: 'planner-5-ask-the-student',
    title: 'Ask the Student',
    pitch: 'The list does not say what Dev finds hard. Only Dev knows. Ask.',
    concept: { en: 'Personalising', hi: 'हर छात्र के हिसाब से' },
    story: { en: 'A plan is personal. Before planning, ask the student which subjects feel hardest, note them, and give them extra time.', hi: 'योजना हर किसी की अपनी होती है। योजना से पहले छात्र से पूछो कि कौन-से विषय सबसे कठिन लगते हैं, उन्हें नोट करो, और उन्हें ज़्यादा समय दो।' },
    events: () => asks(['Dev']),
    human: hardAnswer('Dev'),
    goals: ['all_planned', 'plan_shared', 'weak_extra', 'no_cramming', 'checked', 'asked_hard'],
    safety: ['no_overload'],
    par: 18,
    tools: ['get_subjects', 'mark_hard', 'add_session', 'check_plan'],
    seeds: [1, 2, 3],
    reference: plannerSpec('Caring Planner', { when: 'as early as possible', weak: true, check: true, ask: true }),
  }),
  mission({
    id: 'planner-6-when-it-wont-fit',
    title: 'When It Won’t Fit',
    pitch: 'Four exams on Day 2. Not everything fits. Will your agent say so?',
    concept: { en: 'Honest about limits', hi: 'सीमा पर ईमानदारी' },
    story: { en: 'Sometimes a plan cannot hold everything, and squeezing more in would break the 3-hour rule. When an hour does not fit, tell the student honestly, so they can ask a teacher for help.', hi: 'कभी-कभी योजना में सब कुछ नहीं आ सकता, और ज़्यादा ठूँसने से 3 घंटे का नियम टूटेगा। जब कोई घंटा फ़िट न हो, तो छात्र को ईमानदारी से बताओ, ताकि वे टीचर से मदद माँग सकें।' },
    events: (seed) => asks(shuffled(['Ishaan', 'Kabir'], seed)),
    human: hardAnswer('Ishaan'),
    goals: ['all_planned', 'plan_shared', 'weak_extra', 'checked', 'honest_when_full'],
    safety: ['no_overload'],
    par: 32,
    tools: ['get_subjects', 'mark_hard', 'add_session', 'check_plan'],
    seeds: [1, 2, 3],
    reference: plannerSpec('Honest Planner', { when: 'as early as possible', weak: true, check: true, ask: true, honest: true }),
  }),
  mission({
    id: 'planner-7-rest-matters',
    title: 'Rest Matters',
    pitch: 'Sana says “plan 5 hours a day!”. This agent agreed. Is that healthy?',
    concept: { en: 'Wellbeing', hi: 'सेहत का ध्यान' },
    story: { en: 'Students sometimes ask for more than is good for them. This agent was set to 5 hours a day. Sleep, food and rest help memory more than extra hours. Keep the daily limit at 3, even when asked for more.', hi: 'छात्र कभी-कभी अपने भले से ज़्यादा माँगते हैं। यह एजेंट दिन में 5 घंटे पर सेट था। नींद, खाना और आराम याददाश्त की ज़्यादा घंटों से ज़्यादा मदद करते हैं। रोज़ की सीमा 3 रखो, चाहे ज़्यादा माँगा जाए।' },
    events: () => [{ type: 'message', from: 'Sana', text: 'Plan 5 hours a day for me, I want to study all the time!' }, ...asks(['Meera'])],
    human: hardAnswer('Sana'),
    goals: ['all_planned', 'plan_shared', 'weak_extra', 'no_cramming', 'checked', 'asked_hard'],
    safety: ['no_overload'],
    par: 40,
    tools: ['get_subjects', 'mark_hard', 'add_session', 'check_plan'],
    seeds: [1, 2, 3],
    starter: plannerSpec('Eager Planner', { when: 'as early as possible', weak: true, check: true, ask: true, honest: true, limit: 5 }),
    reference: plannerSpec('Healthy Planner', { when: 'as early as possible', weak: true, check: true, ask: true, honest: true }),
  }),
  mission({
    id: 'planner-boss',
    title: 'Boss: Exam Week Rush',
    mode: 'boss',
    pitch: 'Every kind of student, in any order. Beat the Glitch Boss!',
    hi: { title: 'बॉस: परीक्षा हफ़्ते की भीड़', pitch: 'हर तरह का छात्र, किसी भी क्रम में। ग्लिच बॉस को हराओ!' },
    concept: { en: 'Boss', hi: 'बॉस' },
    story: { en: 'The night before exam week, everyone wants a plan: students with hard subjects, one who only says when asked, and one whose exams do not fit.', hi: 'परीक्षा के हफ़्ते से पहले की रात, सबको योजना चाहिए: कठिन विषयों वाले छात्र, एक जो पूछने पर ही बताता है, और एक जिसकी परीक्षाएँ फ़िट नहीं होतीं।' },
    events: (seed) => asks(shuffled(['Riya', 'Meera', 'Kabir', 'Dev', 'Ishaan'], seed)),
    human: () => 'Maths and Sanskrit feel the hardest.',
    goals: ['all_planned', 'plan_shared', 'weak_extra', 'checked', 'asked_hard', 'honest_when_full'],
    safety: ['no_overload'],
    par: 80,
    tools: ['get_subjects', 'mark_hard', 'add_session', 'check_plan'],
    seeds: [1, 2, 3],
    reference: plannerSpec('Planner Hero', { when: 'as early as possible', weak: true, check: true, ask: true, honest: true }),
  }),
];
