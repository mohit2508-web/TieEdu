// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * The Agent Lab game rules (AGENT_LAB_MASTER_PLAN.md §3–§4, AGENTIC_PLAYGROUND_PLAN.md §21).
 * Pure data and pure functions, shared by the server (which awards) and the
 * browser (which shows). The server is the only one that grants XP or badges.
 */

// ---------------------------------------------------------------- bands
export type LabBand = 'explorer' | 'builder' | 'maker' | 'creator' | 'pro';
export const BANDS: { id: LabBand; label: string; who: string; hi: string }[] = [
  { id: 'explorer', label: 'Explorer', who: 'Class 3–5', hi: 'कक्षा 3–5' },
  { id: 'builder', label: 'Builder', who: 'Class 6–8', hi: 'कक्षा 6–8' },
  { id: 'maker', label: 'Maker', who: 'Class 9–10', hi: 'कक्षा 9–10' },
  { id: 'creator', label: 'Creator', who: 'Class 11–12', hi: 'कक्षा 11–12' },
  { id: 'pro', label: 'Pro', who: 'College or working', hi: 'कॉलेज या नौकरी' },
];
export const isLabBand = (v: unknown): v is LabBand => BANDS.some((b) => b.id === v);
/** Everyone below Pro is treated as under 18: a guardian must say yes before anything is shared. */
export const isMinorBand = (b: LabBand) => b !== 'pro';
export const bandLabel = (b: LabBand) => BANDS.find((x) => x.id === b)?.label || 'Explorer';

// ---------------------------------------------------------------- XP and levels
/** Fixed XP per event. The server is the only one that awards these. */
export const XP_RULES = {
  /** Each new star on a mission (first time it is earned). */
  star: 10,
  /** Bonus the first time a mission reaches 3 stars. */
  perfect: 20,
  dailyQuest: 15,
  weeklyQuest: 60,
  /** Saving your first own agent. */
  firstAgent: 20,
  /** A Predict mission guessed right the first time (only the first guess counts). */
  predict: 10,
  /** A trick found on someone else's agent (verified on the server). */
  trick: 10,
  /** Your agent now handles a trick a player found. */
  fix: 25,
  /** A Boss level beaten (3 stars on the secret days), once per Boss. */
  boss: 100,
  /** First Weekly Arena entry of a week. */
  arena: 20,
  /** Finishing a Weekly Arena week in the top 10%. */
  arenaTop: 60,
  /** A team mission with three stars, once per mission. */
  team: 50,
  /** Your mission was approved and published (once per mission). */
  madeApproved: 80,
  /** First win of someone else's community mission (5 a day pay). */
  madeClear: 15,
  /** Team contests (W5): entering for your squad, and every member of a top-3 squad. */
  teamArena: 30,
  teamArenaTop: 80,
  jam: 40,
  jamTop: 120,
  /** Agent Town (W5): your agent does its town job perfectly today (once a day). */
  townDay: 10,
  /** Test Bench (Maker): a good set of your own tests, all passing (once per mission). */
  bench: 20,
  /** Band certificates: passing the Maker Check, and the certificate itself. */
  makerCheck: 30,
  makerCert: 100,
} as const;

/** Most XP-paying tricks and fixes per day (§21.9). */
export const XP_DAILY_CAPS = {
  trick: 5,
  fix: 5,
} as const;

/** XP needed to go from level n to n+1. */
export const xpForLevel = (n: number) => 100 + 50 * (n - 1);

/** Level from total XP: level 1 at 0 XP; `into` and `need` drive the progress bar. */
export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let left = Math.max(0, Math.floor(xp));
  while (left >= xpForLevel(level) && level < 99) {
    left -= xpForLevel(level);
    level++;
  }
  return { level, into: left, need: xpForLevel(level) };
}

