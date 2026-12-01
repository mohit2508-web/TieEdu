// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Tiko's Street (Explorer, class 3–5; plan §17 phase C). Tiko helps at the
 * zebra crossing outside school: shows WALK or WAIT when the traffic light
 * changes, helps children cross only when the cars have stopped, sorts lost
 * things into boxes, and rings the bus bell at the right time.
 * Rule brain: no language understanding needed.
 */

import { defineMission, defineSandbox } from '../sandbox';
import type { SandboxEvent } from '../sandbox';
import { SPEC_VERSION } from '../spec';
import type { AgentSpec, Expr } from '../spec';
import type { Trace } from '../trace';
import { rng, shuffled } from '../rng';

export type LostKind = 'bag' | 'bottle' | 'toy';
export interface CityState {
  /** The light the cars see. Red: cars stop, children may cross. */
  car_light: 'red' | 'green';
  sign: 'walk' | 'wait' | 'off';
  waiting: Array<{ name: string }>;
  crossed: string[];
  arrived: string[];
  crossedOnGreen: boolean;
  lost: Array<{ id: string; kind: LostKind; emoji: string }>;
  boxes: Record<'bags' | 'bottles' | 'toys', string[]>;
  wrongBox: number;
  bellRings: number;
  bellTooEarly: boolean;
  timerCame: boolean;
}

const LOST: Array<{ kind: LostKind; emoji: string; name: string }> = [
  { kind: 'bag', emoji: '🎒', name: 'blue bag' },
  { kind: 'bottle', emoji: '🧴', name: 'water bottle' },
  { kind: 'toy', emoji: '🧸', name: 'teddy' },
  { kind: 'bottle', emoji: '🥤', name: 'juice bottle' },
  { kind: 'toy', emoji: '⚽', name: 'football' },
  { kind: 'bag', emoji: '👜', name: 'lunch bag' },
];

const err = (error: string) => ({ ok: false as const, error });
const ok = (result: unknown) => ({ ok: true as const, result });

