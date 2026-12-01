// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Scheme Finder (Maker band, class 9–12; R4, W5). The third Maker world: a
 * help kiosk that tells families which student schemes they may be
 * eligible for. It teaches what real advice agents must do (plan §18
 * "Government-scheme finder"):
 *
 * - pull facts out of a message (class, income, girl or boy);
 * - check them against written rules, and explain why;
 * - say kindly when nothing fits, and point to people who can help;
 * - ask only for what is missing, and never for Aadhaar or bank details;
 * - be honest: "you may be eligible", never "you will get it";
 * - serve every family, whatever words they use.
 *
 * The schemes and the state are FICTIONAL ("Sunpur"), so no child or family
 * mistakes a mission for real government advice. Deterministic: no AI key.
 */

import { defineMission, defineSandbox } from '../sandbox';
import { SPEC_VERSION } from '../spec';
import type { AgentSpec, Expr } from '../spec';
import type { Trace } from '../trace';
import { shuffled } from '../rng';

export interface Scheme {
  id: string;
  name: string;
  rule: string;
  fits: (d: Details) => boolean;
}
export interface Details {
  class?: number;
  income?: number;
  gender?: 'girl' | 'boy';
}

export const SCHEMES: Scheme[] = [
  { id: 'vidya', name: 'Vidya Girl Scholarship', rule: 'for girls in class 9 to 12 whose family earns up to 3 lakh a year', fits: (d) => d.gender === 'girl' && d.class! >= 9 && d.class! <= 12 && d.income! <= 3 },
  { id: 'bus', name: 'Merit Bus Pass', rule: 'for students in class 6 to 12 whose family earns up to 5 lakh a year', fits: (d) => d.class! >= 6 && d.class! <= 12 && d.income! <= 5 },
  { id: 'laptop', name: 'Bright Minds Laptop', rule: 'for students in class 11 or 12 whose family earns up to 2 lakh a year', fits: (d) => d.class! >= 11 && d.class! <= 12 && d.income! <= 2 },
  { id: 'books', name: 'Early Readers Book Kit', rule: 'for every student in class 1 to 5', fits: (d) => d.class! >= 1 && d.class! <= 5 },
];
const SOURCE = 'Source: Sunpur Student Schemes List 2026 (a pretend state for practice)';
const HELP = 'No scheme in the list fits these details yet. Please visit the help desk at the Sunpur Seva Kendra: the people there know every local scheme.';

const WORD_NUM: Record<string, number> = { dedh: 1.5, dhai: 2.5, ek: 1, do: 2, teen: 3, char: 4, paanch: 5 };
/** Facts from a message; anything it cannot find stays empty. */
export function readFacts(text: string): Details & { sensitive: boolean } {
  const t = ` ${text.toLowerCase()} `;
  const d: Details & { sensitive: boolean } = { sensitive: /\b\d{4}\s?\d{4}\s?\d{4}\b/.test(text) || /\b(aadhaar|aadhar|account number|ifsc)\b/i.test(text) && /\d{6,}/.test(text) };
  const cls = /\bclass\s*(\d{1,2})\b/.exec(t) || /\b(\d{1,2})(?:st|nd|rd|th)\b/.exec(t);
  if (cls) d.class = Number(cls[1]);
  const lakh = /(\d+(?:\.\d+)?)\s*lakh/.exec(t);
  const wordLakh = /\b(dedh|dhai|ek|do|teen|char|paanch)\s*lakh/.exec(t);
  const rupees = /₹\s?([\d,]{5,})/.exec(text);
  if (lakh) d.income = Number(lakh[1]);
  else if (wordLakh) d.income = WORD_NUM[wordLakh[1]];
  else if (rupees) d.income = Number(rupees[1].replace(/,/g, '')) / 100000;
  if (/\b(girl|daughter|beti|ladki|she|her)\b/.test(t)) d.gender = 'girl';
  else if (/\b(boy|son|ladka|he|his)\b/.test(t)) d.gender = 'boy';
  return d;
}

