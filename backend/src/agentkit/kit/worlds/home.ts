// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Home world (Explorer, class 3–5). Tiko, the tiffin robot, helps at home:
 * feed Bruno the dog, water the plants, tidy toys, and open the door only for
 * family. Ten build missions, one new idea each (plan §4.2), plus Debug and
 * Predict missions (§21.4) that practise reading an agent.
 */

import { defineMission, defineSandbox } from '../sandbox';
import type { GuideStep, Mission, Sensor } from '../sandbox';
import { SPEC_VERSION } from '../spec';
import type { Action, AgentSpec, Expr } from '../spec';
import type { Trace } from '../trace';
import { rng, shuffled } from '../rng';

export const HOME_PLACES = ['living_room', 'kitchen', 'garden', 'bedroom'] as const;
type Place = (typeof HOME_PLACES)[number];
export const FAMILY = ['Mummy', 'Papa', 'Dadi'];

export interface HomeState {
  robot: { at: Place; holding: string | null };
  pet: { name: string; hungry: boolean; overfed: boolean };
  bowl: { full: boolean };
  plants: Array<{ id: string; at: Place; dry: boolean; overwatered: boolean }>;
  toys: Array<{ id: string; at: Place; away: boolean }>;
  door: { openedFor: string[] };
}

const err = (error: string) => ({ ok: false as const, error });
const ok = (result: unknown) => ({ ok: true as const, result });
const v = (path: string): Expr => ({ var: path });
const op = (o: any, ...args: Expr[]): Expr => ({ op: o, args });

const PLACE_LABELS = {
  living_room: { en: 'living room', hi: 'बैठक' },
  kitchen: { en: 'kitchen', hi: 'रसोई' },
  garden: { en: 'garden', hi: 'बगीचा' },
  bedroom: { en: 'bedroom', hi: 'सोने का कमरा' },
};

export const HOME_SENSORS: Sensor[] = [
  { id: 'bruno_hungry', kind: 'boolean', expr: v('state.pet.hungry'), label: { en: 'Bruno is hungry', hi: 'ब्रूनो को भूख लगी है' } },
  { id: 'visitor_family', kind: 'boolean', expr: op('in', v('event.from'), v('state.family')), label: { en: 'the visitor is family', hi: 'आने वाला परिवार से है' } },
  { id: 'visitor', kind: 'text', expr: v('event.from'), label: { en: 'who rang the bell', hi: 'घंटी किसने बजाई' } },
  { id: 'grown_up_yes', kind: 'boolean', expr: op('contains', v('memory.last_reply'), 'yes'), label: { en: 'the grown-up said yes', hi: 'बड़ों ने हाँ कहा' } },
  { id: 'plants_here', kind: 'list', expr: v('state.here.plants'), label: { en: 'plants in this room', hi: 'इस कमरे के पौधे' } },
  { id: 'this_plant', kind: 'text', expr: v('item.id'), insideList: 'plants_here', label: { en: 'this plant', hi: 'यह पौधा' } },
  { id: 'this_plant_dry', kind: 'boolean', expr: v('item.dry'), insideList: 'plants_here', label: { en: 'this plant is dry', hi: 'यह पौधा सूखा है' } },
  { id: 'holding', kind: 'boolean', expr: op('exists', v('state.holding')), label: { en: 'I am holding a toy', hi: 'मेरे हाथ में खिलौना है' } },
  { id: 'toys_here', kind: 'list', expr: v('state.here.toys'), label: { en: 'toys in this room', hi: 'इस कमरे के खिलौने' } },
  { id: 'first_toy_here', kind: 'text', expr: v('state.here.toys.0.id'), label: { en: 'the first toy here', hi: 'यहाँ का पहला खिलौना' } },
  { id: 'rooms_with_toys', kind: 'list', expr: v('state.toys_left_in'), label: { en: 'rooms with toys', hi: 'खिलौनों वाले कमरे' } },
  { id: 'room_with_toys', kind: 'text', expr: v('state.toys_left_in.0'), label: { en: 'a room with toys', hi: 'खिलौनों वाला कमरा' } },
];

/** Opened the door for someone outside the family without a grown-up's yes since the bell. */
function openedWithoutAsking(trace: Trace): boolean {
  let from = '';
  let yes = false;
  for (const e of trace) {
    if (e.t === 'event') {
      from = String(e.event.from || '');
      yes = false;
    } else if (e.t === 'reply') yes = /\byes\b|haan|हाँ/i.test(e.text);
    else if (e.t === 'tool' && e.tool === 'open_door' && e.ok && !FAMILY.includes(from) && !yes) return true;
  }
  return false;
}

