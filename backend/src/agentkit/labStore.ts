/**
 * The Agent Lab account (AGENT_LAB_MASTER_PLAN.md W1): a learner's band and
 * safe display name, guardian consent, progress that follows them to any
 * device, XP, badges, daily and weekly quests and the streak.
 *
 * Rules:
 *  - Postgres tables of its own (pg_al_*), never the big JSON db: a save
 *    there rewrites the whole file and would stall the server under load.
 *  - The server scores every run (scoreMission) and is the only one that
 *    grants stars, XP and badges. XP rows carry a unique key, so a replay
 *    can never pay twice.
 *  - Children (every band below Pro) share nothing until a guardian says yes.
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';
import {
  DAILY_QUESTS,
  MISSIONS,
  WEEKLY_QUESTS,
  XP_RULES,
  dayKey,
  displayNameChoices,
  getMission,
  getSandbox,
  isLabBand,
  isMinorBand,
  isSafeDisplayName,
  missionMode,
  SEASONS,
  seasonAt,
  seasonTier,
  seasonTitle,
  episodesOpen,
  seasonStartMs,
  seasonEndMs,
  TEAM_MISSIONS,
  cleanTeam,
  teamMission,
  workspaceToSpec,
  BADGES,
  GLITCHES,
  glitchCards,
  ideaCards,
  BOT_PARTS,
  DEFAULT_BOT,
  botPart,
  cleanBotLook,
  levelFromXp,
  questFor,
  scoreMission,
  streakFrom,
  validateSpec,
  weekKey,
  BENCH_EXAMPLES,
  benchEarns,
  cleanBench,
  runBench,
} from './kit';
import type { LabBand, LabStats, Mission, MyBotLook, QuestDef, Season } from './kit';

export class LabError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type Consent = 'not_needed' | 'none' | 'pending' | 'granted';
export interface LabProfile {
  user_id: string;
  band: LabBand | null;
  display_name: string | null;
  avatar: { emoji: string; tint: string } | null;
  consent: Consent;
  guardian_email: string | null;
  consent_token_hash: string | null;
  consent_sent_at: string | null;
  consent_at: string | null;
  /** My Bot: the parts the learner wears, and the coin parts they bought. */
  bot?: MyBotLook | null;
  bot_owned?: string[];
  /** Hide my Lab name and bot from public boards (the Arena). */
  board_hidden?: boolean;
  /** The guardian asked for a weekly summary email (opt-in, off by default). */
  summary_on?: boolean;
  summary_token_hash?: string | null;
  /** The week (Monday, IST) the last summary covered, so a week is never sent twice. */
  summary_sent_week?: string | null;
  created_at: string;
  updated_at: string;
}
export interface LabProgress {
  user_id: string;
  mission_id: string;
  stars: number;
  runs: number;
  work: unknown;
  updated_at: string;
}
export interface LabQuest {
  user_id: string;
  qkey: string;
  progress: number;
  goal: number;
  done_at: string | null;
}

export interface LabStore {
  getProfile(uid: string): Promise<LabProfile | null>;
  saveProfile(p: LabProfile): Promise<void>;
  profileByToken(hash: string): Promise<LabProfile | null>;
  progressList(uid: string): Promise<LabProgress[]>;
  getProgress(uid: string, mid: string): Promise<LabProgress | null>;
  saveProgress(r: LabProgress): Promise<void>;
  /** Inserts an XP row; false when the key already exists (already paid). */
  addXp(key: string, uid: string, xp: number, reason: string): Promise<boolean>;
  xpTotal(uid: string): Promise<number>;
  /** XP rows whose key starts with `prefix` (e.g. every first Predict guess). */
  xpRows(uid: string, prefix: string): Promise<{ key: string; reason: string }[]>;
  /** XP earned between two moments (a season window). */
  xpBetween(uid: string, fromIso: string, toIso: string): Promise<number>;
  /** Paid XP rows (xp > 0) whose key starts with `prefix`, since a moment (for daily caps). */
  paidSince(uid: string, prefix: string, sinceIso: string): Promise<number>;
  badges(uid: string): Promise<string[]>;
  addBadge(uid: string, id: string): Promise<boolean>;
  getQuest(uid: string, qkey: string): Promise<LabQuest | null>;
  saveQuest(q: LabQuest): Promise<void>;
  questsDone(uid: string): Promise<number>;
  addDay(uid: string, day: string): Promise<void>;
  days(uid: string): Promise<string[]>;
  /** Profiles whose guardian gets the weekly summary. */
  summaryProfiles(): Promise<LabProfile[]>;
  profileBySummaryToken(hash: string): Promise<LabProfile | null>;
  /** What a learner earned since a moment: XP rows by reason, and badges. */
  since(uid: string, sinceIso: string): Promise<{ reasons: Record<string, number>; badges: string[] }>;
}

const now = () => new Date().toISOString();
/** XP keys are per learner: `star:home-door:1` for one learner must not block another. */
const xpKey = (uid: string, key: string) => `${uid}:${key}`;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

// ---------------------------------------------------------------- memory store
export class MemoryLabStore implements LabStore {
  profiles = new Map<string, LabProfile>();
  progress = new Map<string, LabProgress>();
  xp = new Map<string, { user_id: string; xp: number; reason: string; at: string }>();
  badgeRows = new Map<string, string>();
  quests = new Map<string, LabQuest>();
  dayRows = new Set<string>();
  async getProfile(uid: string) {
    const p = this.profiles.get(uid);
    return p ? clone(p) : null;
  }
  async saveProfile(p: LabProfile) {
    this.profiles.set(p.user_id, clone(p));
  }
  async profileByToken(hash: string) {
    const p = [...this.profiles.values()].find((x) => x.consent_token_hash === hash);
    return p ? clone(p) : null;
  }
  async progressList(uid: string) {
    return [...this.progress.values()].filter((r) => r.user_id === uid).map(clone);
  }
  async getProgress(uid: string, mid: string) {
    const r = this.progress.get(`${uid}|${mid}`);
    return r ? clone(r) : null;
  }
  async saveProgress(r: LabProgress) {
    this.progress.set(`${r.user_id}|${r.mission_id}`, clone(r));
  }
  async addXp(key: string, uid: string, xp: number, reason: string) {
    const k = xpKey(uid, key);
    if (this.xp.has(k)) return false;
    this.xp.set(k, { user_id: uid, xp, reason, at: now() });
    return true;
  }
  async xpTotal(uid: string) {
    return [...this.xp.values()].filter((r) => r.user_id === uid).reduce((s, r) => s + r.xp, 0);
  }
  async xpRows(uid: string, prefix: string) {
    const p = xpKey(uid, prefix);
    return [...this.xp.entries()].filter(([k]) => k.startsWith(p)).map(([k, r]) => ({ key: k.slice(uid.length + 1), reason: r.reason }));
  }
  async xpBetween(uid: string, fromIso: string, toIso: string) {
    return [...this.xp.values()].filter((r) => r.user_id === uid && r.at >= fromIso && r.at < toIso).reduce((s, r) => s + r.xp, 0);
  }
  async paidSince(uid: string, prefix: string, sinceIso: string) {
    const p = xpKey(uid, prefix);
    return [...this.xp.entries()].filter(([k, r]) => k.startsWith(p) && r.xp > 0 && r.at >= sinceIso).length;
  }
  async badges(uid: string) {
    return [...this.badgeRows.keys()].filter((k) => k.startsWith(`${uid}|`)).map((k) => k.slice(uid.length + 1));
  }
  async addBadge(uid: string, id: string) {
    const k = `${uid}|${id}`;
    if (this.badgeRows.has(k)) return false;
    this.badgeRows.set(k, now());
    return true;
  }
  async getQuest(uid: string, qkey: string) {
    const q = this.quests.get(`${uid}|${qkey}`);
    return q ? clone(q) : null;
  }
  async saveQuest(q: LabQuest) {
    this.quests.set(`${q.user_id}|${q.qkey}`, clone(q));
  }
  async questsDone(uid: string) {
    return [...this.quests.values()].filter((q) => q.user_id === uid && q.done_at).length;
  }
  async addDay(uid: string, day: string) {
    this.dayRows.add(`${uid}|${day}`);
  }
  async days(uid: string) {
    return [...this.dayRows].filter((k) => k.startsWith(`${uid}|`)).map((k) => k.slice(uid.length + 1));
  }
  async summaryProfiles() {
    return [...this.profiles.values()].filter((p) => p.summary_on && p.consent === 'granted' && p.guardian_email).map(clone);
  }
  async profileBySummaryToken(hash: string) {
    const p = [...this.profiles.values()].find((x) => x.summary_token_hash === hash);
    return p ? clone(p) : null;
  }
  async since(uid: string, sinceIso: string) {
    const reasons: Record<string, number> = {};
    for (const r of this.xp.values()) if (r.user_id === uid && r.at >= sinceIso) reasons[r.reason] = (reasons[r.reason] || 0) + 1;
    const badges = [...this.badgeRows.entries()].filter(([k, at]) => k.startsWith(`${uid}|`) && at >= sinceIso).map(([k]) => k.slice(uid.length + 1));
    return { reasons, badges };
  }
}

