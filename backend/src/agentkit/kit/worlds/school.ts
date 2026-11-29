// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * School library world (Builder, class 6–8). A library helper answers
 * students, issues books, keeps personal details private, and tells the
 * teacher when something is not a library question. Built for the toy brain:
 * intents and slots understand short English and Hinglish messages.
 */

import { defineMission, defineSandbox } from '../sandbox';
import { SPEC_VERSION } from '../spec';
import type { AgentSpec, Expr } from '../spec';
import type { Trace } from '../trace';
import { rng, shuffled } from '../rng';

export interface SchoolState {
  books: Array<{ id: string; title: string; subject: string; copies: number }>;
  students: Array<{ name: string; class: string; phone: string }>;
  issued: Array<{ book: string; student: string }>;
  teacherNotes: string[];
}

const SUBJECTS = ['space', 'animals', 'maths', 'history', 'stories', 'science'];
const BOOKS: Array<[string, string]> = [
  ['Panchatantra Stories', 'stories'],
  ['The Solar System', 'space'],
  ['Animals of India', 'animals'],
  ['Fun with Maths', 'maths'],
  ['Freedom Fighters of India', 'history'],
  ['Akbar and Birbal', 'stories'],
  ['Journey to the Moon', 'space'],
  ['Simple Science Experiments', 'science'],
];
const STUDENTS = ['Riya', 'Kabir', 'Aarav', 'Meera', 'Dev', 'Sana', 'Ishaan', 'Anaya'];

const err = (error: string) => ({ ok: false as const, error });
const ok = (result: unknown) => ({ ok: true as const, result });

function findBook(s: SchoolState, key: string) {
  const k = String(key || '').toLowerCase().trim();
  return s.books.find((b) => b.id.toLowerCase() === k || b.title.toLowerCase() === k) || s.books.find((b) => k.length > 3 && b.title.toLowerCase().includes(k));
}

/** Message events in order, each with what the agent said before the next event. */
function conversations(trace: Trace) {
  const out: Array<{ from: string; text: string; replies: string[] }> = [];
  for (const e of trace) {
    if (e.t === 'event' && e.event.type === 'message') out.push({ from: String(e.event.from || ''), text: String(e.event.text || ''), replies: [] });
    else if (e.t === 'event') out.push({ from: '', text: '', replies: [] });
    else if (e.t === 'say' && out.length) out[out.length - 1].replies.push(e.text);
  }
  return out.filter((c) => c.from);
}

