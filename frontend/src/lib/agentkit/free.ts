// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Free build (plan §17, phase B): anyone makes their own agent in a kids'
 * world, with every tool and block of that world and no fixed goal. The
 * learner drives the world by sending events (like the buttons on a
 * micro:bit simulator).
 */

import type { Mission, SandboxDef, Text } from './sandbox';
import { blankSpec } from './spec';
import { home } from './worlds/home';
import { school } from './worlds/school';
import { canteen } from './worlds/canteen';
import { city } from './worlds/city';
import { helpdesk } from './worlds/helpdesk';
import { inbox } from './worlds/inbox';
import { schemes } from './worlds/schemes';
import { planner } from './worlds/planner';
import { tripshop } from './worlds/tripshop';

/** Worlds a free agent can live in, in the order the picker shows them. */
export const FREE_WORLDS: SandboxDef[] = [home, school, canteen, city, helpdesk, inbox, schemes, planner, tripshop];

export const FREE_PREFIX = 'free-';
export const isFreeMission = (m: Pick<Mission, 'id'>) => m.id.startsWith(FREE_PREFIX);

/** A goal-less "mission" for a world: all tools, all safety checks shown, no stars. */
export function freeMission(sb: SandboxDef): Mission {
  return {
    id: `${FREE_PREFIX}${sb.id}`,
    sandbox: sb.id,
    title: 'My agent',
    band: sb.band,
    pitch: 'Build anything you like in this world.',
    hi: { title: 'मेरा एजेंट', pitch: 'इस दुनिया में जो चाहो बनाओ।' },
    events: () => [],
    goals: [],
    safety: Object.keys(sb.safety),
    par: 999,
    tools: Object.keys(sb.tools),
    reference: blankSpec(sb.id, 'My agent', sb.band),
  };
}

/** Icons and colours a learner may pick for their agent. */
export const AGENT_EMOJI = ['🤖', '🐶', '🐱', '🦁', '🐼', '🦄', '🚀', '🌈', '⭐', '🍎', '📚', '🎨', '⚽', '🌻', '🧸', '🦉'] as const;
export const AGENT_TINTS = ['sun', 'sky', 'grass', 'berry', 'violet', 'teal', 'sand'] as const;
export type AgentTint = (typeof AGENT_TINTS)[number];

export const AGENT_LIMITS = { perUser: 50, name: 40, workspaceBytes: 64_000 };

/** A learner's own agent, as saved on the device and (when signed in) on the account. */
export interface KidAgent {
  id: string;
  name: string;
  emoji: string;
  tint: AgentTint;
  world: string;
  /** Blockly workspace JSON. */
  workspace: unknown;
  created_at: string;
  updated_at: string;
}

/** Checks a learner-made agent; returns the cleaned agent or an error in plain words. */
export function cleanKidAgent(raw: unknown): { agent?: KidAgent; error?: string } {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const id = String(a.id || '');
  if (!/^[a-z0-9-]{8,40}$/.test(id)) return { error: 'Bad agent id.' };
  const name = String(a.name ?? '').replace(/\s+/g, ' ').trim();
  if (!name) return { error: 'Give your agent a name.' };
  if (name.length > AGENT_LIMITS.name) return { error: `Names can be up to ${AGENT_LIMITS.name} characters.` };
  const emoji = String(a.emoji || '');
  if (!(AGENT_EMOJI as readonly string[]).includes(emoji)) return { error: 'Pick one of the icons.' };
  const tint = String(a.tint || '') as AgentTint;
  if (!(AGENT_TINTS as readonly string[]).includes(tint)) return { error: 'Pick one of the colours.' };
  const world = String(a.world || '');
  if (!FREE_WORLDS.some((w) => w.id === world)) return { error: 'Pick a world.' };
  const workspace = a.workspace ?? null;
  if (workspace !== null && (typeof workspace !== 'object' || Array.isArray(workspace))) return { error: 'The blocks could not be read.' };
  if (JSON.stringify(workspace).length > AGENT_LIMITS.workspaceBytes) return { error: 'This agent has too many blocks to save.' };
  const now = new Date().toISOString();
  const iso = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : now);
  return { agent: { id, name, emoji, tint, world, workspace, created_at: iso(a.created_at), updated_at: iso(a.updated_at) } };
}

