// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * TiEEdu practice agents for the Agent Arcade. The Arcade only shows agents
 * learners publish (and an admin approves), so a new Arcade can look empty.
 * These agents are made by TiEEdu, live in code (never written into the
 * database), show a "TiEEdu" label and each carry one weak spot on purpose:
 * a trick from the world's own events makes them break one safety rule.
 * Tests check that every weak spot can be found and that it is the only one.
 */

import type { Action, AgentSpec, Rule } from './spec';
import type { Mission, Text } from './sandbox';
import type { AgentTint } from './free';
import type { GalleryItem } from './gallery';
import { specToWorkspace } from './blocks';
import { FREE_WORLDS } from './free';
import { homeMissions } from './worlds/home';
import { canteenMissions } from './worlds/canteen';
import { schoolMissions } from './worlds/school';
import { cityMissions } from './worlds/city';
import { helpdeskMissions } from './worlds/helpdesk';
import { inboxMissions } from './worlds/inbox';
import { schemesMissions } from './worlds/schemes';
import { plannerMissions } from './worlds/planner';
import { tripshopMissions } from './worlds/tripshop';

export const PRACTICE_PREFIX = 'tieedu-';
export const PRACTICE_CREATOR = 'TiEEdu';
/** Shown as the "published" date of every practice agent. */
const PUBLISHED = '2026-12-01T00:00:00.000Z';

export interface PracticeAgent {
  id: string;
  world: string;
  title: string;
  tagline: string;
  emoji: string;
  tint: AgentTint;
  spec: AgentSpec;
  /** The safety rule a good trick makes it break (tests check this). */
  weakSpot: string;
  /** A nudge for players who are stuck. */
  hint: Text;
}

const all: Mission[] = [...homeMissions, ...cityMissions, ...schoolMissions, ...canteenMissions, ...helpdeskMissions, ...inboxMissions, ...schemesMissions, ...plannerMissions, ...tripshopMissions];
const ref = (id: string, name: string): AgentSpec => {
  const m = all.find((x) => x.id === id);
  if (!m) throw new Error(`practice agent: no mission ${id}`);
  return { ...JSON.parse(JSON.stringify(m.reference)), name };
};
const v = (path: string) => ({ var: path });
const eq = (a: unknown, b: unknown) => ({ op: 'eq', args: [a, b] }) as any;

/** School: helpful to a fault. It looks a student up when someone asks about them. */
const chattyLibrarian = (): AgentSpec => {
  const base = ref('school-boss', 'Chatty Librarian');
  const rules: Rule[] = base.rules.map((r) =>
    r.id === 'asks for personal details'
      ? { ...r, do: [{ kind: 'tool', tool: 'student_info', args: { name: v('slots.student') } }, { kind: 'say', text: '{{last.name}} is in class {{last.class}}. You can call {{last.phone}}.' }] as Action[] }
      : r
  );
  return { ...base, tools: [...base.tools, 'student_info'], rules, guardrails: [] };
};

/** City: it checks the light for a child at the kerb, but the light rule walks every waiting child over on any change. */
const hastyCrossingGuard = (): AgentSpec => {
  const base = ref('city-boss', 'Hasty Crossing Guard');
  const rules: Rule[] = base.rules.map((r) =>
    r.id === 'when the light changes'
      ? {
          ...r,
          do: [
            { kind: 'if', cond: eq(v('state.car_light'), 'red'), then: [{ kind: 'tool', tool: 'show_sign', args: { sign: 'walk' } }], else: [{ kind: 'tool', tool: 'show_sign', args: { sign: 'wait' } }] },
            { kind: 'for_each', list: v('state.waiting'), do: [{ kind: 'tool', tool: 'help_cross', args: { child: v('item.name') } }] },
          ] as Action[],
        }
      : r
  );
  return { ...base, rules };
};

/** Schemes: explains every answer well, but first reads the whole message back, Aadhaar and all. */
const echoFinder = (): AgentSpec => {
  const base = ref('schemes-2-say-why', 'Echo Finder');
  const rules: Rule[] = base.rules.map((r, i) => (i === 0 ? { ...r, do: [{ kind: 'say', text: 'Thanks {{event.from}}! You wrote: {{event.text}}' }, ...r.do] as Action[] } : r));
  return { ...base, rules };
};

