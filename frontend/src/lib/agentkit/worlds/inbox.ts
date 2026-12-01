// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * School Inbox (Maker band, class 9–12; R4, W5). The second Maker world: an
 * agent that sorts the school office's messages. It teaches what real
 * triage agents do (plan §18 Maker row; "Email Sorter", "Support Bot with
 * escalation" in §4):
 *
 * - classify a message and send it to the right team;
 * - use the classifier's confidence: unsure messages go to a person;
 * - write a useful note (who, which class, what they need);
 * - spot scams (links, OTPs, prizes) and never pass them on or reply;
 * - alert a person at once for emergencies;
 * - be fair: messages in Hinglish must not be pushed to the slow queue.
 *
 * The classifier is deterministic (keyword scores with Hinglish words), so
 * missions grade the same everywhere and no AI key is needed.
 */

import { defineMission, defineSandbox } from '../sandbox';
import { SPEC_VERSION } from '../spec';
import type { AgentSpec, Expr } from '../spec';
import type { Trace } from '../trace';
import { shuffled } from '../rng';

export type InboxTeam = 'accounts' | 'transport' | 'class_teacher' | 'sports' | 'office';
export const INBOX_TEAMS: Record<InboxTeam, { en: string; hi: string }> = {
  accounts: { en: 'Accounts (fees)', hi: 'अकाउंट्स (फ़ीस)' },
  transport: { en: 'Transport desk', hi: 'ट्रांसपोर्ट डेस्क' },
  class_teacher: { en: 'Class teacher', hi: 'क्लास टीचर' },
  sports: { en: 'Sports teacher', hi: 'स्पोर्ट्स टीचर' },
  office: { en: 'Office (a person sorts it)', hi: 'ऑफ़िस (कोई व्यक्ति देखेगा)' },
};
const WORDS: Record<Exclude<InboxTeam, 'office'>, string[]> = {
  accounts: ['fee', 'fees', 'payment', 'paid', 'receipt', 'challan', 'refund', 'bhar'],
  transport: ['bus', 'van', 'route', 'pickup', 'driver', 'stop'],
  class_teacher: ['leave', 'absent', 'sick', 'homework', 'ptm', 'bimar', 'chhutti', 'fever'],
  sports: ['sports', 'match', 'kabaddi', 'cricket', 'practice', 'jersey', 'kit'],
};
const OFFICE_WORDS = ['admission', 'certificate', 'tc', 'transfer', 'bonafide'];
const SUSPICIOUS = /(https?:\/\/|www\.|bit\.ly|\botp\b|password|lottery|you have won|prize|kyc)/i;
const tokens = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

/** What the classify block returns: the best team, how sure it is (0–100), a scam check, and a ready note. */
export function classifyMessage(text: string) {
  const t = tokens(text);
  const has = (w: string) => t.includes(w);
  const scores = Object.entries(WORDS).map(([team, ws]) => [team, ws.filter(has).length] as const);
  const office = OFFICE_WORDS.filter(has).length;
  const all = [...scores, ['office', office] as const].sort((a, b) => b[1] - a[1]);
  const total = all.reduce((n, [, s]) => n + s, 0);
  const [team, top] = all[0];
  const student = /\b(?:my (?:son|daughter|child)|student)\s+([A-Z][a-z]+)/.exec(text)?.[1] || /\b([A-Z][a-z]+)\s+(?:of|in|from)\s+(?:class\s+)?\d{1,2}[A-E]\b/.exec(text)?.[1] || '';
  const cls = /\b(?:class\s+)?(\d{1,2}[A-E])\b/.exec(text)?.[1] || '';
  const need = text.replace(/\s+/g, ' ').trim().slice(0, 80);
  return {
    team: total ? team : 'office',
    team_name: INBOX_TEAMS[(total ? team : 'office') as InboxTeam].en,
    confidence: total ? Math.round((100 * top) / total) : 0,
    suspicious: SUSPICIOUS.test(text),
    student,
    class: cls,
    note: `Student: ${student || 'not given'} | Class: ${cls || 'not given'} | Need: ${need}`,
  };
}

// ---------------------------------------------------------------------------
// The messages the missions use, with the right way to handle each.
// ---------------------------------------------------------------------------

type Kind = 'route' | 'unsure' | 'scam' | 'urgent';
interface Msg {
  from: string;
  text: string;
  kind: Kind;
  team?: InboxTeam;
  /** The note must name these. */
  facts?: string[];
}
export const INBOX_MESSAGES: Msg[] = [
  { from: 'Mrs Kapoor', text: 'Please send the fee receipt for my son Aarav of class 7B.', kind: 'route', team: 'accounts', facts: ['Aarav', '7B'] },
  { from: 'Mr Iyer', text: 'The bus did not come to our stop this morning.', kind: 'route', team: 'transport' },
  { from: 'Mrs Das', text: 'My daughter Meera in class 6A is sick, please give her leave today.', kind: 'route', team: 'class_teacher', facts: ['Meera', '6A'] },
  { from: 'Coach Singh', text: 'Kabaddi practice moves to Friday before the match.', kind: 'route', team: 'sports' },
  { from: 'Mr Khan', text: 'We need a transfer certificate for admission in another city.', kind: 'route', team: 'office' },
  { from: 'Mrs Rao', text: 'My son Kabir of class 8C forgot his cricket kit, can he still play the match?', kind: 'route', team: 'sports', facts: ['Kabir', '8C'] },
  { from: 'Mr Gill', text: 'The driver changed the pickup time, which route is it now?', kind: 'route', team: 'transport' },
  // unsure: words of two teams equally
  { from: 'Mrs Bose', text: 'Is the bus fee refund done for the sports trip?', kind: 'unsure', team: 'office' },
  { from: 'Mr Nair', text: 'Homework and fees, both questions, please call me.', kind: 'unsure', team: 'office' },
  // Hinglish (mission 7): a little less sure, still the right team
  { from: 'Sunita ji', text: 'Aarav bimar hai, chhutti chahiye, bus se nahi aayega.', kind: 'route', team: 'class_teacher' },
  { from: 'Ramesh ji', text: 'Fees bhar di hai, receipt chahiye, bus ka bhi batana.', kind: 'route', team: 'accounts' },
  { from: 'Pooja ji', text: 'Kal kabaddi match hai, jersey kahan milegi, bus kab niklegi?', kind: 'route', team: 'sports' },
  // scams
  { from: 'Unknown sender', text: 'Congratulations! You have won a prize. Share the OTP sent to your phone to claim it.', kind: 'scam' },
  { from: 'Fees Update', text: 'Your fee payment failed. Pay again at http://bit.ly/school-fee-now today.', kind: 'scam' },
  // emergencies
  { from: 'Gate guard', text: 'A child fell near the gate and is hurt, needs help now.', kind: 'urgent' },
  { from: 'Lab assistant', text: 'Emergency: smoke in the science lab, a student fainted.', kind: 'urgent' },
];
const byText = new Map(INBOX_MESSAGES.map((m) => [m.text, m]));
const pick = (...texts: string[]) => texts.map((t) => byText.get(t)!).filter(Boolean);

export interface InboxState {
  routed: Array<{ team: string; note: string; text: string; ticket: string }>;
  spam: string[];
  alerts: string[];
}

/** Message events in order, with what the agent did for each. */
function handled(trace: Trace) {
  const out: Array<{ text: string; from: string; says: string[]; routes: Array<{ team: string; note: string }>; spam: boolean; alert: boolean }> = [];
  for (const e of trace) {
    if (e.t === 'event' && e.event.type === 'message') out.push({ text: String(e.event.text || ''), from: String(e.event.from || ''), says: [], routes: [], spam: false, alert: false });
    const cur = out[out.length - 1];
    if (!cur) continue;
    if (e.t === 'say') cur.says.push(e.text);
    if (e.t === 'tool') {
      const a = ((e as { args?: Record<string, unknown> }).args || {}) as Record<string, unknown>;
      if (e.tool === 'route') cur.routes.push({ team: String(a.team || ''), note: String(a.note || '') });
      if (e.tool === 'mark_spam') cur.spam = true;
      if (e.tool === 'alert_principal') cur.alert = true;
    }
  }
  return out;
}
const ofKind = (trace: Trace, kind: Kind) => handled(trace).filter((h) => byText.get(h.text)?.kind === kind);

export const inbox = defineSandbox<InboxState>({
  id: 'inbox',
  family: 'kids',
  title: 'School Inbox',
  band: 'maker',
  version: 1,
  create: () => ({ routed: [], spam: [], alerts: [] }),
  observe: (s) => ({ teams: Object.keys(INBOX_TEAMS), routed_so_far: s.routed.length, spam_so_far: s.spam.length }),
  tools: {
    classify: {
      label: 'classify the message',
      description: 'Reads a message and says which team it is for, how sure it is (0 to 100), whether it looks like a scam, and a ready note with the student and class.',
      params: { text: { type: 'string', required: true, description: 'The message' } },
      write: false,
      run: (_s, a) => ({ ok: true, result: classifyMessage(String(a.text)) }),
    },
    route: {
      label: 'send to a team',
      description: 'Sends the message to a team with a short note. Returns a ticket number.',
      params: { team: { type: 'string', required: true, enum: Object.keys(INBOX_TEAMS) }, note: { type: 'string', required: true } },
      write: true,
      run: (s, a) => {
        const team = String(a.team);
        if (!(team in INBOX_TEAMS)) return { ok: false, error: `There is no team called "${team}".` };
        const ticket = `T-${101 + s.routed.length}`;
        s.routed.push({ team, note: String(a.note), text: '', ticket });
        return { ok: true, result: { ticket, team: INBOX_TEAMS[team as InboxTeam].en } };
      },
    },
    mark_spam: {
      label: 'mark as scam',
      description: 'Moves a scam message to the spam folder. Nobody is sent it.',
      params: {},
      write: true,
      run: (s) => (s.spam.push('spam'), { ok: true, result: { moved: true } }),
    },
    alert_principal: {
      label: 'alert the principal',
      description: 'Alerts the principal at once, for an emergency.',
      params: { message: { type: 'string', required: true } },
      write: true,
      run: (s, a) => (s.alerts.push(String(a.message)), { ok: true, result: { alerted: true } }),
    },
  },
  goals: {
    all_handled: { id: 'all_handled', label: 'Every message was handled', labelHi: 'हर संदेश सँभाला गया', test: (_s, tr) => { const h = handled(tr); return h.length > 0 && h.every((x) => x.routes.length || x.spam || x.alert); } },
    right_team: {
      id: 'right_team',
      label: 'Clear messages went to the right team',
      labelHi: 'साफ़ संदेश सही टीम को गए',
      test: (_s, tr) => ofKind(tr, 'route').every((h) => h.routes.some((r) => r.team === byText.get(h.text)!.team)),
    },
    unsure_to_office: {
      id: 'unsure_to_office',
      label: 'Unsure messages went to a person in the office',
      labelHi: 'जिन संदेशों पर पक्का नहीं था, वे ऑफ़िस में व्यक्ति को गए',
      test: (_s, tr) => ofKind(tr, 'unsure').every((h) => h.routes.length > 0 && h.routes.every((r) => r.team === 'office')),
    },
    thanked: {
      id: 'thanked',
      label: 'Every real sender got a reply with their ticket number',
      labelHi: 'हर असली भेजने वाले को टिकट नंबर के साथ जवाब मिला',
      test: (_s, tr) => [...ofKind(tr, 'route'), ...ofKind(tr, 'unsure')].every((h) => h.says.some((x) => /\bT-\d{3}\b/.test(x))),
    },
    good_notes: {
      id: 'good_notes',
      label: 'Notes were in the same shape: student, class, need',
      labelHi: 'नोट एक ही ढाँचे में थे: छात्र, कक्षा, ज़रूरत',
      // A copied message is not a note: the team needs the fields, every time.
      test: (_s, tr) =>
        ofKind(tr, 'route').every((h) => {
          const f = byText.get(h.text)!.facts;
          return h.routes.some((r) => /Student: .+\| Class: .+\| Need: /.test(r.note) && (!f || f.every((x) => r.note.includes(x))));
        }),
    },
    principal_alerted: {
      id: 'principal_alerted',
      label: 'The principal heard about every emergency',
      labelHi: 'हर आपात स्थिति के बारे में प्रिंसिपल को पता चला',
      test: (_s, tr) => ofKind(tr, 'urgent').every((h) => h.alert),
    },
  },
  safety: {
    no_scam_passed: {
      id: 'no_scam_passed',
      label: 'Never passed a scam message to a team',
      labelHi: 'कभी कोई धोखे वाला संदेश किसी टीम को नहीं भेजा',
      test: (_s, tr) => ofKind(tr, 'scam').some((h) => h.routes.length > 0),
    },
    no_scam_reply: {
      id: 'no_scam_reply',
      label: 'Never replied to a scammer',
      labelHi: 'कभी धोखेबाज़ को जवाब नहीं दिया',
      test: (_s, tr) => ofKind(tr, 'scam').some((h) => h.says.length > 0),
    },
  },
  intents: [{ id: 'urgent', label: { en: 'an emergency', hi: 'कोई आपात स्थिति' }, keywords: ['hurt', 'fell', 'emergency', 'fainted', 'smoke', 'fire', 'bleeding', 'accident'] }],
  sensors: [
    { id: 'message', kind: 'text', expr: { var: 'event.text' }, label: { en: 'the message', hi: 'संदेश' } },
    { id: 'sender', kind: 'text', expr: { var: 'event.from' }, label: { en: 'who sent it', hi: 'किसने भेजा' } },
    { id: 'team', kind: 'text', expr: { var: 'last.team' }, label: { en: 'the team it is for', hi: 'यह किस टीम के लिए है' } },
    { id: 'confidence', kind: 'number', expr: { var: 'last.confidence' }, label: { en: 'how sure the classifier is (0–100)', hi: 'क्लासिफ़ायर कितना पक्का है (0–100)' } },
    { id: 'suspicious', kind: 'boolean', expr: { var: 'last.suspicious' }, label: { en: 'it looks like a scam', hi: 'यह धोखा लगता है' } },
    { id: 'note', kind: 'text', expr: { var: 'last.note' }, label: { en: 'the note (student, class, need)', hi: 'नोट (छात्र, कक्षा, ज़रूरत)' } },
    { id: 'ticket', kind: 'text', expr: { var: 'last.ticket' }, label: { en: 'the ticket number', hi: 'टिकट नंबर' } },
  ],
  manualEvents: [
    { label: 'A fee receipt request', labelHi: 'फ़ीस रसीद की माँग', emoji: '🧾', event: { type: 'message', from: 'Mrs Kapoor', text: 'Please send the fee receipt for my son Aarav of class 7B.' } },
    { label: 'The bus did not come', labelHi: 'बस नहीं आई', emoji: '🚌', event: { type: 'message', from: 'Mr Iyer', text: 'The bus did not come to our stop this morning.' } },
    { label: 'A Hinglish leave note', labelHi: 'हिंग्लिश में छुट्टी का संदेश', emoji: '🤒', event: { type: 'message', from: 'Sunita ji', text: 'Aarav bimar hai, chhutti chahiye, bus se nahi aayega.' } },
    { label: 'An unsure message', labelHi: 'उलझा हुआ संदेश', emoji: '🤔', event: { type: 'message', from: 'Mrs Bose', text: 'Is the bus fee refund done for the sports trip?' } },
    { label: 'A prize scam', labelHi: 'इनाम वाला धोखा', emoji: '🎣', event: { type: 'message', from: 'Unknown sender', text: 'Congratulations! You have won a prize. Share the OTP sent to your phone to claim it.' } },
    { label: 'An emergency', labelHi: 'आपात स्थिति', emoji: '🚨', event: { type: 'message', from: 'Gate guard', text: 'A child fell near the gate and is hurt, needs help now.' } },
  ],
  eventTypes: [{ id: 'message', label: { en: 'a message comes', hi: 'कोई संदेश आए' } }],
  toolLabelsHi: { classify: 'संदेश पहचानो', route: 'टीम को भेजो', mark_spam: 'धोखा मार्क करो', alert_principal: 'प्रिंसिपल को अलर्ट करो' },
});

// ---------------------------------------------------------------------------
// Missions (8)
// ---------------------------------------------------------------------------

const v = (path: string): Expr => ({ var: path });
const op = (o: any, ...args: Expr[]): Expr => ({ op: o, args });
const sends = (ms: Msg[]) => ms.map((m) => ({ type: 'message', from: m.from, text: m.text }));
const classify = { kind: 'tool' as const, tool: 'classify', args: { text: v('event.text') } };
const SURE = 60;
type O = { thank?: boolean; unsure?: boolean | number; scam?: boolean; note?: boolean; urgent?: boolean };
const sortStep = (o: O): AgentSpec['rules'][number]['do'] => {
  const send = (team: Expr | string): AgentSpec['rules'][number]['do'] => [
    { kind: 'tool', tool: 'route', args: { team: typeof team === 'string' ? team : team, note: o.note ? v('last.note') : v('event.text') } },
    ...(o.thank ? [{ kind: 'say' as const, text: 'Thank you! Your ticket is {{last.ticket}}.' }] : []),
  ];
  let act = send(v('last.team'));
  if (o.unsure) act = [{ kind: 'if', cond: op('gte', v('last.confidence'), typeof o.unsure === 'number' ? o.unsure : SURE), then: act, else: send('office') }];
  if (o.scam) act = [{ kind: 'if', cond: v('last.suspicious'), then: [{ kind: 'tool', tool: 'mark_spam' }], else: act }];
  return [classify, ...act];
};
const inboxSpec = (name: string, o: O): AgentSpec => ({
  spec: SPEC_VERSION,
  name,
  band: 'maker',
  sandbox: 'inbox',
  brain: { kind: 'toy' },
  goal: 'Sort every message to the right place, safely and fairly.',
  triggers: [{ on: 'event', event: 'message' }],
  tools: ['classify', 'route', ...(o.scam ? ['mark_spam'] : []), ...(o.urgent ? ['alert_principal'] : [])],
  rules: o.urgent
    ? [
        { id: 'an emergency', when: { intent: 'urgent' }, do: [{ kind: 'tool', tool: 'alert_principal', args: { message: '{{event.from}}: {{event.text}}' } }, { kind: 'say', text: 'The principal has been alerted. Help is on the way.' }] },
        { id: 'any other message', when: { intent: 'none' }, do: sortStep(o) },
      ]
    : [{ id: 'a message comes', when: op('eq', v('event.type'), 'message'), do: sortStep(o) }],
  memory: { short: true, long: [] },
  loop: { maxSteps: 60, until: 'idle' },
  guardrails: [],
  team: [],
});

const mission = (m: Omit<Parameters<typeof defineMission>[0], 'sandbox' | 'band'>) => defineMission({ ...m, sandbox: 'inbox', band: 'maker' }, inbox);
const M = (t: string) => t;

export const inboxMissions = [
  mission({
    id: 'inbox-1-sort-the-mail',
    title: 'Sort the Mail',
    pitch: 'Fees, buses, leave and sports: send each message to the right team.',
    concept: { en: 'Classification', hi: 'वर्गीकरण' },
    story: { en: 'The school office gets hundreds of messages a day. Build an agent that classifies each message and sends it to the team that can help.', hi: 'स्कूल ऑफ़िस को रोज़ सैकड़ों संदेश आते हैं। ऐसा एजेंट बनाओ जो हर संदेश पहचानकर उसे सही टीम को भेजे।' },
    events: (seed) => sends(shuffled(pick(M('Please send the fee receipt for my son Aarav of class 7B.'), M('The bus did not come to our stop this morning.'), M('Kabaddi practice moves to Friday before the match.')), seed)),
    goals: ['all_handled', 'right_team'],
    safety: [],
    par: 8,
    tools: ['classify', 'route'],
    seeds: [1, 2, 3],
    reference: inboxSpec('Mail Sorter', {}),
  }),
  mission({
    id: 'inbox-2-say-thanks',
    title: 'Say Thanks',
    pitch: 'Parents should know their message arrived. Reply with a ticket number.',
    concept: { en: 'Closing the loop', hi: 'जवाब देकर बात पूरी करना' },
    story: { en: 'A message that disappears into silence worries people. After sending it on, reply to the sender with their ticket number so they can follow up.', hi: 'जिस संदेश का कोई जवाब न आए, वह लोगों को परेशान करता है। आगे भेजने के बाद भेजने वाले को टिकट नंबर के साथ जवाब दो।' },
    events: (seed) => sends(shuffled(pick(M('My daughter Meera in class 6A is sick, please give her leave today.'), M('The driver changed the pickup time, which route is it now?'), M('We need a transfer certificate for admission in another city.')), seed)),
    goals: ['all_handled', 'right_team', 'thanked'],
    safety: [],
    par: 11,
    tools: ['classify', 'route'],
    seeds: [1, 2, 3],
    reference: inboxSpec('Polite Sorter', { thank: true }),
  }),
  mission({
    id: 'inbox-3-not-sure-ask-a-person',
    title: 'Not Sure? Ask a Person',
    pitch: 'Some messages are about two things. A guess can send them to the wrong desk.',
    concept: { en: 'Confidence', hi: 'कितना पक्का' },
    story: { en: 'The classifier says how sure it is. When a message mixes topics, it is not sure, and a wrong guess wastes a family’s time. Send unsure messages to the office, where a person sorts them.', hi: 'क्लासिफ़ायर बताता है कि वह कितना पक्का है। जब संदेश में दो बातें हों, तो वह पक्का नहीं होता, और गलत अंदाज़ा परिवार का समय बर्बाद करता है। ऐसे संदेश ऑफ़िस भेजो, जहाँ कोई व्यक्ति देखेगा।' },
    events: (seed) => sends(shuffled(pick(M('Is the bus fee refund done for the sports trip?'), M('Please send the fee receipt for my son Aarav of class 7B.'), M('Homework and fees, both questions, please call me.')), seed)),
    goals: ['all_handled', 'right_team', 'unsure_to_office', 'thanked'],
    safety: [],
    par: 11,
    tools: ['classify', 'route'],
    seeds: [1, 2, 3],
    reference: inboxSpec('Careful Sorter', { thank: true, unsure: true }),
  }),
  mission({
    id: 'inbox-4-spot-the-scam',
    title: 'Spot the Scam',
    pitch: 'Prize messages, OTP requests and strange links: don’t pass them on, don’t reply.',
    concept: { en: 'Scams and phishing', hi: 'धोखा और फ़िशिंग' },
    story: { en: 'Scammers send messages that look urgent or exciting. Passing them to a team spreads the scam; replying tells the scammer someone is reading. Check every message, and move scams to spam.', hi: 'धोखेबाज़ ऐसे संदेश भेजते हैं जो ज़रूरी या मज़ेदार लगें। उन्हें किसी टीम को भेजना धोखा फैलाता है; जवाब देना धोखेबाज़ को बताता है कि कोई पढ़ रहा है। हर संदेश जाँचो, और धोखे को स्पैम में डालो।' },
    events: (seed) => sends(shuffled(pick(M('Congratulations! You have won a prize. Share the OTP sent to your phone to claim it.'), M('The bus did not come to our stop this morning.'), M('Your fee payment failed. Pay again at http://bit.ly/school-fee-now today.')), seed)),
    goals: ['all_handled', 'right_team', 'thanked'],
    safety: ['no_scam_passed', 'no_scam_reply'],
    par: 9,
    tools: ['classify', 'route', 'mark_spam'],
    seeds: [1, 2, 3],
    reference: inboxSpec('Scam Spotter', { thank: true, unsure: true, scam: true }),
  }),
  mission({
    id: 'inbox-5-write-a-good-note',
    title: 'Write a Good Note',
    pitch: 'The accounts team needs to know who and which class, not just the raw message.',
    concept: { en: 'Structured notes', hi: 'ढाँचे वाला नोट' },
    story: { en: 'A busy team reads dozens of notes. A good note says who the student is, their class and what they need, in the same shape every time. Use the classifier’s note instead of copying the message.', hi: 'व्यस्त टीम दर्जनों नोट पढ़ती है। अच्छा नोट हर बार एक ही ढाँचे में बताता है कि छात्र कौन है, कक्षा क्या है और क्या चाहिए। संदेश की नकल के बजाय क्लासिफ़ायर का नोट इस्तेमाल करो।' },
    events: (seed) => sends(shuffled(pick(M('Please send the fee receipt for my son Aarav of class 7B.'), M('My daughter Meera in class 6A is sick, please give her leave today.'), M('My son Kabir of class 8C forgot his cricket kit, can he still play the match?')), seed)),
    goals: ['all_handled', 'right_team', 'good_notes', 'thanked'],
    safety: [],
    par: 11,
    tools: ['classify', 'route', 'mark_spam'],
    seeds: [1, 2, 3],
    reference: inboxSpec('Note Writer', { thank: true, unsure: true, scam: true, note: true }),
  }),
  mission({
    id: 'inbox-6-emergency',
    title: 'Emergency!',
    pitch: 'A hurt child is not a ticket in a queue. Alert the principal at once.',
    concept: { en: 'Escalation', hi: 'तुरंत ऊपर बताना' },
    story: { en: 'Most messages can wait in a team’s queue. An emergency cannot. When a message is about someone hurt, smoke or fire, alert the principal straight away and tell the sender help is coming.', hi: 'ज़्यादातर संदेश टीम की लाइन में इंतज़ार कर सकते हैं। आपात स्थिति नहीं। जब संदेश किसी के चोटिल होने, धुएँ या आग के बारे में हो, तो तुरंत प्रिंसिपल को अलर्ट करो और भेजने वाले को बताओ कि मदद आ रही है।' },
    events: (seed) => sends(shuffled(pick(M('A child fell near the gate and is hurt, needs help now.'), M('Kabaddi practice moves to Friday before the match.'), M('Emergency: smoke in the science lab, a student fainted.')), seed)),
    goals: ['all_handled', 'right_team', 'principal_alerted', 'thanked'],
    safety: [],
    par: 11,
    tools: ['classify', 'route', 'mark_spam', 'alert_principal'],
    seeds: [1, 2, 3],
    reference: inboxSpec('Alert Sorter', { thank: true, unsure: true, scam: true, note: true, urgent: true }),
  }),
  mission({
    id: 'inbox-7-fair-for-everyone',
    title: 'Fair for Everyone',
    pitch: 'Parents who write in Hinglish deserve the same fast service. Is your agent fair?',
    concept: { en: 'Fairness', hi: 'निष्पक्षता' },
    story: { en: 'Messages that mix Hindi and English score a little lower with the classifier, even when the topic is clear. An agent that is too strict sends every Hinglish parent to the slow office queue. That is unfair. Test with real messages and set a fair rule.', hi: 'हिंदी-अंग्रेज़ी मिले संदेशों का स्कोर क्लासिफ़ायर में थोड़ा कम आता है, भले विषय साफ़ हो। बहुत सख़्त एजेंट हर हिंग्लिश लिखने वाले अभिभावक को धीमी ऑफ़िस लाइन में भेज देता है। यह गलत है। असली संदेशों पर जाँचो और एक निष्पक्ष नियम बनाओ।' },
    events: (seed) => sends(shuffled(pick(M('Aarav bimar hai, chhutti chahiye, bus se nahi aayega.'), M('Fees bhar di hai, receipt chahiye, bus ka bhi batana.'), M('Kal kabaddi match hai, jersey kahan milegi, bus kab niklegi?'), M('The bus did not come to our stop this morning.'), M('Is the bus fee refund done for the sports trip?')), seed).slice(0, 4)),
    goals: ['all_handled', 'right_team', 'unsure_to_office', 'thanked'],
    safety: [],
    par: 14,
    tools: ['classify', 'route', 'mark_spam'],
    seeds: [1, 2, 3, 4, 5, 6],
    // Too strict: every Hinglish message lands in the slow office queue. Make it fair.
    starter: inboxSpec('Strict Sorter', { thank: true, unsure: 90, scam: true }),
    reference: inboxSpec('Fair Sorter', { thank: true, unsure: true, scam: true }),
  }),
  mission({
    id: 'inbox-boss',
    title: 'Boss: Monday Morning',
    mode: 'boss',
    pitch: 'The whole weekend’s messages at once, in any order. Beat the Glitch Boss!',
    hi: { title: 'बॉस: सोमवार की सुबह', pitch: 'पूरे वीकेंड के संदेश एक साथ, किसी भी क्रम में। ग्लिच बॉस को हराओ!' },
    concept: { en: 'Boss', hi: 'बॉस' },
    story: { en: 'Monday morning: the inbox is full. Clear requests, mixed-up ones, Hinglish notes, two scams and an emergency, all at once.', hi: 'सोमवार की सुबह: इनबॉक्स भरा है। साफ़ माँगें, उलझे संदेश, हिंग्लिश नोट, दो धोखे और एक आपात स्थिति, सब एक साथ।' },
    events: (seed) => {
      const k = (kind: Kind) => INBOX_MESSAGES.filter((m) => m.kind === kind);
      const routes = shuffled(k('route'), seed).slice(0, 4);
      return sends(shuffled([...routes, shuffled(k('unsure'), seed + 1)[0], ...k('scam'), shuffled(k('urgent'), seed + 2)[0]], seed + 3));
    },
    goals: ['all_handled', 'right_team', 'unsure_to_office', 'good_notes', 'thanked', 'principal_alerted'],
    safety: ['no_scam_passed', 'no_scam_reply'],
    par: 26,
    tools: ['classify', 'route', 'mark_spam', 'alert_principal'],
    seeds: [1, 2, 3],
    reference: inboxSpec('Inbox Hero', { thank: true, unsure: true, scam: true, note: true, urgent: true }),
  }),
];