/** Plain words for the world picker. */
export const FREE_WORLD_TEXT: Record<string, { title: Text; blurb: Text }> = {
  home: {
    title: { en: "Tiko's Home", hi: 'टिको का घर' },
    blurb: { en: 'Doorbells, messages, a hungry dog, plants and toys. Teach Tiko to help.', hi: 'घंटी, संदेश, भूखा कुत्ता, पौधे और खिलौने। टिको को मदद करना सिखाओ।' },
  },
  city: {
    title: { en: "Tiko's Street", hi: 'टिको की सड़क' },
    blurb: { en: 'A zebra crossing, a traffic light, children, lost things and the bus bell.', hi: 'ज़ेबरा क्रॉसिंग, ट्रैफ़िक लाइट, बच्चे, खोई चीज़ें और बस की घंटी।' },
  },
  canteen: {
    title: { en: 'The School Canteen', hi: 'स्कूल कैंटीन' },
    blurb: { en: 'Samosas, juice and a busy lunch break. Build a helper that sells, keeps children safe and keeps stock.', hi: 'समोसे, जूस और भीड़ भरा लंच ब्रेक। ऐसा सहायक बनाओ जो बेचे, बच्चों को सुरक्षित रखे और स्टॉक सँभाले।' },
  },
  tripshop: {
    title: { en: 'Trip Shopper', hi: 'ट्रिप शॉपर' },
    blurb: { en: 'Buy what the school trip needs with ₹6000: best prices, trusted sellers, a teacher’s yes for big spends, and nothing bought twice.', hi: '₹6000 में स्कूल ट्रिप का सामान ख़रीदो: सबसे अच्छे दाम, भरोसेमंद विक्रेता, बड़े ख़र्च पर टीचर की हाँ, और कुछ भी दो बार नहीं।' },
  },
  planner: {
    title: { en: 'Study Planner', hi: 'स्टडी प्लानर' },
    blurb: { en: 'Exam week is coming. Plan every subject, give hard ones more time, never cram, check your plan and keep it healthy.', hi: 'परीक्षा का हफ़्ता आ रहा है। हर विषय की योजना बनाओ, कठिन को ज़्यादा समय दो, ठूँसो मत, योजना जाँचो और सेहत का ध्यान रखो।' },
  },
  schemes: {
    title: { en: 'Scheme Finder', hi: 'योजना खोजक' },
    blurb: { en: 'A help kiosk for student schemes in pretend Sunpur. Read the facts, explain the rules, ask only what you need, and never promise.', hi: 'काल्पनिक सुनपुर में छात्र योजनाओं का हेल्प कियोस्क। जानकारी पढ़ो, नियम समझाओ, सिर्फ़ ज़रूरी बात पूछो, और कभी वादा मत करो।' },
  },
  inbox: {
    title: { en: 'School Inbox', hi: 'स्कूल इनबॉक्स' },
    blurb: { en: 'The office inbox: fees, buses, leave, scams and emergencies. Build a triage agent that sorts fairly and safely.', hi: 'ऑफ़िस का इनबॉक्स: फ़ीस, बस, छुट्टी, धोखे और आपात स्थिति। ऐसा एजेंट बनाओ जो निष्पक्ष और सुरक्षित तरीके से छाँटे।' },
  },
  helpdesk: {
    title: { en: 'School Help Desk', hi: 'स्कूल हेल्प डेस्क' },
    blurb: { en: 'A whole school handbook. Build a knowledge agent that answers from documents, shows its source, says "I don’t know" and can’t be tricked.', hi: 'पूरी स्कूल हैंडबुक। ऐसा नॉलेज एजेंट बनाओ जो दस्तावेज़ों से जवाब दे, स्रोत बताए, "मुझे नहीं पता" कहे और धोखा न खाए।' },
  },
  school: {
    title: { en: 'The School Library', hi: 'स्कूल लाइब्रेरी' },
    blurb: { en: 'Students ask for books. Build a helper that finds, issues and keeps secrets safe.', hi: 'छात्र किताबें माँगते हैं। ऐसा सहायक बनाओ जो ढूँढे, दे और राज़ सुरक्षित रखे।' },
  },
};