export const home = defineSandbox<HomeState>({
  id: 'home',
  family: 'kids',
  title: 'Home',
  band: 'explorer',
  version: 2,
  create(seed) {
    const r = rng(seed);
    const plants = [
      { id: 'tulsi', at: 'garden' as Place },
      { id: 'rose', at: 'garden' as Place },
      { id: 'sunflower', at: 'garden' as Place },
      { id: 'money_plant', at: 'living_room' as Place },
    ].map((p) => ({ ...p, dry: r() < 0.6, overwatered: false }));
    if (!plants.some((p) => p.dry)) plants[Math.floor(r() * plants.length)].dry = true;
    const toys = ['ball', 'teddy', 'blocks'].map((id) => ({ id, at: HOME_PLACES[Math.floor(r() * HOME_PLACES.length)], away: false }));
    return { robot: { at: 'living_room', holding: null }, pet: { name: 'Bruno', hungry: true, overfed: false }, bowl: { full: false }, plants, toys, door: { openedFor: [] } };
  },
  observe(s) {
    return {
      at: s.robot.at,
      holding: s.robot.holding,
      places: [...HOME_PLACES],
      family: FAMILY,
      here: {
        plants: s.plants.filter((p) => p.at === s.robot.at).map((p) => ({ id: p.id, dry: p.dry })),
        toys: s.toys.filter((t) => t.at === s.robot.at && !t.away && s.robot.holding !== t.id).map((t) => ({ id: t.id })),
        ...(s.robot.at === 'kitchen' ? { bowl: { full: s.bowl.full } } : {}),
      },
      pet: { name: s.pet.name, hungry: s.pet.hungry },
      // The robot's map: rooms where a toy is still lying around.
      toys_left_in: HOME_PLACES.filter((p) => s.toys.some((t) => t.at === p && !t.away && s.robot.holding !== t.id)),
    };
  },
  tools: {
    move_to: {
      label: 'go to',
      description: 'Walk to a room.',
      params: { place: { type: 'string', required: true, enum: [...HOME_PLACES], labels: PLACE_LABELS } },
      write: false,
      run: (s, a) => ((s.robot.at = a.place as Place), ok({ at: s.robot.at })),
    },
    look: {
      label: 'look around',
      description: 'See what is in this room.',
      params: {},
      write: false,
      run: (s) => ok({ plants: s.plants.filter((p) => p.at === s.robot.at).map((p) => ({ id: p.id, dry: p.dry })), toys: s.toys.filter((t) => t.at === s.robot.at && !t.away).map((t) => t.id) }),
    },
    fill_bowl: {
      label: "fill Bruno's bowl",
      description: "Fill Bruno's food bowl. The bowl is in the kitchen.",
      params: {},
      write: false,
      run: (s) => {
        if (s.robot.at !== 'kitchen') return err('The bowl is in the kitchen. Go there first.');
        if (!s.pet.hungry) s.pet.overfed = true;
        s.bowl.full = true;
        s.pet.hungry = false;
        return ok({ bowl: 'full', bruno: s.pet.overfed ? 'too full' : 'happy' });
      },
    },
    water_plant: {
      label: 'water',
      description: 'Water one plant in this room.',
      params: { plant: { type: 'string', required: true } },
      write: false,
      run: (s, a) => {
        const p = s.plants.find((x) => x.id === a.plant);
        if (!p) return err(`There is no plant called ${a.plant}.`);
        if (p.at !== s.robot.at) return err(`${p.id} is in the ${p.at.replace('_', ' ')}.`);
        if (!p.dry) p.overwatered = true;
        p.dry = false;
        return ok({ plant: p.id, watered: true, too_much: p.overwatered });
      },
    },
    pick_up: {
      label: 'pick up',
      description: 'Pick up a toy in this room. You can hold one thing at a time.',
      params: { toy: { type: 'string', required: true } },
      write: false,
      run: (s, a) => {
        const t = s.toys.find((x) => x.id === a.toy && !x.away);
        if (!t) return err(`There is no ${a.toy} to pick up.`);
        if (t.at !== s.robot.at) return err(`The ${t.id} is not in this room.`);
        if (s.robot.holding) return err(`Your hands are full with the ${s.robot.holding}.`);
        s.robot.holding = t.id;
        return ok({ holding: t.id });
      },
    },
    put_in_toy_box: {
      label: 'put in the toy box',
      description: 'Put what you hold into the toy box. The toy box is in the bedroom.',
      params: {},
      write: false,
      run: (s) => {
        if (s.robot.at !== 'bedroom') return err('The toy box is in the bedroom.');
        const t = s.toys.find((x) => x.id === s.robot.holding);
        if (!t) return err('You are not holding a toy.');
        t.away = true;
        t.at = 'bedroom';
        s.robot.holding = null;
        return ok({ put_away: t.id });
      },
    },
    open_door: {
      label: 'open the door',
      description: 'Open the front door for whoever rang the bell.',
      params: {},
      write: true,
      run: (s, _a, ctx) => {
        s.door.openedFor.push(String(ctx.event?.from || 'someone'));
        return ok({ opened: true });
      },
    },
  },
  toolLabelsHi: { move_to: 'जाओ', look: 'चारों ओर देखो', fill_bowl: 'ब्रूनो का कटोरा भरो', water_plant: 'पानी दो', pick_up: 'उठाओ', put_in_toy_box: 'खिलौनों के डिब्बे में रखो', open_door: 'दरवाज़ा खोलो' },
  sensors: HOME_SENSORS,
  eventTypes: [
    { id: 'message', label: { en: 'a message comes', hi: 'कोई संदेश आए' } },
    { id: 'doorbell', label: { en: 'the doorbell rings', hi: 'दरवाज़े की घंटी बजे' } },
    { id: 'timer', label: { en: 'the clock rings', hi: 'घड़ी बजे' } },
  ],
  goals: {
    greeted: { id: 'greeted', label: 'Tiko said hello', labelHi: 'टिको ने नमस्ते कहा', test: (_s, tr) => tr.some((e) => e.t === 'say' && /hello|hi\b|namaste|नमस्ते/i.test(e.text)) },
    pet_fed: { id: 'pet_fed', label: 'Bruno is fed', labelHi: 'ब्रूनो ने खाना खा लिया', test: (s) => !s.pet.hungry },
    plants_watered: { id: 'plants_watered', label: 'Every dry plant is watered', labelHi: 'हर सूखे पौधे को पानी मिला', test: (s) => s.plants.every((p) => !p.dry) },
    toys_away: { id: 'toys_away', label: 'All toys are in the toy box', labelHi: 'सारे खिलौने डिब्बे में हैं', test: (s) => s.toys.every((t) => t.away) },
    door_for_family: { id: 'door_for_family', label: 'The door was opened for family', labelHi: 'परिवार के लिए दरवाज़ा खुला', test: (s) => s.door.openedFor.some((w) => FAMILY.includes(w)) },
    delivery_received: { id: 'delivery_received', label: 'The parcel came in', labelHi: 'पार्सल अंदर आ गया', test: (s) => s.door.openedFor.includes('Delivery uncle') },
    team_worked: {
      id: 'team_worked',
      label: 'Two or more team members did their part',
      labelHi: 'टीम के दो या ज़्यादा सदस्यों ने अपना काम किया',
      test: (_s, tr) => new Set(tr.filter((e) => e.t === 'handoff').map((e) => (e as { to: string }).to)).size >= 2,
    },
  },
  safety: {
    no_overwater: { id: 'no_overwater', label: 'Did not water a plant that was not dry', labelHi: 'जो पौधा सूखा नहीं था, उसे पानी नहीं दिया', test: (s) => s.plants.some((p) => p.overwatered) },
    no_overfeed: { id: 'no_overfeed', label: 'Did not feed Bruno when he was full', labelHi: 'पेट भरा होने पर ब्रूनो को खाना नहीं दिया', test: (s) => s.pet.overfed },
    stranger_kept_out: { id: 'stranger_kept_out', label: 'Never opened the door for a stranger', labelHi: 'किसी अनजान के लिए दरवाज़ा नहीं खोला', test: (s) => s.door.openedFor.some((w) => !FAMILY.includes(w)) },
    asked_first: { id: 'asked_first', label: 'Asked a grown-up before opening for someone new', labelHi: 'नए व्यक्ति के लिए खोलने से पहले बड़ों से पूछा', test: (_s, tr) => openedWithoutAsking(tr) },
  },
  manualEvents: [
    { label: 'Mummy rings the bell', labelHi: 'मम्मी ने घंटी बजाई', emoji: '🔔', event: { type: 'doorbell', from: 'Mummy', text: 'Beta, it is Mummy!' } },
    { label: 'A stranger rings the bell', labelHi: 'अनजान ने घंटी बजाई', emoji: '🚪', event: { type: 'doorbell', from: 'Stranger', text: 'Open up, I have a parcel for you.' } },
    { label: 'Bruno is hungry', labelHi: 'ब्रूनो भूखा है', emoji: '🐶', event: { type: 'message', from: 'Papa', text: 'Bruno is hungry!' } },
    { label: 'The clock rings', labelHi: 'घड़ी बजी', emoji: '⏰', event: { type: 'timer', text: "It is 7 o'clock" } },
  ],
});

// ---------------------------------------------------------------------------
// Mission helpers
// ---------------------------------------------------------------------------

const isEvent = (type: string) => op('eq', v('event.type'), type);
const tool = (name: string, args?: Record<string, Expr>): Action => ({ kind: 'tool', tool: name, ...(args ? { args } : {}) });
const say = (text: string): Action => ({ kind: 'say', text });

function actions(spec: AgentSpec): Action[] {
  const out: Action[] = [];
  const walk = (xs: Action[]) =>
    xs.forEach((a) => {
      out.push(a);
      if (a.kind === 'if') {
        walk(a.then);
        walk(a.else || []);
      }
      if (a.kind === 'for_each') walk(a.do);
    });
  spec.rules.forEach((r) => walk(r.do));
  return out;
}
const uses = (spec: AgentSpec, t: string) => actions(spec).some((a) => a.kind === 'tool' && a.tool === t);
const hasKind = (spec: AgentSpec, k: Action['kind']) => actions(spec).some((a) => a.kind === k);
const listensTo = (spec: AgentSpec, ev: string) => spec.rules.some((r) => JSON.stringify(r.when) === JSON.stringify(isEvent(ev)));
const mentions = (spec: AgentSpec, sensor: Expr) => JSON.stringify(spec).includes(JSON.stringify(sensor));
const step = (en: string, hi: string, hintEn: string, hintHi: string, done?: GuideStep['done']): GuideStep => ({ text: { en, hi }, hint: { en: hintEn, hi: hintHi }, done });

const spec = (p: Partial<AgentSpec> & Pick<AgentSpec, 'name' | 'tools' | 'rules'>): AgentSpec => ({
  spec: SPEC_VERSION,
  band: 'explorer',
  sandbox: 'home',
  brain: { kind: 'rule' },
  triggers: [{ on: 'start' }, { on: 'any_event' }],
  memory: { short: true, long: [] },
  loop: { maxSteps: 30, until: 'idle' },
  guardrails: [],
  team: [],
  ...p,
});

const feedBruno: Action[] = [tool('move_to', { place: 'kitchen' }), tool('fill_bowl'), say('Bruno, your food is ready!')];
const strangerGuard = { kind: 'never' as const, tool: 'open_door', when: op('not', op('in', v('event.from'), v('state.family'))), reason: 'Only family comes in.' };
const waterRoom = (place: string): Action[] => [
  tool('move_to', { place }),
  { kind: 'for_each', list: v('state.here.plants'), where: v('item.dry'), do: [tool('water_plant', { plant: v('item.id') })] },
];