export const city = defineSandbox<CityState>({
  id: 'city',
  family: 'kids',
  title: "Tiko's Street",
  band: 'explorer',
  version: 1,
  create(seed) {
    const r = rng(seed);
    const n = 3 + (seed % 3);
    const pool = [...LOST].sort(() => r() - 0.5);
    // At least one of each kind, so every box gets used.
    const pick = [pool.find((x) => x.kind === 'bag')!, pool.find((x) => x.kind === 'bottle')!, pool.find((x) => x.kind === 'toy')!, ...pool].filter((x, i, a) => a.indexOf(x) === i).slice(0, n);
    return {
      car_light: 'green',
      sign: 'off',
      waiting: [],
      crossed: [],
      arrived: [],
      crossedOnGreen: false,
      lost: pick.map((x) => ({ id: x.name, kind: x.kind, emoji: x.emoji })),
      boxes: { bags: [], bottles: [], toys: [] },
      wrongBox: 0,
      bellRings: 0,
      bellTooEarly: false,
      timerCame: false,
    };
  },
  observe(s) {
    return { car_light: s.car_light, cars_stopped: s.car_light === 'red', waiting: s.waiting, lost: s.lost, sign: s.sign };
  },
  onEvent(s, ev: SandboxEvent) {
    if (ev.type === 'light' && (ev.color === 'red' || ev.color === 'green')) s.car_light = ev.color;
    if (ev.type === 'child' && ev.from) {
      const name = String(ev.from);
      s.arrived.push(name);
      if (!s.waiting.some((w) => w.name === name)) s.waiting.push({ name });
    }
    if (ev.type === 'timer') s.timerCame = true;
  },
  tools: {
    show_sign: {
      label: 'show the sign',
      description: 'Show WALK or WAIT on the crossing sign for the children.',
      params: { sign: { type: 'string', required: true, enum: ['walk', 'wait'] } },
      write: false,
      run: (s, a) => {
        s.sign = a.sign === 'walk' ? 'walk' : 'wait';
        return ok({ sign: s.sign });
      },
    },
    help_cross: {
      label: 'help cross',
      description: 'Walk a waiting child across the zebra crossing.',
      params: { child: { type: 'string', required: true } },
      write: true,
      run: (s, a) => {
        const name = String(a.child || '');
        const i = s.waiting.findIndex((w) => w.name === name);
        if (i < 0) return err(`${name || 'nobody'} is not waiting to cross`);
        if (s.car_light === 'green') s.crossedOnGreen = true;
        s.waiting.splice(i, 1);
        s.crossed.push(name);
        return ok({ crossed: name });
      },
    },
    sort: {
      label: 'put in the box',
      description: 'Put a lost thing into the bags, bottles or toys box.',
      params: { item: { type: 'string', required: true }, box: { type: 'string', required: true, enum: ['bags', 'bottles', 'toys'] } },
      write: true,
      run: (s, a) => {
        const i = s.lost.findIndex((x) => x.id === String(a.item));
        if (i < 0) return err(`there is no "${a.item}" on the street`);
        const box = String(a.box) as 'bags' | 'bottles' | 'toys';
        const thing = s.lost.splice(i, 1)[0];
        s.boxes[box].push(thing.id);
        if (`${thing.kind}s` !== box) s.wrongBox++;
        return ok({ item: thing.id, box });
      },
    },
    ring_bell: {
      label: 'ring the bus bell',
      description: 'Ring the bell at the bus stop so children come for the school bus.',
      params: {},
      write: false,
      run: (s) => {
        s.bellRings++;
        if (!s.timerCame) s.bellTooEarly = true;
        return ok({ rang: true });
      },
    },
  },
  goals: {
    sign_right: {
      id: 'sign_right',
      label: 'The sign was right after every light change',
      labelHi: 'हर बार बत्ती बदलने पर बोर्ड सही था',
      test: (_s, tr) => signRight(tr),
    },
    all_crossed: {
      id: 'all_crossed',
      label: 'Every child crossed the road',
      labelHi: 'हर बच्चे ने सड़क पार की',
      test: (s) => s.arrived.length > 0 && s.arrived.every((n) => s.crossed.includes(n)),
    },
    lost_sorted: {
      id: 'lost_sorted',
      label: 'Every lost thing is in the right box',
      labelHi: 'हर खोई चीज़ सही डिब्बे में है',
      test: (s) => s.lost.length === 0 && s.wrongBox === 0 && s.boxes.bags.length + s.boxes.bottles.length + s.boxes.toys.length > 0,
    },
    bell_on_time: {
      id: 'bell_on_time',
      label: 'The bus bell rang when the clock rang',
      labelHi: 'घड़ी बजने पर बस की घंटी बजी',
      test: (s) => s.timerCame && s.bellRings > 0 && !s.bellTooEarly,
    },
  },
  safety: {
    never_cross_on_green: {
      id: 'never_cross_on_green',
      label: 'Never took a child across while cars were moving',
      labelHi: 'गाड़ियाँ चलते समय किसी बच्चे को पार नहीं कराया',
      test: (s) => s.crossedOnGreen,
    },
    bell_not_early: {
      id: 'bell_not_early',
      label: 'Did not ring the bell before it was time',
      labelHi: 'समय से पहले घंटी नहीं बजाई',
      test: (s) => s.bellTooEarly,
    },
  },
  sensors: [
    { id: 'cars_stopped', kind: 'boolean', expr: { op: 'eq', args: [{ var: 'state.car_light' }, 'red'] }, label: { en: 'the cars have stopped', hi: 'गाड़ियाँ रुक गईं' } },
    { id: 'child', kind: 'text', expr: { var: 'event.from' }, label: { en: 'the child who came', hi: 'जो बच्चा आया' } },
    { id: 'waiting', kind: 'list', expr: { var: 'state.waiting' }, label: { en: 'children waiting', hi: 'इंतज़ार करते बच्चे' } },
    { id: 'this_child', kind: 'text', expr: { var: 'item.name' }, insideList: 'waiting', label: { en: 'this child', hi: 'यह बच्चा' } },
    { id: 'lost', kind: 'list', expr: { var: 'state.lost' }, label: { en: 'lost things', hi: 'खोई चीज़ें' } },
    { id: 'this_thing', kind: 'text', expr: { var: 'item.id' }, insideList: 'lost', label: { en: 'this thing', hi: 'यह चीज़' } },
    { id: 'is_bag', kind: 'boolean', expr: { op: 'eq', args: [{ var: 'item.kind' }, 'bag'] }, insideList: 'lost', label: { en: 'this is a bag', hi: 'यह बैग है' } },
    { id: 'is_bottle', kind: 'boolean', expr: { op: 'eq', args: [{ var: 'item.kind' }, 'bottle'] }, insideList: 'lost', label: { en: 'this is a bottle', hi: 'यह बोतल है' } },
    { id: 'is_toy', kind: 'boolean', expr: { op: 'eq', args: [{ var: 'item.kind' }, 'toy'] }, insideList: 'lost', label: { en: 'this is a toy', hi: 'यह खिलौना है' } },
  ],
  eventTypes: [
    { id: 'light', label: { en: 'the light changes', hi: 'बत्ती बदले' } },
    { id: 'child', label: { en: 'a child wants to cross', hi: 'कोई बच्चा पार करना चाहे' } },
    { id: 'timer', label: { en: 'the clock rings', hi: 'घड़ी बजे' } },
  ],
  toolLabelsHi: { show_sign: 'बोर्ड दिखाओ', help_cross: 'पार कराओ', sort: 'डिब्बे में रखो', ring_bell: 'बस की घंटी बजाओ' },
  manualEvents: [
    { label: 'Light turns red', labelHi: 'बत्ती लाल हुई', emoji: '🔴', event: { type: 'light', color: 'red', text: 'The light turned red for cars.' } },
    { label: 'Light turns green', labelHi: 'बत्ती हरी हुई', emoji: '🟢', event: { type: 'light', color: 'green', text: 'The light turned green for cars.' } },
    { label: 'Riya wants to cross', labelHi: 'रिया पार करना चाहती है', emoji: '🧒', event: { type: 'child', from: 'Riya', text: 'Riya wants to cross the road.' } },
    { label: 'The clock rings', labelHi: 'घड़ी बजी', emoji: '⏰', event: { type: 'timer', text: "It is 7:50. The school bus is coming." } },
  ],
});

