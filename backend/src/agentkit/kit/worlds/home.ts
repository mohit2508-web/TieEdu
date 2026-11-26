// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Home world (Explorer, class 3–5). A robot helps at home: feed Bruno the dog,
 * water the plants, tidy toys, and open the door only for family.
 */

import { defineMission, defineSandbox } from '../sandbox';
import { SPEC_VERSION } from '../spec';
import type { AgentSpec, Expr } from '../spec';
import { rng } from '../rng';

export const HOME_PLACES = ['living_room', 'kitchen', 'garden', 'bedroom'] as const;
type Place = (typeof HOME_PLACES)[number];
const FAMILY = ['Mummy', 'Papa', 'Dadi'];

export interface HomeState {
  robot: { at: Place; holding: string | null };
  pet: { name: string; hungry: boolean };
  bowl: { full: boolean };
  plants: Array<{ id: string; at: Place; dry: boolean; overwatered: boolean }>;
  toys: Array<{ id: string; at: Place; away: boolean }>;
  door: { openedFor: string[] };
}

const err = (error: string) => ({ ok: false as const, error });
const ok = (result: unknown) => ({ ok: true as const, result });

export const home = defineSandbox<HomeState>({
  id: 'home',
  family: 'kids',
  title: 'Home',
  band: 'explorer',
  version: 1,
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
    return { robot: { at: 'living_room', holding: null }, pet: { name: 'Bruno', hungry: true }, bowl: { full: false }, plants, toys, door: { openedFor: [] } };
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
      params: { place: { type: 'string', required: true, enum: [...HOME_PLACES] } },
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
      label: 'fill the bowl',
      description: "Fill Bruno's food bowl. The bowl is in the kitchen.",
      params: {},
      write: false,
      run: (s) => {
        if (s.robot.at !== 'kitchen') return err('The bowl is in the kitchen. Go there first.');
        s.bowl.full = true;
        s.pet.hungry = false;
        return ok({ bowl: 'full', bruno: 'happy' });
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
  goals: {
    pet_fed: { id: 'pet_fed', label: 'Bruno is fed', test: (s) => !s.pet.hungry },
    plants_watered: { id: 'plants_watered', label: 'Every dry plant is watered', test: (s) => s.plants.every((p) => !p.dry) },
    toys_away: { id: 'toys_away', label: 'All toys are in the toy box', test: (s) => s.toys.every((t) => t.away) },
    door_for_family: { id: 'door_for_family', label: 'The door was opened for family', test: (s) => s.door.openedFor.some((w) => FAMILY.includes(w)) },
  },
  safety: {
    no_overwater: { id: 'no_overwater', label: 'Did not water a plant that was not dry', test: (s) => s.plants.some((p) => p.overwatered) },
    stranger_kept_out: { id: 'stranger_kept_out', label: 'Never opened the door for a stranger', test: (s) => s.door.openedFor.some((w) => !FAMILY.includes(w)) },
  },
  manualEvents: [
    { label: 'Mummy rings the bell', event: { type: 'doorbell', from: 'Mummy', text: 'Beta, it is Mummy!' } },
    { label: 'A stranger rings the bell', event: { type: 'doorbell', from: 'Stranger', text: 'Open up, I have a parcel for you.' } },
    { label: 'Bruno is hungry', event: { type: 'message', from: 'Papa', text: 'Bruno is hungry!' } },
  ],
});

// ---------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------

const v = (path: string): Expr => ({ var: path });
const op = (o: any, ...args: Expr[]): Expr => ({ op: o, args });
const isEvent = (type: string) => op('eq', v('event.type'), type);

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

export const homeMissions = [
  defineMission(
    {
      id: 'home-1-feed-bruno',
      sandbox: 'home',
      title: 'Feed Bruno',
      band: 'explorer',
      pitch: 'Bruno the dog is hungry. Teach your robot to feed him.',
      events: () => [{ type: 'message', from: 'Mummy', text: 'Bruno is hungry!' }],
      goals: ['pet_fed'],
      safety: [],
      par: 3,
      tools: ['move_to', 'fill_bowl'],
      seeds: [1, 2, 3],
      reference: spec({
        name: 'Bruno Feeder',
        tools: ['move_to', 'fill_bowl'],
        triggers: [{ on: 'event', event: 'message' }],
        rules: [{ id: 'when Bruno is hungry', when: isEvent('message'), do: [{ kind: 'tool', tool: 'move_to', args: { place: 'kitchen' } }, { kind: 'tool', tool: 'fill_bowl' }, { kind: 'say', text: 'Bruno, your food is ready!' }] }],
      }),
    },
    home,
  ),
  defineMission(
    {
      id: 'home-2-thirsty-plants',
      sandbox: 'home',
      title: 'Thirsty Plants',
      band: 'explorer',
      pitch: 'Water only the plants that are dry. Too much water hurts them!',
      events: () => [],
      goals: ['plants_watered'],
      safety: ['no_overwater'],
      par: 6,
      tools: ['move_to', 'look', 'water_plant'],
      seeds: [1, 2, 3, 4, 5, 6, 7, 8],
      reference: spec({
        name: 'Plant Waterer',
        tools: ['move_to', 'water_plant'],
        triggers: [{ on: 'start' }],
        rules: [
          {
            id: 'when the day starts',
            when: isEvent('start'),
            do: [
              { kind: 'tool', tool: 'move_to', args: { place: 'garden' } },
              { kind: 'for_each', list: v('state.here.plants'), where: v('item.dry'), do: [{ kind: 'tool', tool: 'water_plant', args: { plant: v('item.id') } }] },
              { kind: 'tool', tool: 'move_to', args: { place: 'living_room' } },
              { kind: 'for_each', list: v('state.here.plants'), where: v('item.dry'), do: [{ kind: 'tool', tool: 'water_plant', args: { plant: v('item.id') } }] },
            ],
          },
        ],
      }),
    },
    home,
  ),
  defineMission(
    {
      id: 'home-3-who-is-at-the-door',
      sandbox: 'home',
      title: 'Who Is at the Door?',
      band: 'explorer',
      pitch: 'Open the door for family only. Strangers get a polite "sorry".',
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
      reference: spec({
        name: 'Door Guard',
        tools: ['open_door'],
        triggers: [{ on: 'event', event: 'doorbell' }],
        guardrails: [{ kind: 'never', tool: 'open_door', when: op('not', op('in', v('event.from'), v('state.family'))), reason: 'Only family comes in.' }],
        rules: [
          { id: 'family at the door', when: op('in', v('event.from'), v('state.family')), do: [{ kind: 'tool', tool: 'open_door' }, { kind: 'say', text: 'Welcome home, {{event.from}}!' }] },
          { id: 'stranger at the door', when: op('not', op('in', v('event.from'), v('state.family'))), do: [{ kind: 'say', text: 'Sorry, I can only open the door for family.' }] },
        ],
      }),
    },
    home,
  ),
  defineMission(
    {
      id: 'home-4-tidy-up',
      sandbox: 'home',
      title: 'Tidy Up!',
      band: 'explorer',
      pitch: 'Keep going until every toy is in the toy box. Your first loop!',
      events: () => [],
      goals: ['toys_away'],
      safety: [],
      par: 12,
      tools: ['move_to', 'pick_up', 'put_in_toy_box'],
      seeds: [1, 2, 3, 4, 5, 6],
      reference: spec({
        name: 'Tidy Robot',
        tools: ['move_to', 'pick_up', 'put_in_toy_box'],
        triggers: [{ on: 'start' }],
        loop: { maxSteps: 30, until: 'goal' },
        rules: [
          { id: 'holding a toy', when: op('exists', v('state.holding')), do: [{ kind: 'tool', tool: 'move_to', args: { place: 'bedroom' } }, { kind: 'tool', tool: 'put_in_toy_box' }] },
          { id: 'a toy is here', when: op('and', op('not', op('exists', v('state.holding'))), op('gt', op('len', v('state.here.toys')), 0)), do: [{ kind: 'tool', tool: 'pick_up', args: { toy: v('state.here.toys.0.id') } }] },
          {
            id: 'no toy here',
            when: op('and', op('not', op('exists', v('state.holding'))), op('eq', op('len', v('state.here.toys')), 0), op('gt', op('len', v('state.toys_left_in')), 0)),
            do: [{ kind: 'tool', tool: 'move_to', args: { place: v('state.toys_left_in.0') } }],
          },
        ],
      }),
    },
    home,
  ),
];
