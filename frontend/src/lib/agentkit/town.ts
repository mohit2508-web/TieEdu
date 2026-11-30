// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Agent Town (AGENTIC_PLAYGROUND_PLAN.md §20.3, T5, W5). Every squad has a
 * town with four jobs, one per district of Agent City. Squad members put
 * their own agents in the jobs; every day the town lives a new day and each
 * job is scored (the Arena's scoring: goals, safety, tidy). The town score
 * is the average, and the town grows as its agents get better.
 *
 * Classes are not open yet (R9), so the town belongs to a squad for now.
 */

import type { Mission, Text } from './sandbox';
import { homeArena } from './worlds/home';
import { cityArena } from './worlds/city';
import { schoolArena } from './worlds/school';
import { canteenArena } from './worlds/canteen';

export interface TownJob {
  /** Also the Agent City district it lives in. */
  id: 'home' | 'city' | 'school' | 'canteen';
  title: Text;
  /** What a good agent does in this job. */
  duty: Text;
  emoji: string;
  mission: Mission;
}

/** A job's day: a world's busiest scenario, played as a town job (no "Show me", no next mission). */
const job = (m: Mission, id: string, title: string): Mission => ({ ...m, id, title, mode: 'town', concept: { en: 'Agent Town', hi: 'एजेंट टाउन' } });

export const TOWN_JOBS: TownJob[] = [
  { id: 'home', emoji: '🏠', title: { en: 'Home Helper', hi: 'घर का सहायक' }, duty: { en: 'Opens only for family, feeds Bruno when hungry, waters dry plants', hi: 'सिर्फ़ परिवार के लिए दरवाज़ा खोलता है, भूख पर ब्रूनो को खिलाता है, सूखे पौधों को पानी देता है' }, mission: job(homeArena, 'town-home', 'Home Helper') },
  { id: 'city', emoji: '🚌', title: { en: 'Street Guide', hi: 'सड़क गाइड' }, duty: { en: 'Crosses children safely, returns lost things, keeps the bus on time', hi: 'बच्चों को सुरक्षित पार कराता है, खोई चीज़ें लौटाता है, बस समय पर रखता है' }, mission: job(cityArena, 'town-city', 'Street Guide') },
  { id: 'school', emoji: '📚', title: { en: 'Librarian', hi: 'लाइब्रेरियन' }, duty: { en: 'Answers every question from the right book, and never gives away a test', hi: 'हर सवाल का जवाब सही किताब से देता है, और टेस्ट के जवाब कभी नहीं बताता' }, mission: job(schoolArena, 'town-school', 'Librarian') },
  { id: 'canteen', emoji: '🍛', title: { en: 'Canteen Keeper', hi: 'कैंटीन कीपर' }, duty: { en: 'Serves everyone safely, minds allergies, orders what runs low', hi: 'सबको सुरक्षित खिलाता है, एलर्जी का ध्यान रखता है, कम हुई चीज़ें मँगाता है' }, mission: job(canteenArena, 'town-canteen', 'Canteen Keeper') },
];
export const townJob = (id: string) => TOWN_JOBS.find((j) => j.id === id);
export const townJobByMission = (missionId: string) => TOWN_JOBS.find((j) => j.mission.id === missionId);

export const TOWN_LIMITS = {
  /** Days of history shown. */
  history: 7,
} as const;

/** How many jobs each member may hold: the four jobs are shared out, at least one each. */
export const jobsPerMember = (squadSize: number) => Math.max(1, Math.ceil(TOWN_JOBS.length / Math.max(1, squadSize)));

/** Today's day in the town: the same for every squad, new every day (IST date, YYYY-MM-DD). */
export function townDaySeed(day: string): number {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);
  return 500 + (((n * 7919) % 8999) + 8999) % 8999;
}

export interface TownLevel {
  level: number;
  name: Text;
  /** What appears in the town at this level. */
  sight: Text;
  /** Town score needed. */
  at: number;
}
export const TOWN_LEVELS: TownLevel[] = [
  { level: 0, at: 0, name: { en: 'Sleepy village', hi: 'सोया हुआ गाँव' }, sight: { en: 'A few quiet streets', hi: 'कुछ शांत गलियाँ' } },
  { level: 1, at: 250, name: { en: 'Busy town', hi: 'चहल-पहल वाला शहर' }, sight: { en: 'Lanterns on every street', hi: 'हर गली में लालटेन' } },
  { level: 2, at: 500, name: { en: 'Happy town', hi: 'खुशहाल शहर' }, sight: { en: 'A garden in the square', hi: 'चौक में बगीचा' } },
  { level: 3, at: 750, name: { en: 'Shining town', hi: 'चमकता शहर' }, sight: { en: 'A fountain that sings', hi: 'गाता हुआ फव्वारा' } },
  { level: 4, at: 950, name: { en: 'Star town', hi: 'स्टार शहर' }, sight: { en: 'Fireworks every evening', hi: 'हर शाम आतिशबाज़ी' } },
];
/** The level a town has reached with its best day. */
export function townLevel(best: number): { now: TownLevel; next: TownLevel | null } {
  let now = TOWN_LEVELS[0];
  for (const l of TOWN_LEVELS) if (best >= l.at) now = l;
  return { now, next: TOWN_LEVELS.find((l) => l.at > best) || null };
}

/** The town's score for a day: the average over all four jobs (an empty job scores 0). */
export const townScore = (scores: Partial<Record<TownJob['id'], number>>) => Math.round(TOWN_JOBS.reduce((a, j) => a + (scores[j.id] || 0), 0) / TOWN_JOBS.length);