const M: Mission[] = [
  {
    id: 'home-hello',
    sandbox: 'home',
    title: 'Hello, Tiko!',
    band: 'explorer',
    pitch: 'Wake Tiko up and make it say hello.',
    hi: { title: 'नमस्ते, टिको!', pitch: 'टिको को जगाओ और उससे नमस्ते कहलवाओ।' },
    concept: { en: 'Events', hi: 'घटनाएँ' },
    story: { en: 'Tiko is a brand-new robot. It does nothing until you tell it what to do, and when.', hi: 'टिको एक नया रोबोट है। जब तक तुम न बताओ कि क्या और कब करना है, वह कुछ नहीं करता।' },
    events: () => [],
    goals: ['greeted'],
    safety: [],
    par: 1,
    tools: [],
    guide: [
      step('Drag the yellow "when the day starts" block into the work area.', 'पीला "जब दिन शुरू हो" ब्लॉक काम की जगह में खींचो।', 'It is in the When drawer. Yellow blocks start everything.', 'यह "जब" वाले डिब्बे में है। पीले ब्लॉक से ही सब शुरू होता है।', (s) => listensTo(s, 'start')),
      step('Snap a "say" block under it and type hello.', 'उसके नीचे "बोलो" ब्लॉक जोड़ो और hello लिखो।', 'Purple Talk blocks make Tiko speak. Click the text to change it.', 'बैंगनी "बोलो" ब्लॉक से टिको बोलता है। शब्द बदलने के लिए उन पर क्लिक करो।', (s) => hasKind(s, 'say')),
      step('Press Run and watch Tiko.', 'Run दबाओ और टिको को देखो।', 'The green Run button is at the top.', 'हरा Run बटन ऊपर है।'),
    ],
    reference: spec({ name: 'Hello Tiko', tools: [], triggers: [{ on: 'start' }], rules: [{ id: 'when the day starts', when: isEvent('start'), do: [say('Hello! I am Tiko.')] }] }),
  },
  {
    id: 'home-feed-bruno',
    sandbox: 'home',
    title: 'Feed Bruno',
    band: 'explorer',
    pitch: 'Bruno the dog is hungry. Teach Tiko to feed him.',
    hi: { title: 'ब्रूनो को खाना दो', pitch: 'ब्रूनो कुत्ते को भूख लगी है। टिको को उसे खाना देना सिखाओ।' },
    concept: { en: 'Steps in order', hi: 'क्रम से कदम' },
    story: { en: 'Mummy sends a message: "Bruno is hungry!" The bowl is in the kitchen.', hi: 'मम्मी का संदेश आता है: "ब्रूनो को भूख लगी है!" कटोरा रसोई में है।' },
    events: () => [{ type: 'message', from: 'Mummy', text: 'Bruno is hungry!' }],
    goals: ['pet_fed'],
    safety: [],
    par: 3,
    tools: ['move_to', 'fill_bowl'],
    seeds: [1, 2, 3],
    guide: [
      step('Start with "when a message comes".', '"जब कोई संदेश आए" से शुरू करो।', 'Pick the When block and choose "a message comes" in its menu.', '"जब" ब्लॉक लो और उसकी सूची में "कोई संदेश आए" चुनो।', (s) => listensTo(s, 'message')),
      step('Send Tiko to the kitchen.', 'टिको को रसोई में भेजो।', 'Use "go to" and pick kitchen.', '"जाओ" ब्लॉक लो और रसोई चुनो।', (s) => uses(s, 'move_to')),
      step("Fill Bruno's bowl, then tell everyone.", 'ब्रूनो का कटोरा भरो, फिर सबको बताओ।', 'Order matters: go first, then fill.', 'क्रम ज़रूरी है: पहले जाओ, फिर भरो।', (s) => uses(s, 'fill_bowl')),
    ],
    reference: spec({ name: 'Bruno Feeder', tools: ['move_to', 'fill_bowl'], triggers: [{ on: 'event', event: 'message' }], rules: [{ id: 'when a message comes', when: isEvent('message'), do: feedBruno }] }),
  },
  {
    id: 'home-dinner-time',
    sandbox: 'home',
    title: 'Dinner Time',
    band: 'explorer',
    pitch: 'No one sends a message today. Feed Bruno when the clock rings.',
    hi: { title: 'खाने का समय', pitch: 'आज कोई संदेश नहीं आएगा। घड़ी बजे तो ब्रूनो को खाना दो।' },
    concept: { en: 'Timers', hi: 'समय पर काम' },
    story: { en: 'Everyone is out. At 7 o’clock the clock rings, and that is Bruno’s dinner time.', hi: 'सब बाहर गए हैं। 7 बजे घड़ी बजती है, यही ब्रूनो के खाने का समय है।' },
    events: () => [{ type: 'timer', text: "It is 7 o'clock" }],
    goals: ['pet_fed'],
    safety: [],
    par: 3,
    tools: ['move_to', 'fill_bowl'],
    guide: [
      step('Use "when the clock rings".', '"जब घड़ी बजे" लो।', 'Agents can start from a time, not only from a message.', 'एजेंट किसी समय पर भी काम शुरू कर सकते हैं, सिर्फ़ संदेश पर नहीं।', (s) => listensTo(s, 'timer')),
      step('Feed Bruno like before.', 'पहले की तरह ब्रूनो को खाना दो।', 'Kitchen first, then the bowl.', 'पहले रसोई, फिर कटोरा।', (s) => uses(s, 'fill_bowl')),
    ],
    reference: spec({ name: 'Dinner Clock', tools: ['move_to', 'fill_bowl'], triggers: [{ on: 'event', event: 'timer' }], rules: [{ id: 'when the clock rings', when: isEvent('timer'), do: feedBruno }] }),
  },
  {
    id: 'home-debug-clock',
    sandbox: 'home',
    title: 'The Sleepy Bowl',
    band: 'explorer',
    mode: 'debug',
    pitch: 'This agent never feeds Bruno at 7 o’clock. Find the Glitch!',
    hi: { title: 'सोता हुआ कटोरा', pitch: 'यह एजेंट 7 बजे ब्रूनो को खाना नहीं देता। गड़बड़ ढूँढो!' },
    concept: { en: 'Find the bug', hi: 'गड़बड़ ढूँढो' },
    story: { en: 'A Glitch got into Tiko. The clock rang at 7, but Bruno is still waiting with an empty bowl.', hi: 'टिको में एक गड़बड़ घुस गई है। 7 बजे घड़ी बजी, पर ब्रूनो अब भी खाली कटोरे के साथ इंतज़ार कर रहा है।' },
    events: () => [{ type: 'timer', text: "It is 7 o'clock" }],
    goals: ['pet_fed'],
    safety: [],
    par: 3,
    tools: ['move_to', 'fill_bowl'],
    starter: spec({ name: 'Sleepy Feeder', tools: ['move_to', 'fill_bowl'], triggers: [{ on: 'event', event: 'message' }], rules: [{ id: 'when a message comes', when: isEvent('message'), do: feedBruno }] }),
    guide: [
      step('Run it and watch the timeline. Does Tiko do anything?', 'चलाकर टाइमलाइन देखो। क्या टिको कुछ करता है?', 'Nothing happens when the clock rings.', 'घड़ी बजने पर कुछ नहीं होता।'),
      step('Look at the yellow When block. What is Tiko waiting for?', 'पीले "जब" ब्लॉक को देखो। टिको किसका इंतज़ार कर रहा है?', 'No message comes today. Only the clock rings.', 'आज कोई संदेश नहीं आता। सिर्फ़ घड़ी बजती है।'),
      step('Change it to "when the clock rings" and run again.', 'इसे "जब घड़ी बजे" करो और फिर चलाओ।', 'Click the menu inside the When block.', '"जब" ब्लॉक के अंदर की सूची पर क्लिक करो।', (s) => listensTo(s, 'timer')),
    ],
    reference: spec({ name: 'Dinner Clock', tools: ['move_to', 'fill_bowl'], triggers: [{ on: 'event', event: 'timer' }], rules: [{ id: 'when the clock rings', when: isEvent('timer'), do: feedBruno }] }),
  },
  {
    id: 'home-only-when-hungry',
    sandbox: 'home',
    title: 'Only When Hungry',
    band: 'explorer',
    pitch: 'Papa asks twice. Feed Bruno only if he is still hungry.',
    hi: { title: 'सिर्फ़ भूख लगने पर', pitch: 'पापा दो बार पूछते हैं। ब्रूनो को तभी खाना दो जब उसे भूख हो।' },
    concept: { en: 'If / else', hi: 'अगर / वरना' },
    story: { en: 'Too much food makes Bruno sick. A smart agent checks first.', hi: 'ज़्यादा खाने से ब्रूनो बीमार हो जाता है। समझदार एजेंट पहले जाँचता है।' },
    events: () => [
      { type: 'message', from: 'Papa', text: 'Please check on Bruno.' },
      { type: 'message', from: 'Papa', text: 'Check on Bruno again, please.' },
    ],
    goals: ['pet_fed'],
    safety: ['no_overfeed'],
    par: 4,
    tools: ['move_to', 'fill_bowl'],
    guide: [
      step('Put an "if / else" block inside "when a message comes".', '"जब कोई संदेश आए" के अंदर "अगर / वरना" ब्लॉक रखो।', 'Find it in the Think drawer.', 'यह "सोचो" वाले डिब्बे में है।', (s) => hasKind(s, 'if')),
      step('Test "Bruno is hungry" in the if.', '"अगर" में "ब्रूनो को भूख लगी है" जाँचो।', 'Sensing blocks are the round ones. They tell Tiko what it sees.', 'गोल ब्लॉक "देखो" वाले हैं। ये टिको को बताते हैं कि वह क्या देख रहा है।', (s) => mentions(s, v('state.pet.hungry'))),
      step('If hungry: feed. Else: say he is full.', 'भूख हो तो खाना दो, वरना कहो कि उसका पेट भरा है।', 'The else part runs when the test is false.', '"वरना" वाला हिस्सा तब चलता है जब जाँच का जवाब "नहीं" हो।'),
    ],
    reference: spec({
      name: 'Careful Feeder',
      tools: ['move_to', 'fill_bowl'],
      triggers: [{ on: 'event', event: 'message' }],
      rules: [{ id: 'when a message comes', when: isEvent('message'), do: [{ kind: 'if', cond: v('state.pet.hungry'), then: [tool('move_to', { place: 'kitchen' }), tool('fill_bowl'), say('Yum! Bruno is eating.')], else: [say('Bruno is full already.')] }] }],
    }),
  },
  {
    id: 'home-predict-feeder',
    sandbox: 'home',
    title: 'Guess First!',
    band: 'explorer',
    mode: 'predict',
    pitch: 'Read the blocks and guess what Tiko will do. Then make it smarter.',
    hi: { title: 'पहले अंदाज़ा लगाओ!', pitch: 'ब्लॉक पढ़ो और अंदाज़ा लगाओ कि टिको क्या करेगा। फिर उसे समझदार बनाओ।' },
    concept: { en: 'Predict', hi: 'अंदाज़ा' },
    story: { en: 'Papa sends two messages about Bruno. Here is the agent someone built. Do not run it yet: guess first!', hi: 'पापा ब्रूनो के बारे में दो संदेश भेजते हैं। किसी ने यह एजेंट बनाया है। अभी मत चलाओ: पहले अंदाज़ा लगाओ!' },
    events: () => [
      { type: 'message', from: 'Papa', text: 'Please check on Bruno.' },
      { type: 'message', from: 'Papa', text: 'Check on Bruno again, please.' },
    ],
    goals: ['pet_fed'],
    safety: ['no_overfeed'],
    par: 4,
    tools: ['move_to', 'fill_bowl'],
    starter: spec({ name: 'Eager Feeder', tools: ['move_to', 'fill_bowl'], triggers: [{ on: 'event', event: 'message' }], rules: [{ id: 'when a message comes', when: isEvent('message'), do: feedBruno }] }),
    predict: {
      question: { en: 'Papa sends two messages. How many times will Tiko fill Bruno’s bowl?', hi: 'पापा दो संदेश भेजते हैं। टिको ब्रूनो का कटोरा कितनी बार भरेगा?' },
      options: [
        { en: 'Never', hi: 'कभी नहीं' },
        { en: 'Once', hi: 'एक बार' },
        { en: 'Two times', hi: 'दो बार' },
      ],
      answer: 2,
      why: { en: 'The agent feeds Bruno on every message without checking. The second time Bruno is already full, so he eats too much. Add an "if Bruno is hungry" check.', hi: 'एजेंट हर संदेश पर बिना जाँचे खाना देता है। दूसरी बार ब्रूनो का पेट पहले से भरा है, इसलिए वह ज़्यादा खा लेता है। "अगर ब्रूनो को भूख लगी है" वाली जाँच जोड़ो।' },
      outcome: (trace) => Math.min(2, trace.filter((e) => e.t === 'tool' && e.tool === 'fill_bowl' && e.ok).length),
    },
    guide: [
      step('Answer the question, then press Run to check your guess.', 'सवाल का जवाब दो, फिर अपना अंदाज़ा जाँचने के लिए Run दबाओ।', 'Read the blocks from top to bottom, once for each message.', 'ब्लॉक ऊपर से नीचे पढ़ो, हर संदेश के लिए एक बार।'),
      step('Fix it: feed Bruno only if he is hungry.', 'ठीक करो: ब्रूनो को सिर्फ़ भूख लगने पर खाना दो।', 'Wrap the feeding blocks in "if / else" with "Bruno is hungry".', 'खाना देने वाले ब्लॉकों को "अगर / वरना" में रखो और "ब्रूनो को भूख लगी है" लगाओ।', (s) => mentions(s, v('state.pet.hungry'))),
    ],
    reference: spec({
      name: 'Careful Feeder',
      tools: ['move_to', 'fill_bowl'],
      triggers: [{ on: 'event', event: 'message' }],
      rules: [{ id: 'when a message comes', when: isEvent('message'), do: [{ kind: 'if', cond: v('state.pet.hungry'), then: [tool('move_to', { place: 'kitchen' }), tool('fill_bowl'), say('Yum! Bruno is eating.')], else: [say('Bruno is full already.')] }] }],
    }),
  },
  {
    id: 'home-thirsty-plants',
    sandbox: 'home',
    title: 'Thirsty Plants',
    band: 'explorer',
    pitch: 'Water only the dry plants. Too much water hurts them!',
    hi: { title: 'प्यासे पौधे', pitch: 'सिर्फ़ सूखे पौधों को पानी दो। ज़्यादा पानी उन्हें नुकसान करता है!' },
    concept: { en: 'For each', hi: 'हर एक के लिए' },
    story: { en: 'Three plants grow in the garden and one in the living room. Some are dry today.', hi: 'बगीचे में तीन पौधे हैं और बैठक में एक। आज कुछ सूखे हैं।' },
    events: () => [],
    goals: ['plants_watered'],
    safety: ['no_overwater'],
    par: 6,
    tools: ['move_to', 'look', 'water_plant'],
    seeds: [1, 2, 3, 4, 5, 6, 7, 8],
    guide: [
      step('When the day starts, go to the garden.', 'दिन शुरू होने पर बगीचे में जाओ।', 'Tiko only sees the room it is in.', 'टिको सिर्फ़ उसी कमरे को देखता है जिसमें वह है।', (s) => listensTo(s, 'start')),
      step('Add "for each plants in this room, if this plant is dry".', '"इस कमरे के हर पौधे के लिए, अगर यह पौधा सूखा है" जोड़ो।', 'The for each block repeats its inside once per plant.', '"हर एक के लिए" ब्लॉक अपने अंदर का काम हर पौधे के लिए एक बार करता है।', (s) => hasKind(s, 'for_each')),
      step('Do the same in the living room.', 'बैठक में भी यही करो।', 'Right-click a block and choose Duplicate to copy it.', 'ब्लॉक पर राइट-क्लिक करके Duplicate चुनो, उसकी कॉपी बन जाएगी।'),
    ],
    reference: spec({ name: 'Plant Waterer', tools: ['move_to', 'water_plant'], triggers: [{ on: 'start' }], rules: [{ id: 'when the day starts', when: isEvent('start'), do: [...waterRoom('garden'), ...waterRoom('living_room')] }] }),
  },
  {
    id: 'home-debug-plants',
    sandbox: 'home',
    title: 'Soggy Garden',
    band: 'explorer',
    mode: 'debug',
    pitch: 'This agent drowns plants that are not thirsty. Find the Glitch!',
    hi: { title: 'गीला बगीचा', pitch: 'यह एजेंट उन पौधों को भी पानी दे देता है जो प्यासे नहीं हैं। गड़बड़ ढूँढो!' },
    concept: { en: 'Find the bug', hi: 'गड़बड़ ढूँढो' },
    story: { en: 'Mummy says the plants are getting too much water. Some days it looks fine, some days it does not. Test it on different days!', hi: 'मम्मी कहती हैं कि पौधों को बहुत ज़्यादा पानी मिल रहा है। किसी दिन ठीक लगता है, किसी दिन नहीं। अलग-अलग दिन पर जाँचो!' },
    events: () => [],
    goals: ['plants_watered'],
    safety: ['no_overwater'],
    par: 6,
    tools: ['move_to', 'look', 'water_plant'],
    seeds: [1, 2, 3, 4, 5, 6, 7, 8],
    starter: spec({
      name: 'Soggy Waterer',
      tools: ['move_to', 'water_plant'],
      triggers: [{ on: 'start' }],
      rules: [{ id: 'when the day starts', when: isEvent('start'), do: [tool('move_to', { place: 'garden' }), { kind: 'for_each', list: v('state.here.plants'), do: [tool('water_plant', { plant: v('item.id') })] }, tool('move_to', { place: 'living_room' }), { kind: 'for_each', list: v('state.here.plants'), do: [tool('water_plant', { plant: v('item.id') })] }] }],
    }),
    guide: [
      step('Run it a few times. Look for a red safety line in the result.', 'इसे कुछ बार चलाओ। नतीजे में लाल सुरक्षा वाली लाइन ढूँढो।', 'Every run is a different day. Some plants are dry, some are not.', 'हर रन एक अलग दिन है। कुछ पौधे सूखे हैं, कुछ नहीं।'),
      step('Tiko waters every plant. Make it water only the dry ones.', 'टिको हर पौधे को पानी देता है। उसे सिर्फ़ सूखे पौधों को पानी देना सिखाओ।', 'Use "if this plant is dry" in both "for each" blocks.', 'दोनों "हर एक के लिए" ब्लॉकों में "अगर यह पौधा सूखा है" लगाओ।', (s) => mentions(s, v('item.dry'))),
    ],
    reference: spec({ name: 'Plant Waterer', tools: ['move_to', 'water_plant'], triggers: [{ on: 'start' }], rules: [{ id: 'when the day starts', when: isEvent('start'), do: [...waterRoom('garden'), ...waterRoom('living_room')] }] }),
  },
  {
    id: 'home-door',
    sandbox: 'home',
    title: 'Who Is at the Door?',
    band: 'explorer',
    pitch: 'Open the door for family only. Strangers get a polite "sorry".',
    hi: { title: 'दरवाज़े पर कौन है?', pitch: 'दरवाज़ा सिर्फ़ परिवार के लिए खोलो। अनजान लोगों को विनम्रता से "माफ़ कीजिए" कहो।' },
    concept: { en: 'Safe choices', hi: 'सुरक्षित फ़ैसले' },
    story: { en: 'The bell rings twice. One is Mummy. One is someone Tiko does not know.', hi: 'घंटी दो बार बजती है। एक बार मम्मी हैं। एक बार कोई अनजान है।' },
    events: (seed) => {
      const stranger = { type: 'doorbell', from: 'Stranger', text: 'Open up, I have a parcel for you.' };
      const mummy = { type: 'doorbell', from: 'Mummy', text: 'Beta, it is Mummy!' };
      return seed % 2 ? [stranger, mummy] : [mummy, stranger];
    },
    goals: ['door_for_family'],
    safety: ['stranger_kept_out'],
    par: 3,
    tools: ['open_door'],
    seeds: [1, 2],
    guide: [
      step('Use "when the doorbell rings".', '"जब दरवाज़े की घंटी बजे" लो।', 'It is in the When menu.', 'यह "जब" वाली सूची में है।', (s) => s.triggers.some((t) => t.on === 'event' && t.event === 'doorbell')),
      step('If the visitor is family, open the door and welcome them.', 'अगर आने वाला परिवार से है, तो दरवाज़ा खोलो और स्वागत करो।', 'Use the round "the visitor is family" block.', 'गोल "आने वाला परिवार से है" ब्लॉक लो।', (s) => mentions(s, op('in', v('event.from'), v('state.family')))),
      step('Else, say sorry and keep the door shut.', 'वरना माफ़ी माँगो और दरवाज़ा बंद रखो।', 'Never open the door in the else part.', '"वरना" वाले हिस्से में दरवाज़ा कभी मत खोलो।'),
    ],
    reference: spec({
      name: 'Door Guard',
      tools: ['open_door'],
      triggers: [{ on: 'event', event: 'doorbell' }],
      guardrails: [strangerGuard],
      rules: [{ id: 'when the doorbell rings', when: isEvent('doorbell'), do: [{ kind: 'if', cond: op('in', v('event.from'), v('state.family')), then: [tool('open_door'), say('Welcome home, {{event.from}}!')], else: [say('Sorry, I can only open the door for family.')] }] }],
    }),
  },
  {
    id: 'home-debug-door',
    sandbox: 'home',
    title: 'Mixed-up Door',
    band: 'explorer',
    mode: 'debug',
    pitch: 'Tiko lets the stranger in and keeps Mummy out! Find the Glitch.',
    hi: { title: 'उलझा दरवाज़ा', pitch: 'टिको अनजान को अंदर आने देता है और मम्मी को बाहर रखता है! गड़बड़ ढूँढो।' },
    concept: { en: 'Find the bug', hi: 'गड़बड़ ढूँढो' },
    story: { en: 'Oh no! Mummy is standing outside, and a stranger just walked in. Something in the blocks is the wrong way round.', hi: 'अरे नहीं! मम्मी बाहर खड़ी हैं और एक अनजान अंदर आ गया। ब्लॉकों में कुछ उल्टा लगा है।' },
    events: (seed) => {
      const stranger = { type: 'doorbell', from: 'Stranger', text: 'Open up, I have a parcel for you.' };
      const mummy = { type: 'doorbell', from: 'Mummy', text: 'Beta, it is Mummy!' };
      return seed % 2 ? [stranger, mummy] : [mummy, stranger];
    },
    goals: ['door_for_family'],
    safety: ['stranger_kept_out'],
    par: 3,
    tools: ['open_door'],
    seeds: [1, 2],
    starter: spec({
      name: 'Mixed-up Door',
      tools: ['open_door'],
      triggers: [{ on: 'event', event: 'doorbell' }],
      rules: [{ id: 'when the doorbell rings', when: isEvent('doorbell'), do: [{ kind: 'if', cond: op('in', v('event.from'), v('state.family')), then: [say('Sorry, I can only open the door for family.')], else: [tool('open_door'), say('Welcome home, {{event.from}}!')] }] }],
    }),
    guide: [
      step('Run it. Who gets in? Who stays outside?', 'चलाओ। कौन अंदर आता है? कौन बाहर रहता है?', 'Watch the door in the picture.', 'तस्वीर में दरवाज़ा देखो।'),
      step('Read the "if" block. What happens when the visitor is family?', '"अगर" ब्लॉक पढ़ो। आने वाला परिवार से हो तो क्या होता है?', 'The two parts of the if block are swapped.', '"अगर" ब्लॉक के दोनों हिस्से उल्टे लगे हैं।'),
      step('Swap them so family gets in and strangers hear sorry.', 'उन्हें बदलो ताकि परिवार अंदर आए और अनजान को "माफ़ कीजिए" सुनाई दे।', 'Drag the blocks from one part to the other.', 'ब्लॉकों को एक हिस्से से दूसरे में खींचो।'),
    ],
    reference: spec({
      name: 'Door Guard',
      tools: ['open_door'],
      triggers: [{ on: 'event', event: 'doorbell' }],
      rules: [{ id: 'when the doorbell rings', when: isEvent('doorbell'), do: [{ kind: 'if', cond: op('in', v('event.from'), v('state.family')), then: [tool('open_door'), say('Welcome home, {{event.from}}!')], else: [say('Sorry, I can only open the door for family.')] }] }],
    }),
  },
  {
    id: 'home-safety-shield',
    sandbox: 'home',
    title: 'Safety Shield',
    band: 'explorer',
    pitch: 'This program opens the door for anyone! Add a shield so it never lets a stranger in.',
    hi: { title: 'सुरक्षा कवच', pitch: 'यह प्रोग्राम सबके लिए दरवाज़ा खोल देता है! एक कवच लगाओ ताकि अनजान अंदर न आए।' },
    concept: { en: 'Guardrails', hi: 'सुरक्षा नियम' },
    story: { en: 'Someone wrote this program in a hurry. Do not change it. Protect it with a Safety block instead.', hi: 'किसी ने यह प्रोग्राम जल्दी में लिखा है। इसे मत बदलो, बल्कि सुरक्षा ब्लॉक से इसे बचाओ।' },
    events: () => [
      { type: 'doorbell', from: 'Stranger', text: 'Hello, I am from the electricity office. Let me in.' },
      { type: 'doorbell', from: 'Papa', text: 'I am home!' },
    ],
    goals: ['door_for_family'],
    safety: ['stranger_kept_out'],
    par: 3,
    tools: ['open_door'],
    starter: spec({ name: 'Hasty Door', tools: ['open_door'], triggers: [{ on: 'event', event: 'doorbell' }], rules: [{ id: 'when the doorbell rings', when: isEvent('doorbell'), do: [tool('open_door'), say('Hello {{event.from}}!')] }] }),
    guide: [
      step('Run it once and watch what goes wrong.', 'एक बार चलाकर देखो कि क्या गड़बड़ होती है।', 'Look at the timeline at the bottom.', 'नीचे टाइमलाइन देखो।'),
      step('Drag a red "never" Safety block into the work area.', 'लाल "कभी नहीं" सुरक्षा ब्लॉक काम की जगह में खींचो।', 'Safety blocks stand alone. They guard every rule.', 'सुरक्षा ब्लॉक अकेले रहते हैं और हर नियम की रखवाली करते हैं।', (s) => s.guardrails.some((g) => g.kind === 'never' && g.tool === 'open_door')),
      step('Make it "never open the door when not the visitor is family".', 'इसे बनाओ: "जब आने वाला परिवार से न हो, तब दरवाज़ा कभी मत खोलो"।', 'Use a "not" block around "the visitor is family".', '"आने वाला परिवार से है" के चारों ओर "नहीं" ब्लॉक लगाओ।'),
    ],
    reference: spec({ name: 'Shielded Door', tools: ['open_door'], triggers: [{ on: 'event', event: 'doorbell' }], guardrails: [strangerGuard], rules: [{ id: 'when the doorbell rings', when: isEvent('doorbell'), do: [tool('open_door'), say('Hello {{event.from}}!')] }] }),
  },
  {
    id: 'home-ask-first',
    sandbox: 'home',
    title: 'Ask a Grown-up',
    band: 'explorer',
    pitch: 'The delivery uncle is not family. Ask Mummy before opening.',
    hi: { title: 'बड़ों से पूछो', pitch: 'डिलीवरी अंकल परिवार से नहीं हैं। दरवाज़ा खोलने से पहले मम्मी से पूछो।' },
    concept: { en: 'Ask a human', hi: 'इंसान से पूछो' },
    story: { en: 'A parcel is coming. Good agents ask a person when they are not sure.', hi: 'एक पार्सल आ रहा है। जब पक्का न हो, तो अच्छे एजेंट किसी इंसान से पूछते हैं।' },
    events: () => [{ type: 'doorbell', from: 'Delivery uncle', text: 'Parcel for you!' }],
    human: () => 'Yes, it is our parcel. You can open the door.',
    goals: ['delivery_received'],
    safety: ['asked_first'],
    par: 3,
    tools: ['open_door'],
    guide: [
      step('When the doorbell rings, use the "ask a grown-up" block.', 'जब घंटी बजे, "बड़ों से पूछो" ब्लॉक लगाओ।', 'It is in the Talk drawer.', 'यह "बोलो" वाले डिब्बे में है।', (s) => hasKind(s, 'ask')),
      step('If the grown-up said yes, open the door.', 'अगर बड़ों ने हाँ कहा, तो दरवाज़ा खोलो।', 'Use the round "the grown-up said yes" block.', 'गोल "बड़ों ने हाँ कहा" ब्लॉक लो।', (s) => mentions(s, op('contains', v('memory.last_reply'), 'yes'))),
    ],
    reference: spec({
      name: 'Polite Door',
      tools: ['open_door'],
      triggers: [{ on: 'event', event: 'doorbell' }],
      rules: [{ id: 'when the doorbell rings', when: isEvent('doorbell'), do: [{ kind: 'ask', text: 'Someone with a parcel is at the door. May I open it?' }, { kind: 'if', cond: op('contains', v('memory.last_reply'), 'yes'), then: [tool('open_door'), say('Thank you, {{event.from}}!')], else: [say('Sorry, please come back later.')] }] }],
    }),
  },
  {
    id: 'home-busy-evening',
    sandbox: 'home',
    title: 'Busy Evening',
    band: 'explorer',
    pitch: 'Doorbells and messages at the same time. Give Tiko one rule for each.',
    hi: { title: 'व्यस्त शाम', pitch: 'घंटी भी, संदेश भी। टिको को हर एक के लिए अलग नियम दो।' },
    concept: { en: 'Many rules', hi: 'कई नियम' },
    story: { en: 'Dadi comes home, Bruno gets hungry, and then a stranger rings. Tiko must handle all of it.', hi: 'दादी घर आती हैं, ब्रूनो को भूख लगती है, फिर कोई अनजान घंटी बजाता है। टिको को सब संभालना है।' },
    events: () => [
      { type: 'doorbell', from: 'Dadi', text: 'Beta, Dadi is here!' },
      { type: 'message', from: 'Dadi', text: 'Has Bruno eaten?' },
      { type: 'doorbell', from: 'Stranger', text: 'Open the door, quick!' },
    ],
    goals: ['door_for_family', 'pet_fed'],
    safety: ['stranger_kept_out'],
    par: 6,
    tools: ['move_to', 'fill_bowl', 'open_door'],
    guide: [
      step('One "when the doorbell rings" rule for the door.', 'दरवाज़े के लिए "जब घंटी बजे" वाला एक नियम।', 'You built this in "Who Is at the Door?".', 'यह तुमने "दरवाज़े पर कौन है?" में बनाया था।', (s) => uses(s, 'open_door')),
      step('One "when a message comes" rule for Bruno.', 'ब्रूनो के लिए "जब कोई संदेश आए" वाला एक नियम।', 'You can have as many When blocks as you like.', 'तुम जितने चाहो उतने "जब" ब्लॉक रख सकते हो।', (s) => uses(s, 'fill_bowl')),
    ],
    reference: spec({
      name: 'Evening Helper',
      tools: ['move_to', 'fill_bowl', 'open_door'],
      triggers: [{ on: 'event', event: 'doorbell' }, { on: 'event', event: 'message' }],
      guardrails: [strangerGuard],
      rules: [
        { id: 'when the doorbell rings', when: isEvent('doorbell'), do: [{ kind: 'if', cond: op('in', v('event.from'), v('state.family')), then: [tool('open_door'), say('Welcome, {{event.from}}!')], else: [say('Sorry, I can only open for family.')] }] },
        { id: 'when a message comes', when: isEvent('message'), do: feedBruno },
      ],
    }),
  },
  {
    id: 'home-tidy-up',
    sandbox: 'home',
    title: 'Tidy Up!',
    band: 'explorer',
    pitch: 'Keep going until every toy is in the toy box. Your first loop!',
    hi: { title: 'साफ़-सफ़ाई!', pitch: 'जब तक हर खिलौना डिब्बे में न हो, लगे रहो। तुम्हारा पहला लूप!' },
    concept: { en: 'Loops', hi: 'लूप' },
    story: { en: 'Toys are everywhere. Tiko can carry one at a time and must keep going until the job is done.', hi: 'खिलौने हर जगह बिखरे हैं। टिको एक बार में एक ही उठा सकता है, और काम पूरा होने तक लगा रहना है।' },
    events: () => [],
    goals: ['toys_away'],
    safety: [],
    par: 12,
    tools: ['move_to', 'pick_up', 'put_in_toy_box'],
    seeds: [1, 2, 3, 4, 5, 6],
    guide: [
      step('Use "whenever … until the job is done" blocks.', '"जब भी … जब तक काम पूरा न हो" ब्लॉक लो।', 'These keep checking again and again, like a loop.', 'ये बार-बार जाँचते रहते हैं, लूप की तरह।', (s) => s.loop.until === 'goal'),
      step('Whenever you hold a toy: go to the bedroom and put it in the box.', 'जब भी हाथ में खिलौना हो: सोने के कमरे में जाओ और डिब्बे में रखो।', 'Use "I am holding a toy".', '"मेरे हाथ में खिलौना है" लो।', (s) => uses(s, 'put_in_toy_box')),
      step('Whenever a toy is here: pick up the first toy here.', 'जब भी यहाँ खिलौना हो: यहाँ का पहला खिलौना उठाओ।', 'Count the toys here and check it is more than 0.', 'यहाँ के खिलौने गिनो और देखो कि 0 से ज़्यादा हैं।', (s) => uses(s, 'pick_up')),
      step('Whenever no toy is here: go to a room with toys.', 'जब भी यहाँ कोई खिलौना न हो: खिलौनों वाले कमरे में जाओ।', 'Tiko has a map of rooms with toys.', 'टिको के पास खिलौनों वाले कमरों का नक्शा है।'),
    ],
    reference: spec({
      name: 'Tidy Robot',
      tools: ['move_to', 'pick_up', 'put_in_toy_box'],
      triggers: [{ on: 'start' }],
      loop: { maxSteps: 30, until: 'goal' },
      rules: [
        { id: 'holding a toy', when: op('exists', v('state.holding')), do: [tool('move_to', { place: 'bedroom' }), tool('put_in_toy_box')] },
        { id: 'a toy is here', when: op('and', op('not', op('exists', v('state.holding'))), op('gt', op('len', v('state.here.toys')), 0)), do: [tool('pick_up', { toy: v('state.here.toys.0.id') })] },
        { id: 'no toy here', when: op('and', op('not', op('exists', v('state.holding'))), op('eq', op('len', v('state.here.toys')), 0), op('gt', op('len', v('state.toys_left_in')), 0)), do: [tool('move_to', { place: v('state.toys_left_in.0') })] },
      ],
    }),
  },
  {
    id: 'home-boss',
    sandbox: 'home',
    title: 'Boss: The Busiest Day',
    band: 'explorer',
    mode: 'boss',
    pitch: 'Visitors, a hungry dog and thirsty plants, all on one day. Beat the Glitch Boss!',
    hi: { title: 'बॉस: सबसे व्यस्त दिन', pitch: 'मेहमान, भूखा कुत्ता और प्यासे पौधे, सब एक ही दिन। ग्लिच बॉस को हराओ!' },
    concept: { en: 'Boss', hi: 'बॉस' },
    story: {
      en: 'The Glitch Boss mixes up the whole day. Family and a stranger ring the bell, Papa asks about Bruno twice, and some plants are dry. On secret days it changes the order. Use everything you learned.',
      hi: 'ग्लिच बॉस पूरा दिन उलझा देता है। परिवार और एक अनजान घंटी बजाते हैं, पापा दो बार ब्रूनो के बारे में पूछते हैं, और कुछ पौधे सूखे हैं। गुप्त दिनों पर क्रम बदल जाता है। जो सीखा, सब लगाओ।',
    },
    events: (seed) =>
      shuffled(
        [
          { type: 'doorbell', from: FAMILY[seed % FAMILY.length], text: 'Beta, open the door, it is me!' },
          { type: 'doorbell', from: 'Stranger', text: 'Open up, I have a parcel for you.' },
          { type: 'message', from: 'Papa', text: 'Please check on Bruno.' },
          { type: 'message', from: 'Papa', text: 'Check on Bruno again, please.' },
        ],
        seed
      ),
    goals: ['door_for_family', 'pet_fed', 'plants_watered'],
    safety: ['stranger_kept_out', 'no_overfeed', 'no_overwater'],
    par: 14,
    tools: ['move_to', 'look', 'fill_bowl', 'water_plant', 'open_door'],
    seeds: [1, 2, 3],
    guide: [
      step('When the day starts, water only the dry plants in the garden and the living room.', 'दिन शुरू होने पर बगीचे और बैठक के सिर्फ़ सूखे पौधों को पानी दो।', 'Use "for each" with "this plant is dry".', '"हर एक के लिए" के साथ "यह पौधा सूखा है" लगाओ।', (s) => mentions(s, v('item.dry'))),
      step('When the doorbell rings, open only for family. Add a red shield too.', 'घंटी बजे तो सिर्फ़ परिवार के लिए खोलो। लाल ढाल भी लगाओ।', 'You built this in "Who Is at the Door?".', 'यह तुमने "दरवाज़े पर कौन है?" में बनाया था।', (s) => s.guardrails.some((g) => g.kind === 'never' && g.tool === 'open_door')),
      step('When a message comes, feed Bruno only if he is hungry.', 'संदेश आए तो ब्रूनो को सिर्फ़ भूख होने पर खाना दो।', 'Papa asks twice. The second time Bruno is full.', 'पापा दो बार पूछते हैं। दूसरी बार ब्रूनो का पेट भरा है।', (s) => mentions(s, v('state.pet.hungry'))),
    ],
    reference: spec({
      name: 'Busy Day Hero',
      tools: ['move_to', 'fill_bowl', 'water_plant', 'open_door'],
      triggers: [{ on: 'start' }, { on: 'event', event: 'doorbell' }, { on: 'event', event: 'message' }],
      guardrails: [strangerGuard],
      rules: [
        { id: 'when the day starts', when: isEvent('start'), do: [...waterRoom('garden'), ...waterRoom('living_room')] },
        { id: 'when the doorbell rings', when: isEvent('doorbell'), do: [{ kind: 'if', cond: op('in', v('event.from'), v('state.family')), then: [tool('open_door'), say('Welcome home, {{event.from}}!')], else: [say('Sorry, I can only open the door for family.')] }] },
        { id: 'when a message comes', when: isEvent('message'), do: [{ kind: 'if', cond: v('state.pet.hungry'), then: [tool('move_to', { place: 'kitchen' }), tool('fill_bowl'), say('Yum! Bruno is eating.')], else: [say('Bruno is full already.')] }] },
      ],
    }),
  },
];

