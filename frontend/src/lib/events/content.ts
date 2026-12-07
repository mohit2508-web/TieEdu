import { API_ORIGIN } from '@/lib/assetUrl';

/**
 * TiEEdu events: LinkedIn Lives, workshops and national events, all on /events.
 *
 * Events are edited in Admin → Content → Events (backend lib/events.ts) and
 * read with fetchPublicEvents() at request time. FALLBACK_EVENTS is shown only
 * if the API cannot be reached. Anything left null shows a neat "to be
 * announced" state, never a made-up value.
 *
 * Times are IST. `start` is an ISO string with the +05:30 offset; `timeKnown`
 * stays false until the start time is fixed.
 */

export type EventFormat = 'LinkedIn Live' | 'Workshop' | 'National event' | 'Webinar';

export interface EventSpeaker {
  name: string | null;
  role: string | null;
  org: string | null;
  /** Shown as a small label, e.g. "USA" or "United Kingdom". */
  country: string | null;
  photo: string | null;
  linkedin: string | null;
  /** One line on what they will talk about. */
  topic: string | null;
  /** Host / moderator rather than a guest speaker. */
  host?: boolean;
}

export interface AgendaItem {
  /** "7:00 pm" once fixed; null shows only the order. */
  time: string | null;
  title: string;
  text: string;
}

export interface TieEvent {
  slug: string;
  title: string;
  /** The full name of the title, shown under it. */
  subtitle: string;
  tagline: string;
  format: EventFormat;
  /** ISO, IST offset. */
  start: string;
  /** Minutes. */
  durationMin: number;
  timeKnown: boolean;
  /** LinkedIn event link; null until it is created. */
  joinUrl: string | null;
  /** Recording link for a past event. */
  recordingUrl: string | null;
  /** Optional banner under /public. */
  cover: string | null;
  /** Accent colour for this event's cards. */
  accent: string;
  about: string[];
  learn: string[];
  forWho: string[];
  speakers: EventSpeaker[];
  agenda: AgendaItem[];
  faq: [string, string][];
  /** Links to a page of its own instead of /events/[slug]. */
  externalPage?: string | null;
  tags: string[];
  /** Admin only. */
  published?: boolean;
  updated_at?: string;
}

export const TIEEDU_LINKEDIN = 'https://www.linkedin.com/company/tieedu/';

const tba = (): EventSpeaker => ({ name: null, role: null, org: null, country: null, photo: null, linkedin: null, topic: null });

/** Shown only when the API is down; keep roughly in step with the backend seed. */
export const FALLBACK_EVENTS: TieEvent[] = [
  {
    slug: 'sde-to-fde',
    title: 'SDE to FDE',
    subtitle: 'From Software Development Engineer to Forward Deployed Engineer',
    tagline: 'The new role every AI company is hiring for — what it is, what it pays off in skills, and how engineers make the switch. Live, with five international speakers.',
    format: 'LinkedIn Live',
    start: '2026-12-05T19:00:00+05:30',
    durationMin: 90,
    timeKnown: false,
    joinUrl: null,
    recordingUrl: null,
    cover: null,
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
    joinUrl: null,
    recordingUrl: null,
    cover: null,
    accent: '#F84109',
    about: ['AIQ India is TiEEdu’s one-day national AI quiz for school and college students.'],
    learn: [],
    forWho: ['Class 8 to college students'],
    speakers: [],
    agenda: [],
    faq: [],
    externalPage: '/aiq',
    tags: ['Quiz', 'AI', 'Students'],
  },
];

/* ───────────────────────── loading ───────────────────────── */

/** Uploaded photos are stored as /api/events/media/…; resolve them against the API origin. */
export const mediaSrc = (u: string | null | undefined): string | null => (!u ? null : u.startsWith('/api/') ? `${API_ORIGIN}${u}` : u);

/* ───────────────────────── helpers ───────────────────────── */

export type EventStatus = 'upcoming' | 'live' | 'past';

export function eventEnd(e: TieEvent): number {
  return new Date(e.start).getTime() + e.durationMin * 60_000;
}

/** When the time is not fixed yet, the whole IST day counts as "upcoming" until it ends. */
export function eventStatus(e: TieEvent, now: number): EventStatus {
  const start = new Date(e.start).getTime();
  if (!e.timeKnown) {
    const dayEnd = new Date(e.start.slice(0, 10) + 'T23:59:59+05:30').getTime();
    return now > dayEnd ? 'past' : 'upcoming';
  }
  if (now < start) return 'upcoming';
  if (now <= eventEnd(e)) return 'live';
  return 'past';
}

export function eventHref(e: TieEvent): string {
  return e.externalPage ?? `/events/${e.slug}`;
}

const IST = 'Asia/Kolkata';

export function fmtDate(e: TieEvent, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }): string {
  return new Intl.DateTimeFormat('en-IN', { ...opts, timeZone: IST }).format(new Date(e.start));
}

export function fmtTime(e: TieEvent): string {
  if (!e.timeKnown) return 'Time to be announced';
  const t = (d: Date) => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST }).format(d);
  return `${t(new Date(e.start))} – ${t(new Date(eventEnd(e)))} IST`;
}

export function dateParts(e: TieEvent): { day: string; month: string; weekday: string } {
  const d = new Date(e.start);
  const p = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: IST }).format(d);
  return { day: p({ day: '2-digit' }), month: p({ month: 'short' }).toUpperCase(), weekday: p({ weekday: 'short' }) };
}

export function revealedSpeakers(e: TieEvent): number {
  return e.speakers.filter((s) => s.name).length;
}

/** Google Calendar link; only when the time is fixed. */
export function googleCalendarUrl(e: TieEvent, pageUrl: string): string | null {
  if (!e.timeKnown) return null;
  const z = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${e.title} · TiEEdu ${e.format}`,
    dates: `${z(new Date(e.start).getTime())}/${z(eventEnd(e))}`,
    details: `${e.subtitle}\n\n${e.joinUrl ?? pageUrl}`,
    location: e.joinUrl ?? 'LinkedIn Live · TiEEdu',
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
