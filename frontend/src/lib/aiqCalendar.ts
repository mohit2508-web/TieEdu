import { AIQ_DATES } from '@/lib/aiqApi';

/**
 * AIQ India 2027: the countdown line and "Add to calendar" links
 * (AIQ_NEXT_LEVEL_PLAN.md §1.5). Pure, so they are easy to check.
 */

const T = (iso: string) => new Date(iso).getTime();
/** IST calendar day of a moment, YYYY-MM-DD. */
export const istDay = (ms: number) => new Date(ms + 330 * 60 * 1000).toISOString().slice(0, 10);
const dayNumber = (day: string) => Math.round(T(`${day}T00:00:00Z`) / 86_400_000);

/**
 * A short line that changes as the day gets closer: "24 days to go",
 * "This Friday", "Tomorrow, 11 am", "Today, 11 am", "Live now", then the
 * results line. Null once the event is over.
 */
export function countdownPhrase(now: number): string | null {
  const testDay = istDay(T(AIQ_DATES.test_opens));
  const days = dayNumber(testDay) - dayNumber(istDay(now));
  // A week or more out: whole days left, the same number the countdown shows.
  if (days > 6) return `${Math.floor((T(AIQ_DATES.test_opens) - now) / 86_400_000)} days to go`;
  if (days > 1) return 'This Friday';
  if (days === 1) return 'Tomorrow, 11 am';
  if (days < 0) return null;
  if (now < T(AIQ_DATES.test_opens)) return 'Today, 11 am';
  if (now < T(AIQ_DATES.last_start)) return 'Live now: start by 1:35 pm';
  if (now < T(AIQ_DATES.test_closes)) return 'Test closing at 2 pm';
  if (now < T('2027-01-01T15:30:00+05:30')) return 'Results live at 3:30 pm';
  return 'Results are out';
}

const TITLE = 'AIQ India 2027 — National AI Quiz';
const DETAILS = 'Your AIQ test: 25 questions, 25 minutes. Start any time between 11:00 am and 1:35 pm IST. Open https://tieedu.in/aiq/dashboard';
const LOCATION = 'https://tieedu.in/aiq/dashboard';

const utcStamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function googleCalendarUrl(): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: TITLE,
    dates: `${utcStamp(AIQ_DATES.test_opens)}/${utcStamp(AIQ_DATES.test_closes)}`,
    details: DETAILS,
    location: LOCATION,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** iCalendar file text (Apple Calendar, Outlook), with a reminder one hour before. */
export function icsText(nowMs = Date.now()): string {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TiEEdu//AIQ India 2027//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:aiq-india-2026-test@tieedu.in',
    `DTSTAMP:${utcStamp(new Date(nowMs).toISOString())}`,
    `DTSTART:${utcStamp(AIQ_DATES.test_opens)}`,
    `DTEND:${utcStamp(AIQ_DATES.test_closes)}`,
    `SUMMARY:${esc(TITLE)}`,
    `DESCRIPTION:${esc(DETAILS)}`,
    `URL:${LOCATION}`,
    `LOCATION:${esc(LOCATION)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc('AIQ test opens in 1 hour')}`,
    'TRIGGER:-PT1H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
