import * as store from './store';
import { STREAK_BADGE_DAYS, addDays } from './engine';
import { loadDb, saveDb } from '../data/db';
import { grant, ledgerOf, ruleOf, type CoinRuleId } from '../lib/coins';

/**
 * TiE Coins for AIQ (AIQ_NEXT_LEVEL_PLAN.md §2.5).
 *
 * Coins live in the JSON store, and on test day thousands of students submit
 * within three hours. Granting on every submit would rewrite that store each
 * time, so instead a sweep runs every few minutes: it reads who has earned
 * what from PostgreSQL, grants everything still unpaid, and saves once.
 * `grant()` is idempotent by key, so a sweep can never pay twice.
 *
 * Every rule starts switched off (lib/coins.ts); nothing is paid until an
 * admin turns the AIQ rules on.
 */

const RULES: CoinRuleId[] = ['aiq_streak', 'aiq_warmup', 'aiq_test', 'aiq_friend', 'aiq_ambassador'];
const TICK_MS = 5 * 60_000;

/** Longest run of consecutive days. */
function longest(days: string[]): number {
  const sorted = [...new Set(days)].sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && addDays(sorted[i - 1], 1) === sorted[i] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

export interface SweepItem { user_id: string; rule: CoinRuleId; key: string; note: string }

/** What is owed, as idempotency keys. Pure over the rows given. */
export function owed(input: {
  days: Map<string, string[]>;
  warmups: { user_id: string; round: string }[];
  tests: { user_id: string; referred_by: string | null }[];
  ambassadors: { user_id: string }[];
}): SweepItem[] {
  const out: SweepItem[] = [];
  for (const [user, days] of input.days) {
    if (longest(days) >= STREAK_BADGE_DAYS) out.push({ user_id: user, rule: 'aiq_streak', key: `aiq:streak7:${user}`, note: 'AIQ: 7-day daily question streak' });
  }
  for (const w of input.warmups) out.push({ user_id: w.user_id, rule: 'aiq_warmup', key: `aiq:warmup:${w.round}:${w.user_id}`, note: 'AIQ: finished a Warm-up Sunday' });
  for (const t of input.tests) {
    out.push({ user_id: t.user_id, rule: 'aiq_test', key: `aiq:test:${t.user_id}`, note: 'AIQ: finished the AIQ India 2027 test' });
    if (t.referred_by) out.push({ user_id: t.referred_by, rule: 'aiq_friend', key: `aiq:friend:${t.user_id}`, note: 'AIQ: a friend you invited finished the test' });
  }
  for (const a of input.ambassadors) out.push({ user_id: a.user_id, rule: 'aiq_ambassador', key: `aiq:ambassador:${a.user_id}`, note: 'AIQ: Campus Ambassador' });
  return out;
}

/** Pays everything owed under rules that are on. One save. Returns coins rows written. */
export async function sweepAiqCoins(now = new Date()): Promise<number> {
  const rulesDb = loadDb();
  const on = RULES.filter((r) => ruleOf(rulesDb, r)?.on && ruleOf(rulesDb, r).coins > 0);
  if (!on.length) return 0;
  const [days, warmups, tests, ambassadors] = await Promise.all([
    on.includes('aiq_streak') ? store.allDailyDays() : Promise.resolve(new Map<string, string[]>()),
    on.includes('aiq_warmup') ? store.warmupFinishers() : Promise.resolve([]),
    on.includes('aiq_test') || on.includes('aiq_friend') ? store.testFinishers() : Promise.resolve([]),
    on.includes('aiq_ambassador') ? store.listAmbassadors('approved') : Promise.resolve([]),
  ]);
  // A fresh load after the awaits, and no awaits from here to the save, so
  // nothing written to the store meanwhile is lost.
  const db = loadDb();
  const paid = new Set(ledgerOf(db).map((e) => e.key));
  // Only users who still have a TiEEdu account.
  const users = new Set((db.users || []).map((u: any) => u.id));
  let n = 0;
  for (const item of owed({ days, warmups, tests, ambassadors })) {
    if (!on.includes(item.rule) || paid.has(item.key) || !users.has(item.user_id)) continue;
    if (grant(db, item.user_id, item.rule, item.key, ruleOf(db, item.rule).coins, item.note, null, now)) {
      paid.add(item.key);
      n++;
    }
  }
  if (n) saveDb(db);
  return n;
}

let started = false;

export function startAiqCoinSweep(): void {
  if (started) return;
  started = true;
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try { await sweepAiqCoins(); } catch { /* the next sweep retries */ } finally { running = false; }
  }, TICK_MS);
  timer.unref?.();
}