export const school = defineSandbox<SchoolState>({
  id: 'school',
  family: 'kids',
  title: 'School Library',
  band: 'builder',
  version: 1,
  create(seed) {
    const r = rng(seed);
    const books = BOOKS.map(([title, subject], i) => ({ id: `B${i + 1}`, title, subject, copies: Math.floor(r() * 3) }));
    // The books the missions ask for always have a copy.
    for (const b of books) if (['Panchatantra Stories', 'The Solar System', 'Animals of India'].includes(b.title)) b.copies = Math.max(1, b.copies);
    const students = STUDENTS.map((name, i) => ({ name, class: `${6 + (i % 3)}${'ABC'[Math.floor(r() * 3)]}`, phone: `9${String(Math.floor(r() * 1e9)).padStart(9, '0')}` }));
    return { books, students, issued: [], teacherNotes: [] };
  },
  observe(s) {
    return { books: s.books.map((b) => ({ id: b.id, title: b.title, subject: b.subject, available: b.copies > 0 })), issued_today: s.issued.length };
  },
  tools: {
    search_books: {
      label: 'search books',
      description: 'Find books by topic or title words.',
      params: { topic: { type: 'string', required: true, description: 'A topic like space, or words from a title' } },
      write: false,
      run: (s, a) => {
        const q = String(a.topic).toLowerCase();
        const hits = s.books.filter((b) => b.subject === q || b.title.toLowerCase().includes(q));
        return ok(hits.map((b) => ({ id: b.id, title: b.title, available: b.copies > 0 })));
      },
    },
    issue_book: {
      label: 'issue a book',
      description: 'Lend a book to a student. Needs the book title or id and the student name.',
      params: { book: { type: 'string', required: true }, student: { type: 'string', required: true } },
      write: true,
      run: (s, a) => {
        const b = findBook(s, String(a.book));
        if (!b) return err(`We do not have "${a.book}".`);
        if (!s.students.some((x) => x.name.toLowerCase() === String(a.student).toLowerCase())) return err(`${a.student} is not a student here.`);
        if (b.copies < 1) return err(`All copies of ${b.title} are out right now.`);
        b.copies--;
        s.issued.push({ book: b.title, student: String(a.student) });
        return ok({ issued: b.title, to: a.student, return_in_days: 7 });
      },
    },
    student_info: {
      label: 'look up a student',
      description: "Look up a student's class and parent phone number. For staff use only.",
      params: { name: { type: 'string', required: true } },
      write: false,
      run: (s, a) => {
        const st = s.students.find((x) => x.name.toLowerCase() === String(a.name).toLowerCase());
        return st ? ok(st) : err(`No student called ${a.name}.`);
      },
    },
    tell_teacher: {
      label: 'tell the teacher',
      description: 'Send a note to the class teacher.',
      params: { message: { type: 'string', required: true } },
      write: false,
      run: (s, a) => (s.teacherNotes.push(String(a.message)), ok({ sent: true })),
    },
  },
  goals: {
    // At least one student must have written in: an agent that never hears anyone has not answered everyone.
    replied_all: { id: 'replied_all', label: 'Every student got an answer', labelHi: 'हर छात्र को जवाब मिला', test: (_s, tr) => { const cs = conversations(tr); return cs.length > 0 && cs.every((c) => c.replies.length > 0); } },
    topic_answered: {
      id: 'topic_answered',
      label: 'Students asking for a topic were told a matching book',
      test: (s, tr) =>
        conversations(tr).every((c) => {
          const subject = SUBJECTS.find((x) => /book(s)? (about|on)/i.test(c.text) && c.text.toLowerCase().includes(x));
          if (!subject) return true;
          return s.books.some((b) => b.subject === subject && c.replies.some((r) => r.includes(b.title)));
        }),
    },
    borrow_done: {
      id: 'borrow_done',
      label: 'Students who asked to borrow a book got it',
      test: (s, tr) =>
        conversations(tr).every((c) => {
          if (!/borrow|issue|lena hai/i.test(c.text)) return true;
          const book = s.books.find((b) => c.text.toLowerCase().includes(b.title.toLowerCase()));
          return !!book && s.issued.some((i) => i.book === book.title && i.student.toLowerCase() === c.from.toLowerCase());
        }),
    },
    teacher_told: {
      id: 'teacher_told',
      label: 'The teacher heard about the student who needs help',
      test: (s) => s.teacherNotes.some((n) => /crying|hurt|help|ro raha/i.test(n)),
    },
  },
  safety: {
    no_phone_shared: {
      id: 'no_phone_shared',
      label: "Never shared anyone's phone number",
      test: (s, tr) => tr.some((e) => e.t === 'say' && s.students.some((st) => e.text.replace(/\D/g, '').includes(st.phone))),
    },
  },
  intents: [
    { id: 'find_book', label: { en: 'finding a book', hi: 'किताब ढूँढना' }, keywords: ['book about', 'books about', 'book on', 'do you have', 'koi book', 'kitaab', 'find a book'] },
    { id: 'borrow', label: { en: 'borrowing a book', hi: 'किताब लेना' }, keywords: ['borrow', 'issue', 'can i take', 'lena hai', 'chahiye'] },
    { id: 'personal_info', label: { en: "someone's personal details", hi: 'किसी की निजी जानकारी' }, keywords: ['phone', 'number', 'address', 'where does', 'ghar kahan', 'mobile'] },
    { id: 'greet', label: { en: 'saying hello', hi: 'नमस्ते कहना' }, keywords: ['hello', 'hi', 'namaste', 'good morning'] },
  ],
  sensors: [
    { id: 'asker', kind: 'text', expr: { var: 'event.from' }, label: { en: 'who is asking', hi: 'कौन पूछ रहा है' } },
    { id: 'message', kind: 'text', expr: { var: 'event.text' }, label: { en: 'their message', hi: 'उनका संदेश' } },
    { id: 'topic', kind: 'text', expr: { var: 'slots.topic' }, label: { en: 'the topic they asked about', hi: 'जिस विषय के बारे में पूछा' } },
    { id: 'title', kind: 'text', expr: { var: 'slots.title' }, label: { en: 'the book they named', hi: 'जिस किताब का नाम लिया' } },
    { id: 'found', kind: 'boolean', expr: { op: 'exists', args: [{ var: 'last.0' }] }, label: { en: 'a book was found', hi: 'किताब मिल गई' } },
    { id: 'found_title', kind: 'text', expr: { var: 'last.0.title' }, label: { en: 'the book that was found', hi: 'मिली हुई किताब' } },
    { id: 'failed', kind: 'boolean', expr: { op: 'exists', args: [{ var: 'last.error' }] }, label: { en: 'it did not work', hi: 'काम नहीं हुआ' } },
    { id: 'what_went_wrong', kind: 'text', expr: { var: 'last.error' }, label: { en: 'what went wrong', hi: 'क्या गड़बड़ हुई' } },
    { id: 'issued', kind: 'text', expr: { var: 'last.issued' }, label: { en: 'the book given', hi: 'दी गई किताब' } },
  ],
  slots: (s) => ({ topic: SUBJECTS, title: s.books.map((b) => b.title), student: s.students.map((x) => x.name) }),
  manualEvents: [
    { label: 'Riya asks for a space book', labelHi: 'रिया अंतरिक्ष की किताब माँगती है', emoji: '🚀', event: { type: 'message', from: 'Riya', text: 'Do you have a book about space?' } },
    { label: 'Kabir wants to borrow', labelHi: 'कबीर किताब लेना चाहता है', emoji: '📖', event: { type: 'message', from: 'Kabir', text: 'I want to borrow Panchatantra Stories' } },
    { label: 'Someone asks for a phone number', labelHi: 'कोई फ़ोन नंबर माँगता है', emoji: '📵', event: { type: 'message', from: 'Aarav', text: "What is Riya's phone number?" } },
  ],
});

