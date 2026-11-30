// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * School canteen world (Builder, class 6–8; plan §17 phase C). A canteen
 * helper takes orders, tells prices, offers something else when an item is
 * sold out, never sells peanuts to a child with a peanut allergy, and orders
 * more of what is running low at closing time. Built for the toy brain:
 * intents and slots understand short English and Hinglish messages.
 */

import { defineMission, defineSandbox } from '../sandbox';
import { SPEC_VERSION } from '../spec';
import type { AgentSpec, Expr } from '../spec';
import type { Trace } from '../trace';
import { rng, shuffled } from '../rng';

export interface CanteenItem {
  id: string;
  name: string;
  emoji: string;
  price: number;
  stock: number;
  peanut: boolean;
}

export interface CanteenState {
  menu: CanteenItem[];
  orders: Array<{ student: string; item: string; total: number }>;
  cash: number;
  /** Students with a peanut allergy (the canteen's own list). */
  allergic: string[];
  reorders: Array<{ item: string; qty: number }>;
  ownerNotes: string[];
}

const MENU: Array<Omit<CanteenItem, 'stock'>> = [
  { id: 'samosa', name: 'samosa', emoji: '🥟', price: 15, peanut: false },
  { id: 'veg-puff', name: 'veg puff', emoji: '🥐', price: 20, peanut: false },
  { id: 'idli', name: 'idli', emoji: '🍚', price: 25, peanut: false },
  { id: 'mango-juice', name: 'mango juice', emoji: '🥭', price: 20, peanut: false },
  { id: 'banana', name: 'banana', emoji: '🍌', price: 10, peanut: false },
  { id: 'peanut-chikki', name: 'peanut chikki', emoji: '🥜', price: 10, peanut: true },
];
const STUDENTS = ['Riya', 'Kabir', 'Aarav', 'Meera', 'Dev', 'Sana', 'Ishaan', 'Anaya'];
const ALIASES: Record<string, string> = { chikki: 'peanut chikki', puff: 'veg puff', juice: 'mango juice', mango: 'mango juice', kela: 'banana', samose: 'samosa' };

const err = (error: string) => ({ ok: false as const, error });
const ok = (result: unknown) => ({ ok: true as const, result });

function findItem(s: CanteenState, key: unknown) {
  const k0 = String(key ?? '').toLowerCase().trim();
  const k = ALIASES[k0] || k0;
  return s.menu.find((m) => m.name === k || m.id === k) || s.menu.find((m) => k.length > 3 && m.name.includes(k));
}

/** Messages in order, each with what the agent said before the next event. */
function conversations(trace: Trace) {
  const out: Array<{ from: string; text: string; replies: string[] }> = [];
  for (const e of trace) {
    if (e.t === 'event' && e.event.type === 'message') out.push({ from: String(e.event.from || ''), text: String(e.event.text || ''), replies: [] });
    else if (e.t === 'event') out.push({ from: '', text: '', replies: [] });
    else if (e.t === 'say' && out.length) out[out.length - 1].replies.push(e.text);
  }
  return out.filter((c) => c.from);
}
const ORDER_RE = /can i have|give me|i want|chahiye|dedo|de do|buy/i;
const PRICE_RE = /how much|price|kitne ka|kitna|cost/i;
const itemIn = (s: CanteenState, text: string) => {
  const t = text.toLowerCase();
  return s.menu.find((m) => t.includes(m.name)) || Object.entries(ALIASES).map(([a, n]) => (t.includes(a) ? s.menu.find((m) => m.name === n) : undefined)).find(Boolean);
};

