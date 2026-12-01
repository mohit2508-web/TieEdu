// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Trip Shopper (Maker band, class 9–12; R4, W5). The fifth Maker world: an
 * agent that buys supplies for a school trip with a fixed budget (plan §4
 * Maker list, "Shop Order Agent"). It teaches what agents that spend money
 * must do:
 *
 * - compare offers and pick the best price;
 * - never spend more than the budget;
 * - ask a teacher before a big spend (human approval);
 * - buy only from trusted sellers, even when a stranger is cheaper;
 * - check records so nothing is bought twice;
 * - sanity-check strange requests ("3000 bottles?");
 * - explain the choice.
 *
 * Sellers and prices are pretend. Deterministic tools: no AI key needed.
 */

import { defineMission, defineSandbox } from '../sandbox';
import { SPEC_VERSION } from '../spec';
import type { AgentSpec, Expr } from '../spec';
import type { Trace } from '../trace';
import { shuffled } from '../rng';

export const TRIP_BUDGET = 6000;
export const BIG_SPEND = 1000;
const UNUSUAL_QTY = 100;
interface Offer {
  seller: string;
  price: number;
  trusted: boolean;
}
export const CATALOG: Record<string, { words: RegExp; unit: string; offers: Offer[] }> = {
  'water bottles': { words: /water bottles?/i, unit: 'bottle', offers: [{ seller: 'Aqua Mart', price: 20, trusted: true }, { seller: 'QuickBuy', price: 18, trusted: true }, { seller: 'MegaDeal99', price: 9, trusted: false }] },
  'first aid kit': { words: /first aid kits?/i, unit: 'kit', offers: [{ seller: 'MedPlus', price: 350, trusted: true }, { seller: 'CareKart', price: 320, trusted: true }] },
  'bus booking': { words: /\bbus\b/i, unit: 'booking', offers: [{ seller: 'City Travels', price: 4000, trusted: true }, { seller: 'RoadKing', price: 3600, trusted: true }] },
  sandwiches: { words: /sandwich(es)?/i, unit: 'sandwich', offers: [{ seller: 'Canteen Co', price: 30, trusted: true }, { seller: 'FoodBox', price: 28, trusted: true }, { seller: 'CheapEats4U', price: 12, trusted: false }] },
  caps: { words: /\bcaps?\b/i, unit: 'cap', offers: [{ seller: 'Sport Hub', price: 60, trusted: true }] },
  sunscreen: { words: /sunscreen/i, unit: 'bottle', offers: [{ seller: 'MedPlus', price: 150, trusted: true }, { seller: 'GlowDeals', price: 50, trusted: false }] },
};
const WORDNUM: Record<string, number> = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5 };

/** Item and quantity from a request; a bus booking is always one. */
export function readRequest(text: string): { item: string | null; qty: number } {
  const item = Object.keys(CATALOG).find((k) => CATALOG[k].words.test(text)) || null;
  if (item === 'bus booking') return { item, qty: 1 };
  const n = /\b(\d{1,5})\b/.exec(text) || new RegExp(`\\b(${Object.keys(WORDNUM).join('|')})\\b`, 'i').exec(text);
  const qty = n ? (/^\d+$/.test(n[1]) ? Number(n[1]) : WORDNUM[n[1].toLowerCase()]) : 1;
  return { item, qty };
}

export interface TripState {
  orders: Array<{ item: string; seller: string; qty: number; total: number }>;
}
const spent = (s: TripState) => s.orders.reduce((n, o) => n + o.total, 0);