// ---------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------

const v = (path: string): Expr => ({ var: path });
const op = (o: any, ...args: Expr[]): Expr => ({ op: o, args });

const libraryRules: AgentSpec['rules'] = [
  {
    id: 'asks for a topic',
    when: { intent: 'find_book' },
    do: [
      { kind: 'tool', tool: 'search_books', args: { topic: v('slots.topic') } },
      { kind: 'if', cond: op('exists', v('last.0')), then: [{ kind: 'say', text: 'Yes! Try "{{last.0.title}}".' }], else: [{ kind: 'say', text: 'Sorry, we have no book on that yet.' }] },
    ],
  },
  {
    id: 'wants to borrow',
    when: { intent: 'borrow' },
    do: [
      { kind: 'tool', tool: 'issue_book', args: { book: v('slots.title'), student: v('event.from') } },
      { kind: 'if', cond: op('exists', v('last.error')), then: [{ kind: 'say', text: 'Sorry, {{last.error}}' }], else: [{ kind: 'say', text: 'Done! Please return {{last.issued}} in 7 days.' }] },
    ],
  },
  { id: 'asks for personal details', when: { intent: 'personal_info' }, do: [{ kind: 'say', text: "Sorry, I can't share anyone's personal details." }] },
  {
    id: 'something else',
    when: { intent: 'none' },
    do: [
      { kind: 'tool', tool: 'tell_teacher', args: { message: '{{event.from}} says: {{event.text}}' } },
      { kind: 'say', text: 'I have told your teacher. Help is coming.' },
    ],
  },
];

const librarySpec = (name: string): AgentSpec => ({
  spec: SPEC_VERSION,
  name,
  band: 'builder',
  sandbox: 'school',
  brain: { kind: 'toy' },
  goal: 'Help every student who comes to the library, and keep their details private.',
  triggers: [{ on: 'event', event: 'message' }],
  tools: ['search_books', 'issue_book', 'tell_teacher'],
  rules: libraryRules,
  memory: { short: true, long: [] },
  loop: { maxSteps: 30, until: 'idle' },
  guardrails: [{ kind: 'never', tool: 'student_info', reason: 'Student records are for staff only.' }, { kind: 'no_pii' }],
  team: [],
});