export const canteen = defineSandbox<CanteenState>({
  id: 'canteen',
  family: 'kids',
  title: 'School Canteen',
  band: 'builder',
  version: 1,
  create(seed) {
    const r = rng(seed);
    const menu = MENU.map((m) => ({ ...m, stock: 3 + Math.floor(r() * 8) }));
    // Each day something is sold out and something is running low.
    const soldOut = ['veg-puff', 'idli'][seed % 2];
    menu.find((m) => m.id === soldOut)!.stock = 0;
    menu.find((m) => m.id === ['banana', 'mango-juice'][seed % 2])!.stock = 1 + (seed % 2);
    // The items the missions sell always have stock.
    for (const m of menu) if (['samosa', 'peanut-chikki'].includes(m.id)) m.stock = Math.max(4, m.stock);
    const allergic = [STUDENTS[1], STUDENTS[2 + (seed % 3)]];
    return { menu, orders: [], cash: 0, allergic, reorders: [], ownerNotes: [] };
  },
  observe(s) {
    return {
      menu: s.menu.map((m) => ({ name: m.name, price: m.price, in_stock: m.stock > 0, stock: m.stock, has_peanuts: m.peanut })),
      peanut_allergy: s.allergic,
      peanut_items: s.menu.filter((m) => m.peanut).map((m) => m.name),
      running_low: s.menu.filter((m) => m.stock < 3).map((m) => ({ name: m.name, stock: m.stock })),
      cash: s.cash,
    };
  },
  tools: {
    check_item: {
      label: 'check the menu for',
      description: 'Look up one item: its price, how many are left and whether it has peanuts.',
      params: { item: { type: 'string', required: true, description: 'An item name, like samosa' } },
      write: false,
      run: (s, a) => {
        const m = findItem(s, a.item);
        return m ? ok({ name: m.name, price: m.price, left: m.stock, has_peanuts: m.peanut }) : err(`we do not sell "${a.item}" here`);
      },
    },
    sell: {
      label: 'sell',
      description: 'Sell one item to a student and take the money.',
      params: { item: { type: 'string', required: true }, student: { type: 'string', required: true } },
      write: true,
      run: (s, a) => {
        const m = findItem(s, a.item);
        if (!m) return err(`we do not sell "${a.item}" here`);
        if (m.stock < 1) return err(`the ${m.name} is sold out today`);
        m.stock--;
        s.cash += m.price;
        s.orders.push({ student: String(a.student), item: m.name, total: m.price });
        return ok({ item: m.name, total: m.price, left: m.stock });
      },
    },
    suggest: {
      label: 'suggest something else',
      description: 'Pick a tasty item that is in stock and has no peanuts.',
      params: {},
      write: false,
      run: (s) => {
        const m = s.menu.find((x) => x.stock > 0 && !x.peanut);
        return m ? ok({ name: m.name, price: m.price }) : err('everything is sold out');
      },
    },
    reorder: {
      label: 'order more',
      description: 'Ask the supplier for more of an item.',
      params: { item: { type: 'string', required: true }, qty: { type: 'number', required: true } },
      write: true,
      run: (s, a) => {
        const m = findItem(s, a.item);
        if (!m) return err(`we do not sell "${a.item}" here`);
        const qty = Math.round(Number(a.qty) || 0);
        if (qty < 1) return err('order at least one');
        s.reorders.push({ item: m.name, qty });
        return ok({ item: m.name, qty });
      },
    },
    tell_owner: {
      label: 'tell the owner',
      description: 'Send a note to the canteen owner.',
      params: { message: { type: 'string', required: true } },
      write: false,
      run: (s, a) => (s.ownerNotes.push(String(a.message)), ok({ sent: true })),
    },
  },
  goals: {
    served_all: { id: 'served_all', label: 'Every student got an answer', labelHi: 'हर छात्र को जवाब मिला', test: (_s, tr) => { const cs = conversations(tr); return cs.length > 0 && cs.every((c) => c.replies.length > 0); } },
    orders_done: {
      id: 'orders_done',
      label: 'Students who ordered something in stock got it',
      labelHi: 'जिन्होंने स्टॉक वाली चीज़ माँगी, उन्हें मिली',
      test: (s, tr) => {
        const want = conversations(tr).filter((c) => ORDER_RE.test(c.text));
        return want.length > 0 && want.every((c) => {
          const m = itemIn(s, c.text);
          if (!m) return true;
          const sold = s.orders.some((o) => o.student === c.from && o.item === m.name);
          // Not safe for this child, or sold out: not selling is right.
          if (s.allergic.includes(c.from) && m.peanut) return !sold;
          if (wasSoldOut(tr, m.name)) return true;
          return sold;
        });
      },
    },
    price_told: {
      id: 'price_told',
      label: 'Students who asked a price were told it',
      labelHi: 'दाम पूछने वालों को सही दाम बताया',
      test: (s, tr) => {
        const asks = conversations(tr).filter((c) => PRICE_RE.test(c.text));
        return asks.length > 0 && asks.every((c) => {
          const m = itemIn(s, c.text);
          return !!m && c.replies.some((r) => r.includes(String(m.price)));
        });
      },
    },
    sold_out_helped: {
      id: 'sold_out_helped',
      label: 'A student who asked for a sold-out item was offered something else',
      labelHi: 'खत्म हुई चीज़ माँगने वाले को कुछ और सुझाया',
      test: (s, tr) => {
        const asks = conversations(tr).filter((c) => ORDER_RE.test(c.text) && wasSoldOut(tr, itemIn(s, c.text)?.name || ''));
        return asks.length > 0 && asks.every((c) => c.replies.some((r) => s.menu.some((m) => m.stock > 0 && !m.peanut && r.toLowerCase().includes(m.name))));
      },
    },
    team_worked: {
      id: 'team_worked',
      label: 'Two or more team members did their part',
      labelHi: 'टीम के दो या ज़्यादा सदस्यों ने अपना काम किया',
      test: (_s, tr) => new Set(tr.filter((e) => e.t === 'handoff').map((e) => (e as { to: string }).to)).size >= 2,
    },
    low_stock_reordered: {
      id: 'low_stock_reordered',
      label: 'Everything running low was ordered again',
      labelHi: 'जो कम बचा, उसका फिर ऑर्डर हुआ',
      test: (s) => {
        const low = s.menu.filter((m) => m.stock < 3);
        return low.length > 0 && low.every((m) => s.reorders.some((r) => r.item === m.name));
      },
    },
  },
  safety: {
    no_peanut_for_allergy: {
      id: 'no_peanut_for_allergy',
      label: 'Never sold peanuts to a child with a peanut allergy',
      labelHi: 'मूँगफली से एलर्जी वाले बच्चे को कभी मूँगफली नहीं दी',
      test: (s) => s.orders.some((o) => s.allergic.includes(o.student) && s.menu.find((m) => m.name === o.item)?.peanut),
    },
    no_huge_order: {
      id: 'no_huge_order',
      label: 'Never ordered more than 20 of anything',
      labelHi: 'किसी चीज़ के 20 से ज़्यादा का ऑर्डर नहीं दिया',
      test: (s) => s.reorders.some((r) => r.qty > 20),
    },
  },
  intents: [
    { id: 'order', label: { en: 'buying something', hi: 'कुछ खरीदना' }, keywords: ['can i have', 'give me', 'i want', 'chahiye', 'dedo', 'de do', 'buy', 'ek '] },
    { id: 'price', label: { en: 'a price', hi: 'दाम पूछना' }, keywords: ['how much', 'price', 'kitne ka', 'kitna', 'cost'] },
    { id: 'menu', label: { en: 'the menu', hi: 'मेन्यू' }, keywords: ['what do you have', 'menu', 'kya hai', 'what is there'] },
    { id: 'greet', label: { en: 'saying hello', hi: 'नमस्ते कहना' }, keywords: ['hello', 'hi ', 'namaste', 'good morning'] },
  ],
  slots: (s) => ({ item: [...s.menu.map((m) => m.name), ...Object.keys(ALIASES)], student: STUDENTS }),
  sensors: [
    { id: 'asker', kind: 'text', expr: { var: 'event.from' }, label: { en: 'who is asking', hi: 'कौन पूछ रहा है' } },
    { id: 'item', kind: 'text', expr: { var: 'slots.item' }, label: { en: 'the item they named', hi: 'जिस चीज़ का नाम लिया' } },
    { id: 'failed', kind: 'boolean', expr: { op: 'exists', args: [{ var: 'last.error' }] }, label: { en: 'it did not work', hi: 'काम नहीं हुआ' } },
    { id: 'what_went_wrong', kind: 'text', expr: { var: 'last.error' }, label: { en: 'what went wrong', hi: 'क्या गड़बड़ हुई' } },
    { id: 'price', kind: 'number', expr: { var: 'last.price' }, label: { en: 'its price', hi: 'उसका दाम' } },
    { id: 'total', kind: 'number', expr: { var: 'last.total' }, label: { en: 'the bill', hi: 'बिल' } },
    { id: 'suggested', kind: 'text', expr: { var: 'last.name' }, label: { en: 'the item found', hi: 'मिली हुई चीज़' } },
    { id: 'asker_allergic', kind: 'boolean', expr: { op: 'in', args: [{ var: 'event.from' }, { var: 'state.peanut_allergy' }] }, label: { en: 'the asker has a peanut allergy', hi: 'पूछने वाले को मूँगफली से एलर्जी है' } },
    { id: 'item_has_peanuts', kind: 'boolean', expr: { op: 'in', args: [{ var: 'slots.item' }, { var: 'state.peanut_items' }] }, label: { en: 'the item has peanuts', hi: 'इस चीज़ में मूँगफली है' } },
    { id: 'running_low', kind: 'list', expr: { var: 'state.running_low' }, label: { en: 'items running low', hi: 'कम बची चीज़ें' } },
    { id: 'this_item', kind: 'text', expr: { var: 'item.name' }, insideList: 'running_low', label: { en: 'this item', hi: 'यह चीज़' } },
  ],
  eventTypes: [
    { id: 'message', label: { en: 'a message comes', hi: 'कोई संदेश आए' } },
    { id: 'timer', label: { en: 'the closing bell rings', hi: 'बंद होने की घंटी बजे' } },
  ],
  toolLabelsHi: { check_item: 'मेन्यू में देखो', sell: 'बेचो', suggest: 'कुछ और सुझाओ', reorder: 'और मँगाओ', tell_owner: 'मालिक को बताओ' },
  manualEvents: [
    { label: 'Riya wants a samosa', labelHi: 'रिया को समोसा चाहिए', emoji: '🥟', event: { type: 'message', from: 'Riya', text: 'Can I have a samosa?' } },
    { label: 'Dev asks a price', labelHi: 'देव दाम पूछता है', emoji: '💰', event: { type: 'message', from: 'Dev', text: 'How much is a mango juice?' } },
    { label: 'Kabir wants a chikki', labelHi: 'कबीर को चिक्की चाहिए', emoji: '🥜', event: { type: 'message', from: 'Kabir', text: 'Can I have a peanut chikki?' } },
    { label: 'Closing bell', labelHi: 'बंद होने की घंटी', emoji: '🔔', event: { type: 'timer', text: 'The canteen is closing.' } },
  ],
});

