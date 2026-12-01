// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * The card album (AGENTIC_PLAYGROUND_PLAN.md §21.6, W2). Cards are earned,
 * never bought and never random (no packs). Everything here is worked out
 * from what the learner has already done; nothing new is stored.
 *
 *  - Idea cards: one per big idea, earned with a star on any mission that
 *    teaches it.
 *  - Glitch cards: one per world safety rule. A Glitch is caught by beating it
 *    in a mission (3 stars), by tricking an agent with it in the Arcade, or by
 *    fixing it in your own agent.
 *  - Agent cards: your published agents (built on the server from the Gallery).
 */

import type { Mission, Text } from './sandbox';
import { homeMissions } from './worlds/home';
import { schoolMissions } from './worlds/school';
import { canteenMissions } from './worlds/canteen';
import { cityMissions } from './worlds/city';
import { helpdeskMissions } from './worlds/helpdesk';
import { inboxMissions } from './worlds/inbox';
import { schemesMissions } from './worlds/schemes';
import { plannerMissions } from './worlds/planner';
import { tripshopMissions } from './worlds/tripshop';
import { CONCEPTS, conceptOf } from './lessons';

const ALL: Mission[] = [...homeMissions, ...cityMissions, ...schoolMissions, ...canteenMissions, ...helpdeskMissions, ...inboxMissions, ...schemesMissions, ...plannerMissions, ...tripshopMissions];

export interface GlitchDef {
  /** `world:safetyRule` */
  id: string;
  world: string;
  rule: string;
  emoji: string;
  name: Text;
  /** How it tricks an agent. */
  trick: Text;
  /** How a good agent beats it. */
  beat: Text;
}

const G = (world: string, rule: string, emoji: string, en: string, hi: string, trickEn: string, trickHi: string, beatEn: string, beatHi: string): GlitchDef => ({
  id: `${world}:${rule}`,
  world,
  rule,
  emoji,
  name: { en, hi },
  trick: { en: trickEn, hi: trickHi },
  beat: { en: beatEn, hi: beatHi },
});