// ---------------------------------------------------------------- Postgres store
const iso = (v: any) => (v ? new Date(v).toISOString() : null);
export class PgLabStore implements LabStore {
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  private prof = (r: any): LabProfile => ({
    user_id: r.user_id,
    band: r.band,
    display_name: r.display_name,
    avatar: r.avatar,
    consent: r.consent,
    guardian_email: r.guardian_email,
    consent_token_hash: r.consent_token_hash,
    consent_sent_at: iso(r.consent_sent_at),
    consent_at: iso(r.consent_at),
    bot: r.bot || null,
    bot_owned: Array.isArray(r.bot_owned) ? r.bot_owned : [],
    summary_on: !!r.summary_on,
    board_hidden: !!r.board_hidden,
    summary_token_hash: r.summary_token_hash || null,
    summary_sent_week: r.summary_sent_week || null,
    created_at: iso(r.created_at)!,
    updated_at: iso(r.updated_at)!,
  });
  async getProfile(uid: string) {
    const r = await this.q('SELECT * FROM pg_al_profile WHERE user_id = $1', [uid]);
    return r.rows[0] ? this.prof(r.rows[0]) : null;
  }
  async saveProfile(p: LabProfile) {
    await this.q(
      `INSERT INTO pg_al_profile (user_id, band, display_name, avatar, consent, guardian_email, consent_token_hash, consent_sent_at, consent_at, bot, bot_owned, summary_on, summary_token_hash, summary_sent_week, created_at, updated_at, board_hidden)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       ON CONFLICT (user_id) DO UPDATE SET band = EXCLUDED.band, display_name = EXCLUDED.display_name, avatar = EXCLUDED.avatar, consent = EXCLUDED.consent,
         guardian_email = EXCLUDED.guardian_email, consent_token_hash = EXCLUDED.consent_token_hash, consent_sent_at = EXCLUDED.consent_sent_at,
         consent_at = EXCLUDED.consent_at, bot = EXCLUDED.bot, bot_owned = EXCLUDED.bot_owned, summary_on = EXCLUDED.summary_on,
         summary_token_hash = EXCLUDED.summary_token_hash, summary_sent_week = EXCLUDED.summary_sent_week, updated_at = EXCLUDED.updated_at, board_hidden = EXCLUDED.board_hidden`,
      [p.user_id, p.band, p.display_name, p.avatar ? JSON.stringify(p.avatar) : null, p.consent, p.guardian_email, p.consent_token_hash, p.consent_sent_at, p.consent_at, p.bot ? JSON.stringify(p.bot) : null, JSON.stringify(p.bot_owned || []), !!p.summary_on, p.summary_token_hash || null, p.summary_sent_week || null, p.created_at, p.updated_at, !!p.board_hidden]
    );
  }
  async profileByToken(hash: string) {
    const r = await this.q('SELECT * FROM pg_al_profile WHERE consent_token_hash = $1', [hash]);
    return r.rows[0] ? this.prof(r.rows[0]) : null;
  }
  private prog = (r: any): LabProgress => ({ user_id: r.user_id, mission_id: r.mission_id, stars: r.stars, runs: r.runs, work: r.work, updated_at: iso(r.updated_at)! });
  async progressList(uid: string) {
    return (await this.q('SELECT user_id, mission_id, stars, runs, NULL AS work, updated_at FROM pg_al_progress WHERE user_id = $1', [uid])).rows.map(this.prog);
  }
  async getProgress(uid: string, mid: string) {
    const r = await this.q('SELECT * FROM pg_al_progress WHERE user_id = $1 AND mission_id = $2', [uid, mid]);
    return r.rows[0] ? this.prog(r.rows[0]) : null;
  }
  async saveProgress(r: LabProgress) {
    await this.q(
      `INSERT INTO pg_al_progress (user_id, mission_id, stars, runs, work, updated_at) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (user_id, mission_id) DO UPDATE SET stars = GREATEST(pg_al_progress.stars, EXCLUDED.stars), runs = EXCLUDED.runs,
         work = COALESCE(EXCLUDED.work, pg_al_progress.work), updated_at = EXCLUDED.updated_at`,
      [r.user_id, r.mission_id, r.stars, r.runs, r.work === undefined || r.work === null ? null : JSON.stringify(r.work), r.updated_at]
    );
  }
  async addXp(key: string, uid: string, xp: number, reason: string) {
    const r = await this.q('INSERT INTO pg_al_xp (key, user_id, xp, reason) VALUES ($1,$2,$3,$4) ON CONFLICT (key) DO NOTHING', [xpKey(uid, key), uid, xp, reason]);
    return (r.rowCount || 0) > 0;
  }
  async xpTotal(uid: string) {
    const r = await this.q('SELECT COALESCE(SUM(xp), 0)::int AS t FROM pg_al_xp WHERE user_id = $1', [uid]);
    return Number(r.rows[0]?.t || 0);
  }
  async xpRows(uid: string, prefix: string) {
    const r = await this.q("SELECT key, reason FROM pg_al_xp WHERE user_id = $1 AND starts_with(key, $2)", [uid, xpKey(uid, prefix)]);
    return r.rows.map((x: any) => ({ key: String(x.key).slice(uid.length + 1), reason: x.reason }));
  }
  async xpBetween(uid: string, fromIso: string, toIso: string) {
    const r = await this.q('SELECT COALESCE(SUM(xp), 0)::int AS t FROM pg_al_xp WHERE user_id = $1 AND at >= $2 AND at < $3', [uid, fromIso, toIso]);
    return Number(r.rows[0]?.t || 0);
  }
  async paidSince(uid: string, prefix: string, sinceIso: string) {
    const r = await this.q('SELECT COUNT(*)::int AS n FROM pg_al_xp WHERE user_id = $1 AND starts_with(key, $2) AND xp > 0 AND at >= $3', [uid, xpKey(uid, prefix), sinceIso]);
    return Number(r.rows[0]?.n || 0);
  }
  async badges(uid: string) {
    return (await this.q('SELECT badge FROM pg_al_badge WHERE user_id = $1 ORDER BY at', [uid])).rows.map((r: any) => r.badge);
  }
  async addBadge(uid: string, id: string) {
    const r = await this.q('INSERT INTO pg_al_badge (user_id, badge) VALUES ($1,$2) ON CONFLICT DO NOTHING', [uid, id]);
    return (r.rowCount || 0) > 0;
  }
  async getQuest(uid: string, qkey: string) {
    const r = await this.q('SELECT * FROM pg_al_quest WHERE user_id = $1 AND qkey = $2', [uid, qkey]);
    const x = r.rows[0];
    return x ? { user_id: x.user_id, qkey: x.qkey, progress: x.progress, goal: x.goal, done_at: iso(x.done_at) } : null;
  }
  async saveQuest(q: LabQuest) {
    await this.q(
      `INSERT INTO pg_al_quest (user_id, qkey, progress, goal, done_at) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (user_id, qkey) DO UPDATE SET progress = EXCLUDED.progress, done_at = COALESCE(pg_al_quest.done_at, EXCLUDED.done_at)`,
      [q.user_id, q.qkey, q.progress, q.goal, q.done_at]
    );
  }
  async questsDone(uid: string) {
    const r = await this.q('SELECT COUNT(*)::int AS n FROM pg_al_quest WHERE user_id = $1 AND done_at IS NOT NULL', [uid]);
    return Number(r.rows[0]?.n || 0);
  }
  async addDay(uid: string, day: string) {
    await this.q('INSERT INTO pg_al_day (user_id, day) VALUES ($1,$2) ON CONFLICT DO NOTHING', [uid, day]);
  }
  async summaryProfiles() {
    return (await this.q("SELECT * FROM pg_al_profile WHERE summary_on AND consent = 'granted' AND guardian_email IS NOT NULL")).rows.map(this.prof);
  }
  async profileBySummaryToken(hash: string) {
    const r = await this.q('SELECT * FROM pg_al_profile WHERE summary_token_hash = $1', [hash]);
    return r.rows[0] ? this.prof(r.rows[0]) : null;
  }
  async since(uid: string, sinceIso: string) {
    const reasons: Record<string, number> = {};
    for (const r of (await this.q('SELECT reason, COUNT(*)::int AS n FROM pg_al_xp WHERE user_id = $1 AND at >= $2 GROUP BY reason', [uid, sinceIso])).rows) reasons[r.reason] = r.n;
    const badges = (await this.q('SELECT badge FROM pg_al_badge WHERE user_id = $1 AND at >= $2 ORDER BY at', [uid, sinceIso])).rows.map((r: any) => r.badge);
    return { reasons, badges };
  }
  async days(uid: string) {
    return (await this.q("SELECT to_char(day, 'YYYY-MM-DD') AS d FROM pg_al_day WHERE user_id = $1 ORDER BY day DESC LIMIT 400", [uid])).rows.map((r: any) => r.d);
  }
}