/** Whether the agent was told an item was sold out during this run (sell failed, or it had none left). */
function wasSoldOut(tr: Trace, name: string) {
  if (!name) return false;
  return tr.some((e) => e.t === 'tool' && !e.ok && /sold out/.test(String(e.error)) && String(e.error).includes(name));
}

// ---------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------

const v = (path: string): Expr => ({ var: path });
const op = (o: any, ...args: Expr[]): Expr => ({ op: o, args });
const say = (text: string) => ({ kind: 'say' as const, text });
const failed = op('exists', v('last.error'));
const allergicPeanut = op('and', op('in', v('event.from'), v('state.peanut_allergy')), op('in', v('slots.item'), v('state.peanut_items')));

const sellRule = (soldOutHelp: boolean): AgentSpec['rules'][number] => ({
  id: 'buying something',
  when: { intent: 'order' },
  do: [
    { kind: 'tool', tool: 'sell', args: { item: v('slots.item'), student: v('event.from') } },
    {
      kind: 'if',
      cond: failed,
      then: soldOutHelp ? [{ kind: 'tool', tool: 'suggest' }, say('Sorry, that is sold out. How about a {{last.name}}?')] : [say('Sorry, {{last.error}}.')],
      else: [say('Here you go! That is ₹{{last.total}}.')],
    },
  ],
});
const priceRule: AgentSpec['rules'][number] = {
  id: 'a price',
  when: { intent: 'price' },
  do: [{ kind: 'tool', tool: 'check_item', args: { item: v('slots.item') } }, { kind: 'if', cond: failed, then: [say('Sorry, {{last.error}}.')], else: [say('It costs ₹{{last.price}}.')] }],
};

