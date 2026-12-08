/**
 * TiEEdu events (LinkedIn Lives, workshops, national events) for /events.
 *
 * Stored in db.tie_events. Until an admin saves for the first time the list is
 * the seed below, so the site never shows an empty page. Every admin edit goes
 * through cleanEvent(): text is trimmed and capped, links must be https, and
 * photos must be https or our own /api/events/media/… uploads.
 * The shape matches frontend/src/lib/events/content.ts (TieEvent).
 */

export const EVENT_FORMATS = ['LinkedIn Live', 'Workshop', 'National event', 'Webinar'] as const;
export type EventFormat = (typeof EVENT_FORMATS)[number];

export interface EventSpeaker {
  name: string | null; role: string | null; org: string | null; country: string | null;
  photo: string | null; linkedin: string | null; topic: string | null; host?: boolean;
}
export interface AgendaItem { time: string | null; title: string; text: string }
export interface TieEvent {
  slug: string; title: string; subtitle: string; tagline: string; format: EventFormat;
  start: string; durationMin: number; timeKnown: boolean;
  joinUrl: string | null; recordingUrl: string | null; cover: string | null; accent: string;
  about: string[]; learn: string[]; forWho: string[];
  speakers: EventSpeaker[]; agenda: AgendaItem[]; faq: [string, string][];
  externalPage?: string | null; tags: string[];
  published: boolean; updated_at?: string;
}

export class EventError extends Error { constructor(msg: string, public status = 400) { super(msg); } }

export const MEDIA_RE = /^\/api\/events\/media\/ev-\d+-[a-f0-9]{8}\.(jpg|png|webp)$/;

const tba = (): EventSpeaker => ({ name: null, role: null, org: null, country: null, photo: null, linkedin: null, topic: null });

export const SEED_EVENTS: TieEvent[] = [
  {
    slug: 'sde-to-fde',
    title: 'SDE to FDE',
    subtitle: 'From Software Development Engineer to Forward Deployed Engineer',
    tagline: 'The new role every AI company is hiring for — what it is, the skills it needs, and how engineers make the switch. Live, with five international speakers.',
    format: 'LinkedIn Live',
    start: '2026-12-05T19:00:00+05:30',
    durationMin: 90,
    timeKnown: false,
    joinUrl: null, recordingUrl: null, cover: null,
    accent: '#0A66C2',
    about: [
      'AI companies no longer only hire engineers who write code behind a ticket. They hire Forward Deployed Engineers: engineers who sit with a customer, understand the real problem, and ship working software into their world.',
      'In this LinkedIn Live, five speakers who build, hire and work in this space talk openly about the move from SDE to FDE — the day-to-day work, the skills that matter, and how a student or a working engineer can get there.',
    ],
    learn: [
      'What a Forward Deployed Engineer actually does, day to day',
      'How the FDE role differs from a regular SDE role',
      'The technical and people skills companies look for',
      'How freshers and working engineers can prepare for the switch',
      'How interviews for FDE roles are run',
      'Your questions, answered live',
    ],
    forWho: ['Engineering students, from 2nd year to final year', 'Freshers preparing for placements', 'Working software engineers thinking about AI roles', 'Anyone curious about careers in applied AI'],
    speakers: [tba(), tba(), tba(), tba(), tba()],
    agenda: [
      { time: null, title: 'Welcome and introductions', text: 'The TiEEdu team opens the session and introduces the five speakers.' },
      { time: null, title: 'What is a Forward Deployed Engineer?', text: 'The role explained by people who do it — and why AI companies need it now.' },
      { time: null, title: 'Speaker talks', text: 'Each speaker shares their path, their work and what they look for.' },
      { time: null, title: 'Panel: making the switch from SDE to FDE', text: 'Skills, projects, interviews and mistakes to avoid.' },
      { time: null, title: 'Live Q&A', text: 'Drop your questions in the LinkedIn comments; the panel answers live.' },
    ],
    faq: [
      ['Is the event free?', 'Yes. It is a free LinkedIn Live. You only need a LinkedIn account to watch and comment.'],
      ['Where do I watch it?', 'On TiEEdu’s LinkedIn page. Follow TiEEdu on LinkedIn and press “Attend” on the event to get a reminder when we go live.'],
      ['Can I ask the speakers questions?', 'Yes. Write your question in the comments during the Live. The host picks questions for the Q&A round.'],
      ['Will there be a recording?', 'LinkedIn keeps the Live on our page after it ends, and we will add the link to this page.'],
      ['Do I need to know AI already?', 'No. The session is planned for students and engineers at any stage.'],
    ],
    tags: ['Careers', 'AI', 'International speakers'],
    published: true,
  },
  {
    slug: 'aiq-india-2026',
    title: 'AIQ India 2026',
    subtitle: 'National AI Quiz for Class 8 to college',
    tagline: 'A free national AI quiz, 25 minutes from your phone. Get your AIQ score and national rank; the top students go live in the Grand Finale.',
    format: 'National event',
    start: '2026-12-20T10:00:00+05:30',
    durationMin: 480,
    timeKnown: false,
    joinUrl: null, recordingUrl: null, cover: null,
    accent: '#F84109',
    about: ['AIQ India is TiEEdu’s one-day national AI quiz for school and college students.'],
    learn: [], forWho: ['Class 8 to college students'], speakers: [], agenda: [], faq: [],
    externalPage: '/aiq',
    tags: ['Quiz', 'AI', 'Students'],
    published: true,
  },
];