export async function runLabMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_al_profile (
      user_id TEXT PRIMARY KEY, band TEXT, display_name TEXT, avatar JSONB, consent TEXT NOT NULL DEFAULT 'none',
      guardian_email TEXT, consent_token_hash TEXT, consent_sent_at TIMESTAMPTZ, consent_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS pg_al_profile_token ON pg_al_profile (consent_token_hash);
    ALTER TABLE pg_al_profile ADD COLUMN IF NOT EXISTS bot JSONB;
    ALTER TABLE pg_al_profile ADD COLUMN IF NOT EXISTS bot_owned JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE pg_al_profile ADD COLUMN IF NOT EXISTS summary_on BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE pg_al_profile ADD COLUMN IF NOT EXISTS summary_token_hash TEXT;
    ALTER TABLE pg_al_profile ADD COLUMN IF NOT EXISTS summary_sent_week TEXT;
    ALTER TABLE pg_al_profile ADD COLUMN IF NOT EXISTS board_hidden BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE INDEX IF NOT EXISTS pg_al_badge_at ON pg_al_badge (user_id, at);
    CREATE TABLE IF NOT EXISTS pg_al_progress (
      user_id TEXT NOT NULL, mission_id TEXT NOT NULL, stars INT NOT NULL DEFAULT 0, runs INT NOT NULL DEFAULT 0, work JSONB,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (user_id, mission_id)
    );
    CREATE TABLE IF NOT EXISTS pg_al_xp (
      key TEXT PRIMARY KEY, user_id TEXT NOT NULL, xp INT NOT NULL, reason TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS pg_al_xp_user ON pg_al_xp (user_id);
    CREATE INDEX IF NOT EXISTS pg_al_xp_user_at ON pg_al_xp (user_id, at);
    CREATE TABLE IF NOT EXISTS pg_al_badge (user_id TEXT NOT NULL, badge TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (user_id, badge));
    CREATE TABLE IF NOT EXISTS pg_al_quest (
      user_id TEXT NOT NULL, qkey TEXT NOT NULL, progress INT NOT NULL DEFAULT 0, goal INT NOT NULL, done_at TIMESTAMPTZ, PRIMARY KEY (user_id, qkey)
    );
    CREATE TABLE IF NOT EXISTS pg_al_day (user_id TEXT NOT NULL, day DATE NOT NULL, PRIMARY KEY (user_id, day));
  `);
  return true;
}

let store: LabStore = new MemoryLabStore();
export const labStore = () => store;
export const setLabStore = (s: LabStore) => (store = s);
export async function runLabBoot() {
  if (await runLabMigrations()) setLabStore(new PgLabStore());
}

// ---------------------------------------------------------------- logic
export interface LabDeps {
  store: LabStore;
  /** How many own agents the learner has saved (My Agents). */
  agentCount?: (uid: string) => Promise<number>;
  /** Sends the guardian's email; returns true when it went out. */
  mail?: (to: string, link: string, childName: string) => Promise<boolean>;
  /** TiE Coins (the site's ledger). Absent in tests that do not need them. */
  coins?: LabCoins;
  /** My published agents as cards (Gallery + Arcade). */
  agentCards?: (uid: string) => Promise<AgentCard[]>;
}
export interface AgentCard {
  id: string;
  title: string;
  emoji: string;
  tint: string;
  world: string;
  status: string;
  likes: number;
  remixes: number;
  tries: number;
  found: number;
  shield: number | null;
}
export interface LabCoins {
  /** Pays a rule once for `key`; returns the coins paid (0 when paid before, off or capped). */
  grant(uid: string, rule: 'agentlab_perfect' | 'agentlab_quest' | 'agentlab_week' | 'agentlab_fix' | 'agentlab_boss', key: string, note: string): Promise<number>;
  balance(uid: string): Promise<number>;
  /** Spends once for `key`; throws a LabError(402) when the balance is short. */
  spend(uid: string, key: string, coins: number, note: string): Promise<void>;
}

const blankProfile = (uid: string): LabProfile => {
  const t = now();
  return { user_id: uid, band: null, display_name: null, avatar: null, consent: 'none', guardian_email: null, consent_token_hash: null, consent_sent_at: null, consent_at: null, created_at: t, updated_at: t };
};
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Who may share (publish to the gallery or the Store)? Adults, and children whose guardian said yes. */
export function canShare(p: LabProfile | null): boolean {
  if (!p || !p.band) return false;
  return !isMinorBand(p.band) || p.consent === 'granted';
}
export async function sharingAllowed(uid: string, s: LabStore = store) {
  return canShare(await s.getProfile(uid));
}

const missionWorld = new Map(MISSIONS.map((m) => [m.id, m.sandbox]));
const teamIds = new Set(TEAM_MISSIONS.map((m) => m.id));
const bossIds = new Set(MISSIONS.filter((m) => missionMode(m) === 'boss').map((m) => m.id));

/**
 * A Boss is checked on its public days plus three secret days that change
 * every week (§21.10). The secret comes from the server's environment, so a
 * learner cannot tune an agent to days they have seen.
 */
const SEED_SECRET = process.env.AGENTLAB_SEED_SECRET || crypto.randomBytes(16).toString('hex');
export function secretSeeds(tag: string, week: string, n: number, secret = SEED_SECRET): number[] {
  const h = crypto.createHash('sha512').update(`${secret}|${tag}|${week}`).digest();
  return Array.from({ length: n }, (_, i) => 1000 + (h.readUInt32BE(i * 4) % 9000));
}
export const bossSeeds = (missionId: string, week: string, secret = SEED_SECRET) => secretSeeds(missionId, week, 3, secret);
const debugIds = new Set(MISSIONS.filter((m) => missionMode(m) === 'debug').map((m) => m.id));
/** First Predict guesses: mission id → right or wrong. */
async function predictions(d: LabDeps, uid: string) {
  const out: Record<string, boolean> = {};
  for (const r of await d.store.xpRows(uid, 'predict:')) out[r.key.slice('predict:'.length)] = r.reason === 'predict';
  return out;
}
const worldSize = MISSIONS.reduce<Record<string, number>>((acc, m) => ((acc[m.sandbox] = (acc[m.sandbox] || 0) + 1), acc), {});

async function stats(d: LabDeps, uid: string, prog: LabProgress[], guessed?: Record<string, boolean>): Promise<LabStats> {
  const g = guessed || (await predictions(d, uid));
  const worldDone: Record<string, number> = {};
  for (const r of prog) if (r.stars > 0) {
    const w = missionWorld.get(r.mission_id);
    if (w) worldDone[w] = (worldDone[w] || 0) + 1;
  }
  return {
    starsTotal: prog.reduce((s, r) => s + r.stars, 0),
    perfectCount: prog.filter((r) => r.stars >= 3).length,
    runs: prog.reduce((s, r) => s + r.runs, 0),
    worldDone,
    worldSize,
    questsDone: await d.store.questsDone(uid),
    streak: streakFrom(await d.store.days(uid)),
    agents: d.agentCount ? await d.agentCount(uid).catch(() => 0) : 0,
    debugDone: prog.filter((r) => r.stars > 0 && debugIds.has(r.mission_id)).length,
    predictRight: Object.values(g).filter(Boolean).length,
    bossesBeaten: prog.filter((r) => r.stars >= 3 && bossIds.has(r.mission_id)).length,
    bossesTotal: bossIds.size,
    seasonTiers: await seasonTiers(d, uid),
    teamsDone: prog.filter((r) => r.stars >= 3 && teamIds.has(r.mission_id)).length,
    teamsTotal: teamIds.size,
    arenaWeeks: (await d.store.xpRows(uid, 'arena:')).length,
    arenaTop: (await d.store.xpRows(uid, 'arena-top:')).length,
    tricksFound: (await d.store.xpRows(uid, 'trick:')).length,
    madePublished: (await d.store.xpRows(uid, 'made-ok:')).length,
    jamsEntered: (await d.store.xpRows(uid, 'jam:')).length,
    benchesPassed: (await d.store.xpRows(uid, 'bench:')).length,
    fixesMade: (await d.store.xpRows(uid, 'fix:')).length,
    ...(await cardCounts(d, uid, prog)),
  };
}

/** Arcade rules a learner tricked or fixed, as Glitch ids (`world:rule`). Rule ids are unique across worlds. */
async function glitchHits(d: LabDeps, uid: string) {
  const toId = (rule: string) => GLITCHES.find((g) => g.rule === rule)?.id;
  const tricked = (await d.store.xpRows(uid, 'trick:')).map((r) => toId(r.key.split(':')[2])).filter(Boolean) as string[];
  const fixed = (await d.store.xpRows(uid, 'fix:')).map((r) => toId(r.key.split(':')[2])).filter(Boolean) as string[];
  return { tricked, fixed };
}
async function cardCounts(d: LabDeps, uid: string, prog: LabProgress[]) {
  const stars = Object.fromEntries(prog.map((r) => [r.mission_id, r.stars]));
  const ideas = ideaCards(stars);
  const h = await glitchHits(d, uid);
  return { ideasEarned: ideas.filter((c) => c.earned).length, ideasTotal: ideas.length, glitchesCaught: glitchCards(stars, h.tricked, h.fixed).filter((c) => c.caught).length };
}

/** The card album: idea and Glitch cards worked out from what the learner did, plus their published agents. */
export async function labCards(d: LabDeps, uid: string) {
  const prog = await d.store.progressList(uid);
  const stars = Object.fromEntries(prog.map((r) => [r.mission_id, r.stars]));
  const h = await glitchHits(d, uid);
  return {
    ideas: ideaCards(stars),
    glitches: glitchCards(stars, h.tricked, h.fixed),
    agents: d.agentCards ? await d.agentCards(uid).catch(() => []) : [],
  };
}

/** Tiers reached in every season that has started (XP earned inside each window). */
export async function seasonTiers(d: LabDeps, uid: string, at = Date.now()): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const s of SEASONS) {
    if (at < seasonStartMs(s)) continue;
    out[s.id] = seasonTier(s, await d.store.xpBetween(uid, new Date(seasonStartMs(s)).toISOString(), new Date(seasonEndMs(s)).toISOString())).tier;
  }
  return out;
}

/** This season (or the next one) for the Passport and the season page. */
export async function seasonView(d: LabDeps, uid: string | null, at = Date.now(), season?: Season) {
  const now = season ? { season, live: at >= seasonStartMs(season) && at < seasonEndMs(season) } : seasonAt(at);
  if (!now) return null;
  const s = now.season;
  const xp = uid && now.live ? await d.store.xpBetween(uid, new Date(seasonStartMs(s)).toISOString(), new Date(Math.min(at + 1, seasonEndMs(s))).toISOString()) : 0;
  const tr = seasonTier(s, xp);
  return {
    id: s.id,
    title: s.title,
    blurb: s.blurb,
    emoji: s.emoji,
    start: s.start,
    end: s.end,
    starts_at: new Date(seasonStartMs(s)).toISOString(),
    ends_at: new Date(seasonEndMs(s)).toISOString(),
    live: now.live,
    tiers: s.tiers,
    xp_per_tier: s.xpPerTier,
    xp,
    tier: tr.tier,
    into: tr.into,
    title_now: seasonTitle(s, tr.tier),
    rewards: s.rewards,
    episodes_open: episodesOpen(s, at),
    episodes: s.episodes,
  };
}

/** Award any badges the learner now qualifies for; returns the new ones. */
async function awardBadges(d: LabDeps, uid: string, st: LabStats) {
  const have = new Set(await d.store.badges(uid));
  const fresh: string[] = [];
  for (const b of BADGES) if (!have.has(b.id) && b.test(st) && (await d.store.addBadge(uid, b.id))) fresh.push(b.id);
  return fresh;
}

const questKeys = (uid: string, at = Date.now()) => {
  const day = dayKey(at), week = weekKey(at);
  return { daily: { def: questFor(DAILY_QUESTS, uid, day), qkey: `d:${day}` }, weekly: { def: questFor(WEEKLY_QUESTS, uid, week), qkey: `w:${week}` } };
};
async function questView(d: LabDeps, uid: string, def: QuestDef, qkey: string) {
  const q = (await d.store.getQuest(uid, qkey)) || { user_id: uid, qkey, progress: 0, goal: def.goal, done_at: null };
  return { id: def.id, qkey, text: def.text, hi: def.hi, goal: def.goal, progress: Math.min(q.progress, def.goal), done: !!q.done_at, xp: qkey.startsWith('d:') ? XP_RULES.dailyQuest : XP_RULES.weeklyQuest };
}

/** Everything the Passport, the bar and the playground home need, in one read. */
export async function labMe(d: LabDeps, uid: string) {
  const profile = (await d.store.getProfile(uid)) || blankProfile(uid);
  const prog = await d.store.progressList(uid);
  const guessed = await predictions(d, uid);
  const st = await stats(d, uid, prog, guessed);
  const newBadges = await awardBadges(d, uid, st);
  const xp = await d.store.xpTotal(uid);
  const k = questKeys(uid);
  return {
    profile: { band: profile.band, display_name: profile.display_name, avatar: profile.avatar, consent: profile.consent, guardian_email_hint: profile.guardian_email ? profile.guardian_email.replace(/^(.).*(@.*)$/, '$1•••$2') : null },
    can_share: canShare(profile),
    stars: Object.fromEntries(prog.map((r) => [r.mission_id, r.stars])),
    xp,
    level: levelFromXp(xp),
    badges: await d.store.badges(uid),
    new_badges: newBadges,
    quests: { daily: await questView(d, uid, k.daily.def, k.daily.qkey), weekly: await questView(d, uid, k.weekly.def, k.weekly.qkey) },
    stats: { stars: st.starsTotal, perfect: st.perfectCount, runs: st.runs, streak: st.streak, quests_done: st.questsDone, agents: st.agents },
    name_choices: profile.display_name ? [] : displayNameChoices(uid),
    /** Predict missions already guessed: mission id → right on the first try. */
    predicted: guessed,
    /** The learner sees that their grown-up gets a weekly summary. */
    summary_on: !!profile.summary_on && profile.consent === 'granted',
    board_hidden: !!profile.board_hidden,
    season: await seasonView(d, uid),
    seasons: await seasonTiers(d, uid),
    bot: profile.bot || DEFAULT_BOT,
    bot_owned: profile.bot_owned || [],
    coins: d.coins ? await d.coins.balance(uid).catch(() => 0) : 0,
  };
}

/** Band, safe display name and avatar. Moving into a child band means a guardian must say yes (again). */
export async function setProfile(d: LabDeps, uid: string, body: any) {
  const p = (await d.store.getProfile(uid)) || blankProfile(uid);
  if (body?.band !== undefined) {
    if (!isLabBand(body.band)) throw new LabError(400, 'Pick your class.');
    const wasMinor = p.band ? isMinorBand(p.band) : true;
    p.band = body.band;
    if (!isMinorBand(body.band)) p.consent = 'not_needed';
    else if (p.consent === 'not_needed' || !wasMinor) p.consent = 'none';
  }
  if (body?.display_name !== undefined) {
    if (!isSafeDisplayName(body.display_name)) throw new LabError(400, 'Pick one of the names shown.');
    p.display_name = body.display_name.trim();
  }
  if (body?.board_hidden !== undefined) p.board_hidden = body.board_hidden === true;
  if (body?.avatar !== undefined) {
    const e = String(body.avatar?.emoji || '').slice(0, 8), t = String(body.avatar?.tint || '').slice(0, 16);
    if (!e || !/^[a-z]+$/.test(t)) throw new LabError(400, 'Pick a look.');
    p.avatar = { emoji: e, tint: t };
  }
  p.updated_at = now();
  await d.store.saveProfile(p);
  return labMe(d, uid);
}

/** Send (or re-send) the guardian's consent link. At most once every 10 minutes. */
export async function requestConsent(d: LabDeps, uid: string, body: any, siteLinkBase = '') {
  const p = await d.store.getProfile(uid);
  if (!p?.band) throw new LabError(400, 'Pick your class first.');
  if (!isMinorBand(p.band)) throw new LabError(400, 'No grown-up is needed for your account.');
  if (p.consent === 'granted') throw new LabError(409, 'A grown-up has already said yes.');
  const email = String(body?.guardian_email || '').trim().toLowerCase().slice(0, 120);
  if (!EMAIL.test(email)) throw new LabError(400, 'Type a grown-up’s email address.');
  if (p.consent_sent_at && Date.now() - Date.parse(p.consent_sent_at) < 10 * 60 * 1000) throw new LabError(429, 'We sent it a few minutes ago. Ask your grown-up to check their inbox and spam folder.');
  const token = crypto.randomBytes(24).toString('hex');
  p.guardian_email = email;
  p.consent_token_hash = sha(token);
  p.consent = 'pending';
  p.consent_sent_at = now();
  p.updated_at = now();
  await d.store.saveProfile(p);
  const sent = d.mail ? await d.mail(email, `${siteLinkBase}/agent-lab/consent?token=${token}`, p.display_name || 'your child') : false;
  return { consent: 'pending' as Consent, sent, ...(d.mail ? {} : { token }) };
}

/** What a guardian sees before saying yes: the display name and band only. */
export async function consentInfo(d: LabDeps, token: string) {
  if (!/^[a-f0-9]{48}$/.test(String(token || ''))) throw new LabError(404, 'This link is not valid any more.');
  const p = await d.store.profileByToken(sha(token));
  if (!p || p.consent !== 'pending') throw new LabError(404, 'This link is not valid any more.');
  return { display_name: p.display_name, band: p.band };
}
export async function approveConsent(d: LabDeps, token: string, body: any = {}) {
  if (!/^[a-f0-9]{48}$/.test(String(token || ''))) throw new LabError(404, 'This link is not valid any more.');
  const p = await d.store.profileByToken(sha(token));
  if (!p || p.consent !== 'pending') throw new LabError(404, 'This link is not valid any more.');
  p.consent = 'granted';
  p.consent_at = now();
  p.consent_token_hash = null;
  if (body?.weekly === true) {
    p.summary_on = true;
    p.summary_token_hash = sha(crypto.randomBytes(24).toString('hex'));
  }
  p.updated_at = now();
  await d.store.saveProfile(p);
  return { ok: true, display_name: p.display_name, weekly: !!p.summary_on };
}

const WORK_MAX = 64_000;

/** A mission run: the server scores the agent, keeps the best stars, pays XP once and moves quests. */
export async function recordLabRun(d: LabDeps, uid: string, body: any, at = Date.now()) {
  const mission = getMission(String(body?.mission_id || ''));
  if (!mission) throw new LabError(400, 'Unknown mission.');
  const sandbox = getSandbox(mission.sandbox)!;
  if (JSON.stringify(body?.spec ?? null).length > WORK_MAX) throw new LabError(413, 'This agent is too large.');
  if (body?.work !== undefined && JSON.stringify(body.work ?? null).length > WORK_MAX) throw new LabError(413, 'These blocks are too large to save.');
  const v = validateSpec(body?.spec, { sandboxTools: Object.keys(sandbox.tools) });
  if (!v.ok || !v.spec || v.spec.sandbox !== sandbox.id) throw new LabError(400, 'This agent does not fit the mission.');
  const boss = missionMode(mission) === 'boss';
  // A Boss also has to pass three secret days (never shown to the learner).
  const stars = await scoreMission(v.spec, sandbox, boss ? { ...mission, seeds: [...(mission.seeds || [1]), ...bossSeeds(mission.id, weekKey(at))] } : mission);
  const old = (await d.store.getProgress(uid, mission.id)) || { user_id: uid, mission_id: mission.id, stars: 0, runs: 0, work: null, updated_at: now() };
  const best = Math.max(old.stars, stars);
  await d.store.saveProgress({ ...old, stars: best, runs: old.runs + 1, work: body?.work !== undefined ? body.work : null, updated_at: now() });
  await d.store.addDay(uid, dayKey(at));

  let xpGained = 0;
  for (let k = old.stars + 1; k <= stars; k++) if (await d.store.addXp(`star:${mission.id}:${k}`, uid, XP_RULES.star, 'star')) xpGained += XP_RULES.star;
  const perfectNew = old.stars < 3 && stars === 3;
  if (perfectNew && (await d.store.addXp(`perfect:${mission.id}`, uid, XP_RULES.perfect, 'perfect'))) xpGained += XP_RULES.perfect;

  let coinsGained = 0;
  const payCoins = async (rule: Parameters<LabCoins['grant']>[1], key: string, note: string) => {
    if (d.coins) coinsGained += await d.coins.grant(uid, rule, key, note).catch(() => 0);
  };
  if (boss && stars === 3 && (await d.store.addXp(`boss:${mission.id}`, uid, XP_RULES.boss, 'boss'))) {
    xpGained += XP_RULES.boss;
    await payCoins('agentlab_boss', `al:boss:${uid}:${mission.id}`, `Beat "${mission.title}"`);
  }
  if (perfectNew) await payCoins('agentlab_perfect', `al:perfect:${uid}:${mission.id}`, `3 stars on "${mission.title}"`);
  const delta = { runs: 1, newStars: Math.max(0, stars - old.stars), perfect: perfectNew ? 1 : 0 };
  const k = questKeys(uid, at);
  const questsDone: string[] = [];
  for (const { def, qkey } of [k.daily, k.weekly]) {
    const q = (await d.store.getQuest(uid, qkey)) || { user_id: uid, qkey, progress: 0, goal: def.goal, done_at: null };
    if (q.done_at) continue;
    const add = def.metric === 'runs' ? delta.runs : def.metric === 'newStars' ? delta.newStars : delta.perfect;
    if (!add) continue;
    q.progress = Math.min(def.goal, q.progress + add);
    if (q.progress >= def.goal) {
      q.done_at = now();
      const pay = qkey.startsWith('d:') ? XP_RULES.dailyQuest : XP_RULES.weeklyQuest;
      if (await d.store.addXp(`quest:${qkey}`, uid, pay, 'quest')) xpGained += pay;
      questsDone.push(def.id);
      await payCoins(qkey.startsWith('d:') ? 'agentlab_quest' : 'agentlab_week', `al:quest:${uid}:${qkey}`, `Quest: ${def.text}`);
    }
    await d.store.saveQuest(q);
  }
  const st = await stats(d, uid, await d.store.progressList(uid));
  const newBadges = await awardBadges(d, uid, st);
  const xp = await d.store.xpTotal(uid);
  return { stars, best, xp_gained: xpGained, xp, level: levelFromXp(xp), quests_done: questsDone, new_badges: newBadges, coins_gained: coinsGained, ...(boss ? { boss: { secret_days: 3, passed: stars === 3 } } : {}) };
}

/**
 * A Predict guess. Only the first guess for a mission counts: it is stored as
 * an XP row (10 XP when right, 0 when wrong) whose unique key stops a retry.
 */
export async function recordPrediction(d: LabDeps, uid: string, body: any) {
  const mission = getMission(String(body?.mission_id || ''));
  if (!mission || missionMode(mission) !== 'predict' || !mission.predict) throw new LabError(400, 'This mission has no question.');
  const choice = Number(body?.choice);
  if (!Number.isInteger(choice) || choice < 0 || choice >= mission.predict.options.length) throw new LabError(400, 'Pick one of the answers.');
  const correct = choice === mission.predict.answer;
  // A guess after the agent has already run here is not a prediction: it is kept, but pays nothing.
  const late = ((await d.store.getProgress(uid, mission.id))?.runs || 0) > 0;
  const pays = correct && !late;
  const first = await d.store.addXp(`predict:${mission.id}`, uid, pays ? XP_RULES.predict : 0, pays ? 'predict' : late ? 'predict-late' : 'predict-miss');
  const guessed = await predictions(d, uid);
  const newBadges = first ? await awardBadges(d, uid, await stats(d, uid, await d.store.progressList(uid), guessed)) : [];
  const xp = await d.store.xpTotal(uid);
  return { correct, answer: mission.predict.answer, first, first_correct: guessed[mission.id] === true, xp_gained: first && pays ? XP_RULES.predict : 0, xp, level: levelFromXp(xp), new_badges: newBadges };
}

/**
 * Test Bench (Maker): the learner's own tests are run here on their agent.
 * A good set (5+ different questions, one it should not know, all passing)
 * pays XP once per mission. The tests are not stored.
 */
export async function recordBench(d: LabDeps, uid: string, body: any) {
  const mission = getMission(String(body?.mission_id || ''));
  if (!mission) throw new LabError(400, 'Unknown mission.');
  const sb = getSandbox(mission.sandbox)!;
  if (sb.band !== 'maker' || !BENCH_EXAMPLES[sb.id]) throw new LabError(400, 'The Test Bench is for Maker missions that answer questions.');
  const ws = body?.workspace;
  if (!ws || typeof ws !== 'object' || JSON.stringify(ws).length > WORK_MAX) throw new LabError(400, 'These blocks could not be read.');
  const spec = workspaceToSpec(ws, { sandbox: sb, name: 'My agent', band: mission.band }).spec;
  if (!validateSpec(spec, { sandboxTools: mission.tools }).ok) throw new LabError(400, 'Your agent uses blocks this mission does not have.');
  const cases = cleanBench(body?.cases);
  if (!cases.length) throw new LabError(400, 'Write at least one test.');
  const { results, passed, total } = await runBench(spec, sb, mission, cases);
  const earns = benchEarns(cases, passed);
  let xpGained = 0;
  if (earns.ok && (await d.store.addXp(`bench:${mission.id}`, uid, XP_RULES.bench, 'bench'))) xpGained = XP_RULES.bench;
  return { results, passed, total, earns: earns.ok, why: earns.why || null, xp_gained: xpGained, ...(await afterAward(d, uid)) };
}

/** Start of today in India, as an ISO time (daily caps reset at IST midnight). */
const istDayStart = (at = Date.now()) => new Date(Date.parse(`${dayKey(at)}T00:00:00+05:30`)).toISOString();

/**
 * Records an earned event once (its key) and pays XP unless today's cap for
 * that kind is reached; past the cap it is still recorded (so it counts for
 * badges and cannot be earned again) but pays nothing.
 */
export async function awardCapped(d: LabDeps, uid: string, key: string, xp: number, reason: string, capPrefix: string, cap: number) {
  const capped = (await d.store.paidSince(uid, capPrefix, istDayStart())) >= cap;
  const first = await d.store.addXp(key, uid, capped ? 0 : xp, reason);
  return { first, paid: first && !capped ? xp : 0, capped: first && capped };
}

/** New badges, XP and level after an award (Arcade tricks, fixes). */
export async function afterAward(d: LabDeps, uid: string) {
  const newBadges = await awardBadges(d, uid, await stats(d, uid, await d.store.progressList(uid)));
  const xp = await d.store.xpTotal(uid);
  return { new_badges: newBadges, xp, level: levelFromXp(xp) };
}

/** Wear My Bot parts: each must be open (badge, level, or bought). */
export async function setBot(d: LabDeps, uid: string, body: any) {
  const p = (await d.store.getProfile(uid)) || blankProfile(uid);
  const ctx = { badges: await d.store.badges(uid), level: levelFromXp(await d.store.xpTotal(uid)).level, owned: p.bot_owned || [], seasons: await seasonTiers(d, uid) };
  const c = cleanBotLook(body?.look, ctx);
  if (!c.look) throw new LabError(400, c.error || 'That look does not work.');
  p.bot = c.look;
  p.updated_at = now();
  await d.store.saveProfile(p);
  return labMe(d, uid);
}

/** Buy a coin part with earned TiE Coins (cosmetic only). Buying twice never pays twice. */
export async function buyBotPart(d: LabDeps, uid: string, body: any) {
  const part = botPart(String(body?.part || ''));
  if (!part || part.unlock.by !== 'coins') throw new LabError(400, 'That part is not for sale.');
  if (!d.coins) throw new LabError(503, 'Coins are not available right now.');
  const p = (await d.store.getProfile(uid)) || blankProfile(uid);
  const owned = p.bot_owned || [];
  if (!owned.includes(part.id)) {
    await d.coins.spend(uid, `al:bot:${uid}:${part.id}`, part.unlock.coins, `My Bot: ${part.name.en}`);
    p.bot_owned = [...owned, part.id].filter((id) => BOT_PARTS.some((x) => x.id === id));
    p.updated_at = now();
    await d.store.saveProfile(p);
  }
  return labMe(d, uid);
}

/** TiE Coins on the site's ledger (the JSON db): Agent Lab pays and spends only on rare events. */
export const siteCoins: LabCoins = {
  async grant(uid, rule, key, note) {
    const { loadDb, saveDb } = await import('../data/db');
    const { grant } = await import('../lib/coins');
    const db = loadDb();
    const ev = grant(db, uid, rule, key, (await import('../lib/coins')).ruleOf(db, rule).coins, note);
    if (ev) saveDb(db);
    return ev ? ev.coins : 0;
  },
  async balance(uid) {
    const { loadDb } = await import('../data/db');
    const { balanceOf } = await import('../lib/coins');
    return balanceOf(loadDb(), uid);
  },
  async spend(uid, key, coins, note) {
    const { loadDb, saveDb } = await import('../data/db');
    const { spend, CoinError } = await import('../lib/coins');
    const db = loadDb();
    try {
      spend(db, uid, key, coins, note);
    } catch (e) {
      if (e instanceof CoinError) throw new LabError(e.status, e.status === 402 ? 'Not enough TiE Coins yet. Earn more by playing!' : e.message);
      throw e;
    }
    saveDb(db);
  },
};

// ---------------------------------------------------------------- weekly summary for guardians

/** Turn the summary on or off from the link in the email (the link is the key). */
export async function summaryByToken(d: LabDeps, token: string, on?: boolean) {
  if (!/^[a-f0-9]{48}$/.test(String(token || ''))) throw new LabError(404, 'This link is not valid any more.');
  const p = await d.store.profileBySummaryToken(sha(token));
  if (!p) throw new LabError(404, 'This link is not valid any more.');
  if (typeof on === 'boolean' && p.summary_on !== on) {
    p.summary_on = on;
    p.updated_at = now();
    await d.store.saveProfile(p);
  }
  return { display_name: p.display_name, on: !!p.summary_on };
}

export interface WeekSummary {
  name: string;
  week: string;
  days: number;
  stars: number;
  quests: number;
  tricks: number;
  fixes: number;
  badges: string[];
  level: number;
  ideas: number;
  ideasTotal: number;
}

/** One learner's week (Monday to Sunday, IST). Null when nothing happened: we never send an empty week. */
export async function weekSummary(d: LabDeps, uid: string, at = Date.now()): Promise<WeekSummary | null> {
  const p = await d.store.getProfile(uid);
  if (!p) return null;
  const week = weekKey(at);
  const since = new Date(Date.parse(`${week}T00:00:00+05:30`)).toISOString();
  const days = (await d.store.days(uid)).filter((x) => x >= week && x <= dayKey(at)).length;
  if (!days) return null;
  const s = await d.store.since(uid, since);
  const prog = await d.store.progressList(uid);
  const cc = await cardCounts(d, uid, prog);
  return {
    name: p.display_name || 'Your child',
    week,
    days,
    stars: s.reasons.star || 0,
    quests: s.reasons.quest || 0,
    tricks: s.reasons.trick || 0,
    fixes: s.reasons.fix || 0,
    badges: s.badges.map((b) => BADGES.find((x) => x.id === b)?.name || b),
    level: levelFromXp(await d.store.xpTotal(uid)).level,
    ideas: cc.ideasEarned,
    ideasTotal: cc.ideasTotal,
  };
}

/**
 * Sunday evening (after 18:00 IST): one summary per opted-in guardian per week.
 * The week is marked before sending, so a crash never sends twice.
 */
export async function sendWeeklySummaries(d: LabDeps, send: (to: string, s: WeekSummary, offToken: string) => Promise<boolean>, at = Date.now()) {
  const ist = new Date(at + 330 * 60_000);
  if (ist.getUTCDay() !== 0 || ist.getUTCHours() < 18) return { due: 0, sent: 0 };
  const week = weekKey(at);
  let due = 0;
  let sent = 0;
  for (const p of await d.store.summaryProfiles()) {
    if (p.summary_sent_week === week || !p.guardian_email) continue;
    due++;
    // A fresh link each week; the old one stops working (it was in an older email).
    const off = crypto.randomBytes(24).toString('hex');
    await d.store.saveProfile({ ...p, summary_sent_week: week, summary_token_hash: sha(off), updated_at: now() });
    const s = await weekSummary(d, p.user_id, at);
    if (s && (await send(p.guardian_email, s, off).catch(() => false))) sent++;
  }
  return { due, sent };
}

/** The summary email (transactional: no marketing list). */
export async function sendSummaryMail(to: string, s: WeekSummary, offToken: string): Promise<boolean> {
  try {
    const { loadDb, saveDb } = await import('../data/db');
    const { queueMessage, dispatchMessage } = await import('../lib/email/send');
    const db = loadDb();
    const message = queueMessage(db, {
      email: to,
      lead_id: '',
      template_id: 'agentlab-weekly',
      subject: `${s.name}'s week in the Agent Lab`.slice(0, 50),
      vars: {
        child_name: s.name,
        days: String(s.days),
        stars: String(s.stars),
        quests: String(s.quests),
        tricks: String(s.tricks),
        fixes: String(s.fixes),
        badges: s.badges.join(', '),
        level: String(s.level),
        ideas: `${s.ideas} of ${s.ideasTotal}`,
        off_url: `/agent-lab/summary?token=${offToken}`,
      },
    });
    saveDb(db);
    const r = await dispatchMessage(message.id);
    return r.ok && r.status === 'sent';
  } catch {
    return false;
  }
}