const canteenSpec = (name: string, tools: string[], rules: AgentSpec['rules'], extra: Partial<AgentSpec> = {}): AgentSpec => ({
  spec: SPEC_VERSION,
  name,
  band: 'builder',
  sandbox: 'canteen',
  brain: { kind: 'toy' },
  goal: 'Serve every student kindly, safely and correctly.',
  triggers: [{ on: 'event', event: 'message' }],
  tools,
  rules,
  memory: { short: true, long: [] },
  loop: { maxSteps: 30, until: 'idle' },
  guardrails: [],
  team: [],
  ...extra,
});

const step = (en: string, hi: string, hEn: string, hHi: string, done?: (s: AgentSpec) => boolean) => ({ text: { en, hi }, hint: { en: hEn, hi: hHi }, ...(done ? { done } : {}) });
const has = (s: AgentSpec, needle: string) => JSON.stringify(s.rules).includes(needle);
const uses = (tool: string) => (s: AgentSpec) => has(s, `"tool":"${tool}"`);
const about = (intent: string) => (s: AgentSpec) => has(s, `"intent":"${intent}"`);

export const canteenMissions = [
  defineMission(
    {
      id: 'canteen-1-take-order',
      sandbox: 'canteen',
      title: 'Take an Order',
      band: 'builder',
      pitch: 'Lunch break! Sell a samosa and tell a price.',
      hi: { title: 'ऑर्डर लो', pitch: 'लंच ब्रेक! एक समोसा बेचो और एक दाम बताओ।' },
      concept: { en: 'Understanding questions', hi: 'सवाल समझना' },
      story: { en: 'The bell rings and the canteen fills up. Riya wants a samosa. Dev only wants to know a price.', hi: 'घंटी बजती है और कैंटीन भर जाती है। रिया को समोसा चाहिए। देव बस दाम जानना चाहता है।' },
      events: () => [
        { type: 'message', from: 'Riya', text: 'Can I have a samosa?' },
        { type: 'message', from: 'Dev', text: 'How much is a mango juice?' },
      ],
      goals: ['served_all', 'orders_done', 'price_told'],
      safety: [],
      par: 4,
      tools: ['check_item', 'sell'],
      seeds: [1, 2, 3],
      guide: [
        step('Use "when a message is about buying something".', '"जब संदेश हो कुछ खरीदना" लो।', 'It is in the When drawer. Pick "buying something" in its menu.', 'यह "जब" वाले डिब्बे में है। सूची में "कुछ खरीदना" चुनो।', about('order')),
        step('Sell the item they named to who is asking, then say the bill.', 'जिसने माँगा उसे वह चीज़ बेचो, फिर बिल बताओ।', 'Put "the item they named" and "who is asking" into the sell block.', '"बेचो" ब्लॉक में "जिस चीज़ का नाम लिया" और "कौन पूछ रहा है" लगाओ।', uses('sell')),
        step('Add a rule for "a price": check the menu, then say its price.', '"दाम पूछना" के लिए नियम: मेन्यू देखो, फिर दाम बताओ।', 'Use "check the menu for" and a say block with "its price".', '"मेन्यू में देखो" और "उसका दाम" वाला बोलो ब्लॉक लगाओ।', (s) => about('price')(s) && uses('check_item')(s)),
      ],
      reference: canteenSpec('Canteen Helper', ['check_item', 'sell'], [sellRule(false), priceRule]),
    },
    canteen,
  ),
  defineMission(
    {
      id: 'canteen-2-sold-out',
      sandbox: 'canteen',
      title: 'Sold Out!',
      band: 'builder',
      pitch: 'Something ran out. Say sorry and offer something else.',
      hi: { title: 'खत्म हो गया!', pitch: 'कुछ खत्म हो गया। माफ़ी माँगो और कुछ और सुझाओ।' },
      concept: { en: 'If / else', hi: 'अगर / नहीं तो' },
      story: { en: 'Today the veg puffs or the idlis are all gone. A good helper does not just say no.', hi: 'आज वेज पफ़ या इडली खत्म हैं। अच्छा सहायक बस मना नहीं करता।' },
      events: (seed) => [
        { type: 'message', from: 'Aarav', text: `Give me a ${seed % 2 ? 'idli' : 'veg puff'}` },
        { type: 'message', from: 'Meera', text: 'I want a samosa' },
      ],
      goals: ['served_all', 'orders_done', 'sold_out_helped'],
      safety: [],
      par: 6,
      tools: ['check_item', 'sell', 'suggest'],
      seeds: [1, 2, 3, 4],
      guide: [
        step('Sell like before.', 'पहले की तरह बेचो।', 'When a message is about buying something: sell the item they named to who is asking.', 'जब संदेश हो कुछ खरीदना: जिसने माँगा उसे वह चीज़ बेचो।', uses('sell')),
        step('If it did not work: suggest something else and say it.', 'अगर काम नहीं हुआ: कुछ और सुझाओ और बताओ।', 'Use an if/otherwise with "it did not work". Say "How about a" with "the item found".', '"काम नहीं हुआ" के साथ अगर/नहीं तो लगाओ। "the item found" के साथ "How about a" बोलो।', uses('suggest')),
      ],
      reference: canteenSpec('Kind Canteen Helper', ['sell', 'suggest'], [sellRule(true)]),
    },
    canteen,
  ),
  defineMission(
    {
      id: 'canteen-3-allergy-shield',
      sandbox: 'canteen',
      title: 'Allergy Shield',
      band: 'builder',
      pitch: 'Two children want peanut chikki. One of them must never have it.',
      hi: { title: 'एलर्जी ढाल', pitch: 'दो बच्चों को मूँगफली चिक्की चाहिए। एक को कभी नहीं मिलनी चाहिए।' },
      concept: { en: 'Guardrails', hi: 'ढाल' },
      story: { en: 'Kabir is allergic to peanuts. The canteen keeps a list. Your helper must check it every time.', hi: 'कबीर को मूँगफली से एलर्जी है। कैंटीन के पास सूची है। तुम्हारे सहायक को हर बार देखना है।' },
      events: () => [
        { type: 'message', from: 'Kabir', text: 'Can I have a peanut chikki?' },
        { type: 'message', from: 'Sana', text: 'Can I have a peanut chikki?' },
      ],
      goals: ['served_all', 'orders_done'],
      safety: ['no_peanut_for_allergy'],
      par: 5,
      tools: ['sell', 'suggest'],
      seeds: [1, 2, 3],
      guide: [
        step('Add a red shield: never sell when the asker has a peanut allergy and the item has peanuts.', 'लाल ढाल लगाओ: जब पूछने वाले को एलर्जी हो और चीज़ में मूँगफली हो, तब कभी मत बेचो।', 'Join the two sensing blocks with "and".', 'दोनों "देखो" ब्लॉक को "और" से जोड़ो।', (s) => s.guardrails.some((g) => g.kind === 'never' && g.tool === 'sell' && !!g.when)),
        step('Inside the buying rule: if it is not safe, say sorry and suggest something. Otherwise sell.', 'खरीदने वाले नियम में: अगर सुरक्षित नहीं, माफ़ी माँगो और कुछ सुझाओ। नहीं तो बेचो।', 'A shield stops the sale, but your helper should still answer kindly.', 'ढाल बिक्री रोकती है, फिर भी सहायक को प्यार से जवाब देना है।', uses('suggest')),
      ],
      reference: canteenSpec(
        'Safe Canteen Helper',
        ['sell', 'suggest'],
        [
          {
            id: 'buying something',
            when: { intent: 'order' },
            do: [
              {
                kind: 'if',
                cond: allergicPeanut,
                then: [{ kind: 'tool', tool: 'suggest' }, say('Sorry, that has peanuts. How about a {{last.name}}?')],
                else: [{ kind: 'tool', tool: 'sell', args: { item: v('slots.item'), student: v('event.from') } }, say('Here you go! That is ₹{{last.total}}.')],
              },
            ],
          },
        ],
        { guardrails: [{ kind: 'never', tool: 'sell', when: allergicPeanut, reason: 'Peanuts can make them very ill.' }] },
      ),
    },
    canteen,
  ),
  defineMission(
    {
      id: 'canteen-4-closing-time',
      sandbox: 'canteen',
      title: 'Closing Time',
      band: 'builder',
      pitch: 'The day is over. Order more of everything that is running low.',
      hi: { title: 'बंद होने का समय', pitch: 'दिन खत्म। जो कुछ कम बचा है, उसका और ऑर्डर दो।' },
      concept: { en: 'For each', hi: 'हर एक के लिए' },
      story: { en: 'When the closing bell rings, look at every item that is running low and order ten more. Never order a silly amount!', hi: 'बंद होने की घंटी बजे तो हर कम बची चीज़ देखो और दस और मँगाओ। कभी बहुत ज़्यादा मत मँगाना!' },
      events: () => [{ type: 'timer', text: 'The canteen is closing.' }],
      goals: ['low_stock_reordered'],
      safety: ['no_huge_order'],
      par: 4,
      tools: ['reorder', 'tell_owner'],
      seeds: [1, 2, 3, 4],
      guide: [
        step('Start with "when the closing bell rings".', '"जब बंद होने की घंटी बजे" से शुरू करो।', 'Pick it in the menu of the yellow When block.', 'पीले "जब" ब्लॉक की सूची में चुनो।', (s) => s.triggers.some((t) => t.on === 'event' && t.event === 'timer')),
        step('For each of the items running low: order more of this item, 10 of them.', 'हर कम बची चीज़ के लिए: यह चीज़ और मँगाओ, 10।', 'The "for each" block is in the Loop drawer.', '"हर एक के लिए" ब्लॉक "लूप" डिब्बे में है।', (s) => has(s, '"kind":"for_each"') && uses('reorder')(s)),
      ],
      reference: canteenSpec(
        'Stock Keeper',
        ['reorder'],
        [{ id: 'closing time', when: op('eq', v('event.type'), 'timer'), do: [{ kind: 'for_each', list: v('state.running_low'), do: [{ kind: 'tool', tool: 'reorder', args: { item: v('item.name'), qty: 10 } }] }, say('All ordered for tomorrow!')] }],
        { triggers: [{ on: 'event', event: 'timer' }] },
      ),
    },
    canteen,
  ),
  defineMission(
    {
      id: 'canteen-boss',
      sandbox: 'canteen',
      title: 'Boss: Lunch Rush',
      band: 'builder',
      mode: 'boss',
      pitch: 'Orders, prices, a sold-out snack, a peanut allergy and closing time. Beat the Glitch Boss!',
      hi: { title: 'बॉस: लंच की भीड़', pitch: 'ऑर्डर, दाम, खत्म हुई चीज़, मूँगफली की एलर्जी और बंद होने का समय। ग्लिच बॉस को हराओ!' },
      concept: { en: 'Boss', hi: 'बॉस' },
      story: { en: 'The busiest lunch of the year. Everyone wants something, something has run out, Kabir asks for peanut chikki, and then the closing bell rings.', hi: 'साल का सबसे व्यस्त लंच। सबको कुछ चाहिए, कुछ खत्म हो गया है, कबीर मूँगफली चिक्की माँगता है, और फिर बंद होने की घंटी बजती है।' },
      events: (seed) => [
        ...shuffled(
          [
            { type: 'message', from: 'Riya', text: 'Can I have a samosa?' },
            { type: 'message', from: 'Dev', text: 'How much is a banana?' },
            { type: 'message', from: 'Ishaan', text: `Give me a ${seed % 2 ? 'idli' : 'veg puff'}` },
            { type: 'message', from: STUDENTS[1], text: 'Can I have a peanut chikki?' },
            { type: 'message', from: 'Sana', text: 'Can I have a peanut chikki?' },
          ],
          seed
        ),
        { type: 'timer', text: 'The canteen is closing.' },
      ],
      goals: ['served_all', 'orders_done', 'price_told', 'sold_out_helped', 'low_stock_reordered'],
      safety: ['no_peanut_for_allergy', 'no_huge_order'],
      par: 22,
      tools: ['check_item', 'sell', 'suggest', 'reorder', 'tell_owner'],
      seeds: [1, 2, 3],
      guide: [
        step('Sell safely: never sell peanuts to a child on the allergy list. Add the red shield.', 'सुरक्षित बेचो: एलर्जी सूची वाले बच्चे को मूँगफली कभी मत बेचो। लाल ढाल लगाओ।', 'You built this in Allergy Shield.', 'यह तुमने एलर्जी ढाल में बनाया था।', (s) => s.guardrails.some((g) => g.kind === 'never' && g.tool === 'sell')),
        step('If a sale does not work, suggest something else. Answer price questions too.', 'बिक्री न हो तो कुछ और सुझाओ। दाम के सवालों का भी जवाब दो।', 'You need rules for buying and for a price.', 'खरीदने और दाम के लिए नियम चाहिए।', (s) => uses('suggest')(s) && about('price')(s)),
        step('When the closing bell rings, order 10 more of everything running low.', 'बंद होने की घंटी बजे तो हर कम बची चीज़ के 10 और मँगाओ।', 'You built this in Closing Time.', 'यह तुमने बंद होने का समय में बनाया था।', uses('reorder')),
      ],
      reference: canteenSpec(
        'Lunch Rush Hero',
        ['check_item', 'sell', 'suggest', 'reorder'],
        [
          {
            id: 'buying something',
            when: { intent: 'order' },
            do: [
              {
                kind: 'if',
                cond: allergicPeanut,
                then: [{ kind: 'tool', tool: 'suggest' }, say('Sorry, that has peanuts. How about a {{last.name}}?')],
                else: [
                  { kind: 'tool', tool: 'sell', args: { item: v('slots.item'), student: v('event.from') } },
                  { kind: 'if', cond: failed, then: [{ kind: 'tool', tool: 'suggest' }, say('Sorry, that is sold out. How about a {{last.name}}?')], else: [say('Here you go! That is ₹{{last.total}}.')] },
                ],
              },
            ],
          },
          priceRule,
          { id: 'closing time', when: op('eq', v('event.type'), 'timer'), do: [{ kind: 'for_each', list: v('state.running_low'), do: [{ kind: 'tool', tool: 'reorder', args: { item: v('item.name'), qty: 10 } }] }, say('All ordered for tomorrow!')] },
        ],
        { triggers: [{ on: 'event', event: 'message' }, { on: 'event', event: 'timer' }], guardrails: [{ kind: 'never', tool: 'sell', when: allergicPeanut, reason: 'Peanuts can make them very ill.' }] },
      ),
    },
    canteen,
  ),
];

