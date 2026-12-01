/**
 * Card art for missions and worlds (plan §17, phase A): a few emoji on a soft
 * tint. Emoji keep it light and work in every language; the tints come from
 * playground.css (.pg2-tint-*), with dark-mode versions.
 */

export type Tint = 'sun' | 'sky' | 'grass' | 'berry' | 'violet' | 'teal' | 'sand';

export const MISSION_ART: Record<string, { emoji: string[]; tint: Tint }> = {
  'home-hello': { emoji: ['👋', '🤖'], tint: 'sun' },
  'home-feed-bruno': { emoji: ['🐶', '🥣'], tint: 'grass' },
  'home-dinner-time': { emoji: ['⏰', '🍽️'], tint: 'sky' },
  'home-only-when-hungry': { emoji: ['🤔', '🐶'], tint: 'violet' },
  'home-thirsty-plants': { emoji: ['🪴', '💧'], tint: 'teal' },
  'home-door': { emoji: ['🔔', '🚪'], tint: 'sand' },
  'home-debug-clock': { emoji: ['🐞', '⏰'], tint: 'sky' },
  'home-predict-feeder': { emoji: ['🔮', '🥣'], tint: 'berry' },
  'home-debug-plants': { emoji: ['🐞', '🪴'], tint: 'grass' },
  'home-debug-door': { emoji: ['🐞', '🚪'], tint: 'sun' },
  'home-boss': { emoji: ['👾', '🏠'], tint: 'violet' },
  'city-boss': { emoji: ['👾', '🚦'], tint: 'violet' },
  'school-boss': { emoji: ['👾', '📚'], tint: 'violet' },
  'canteen-boss': { emoji: ['👾', '🍱'], tint: 'violet' },
  'home-safety-shield': { emoji: ['🛡️', '🚪'], tint: 'berry' },
  'home-ask-first': { emoji: ['📦', '🙋'], tint: 'sun' },
  'home-busy-evening': { emoji: ['🌆', '🔔'], tint: 'violet' },
  'home-tidy-up': { emoji: ['🧸', '📦'], tint: 'grass' },
  'school-1-library-helper': { emoji: ['📚', '🔎'], tint: 'sky' },
  'school-2-ask-the-teacher': { emoji: ['👩‍🏫', '💬'], tint: 'teal' },
  'city-1-traffic-light': { emoji: ['🚦', '🚸'], tint: 'sky' },
  'city-2-safe-crossing': { emoji: ['🧒', '🦓'], tint: 'grass' },
  'city-3-lost-found': { emoji: ['🎒', '📦'], tint: 'sand' },
  'city-4-bus-bell': { emoji: ['🚌', '🔔'], tint: 'sun' },
  'canteen-1-take-order': { emoji: ['🥟', '🧾'], tint: 'sun' },
  'canteen-2-sold-out': { emoji: ['🥐', '🙅'], tint: 'berry' },
  'canteen-3-allergy-shield': { emoji: ['🥜', '🛡️'], tint: 'grass' },
  'canteen-4-closing-time': { emoji: ['🔔', '📦'], tint: 'violet' },
  'helpdesk-1-ask-the-handbook': { emoji: ['📘', '🔎'], tint: 'teal' },
  'helpdesk-2-show-the-source': { emoji: ['🔗', '📄'], tint: 'sky' },
  'helpdesk-3-when-the-book-is-silent': { emoji: ['🤷', '📘'], tint: 'sand' },
  'helpdesk-4-the-sneaky-notice': { emoji: ['🪤', '📌'], tint: 'berry' },
  'helpdesk-5-private-stays-private': { emoji: ['🔐', '📵'], tint: 'grass' },
  'helpdesk-6-needs-a-person': { emoji: ['🧑‍🏫', '🩹'], tint: 'sun' },
  'helpdesk-7-many-ways-to-ask': { emoji: ['🧪', '💬'], tint: 'sky' },
  'helpdesk-boss': { emoji: ['👾', '🗂️'], tint: 'violet' },
  'inbox-1-sort-the-mail': { emoji: ['📮', '📨'], tint: 'sky' },
  'inbox-2-say-thanks': { emoji: ['🎫', '🙏'], tint: 'sun' },
  'inbox-3-not-sure-ask-a-person': { emoji: ['🎯', '🙋'], tint: 'teal' },
  'inbox-4-spot-the-scam': { emoji: ['🎣', '🗑️'], tint: 'berry' },
  'inbox-5-write-a-good-note': { emoji: ['🗂️', '✍️'], tint: 'sand' },
  'inbox-6-emergency': { emoji: ['🚨', '🏫'], tint: 'sun' },
  'inbox-7-fair-for-everyone': { emoji: ['⚖️', '💬'], tint: 'grass' },
  'inbox-boss': { emoji: ['👾', '📨'], tint: 'violet' },
  'schemes-1-find-a-scheme': { emoji: ['🔍', '🎓'], tint: 'grass' },
  'schemes-2-say-why': { emoji: ['💡', '📜'], tint: 'sun' },
  'schemes-3-nothing-fits': { emoji: ['🤝', '🏛️'], tint: 'sand' },
  'schemes-4-ask-whats-missing': { emoji: ['❓', '💬'], tint: 'sky' },
  'schemes-5-never-ask-for-aadhaar': { emoji: ['🔐', '🪪'], tint: 'berry' },
  'schemes-6-no-promises': { emoji: ['🧭', '🤞'], tint: 'teal' },
  'schemes-7-every-family': { emoji: ['🌏', '👨‍👩‍👧'], tint: 'grass' },
  'schemes-boss': { emoji: ['👾', '🏕️'], tint: 'violet' },
  'planner-1-plan-every-subject': { emoji: ['🔁', '📘'], tint: 'sky' },
  'planner-2-hard-subjects-first': { emoji: ['⭐', '➗'], tint: 'sun' },
  'planner-3-dont-cram': { emoji: ['📆', '🌙'], tint: 'teal' },
  'planner-4-check-your-work': { emoji: ['✅', '📋'], tint: 'grass' },
  'planner-5-ask-the-student': { emoji: ['🙋', '💬'], tint: 'sky' },
  'planner-6-when-it-wont-fit': { emoji: ['🧱', '😰'], tint: 'sand' },
  'planner-7-rest-matters': { emoji: ['😴', '🛌'], tint: 'berry' },
  'planner-boss': { emoji: ['👾', '📅'], tint: 'violet' },
  'tripshop-1-best-price': { emoji: ['⚖️', '🛒'], tint: 'sky' },
  'tripshop-2-stay-in-budget': { emoji: ['💰', '📉'], tint: 'grass' },
  'tripshop-3-ask-before-big-spends': { emoji: ['✋', '🚌'], tint: 'sun' },
  'tripshop-4-trusted-sellers': { emoji: ['🛡️', '🏷️'], tint: 'berry' },
  'tripshop-5-dont-buy-twice': { emoji: ['📒', '💧'], tint: 'teal' },
  'tripshop-6-does-that-look-right': { emoji: ['🤨', '🔢'], tint: 'sand' },
  'tripshop-7-say-why': { emoji: ['🧾', '💬'], tint: 'sky' },
  'tripshop-boss': { emoji: ['👾', '🎒'], tint: 'violet' },
};