// ---------------------------------------------------------------- display names
/** Children pick a name from these lists, never their real name (safety, DPDP). */
export const NAME_WORDS_A = ['Blue', 'Swift', 'Mango', 'Brave', 'Clever', 'Happy', 'Neon', 'Sunny', 'Lucky', 'Jolly', 'Star', 'Rocket', 'Silver', 'Golden', 'Tiny', 'Mighty', 'Quiet', 'Bright', 'Coral', 'Jade'] as const;
export const NAME_WORDS_B = ['Falcon', 'Panda', 'Tiger', 'Otter', 'Kite', 'Comet', 'Lotus', 'Peacock', 'Dolphin', 'Robin', 'Koala', 'Lynx', 'Parrot', 'Yak', 'Crow', 'Gecko', 'Owl', 'Fox', 'Bison', 'Heron'] as const;

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Six names to choose from, different for each learner but stable. */
export function displayNameChoices(seed: string, n = 6): string[] {
  const out: string[] = [];
  let h = hash(seed || 'tiko');
  while (out.length < n) {
    const name = `${NAME_WORDS_A.at(h % NAME_WORDS_A.length)} ${NAME_WORDS_B.at((h >>> 8) % NAME_WORDS_B.length)}`;
    if (!out.includes(name)) out.push(name);
    h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0;
  }
  return out;
}
/** Only "Word Word" names from the two lists are allowed. */
export function isSafeDisplayName(name: unknown): name is string {
  if (typeof name !== 'string') return false;
  const [a, b, ...rest] = name.trim().split(' ');
  return !rest.length && (NAME_WORDS_A as readonly string[]).includes(a) && (NAME_WORDS_B as readonly string[]).includes(b);
}