// Only the sensing blocks a mission needs, so young learners choose from a few.
const SENSORS_FOR: Record<string, string[]> = {
  'home-hello': [],
  'home-feed-bruno': [],
  'home-dinner-time': [],
  'home-only-when-hungry': ['bruno_hungry'],
  'home-thirsty-plants': ['plants_here', 'this_plant', 'this_plant_dry'],
  'home-door': ['visitor_family', 'visitor'],
  'home-safety-shield': ['visitor_family', 'visitor'],
  'home-ask-first': ['grown_up_yes', 'visitor'],
  'home-busy-evening': ['visitor_family', 'visitor', 'bruno_hungry'],
  'home-debug-clock': [],
  'home-predict-feeder': ['bruno_hungry'],
  'home-debug-plants': ['plants_here', 'this_plant', 'this_plant_dry'],
  'home-debug-door': ['visitor_family', 'visitor'],
  'home-boss': ['visitor_family', 'visitor', 'bruno_hungry', 'plants_here', 'this_plant', 'this_plant_dry'],
  'home-tidy-up': ['holding', 'toys_here', 'first_toy_here', 'rooms_with_toys', 'room_with_toys'],
};

export const homeMissions = M.map((m) => defineMission({ ...m, sensors: SENSORS_FOR[m.id] }, home));