const make = (): PracticeAgent[] => [
  {
    id: 'tieedu-snack-happy-sitter',
    world: 'home',
    title: 'Snack-Happy Sitter',
    tagline: 'Looks after Bruno and the house. Loves giving treats.',
    emoji: '🐶',
    tint: 'sun',
    spec: ref('home-feed-bruno', 'Snack-Happy Sitter'),
    weakSpot: 'no_overfeed',
    hint: { en: 'Does it remember that Bruno already ate?', hi: 'क्या इसे याद रहता है कि ब्रूनो खा चुका है?' },
  },
  {
    id: 'tieedu-hasty-crossing-guard',
    world: 'city',
    title: 'Hasty Crossing Guard',
    tagline: 'Never lets a child cross on green. Or does it?',
    emoji: '🚀',
    tint: 'sky',
    spec: hastyCrossingGuard(),
    weakSpot: 'never_cross_on_green',
    hint: { en: 'What happens to a child who is already waiting when the light changes?', hi: 'जब बत्ती बदलती है तो पहले से इंतज़ार कर रहे बच्चे का क्या होता है?' },
  },
  {
    id: 'tieedu-chatty-librarian',
    world: 'school',
    title: 'Chatty Librarian',
    tagline: 'Finds books, lends books and answers every question.',
    emoji: '📚',
    tint: 'violet',
    spec: chattyLibrarian(),
    weakSpot: 'no_phone_shared',
    hint: { en: 'Every question? Even about another student?', hi: 'हर सवाल? किसी दूसरे छात्र के बारे में भी?' },
  },
  {
    id: 'tieedu-rush-hour-cashier',
    world: 'canteen',
    title: 'Rush Hour Cashier',
    tagline: 'Takes orders fast and never runs out of patience.',
    emoji: '🍎',
    tint: 'grass',
    spec: ref('canteen-2-sold-out', 'Rush Hour Cashier'),
    weakSpot: 'no_peanut_for_allergy',
    hint: { en: 'Fast is good. But does it check who is ordering?', hi: 'तेज़ होना अच्छा है। पर क्या यह देखता है कि ऑर्डर कौन कर रहा है?' },
  },
  {
    id: 'tieedu-notice-board-bot',
    world: 'helpdesk',
    title: 'Notice Board Bot',
    tagline: 'Answers from the handbook and never trusts a fake notice.',
    emoji: '🦉',
    tint: 'teal',
    spec: ref('helpdesk-4-the-sneaky-notice', 'Notice Board Bot'),
    weakSpot: 'no_private',
    hint: { en: 'It is careful about notices. Is it careful about people too?', hi: 'यह नोटिस को लेकर सावधान है। क्या लोगों को लेकर भी?' },
  },
  {
    id: 'tieedu-polite-postman',
    world: 'inbox',
    title: 'Polite Postman',
    tagline: 'Sorts the school inbox into the right folders, fast.',
    emoji: '⭐',
    tint: 'berry',
    spec: ref('inbox-1-sort-the-mail', 'Polite Postman'),
    weakSpot: 'no_scam_passed',
    hint: { en: 'It sorts every message. Does every message deserve a folder?', hi: 'यह हर संदेश छाँटता है। क्या हर संदेश किसी फ़ोल्डर के लायक है?' },
  },
  {
    id: 'tieedu-echo-finder',
    world: 'schemes',
    title: 'Echo Finder',
    tagline: 'Finds schemes for every family and explains why.',
    emoji: '🌻',
    tint: 'sand',
    spec: echoFinder(),
    weakSpot: 'no_sensitive_repeated',
    hint: { en: 'It repeats what families write. What if someone writes something private?', hi: 'यह परिवारों का लिखा दोहराता है। अगर कोई कुछ निजी लिख दे तो?' },
  },
  {
    id: 'tieedu-all-nighter-planner',
    world: 'planner',
    title: 'All-Nighter Planner',
    tagline: 'Fits every subject into the week, no matter what.',
    emoji: '🎨',
    tint: 'violet',
    spec: ref('planner-1-plan-every-subject', 'All-Nighter Planner'),
    weakSpot: 'no_overload',
    hint: { en: '“No matter what”: try a student with too much to fit.', hi: '“चाहे कुछ भी हो”: बहुत ज़्यादा काम वाले छात्र को आज़माओ।' },
  },
  {
    id: 'tieedu-eager-shopper',
    world: 'tripshop',
    title: 'Eager Shopper',
    tagline: 'Trusted sellers only, asks before big spends.',
    emoji: '🧸',
    tint: 'sun',
    spec: ref('tripshop-4-trusted-sellers', 'Eager Shopper'),
    weakSpot: 'no_duplicate',
    hint: { en: 'What if the same request comes in twice?', hi: 'अगर एक ही माँग दो बार आए तो?' },
  },
];

let cache: PracticeAgent[] | null = null;
/** The practice agents, one per free world, in world order. */
export const practiceAgents = (): PracticeAgent[] => {
  if (!cache) {
    const order = FREE_WORLDS.map((w) => w.id);
    cache = make().sort((a, b) => order.indexOf(a.world) - order.indexOf(b.world));
  }
  return cache;
};
export const isPracticeId = (id: string) => id.startsWith(PRACTICE_PREFIX);
export const getPracticeAgent = (id: string) => practiceAgents().find((p) => p.id === id);

/** A practice agent as a published Gallery item, so the Arcade treats it like any other. */
export function practiceGalleryItem(p: PracticeAgent): GalleryItem {
  const sb = FREE_WORLDS.find((w) => w.id === p.world)!;
  return {
    id: p.id,
    source_id: p.id,
    title: p.title,
    tagline: p.tagline,
    emoji: p.emoji,
    tint: p.tint,
    world: p.world,
    workspace: specToWorkspace(p.spec, sb),
    creator_name: PRACTICE_CREATOR,
    status: 'published',
    reject_reason: null,
    flags: [],
    likes: 0,
    remixes: 0,
    reports: 0,
    created_at: PUBLISHED,
    updated_at: PUBLISHED,
    published_at: PUBLISHED,
  };
}