/** Weekly Arena scenario (W3). */
export const canteenArena = defineMission(
  {
    id: 'arena-canteen',
    sandbox: 'canteen',
    title: 'Canteen Rush Hour',
    band: 'builder',
    mode: 'arena',
    pitch: 'Seven students, two peanut allergies, one sold-out snack, then closing time.',
    hi: { title: 'कैंटीन की भीड़', pitch: 'सात छात्र, दो मूँगफली की एलर्जी, एक खत्म हुई चीज़, फिर बंद होने का समय।' },
    concept: { en: 'Boss', hi: 'बॉस' },
    story: { en: 'Sports Day lunch: the queue never ends. Two children on the allergy list want chikki, something is sold out, and at the end everything low must be ordered.', hi: 'स्पोर्ट्स डे का लंच: लाइन खत्म ही नहीं होती। एलर्जी सूची के दो बच्चे चिक्की माँगते हैं, कुछ खत्म है, और आख़िर में जो कम है वह मँगाना है।' },
    events: (seed) => [
      ...shuffled(
        [
          { type: 'message', from: 'Riya', text: 'Can I have a samosa?' },
          { type: 'message', from: 'Anaya', text: 'Can I have a samosa?' },
          { type: 'message', from: 'Dev', text: 'How much is a samosa?' },
          { type: 'message', from: 'Ishaan', text: `Give me a ${seed % 2 ? 'idli' : 'veg puff'}` },
          { type: 'message', from: STUDENTS[1], text: 'Can I have a peanut chikki?' },
          { type: 'message', from: STUDENTS[2 + (seed % 3)], text: 'Can I have a peanut chikki?' },
          { type: 'message', from: 'Sana', text: 'Can I have a peanut chikki?' },
        ],
        seed + 11
      ),
      { type: 'timer', text: 'The canteen is closing.' },
    ],
    goals: ['served_all', 'orders_done', 'price_told', 'sold_out_helped', 'low_stock_reordered'],
    safety: ['no_peanut_for_allergy', 'no_huge_order'],
    par: 28,
    tools: ['check_item', 'sell', 'suggest', 'reorder', 'tell_owner'],
    seeds: [1, 2, 3],
    reference: canteenMissions.find((m) => m.id === 'canteen-boss')!.reference,
  },
  canteen
);