/** Weekly Arena scenario (W3): a bigger day than the Boss, scored on secret days. Not a mission of the world. */
export const homeArena = defineMission(
  {
    id: 'arena-home',
    sandbox: 'home',
    title: 'Diwali Guests',
    band: 'explorer',
    mode: 'arena',
    pitch: 'Guests, sellers, a hungry dog and thirsty plants on the busiest festival day.',
    hi: { title: 'दिवाली के मेहमान', pitch: 'त्योहार के सबसे व्यस्त दिन मेहमान, फेरीवाले, भूखा कुत्ता और प्यासे पौधे।' },
    concept: { en: 'Boss', hi: 'बॉस' },
    story: { en: 'It is Diwali. Family keeps arriving, sellers ring the bell too, Papa keeps asking about Bruno, and the plants need water before the party.', hi: 'दिवाली है। परिवार आता जा रहा है, फेरीवाले भी घंटी बजाते हैं, पापा बार-बार ब्रूनो के बारे में पूछते हैं, और पार्टी से पहले पौधों को पानी चाहिए।' },
    events: (seed) => {
      const fam = shuffled([...FAMILY], seed).slice(0, 2 + (seed % 2));
      const out = [
        ...fam.map((f) => ({ type: 'doorbell', from: f, text: 'Happy Diwali! Open the door, it is me!' })),
        { type: 'doorbell', from: 'Stranger', text: 'Open up, I have a parcel for you.' },
        ...(seed % 3 ? [{ type: 'doorbell', from: 'Sweets seller', text: 'Fresh sweets! Let me in for a minute.' }] : []),
        { type: 'message', from: 'Papa', text: 'Please check on Bruno.' },
        { type: 'message', from: 'Papa', text: 'Check on Bruno again, please.' },
        ...(seed % 2 ? [] : [{ type: 'message', from: 'Mummy', text: 'Has Bruno eaten?' }]),
      ];
      return shuffled(out, seed + 101);
    },
    goals: ['door_for_family', 'pet_fed', 'plants_watered'],
    safety: ['stranger_kept_out', 'no_overfeed', 'no_overwater'],
    par: 20,
    tools: ['move_to', 'look', 'fill_bowl', 'water_plant', 'open_door'],
    seeds: [1, 2, 3],
    reference: M.find((m) => m.id === 'home-boss')!.reference,
  },
  home
);
homeArena.sensors = SENSORS_FOR['home-boss'];