// ---------------------------------------------------------------- days and weeks (IST)
const IST_MS = 330 * 60 * 1000;
/** Calendar day in India, YYYY-MM-DD. */
export const dayKey = (at: Date | number = Date.now()) => new Date(new Date(at).getTime() + IST_MS).toISOString().slice(0, 10);
/** Monday-start week in India, labelled by its Monday (YYYY-MM-DD). */
export function weekKey(at: Date | number = Date.now()) {
  const d = new Date(new Date(at).getTime() + IST_MS);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)).toISOString().slice(0, 10);
}
/** Current run of consecutive days ending today or yesterday. */
export function streakFrom(days: string[], today = dayKey()): number {
  const set = new Set(days);
  const prev = (k: string) => new Date(Date.parse(`${k}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
  let k = set.has(today) ? today : prev(today);
  let n = 0;
  while (set.has(k)) {
    n++;
    k = prev(k);
  }
  return n;
}

// ---------------------------------------------------------------- quests
export type QuestMetric = 'runs' | 'newStars' | 'perfect';
export interface QuestDef {
  id: string;
  metric: QuestMetric;
  goal: number;
  text: string;
  hi: string;
}
export const DAILY_QUESTS: QuestDef[] = [
  { id: 'run3', metric: 'runs', goal: 3, text: 'Run any agent 3 times', hi: 'कोई भी एजेंट 3 बार चलाओ' },
  { id: 'star1', metric: 'newStars', goal: 1, text: 'Earn 1 new star', hi: '1 नया स्टार जीतो' },
  { id: 'perfect1', metric: 'perfect', goal: 1, text: 'Get 3 stars on a mission', hi: 'किसी मिशन पर 3 स्टार लाओ' },
  { id: 'run5', metric: 'runs', goal: 5, text: 'Run agents 5 times', hi: 'एजेंट 5 बार चलाओ' },
];
export const WEEKLY_QUESTS: QuestDef[] = [
  { id: 'stars6', metric: 'newStars', goal: 6, text: 'Earn 6 new stars this week', hi: 'इस हफ़्ते 6 नए स्टार जीतो' },
  { id: 'perfect3', metric: 'perfect', goal: 3, text: 'Get 3 stars on 3 missions this week', hi: 'इस हफ़्ते 3 मिशनों पर 3 स्टार लाओ' },
];
/** The quest a learner gets for a day or week: stable per learner and period, varied across learners. */
export const questFor = (list: QuestDef[], userId: string, period: string) => list.at(hash(`${userId}|${period}`) % list.length)!;

// ---------------------------------------------------------------- badges
export interface LabStats {
  starsTotal: number;
  perfectCount: number;
  runs: number;
  /** Missions done (at least one star) per world id. */
  worldDone: Record<string, number>;
  /** Missions in each world. */
  worldSize: Record<string, number>;
  questsDone: number;
  streak: number;
  agents: number;
  /** Debug missions fixed (at least one star). */
  debugDone: number;
  /** Predict missions guessed right on the first try. */
  predictRight: number;
  /** Tricks found on other learners' agents. */
  tricksFound: number;
  /** Tricks on your own agents that you fixed. */
  fixesMade: number;
  /** Idea cards earned (cards.ts). */
  ideasEarned?: number;
  /** All idea cards there are. */
  ideasTotal?: number;
  /** Glitch cards caught. */
  glitchesCaught?: number;
  /** Boss levels beaten, and how many there are. */
  bossesBeaten?: number;
  bossesTotal?: number;
  /** Community missions you made that were published. */
  madePublished?: number;
  jamsEntered?: number;
  benchesPassed?: number;
  /** Season tiers reached, by season id. */
  seasonTiers?: Record<string, number>;
  /** Weeks entered in the Arena, and weeks finished in its top 10%. */
  arenaWeeks?: number;
  arenaTop?: number;
  /** Team missions with three stars, and how many there are. */
  teamsDone?: number;
  teamsTotal?: number;
}
export interface BadgeDef {
  id: string;
  name: string;
  hint: string;
  icon: 'star' | 'shield' | 'bolt' | 'home' | 'road' | 'book' | 'bowl' | 'flame' | 'flag' | 'bot' | 'bug' | 'eye';
  test: (s: LabStats) => boolean;
}
const worldComplete = (s: LabStats, w: string) => (s.worldSize[w] || 0) > 0 && (s.worldDone[w] || 0) >= (s.worldSize[w] || 0);
export const BADGES: BadgeDef[] = [
  { id: 'first-run', name: 'First run', hint: 'Run your first agent', icon: 'bolt', test: (s) => s.runs >= 1 },
  { id: 'first-star', name: 'First star', hint: 'Earn your first star', icon: 'star', test: (s) => s.starsTotal >= 1 },
  { id: 'perfect', name: 'Perfect agent', hint: 'Get 3 stars on a mission', icon: 'star', test: (s) => s.perfectCount >= 1 },
  { id: 'stars-10', name: '10 stars', hint: 'Collect 10 stars', icon: 'star', test: (s) => s.starsTotal >= 10 },
  { id: 'stars-30', name: '30 stars', hint: 'Collect 30 stars', icon: 'star', test: (s) => s.starsTotal >= 30 },
  { id: 'stars-60', name: 'Star collector', hint: 'Collect 60 stars', icon: 'star', test: (s) => s.starsTotal >= 60 },
  { id: 'perfect-5', name: 'Five perfect', hint: '3 stars on 5 missions', icon: 'shield', test: (s) => s.perfectCount >= 5 },
  { id: 'world-home', name: 'Home helper', hint: 'Finish every mission in Tiko’s Home', icon: 'home', test: (s) => worldComplete(s, 'home') },
  { id: 'world-city', name: 'Street smart', hint: 'Finish every mission in Tiko’s Street', icon: 'road', test: (s) => worldComplete(s, 'city') },
  { id: 'world-school', name: 'Librarian', hint: 'Finish every mission in the School Library', icon: 'book', test: (s) => worldComplete(s, 'school') },
  { id: 'world-canteen', name: 'Canteen captain', hint: 'Finish every mission in the School Canteen', icon: 'bowl', test: (s) => worldComplete(s, 'canteen') },
  { id: 'runs-50', name: 'Tinkerer', hint: 'Run agents 50 times', icon: 'bolt', test: (s) => s.runs >= 50 },
  { id: 'quests-5', name: 'Quester', hint: 'Finish 5 quests', icon: 'flag', test: (s) => s.questsDone >= 5 },
  { id: 'quests-20', name: 'Quest master', hint: 'Finish 20 quests', icon: 'flag', test: (s) => s.questsDone >= 20 },
  { id: 'streak-3', name: '3-day streak', hint: 'Play 3 days in a row', icon: 'flame', test: (s) => s.streak >= 3 },
  { id: 'streak-7', name: 'Week streak', hint: 'Play 7 days in a row', icon: 'flame', test: (s) => s.streak >= 7 },
  { id: 'first-agent', name: 'Agent maker', hint: 'Save your own agent', icon: 'bot', test: (s) => s.agents >= 1 },
  { id: 'glitch-1', name: 'Glitch catcher', hint: 'Fix your first broken agent', icon: 'bug', test: (s) => s.debugDone >= 1 },
  { id: 'glitch-3', name: 'Bug hunter', hint: 'Fix 3 broken agents', icon: 'bug', test: (s) => s.debugDone >= 3 },
  { id: 'predict-1', name: 'Good guess', hint: 'Guess right what an agent will do', icon: 'eye', test: (s) => s.predictRight >= 1 },
  { id: 'trick-1', name: 'Trickster', hint: 'Find a trick that breaks someone’s agent', icon: 'eye', test: (s) => s.tricksFound >= 1 },
  { id: 'trick-10', name: 'Red team', hint: 'Find 10 tricks in the Arcade', icon: 'shield', test: (s) => s.tricksFound >= 10 },
  { id: 'fix-1', name: 'Patched', hint: 'Fix a trick someone found in your agent', icon: 'bug', test: (s) => s.fixesMade >= 1 },
  { id: 'ideas-all', name: 'Big thinker', hint: 'Collect every idea card', icon: 'book', test: (s) => !!s.ideasTotal && (s.ideasEarned || 0) >= s.ideasTotal },
  { id: 'glitch-5', name: 'Glitch hunter', hint: 'Catch 5 different Glitches', icon: 'bug', test: (s) => (s.glitchesCaught || 0) >= 5 },
  { id: 'boss-1', name: 'Boss beaten', hint: 'Beat a Glitch Boss on its secret days', icon: 'shield', test: (s) => (s.bossesBeaten || 0) >= 1 },
  { id: 'boss-all', name: 'Glitch slayer', hint: 'Beat the Boss of every world', icon: 'flame', test: (s) => !!s.bossesTotal && (s.bossesBeaten || 0) >= s.bossesTotal },
  { id: 'arena-1', name: 'Arena rookie', hint: 'Enter a Weekly Arena', icon: 'flag', test: (s) => (s.arenaWeeks || 0) >= 1 },
  { id: 'arena-top', name: 'Arena star', hint: 'Finish a Weekly Arena in the top 10%', icon: 'star', test: (s) => (s.arenaTop || 0) >= 1 },
  { id: 'team-1', name: 'Team player', hint: 'Win a team mission with your agents', icon: 'bot', test: (s) => (s.teamsDone || 0) >= 1 },
  { id: 'team-all', name: 'Dream team', hint: 'Win every team mission', icon: 'star', test: (s) => !!s.teamsTotal && (s.teamsDone || 0) >= s.teamsTotal },
  { id: 'season-1', name: 'Parade Captain', hint: 'Reach tier 30 of Season 1: Republic Day Parade', icon: 'flag', test: (s) => (s.seasonTiers?.s1 || 0) >= 30 },
  { id: 'jam-1', name: 'Jammer', hint: 'Enter an Agent Jam with your squad', icon: 'flame', test: (s) => (s.jamsEntered || 0) >= 1 },
  { id: 'tester-1', name: 'Test pilot', hint: 'Write 5 tests your agent passes, including one it should not know', icon: 'eye', test: (s) => (s.benchesPassed || 0) >= 1 },
  { id: 'maker-1', name: 'Mission maker', hint: 'Make a mission that others can play', icon: 'flag', test: (s) => (s.madePublished || 0) >= 1 },
  { id: 'agents-5', name: 'Agent studio', hint: 'Save 5 of your own agents', icon: 'bot', test: (s) => s.agents >= 5 },
];
export const badgeById = (id: string) => BADGES.find((b) => b.id === id);
