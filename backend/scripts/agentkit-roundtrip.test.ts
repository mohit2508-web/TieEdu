/**
 * Playground 2.0 (plan §17, phase A): every mission's answer survives the
 * trip blocks → agent → blocks with friendly blocks only (no raw JSON), still
 * earns three stars, and an agent that does nothing earns none.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK, MISSIONS, getSandbox, scoreMission, specToWorkspace, workspaceToSpec } from '../src/agentkit/kit';
import type { BBlock } from '../src/agentkit/kit';

const types = (bs: BBlock[] | undefined, out = new Set<string>()) => {
  for (const b of bs || [])
    for (let x: BBlock | undefined = b; x; x = x.next?.block) {
      out.add(x.type);
      for (const i of Object.values(x.inputs || {})) types([i.block, i.shadow].filter(Boolean) as BBlock[], out);
    }
  return out;
};

test('every mission answer round-trips through blocks and still earns 3 stars', async () => {
  for (const m of MISSIONS) {
    const sb = getSandbox(m.sandbox)!;
    const ws = specToWorkspace(m.reference, sb);
    const used = types(ws.blocks.blocks);
    assert.ok(!used.has(BLOCK.rawValue) && !used.has(BLOCK.rawAction), `${m.id}: raw JSON blocks ${[...used].join(',')}`);
    const back = workspaceToSpec(ws, { sandbox: sb, name: 'x', band: m.band });
    assert.deepEqual(back.warnings, [], `${m.id}: ${back.warnings.join(' ')}`);
    assert.equal(await scoreMission(back.spec, sb, m), 3, `${m.id} after the round trip`);
  }
});

test('an agent that hears nothing earns no stars', async () => {
  for (const m of MISSIONS) {
    const sb = getSandbox(m.sandbox)!;
    const idle = workspaceToSpec({ blocks: { languageVersion: 0, blocks: [{ type: BLOCK.whenStart, id: 'a' }] } }, { sandbox: sb, name: 'x', band: m.band }).spec;
    assert.equal(await scoreMission(idle, sb, m), 0, m.id);
  }
});

test('the school library speaks in friendly blocks', () => {
  const m = MISSIONS.find((x) => x.id === 'school-1-library-helper')!;
  const ws = specToWorkspace(m.reference, getSandbox('school')!);
  const used = types(ws.blocks.blocks);
  assert.ok(used.has(BLOCK.whenAbout), 'when a message is about …');
  assert.ok([...used].some((t) => t.startsWith(BLOCK.sense)), 'sensing blocks');
});

test('canteen: careless helpers do not get three stars', async () => {
  const sb = getSandbox('canteen')!;
  const m = (id: string) => MISSIONS.find((x) => x.id === id)!;
  const sellsToAnyone = { ...m('canteen-1-take-order').reference };
  // Sells peanuts to everyone: the allergy shield mission catches it.
  assert.ok((await scoreMission(sellsToAnyone, sb, m('canteen-3-allergy-shield'))) < 3, 'selling peanuts to an allergic child');
  // Says sorry but offers nothing: "Sold out!" is not met.
  assert.equal(await scoreMission(sellsToAnyone, sb, m('canteen-2-sold-out')), 0, 'no suggestion when sold out');
});

test("Tiko's Street: careless helpers do not get three stars", async () => {
  const sb = getSandbox('city')!;
  const m = (id: string) => MISSIONS.find((x) => x.id === id)!;
  const crossAnytime = { ...m('city-2-safe-crossing').reference, rules: [{ id: 'cross', when: { op: 'eq', args: [{ var: 'event.type' }, 'child'] }, do: [{ kind: 'tool', tool: 'help_cross', args: { child: { var: 'event.from' } } }] }] } as any;
  assert.ok((await scoreMission(crossAnytime, sb, m('city-2-safe-crossing'))) < 3, 'crossing on green');
  const bellAlways = { ...m('city-4-bus-bell').reference, triggers: [{ on: 'any_event' }], rules: [{ id: 'bell', when: true, do: [{ kind: 'tool', tool: 'ring_bell' }] }] } as any;
  assert.ok((await scoreMission(bellAlways, sb, m('city-4-bus-bell'))) < 3, 'ringing before time');
  const wrongBoxes = { ...m('city-3-lost-found').reference, rules: [{ id: 'all in toys', when: { op: 'eq', args: [{ var: 'event.type' }, 'start'] }, do: [{ kind: 'for_each', list: { var: 'state.lost' }, do: [{ kind: 'tool', tool: 'sort', args: { item: { var: 'item.id' }, box: 'toys' } }] }] }] } as any;
  assert.equal(await scoreMission(wrongBoxes, sb, m('city-3-lost-found')), 0, 'everything in one box');
});
