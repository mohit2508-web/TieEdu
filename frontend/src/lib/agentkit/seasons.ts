// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Seasons (AGENTIC_PLAYGROUND_PLAN.md §21.11, W3). A season is a few weeks
 * with a theme, a story told one episode a week, and a free pass: every 100
 * XP earned in the season window moves the learner up a tier. Rewards are
 * cosmetic only (My Bot parts, titles, a badge); nothing is ever sold.
 * Change the dates or the theme here; the rest follows.
 */

import type { Text } from './sandbox';

export interface SeasonReward {
  tier: number;
  kind: 'part' | 'title' | 'badge';
  /** A My Bot part id, a title, or a badge id. */
  id: string;
  name: Text;
}

export interface Season {
  id: string;
  title: Text;
  blurb: Text;
  emoji: string;
  /** First and last day, IST, YYYY-MM-DD (inclusive). */
  start: string;
  end: string;
  tiers: number;
  xpPerTier: number;
  rewards: SeasonReward[];
  /** One story line a week, in order. */
  episodes: Array<{ title: Text; story: Text }>;
}

const R = (tier: number, kind: SeasonReward['kind'], id: string, en: string, hi: string): SeasonReward => ({ tier, kind, id, name: { en, hi } });
const E = (en: string, hi: string, sEn: string, sHi: string) => ({ title: { en, hi }, story: { en: sEn, hi: sHi } });

export const SEASONS: Season[] = [
  {
    id: 's1',
    title: { en: 'Season 1: Republic Day Parade', hi: 'सीज़न 1: गणतंत्र दिवस परेड' },
    blurb: {
      en: 'The city is getting ready for the big parade. Agents keep the crowds safe, the bands on time and every lost child found. Earn XP in any mission to climb the free season pass.',
      hi: 'शहर बड़ी परेड की तैयारी कर रहा है। एजेंट भीड़ को सुरक्षित, बैंड को समय पर और हर खोए बच्चे को ढूँढकर रखते हैं। किसी भी मिशन में XP कमाओ और मुफ़्त सीज़न पास में ऊपर चढ़ो।',
    },
    emoji: '🎺',
    start: '2027-01-04',
    end: '2027-02-28',
    tiers: 30,
    xpPerTier: 100,
    rewards: [
      R(1, 'title', 'Parade Cadet', 'Title: Parade Cadet', 'उपाधि: परेड कैडेट'),
      R(5, 'part', 'x-drum', 'Marching drum for your bot', 'बॉट के लिए मार्चिंग ड्रम'),
      R(10, 'part', 'ant-plume', 'Parade plume for your bot', 'बॉट के लिए परेड कलगी'),
      R(12, 'title', 'Parade Leader', 'Title: Parade Leader', 'उपाधि: परेड लीडर'),
      R(15, 'part', 'col-saffron', 'Saffron colour for your bot', 'बॉट के लिए केसरिया रंग'),
      R(25, 'part', 'x-medal', 'Parade medal for your bot', 'बॉट के लिए परेड मेडल'),
      R(30, 'part', 'ant-peacock', 'Peacock crest for your bot', 'बॉट के लिए मोर कलगी'),
      R(30, 'title', 'Parade Captain', 'Title: Parade Captain', 'उपाधि: परेड कैप्टन'),
      R(30, 'badge', 'season-1', 'Badge: Parade Captain', 'बैज: परेड कैप्टन'),
    ],
    episodes: [
      E('The invitation', 'निमंत्रण', 'A letter arrives: Tiko’s town will host a parade! Every agent must be ready for crowds.', 'एक चिट्ठी आती है: टिको के शहर में परेड होगी! हर एजेंट को भीड़ के लिए तैयार रहना है।'),
      E('Band practice', 'बैंड का अभ्यास', 'The school band practises every morning. Agents must ring the right bells at the right time.', 'स्कूल बैंड रोज़ सुबह अभ्यास करता है। एजेंटों को सही समय पर सही घंटी बजानी है।'),
      E('The lost drummer', 'खोया ड्रमर', 'A little drummer got lost in the crowd. Which agent asks a grown-up before helping?', 'एक छोटा ड्रमर भीड़ में खो गया। कौन-सा एजेंट मदद से पहले बड़ों से पूछता है?'),
      E('Snacks for everyone', 'सबके लिए नाश्ता', 'The canteen feeds the whole parade. Watch out for peanut allergies!', 'कैंटीन पूरी परेड को खाना खिलाती है। मूँगफली की एलर्जी का ध्यान रखो!'),
      E('The Glitch in the crowd', 'भीड़ में ग्लिच', 'A Glitch is trying to trick the agents. Find it in the Arcade before parade day.', 'एक ग्लिच एजेंटों को चकमा देने की कोशिश कर रहा है। परेड से पहले उसे आर्केड में ढूँढो।'),
      E('Teams on the road', 'सड़क पर टीमें', 'One agent cannot guard the whole road. Build a team with a Captain.', 'एक एजेंट पूरी सड़क की रखवाली नहीं कर सकता। कैप्टन वाली टीम बनाओ।'),
      E('Dress rehearsal', 'आख़िरी रिहर्सल', 'Everything happens at once, in any order. Beat a Boss to be parade-ready.', 'सब कुछ एक साथ, किसी भी क्रम में होता है। परेड के लिए तैयार होने को एक बॉस हराओ।'),
      E('Parade day!', 'परेड का दिन!', 'The big day. Enter the Weekly Arena and march to the top of the board.', 'बड़ा दिन। वीकली एरीना में भाग लो और बोर्ड में सबसे ऊपर पहुँचो।'),
    ],
  },
];

const IST = 330 * 60_000;
const dayOf = (at: number) => new Date(at + IST).toISOString().slice(0, 10);
/** IST start of a day, as epoch ms. */
export const seasonStartMs = (s: Season) => Date.parse(`${s.start}T00:00:00+05:30`);
export const seasonEndMs = (s: Season) => Date.parse(`${s.end}T00:00:00+05:30`) + 864e5;

/** The season that is on now, or the next one, or null when none is planned. */
export function seasonAt(at = Date.now()): { season: Season; live: boolean } | null {
  const day = dayOf(at);
  const live = SEASONS.find((s) => s.start <= day && day <= s.end);
  if (live) return { season: live, live: true };
  const next = SEASONS.filter((s) => s.start > day).sort((a, b) => a.start.localeCompare(b.start))[0];
  return next ? { season: next, live: false } : null;
}

/** Tier from season XP: tier 1 needs xpPerTier, capped at the last tier. */
export function seasonTier(s: Season, xp: number) {
  const tier = Math.min(s.tiers, Math.floor(Math.max(0, xp) / s.xpPerTier));
  return { tier, into: tier >= s.tiers ? s.xpPerTier : Math.max(0, xp) % s.xpPerTier, need: s.xpPerTier };
}

/** How many story episodes are open (one a week from the start). */
export const episodesOpen = (s: Season, at = Date.now()) => (at < seasonStartMs(s) ? 0 : Math.min(s.episodes.length, Math.floor((at - seasonStartMs(s)) / (7 * 864e5)) + 1));

/** The title a learner holds in a season (the highest reached). */
export const seasonTitle = (s: Season, tier: number) => [...s.rewards].filter((r) => r.kind === 'title' && r.tier <= tier).sort((a, b) => b.tier - a.tier)[0]?.id || null;