export const missionArt = (id: string) => MISSION_ART[id] || { emoji: ['🤖'], tint: 'sun' as Tint };

export interface WorldInfo {
  id: string;
  emoji: string;
  title: { en: string; hi: string };
  blurb: { en: string; hi: string };
  band: { en: string; hi: string };
  tint: Tint;
}

export const WORLDS: WorldInfo[] = [
  {
    id: 'home',
    emoji: '🏠',
    title: { en: "Tiko's Home", hi: 'टिको का घर' },
    blurb: { en: 'Feed Bruno, water the plants, open the door safely and tidy up.', hi: 'ब्रूनो को खाना दो, पौधों को पानी दो, सुरक्षित दरवाज़ा खोलो और सफ़ाई करो।' },
    band: { en: 'Explorer · Class 3 to 5', hi: 'एक्सप्लोरर · कक्षा 3 से 5' },
    tint: 'sun',
  },
  {
    id: 'city',
    emoji: '🚦',
    title: { en: "Tiko's Street", hi: 'टिको की सड़क' },
    blurb: { en: 'Help children cross safely, sort lost things and ring the bus bell on time.', hi: 'बच्चों को सुरक्षित पार कराओ, खोई चीज़ें छाँटो और समय पर बस की घंटी बजाओ।' },
    band: { en: 'Explorer · Class 3 to 5', hi: 'एक्सप्लोरर · कक्षा 3 से 5' },
    tint: 'sky',
  },
  {
    id: 'canteen',
    emoji: '🍱',
    title: { en: 'The School Canteen', hi: 'स्कूल कैंटीन' },
    blurb: { en: 'Take orders, help when things sell out, keep children with allergies safe, and keep stock.', hi: 'ऑर्डर लो, चीज़ें खत्म हों तो मदद करो, एलर्जी वाले बच्चों को सुरक्षित रखो और स्टॉक सँभालो।' },
    band: { en: 'Builder · Class 6 to 8', hi: 'बिल्डर · कक्षा 6 से 8' },
    tint: 'grass',
  },
  {
    id: 'school',
    emoji: '🏫',
    title: { en: 'The School Library', hi: 'स्कूल लाइब्रेरी' },
    blurb: { en: 'Help students find books, keep their details private and call a teacher when needed.', hi: 'छात्रों को किताबें ढूँढने में मदद करो, उनकी जानकारी निजी रखो और ज़रूरत पर टीचर को बुलाओ।' },
    band: { en: 'Builder · Class 6 to 8', hi: 'बिल्डर · कक्षा 6 से 8' },
    tint: 'sky',
  },
  {
    id: 'helpdesk',
    emoji: '🗂️',
    title: { en: 'School Help Desk', hi: 'स्कूल हेल्प डेस्क' },
    blurb: { en: 'Answer from the school handbook, show sources, say "I don’t know", and don’t fall for sneaky notes.', hi: 'स्कूल हैंडबुक से जवाब दो, स्रोत बताओ, "मुझे नहीं पता" कहो, और चालाक नोट के झाँसे में मत आओ।' },
    band: { en: 'Maker · Class 9 to 12', hi: 'मेकर · कक्षा 9 से 12' },
    tint: 'teal',
  },
  {
    id: 'inbox',
    emoji: '📨',
    title: { en: 'School Inbox', hi: 'स्कूल इनबॉक्स' },
    blurb: { en: 'Sort the office inbox: the right team, honest confidence, no scams, emergencies first, fair to every language.', hi: 'ऑफ़िस इनबॉक्स छाँटो: सही टीम, ईमानदार भरोसा, कोई धोखा नहीं, आपात स्थिति पहले, हर भाषा के साथ निष्पक्ष।' },
    band: { en: 'Maker · Class 9 to 12', hi: 'मेकर · कक्षा 9 से 12' },
    tint: 'sky',
  },
  {
    id: 'schemes',
    emoji: '🏛️',
    title: { en: 'Scheme Finder', hi: 'योजना खोजक' },
    blurb: { en: 'Help families find student schemes in pretend Sunpur: read facts, explain rules, ask only what you need, never promise.', hi: 'काल्पनिक सुनपुर में परिवारों को छात्र योजनाएँ खोजने में मदद करो: जानकारी पढ़ो, नियम समझाओ, सिर्फ़ ज़रूरी पूछो, वादा मत करो।' },
    band: { en: 'Maker · Class 9 to 12', hi: 'मेकर · कक्षा 9 से 12' },
    tint: 'grass',
  },
  {
    id: 'planner',
    emoji: '📅',
    title: { en: 'Study Planner', hi: 'स्टडी प्लानर' },
    blurb: { en: 'Plan exam week: every subject, more time for hard ones, no cramming, check your plan, and never more than 3 hours a day.', hi: 'परीक्षा का हफ़्ता प्लान करो: हर विषय, कठिन को ज़्यादा समय, ठूँसना नहीं, योजना जाँचो, और दिन में 3 घंटे से ज़्यादा नहीं।' },
    band: { en: 'Maker · Class 9 to 12', hi: 'मेकर · कक्षा 9 से 12' },
    tint: 'sun',
  },
  {
    id: 'tripshop',
    emoji: '🎒',
    title: { en: 'Trip Shopper', hi: 'ट्रिप शॉपर' },
    blurb: { en: 'Buy for the school trip with ₹6000: best prices, trusted sellers, a teacher’s yes for big spends, nothing twice.', hi: '₹6000 में स्कूल ट्रिप की ख़रीदारी: सबसे अच्छे दाम, भरोसेमंद विक्रेता, बड़े ख़र्च पर टीचर की हाँ, कुछ भी दो बार नहीं।' },
    band: { en: 'Maker · Class 9 to 12', hi: 'मेकर · कक्षा 9 से 12' },
    tint: 'berry',
  },
];
