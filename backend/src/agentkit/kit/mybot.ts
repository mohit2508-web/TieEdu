// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * My Bot (AGENTIC_PLAYGROUND_PLAN.md §19.4 A, §21.9, W2): a learner's own
 * Tiko-style robot. Parts unlock by learning (badges and levels) or are bought
 * with TiE Coins that were earned, never with money. Cosmetic only: no part
 * changes stars, XP, hints or scores.
 */

import type { Text } from './sandbox';

export type BotPartKind = 'head' | 'eyes' | 'antenna' | 'color' | 'extra';
export type BotUnlock = { by: 'free' } | { by: 'badge'; badge: string } | { by: 'level'; level: number } | { by: 'coins'; coins: number } | { by: 'season'; season: string; tier: number };

export interface BotPart {
  id: string;
  kind: BotPartKind;
  name: Text;
  unlock: BotUnlock;
}

const P = (id: string, kind: BotPartKind, en: string, hi: string, unlock: BotUnlock): BotPart => ({ id, kind, name: { en, hi }, unlock });
const free = { by: 'free' } as const;
const badge = (b: string) => ({ by: 'badge', badge: b }) as const;
const level = (n: number) => ({ by: 'level', level: n }) as const;
const coins = (n: number) => ({ by: 'coins', coins: n }) as const;
const season = (id: string, tier: number) => ({ by: 'season', season: id, tier }) as const;

export const BOT_PARTS: BotPart[] = [
  P('head-pot', 'head', 'Tiffin pot', 'टिफ़िन डिब्बा', free),
  P('head-round', 'head', 'Round', 'गोल', free),
  P('head-box', 'head', 'Box', 'डिब्बा', level(2)),
  P('head-tall', 'head', 'Tall', 'लंबा', badge('first-star')),
  P('head-dome', 'head', 'Glass dome', 'काँच का गुंबद', coins(60)),

  P('eyes-dots', 'eyes', 'Dots', 'बिंदु', free),
  P('eyes-happy', 'eyes', 'Happy', 'खुश', free),
  P('eyes-visor', 'eyes', 'Visor', 'वाइज़र', badge('glitch-1')),
  P('eyes-star', 'eyes', 'Star eyes', 'तारा आँखें', badge('stars-10')),
  P('eyes-shades', 'eyes', 'Shades', 'चश्मा', level(4)),
  P('eyes-heart', 'eyes', 'Heart eyes', 'दिल वाली आँखें', coins(40)),

  P('ant-none', 'antenna', 'None', 'कोई नहीं', free),
  P('ant-leaf', 'antenna', 'Leaf', 'पत्ता', free),
  P('ant-ball', 'antenna', 'Ball', 'गेंद', level(2)),
  P('ant-bolt', 'antenna', 'Lightning', 'बिजली', badge('first-run')),
  P('ant-star', 'antenna', 'Star', 'तारा', badge('perfect')),
  P('ant-crown', 'antenna', 'Crown', 'ताज', badge('stars-30')),
  P('ant-dish', 'antenna', 'Satellite dish', 'डिश', coins(80)),
  P('ant-plume', 'antenna', 'Parade plume', 'परेड कलगी', season('s1', 10)),
  P('ant-peacock', 'antenna', 'Peacock crest', 'मोर कलगी', season('s1', 30)),

  P('col-silver', 'color', 'Silver', 'चाँदी', free),
  P('col-sun', 'color', 'Sun', 'धूप', free),
  P('col-sky', 'color', 'Sky', 'आसमान', free),
  P('col-mint', 'color', 'Mint', 'पुदीना', level(2)),
  P('col-grape', 'color', 'Grape', 'अंगूर', level(3)),
  P('col-coral', 'color', 'Coral', 'मूँगा', level(5)),
  P('col-gold', 'color', 'Gold', 'सोना', badge('stars-60')),
  P('col-night', 'color', 'Night', 'रात', coins(120)),
  P('col-saffron', 'color', 'Saffron', 'केसरिया', season('s1', 15)),

  P('x-none', 'extra', 'None', 'कोई नहीं', free),
  P('x-flower', 'extra', 'Flower', 'फूल', free),
  P('x-scarf', 'extra', 'Scarf', 'मफ़लर', level(3)),
  P('x-bowtie', 'extra', 'Bow tie', 'बो टाई', badge('quests-5')),
  P('x-cape', 'extra', 'Hero cape', 'हीरो केप', badge('trick-1')),
  P('x-shield', 'extra', 'Shield', 'ढाल', badge('fix-1')),
  P('x-jetpack', 'extra', 'Jetpack', 'जेटपैक', coins(200)),
  P('x-drum', 'extra', 'Marching drum', 'मार्चिंग ड्रम', season('s1', 5)),
  P('x-medal', 'extra', 'Parade medal', 'परेड मेडल', season('s1', 25)),
];