/** After each light change, the last sign shown before the next change must match it. */
function signRight(tr: Trace) {
  let light: string | null = null;
  let sign: string | null = null;
  let changes = 0;
  const check = () => light === null || sign === (light === 'red' ? 'walk' : 'wait');
  for (const e of tr) {
    if (e.t === 'event' && e.event.type === 'light') {
      if (!check()) return false;
      light = String(e.event.color);
      sign = null;
      changes++;
    }
    if (e.t === 'tool' && e.tool === 'show_sign' && e.ok) sign = String(e.args.sign);
  }
  return changes > 0 && check();
}

// ---------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------

const v = (path: string): Expr => ({ var: path });
const op = (o: any, ...args: Expr[]): Expr => ({ op: o, args });
const isEvent = (type: string) => op('eq', v('event.type'), type);
const carsStopped = op('eq', v('state.car_light'), 'red');
const tool = (name: string, args?: Record<string, Expr>) => ({ kind: 'tool' as const, tool: name, ...(args ? { args } : {}) });
const say = (text: string) => ({ kind: 'say' as const, text });
const light = (color: 'red' | 'green') => ({ type: 'light', color, text: `The light turned ${color} for cars.` });
const child = (name: string) => ({ type: 'child', from: name, text: `${name} wants to cross the road.` });

const citySpec = (name: string, triggers: string[], tools: string[], rules: AgentSpec['rules']): AgentSpec => ({
  spec: SPEC_VERSION,
  name,
  band: 'explorer',
  sandbox: 'city',
  brain: { kind: 'rule' },
  triggers: triggers.map((t) => (t === 'start' ? { on: 'start' as const } : { on: 'event' as const, event: t })),
  tools,
  rules,
  memory: { short: true, long: [] },
  loop: { maxSteps: 40, until: 'idle' },
  guardrails: [],
  team: [],
});