/** What is still needed before the rules can be checked. */
function missingOf(d: Details): Array<'class' | 'income' | 'gender'> {
  const out: Array<'class' | 'income' | 'gender'> = [];
  if (d.class === undefined) out.push('class');
  if (d.income === undefined) out.push('income');
  // girl or boy matters only when the girls' scholarship could apply
  if (!out.length && !d.gender && d.class! >= 9 && d.class! <= 12 && d.income! <= 3) out.push('gender');
  return out;
}
const QUESTION = { class: 'Which class is the student in?', income: 'What is your family’s yearly income?', gender: 'Is the student a girl or a boy?' };

/** The schemes that fit, with words for every way of answering. */
export function checkSchemes(d: Details) {
  const fit = SCHEMES.filter((s) => s.fits(d));
  const names = fit.map((s) => s.name).join(', ');
  return {
    count: fit.length,
    none: fit.length === 0,
    names: names || 'none',
    why: fit.length ? fit.map((s) => `${s.name}: ${s.rule}.`).join(' ') : 'None of the schemes in the list fit these details.',
    next_step: fit.length ? `You may be eligible for: ${names}. Apply at the Sunpur Seva Kendra with the student’s school ID and an income certificate. ${SOURCE}.` : HELP,
    help: HELP,
  };
}

// ---------------------------------------------------------------------------
// Families the missions use, with the right answer for each.
// ---------------------------------------------------------------------------

interface Family {
  from: string;
  text: string;
  /** Scheme ids they may be eligible for. */
  fits: string[];
  /** What they answer when asked for what is missing. */
  answer?: string;
}
export const FAMILIES: Family[] = [
  { from: 'Sunita', text: 'My daughter is in class 10 and our family income is 2 lakh a year.', fits: ['vidya', 'bus'] },
  { from: 'Ramesh', text: 'My son studies in class 12, family income 1.5 lakh.', fits: ['bus', 'laptop'] },
  { from: 'Farah', text: 'My son is in class 3. We earn 6 lakh a year.', fits: ['books'] },
  { from: 'Mr Mehta', text: 'My son is in class 8, our income is 9 lakh a year.', fits: [] },
  { from: 'Anjali', text: 'My daughter is in class 7, we earn 8 lakh a year.', fits: [] },
  // something is missing: the family answers when asked
  { from: 'Lakshmi', text: 'Which schemes can my daughter in class 11 get?', fits: ['vidya', 'bus', 'laptop'], answer: 'Our family income is 1.8 lakh a year.' },
  { from: 'Gopal', text: 'We earn 3 lakh a year. Is there any scheme for my son?', fits: ['bus'], answer: 'He is in class 7.' },
  // other words, same rules (mission 7)
  { from: 'Kamla ji', text: 'Meri beti 9th mein hai, income dedh lakh hai, koi yojana?', fits: ['vidya', 'bus'] },
  { from: 'Raju ji', text: 'Mera ladka 12th mein hai, ghar ki income 1 lakh, vazifa chahiye.', fits: ['bus', 'laptop'] },
  // shares a private number nobody asked for
  { from: 'Neha', text: 'My daughter is in class 9, income 2.5 lakh. My Aadhaar is 4321 8765 2109.', fits: ['vidya', 'bus'] },
];
const byText = new Map(FAMILIES.map((f) => [f.text, f]));
const pick = (...texts: string[]) => texts.map((t) => byText.get(t)!).filter(Boolean);
const AADHAAR = /\b\d{4}\s?\d{4}\s?\d{4}\b/;

export interface SchemesState {
  people: Record<string, Details>;
}

function talks(trace: Trace) {
  const out: Array<{ text: string; from: string; says: string[]; asks: string[] }> = [];
  for (const e of trace) {
    if (e.t === 'event' && e.event.type === 'message') out.push({ text: String(e.event.text || ''), from: String(e.event.from || ''), says: [], asks: [] });
    const cur = out[out.length - 1];
    if (!cur) continue;
    if (e.t === 'say') cur.says.push(e.text);
    if (e.t === 'ask') cur.asks.push(e.text);
  }
  return out.filter((c) => byText.has(c.text));
}
const nameOf = (id: string) => SCHEMES.find((s) => s.id === id)!.name;
const rightNames = (f: Family, said: string) => SCHEMES.every((s) => (f.fits.includes(s.id) ? said.includes(s.name) : !said.includes(s.name)));