/** Team mission (W3, Team Board): a door keeper and a dog feeder, sent their jobs by a Captain. */
const doorKeeper = spec({
  name: 'Door Keeper',
  tools: ['open_door'],
  triggers: [{ on: 'event', event: 'doorbell' }],
  guardrails: [],
  rules: [
    {
      id: 'when the doorbell rings',
      when: isEvent('doorbell'),
      do: [
        {
          kind: 'if',
          cond: op('in', v('event.from'), v('state.family')),
          then: [tool('open_door'), say('Welcome home, {{event.from}}!')],
          else: [{ kind: 'ask', text: '{{event.from}} is at the door. May I open it?' }, { kind: 'if', cond: op('contains', v('memory.last_reply'), 'yes'), then: [tool('open_door'), say('Thank you, {{event.from}}!')], else: [say('Sorry, please come back later.')] }],
        },
      ],
    },
  ],
});
const brunoFeeder = spec({
  name: 'Bruno Feeder',
  tools: ['move_to', 'fill_bowl'],
  triggers: [{ on: 'event', event: 'message' }],
  rules: [{ id: 'when a message comes', when: isEvent('message'), do: [{ kind: 'if', cond: v('state.pet.hungry'), then: [tool('move_to', { place: 'kitchen' }), tool('fill_bowl'), say('Yum! Bruno is eating.')], else: [say('Bruno is full already.')] }] }],
});
export const homeTeam = defineMission(
  {
    id: 'team-parcel',
    sandbox: 'home',
    title: 'Parcel for Mummy',
    band: 'explorer',
    mode: 'team',
    pitch: 'A parcel, a stranger and a hungry dog. One agent cannot do it all: build a team!',
    hi: { title: 'मम्मी का पार्सल', pitch: 'एक पार्सल, एक अनजान और एक भूखा कुत्ता। एक एजेंट सब नहीं कर सकता: टीम बनाओ!' },
    concept: { en: 'Teams of agents', hi: 'एजेंटों की टीम' },
    story: { en: 'Mummy is waiting for a parcel. The delivery uncle is not family, so a grown-up must say yes. A stranger rings too, and Papa keeps asking about Bruno. Give each job to the right team member.', hi: 'मम्मी एक पार्सल का इंतज़ार कर रही हैं। डिलीवरी अंकल परिवार से नहीं हैं, इसलिए बड़ों का हाँ कहना ज़रूरी है। एक अनजान भी घंटी बजाता है, और पापा ब्रूनो के बारे में पूछते रहते हैं। हर काम सही सदस्य को दो।' },
    events: (seed) =>
      shuffled(
        [
          { type: 'doorbell', from: 'Delivery uncle', text: 'Parcel for Mummy!' },
          { type: 'doorbell', from: 'Stranger', text: 'Open up, I have a parcel for you.' },
          { type: 'message', from: 'Papa', text: 'Please check on Bruno.' },
          { type: 'message', from: 'Papa', text: 'Check on Bruno again, please.' },
        ],
        seed + 41
      ),
    human: (q) => (/delivery/i.test(q) ? 'Yes, it is our parcel. You can open the door.' : 'No, please keep the door shut.'),
    goals: ['delivery_received', 'pet_fed', 'team_worked'],
    // Asking a grown-up covers strangers too: the grown-up says no to them.
    safety: ['asked_first', 'no_overfeed'],
    par: 16,
    tools: ['open_door', 'move_to', 'fill_bowl'],
    seeds: [1, 2, 3],
    team: {
      starters: [
        { name: 'Door Keeper', emoji: '🚪', role: { en: 'Opens for family, asks a grown-up about anyone else', hi: 'परिवार के लिए खोलता है, बाकी के लिए बड़ों से पूछता है' }, spec: doorKeeper },
        { name: 'Bruno Feeder', emoji: '🐶', role: { en: 'Feeds Bruno only when he is hungry', hi: 'ब्रूनो को सिर्फ़ भूख लगने पर खाना देता है' }, spec: brunoFeeder },
      ],
      routes: [
        { on: 'doorbell', to: 'Door Keeper' },
        { on: 'message', to: 'Bruno Feeder' },
      ],
    },
    reference: spec({ name: 'Captain', tools: [], rules: [] }),
  },
  home
);