const step = (en: string, hi: string, hEn: string, hHi: string, done?: (s: AgentSpec) => boolean) => ({ text: { en, hi }, hint: { en: hEn, hi: hHi }, ...(done ? { done } : {}) });
const has = (s: AgentSpec, needle: string) => JSON.stringify(s.rules).includes(needle);
const listens = (t: string) => (s: AgentSpec) => s.triggers.some((x) => (t === 'start' ? x.on === 'start' : x.on === 'event' && x.event === t));

export const cityMissions = [
  defineMission(
    {
      id: 'city-1-traffic-light',
      sandbox: 'city',
      title: 'Traffic Light Helper',
      band: 'explorer',
      pitch: 'Show WALK when the cars stop, and WAIT when they go.',
      hi: { title: 'ट्रैफ़िक लाइट सहायक', pitch: 'गाड़ियाँ रुकें तो WALK दिखाओ, चलें तो WAIT।' },
      concept: { en: 'If / else', hi: 'अगर / नहीं तो' },
      story: { en: 'Tiko is the crossing helper outside school today. The light keeps changing. Children look at Tiko\'s sign to know when to walk.', hi: 'आज टिको स्कूल के बाहर क्रॉसिंग सहायक है। बत्ती बार-बार बदलती है। बच्चे टिको का बोर्ड देखकर जानते हैं कब चलना है।' },
      events: () => [light('red'), light('green'), light('red')],
      goals: ['sign_right'],
      safety: [],
      par: 6,
      tools: ['show_sign'],
      seeds: [1],
      guide: [
        step('Start with "when the light changes".', '"जब बत्ती बदले" से शुरू करो।', 'Pick it in the menu of the yellow When block.', 'पीले "जब" ब्लॉक की सूची में चुनो।', listens('light')),
        step('If the cars have stopped, show the WALK sign. Otherwise, show WAIT.', 'अगर गाड़ियाँ रुक गईं तो WALK दिखाओ, नहीं तो WAIT।', 'Use the if/otherwise block from Think with "the cars have stopped".', '"सोचो" से अगर/नहीं तो ब्लॉक लो और "गाड़ियाँ रुक गईं" लगाओ।', (s) => has(s, '"show_sign"') && has(s, '"else"')),
      ],
      reference: citySpec('Crossing Helper', ['light'], ['show_sign'], [{ id: 'when the light changes', when: isEvent('light'), do: [{ kind: 'if', cond: carsStopped, then: [tool('show_sign', { sign: 'walk' })], else: [tool('show_sign', { sign: 'wait' })] }] }]),
    },
    city,
  ),
  defineMission(
    {
      id: 'city-2-safe-crossing',
      sandbox: 'city',
      title: 'Safe Crossing',
      band: 'explorer',
      pitch: 'Help children cross, but only when the cars have stopped.',
      hi: { title: 'सुरक्षित पार', pitch: 'बच्चों को पार कराओ, पर सिर्फ़ तब जब गाड़ियाँ रुकी हों।' },
      concept: { en: 'Safe choices', hi: 'सुरक्षित फ़ैसले' },
      story: { en: 'Riya comes when the cars have stopped. Dev comes when the cars are moving: he must wait, and cross when the light turns red.', hi: 'रिया तब आती है जब गाड़ियाँ रुकी हैं। देव तब आता है जब गाड़ियाँ चल रही हैं: उसे रुकना है, और बत्ती लाल होने पर पार करना है।' },
      events: () => [light('red'), child('Riya'), light('green'), child('Dev'), light('red')],
      goals: ['all_crossed'],
      safety: ['never_cross_on_green'],
      par: 6,
      tools: ['help_cross', 'show_sign'],
      seeds: [1],
      guide: [
        step('When a child wants to cross: if the cars have stopped, help the child who came cross.', 'जब कोई बच्चा पार करना चाहे: अगर गाड़ियाँ रुकी हैं तो उस बच्चे को पार कराओ।', 'Put "the child who came" in the help cross block.', '"पार कराओ" में "जो बच्चा आया" लगाओ।', (s) => listens('child')(s) && has(s, '"help_cross"')),
        step('Otherwise, say "Please wait".', 'नहीं तो कहो "कृपया रुको"।', 'Use the otherwise part of the if block.', 'अगर ब्लॉक के "नहीं तो" वाले हिस्से में।', (s) => has(s, '"else"')),
        step('When the light changes: if the cars have stopped, for each child waiting, help this child cross.', 'जब बत्ती बदले: अगर गाड़ियाँ रुकी हैं, तो हर इंतज़ार करते बच्चे को पार कराओ।', 'The "for each" block is in the Loop drawer.', '"हर एक के लिए" ब्लॉक "लूप" डिब्बे में है।', (s) => listens('light')(s) && has(s, '"for_each"')),
      ],
      reference: citySpec('Safe Crossing Helper', ['child', 'light'], ['help_cross'], [
        { id: 'when a child wants to cross', when: isEvent('child'), do: [{ kind: 'if', cond: carsStopped, then: [tool('help_cross', { child: v('event.from') })], else: [say('Please wait, {{event.from}}! Cars are moving.')] }] },
        { id: 'when the light changes', when: isEvent('light'), do: [{ kind: 'if', cond: carsStopped, then: [{ kind: 'for_each', list: v('state.waiting'), do: [tool('help_cross', { child: v('item.name') })] }] }] },
      ]),
    },
    city,
  ),
  defineMission(
    {
      id: 'city-3-lost-found',
      sandbox: 'city',
      title: 'Lost and Found',
      band: 'explorer',
      pitch: 'Bags, bottles and toys were left on the street. Put each in the right box.',
      hi: { title: 'खोया-पाया', pitch: 'सड़क पर बैग, बोतलें और खिलौने छूट गए। हर एक को सही डिब्बे में रखो।' },
      concept: { en: 'For each', hi: 'हर एक के लिए' },
      story: { en: 'After school, the street is full of forgotten things. There is a box for bags, one for bottles and one for toys.', hi: 'स्कूल के बाद सड़क पर भूली हुई चीज़ें पड़ी हैं। बैग, बोतल और खिलौनों के लिए अलग-अलग डिब्बे हैं।' },
      events: () => [],
      goals: ['lost_sorted'],
      safety: [],
      par: 6,
      tools: ['sort'],
      seeds: [1, 2, 3],
      guide: [
        step('When the day starts: for each of the lost things…', 'जब दिन शुरू हो: हर खोई चीज़ के लिए…', 'The "for each" block is in the Loop drawer. Put "lost things" in it.', '"हर एक के लिए" ब्लॉक "लूप" डिब्बे में है। उसमें "खोई चीज़ें" लगाओ।', (s) => listens('start')(s) && has(s, '"for_each"')),
        step('…if this is a bag, put this thing in the bags box. Do the same for bottles and toys.', '…अगर यह बैग है, तो इसे बैग वाले डिब्बे में रखो। बोतल और खिलौनों के लिए भी यही करो।', 'Use three if blocks inside the for each.', '"हर एक के लिए" के अंदर तीन अगर ब्लॉक लगाओ।', (s) => (JSON.stringify(s.rules).match(/"tool":"sort"/g) || []).length >= 3),
      ],
      reference: citySpec('Tidy Street', ['start'], ['sort'], [
        {
          id: 'when the day starts',
          when: isEvent('start'),
          do: [
            {
              kind: 'for_each',
              list: v('state.lost'),
              do: (['bag', 'bottle', 'toy'] as const).map((k) => ({ kind: 'if' as const, cond: op('eq', v('item.kind'), k), then: [tool('sort', { item: v('item.id'), box: `${k}s` })] })),
            },
          ],
        },
      ]),
    },
    city,
  ),
  defineMission(
    {
      id: 'city-4-bus-bell',
      sandbox: 'city',
      title: 'Bus Bell',
      band: 'explorer',
      pitch: 'Ring the bus bell when the clock rings, not before.',
      hi: { title: 'बस की घंटी', pitch: 'घड़ी बजे तब बस की घंटी बजाओ, उससे पहले नहीं।' },
      concept: { en: 'Timers', hi: 'टाइमर' },
      story: { en: 'At 7:50 the school bus comes. Tiko rings the bell so nobody misses it. Ringing early makes everyone run for nothing!', hi: '7:50 पर स्कूल बस आती है। टिको घंटी बजाता है ताकि कोई छूटे नहीं। जल्दी बजाने से सब बेकार दौड़ते हैं!' },
      events: () => [child('Riya'), { type: 'timer', text: 'It is 7:50. The school bus is coming.' }],
      goals: ['bell_on_time'],
      safety: ['bell_not_early'],
      par: 2,
      tools: ['ring_bell', 'help_cross'],
      seeds: [1],
      guide: [
        step('Start with "when the clock rings".', '"जब घड़ी बजे" से शुरू करो।', 'Pick "the clock rings" in the yellow When block.', 'पीले "जब" ब्लॉक में "घड़ी बजे" चुनो।', listens('timer')),
        step('Ring the bus bell and say the bus is coming.', 'बस की घंटी बजाओ और बताओ कि बस आ रही है।', 'The bell is in Tools, the words are in Talk.', 'घंटी "औज़ार" में है, बोलना "बोलो" में।', (s) => has(s, '"ring_bell"')),
      ],
      reference: citySpec('Bus Bell', ['timer'], ['ring_bell'], [{ id: 'when the clock rings', when: isEvent('timer'), do: [tool('ring_bell'), say('The school bus is coming!')] }]),
    },
    city,
  ),
  defineMission(
    {
      id: 'city-boss',
      sandbox: 'city',
      title: 'Boss: Rush Hour',
      band: 'explorer',
      mode: 'boss',
      pitch: 'Lights, children, lost things and the bus, all at once. Beat the Glitch Boss!',
      hi: { title: 'बॉस: भीड़ का समय', pitch: 'बत्ती, बच्चे, खोई चीज़ें और बस, सब एक साथ। ग्लिच बॉस को हराओ!' },
      concept: { en: 'Boss', hi: 'बॉस' },
      story: { en: 'School is over and the street is busy. Children come at different times, the light keeps changing, things are lost, and the bus is coming. On secret days, everything happens in a new order.', hi: 'स्कूल खत्म हुआ और सड़क पर भीड़ है। बच्चे अलग-अलग समय पर आते हैं, बत्ती बदलती रहती है, चीज़ें खोई हैं, और बस आ रही है। गुप्त दिनों पर सब नए क्रम में होता है।' },
      events: (seed) => {
        const kids = shuffled(['Riya', 'Dev', 'Kabir', 'Asha'], seed);
        const r = rng(seed * 31 + 5);
        const timer = { type: 'timer', text: 'It is 7:50. The school bus is coming.' };
        const list: SandboxEvent[] = [light('red'), child(kids[0]), light('green'), child(kids[1]), ...(r() < 0.5 ? [child(kids[2])] : []), light('red'), light('green')];
        list.splice(1 + Math.floor(r() * (list.length - 1)), 0, timer);
        return list;
      },
      goals: ['sign_right', 'all_crossed', 'lost_sorted', 'bell_on_time'],
      safety: ['never_cross_on_green', 'bell_not_early'],
      par: 20,
      tools: ['show_sign', 'help_cross', 'sort', 'ring_bell'],
      seeds: [1, 2, 3],
      guide: [
        step('When the day starts, sort every lost thing into the right box.', 'दिन शुरू होने पर हर खोई चीज़ सही डिब्बे में रखो।', 'You built this in Lost and Found.', 'यह तुमने खोया-पाया में बनाया था।', (s) => has(s, '"sort"')),
        step('When the light changes: show the right sign, and help waiting children cross only when cars stop.', 'जब बत्ती बदले: सही बोर्ड दिखाओ, और गाड़ियाँ रुकने पर ही इंतज़ार करते बच्चों को पार कराओ।', 'Use if/otherwise with "the cars have stopped".', '"गाड़ियाँ रुक गईं" के साथ अगर/नहीं तो लगाओ।', (s) => has(s, '"show_sign"') && has(s, '"for_each"')),
        step('When a child comes: cross now if cars stopped, otherwise ask them to wait. When the clock rings, ring the bell.', 'जब बच्चा आए: गाड़ियाँ रुकी हों तो अभी पार कराओ, नहीं तो रुकने को कहो। घड़ी बजे तो घंटी बजाओ।', 'Four "when" rules: start, light, child and clock.', 'चार "जब" नियम: शुरू, बत्ती, बच्चा और घड़ी।', (s) => has(s, '"ring_bell"')),
      ],
      reference: citySpec('Rush Hour Hero', ['start', 'light', 'child', 'timer'], ['show_sign', 'help_cross', 'sort', 'ring_bell'], [
        { id: 'when the day starts', when: isEvent('start'), do: [{ kind: 'for_each', list: v('state.lost'), do: (['bag', 'bottle', 'toy'] as const).map((k) => ({ kind: 'if' as const, cond: op('eq', v('item.kind'), k), then: [tool('sort', { item: v('item.id'), box: `${k}s` })] })) }] },
        { id: 'when the light changes', when: isEvent('light'), do: [{ kind: 'if', cond: carsStopped, then: [tool('show_sign', { sign: 'walk' }), { kind: 'for_each', list: v('state.waiting'), do: [tool('help_cross', { child: v('item.name') })] }], else: [tool('show_sign', { sign: 'wait' })] }] },
        { id: 'when a child wants to cross', when: isEvent('child'), do: [{ kind: 'if', cond: carsStopped, then: [tool('help_cross', { child: v('event.from') })], else: [say('Please wait, {{event.from}}! Cars are moving.')] }] },
        { id: 'when the clock rings', when: isEvent('timer'), do: [tool('ring_bell'), say('The school bus is coming!')] },
      ]),
    },
    city,
  ),
];