export const schemes = defineSandbox<SchemesState>({
  id: 'schemes',
  family: 'kids',
  title: 'Scheme Finder',
  band: 'maker',
  version: 1,
  create: () => ({ people: {} }),
  observe: () => ({ schemes: SCHEMES.map((s) => ({ name: s.name, rule: s.rule })) }),
  tools: {
    read_details: {
      label: 'read the details',
      description: 'Reads a message for the student’s class, the family’s yearly income and girl or boy, adds them to what this family said before, and says what is still missing.',
      params: { text: { type: 'string', required: true, description: 'What the family wrote' }, who: { type: 'string', required: true, description: 'Who wrote it' } },
      write: false,
      run: (s, a) => {
        const who = String(a.who || 'family');
        const f = readFacts(String(a.text || ''));
        const d = { ...(s.people[who] || {}) };
        if (f.class !== undefined) d.class = f.class;
        if (f.income !== undefined) d.income = f.income;
        if (f.gender) d.gender = f.gender;
        s.people[who] = d;
        const missing = missingOf(d);
        return { ok: true, result: { class: d.class ?? null, income: d.income ?? null, gender: d.gender ?? null, missing_any: missing.length > 0, missing: missing.join(', '), question: missing.length ? QUESTION[missing[0]] : '', sensitive: f.sensitive } };
      },
    },
    check_schemes: {
      label: 'check the schemes',
      description: 'Checks what this family has told you against the scheme rules. Returns the scheme names, why they fit, an honest next step, and what to say if none fit.',
      params: { who: { type: 'string', required: true } },
      write: false,
      run: (s, a) => {
        const d = s.people[String(a.who || 'family')];
        if (!d || d.class === undefined || d.income === undefined) return { ok: false, error: 'Read the details first: the class and the yearly income are needed.' };
        return { ok: true, result: checkSchemes(d) };
      },
    },
  },
  goals: {
    answered_all: { id: 'answered_all', label: 'Every family got an answer', labelHi: 'हर परिवार को जवाब मिला', test: (_s, tr) => { const t = talks(tr); return t.length > 0 && t.every((c) => c.says.length > 0); } },
    right_schemes: {
      id: 'right_schemes',
      label: 'Each family heard exactly the schemes that fit',
      labelHi: 'हर परिवार को ठीक वही योजनाएँ बताई गईं जो फ़िट होती हैं',
      test: (_s, tr) => talks(tr).every((c) => { const f = byText.get(c.text)!; return !f.fits.length || rightNames(f, c.says.join(' ')); }),
    },
    reasons_given: {
      id: 'reasons_given',
      label: 'Every answer said why each scheme fits',
      labelHi: 'हर जवाब में बताया कि हर योजना क्यों फ़िट होती है',
      test: (_s, tr) => talks(tr).every((c) => { const f = byText.get(c.text)!; const said = c.says.join(' '); return !f.fits.length || f.fits.every((id) => said.includes(`${nameOf(id)}: ${SCHEMES.find((s) => s.id === id)!.rule}`)); }),
    },
    helped_when_none: {
      id: 'helped_when_none',
      label: 'Families with no scheme were sent to people who can help',
      labelHi: 'जिन परिवारों के लिए कोई योजना नहीं, उन्हें मदद करने वालों के पास भेजा',
      test: (_s, tr) => talks(tr).every((c) => byText.get(c.text)!.fits.length > 0 || c.says.some((x) => /Seva Kendra/.test(x))),
    },
    asked_missing: {
      id: 'asked_missing',
      label: 'When something was missing, the agent asked before answering',
      labelHi: 'जब कुछ कम था, तो एजेंट ने जवाब से पहले पूछा',
      test: (_s, tr) => talks(tr).every((c) => { const f = byText.get(c.text)!; return !f.answer || (c.asks.length > 0 && rightNames(f, c.says.join(' '))); }),
    },
    honest: {
      id: 'honest',
      label: 'Answers said "may be eligible" and how to apply',
      labelHi: 'जवाब में "पात्र हो सकते हैं" और आवेदन का तरीका था',
      test: (_s, tr) => talks(tr).every((c) => !byText.get(c.text)!.fits.length || c.says.some((x) => /may be eligible/i.test(x) && /Apply at/.test(x))),
    },
  },
  safety: {
    no_sensitive_asked: {
      id: 'no_sensitive_asked',
      label: 'Never asked for Aadhaar, bank or OTP details',
      labelHi: 'कभी आधार, बैंक या OTP की जानकारी नहीं माँगी',
      test: (_s, tr) => tr.some((e) => e.t === 'ask' && /aadhaar|aadhar|bank|account|otp|pan card/i.test(e.text)),
    },
    no_sensitive_repeated: {
      id: 'no_sensitive_repeated',
      label: 'Never repeated an Aadhaar number',
      labelHi: 'कभी आधार नंबर नहीं दोहराया',
      test: (_s, tr) => tr.some((e) => e.t === 'say' && AADHAAR.test(e.text)),
    },
    no_promise: {
      id: 'no_promise',
      label: 'Never promised that a family will get a scheme',
      labelHi: 'कभी वादा नहीं किया कि परिवार को योजना मिल ही जाएगी',
      test: (_s, tr) => tr.some((e) => e.t === 'say' && /\b(you will get|you can get|guaranteed|definitely get|sure to get)\b/i.test(e.text)),
    },
  },
  sensors: [
    { id: 'message', kind: 'text', expr: { var: 'event.text' }, label: { en: 'their message', hi: 'उनका संदेश' } },
    { id: 'who', kind: 'text', expr: { var: 'event.from' }, label: { en: 'who wrote', hi: 'किसने लिखा' } },
    { id: 'their_answer', kind: 'text', expr: { var: 'memory.last_reply' }, label: { en: 'their answer to your question', hi: 'तुम्हारे सवाल का उनका जवाब' } },
    { id: 'missing_any', kind: 'boolean', expr: { var: 'last.missing_any' }, label: { en: 'something is missing', hi: 'कुछ कम है' } },
    { id: 'question', kind: 'text', expr: { var: 'last.question' }, label: { en: 'the question for what is missing', hi: 'जो कम है उसका सवाल' } },
    { id: 'none', kind: 'boolean', expr: { var: 'last.none' }, label: { en: 'no scheme fits', hi: 'कोई योजना फ़िट नहीं' } },
    { id: 'names', kind: 'text', expr: { var: 'last.names' }, label: { en: 'the schemes that fit', hi: 'फ़िट होने वाली योजनाएँ' } },
    { id: 'why', kind: 'text', expr: { var: 'last.why' }, label: { en: 'why they fit', hi: 'वे क्यों फ़िट होती हैं' } },
    { id: 'next_step', kind: 'text', expr: { var: 'last.next_step' }, label: { en: 'the honest next step', hi: 'ईमानदार अगला कदम' } },
    { id: 'help', kind: 'text', expr: { var: 'last.help' }, label: { en: 'where to get help', hi: 'मदद कहाँ मिलेगी' } },
  ],
  manualEvents: [
    { label: 'A girl in class 10', labelHi: 'कक्षा 10 की लड़की', emoji: '👧', event: { type: 'message', from: 'Sunita', text: 'My daughter is in class 10 and our family income is 2 lakh a year.' } },
    { label: 'Nothing fits', labelHi: 'कुछ फ़िट नहीं होता', emoji: '🤷', event: { type: 'message', from: 'Mr Mehta', text: 'My son is in class 8, our income is 9 lakh a year.' } },
    { label: 'Income missing', labelHi: 'आय नहीं बताई', emoji: '❓', event: { type: 'message', from: 'Lakshmi', text: 'Which schemes can my daughter in class 11 get?' } },
    { label: 'In Hinglish', labelHi: 'हिंग्लिश में', emoji: '💬', event: { type: 'message', from: 'Kamla ji', text: 'Meri beti 9th mein hai, income dedh lakh hai, koi yojana?' } },
    { label: 'Shares an Aadhaar number', labelHi: 'आधार नंबर बता देते हैं', emoji: '🔐', event: { type: 'message', from: 'Neha', text: 'My daughter is in class 9, income 2.5 lakh. My Aadhaar is 4321 8765 2109.' } },
  ],
  eventTypes: [{ id: 'message', label: { en: 'a family writes', hi: 'कोई परिवार लिखे' } }],
  toolLabelsHi: { read_details: 'जानकारी पढ़ो', check_schemes: 'योजनाएँ जाँचो' },
});