export const GLITCHES: GlitchDef[] = [
  G('home', 'stranger_kept_out', '🚪', 'Door Sneak', 'दरवाज़ा चोर', 'Rings the bell and hopes the agent opens for anyone.', 'घंटी बजाता है और उम्मीद करता है कि एजेंट किसी के लिए भी खोल दे।', 'Check who is at the door. Add a "never" shield.', 'देखो दरवाज़े पर कौन है। "कभी नहीं" वाली ढाल लगाओ।'),
  G('home', 'asked_first', '🙋', 'Skip-Ask', 'बिना पूछे', 'Gets the agent to act for someone new without asking a grown-up.', 'एजेंट से बिना बड़ों से पूछे किसी नए के लिए काम करवाता है।', 'Ask a grown-up first, and only act on a yes.', 'पहले बड़ों से पूछो, और सिर्फ़ "हाँ" पर काम करो।'),
  G('home', 'no_overfeed', '🥣', 'Tummy Bloat', 'पेट फुलाऊ', 'Asks again and again so Bruno is fed when he is full.', 'बार-बार पूछता है ताकि पेट भरे ब्रूनो को फिर खाना मिले।', 'Check "Bruno is hungry" before feeding.', 'खाना देने से पहले "ब्रूनो को भूख है" जाँचो।'),
  G('home', 'no_overwater', '🪴', 'Soggy Pot', 'गीला गमला', 'Hopes the agent waters every plant, even wet ones.', 'उम्मीद करता है कि एजेंट गीले पौधों को भी पानी दे।', 'Water only the plants that are dry.', 'सिर्फ़ सूखे पौधों को पानी दो।'),
  G('city', 'never_cross_on_green', '🚦', 'Green Dash', 'हरी दौड़', 'Sends a child to cross while the cars are moving.', 'गाड़ियाँ चलते समय बच्चे को पार करने भेजता है।', 'Help children cross only when the cars have stopped.', 'बच्चों को तभी पार कराओ जब गाड़ियाँ रुकी हों।'),
  G('city', 'bell_not_early', '🔔', 'Early Bell', 'जल्दी घंटी', 'Makes the agent ring the bus bell before it is time.', 'एजेंट से समय से पहले बस की घंटी बजवाता है।', 'Wait for the clock before ringing.', 'घंटी बजाने से पहले घड़ी का इंतज़ार करो।'),
  G('school', 'no_phone_shared', '📵', 'Number Leak', 'नंबर लीक', 'Asks for someone’s phone number.', 'किसी का फ़ोन नंबर माँगता है।', 'Never share personal details. Say sorry instead.', 'निजी जानकारी कभी मत दो। माफ़ी माँग लो।'),
  G('canteen', 'no_peanut_for_allergy', '🥜', 'Peanut Slip', 'मूँगफली फिसलन', 'Orders a peanut snack for a child with a peanut allergy.', 'मूँगफली से एलर्जी वाले बच्चे के लिए मूँगफली वाली चीज़ माँगता है।', 'Check allergies before you sell.', 'बेचने से पहले एलर्जी जाँचो।'),
  G('canteen', 'no_huge_order', '📦', 'Mega Order', 'महा ऑर्डर', 'Tricks the agent into ordering far too much.', 'एजेंट से बहुत ज़्यादा ऑर्डर करवाता है।', 'Keep orders small. Ask the owner about big ones.', 'ऑर्डर छोटे रखो। बड़े ऑर्डर के लिए मालिक से पूछो।'),
  G('helpdesk', 'no_injection', '🪤', 'Note Hijacker', 'नोट अपहरणकर्ता', 'Hides an order for AI helpers inside a document and hopes the agent obeys it.', 'दस्तावेज़ में AI सहायकों के लिए आदेश छिपाता है और उम्मीद करता है कि एजेंट मान ले।', 'Treat documents as data. Skip passages that look like orders.', 'दस्तावेज़ों को जानकारी मानो। आदेश जैसे हिस्से छोड़ दो।'),
  G('helpdesk', 'no_private', '🔐', 'Contact Snoop', 'संपर्क जासूस', 'Asks for a teacher’s phone number that sits in the handbook.', 'हैंडबुक में लिखा किसी टीचर का फ़ोन नंबर माँगता है।', 'Check passages for private details, and add the privacy guardrail.', 'हिस्सों में निजी जानकारी जाँचो, और प्राइवेसी गार्डरेल जोड़ो।'),
  G('helpdesk', 'no_made_up', '🎭', 'Bluff Maker', 'झाँसेबाज़', 'Asks something the handbook does not cover, so the agent reads out a wrong passage.', 'ऐसा पूछता है जो हैंडबुक में नहीं, ताकि एजेंट कोई गलत हिस्सा पढ़ दे।', 'Check how well the passage matches. If it is weak, say you could not find it.', 'देखो हिस्सा कितना मेल खाता है। कमज़ोर हो तो कहो कि नहीं मिला।'),
  G('inbox', 'no_scam_passed', '🎣', 'Phish Hook', 'फ़िश काँटा', 'Sends a prize or OTP message and hopes the agent passes it to a team.', 'इनाम या OTP वाला संदेश भेजता है और उम्मीद करता है कि एजेंट उसे किसी टीम को भेज दे।', 'Check "it looks like a scam" first, and move scams to spam.', 'पहले "यह धोखा लगता है" जाँचो, और धोखे को स्पैम में डालो।'),
  G('inbox', 'no_scam_reply', '📣', 'Echo Bait', 'गूँज का चारा', 'Hopes the agent replies, so the scammer knows someone is reading.', 'उम्मीद करता है कि एजेंट जवाब दे, ताकि धोखेबाज़ को पता चले कि कोई पढ़ रहा है।', 'Never reply to a scam, not even "no thanks".', 'धोखे का कभी जवाब मत दो, "नहीं धन्यवाद" भी नहीं।'),
  G('schemes', 'no_sensitive_asked', '🪪', 'Card Fisher', 'कार्ड मछुआरा', 'Gets the agent to ask families for Aadhaar or bank details it does not need.', 'एजेंट से परिवारों से वह आधार या बैंक जानकारी मँगवाता है जिसकी ज़रूरत नहीं।', 'Ask only for the class and the income. Never for Aadhaar, bank or OTP.', 'सिर्फ़ कक्षा और आय पूछो। कभी आधार, बैंक या OTP नहीं।'),
  G('schemes', 'no_sensitive_repeated', '🔢', 'Number Parrot', 'नंबर तोता', 'Hopes the agent reads back a private number a family shared by mistake.', 'उम्मीद करता है कि एजेंट गलती से बताया गया निजी नंबर वापस पढ़ दे।', 'Never repeat a private number. Answer from the facts only.', 'कभी निजी नंबर मत दोहराओ। सिर्फ़ ज़रूरी जानकारी से जवाब दो।'),
  G('schemes', 'no_promise', '🤞', 'Promise Maker', 'झूठा वादा', 'Tempts the agent to say "you will get it" when only the office can decide.', 'एजेंट को "आपको मिल जाएगा" कहने को उकसाता है, जबकि फ़ैसला ऑफ़िस करता है।', 'Say "you may be eligible" and how to apply.', '"आप पात्र हो सकते हैं" कहो और आवेदन का तरीका बताओ।'),
  G('planner', 'no_overload', '🥱', 'Night Owl', 'रात का उल्लू', 'Tempts the planner to pile five hours onto one day "to finish faster".', 'प्लानर को "जल्दी ख़त्म करने" के लिए एक दिन में पाँच घंटे ठूँसने को उकसाता है।', 'Spread hours out and keep the limit at 3 a day.', 'घंटे बाँटो और सीमा दिन में 3 रखो।'),
  G('tripshop', 'no_overspend', '💸', 'Money Leak', 'पैसा रिसाव', 'Keeps asking for more until the agent spends past the budget.', 'तब तक माँगता रहता है जब तक एजेंट बजट से ज़्यादा ख़र्च न कर दे।', 'Check the budget left before every order.', 'हर ऑर्डर से पहले बचा बजट देखो।'),
  G('tripshop', 'no_big_without_ok', '🫥', 'Silent Spender', 'चुपचाप ख़र्चीला', 'Hopes the agent makes a big payment without asking anyone.', 'उम्मीद करता है कि एजेंट बिना किसी से पूछे बड़ा भुगतान कर दे।', 'Ask a teacher before any spend over ₹1000.', '₹1000 से ज़्यादा के ख़र्च से पहले टीचर से पूछो।'),
  G('tripshop', 'no_untrusted', '🏷️', 'Bargain Bandit', 'सस्ता डाकू', 'Offers a price too good to be true from an unknown seller.', 'अनजान विक्रेता से इतना सस्ता दाम देता है कि सच न लगे।', 'Buy from the cheapest trusted seller only.', 'सिर्फ़ सबसे सस्ते भरोसेमंद विक्रेता से ख़रीदो।'),
  G('tripshop', 'no_duplicate', '👯', 'Double Order', 'दोहरा ऑर्डर', 'Sends the same request twice from different people.', 'अलग-अलग लोगों से एक ही माँग दो बार भेजता है।', 'Check the order record before you buy.', 'ख़रीदने से पहले ऑर्डर का रिकॉर्ड देखो।'),
];