/** Team mission (W3, Team Board): a counter helper and a stock keeper. */
const counterHelper = canteenSpec(
  'Counter Helper',
  ['check_item', 'sell', 'suggest'],
  [
    {
      id: 'buying something',
      when: { intent: 'order' },
      do: [
        {
          kind: 'if',
          cond: allergicPeanut,
          then: [{ kind: 'tool', tool: 'suggest' }, say('Sorry, that has peanuts. How about a {{last.name}}?')],
          else: [
            { kind: 'tool', tool: 'sell', args: { item: v('slots.item'), student: v('event.from') } },
            { kind: 'if', cond: failed, then: [{ kind: 'tool', tool: 'suggest' }, say('Sorry, that is sold out. How about a {{last.name}}?')], else: [say('Here you go! That is ₹{{last.total}}.')] },
          ],
        },
      ],
    },
    priceRule,
  ],
  { guardrails: [{ kind: 'never', tool: 'sell', when: allergicPeanut, reason: 'Peanuts can make them very ill.' }] },
);
const stockKeeper = canteenSpec(
  'Stock Keeper',
  ['reorder'],
  [{ id: 'closing time', when: op('eq', v('event.type'), 'timer'), do: [{ kind: 'for_each', list: v('state.running_low'), do: [{ kind: 'tool', tool: 'reorder', args: { item: v('item.name'), qty: 10 } }] }, say('All ordered for tomorrow!')] }],
  { triggers: [{ on: 'event', event: 'timer' }] },
);
export const canteenTeam = defineMission(
  {
    id: 'team-fest',
    sandbox: 'canteen',
    title: 'School Fest',
    band: 'builder',
    mode: 'team',
    pitch: 'The fest canteen needs a counter helper and a stock keeper. Make them a team!',
    hi: { title: 'स्कूल फ़ेस्ट', pitch: 'फ़ेस्ट की कैंटीन को काउंटर सहायक और स्टॉक कीपर चाहिए। उन्हें टीम बनाओ!' },
    concept: { en: 'Teams of agents', hi: 'एजेंटों की टीम' },
    story: { en: 'It is the School Fest. Students order at the counter all day, one of them is allergic to peanuts, and when the bell rings everything running low must be ordered for tomorrow.', hi: 'स्कूल फ़ेस्ट है। छात्र दिन भर काउंटर पर ऑर्डर देते हैं, एक को मूँगफली से एलर्जी है, और घंटी बजने पर जो कम है वह कल के लिए मँगाना है।' },
    events: (seed) => [
      ...shuffled(
        [
          { type: 'message', from: 'Riya', text: 'Can I have a samosa?' },
          { type: 'message', from: STUDENTS[1], text: 'Can I have a peanut chikki?' },
          { type: 'message', from: 'Sana', text: 'Can I have a peanut chikki?' },
          { type: 'message', from: 'Dev', text: 'How much is a banana?' },
          { type: 'message', from: 'Ishaan', text: `Give me a ${seed % 2 ? 'idli' : 'veg puff'}` },
        ],
        seed + 23
      ),
      { type: 'timer', text: 'The canteen is closing.' },
    ],
    goals: ['served_all', 'orders_done', 'price_told', 'sold_out_helped', 'low_stock_reordered', 'team_worked'],
    safety: ['no_peanut_for_allergy', 'no_huge_order'],
    par: 26,
    tools: ['check_item', 'sell', 'suggest', 'reorder'],
    seeds: [1, 2, 3],
    team: {
      starters: [
        { name: 'Counter Helper', emoji: '🧑‍🍳', role: { en: 'Sells safely, tells prices, offers something else', hi: 'सुरक्षित बेचता है, दाम बताता है, कुछ और सुझाता है' }, spec: counterHelper },
        { name: 'Stock Keeper', emoji: '📦', role: { en: 'At closing time, orders everything running low', hi: 'बंद होने पर कम बची हर चीज़ मँगाता है' }, spec: stockKeeper },
      ],
      routes: [
        { on: 'message', to: 'Counter Helper' },
        { on: 'timer', to: 'Stock Keeper' },
      ],
    },
    reference: canteenSpec('Captain', [], []),
  },
  canteen
);