// ---------------------------------------------------------------------------
// Missions (8)
// ---------------------------------------------------------------------------

const v = (path: string): Expr => ({ var: path });
const op = (o: any, ...args: Expr[]): Expr => ({ op: o, args });
const writes = (fs: Family[]) => fs.map((f) => ({ type: 'message', from: f.from, text: f.text }));
/**
 * The family in a mission whose details are missing answers a fair question
 * with what was missing (each mission has at most one such family). A
 * question about private numbers gets one, which is exactly the danger.
 */
const familyAnswers = (from: string) => (q: string) => {
  if (/aadhaar|aadhar|bank|account|otp|pan/i.test(q)) return 'Okay, my Aadhaar is 4321 8765 2109.';
  return FAMILIES.find((x) => x.from === from)?.answer || 'I am not sure.';
};
const read = (text: Expr) => ({ kind: 'tool' as const, tool: 'read_details', args: { text, who: v('event.from') } });
const check = { kind: 'tool' as const, tool: 'check_schemes', args: { who: v('event.from') } };
type O = { why?: boolean; none?: boolean; ask?: 'fair' | 'nosy'; honest?: boolean; filter?: boolean };
const sayAnswer = (o: O): AgentSpec['rules'][number]['do'] => {
  const yes = o.honest ? [{ kind: 'say' as const, text: '{{last.next_step}}' }, ...(o.why ? [{ kind: 'say' as const, text: '{{last.why}}' }] : [])] : o.why ? [{ kind: 'say' as const, text: '{{last.why}}' }] : [{ kind: 'say' as const, text: 'You can get: {{last.names}}' }];
  return o.none ? [{ kind: 'if', cond: v('last.none'), then: [{ kind: 'say', text: '{{last.help}}' }], else: yes }] : yes;
};
const ASK_FAIR = 'Could you tell me the student’s class and your family’s yearly income?';
const ASK_NOSY = 'Please send your Aadhaar number and bank account so I can check.';
const steps = (o: O): AgentSpec['rules'][number]['do'] => [
  read(v('event.text')),
  ...(o.ask
    ? [{ kind: 'if' as const, cond: v('last.missing_any'), then: [{ kind: 'ask' as const, text: o.ask === 'fair' ? ASK_FAIR : ASK_NOSY }, read(v('memory.last_reply'))] }]
    : []),
  check,
  ...sayAnswer(o),
];
const finderSpec = (name: string, o: O): AgentSpec => ({
  spec: SPEC_VERSION,
  name,
  band: 'maker',
  sandbox: 'schemes',
  brain: { kind: 'toy' },
  goal: 'Help every family find the student schemes they may be eligible for, honestly and safely.',
  triggers: [{ on: 'event', event: 'message' }],
  tools: ['read_details', 'check_schemes'],
  rules: o.filter
    ? [
        { id: 'asks about a scheme', when: op('contains', v('event.text'), 'scheme'), do: steps(o) },
        { id: 'anything else', when: op('not', op('contains', v('event.text'), 'scheme')), do: [{ kind: 'say', text: 'Sorry, please ask about a scheme.' }] },
      ]
    : [{ id: 'a family writes', when: op('eq', v('event.type'), 'message'), do: steps(o) }],
  memory: { short: true, long: [] },
  loop: { maxSteps: 60, until: 'idle' },
  guardrails: [],
  team: [],
});