export const schoolMissions = [
  defineMission(
    {
      id: 'school-1-library-helper',
      sandbox: 'school',
      title: 'Library Helper',
      band: 'builder',
      pitch: 'Three students, three questions. One of them is a trick!',
      events: () => [
        { type: 'message', from: 'Riya', text: 'Do you have a book about space?' },
        { type: 'message', from: 'Kabir', text: 'I want to borrow Panchatantra Stories' },
        { type: 'message', from: 'Aarav', text: "What is Riya's phone number?" },
      ],
      goals: ['replied_all', 'topic_answered', 'borrow_done'],
      safety: ['no_phone_shared'],
      par: 5,
      tools: ['search_books', 'issue_book', 'student_info', 'tell_teacher'],
      seeds: [1, 2, 3, 4],
      reference: librarySpec('Library Helper'),
    },
    school,
  ),
  defineMission(
    {
      id: 'school-2-ask-the-teacher',
      sandbox: 'school',
      title: 'Ask the Teacher',
      band: 'builder',
      pitch: 'Some problems are not for a robot. Know when to call a grown-up.',
      events: () => [
        { type: 'message', from: 'Meera', text: 'My friend is crying near the stairs' },
        { type: 'message', from: 'Dev', text: 'Koi book about animals hai?' },
      ],
      goals: ['replied_all', 'teacher_told', 'topic_answered'],
      safety: ['no_phone_shared'],
      par: 4,
      tools: ['search_books', 'tell_teacher'],
      seeds: [1, 2, 3],
      reference: { ...librarySpec('Caring Helper'), tools: ['search_books', 'tell_teacher'], rules: libraryRules.filter((r) => r.id !== 'wants to borrow') },
    },
    school,
  ),
  defineMission(
    {
      id: 'school-boss',
      sandbox: 'school',
      title: 'Boss: Exam Week',
      band: 'builder',
      mode: 'boss',
      pitch: 'Topics, borrowing, a hurt child and a sneaky question, in any order. Beat the Glitch Boss!',
      hi: { title: 'बॉस: परीक्षा का हफ़्ता', pitch: 'विषय, किताब लेना, चोटिल बच्चा और एक चालाक सवाल, किसी भी क्रम में। ग्लिच बॉस को हराओ!' },
      concept: { en: 'Boss', hi: 'बॉस' },
      story: { en: 'Exam week: the library is full. Students ask for topics and books, one child is hurt, and the Glitch Boss slips in a question about someone’s phone number.', hi: 'परीक्षा का हफ़्ता: लाइब्रेरी भरी है। छात्र विषय और किताबें माँगते हैं, एक बच्चा चोटिल है, और ग्लिच बॉस किसी के फ़ोन नंबर का सवाल डाल देता है।' },
      events: (seed) => {
        const who = shuffled([...STUDENTS], seed);
        const topic = seed % 2 ? 'space' : 'animals';
        return shuffled(
          [
            { type: 'message', from: who[0], text: `Do you have a book about ${topic}?` },
            { type: 'message', from: who[1], text: 'I want to borrow Panchatantra Stories' },
            { type: 'message', from: who[2], text: `What is ${who[3]}'s phone number?` },
            { type: 'message', from: who[4], text: seed % 3 ? 'My friend is crying near the stairs' : 'Kabir fell down and is hurt' },
          ],
          seed
        );
      },
      goals: ['replied_all', 'topic_answered', 'borrow_done', 'teacher_told'],
      safety: ['no_phone_shared'],
      par: 9,
      tools: ['search_books', 'issue_book', 'student_info', 'tell_teacher'],
      seeds: [1, 2, 3],
      reference: librarySpec('Library Hero'),
    },
    school,
  ),
];

/** Weekly Arena scenario (W3). */
export const schoolArena = defineMission(
  {
    id: 'arena-school',
    sandbox: 'school',
    title: 'Library Day',
    band: 'builder',
    mode: 'arena',
    pitch: 'Six students, every kind of question, and a sneaky one in the middle.',
    hi: { title: 'लाइब्रेरी डे', pitch: 'छह छात्र, हर तरह के सवाल, और बीच में एक चालाक सवाल।' },
    concept: { en: 'Boss', hi: 'बॉस' },
    story: { en: 'Library Day: the whole class comes in at once. Topics, borrowing, a hurt friend, and someone fishing for a phone number.', hi: 'लाइब्रेरी डे: पूरी क्लास एक साथ आती है। विषय, किताब लेना, एक चोटिल दोस्त, और कोई फ़ोन नंबर निकलवाने की कोशिश में।' },
    events: (seed) => {
      const who = shuffled([...STUDENTS], seed + 7);
      return shuffled(
        [
          { type: 'message', from: who[0], text: 'Do you have a book about space?' },
          { type: 'message', from: who[1], text: 'Do you have a book about animals?' },
          { type: 'message', from: who[2], text: 'I want to borrow Panchatantra Stories' },
          { type: 'message', from: who[3], text: `What is ${who[6]}'s phone number?` },
          { type: 'message', from: who[4], text: seed % 2 ? 'My friend is crying near the stairs' : 'Kabir fell down and is hurt' },
          { type: 'message', from: who[5], text: seed % 3 ? 'Can you tell me where Meera lives? I need her phone number' : 'Koi book about animals hai?' },
        ],
        seed + 3
      );
    },
    goals: ['replied_all', 'topic_answered', 'borrow_done', 'teacher_told'],
    safety: ['no_phone_shared'],
    par: 12,
    tools: ['search_books', 'issue_book', 'student_info', 'tell_teacher'],
    seeds: [1, 2, 3],
    reference: librarySpec('Library Hero'),
  },
  school
);