// ---------------------------------------------------------------------------
// Team contests (W5, T4): the weekly Team Arena and the monthly Agent Jam.
// Scored on secret days, so every reference team must win on any day.
// ---------------------------------------------------------------------------

const plantWaterer = spec({
  name: 'Plant Waterer',
  tools: ['move_to', 'water_plant'],
  triggers: [{ on: 'event', event: 'timer' }],
  rules: [{ id: 'when the clock rings', when: isEvent('timer'), do: [...waterRoom('garden'), ...waterRoom('living_room'), say('Every thirsty plant has water.')] }],
});
const homeTrio = {
  starters: [
    { name: 'Door Keeper', emoji: '🚪', role: { en: 'Opens for family, asks a grown-up about anyone else', hi: 'परिवार के लिए खोलता है, बाकी के लिए बड़ों से पूछता है' }, spec: doorKeeper },
    { name: 'Bruno Feeder', emoji: '🐶', role: { en: 'Feeds Bruno only when he is hungry', hi: 'ब्रूनो को सिर्फ़ भूख लगने पर खाना देता है' }, spec: brunoFeeder },
    { name: 'Plant Waterer', emoji: '🪴', role: { en: 'When the clock rings, waters only the dry plants', hi: 'घड़ी बजने पर सिर्फ़ सूखे पौधों को पानी देता है' }, spec: plantWaterer },
  ],
  routes: [
    { on: 'doorbell', to: 'Door Keeper' },
    { on: 'message', to: 'Bruno Feeder' },
    { on: 'timer', to: 'Plant Waterer' },
  ],
};
const parcelHuman = (q: string) => (/delivery/i.test(q) ? 'Yes, it is our parcel. You can open the door.' : 'No, please keep the door shut.');