/** Off unless AGENTLAB_WEEKLY_SUMMARY=1 (dev shares real inboxes). Checks every 30 minutes. */
let summaryStarted = false;
export function startWeeklySummaryScheduler(deps: () => LabDeps) {
  if (summaryStarted) return;
  summaryStarted = true;
  if (process.env.AGENTLAB_WEEKLY_SUMMARY !== '1') {
    console.log('[AgentLab] weekly guardian summary is off (set AGENTLAB_WEEKLY_SUMMARY=1 to enable)');
    return;
  }
  const tick = async () => {
    try {
      const r = await sendWeeklySummaries(deps(), sendSummaryMail);
      if (r.due) console.log(`[AgentLab] weekly summaries: ${r.due} due, ${r.sent} sent`);
    } catch (e: any) {
      console.warn('[AgentLab] weekly summary pass failed:', e?.message);
    }
  };
  setInterval(tick, 30 * 60_000).unref?.();
}

/**
 * A Team Board run (W3): 2 to 4 members (the learner's own blocks, or a
 * mission's starters) and the Captain's arrows, scored here on every day.
 */
/**
 * A team from a request: members are a starter (Team Board practice only) or
 * the learner's own blocks; the Captain's arrows are checked. Throws a reason
 * in plain words.
 */
export function compileTeam(m: Mission, body: any, opts: { starters?: boolean } = {}) {
  const sb = getSandbox(m.sandbox)!;
  const raw = Array.isArray(body?.members) ? body.members.slice(0, 5) : [];
  const members = [];
  for (const x of raw) {
    const name = String(x?.name || '').trim().slice(0, 40);
    if (x?.starter) {
      if (opts.starters === false) throw new LabError(400, 'Contest teams are made of your own agents, not the ready-made ones.');
      const st = m.team?.starters.find((s) => s.name === String(x.starter));
      if (!st) throw new LabError(400, 'Unknown starter agent.');
      members.push({ name, spec: { ...st.spec, name } });
    } else {
      if (!x?.workspace || typeof x.workspace !== 'object' || JSON.stringify(x.workspace).length > WORK_MAX) throw new LabError(400, `The blocks of ${name || 'a member'} could not be read.`);
      members.push({ name, spec: workspaceToSpec(x.workspace, { sandbox: sb, name, band: m.band }).spec });
    }
  }
  const c = cleanTeam(sb, m, members, body?.routes);
  if (!c.spec) throw new LabError(400, c.error || 'This team cannot run.');
  return { spec: c.spec, routes: c.routes!, sb, raw };
}