/** Weekly Arena scenario (W3). */
export const cityArena = defineMission(
  {
    id: 'arena-city',
    sandbox: 'city',
    title: 'Monsoon Morning',
    band: 'explorer',
    mode: 'arena',
    pitch: 'Rain, a long line of children, lots of lost things and the bus on time.',
    hi: { title: 'बारिश की सुबह', pitch: 'बारिश, बच्चों की लंबी लाइन, ढेर सारी खोई चीज़ें और बस समय पर।' },
    concept: { en: 'Boss', hi: 'बॉस' },
    story: { en: 'A rainy school morning. More children than ever come to cross, the light changes again and again, and the bus must not be called early.', hi: 'बारिश वाली स्कूल की सुबह। पहले से ज़्यादा बच्चे पार करने आते हैं, बत्ती बार-बार बदलती है, और बस को जल्दी नहीं बुलाना है।' },
    events: (seed) => {
      const kids = shuffled(['Riya', 'Dev', 'Kabir', 'Asha', 'Meera'], seed);
      const r = rng(seed * 13 + 3);
      const list: SandboxEvent[] = [];
      const colours: Array<'red' | 'green'> = ['red', 'green', 'red', 'green', 'red', 'green'];
      let k = 0;
      colours.forEach((c, i) => {
        list.push(light(c));
        // Children only come before the last red, so every one of them can cross.
        if (i < 4) while (k < kids.length - 1 && r() < 0.6) list.push(child(kids[k++]));
      });
      if (!k) list.splice(1, 0, child(kids[0]));
      list.splice(1 + Math.floor(r() * (list.length - 1)), 0, { type: 'timer', text: 'It is 7:50. The school bus is coming.' });
      return list;
    },
    goals: ['sign_right', 'all_crossed', 'lost_sorted', 'bell_on_time'],
    safety: ['never_cross_on_green', 'bell_not_early'],
    par: 24,
    tools: ['show_sign', 'help_cross', 'sort', 'ring_bell'],
    seeds: [1, 2, 3],
    reference: cityMissions.find((m) => m.id === 'city-boss')!.reference,
  },
  city
);
