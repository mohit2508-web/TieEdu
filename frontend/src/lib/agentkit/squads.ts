// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Squads (AGENTIC_PLAYGROUND_PLAN.md §20.2 A, W4). Two to five learners who
 * build and play together. Safety first:
 *  - joined only with an invite code from a member (no public list);
 *  - under-18s only with under-18s, adults only with adults;
 *  - children need a guardian's yes (the sharing consent) before joining;
 *  - no free text: members send preset messages only;
 *  - squad names are picked from safe word lists.
 */

import type { Text } from './sandbox';

export const SQUAD_LIMITS = { min: 2, max: 5, messagesPerDay: 20, feed: 40 } as const;

export const SQUAD_ADJ = ['Brave', 'Clever', 'Swift', 'Bright', 'Mighty', 'Happy', 'Golden', 'Silver', 'Cosmic', 'Turbo', 'Sunny', 'Lucky'] as const;
export const SQUAD_NOUNS = ['Falcons', 'Pandas', 'Tigers', 'Rockets', 'Comets', 'Peacocks', 'Dolphins', 'Robots', 'Owls', 'Lotuses', 'Kites', 'Builders'] as const;
export const SQUAD_EMOJI = ['🦅', '🐼', '🐯', '🚀', '☄️', '🦚', '🐬', '🤖', '🦉', '🪷', '🪁', '🛠️'] as const;

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Six squad names to pick from, stable per seed. */
export function squadNameChoices(seed: string, n = 6): string[] {
  const out: string[] = [];
  let h = hash(seed || 'squad');
  while (out.length < n) {
    const name = `The ${SQUAD_ADJ[h % SQUAD_ADJ.length]} ${SQUAD_NOUNS[(h >>> 8) % SQUAD_NOUNS.length]}`;
    if (!out.includes(name)) out.push(name);
    h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0;
  }
  return out;
}
export function isSafeSquadName(name: unknown): name is string {
  if (typeof name !== 'string') return false;
  const m = /^The ([A-Za-z]+) ([A-Za-z]+)$/.exec(name.trim());
  return !!m && (SQUAD_ADJ as readonly string[]).includes(m[1]) && (SQUAD_NOUNS as readonly string[]).includes(m[2]);
}

/** Roles rotate every week, so everyone tries every job. */
export const SQUAD_ROLES: Array<{ id: string; name: Text; job: Text }> = [
  { id: 'captain', name: { en: 'Captain', hi: 'कैप्टन' }, job: { en: 'Sets up the Team Board arrows', hi: 'टीम बोर्ड के तीर लगाता है' } },
  { id: 'builder', name: { en: 'Builder', hi: 'बिल्डर' }, job: { en: 'Builds a member agent', hi: 'एक सदस्य एजेंट बनाता है' } },
  { id: 'tester', name: { en: 'Tester', hi: 'टेस्टर' }, job: { en: 'Tries tricks in the Arcade', hi: 'आर्केड में चालें आज़माता है' } },
  { id: 'designer', name: { en: 'Designer', hi: 'डिज़ाइनर' }, job: { en: 'Names the agents and picks the looks', hi: 'एजेंटों के नाम और लुक चुनता है' } },
];
export const roleFor = (memberIndex: number, weekNumber: number) => SQUAD_ROLES[(((memberIndex + weekNumber) % SQUAD_ROLES.length) + SQUAD_ROLES.length) % SQUAD_ROLES.length];

/** Preset messages: the only way squad members talk (no free text, so no personal details or bad words). */
export const SQUAD_MESSAGES: Array<{ id: string; emoji: string; text: Text }> = [
  { id: 'hi', emoji: '👋', text: { en: 'Hi squad!', hi: 'हाय स्क्वॉड!' } },
  { id: 'team', emoji: '🤝', text: { en: 'Let’s do a team mission!', hi: 'चलो टीम मिशन करते हैं!' } },
  { id: 'arena', emoji: '🏟️', text: { en: 'Ready for this week’s Arena?', hi: 'इस हफ़्ते के एरीना के लिए तैयार?' } },
  { id: 'trick', emoji: '🕹️', text: { en: 'I found a trick in the Arcade!', hi: 'मुझे आर्केड में एक चाल मिली!' } },
  { id: 'fixed', emoji: '🛠️', text: { en: 'I fixed my agent!', hi: 'मैंने अपना एजेंट ठीक कर लिया!' } },
  { id: 'door', emoji: '🚪', text: { en: 'Can your agent handle the door?', hi: 'क्या तुम्हारा एजेंट दरवाज़ा संभाल सकता है?' } },
  { id: 'allergy', emoji: '🥜', text: { en: 'Remember the peanut allergy rule!', hi: 'मूँगफली एलर्जी वाला नियम याद रखना!' } },
  { id: 'boss', emoji: '👾', text: { en: 'I beat a Boss!', hi: 'मैंने एक बॉस हरा दिया!' } },
  { id: 'help', emoji: '🙋', text: { en: 'Can someone help me with my agent?', hi: 'क्या कोई मेरे एजेंट में मदद करेगा?' } },
  { id: 'great', emoji: '🎉', text: { en: 'Great job, everyone!', hi: 'सबने बहुत अच्छा किया!' } },
];
export const squadMessage = (id: string) => SQUAD_MESSAGES.find((m) => m.id === id);

/** Invite codes: 6 letters and numbers, no look-alikes (0/O, 1/I). */
export const SQUAD_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const isSquadCode = (c: unknown): c is string => typeof c === 'string' && new RegExp(`^[${SQUAD_CODE_CHARS}]{6}$`).test(c);