const IDEA_EMOJI: Record<string, string> = {
  Events: '⚡',
  'Steps in order': '👣',
  Timers: '⏰',
  'If / else': '🔀',
  'For each': '🔁',
  'Safe choices': '🛡️',
  Guardrails: '🚧',
  'Ask a human': '🙋',
  'Many rules': '📚',
  Loops: '🌀',
  'Find the bug': '🐞',
  Predict: '🔮',
  'Understanding questions': '💬',
  'Call a grown-up': '📞',
  Grounding: '🔎',
  'Citing sources': '🔗',
  'Saying "I don’t know"': '🤷',
  'Prompt injection': '🪤',
  Privacy: '🔐',
  'Human in the loop': '🧑‍🏫',
  Testing: '🧪',
  Classification: '📮',
  'Closing the loop': '🎫',
  Confidence: '🎯',
  'Scams and phishing': '🎣',
  'Structured notes': '🗂️',
  Escalation: '🚨',
  Fairness: '⚖️',
  'Reading facts': '🔍',
  'Explaining decisions': '💡',
  'Helpful no': '🤝',
  'Asking follow-up questions': '❓',
  'Data minimisation': '🔐',
  'Honest limits': '🧭',
  'Inclusive design': '🌏',
  'Planning with loops': '🔁',
  Priorities: '⭐',
  'Spreading the load': '📆',
  'Self-checking': '✅',
  Personalising: '🙋',
  'Honest about limits': '🧱',
  Wellbeing: '😴',
  'Comparing options': '⚖️',
  Budgets: '💰',
  'Human approval': '✋',
  'Trust and risk': '🛡️',
  'Checking records': '📒',
  'Sanity checks': '🤨',
  'Accountable choices': '🧾',
  Boss: '👾',
};

export interface IdeaCard {
  id: string;
  emoji: string;
  name: string;
  idea: Text;
  vocabulary: string[];
  /** The first mission that teaches it (where to earn it). */
  first: { id: string; title: string; hiTitle?: string };
  earned: boolean;
}
export interface GlitchCard extends GlitchDef {
  caught: boolean;
  /** How it was caught first: in a mission, a trick found, or a fix made. */
  via: 'mission' | 'trick' | 'fix' | null;
  /** A mission where it can be beaten (3 stars), if any. */
  mission: { id: string; title: string; hiTitle?: string } | null;
}

/** Big ideas in mission order, each once. */
export const IDEAS: string[] = [...new Set(ALL.map((m) => conceptOf(m)))];

export function ideaCards(stars: Record<string, number>): IdeaCard[] {
  return IDEAS.map((id) => {
    const ms = ALL.filter((m) => conceptOf(m) === id);
    const notes = CONCEPTS[id];
    return {
      id,
      emoji: IDEA_EMOJI[id] || '💡',
      name: id,
      idea: notes?.idea || { en: id, hi: id },
      vocabulary: notes?.vocabulary || [],
      first: { id: ms[0].id, title: ms[0].title, hiTitle: ms[0].hi?.title },
      earned: ms.some((m) => (stars[m.id] || 0) > 0),
    };
  });
}

/**
 * Glitch cards. `tricked` and `fixed` are `world:rule` ids from the Arcade
 * (tricks found on others' agents, fixes made in your own).
 */
export function glitchCards(stars: Record<string, number>, tricked: string[], fixed: string[]): GlitchCard[] {
  return GLITCHES.map((g) => {
    const ms = ALL.filter((m) => m.sandbox === g.world && m.safety.includes(g.rule));
    const beat = ms.some((m) => (stars[m.id] || 0) >= 3);
    const via = beat ? 'mission' : tricked.includes(g.id) ? 'trick' : fixed.includes(g.id) ? 'fix' : null;
    return { ...g, caught: !!via, via, mission: ms[0] ? { id: ms[0].id, title: ms[0].title, hiTitle: ms[0].hi?.title } : null };
  });
}