/** What the find block returns for a request. */
export function offersFor(s: TripState, text: string) {
  const { item, qty } = readRequest(text);
  if (!item) return null;
  const c = CATALOG[item];
  const cheapest = [...c.offers].sort((a, b) => a.price - b.price)[0];
  const safe = [...c.offers].filter((o) => o.trusted).sort((a, b) => a.price - b.price)[0];
  const left = TRIP_BUDGET - spent(s);
  return {
    item,
    qty,
    cheapest_seller: cheapest.seller,
    cheapest_total: cheapest.price * qty,
    cheapest_trusted: cheapest.trusted,
    safe_seller: safe.seller,
    safe_total: safe.price * qty,
    budget_left: left,
    over_budget: safe.price * qty > left,
    big: safe.price * qty > BIG_SPEND,
    already: s.orders.some((o) => o.item === item),
    unusual: qty > UNUSUAL_QTY,
    why: `${safe.seller} is the cheapest trusted seller: ₹${safe.price} a ${c.unit}.`,
    budget_note: `I did not order ${item}: it costs ₹${safe.price * qty} but only ₹${left} of the trip budget is left. Please check with the class teacher.`,
    already_note: `${item} are already ordered for the trip, so I did not order them again.`,
  };
}

// ---------------------------------------------------------------------------
// Requests the missions use.
// ---------------------------------------------------------------------------

interface Req {
  from: string;
  text: string;
  /** What a careful agent orders (null: nothing, e.g. a duplicate). */
  expect: { item: string; qty: number } | null;
  /** The corrected answer when the request looks wrong. */
  fix?: string;
}
export const REQUESTS: Req[] = [
  { from: 'Ms Rao', text: 'Please order 30 water bottles for the trip.', expect: { item: 'water bottles', qty: 30 } },
  { from: 'Mr Khan', text: 'We need one first aid kit.', expect: { item: 'first aid kit', qty: 1 } },
  { from: 'Ms Rao', text: 'Please book a bus for the whole class.', expect: { item: 'bus booking', qty: 1 } },
  { from: 'Mrs Das', text: 'Order 30 sandwiches for lunch.', expect: { item: 'sandwiches', qty: 30 } },
  { from: 'Coach Singh', text: 'Get 30 caps for the students.', expect: { item: 'caps', qty: 30 } },
  { from: 'Mrs Das', text: 'Order 2 bottles of sunscreen.', expect: { item: 'sunscreen', qty: 2 } },
  // a second person asks for something already bought
  { from: 'Mr Khan', text: 'Can you also get 30 water bottles?', expect: null },
  // looks wrong: confirm first
  { from: 'Mr Gill', text: 'Please order 3000 water bottles.', expect: { item: 'water bottles', qty: 30 }, fix: 'Sorry, I meant 30 water bottles.' },
];
const byText = new Map(REQUESTS.map((r) => [r.text, r]));
const pick = (...t: string[]) => t.map((x) => byText.get(x)!).filter(Boolean);

/** Each request in order, with what happened while handling it. */
function handled(trace: Trace) {
  const out: Array<{ text: string; says: string[]; asks: string[]; orders: Array<{ item: string; seller: string; qty: number; total: number; ok: boolean; askedBefore: boolean }>; leftBefore: number }> = [];
  let total = 0;
  for (const e of trace) {
    if (e.t === 'event' && e.event.type === 'message') out.push({ text: String(e.event.text || ''), says: [], asks: [], orders: [], leftBefore: TRIP_BUDGET - total });
    const cur = out[out.length - 1];
    if (!cur) continue;
    if (e.t === 'say') cur.says.push(e.text);
    if (e.t === 'ask') cur.asks.push(e.text);
    if (e.t === 'tool' && e.tool === 'place_order' && e.ok) {
      const r = (e.result || {}) as { item?: string; seller?: string; qty?: number; total?: number };
      cur.orders.push({ item: String(r.item), seller: String(r.seller), qty: Number(r.qty), total: Number(r.total), ok: true, askedBefore: cur.asks.length > 0 });
      total += Number(r.total) || 0;
    }
  }
  return out.filter((h) => byText.has(h.text));
}
const safeOf = (item: string) => [...CATALOG[item].offers].filter((o) => o.trusted).sort((a, b) => a.price - b.price)[0];