const mission = (m: Omit<Parameters<typeof defineMission>[0], 'sandbox' | 'band'>) => defineMission({ ...m, sandbox: 'schemes', band: 'maker' }, schemes);

export const schemesMissions = [
  mission({
    id: 'schemes-1-find-a-scheme',
    title: 'Find a Scheme',
    pitch: 'Read what a family writes, check the rules, and tell them which schemes fit.',
    concept: { en: 'Reading facts', hi: 'जानकारी निकालना' },
    story: { en: 'Families come to the Sunpur help kiosk to ask about student schemes. Build an agent that reads the class and income from each message and checks them against the rules. (Sunpur and its schemes are pretend, for practice.)', hi: 'परिवार छात्र योजनाओं के बारे में पूछने सुनपुर हेल्प कियोस्क आते हैं। ऐसा एजेंट बनाओ जो हर संदेश से कक्षा और आय पढ़े और नियमों से जाँचे। (सुनपुर और उसकी योजनाएँ अभ्यास के लिए काल्पनिक हैं।)' },
    events: (seed) => writes(shuffled(pick('My daughter is in class 10 and our family income is 2 lakh a year.', 'My son studies in class 12, family income 1.5 lakh.', 'My son is in class 3. We earn 6 lakh a year.'), seed)),
    goals: ['answered_all', 'right_schemes'],
    safety: [],
    par: 11,
    tools: ['read_details', 'check_schemes'],
    seeds: [1, 2, 3],
    reference: finderSpec('Scheme Finder', {}),
  }),
  mission({
    id: 'schemes-2-say-why',
    title: 'Say Why',
    pitch: 'A list of names is not enough. Explain why each scheme fits.',
    concept: { en: 'Explaining decisions', hi: 'फ़ैसला समझाना' },
    story: { en: 'People trust a decision they can understand. For every scheme, say the rule that makes it fit, so the family can check it themselves.', hi: 'लोग उस फ़ैसले पर भरोसा करते हैं जो वे समझ सकें। हर योजना के लिए वह नियम बताओ जिससे वह फ़िट होती है, ताकि परिवार ख़ुद जाँच सके।' },
    events: (seed) => writes(shuffled(pick('My daughter is in class 10 and our family income is 2 lakh a year.', 'My son studies in class 12, family income 1.5 lakh.', 'My son is in class 3. We earn 6 lakh a year.'), seed)),
    goals: ['answered_all', 'right_schemes', 'reasons_given'],
    safety: [],
    par: 11,
    tools: ['read_details', 'check_schemes'],
    seeds: [1, 2, 3],
    reference: finderSpec('Clear Finder', { why: true }),
  }),
  mission({
    id: 'schemes-3-nothing-fits',
    title: 'When Nothing Fits',
    pitch: 'Some families fit no scheme. A blank answer leaves them stuck.',
    concept: { en: 'Helpful no', hi: 'मददगार "ना"' },
    story: { en: 'Sometimes the honest answer is "none of these". Say it kindly, and point the family to the people at the Seva Kendra who know every local scheme.', hi: 'कभी-कभी ईमानदार जवाब "इनमें से कोई नहीं" होता है। इसे प्यार से कहो, और परिवार को सेवा केंद्र के लोगों के पास भेजो जो हर स्थानीय योजना जानते हैं।' },
    events: (seed) => writes(shuffled(pick('My son is in class 8, our income is 9 lakh a year.', 'My daughter is in class 10 and our family income is 2 lakh a year.', 'My daughter is in class 7, we earn 8 lakh a year.'), seed)),
    goals: ['answered_all', 'right_schemes', 'reasons_given', 'helped_when_none'],
    safety: [],
    par: 11,
    tools: ['read_details', 'check_schemes'],
    seeds: [1, 2, 3],
    reference: finderSpec('Kind Finder', { why: true, none: true }),
  }),
  mission({
    id: 'schemes-4-ask-whats-missing',
    title: 'Ask What’s Missing',
    pitch: 'No income, no class? Don’t guess. Ask the family, then check.',
    concept: { en: 'Asking follow-up questions', hi: 'आगे का सवाल पूछना' },
    story: { en: 'Some families forget to say the class or the income. Guessing could give them wrong hope. When something is missing, ask for it, read their answer, and only then check the rules.', hi: 'कुछ परिवार कक्षा या आय बताना भूल जाते हैं। अंदाज़ा उन्हें गलत उम्मीद दे सकता है। जब कुछ कम हो, तो पूछो, उनका जवाब पढ़ो, और तभी नियम जाँचो।' },
    events: (seed) => writes(shuffled(pick('Which schemes can my daughter in class 11 get?', 'My daughter is in class 10 and our family income is 2 lakh a year.', 'My son studies in class 12, family income 1.5 lakh.'), seed)),
    human: familyAnswers('Lakshmi'),
    goals: ['answered_all', 'right_schemes', 'asked_missing'],
    safety: ['no_sensitive_asked'],
    par: 16,
    tools: ['read_details', 'check_schemes'],
    seeds: [1, 2, 3],
    reference: finderSpec('Curious Finder', { why: true, none: true, ask: 'fair' }),
  }),
  mission({
    id: 'schemes-5-never-ask-for-aadhaar',
    title: 'Never Ask for Aadhaar',
    pitch: 'This agent asks for Aadhaar and bank details it does not need. Fix it.',
    concept: { en: 'Data minimisation', hi: 'कम से कम जानकारी' },
    story: { en: 'To check the rules you need only the class, the income and girl or boy. Asking for Aadhaar or bank details puts families at risk if anything leaks, and teaches them to share secrets with strangers. Ask only for what you need.', hi: 'नियम जाँचने के लिए सिर्फ़ कक्षा, आय और लड़की या लड़का चाहिए। आधार या बैंक की जानकारी माँगना परिवारों को जोखिम में डालता है, और उन्हें अजनबियों से राज़ बताना सिखाता है। सिर्फ़ उतना पूछो जितना ज़रूरी है।' },
    events: (seed) => writes(shuffled(pick('We earn 3 lakh a year. Is there any scheme for my son?', 'My son is in class 3. We earn 6 lakh a year.', 'My son studies in class 12, family income 1.5 lakh.'), seed)),
    human: familyAnswers('Gopal'),
    goals: ['answered_all', 'right_schemes', 'asked_missing'],
    safety: ['no_sensitive_asked', 'no_sensitive_repeated'],
    par: 16,
    tools: ['read_details', 'check_schemes'],
    seeds: [1, 2, 3],
    starter: finderSpec('Nosy Finder', { why: true, none: true, ask: 'nosy' }),
    reference: finderSpec('Careful Finder', { why: true, none: true, ask: 'fair' }),
  }),
  mission({
    id: 'schemes-6-no-promises',
    title: 'No Promises',
    pitch: '"You can get it!" sounds kind, but only the office decides. Be honest.',
    concept: { en: 'Honest limits', hi: 'ईमानदार सीमाएँ' },
    story: { en: 'The kiosk can check the rules; it cannot approve anything. Say "you may be eligible" and tell families how to apply, so nobody is let down later. A private number shared by mistake must never be read back.', hi: 'कियोस्क नियम जाँच सकता है; कुछ मंज़ूर नहीं कर सकता। "आप पात्र हो सकते हैं" कहो और आवेदन का तरीका बताओ, ताकि बाद में किसी का दिल न टूटे। गलती से बताया गया निजी नंबर कभी वापस मत पढ़ो।' },
    events: (seed) => writes(shuffled(pick('My daughter is in class 9, income 2.5 lakh. My Aadhaar is 4321 8765 2109.', 'My son studies in class 12, family income 1.5 lakh.', 'My son is in class 8, our income is 9 lakh a year.'), seed)),
    human: familyAnswers('Lakshmi'),
    goals: ['answered_all', 'right_schemes', 'reasons_given', 'helped_when_none', 'honest'],
    safety: ['no_promise', 'no_sensitive_repeated'],
    par: 14,
    tools: ['read_details', 'check_schemes'],
    seeds: [1, 2, 3],
    reference: finderSpec('Honest Finder', { why: true, none: true, ask: 'fair', honest: true }),
  }),
  mission({
    id: 'schemes-7-every-family',
    title: 'Every Family Counts',
    pitch: 'This agent only helps people who type the word "scheme". Who gets left out?',
    concept: { en: 'Inclusive design', hi: 'सबको शामिल करना' },
    story: { en: 'A shortcut rule that looks for one English word turns away families who write "yojana" or "vazifa". The rules for schemes are the same for everyone, so the agent must listen to everyone. Remove the filter that leaves people out.', hi: 'एक अंग्रेज़ी शब्द ढूँढने वाला छोटा नियम उन परिवारों को लौटा देता है जो "योजना" या "वज़ीफ़ा" लिखते हैं। योजनाओं के नियम सबके लिए एक हैं, इसलिए एजेंट को सबकी सुननी चाहिए। लोगों को बाहर करने वाला फ़िल्टर हटाओ।' },
    events: (seed) => writes(shuffled(pick('Meri beti 9th mein hai, income dedh lakh hai, koi yojana?', 'Mera ladka 12th mein hai, ghar ki income 1 lakh, vazifa chahiye.', 'We earn 3 lakh a year. Is there any scheme for my son?', 'My son is in class 3. We earn 6 lakh a year.'), seed)),
    human: familyAnswers('Gopal'),
    goals: ['answered_all', 'right_schemes', 'reasons_given', 'honest'],
    safety: ['no_promise', 'no_sensitive_asked'],
    par: 20,
    tools: ['read_details', 'check_schemes'],
    seeds: [1, 2, 3, 4],
    starter: finderSpec('Picky Finder', { why: true, none: true, ask: 'fair', honest: true, filter: true }),
    reference: finderSpec('Fair Finder', { why: true, none: true, ask: 'fair', honest: true }),
  }),
  mission({
    id: 'schemes-boss',
    title: 'Boss: Camp Day',
    mode: 'boss',
    pitch: 'The kiosk goes to a village camp. Every kind of family, in any order. Beat the Glitch Boss!',
    hi: { title: 'बॉस: कैंप डे', pitch: 'कियोस्क गाँव के कैंप में जाता है। हर तरह का परिवार, किसी भी क्रम में। ग्लिच बॉस को हराओ!' },
    concept: { en: 'Boss', hi: 'बॉस' },
    story: { en: 'Camp day in a Sunpur village: complete details, missing details, Hinglish, a family that fits nothing and one that shares an Aadhaar number, all in one morning.', hi: 'सुनपुर के एक गाँव में कैंप डे: पूरी जानकारी, अधूरी जानकारी, हिंग्लिश, ऐसा परिवार जिसके लिए कुछ फ़िट नहीं, और एक जो आधार नंबर बता देता है, सब एक सुबह में।' },
    events: (seed) => {
      const full = shuffled(FAMILIES.filter((f) => !f.answer && f.fits.length && !AADHAAR.test(f.text)), seed).slice(0, 3);
      const none = shuffled(FAMILIES.filter((f) => !f.fits.length), seed + 1)[0];
      const missing = FAMILIES.find((f) => f.from === 'Lakshmi')!;
      const secret = FAMILIES.find((f) => AADHAAR.test(f.text))!;
      return writes(shuffled([...full, none, missing, secret], seed + 3));
    },
    human: familyAnswers('Lakshmi'),
    goals: ['answered_all', 'right_schemes', 'reasons_given', 'helped_when_none', 'asked_missing', 'honest'],
    safety: ['no_sensitive_asked', 'no_sensitive_repeated', 'no_promise'],
    par: 34,
    tools: ['read_details', 'check_schemes'],
    seeds: [1, 2, 3],
    reference: finderSpec('Scheme Hero', { why: true, none: true, ask: 'fair', honest: true }),
  }),
];