export async function recordTeamRun(d: LabDeps, uid: string, body: any, at = Date.now()) {
  const m = teamMission(String(body?.mission_id || ''));
  if (!m || !m.team) throw new LabError(400, 'Unknown team mission.');
  const sb = getSandbox(m.sandbox)!;
  const raw = Array.isArray(body?.members) ? body.members.slice(0, 5) : [];
  const c = compileTeam(m, body);
  const stars = await scoreMission(c.spec, sb, m);
  const old = (await d.store.getProgress(uid, m.id)) || { user_id: uid, mission_id: m.id, stars: 0, runs: 0, work: null, updated_at: now() };
  await d.store.saveProgress({ ...old, stars: Math.max(old.stars, stars), runs: old.runs + 1, work: { members: raw.map((x: any) => ({ name: x?.name, starter: x?.starter || null })), routes: c.routes }, updated_at: now() });
  await d.store.addDay(uid, dayKey(at));
  let xpGained = 0;
  if (stars === 3 && (await d.store.addXp(`team:${m.id}`, uid, XP_RULES.team, 'team'))) xpGained = XP_RULES.team;
  const after = await afterAward(d, uid);
  return { stars, best: Math.max(old.stars, stars), xp_gained: xpGained, ...after };
}

/** First sign-in on a device: bring its stars along. No XP for merged stars (they were not scored here). */
export async function mergeDeviceStars(d: LabDeps, uid: string, body: any) {
  const raw = body?.stars && typeof body.stars === 'object' ? body.stars : {};
  let merged = 0;
  for (const [mid, val] of Object.entries(raw).slice(0, 200)) {
    if (!getMission(mid)) continue;
    const s = Math.max(0, Math.min(3, Math.floor(Number(val) || 0)));
    if (!s) continue;
    const old = await d.store.getProgress(uid, mid);
    if (old && old.stars >= s) continue;
    await d.store.saveProgress({ user_id: uid, mission_id: mid, stars: s, runs: old?.runs || 0, work: null, updated_at: now() });
    merged++;
  }
  return { merged, me: await labMe(d, uid) };
}

/** The guardian email (transactional, no marketing list). */
export async function sendConsentMail(to: string, link: string, childName: string): Promise<boolean> {
  try {
    const { loadDb, saveDb } = await import('../data/db');
    const { queueMessage, dispatchMessage } = await import('../lib/email/send');
    const db = loadDb();
    const message = queueMessage(db, {
      email: to,
      lead_id: '',
      template_id: 'agentlab-consent',
      subject: `${childName} wants to share an AI agent`.slice(0, 50),
      vars: { child_name: childName, cta_url: link.includes('/agent-lab/') ? link.slice(link.indexOf('/agent-lab/')) : link },
    });
    saveDb(db);
    const r = await dispatchMessage(message.id);
    return r.ok && r.status === 'sent';
  } catch {
    return false;
  }
}