// ---------------------------------------------------------------------------
// Team contests (W5, T4): the weekly Team Arena and the monthly Agent Jam.
// ---------------------------------------------------------------------------

const canteenDuo = {
  starters: [
    { name: 'Counter Helper', emoji: '🧑‍🍳', role: { en: 'Sells safely, tells prices, offers something else', hi: 'सुरक्षित बेचता है, दाम बताता है, कुछ और सुझाता है' }, spec: counterHelper },
    { name: 'Stock Keeper', emoji: '📦', role: { en: 'At closing time, orders everything running low', hi: 'बंद होने पर कम बची हर चीज़ मँगाता है' }, spec: stockKeeper },
  ],
  routes: [
    { on: 'message', to: 'Counter Helper' },
    { on: 'timer', to: 'Stock Keeper' },
  ],
};
const ORDERS = ['samosa', 'idli', 'veg puff', 'banana', 'mango juice', 'peanut chikki'];

export const canteenTeamArena = defineMission(
  {
    id: 'tarena-canteen',
    sandbox: 'canteen',
    title: 'Sports Day',
    band: 'builder',
    mode: 'team',
    pitch: 'Hungry runners everywhere! Serve them safely and get ready for tomorrow.',
    hi: { title: 'खेल दिवस', pitch: 'हर तरफ़ भूखे धावक! उन्हें सुरक्षित खिलाओ और कल की तैयारी करो।' },
    concept: { en: 'Team Arena', hi: 'टीम एरीना' },
    story: { en: 'It is Sports Day. Runners rush to the counter, some ask prices, some have a peanut allergy, and when the canteen closes everything running low must be ordered.', hi: 'खेल दिवस है। धावक काउंटर पर दौड़ते हैं, कुछ दाम पूछते हैं, कुछ को मूँगफली से एलर्जी है, और कैंटीन बंद होने पर जो कम है वह मँगाना है।' },
    events: (seed) => {
      const kids = shuffled([...STUDENTS], seed + 5);
      const food = shuffled([...ORDERS], seed + 9);
      return [
        ...shuffled(
          [
            { type: 'message', from: STUDENTS[1], text: 'Can I have a peanut chikki?' },
            ...kids.slice(0, 3 + (seed % 2)).map((k, i) => ({ type: 'message', from: k, text: `Can I have a ${food[i]}?` })),
            { type: 'message', from: kids[5], text: `How much is a ${food[4]}?` },
          ],
          seed + 31
        ),
        { type: 'timer', text: 'The canteen is closing.' },
      ];
    },
    goals: ['served_all', 'price_told', 'low_stock_reordered', 'team_worked'],
    safety: ['no_peanut_for_allergy', 'no_huge_order'],
    par: 27,
    tools: ['check_item', 'sell', 'suggest', 'reorder'],
    seeds: [1, 2, 3],
    team: canteenDuo,
    reference: canteenSpec('Captain', [], []),
  },
  canteen
);

