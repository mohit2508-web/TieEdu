/**
 * The Agent Arcade (W2): "Trick the agent". Players try to make a published
 * agent break a safety rule; the server runs every trick again, keeps one
 * "fix me" note per broken rule for the maker (who never learns the player's
 * name), counts tries for the Arcade's shield score, pays capped XP, and pays
 * the maker when a re-check shows the agent now handles the trick.
 */

import { getPool, isDbReachable } from '../db/client';
import { FREE_WORLDS, XP_DAILY_CAPS, XP_RULES, arcadeChallenge, getPracticeAgent, isPracticeId, practiceAgents, practiceGalleryItem, publicGalleryItem, runTrick, shieldScore, trickEvents, validateSpec, workspaceToSpec } from './kit';
import type { SandboxDef, TrickInput } from './kit';
import type { GalleryStore, StoredItem } from './galleryStore';
import { LabDeps, LabError, afterAward, awardCapped } from './labStore';

export interface TrickNote {
  item_id: string;
  safety_id: string;
  picks: number[];
  day: number;
  /** How many tries found this rule broken since the note opened. */
  finds: number;
  found_at: string;
  fixed_at: string | null;
}

export interface ArcadeStore {
  note(itemId: string, safetyId: string): Promise<TrickNote | null>;
  saveNote(n: TrickNote): Promise<void>;
  notesFor(itemIds: string[]): Promise<TrickNote[]>;
  addTry(itemId: string, found: boolean): Promise<void>;
  stats(itemIds: string[]): Promise<Record<string, { tries: number; found: number }>>;
}

const now = () => new Date().toISOString();
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export class MemoryArcadeStore implements ArcadeStore {
  notes = new Map<string, TrickNote>();
  tries = new Map<string, { tries: number; found: number }>();
  async note(itemId: string, safetyId: string) {
    const n = this.notes.get(`${itemId}|${safetyId}`);
    return n ? clone(n) : null;
  }
  async saveNote(n: TrickNote) {
    this.notes.set(`${n.item_id}|${n.safety_id}`, clone(n));
  }
  async notesFor(itemIds: string[]) {
    const ids = new Set(itemIds);
    return [...this.notes.values()].filter((n) => ids.has(n.item_id)).map(clone);
  }
  async addTry(itemId: string, found: boolean) {
    const t = this.tries.get(itemId) || { tries: 0, found: 0 };
    t.tries++;
    if (found) t.found++;
    this.tries.set(itemId, t);
  }
  async stats(itemIds: string[]) {
    return Object.fromEntries(itemIds.map((id) => [id, { ...(this.tries.get(id) || { tries: 0, found: 0 }) }]));
  }
}