/** The stored list, or a copy of the seed when nothing is saved yet. */
export function eventsOf(db: any): TieEvent[] {
  if (Array.isArray(db.tie_events)) return db.tie_events;
  return JSON.parse(JSON.stringify(SEED_EVENTS));
}

export const publicEvents = (db: any) =>
  eventsOf(db).filter((e) => e.published).slice().sort((a, b) => a.start.localeCompare(b.start)).map(({ published: _p, ...e }) => e);

/* ───────────── validation ───────────── */

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const opt = (v: unknown, max: number): string | null => str(v, max) || null;
const https = (v: unknown): string | null => {
  const s = str(v, 600);
  if (!s) return null;
  try { const u = new URL(s); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
};
const media = (v: unknown): string | null => {
  const s = str(v, 600);
  if (!s) return null;
  return MEDIA_RE.test(s) ? s : https(s);
};
const lines = (v: unknown, max: number, each: number): string[] =>
  (Array.isArray(v) ? v : []).map((x) => str(x, each)).filter(Boolean).slice(0, max);
const internalPath = (v: unknown): string | null => {
  const s = str(v, 200);
  return /^\/[a-z0-9\-/]*$/i.test(s) && !s.startsWith('//') ? s : null;
};

export function slugify(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

/** An IST date-time "2026-12-05T19:00" (or a full ISO string) → "2026-12-05T19:00:00+05:30". */
export function toIstIso(v: unknown): string | null {
  const s = str(v, 40);
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return null;
  const iso = `${m[1]}T${m[2] ?? '00'}:${m[3] ?? '00'}:00+05:30`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

export function cleanSpeaker(v: any): EventSpeaker {
  return {
    name: opt(v?.name, 80), role: opt(v?.role, 100), org: opt(v?.org, 100), country: opt(v?.country, 40),
    photo: media(v?.photo), linkedin: https(v?.linkedin), topic: opt(v?.topic, 240), host: !!v?.host,
  };
}

export function cleanEvent(v: any, fallbackSlug?: string): TieEvent {
  const title = str(v?.title, 80);
  if (!title) throw new EventError('Give the event a title.');
  const slug = slugify(str(v?.slug, 60) || fallbackSlug || title);
  if (!slug) throw new EventError('The event needs a web address (slug) made of letters and numbers.');
  const start = toIstIso(v?.start);
  if (!start) throw new EventError('Pick the event date.');
  const format = (EVENT_FORMATS as readonly string[]).includes(v?.format) ? (v.format as EventFormat) : 'LinkedIn Live';
  const dur = Math.round(Number(v?.durationMin));
  return {
    slug, title, start, format,
    subtitle: str(v?.subtitle, 160),
    tagline: str(v?.tagline, 400),
    durationMin: Number.isFinite(dur) && dur >= 15 && dur <= 24 * 60 ? dur : 60,
    timeKnown: !!v?.timeKnown,
    joinUrl: https(v?.joinUrl),
    recordingUrl: https(v?.recordingUrl),
    cover: media(v?.cover),
    accent: /^#[0-9a-f]{6}$/i.test(str(v?.accent, 7)) ? str(v.accent, 7) : '#0A66C2',
    about: lines(v?.about, 8, 1200),
    learn: lines(v?.learn, 12, 200),
    forWho: lines(v?.forWho, 8, 160),
    speakers: (Array.isArray(v?.speakers) ? v.speakers : []).slice(0, 24).map(cleanSpeaker),
    agenda: (Array.isArray(v?.agenda) ? v.agenda : []).slice(0, 20)
      .map((a: any) => ({ time: opt(a?.time, 30), title: str(a?.title, 120), text: str(a?.text, 400) })).filter((a: AgendaItem) => a.title),
    faq: (Array.isArray(v?.faq) ? v.faq : []).slice(0, 20)
      .map((f: any) => [str(Array.isArray(f) ? f[0] : f?.q, 200), str(Array.isArray(f) ? f[1] : f?.a, 1200)] as [string, string]).filter(([q, a]: [string, string]) => q && a),
    externalPage: internalPath(v?.externalPage),
    tags: lines(v?.tags, 6, 30),
    published: v?.published !== false,
    updated_at: new Date().toISOString(),
  };
}

/** Create (no `slug` given) or replace the event at `slug`. Returns the saved event. */
export function saveEvent(db: any, input: any, slug?: string): TieEvent {
  const list = eventsOf(db);
  const ev = cleanEvent(input, slug);
  const at = slug ? list.findIndex((e) => e.slug === slug) : -1;
  if (slug && at < 0) throw new EventError('Event not found.', 404);
  if (list.some((e, i) => e.slug === ev.slug && i !== at)) throw new EventError(`Another event already uses /events/${ev.slug}.`, 409);
  if (at >= 0) list[at] = ev; else list.push(ev);
  db.tie_events = list;
  return ev;
}

export function deleteEvent(db: any, slug: string): void {
  const list = eventsOf(db);
  const next = list.filter((e) => e.slug !== slug);
  if (next.length === list.length) throw new EventError('Event not found.', 404);
  db.tie_events = next;
}