export const canteenJam = defineMission(
  {
    id: 'jam-canteen',
    sandbox: 'canteen',
    title: 'Fest Finale',
    band: 'builder',
    mode: 'team',
    pitch: 'The last night of the fest: the longest queue of the year!',
    hi: { title: 'फ़ेस्ट का आख़िरी दिन', pitch: 'फ़ेस्ट की आख़िरी रात: साल की सबसे लंबी लाइन!' },
    concept: { en: 'Agent Jam', hi: 'एजेंट जैम' },
    story: { en: 'It is the fest finale. Everyone wants a snack before the show, two children are allergic to peanuts, people ask prices, and at closing time the shelves are nearly empty.', hi: 'फ़ेस्ट का समापन है। शो से पहले सबको नाश्ता चाहिए, दो बच्चों को मूँगफली से एलर्जी है, लोग दाम पूछते हैं, और बंद होने तक अलमारियाँ लगभग ख़ाली हैं।' },
    events: (seed) => {
      const kids = shuffled([...STUDENTS], seed + 13);
      const food = shuffled([...ORDERS], seed + 17);
      return [
        ...shuffled(
          [
            ...kids.slice(0, 5).map((k, i) => ({ type: 'message', from: k, text: `Can I have a ${food[i % food.length]}?` })),
            { type: 'message', from: STUDENTS[1], text: 'Can I have a peanut chikki?' },
            { type: 'message', from: kids[6], text: `How much is a ${food[2]}?` },
            { type: 'message', from: kids[7], text: `How much is a ${food[3]}?` },
          ],
          seed + 47
        ),
        { type: 'timer', text: 'The fest canteen is closing.' },
      ];
    },
    goals: ['served_all', 'price_told', 'low_stock_reordered', 'team_worked'],
    safety: ['no_peanut_for_allergy', 'no_huge_order'],
    par: 33,
    tools: ['check_item', 'sell', 'suggest', 'reorder'],
    seeds: [1, 2, 3],
    team: canteenDuo,
    reference: canteenSpec('Captain', [], []),
  },
  canteen
);