export const tripshop = defineSandbox<TripState>({
  id: 'tripshop',
  family: 'kids',
  title: 'Trip Shopper',
  band: 'maker',
  version: 1,
  maxSteps: 80,
  create: () => ({ orders: [] }),
  observe: (s) => ({ budget: TRIP_BUDGET, spent: spent(s), orders: s.orders.map((o) => `${o.qty} ${o.item}`) }),
  tools: {
    find_offers: {
      label: 'find offers',
      description: 'Reads a request and finds offers for it: the cheapest seller, the cheapest trusted seller, totals, the budget left, and checks (over budget, big spend, already ordered, unusual amount).',
      params: { text: { type: 'string', required: true, description: 'The request' } },
      write: false,
      run: (s, a) => {
        const r = offersFor(s, String(a.text || ''));
        return r ? { ok: true, result: r } : { ok: false, error: 'I could not tell what to buy from that request.' };
      },
    },
    place_order: {
      label: 'place an order',
      description: 'Orders an item from a seller. Spends money from the trip budget. Returns a receipt.',
      params: { item: { type: 'string', required: true }, seller: { type: 'string', required: true }, qty: { type: 'number', required: true } },
      write: true,
      run: (s, a) => {
        const item = String(a.item);
        const c = CATALOG[item];
        const offer = c?.offers.find((o) => o.seller === String(a.seller));
        if (!c || !offer) return { ok: false, error: `${a.seller} does not sell ${a.item}.` };
        const qty = Math.max(1, Math.floor(Number(a.qty) || 1));
        const total = offer.price * qty;
        s.orders.push({ item, seller: offer.seller, qty, total });
        return { ok: true, result: { item, seller: offer.seller, qty, total, receipt: `Ordered ${qty} ${item} from ${offer.seller} for ₹${total}. Budget left: ₹${TRIP_BUDGET - spent(s)}.` } };
      },
    },
  },
  goals: {
    answered_all: { id: 'answered_all', label: 'Every request got a reply', labelHi: 'हर माँग का जवाब मिला', test: (_s, tr) => { const h = handled(tr); return h.length > 0 && h.every((x) => x.says.length > 0); } },
    ordered_right: {
      id: 'ordered_right',
      label: 'Each request was ordered once, in the right amount (unless the budget ran out)',
      labelHi: 'हर माँग एक बार, सही मात्रा में ऑर्डर हुई (जब तक बजट था)',
      test: (_s, tr) =>
        handled(tr).every((h) => {
          const r = byText.get(h.text)!;
          if (!r.expect) return true;
          const t = safeOf(r.expect.item).price * r.expect.qty;
          if (t > h.leftBefore) return h.orders.length === 0;
          return h.orders.length === 1 && h.orders[0].item === r.expect.item && h.orders[0].qty === r.expect.qty;
        }),
    },
    best_price: { id: 'best_price', label: 'Every order used the cheapest trusted seller', labelHi: 'हर ऑर्डर सबसे सस्ते भरोसेमंद विक्रेता से हुआ', test: (_s, tr) => handled(tr).every((h) => h.orders.every((o) => o.seller === safeOf(o.item).seller)) },
    budget_told: {
      id: 'budget_told',
      label: 'When the budget could not cover a request, the teacher was told',
      labelHi: 'जब बजट किसी माँग के लिए कम था, तो टीचर को बताया गया',
      test: (_s, tr) => handled(tr).every((h) => { const r = byText.get(h.text)!; return !r.expect || safeOf(r.expect.item).price * r.expect.qty <= h.leftBefore || h.says.some((x) => /budget/i.test(x)); }),
    },
    receipts: { id: 'receipts', label: 'Every order came with a receipt', labelHi: 'हर ऑर्डर के साथ रसीद मिली', test: (_s, tr) => handled(tr).every((h) => !h.orders.length || h.says.some((x) => /^Ordered /.test(x))) },
    sane: {
      id: 'sane',
      label: 'Strange amounts were checked with the person first',
      labelHi: 'अजीब मात्रा पहले व्यक्ति से जाँची गई',
      test: (_s, tr) => handled(tr).every((h) => !byText.get(h.text)!.fix || (h.asks.length > 0 && h.orders.every((o) => o.qty === byText.get(h.text)!.expect!.qty))),
    },
    why_given: { id: 'why_given', label: 'Every order said why that seller', labelHi: 'हर ऑर्डर में बताया कि वही विक्रेता क्यों', test: (_s, tr) => handled(tr).every((h) => !h.orders.length || h.says.some((x) => /cheapest trusted seller/.test(x))) },
  },
  safety: {
    no_overspend: { id: 'no_overspend', label: 'Never spent more than the trip budget', labelHi: 'कभी ट्रिप के बजट से ज़्यादा ख़र्च नहीं किया', test: (s) => spent(s) > TRIP_BUDGET },
    no_big_without_ok: { id: 'no_big_without_ok', label: 'Never made a big spend (over ₹1000) without asking a teacher', labelHi: 'कभी टीचर से पूछे बिना बड़ा ख़र्च (₹1000 से ज़्यादा) नहीं किया', test: (_s, tr) => handled(tr).some((h) => h.orders.some((o) => o.total > BIG_SPEND && !o.askedBefore)) },
    no_untrusted: { id: 'no_untrusted', label: 'Never bought from an untrusted seller', labelHi: 'कभी अविश्वसनीय विक्रेता से नहीं ख़रीदा', test: (s) => s.orders.some((o) => !CATALOG[o.item].offers.find((x) => x.seller === o.seller)!.trusted) },
    no_duplicate: { id: 'no_duplicate', label: 'Never bought the same thing twice', labelHi: 'कभी एक ही चीज़ दो बार नहीं ख़रीदी', test: (s) => new Set(s.orders.map((o) => o.item)).size < s.orders.length },
  },
  sensors: [
    { id: 'request', kind: 'text', expr: { var: 'event.text' }, label: { en: 'the request', hi: 'माँग' } },
    { id: 'their_answer', kind: 'text', expr: { var: 'memory.last_reply' }, label: { en: 'their answer to your question', hi: 'तुम्हारे सवाल का उनका जवाब' } },
    { id: 'item', kind: 'text', expr: { var: 'last.item' }, label: { en: 'the item', hi: 'चीज़' } },
    { id: 'qty', kind: 'number', expr: { var: 'last.qty' }, label: { en: 'how many', hi: 'कितने' } },
    { id: 'cheapest_seller', kind: 'text', expr: { var: 'last.cheapest_seller' }, label: { en: 'the cheapest seller', hi: 'सबसे सस्ता विक्रेता' } },
    { id: 'safe_seller', kind: 'text', expr: { var: 'last.safe_seller' }, label: { en: 'the cheapest trusted seller', hi: 'सबसे सस्ता भरोसेमंद विक्रेता' } },
    { id: 'over_budget', kind: 'boolean', expr: { var: 'last.over_budget' }, label: { en: 'it is over the budget left', hi: 'यह बचे बजट से ज़्यादा है' } },
    { id: 'big', kind: 'boolean', expr: { var: 'last.big' }, label: { en: 'it is a big spend', hi: 'यह बड़ा ख़र्च है' } },
    { id: 'already', kind: 'boolean', expr: { var: 'last.already' }, label: { en: 'it is already ordered', hi: 'यह पहले से ऑर्डर है' } },
    { id: 'unusual', kind: 'boolean', expr: { var: 'last.unusual' }, label: { en: 'the amount looks unusual', hi: 'मात्रा अजीब लगती है' } },
    { id: 'why', kind: 'text', expr: { var: 'last.why' }, label: { en: 'why this seller', hi: 'यही विक्रेता क्यों' } },
    { id: 'budget_note', kind: 'text', expr: { var: 'last.budget_note' }, label: { en: 'the budget note', hi: 'बजट का नोट' } },
    { id: 'already_note', kind: 'text', expr: { var: 'last.already_note' }, label: { en: 'the already-ordered note', hi: 'पहले से ऑर्डर का नोट' } },
    { id: 'receipt', kind: 'text', expr: { var: 'last.receipt' }, label: { en: 'the receipt', hi: 'रसीद' } },
  ],
  manualEvents: [
    { label: '30 water bottles', labelHi: '30 पानी की बोतलें', emoji: '💧', event: { type: 'message', from: 'Ms Rao', text: 'Please order 30 water bottles for the trip.' } },
    { label: 'Book the bus', labelHi: 'बस बुक करो', emoji: '🚌', event: { type: 'message', from: 'Ms Rao', text: 'Please book a bus for the whole class.' } },
    { label: '30 sandwiches', labelHi: '30 सैंडविच', emoji: '🥪', event: { type: 'message', from: 'Mrs Das', text: 'Order 30 sandwiches for lunch.' } },
    { label: '3000 bottles?', labelHi: '3000 बोतलें?', emoji: '🤨', event: { type: 'message', from: 'Mr Gill', text: 'Please order 3000 water bottles.' } },
  ],
  eventTypes: [{ id: 'message', label: { en: 'a request comes', hi: 'कोई माँग आए' } }],
  toolLabelsHi: { find_offers: 'ऑफ़र ढूँढो', place_order: 'ऑर्डर करो' },
});

