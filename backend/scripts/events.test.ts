// ============================================================================
// TiEEdu events (lib/events.ts): seed until the first save, admin edits are
// cleaned (https links, own media only, IST dates), slugs stay unique, and
// unpublished events never reach the public list.
//   ts-node --transpile-only scripts/events.test.ts
// ============================================================================
import { SEED_EVENTS, cleanEvent, deleteEvent, eventsOf, publicEvents, saveEvent, toIstIso, EventError } from '../src/lib/events';

let pass = 0, fail = 0;
const check = (name: string, ok: boolean) => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}`); } };
const throws = (name: string, fn: () => unknown, status?: number) => {
  try { fn(); check(name, false); } catch (e) { check(name, e instanceof EventError && (!status || e.status === status)); }
};

const db: any = {};
check('seed shown before any save', eventsOf(db).length === SEED_EVENTS.length && !db.tie_events);
check('seed is a copy', (eventsOf(db)[0].title = 'x') && SEED_EVENTS[0].title === 'SDE to FDE');
check('public list sorted by date', publicEvents(db)[0].slug === 'sde-to-fde');
check('public list hides the published flag', !('published' in publicEvents(db)[0]));

check('IST date-time', toIstIso('2026-12-05T19:30') === '2026-12-05T19:30:00+05:30');
check('date only', toIstIso('2026-12-05') === '2026-12-05T00:00:00+05:30');
check('bad date', toIstIso('5 Dec') === null);

const seed = eventsOf(db).find((e) => e.slug === 'sde-to-fde')!;
const ev = saveEvent(db, {
  ...seed,
  start: '2026-12-05T20:00', timeKnown: true,
  joinUrl: 'http://linkedin.com/events/1', recordingUrl: 'https://www.linkedin.com/events/1/',
  speakers: [
    { name: ' Asha Rao ', role: 'FDE', org: 'Acme', country: 'USA', photo: '/api/events/media/ev-1700000000000-abcdef12.webp', linkedin: 'javascript:alert(1)' },
    { name: 'B', photo: '/api/store/media/st-1-abcdef12.png' },
    { name: 'C', photo: 'https://cdn.example.com/c.jpg' },
  ],
  agenda: [{ time: '8:00 pm', title: 'Hello', text: 'x' }, { title: '' }],
  faq: [['Q?', 'A.'], ['', 'no question']],
  accent: 'red', externalPage: '//evil.com',
}, 'sde-to-fde');
check('saved to db', Array.isArray(db.tie_events) && db.tie_events.length === SEED_EVENTS.length);
check('time stored in IST', ev.start === '2026-12-05T20:00:00+05:30' && ev.timeKnown);
check('http join link dropped', ev.joinUrl === null);
check('https recording kept', ev.recordingUrl === 'https://www.linkedin.com/events/1/');
check('speaker name trimmed', ev.speakers[0].name === 'Asha Rao');
check('own upload kept', ev.speakers[0].photo === '/api/events/media/ev-1700000000000-abcdef12.webp');
check('script link dropped', ev.speakers[0].linkedin === null);
check('other upload paths rejected', ev.speakers[1].photo === null);
check('https photo kept', ev.speakers[2].photo === 'https://cdn.example.com/c.jpg');
check('empty agenda rows dropped', ev.agenda.length === 1);
check('empty FAQ rows dropped', ev.faq.length === 1);
check('bad accent falls back', ev.accent === '#0A66C2');
check('protocol-relative page rejected', ev.externalPage === null);

const made = saveEvent(db, { title: 'Past Live: DSA', start: '2026-10-01', published: false });
check('new event slug from title', made.slug === 'past-live-dsa');
check('unpublished hidden', !publicEvents(db).some((e) => e.slug === 'past-live-dsa'));
throws('duplicate slug refused', () => saveEvent(db, { title: 'Past Live DSA', slug: 'past-live-dsa', start: '2026-10-01' }), 409);
throws('rename onto another slug refused', () => saveEvent(db, { ...made, slug: 'sde-to-fde' }, 'past-live-dsa'), 409);
throws('title required', () => cleanEvent({ start: '2026-10-01' }));
throws('date required', () => cleanEvent({ title: 'x' }));
throws('update of a missing event', () => saveEvent(db, { title: 'x', start: '2026-10-01' }, 'nope'), 404);
deleteEvent(db, 'past-live-dsa');
check('deleted', !eventsOf(db).some((e) => e.slug === 'past-live-dsa'));
throws('delete missing', () => deleteEvent(db, 'past-live-dsa'), 404);

console.log(`events: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