export const BOT_KINDS: Array<{ kind: BotPartKind; name: Text }> = [
  { kind: 'head', name: { en: 'Head', hi: 'सिर' } },
  { kind: 'eyes', name: { en: 'Eyes', hi: 'आँखें' } },
  { kind: 'antenna', name: { en: 'Antenna', hi: 'एंटीना' } },
  { kind: 'color', name: { en: 'Colour', hi: 'रंग' } },
  { kind: 'extra', name: { en: 'Extra', hi: 'और' } },
];

export type MyBotLook = Record<BotPartKind, string>;
export const DEFAULT_BOT: MyBotLook = { head: 'head-pot', eyes: 'eyes-happy', antenna: 'ant-leaf', color: 'col-silver', extra: 'x-none' };

export const botPart = (id: string) => BOT_PARTS.find((p) => p.id === id);

/** Colours for each colour part: body, shade, trim. */
export const BOT_COLORS: Record<string, { body: string; shade: string; trim: string }> = {
  'col-silver': { body: '#E7EAEE', shade: '#B9C0C9', trim: '#F2A93B' },
  'col-sun': { body: '#FFD36B', shade: '#E7A93A', trim: '#B5482A' },
  'col-sky': { body: '#A9D4FF', shade: '#6FA8E0', trim: '#2C3A85' },
  'col-mint': { body: '#B9EBCF', shade: '#79C79C', trim: '#146C45' },
  'col-grape': { body: '#D3C4F5', shade: '#9D86D6', trim: '#5B3F9E' },
  'col-coral': { body: '#FFC2AE', shade: '#E88A6E', trim: '#9A2A12' },
  'col-gold': { body: '#F6D365', shade: '#C99A2E', trim: '#7A5200' },
  'col-night': { body: '#3B3F5C', shade: '#262A40', trim: '#FFD36B' },
  'col-saffron': { body: '#FFB066', shade: '#E2843A', trim: '#146C45' },
};

/** Whether a part is open to this learner, and if not, what opens it. */
export function partOpen(p: BotPart, ctx: { badges: string[]; level: number; owned: string[]; seasons?: Record<string, number> }): boolean {
  switch (p.unlock.by) {
    case 'free':
      return true;
    case 'badge':
      return ctx.badges.includes(p.unlock.badge);
    case 'level':
      return ctx.level >= p.unlock.level;
    case 'coins':
      return ctx.owned.includes(p.id);
    case 'season':
      return (ctx.seasons?.[p.unlock.season] || 0) >= p.unlock.tier;
  }
}

/** Checks a look: every part must exist, fit its slot and be open to the learner. */
export function cleanBotLook(raw: unknown, ctx: { badges: string[]; level: number; owned: string[]; seasons?: Record<string, number> }): { look?: MyBotLook; error?: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const look = { ...DEFAULT_BOT };
  for (const { kind } of BOT_KINDS) {
    const id = r[kind] === undefined ? DEFAULT_BOT[kind] : String(r[kind]);
    const p = botPart(id);
    if (!p || p.kind !== kind) return { error: 'That part does not fit there.' };
    if (!partOpen(p, ctx)) return { error: `"${p.name.en}" is still locked.` };
    look[kind] = id;
  }
  return { look };
}

/** Parts a set of new badges just opened (for the "new part!" moment). */
export const partsOpenedBy = (badges: string[]) => BOT_PARTS.filter((p) => p.unlock.by === 'badge' && badges.includes(p.unlock.badge));