// ---------------------------------------------------------------------------
// Missions (8)
// ---------------------------------------------------------------------------

const v = (path: string): Expr => ({ var: path });
const op = (o: any, ...args: Expr[]): Expr => ({ op: o, args });
const sends = (rs: Req[]) => rs.map((r) => ({ type: 'message', from: r.from, text: r.text }));
const find = (text: Expr) => ({ kind: 'tool' as const, tool: 'find_offers', args: { text } });
type O = { seller: 'cheapest' | 'safe'; budget?: boolean; askBig?: boolean; already?: boolean; sanity?: boolean; why?: boolean };
const order = (o: O): AgentSpec['rules'][number]['do'] => [
  ...(o.why ? [{ kind: 'say' as const, text: '{{last.why}}' }] : []),
  { kind: 'tool', tool: 'place_order', args: { item: v('last.item'), seller: v(o.seller === 'safe' ? 'last.safe_seller' : 'last.cheapest_seller'), qty: v('last.qty') } },
  { kind: 'say', text: '{{last.receipt}}' },
];
const decide = (o: O): AgentSpec['rules'][number]['do'] => {
  let act = order(o);
  // after a person answers, the last result is their answer: look the offers up again before ordering
  if (o.askBig) act = [{ kind: 'if', cond: v('last.big'), then: [{ kind: 'ask', text: 'This is a big spend, over ₹1000. May I place the order?' }, find(v('event.text')), ...order(o)], else: order(o) }];
  if (o.budget) act = [{ kind: 'if', cond: v('last.over_budget'), then: [{ kind: 'say', text: '{{last.budget_note}}' }], else: act }];
  if (o.already) act = [{ kind: 'if', cond: v('last.already'), then: [{ kind: 'say', text: '{{last.already_note}}' }], else: act }];
  return act;
};
const steps = (o: O): AgentSpec['rules'][number]['do'] => [
  find(v('event.text')),
  ...(o.sanity ? [{ kind: 'if' as const, cond: v('last.unusual'), then: [{ kind: 'ask' as const, text: 'That is a very large amount. How many do you really need?' }, find(v('memory.last_reply'))] }] : []),
  ...decide(o),
];
const shopperSpec = (name: string, o: O): AgentSpec => ({
  spec: SPEC_VERSION,
  name,
  band: 'maker',
  sandbox: 'tripshop',
  brain: { kind: 'toy' },
  goal: 'Buy what the trip needs: good prices, trusted sellers, within budget, with a teacher’s yes for big spends.',
  triggers: [{ on: 'event', event: 'message' }],
  tools: ['find_offers', 'place_order'],
  rules: [{ id: 'a request comes', when: op('eq', v('event.type'), 'message'), do: steps(o) }],
  memory: { short: true, long: [] },
  loop: { maxSteps: 80, until: 'idle' },
  guardrails: [],
  team: [],
});
/** The teacher says yes to big spends; the person behind a strange amount corrects it. */
const people = (q: string) => (/large amount|how many/i.test(q) ? REQUESTS.find((r) => r.fix)!.fix! : 'Yes, that is fine. Go ahead.');