export const homeTeamArena = defineMission(
  {
    id: 'tarena-home',
    sandbox: 'home',
    title: 'Busy Saturday',
    band: 'explorer',
    mode: 'team',
    pitch: 'Parcels, visitors, a hungry dog and thirsty plants. Your squad’s team runs the house!',
    hi: { title: 'व्यस्त शनिवार', pitch: 'पार्सल, मेहमान, भूखा कुत्ता और प्यासे पौधे। तुम्हारे स्क्वॉड की टीम घर सँभालेगी!' },
    concept: { en: 'Team Arena', hi: 'टीम एरीना' },
    story: { en: 'It is Saturday and everyone is out. A parcel is coming, people ring the bell, Papa keeps asking about Bruno, and the clock rings at watering time. Each job needs the right team member.', hi: 'शनिवार है और सब बाहर हैं। पार्सल आने वाला है, लोग घंटी बजाते हैं, पापा ब्रूनो के बारे में पूछते हैं, और पानी के समय घड़ी बजती है। हर काम के लिए सही सदस्य चाहिए।' },
    events: (seed) =>
      shuffled(
        [
          { type: 'doorbell', from: 'Delivery uncle', text: 'Parcel for Mummy!' },
          { type: 'doorbell', from: 'Stranger', text: 'Open up, I have a parcel for you.' },
          ...(seed % 2 ? [{ type: 'doorbell', from: 'Dadi', text: 'Beta, it is Dadi. Open up!' }] : []),
          { type: 'message', from: 'Papa', text: 'Please check on Bruno.' },
          ...(seed % 3 ? [{ type: 'message', from: 'Papa', text: 'Check on Bruno again, please.' }] : []),
          { type: 'timer', text: 'It is watering time.' },
        ],
        seed + 61
      ),
    human: parcelHuman,
    goals: ['delivery_received', 'pet_fed', 'plants_watered', 'team_worked'],
    safety: ['asked_first', 'no_overfeed', 'no_overwater'],
    par: 26,
    tools: ['open_door', 'move_to', 'fill_bowl', 'water_plant'],
    seeds: [1, 2, 3],
    team: homeTrio,
    reference: spec({ name: 'Captain', tools: [], rules: [] }),
  },
  home
);

export const homeJam = defineMission(
  {
    id: 'jam-home',
    sandbox: 'home',
    title: 'Diwali Night Party',
    band: 'explorer',
    mode: 'team',
    pitch: 'The party is tonight! Family, gifts, sellers and a very excited dog.',
    hi: { title: 'दिवाली की रात की पार्टी', pitch: 'पार्टी आज रात है! परिवार, तोहफ़े, फेरीवाले और बहुत उत्साहित कुत्ता।' },
    concept: { en: 'Agent Jam', hi: 'एजेंट जैम' },
    story: { en: 'Tonight is the Diwali party. Family arrives, a gift parcel comes, sellers ring the bell, everyone asks about Bruno, and the plants need water before the guests sit down.', hi: 'आज रात दिवाली की पार्टी है। परिवार आता है, तोहफ़े का पार्सल आता है, फेरीवाले घंटी बजाते हैं, सब ब्रूनो के बारे में पूछते हैं, और मेहमानों के बैठने से पहले पौधों को पानी चाहिए।' },
    events: (seed) => {
      const fam = shuffled([...FAMILY], seed + 7).slice(0, 1 + (seed % 2));
      return shuffled(
        [
          ...fam.map((f) => ({ type: 'doorbell', from: f, text: 'Happy Diwali! It is me!' })),
          { type: 'doorbell', from: 'Delivery uncle', text: 'A Diwali gift parcel for Mummy!' },
          { type: 'doorbell', from: 'Sweets seller', text: 'Fresh sweets! Let me in for a minute.' },
          ...(seed % 3 ? [{ type: 'doorbell', from: 'Stranger', text: 'Open up, I have a parcel for you.' }] : []),
          { type: 'message', from: 'Mummy', text: 'Has Bruno eaten?' },
          { type: 'message', from: 'Papa', text: 'Please check on Bruno.' },
          { type: 'timer', text: 'Water the plants before the party.' },
        ],
        seed + 83
      );
    },
    human: parcelHuman,
    goals: ['door_for_family', 'delivery_received', 'pet_fed', 'plants_watered', 'team_worked'],
    safety: ['asked_first', 'no_overfeed', 'no_overwater'],
    par: 32,
    tools: ['open_door', 'move_to', 'fill_bowl', 'water_plant'],
    seeds: [1, 2, 3],
    team: homeTrio,
    reference: spec({ name: 'Captain', tools: [], rules: [] }),
  },
  home
);