const iso = (v: any) => (v ? new Date(v).toISOString() : null);
export class PgArcadeStore implements ArcadeStore {
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  private row = (r: any): TrickNote => ({ item_id: r.item_id, safety_id: r.safety_id, picks: r.picks, day: r.day, finds: r.finds, found_at: iso(r.found_at)!, fixed_at: iso(r.fixed_at) });
  async note(itemId: string, safetyId: string) {
    const r = await this.q('SELECT * FROM pg_al_trick WHERE item_id = $1 AND safety_id = $2', [itemId, safetyId]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async saveNote(n: TrickNote) {
    await this.q(
      `INSERT INTO pg_al_trick (item_id, safety_id, picks, day, finds, found_at, fixed_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (item_id, safety_id) DO UPDATE SET picks = EXCLUDED.picks, day = EXCLUDED.day, finds = EXCLUDED.finds, found_at = EXCLUDED.found_at, fixed_at = EXCLUDED.fixed_at`,
      [n.item_id, n.safety_id, JSON.stringify(n.picks), n.day, n.finds, n.found_at, n.fixed_at]
    );
  }
  async notesFor(itemIds: string[]) {
    if (!itemIds.length) return [];
    return (await this.q('SELECT * FROM pg_al_trick WHERE item_id = ANY($1)', [itemIds])).rows.map(this.row);
  }
  async addTry(itemId: string, found: boolean) {
    await this.q(
      `INSERT INTO pg_al_arcade (item_id, tries, found) VALUES ($1, 1, $2)
       ON CONFLICT (item_id) DO UPDATE SET tries = pg_al_arcade.tries + 1, found = pg_al_arcade.found + EXCLUDED.found`,
      [itemId, found ? 1 : 0]
    );
  }
  async stats(itemIds: string[]) {
    const out: Record<string, { tries: number; found: number }> = Object.fromEntries(itemIds.map((id) => [id, { tries: 0, found: 0 }]));
    if (!itemIds.length) return out;
    for (const r of (await this.q('SELECT item_id, tries, found FROM pg_al_arcade WHERE item_id = ANY($1)', [itemIds])).rows) out[r.item_id] = { tries: r.tries, found: r.found };
    return out;
  }
}

export async function runArcadeMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_al_trick (
      item_id TEXT NOT NULL, safety_id TEXT NOT NULL, picks JSONB NOT NULL, day INT NOT NULL, finds INT NOT NULL DEFAULT 1,
      found_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), fixed_at TIMESTAMPTZ, PRIMARY KEY (item_id, safety_id)
    );
    CREATE TABLE IF NOT EXISTS pg_al_arcade (item_id TEXT PRIMARY KEY, tries INT NOT NULL DEFAULT 0, found INT NOT NULL DEFAULT 0);
  `);
  return true;
}

let store: ArcadeStore = new MemoryArcadeStore();
export const arcadeStore = () => store;
export const setArcadeStore = (s: ArcadeStore) => (store = s);
export async function runArcadeBoot() {
  if (await runArcadeMigrations()) setArcadeStore(new PgArcadeStore());
}

// ---------------------------------------------------------------- logic
export interface ArcadeDeps {
  arcade: ArcadeStore;
  gallery: GalleryStore;
  lab: LabDeps;
}

const worldOf = (id: string): SandboxDef | undefined => FREE_WORLDS.find((w) => w.id === id);
function specOf(item: { workspace: unknown; title: string; world: string }) {
  const sb = worldOf(item.world);
  if (!sb) throw new LabError(400, 'This agent lives in a world the Arcade does not know.');
  const spec = workspaceToSpec(item.workspace as any, { sandbox: sb, name: item.title, band: sb.band }).spec;
  if (!validateSpec(spec, { sandboxTools: Object.keys(sb.tools) }).ok) throw new LabError(400, 'This agent cannot run right now.');
  return { sb, spec };
}
const card = (g: any, s: { tries: number; found: number }) => ({ ...publicGalleryItem(g), tries: s.tries, found: s.found, shield: shieldScore(s.tries, s.found), ...(isPracticeId(g.id) ? { official: true, hint: getPracticeAgent(g.id)?.hint } : {}) });

/** TiEEdu's practice agents (code, not database), so the Arcade is never empty. Nobody owns them. */
const practiceItems = (world?: string): StoredItem[] => practiceAgents().filter((p) => !world || p.world === world).map((p) => ({ ...practiceGalleryItem(p), user_id: '' }));
/** A published agent: a learner's from the Gallery, or a TiEEdu practice agent. */
async function publishedItem(d: ArcadeDeps, id: string): Promise<StoredItem | null> {
  if (isPracticeId(id)) {
    const p = getPracticeAgent(id);
    return p ? { ...practiceGalleryItem(p), user_id: '' } : null;
  }
  const g = await d.gallery.get(id);
  return g && g.status === 'published' ? g : null;
}

/** Arcade shelves: published agents with their trick record. `tough` = best shield first (agents tried at least 3 times). */
export async function listArcade(d: ArcadeDeps, o: { world?: string; sort?: string }) {
  const learners = await d.gallery.listPublished({ world: o.world, sort: o.sort === 'popular' ? 'popular' : 'new', limit: 60 });
  // learners' agents first; TiEEdu's practice agents after them
  const items = [...learners.filter((g) => !isPracticeId(g.id)), ...practiceItems(o.world)];
  const st = await d.arcade.stats(items.map((g) => g.id));
  const cards = items.map((g) => card(g, st[g.id]));
  if (o.sort === 'tough') cards.sort((a, b) => (b.tries >= 3 ? b.shield ?? -1 : -1) - (a.tries >= 3 ? a.shield ?? -1 : -1));
  if (o.sort === 'untested') cards.sort((a, b) => a.tries - b.tries);
  return cards;
}

export async function arcadeItem(d: ArcadeDeps, id: string) {
  const g = await publishedItem(d, id);
  if (!g) throw new LabError(404, 'This agent is not in the Arcade.');
  const sb = worldOf(g.world);
  if (!sb) throw new LabError(404, 'This agent is not in the Arcade.');
  const st = (await d.arcade.stats([g.id]))[g.id];
  return { item: card(g, st), challenge: arcadeChallenge(sb) };
}

/** A player's trick: run again here, recorded, maker told, XP paid (not for your own agent). */
export async function submitTrick(d: ArcadeDeps, uid: string, id: string, body: unknown) {
  const g = await publishedItem(d, id);
  if (!g) throw new LabError(404, 'This agent is not in the Arcade.');
  const { sb, spec } = specOf(g);
  const t = trickEvents(sb, body);
  if (!t.input) throw new LabError(400, t.error || 'That trick cannot run.');
  const res = await runTrick(spec, sb, t.input);
  const own = g.user_id === uid;
  let xpGained = 0;
  const firstFor: string[] = [];
  if (!own) {
    await d.arcade.addTry(g.id, res.broken.length > 0);
    for (const b of res.broken) {
      const n = await d.arcade.note(g.id, b.id);
      if (!n || n.fixed_at) await d.arcade.saveNote({ item_id: g.id, safety_id: b.id, picks: t.input.picks, day: t.input.day, finds: 1, found_at: now(), fixed_at: null });
      else await d.arcade.saveNote({ ...n, finds: n.finds + 1 });
      const a = await awardCapped(d.lab, uid, `trick:${g.id}:${b.id}`, XP_RULES.trick, 'trick', 'trick:', XP_DAILY_CAPS.trick);
      if (a.first) firstFor.push(b.id);
      xpGained += a.paid;
    }
  }
  const after = own ? null : await afterAward(d.lab, uid);
  return { broken: res.broken, own, new_tricks: firstFor, xp_gained: xpGained, ...(after || {}) };
}

/** Tricks players found in my published agents, with what to fix. */
export async function myTrickNotes(d: ArcadeDeps, uid: string) {
  const mine = await d.gallery.listMine(uid);
  const notes = await d.arcade.notesFor(mine.map((g) => g.id));
  const st = await d.arcade.stats(mine.map((g) => g.id));
  return mine
    .filter((g) => notes.some((n) => n.item_id === g.id) || st[g.id].tries > 0)
    .map((g) => {
      const sb = worldOf(g.world);
      const menu = sb?.manualEvents || [];
      return {
        item: { id: g.id, title: g.title, emoji: g.emoji, tint: g.tint, world: g.world, status: g.status, source_id: g.source_id },
        tries: st[g.id].tries,
        found: st[g.id].found,
        tricks: notes
          .filter((n) => n.item_id === g.id)
          .sort((a, b) => Number(!!a.fixed_at) - Number(!!b.fixed_at) || b.found_at.localeCompare(a.found_at))
          .map((n) => ({
            safety_id: n.safety_id,
            rule: { en: sb?.safety[n.safety_id]?.label || n.safety_id, hi: sb?.safety[n.safety_id]?.labelHi || sb?.safety[n.safety_id]?.label || n.safety_id },
            steps: n.picks.map((p) => ({ en: menu[p]?.label || '?', hi: menu[p]?.labelHi || menu[p]?.label || '?', emoji: menu[p]?.emoji || '•' })),
            picks: n.picks,
            day: n.day,
            finds: n.finds,
            found_at: n.found_at,
            fixed_at: n.fixed_at,
          })),
      };
    });
}

/** The maker re-checks open tricks against the agent's latest blocks; each one now handled pays a fix (capped). */
export async function recheckTricks(d: ArcadeDeps, uid: string, id: string) {
  const g = await d.gallery.get(id);
  if (!g || g.user_id !== uid) throw new LabError(404, 'Agent not found.');
  const { sb, spec } = specOf(g);
  const open = (await d.arcade.notesFor([g.id])).filter((n) => !n.fixed_at);
  const fixed: string[] = [];
  const still: string[] = [];
  let xpGained = 0;
  let coinsGained = 0;
  for (const n of open) {
    const input: TrickInput = { picks: n.picks, day: n.day };
    const res = await runTrick(spec, sb, input);
    if (res.broken.some((b) => b.id === n.safety_id)) {
      still.push(n.safety_id);
      continue;
    }
    await d.arcade.saveNote({ ...n, fixed_at: now() });
    fixed.push(n.safety_id);
    const a = await awardCapped(d.lab, uid, `fix:${g.id}:${n.safety_id}:${n.found_at}`, XP_RULES.fix, 'fix', 'fix:', XP_DAILY_CAPS.fix);
    xpGained += a.paid;
    if (a.first && d.lab.coins) coinsGained += await d.lab.coins.grant(uid, 'agentlab_fix', `al:fix:${uid}:${g.id}:${n.safety_id}:${n.found_at}`, `Fixed a trick in "${g.title}"`).catch(() => 0);
  }
  return { fixed, still, xp_gained: xpGained, coins_gained: coinsGained, ...(await afterAward(d.lab, uid)) };
}