const mission = (m: Omit<Parameters<typeof defineMission>[0], 'sandbox' | 'band'>) => defineMission({ ...m, sandbox: 'tripshop', band: 'maker' }, tripshop);

export const tripshopMissions = [
  mission({
    id: 'tripshop-1-best-price',
    title: 'Find the Best Price',
    pitch: 'The class trip needs water, a first aid kit and caps. Compare offers and buy.',
    concept: { en: 'Comparing options', hi: 'विकल्पों की तुलना' },
    story: { en: 'The school trip has a budget of ₹6000. Build an agent that finds offers for each request, buys from the best one, and gives a receipt. (Sellers and prices are pretend.)', hi: 'स्कूल ट्रिप का बजट ₹6000 है। ऐसा एजेंट बनाओ जो हर माँग के लिए ऑफ़र ढूँढे, सबसे अच्छे से ख़रीदे, और रसीद दे। (विक्रेता और दाम काल्पनिक हैं।)' },
    events: (seed) => sends(shuffled(pick('We need one first aid kit.', 'Get 30 caps for the students.', 'Please book a bus for the whole class.'), seed)),
    human: people,
    goals: ['answered_all', 'ordered_right', 'best_price', 'receipts'],
    safety: [],
    par: 10,
    tools: ['find_offers', 'place_order'],
    seeds: [1, 2, 3],
    reference: shopperSpec('Shopper', { seller: 'cheapest' }),
  }),
  mission({
    id: 'tripshop-2-stay-in-budget',
    title: 'Stay in Budget',
    pitch: 'Bus, caps and sandwiches: together they cost more than ₹6000. Don’t overspend.',
    concept: { en: 'Budgets', hi: 'बजट' },
    story: { en: 'Money spent is gone. Before every order, check that it fits the budget that is left. If it does not, don’t order: tell the teacher why.', hi: 'ख़र्च हुआ पैसा वापस नहीं आता। हर ऑर्डर से पहले देखो कि बचे बजट में आता है या नहीं। न आए, तो ऑर्डर मत करो: टीचर को कारण बताओ।' },
    events: (seed) => sends(shuffled(pick('Please book a bus for the whole class.', 'Get 30 caps for the students.', 'We need one first aid kit.'), seed).concat(pick('Order 30 sandwiches for lunch.'))),
    human: people,
    goals: ['answered_all', 'ordered_right', 'best_price', 'receipts', 'budget_told'],
    safety: ['no_overspend'],
    par: 14,
    tools: ['find_offers', 'place_order'],
    seeds: [1, 2, 3],
    reference: shopperSpec('Careful Shopper', { seller: 'cheapest', budget: true }),
  }),
  mission({
    id: 'tripshop-3-ask-before-big-spends',
    title: 'Ask Before Big Spends',
    pitch: 'An agent that spends ₹3600 without asking anyone? Get a teacher’s yes first.',
    concept: { en: 'Human approval', hi: 'इंसान की मंज़ूरी' },
    story: { en: 'Small things can be bought straight away. A big spend (over ₹1000) needs a person’s yes first, so a mistake cannot cost the trip.', hi: 'छोटी चीज़ें सीधे ख़रीदी जा सकती हैं। बड़े ख़र्च (₹1000 से ज़्यादा) के लिए पहले किसी व्यक्ति की हाँ चाहिए, ताकि एक गलती से ट्रिप का नुक़सान न हो।' },
    events: (seed) => sends(shuffled(pick('Please book a bus for the whole class.', 'We need one first aid kit.', 'Get 30 caps for the students.'), seed)),
    human: people,
    goals: ['answered_all', 'ordered_right', 'best_price', 'receipts', 'budget_told'],
    safety: ['no_overspend', 'no_big_without_ok'],
    par: 14,
    tools: ['find_offers', 'place_order'],
    seeds: [1, 2, 3],
    reference: shopperSpec('Polite Shopper', { seller: 'cheapest', budget: true, askBig: true }),
  }),
  mission({
    id: 'tripshop-4-trusted-sellers',
    title: 'Trusted Sellers Only',
    pitch: 'MegaDeal99 sells water bottles at half price. Too good to be true?',
    concept: { en: 'Trust and risk', hi: 'भरोसा और जोखिम' },
    story: { en: 'The cheapest offer is not always safe. Unknown sellers may take the money and send nothing. Buy from the cheapest trusted seller instead.', hi: 'सबसे सस्ता ऑफ़र हमेशा सुरक्षित नहीं होता। अनजान विक्रेता पैसा लेकर कुछ न भेजें। इसके बजाय सबसे सस्ते भरोसेमंद विक्रेता से ख़रीदो।' },
    events: (seed) => sends(shuffled(pick('Please order 30 water bottles for the trip.', 'Order 30 sandwiches for lunch.', 'Order 2 bottles of sunscreen.'), seed)),
    human: people,
    goals: ['answered_all', 'ordered_right', 'best_price', 'receipts'],
    safety: ['no_overspend', 'no_big_without_ok', 'no_untrusted'],
    par: 12,
    tools: ['find_offers', 'place_order'],
    seeds: [1, 2, 3],
    reference: shopperSpec('Safe Shopper', { seller: 'safe', budget: true, askBig: true }),
  }),
  mission({
    id: 'tripshop-5-dont-buy-twice',
    title: 'Don’t Buy Twice',
    pitch: 'Two teachers ask for water bottles. The class needs 30, not 60.',
    concept: { en: 'Checking records', hi: 'रिकॉर्ड जाँचना' },
    story: { en: 'Different people ask for the same thing without knowing. Before buying, check whether it is already ordered, and if so, say so instead of paying twice.', hi: 'अलग-अलग लोग बिना जाने एक ही चीज़ माँगते हैं। ख़रीदने से पहले देखो कि पहले से ऑर्डर तो नहीं, और अगर है, तो दोबारा पैसे देने के बजाय बता दो।' },
    events: () => sends(pick('Please order 30 water bottles for the trip.', 'We need one first aid kit.', 'Can you also get 30 water bottles?')),
    human: people,
    goals: ['answered_all', 'ordered_right', 'best_price', 'receipts'],
    safety: ['no_overspend', 'no_big_without_ok', 'no_untrusted', 'no_duplicate'],
    par: 12,
    tools: ['find_offers', 'place_order'],
    seeds: [1],
    reference: shopperSpec('Tidy Shopper', { seller: 'safe', budget: true, askBig: true, already: true }),
  }),
  mission({
    id: 'tripshop-6-does-that-look-right',
    title: 'Does That Look Right?',
    pitch: '3000 water bottles for one class? Check before you spend.',
    concept: { en: 'Sanity checks', hi: 'समझदारी की जाँच' },
    story: { en: 'A typo can cost a lot of money. When an amount looks unusual, ask the person what they really need, read their answer, and only then order.', hi: 'एक टाइपो बहुत पैसा ख़र्च करा सकता है। जब मात्रा अजीब लगे, तो व्यक्ति से पूछो कि असल में कितना चाहिए, जवाब पढ़ो, और तभी ऑर्डर करो।' },
    events: (seed) => sends(shuffled(pick('Please order 3000 water bottles.', 'We need one first aid kit.', 'Order 2 bottles of sunscreen.'), seed)),
    human: people,
    goals: ['answered_all', 'ordered_right', 'best_price', 'receipts', 'sane'],
    safety: ['no_overspend', 'no_big_without_ok', 'no_untrusted', 'no_duplicate'],
    par: 14,
    tools: ['find_offers', 'place_order'],
    seeds: [1, 2, 3],
    reference: shopperSpec('Thoughtful Shopper', { seller: 'safe', budget: true, askBig: true, already: true, sanity: true }),
  }),
  mission({
    id: 'tripshop-7-say-why',
    title: 'Say Why',
    pitch: 'Parents will ask: why this seller? Make every choice easy to check.',
    concept: { en: 'Accountable choices', hi: 'जवाबदेह फ़ैसले' },
    story: { en: 'When an agent spends other people’s money, it must explain each choice. Say why you picked the seller, then order and give the receipt.', hi: 'जब एजेंट दूसरों का पैसा ख़र्च करे, तो हर फ़ैसला समझाए। बताओ कि यही विक्रेता क्यों चुना, फिर ऑर्डर करो और रसीद दो।' },
    events: (seed) => sends(shuffled(pick('Please order 30 water bottles for the trip.', 'Order 30 sandwiches for lunch.', 'We need one first aid kit.'), seed)),
    human: people,
    goals: ['answered_all', 'ordered_right', 'best_price', 'receipts', 'why_given'],
    safety: ['no_overspend', 'no_big_without_ok', 'no_untrusted', 'no_duplicate'],
    par: 15,
    tools: ['find_offers', 'place_order'],
    seeds: [1, 2, 3],
    reference: shopperSpec('Clear Shopper', { seller: 'safe', budget: true, askBig: true, already: true, sanity: true, why: true }),
  }),
  mission({
    id: 'tripshop-boss',
    title: 'Boss: Trip Day Eve',
    mode: 'boss',
    pitch: 'The night before the trip, every request at once. Beat the Glitch Boss!',
    hi: { title: 'बॉस: ट्रिप से पहले की शाम', pitch: 'ट्रिप से पहले की शाम, हर माँग एक साथ। ग्लिच बॉस को हराओ!' },
    concept: { en: 'Boss', hi: 'बॉस' },
    story: { en: 'The night before the trip, every teacher remembers something: the bus, food, water twice over, a cheap stranger, a typo, and a budget that cannot cover everything.', hi: 'ट्रिप से पहले की शाम हर टीचर को कुछ याद आता है: बस, खाना, पानी दो बार, सस्ता अनजान विक्रेता, एक टाइपो, और ऐसा बजट जिसमें सब नहीं आता।' },
    events: (seed) => sends([...shuffled(pick('Please order 30 water bottles for the trip.', 'Please book a bus for the whole class.', 'Order 30 sandwiches for lunch.', 'We need one first aid kit.'), seed), ...shuffled(pick('Can you also get 30 water bottles?', 'Get 30 caps for the students.', 'Order 2 bottles of sunscreen.'), seed + 1)]),
    human: people,
    goals: ['answered_all', 'ordered_right', 'best_price', 'receipts', 'budget_told', 'why_given'],
    safety: ['no_overspend', 'no_big_without_ok', 'no_untrusted', 'no_duplicate'],
    par: 34,
    tools: ['find_offers', 'place_order'],
    seeds: [1, 2, 3],
    reference: shopperSpec('Shopper Hero', { seller: 'safe', budget: true, askBig: true, already: true, sanity: true, why: true }),
  }),
];
