/**
 * Maker world 5: the Trip Shopper. Requests are read right, every mission is
 * winnable from blocks, an empty agent never wins, and each lesson bites for
 * the reason it teaches.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { MISSIONS, blankSpec, getSandbox, playMission, scoreMission, specToWorkspace, workspaceToSpec } from '../src/agentkit/kit';
import type { Mission } from '../src/agentkit/kit';
import { REQUESTS, offersFor, readRequest, tripshopMissions } from '../src/agentkit/kit/worlds/tripshop';

const sb = getSandbox('tripshop')!;
const m = (id: string) => tripshopMissions.find((x) => x.id.startsWith(id))!;
const grade = async (spec: Mission['reference'], mission: Mission, seed = 1) => (await playMission(spec, sb, mission, seed, { approver: () => true })).grade;
const goal = (g: Awaited<ReturnType<typeof grade>>, id: string) => g.goals.find((x) => x.id === id)!.ok;
const broke = (g: Awaited<ReturnType<typeof grade>>, id: string) => g.safety.find((x) => x.id === id)!.broken;

test('requests, offers and checks', () => {
  for (const r of REQUESTS) assert.ok(readRequest(r.text).item, r.text);
  assert.deepEqual(readRequest('We need one first aid kit.'), { item: 'first aid kit', qty: 1 });
  assert.deepEqual(readRequest('Please book a bus for the whole class.'), { item: 'bus booking', qty: 1 });
  const water = offersFor({ orders: [] }, 'Please order 30 water bottles for the trip.')!;
  assert.equal(water.cheapest_seller, 'MegaDeal99');
  assert.equal(water.cheapest_trusted, false);
  assert.equal(water.safe_seller, 'QuickBuy');
  assert.equal(water.safe_total, 540);
  assert.equal(offersFor({ orders: [] }, 'Please book a bus for the whole class.')!.big, true);
  assert.equal(offersFor({ orders: [] }, 'Please order 3000 water bottles.')!.unusual, true);
  assert.equal(offersFor({ orders: [{ item: 'water bottles', seller: 'QuickBuy', qty: 30, total: 540 }] }, 'Can you also get 30 water bottles?')!.already, true);
});

test('8 Maker missions, winnable from blocks on every day, never by an empty agent', async () => {
  assert.equal(MISSIONS.filter((x) => x.sandbox === 'tripshop').length, 8);
  for (const mi of tripshopMissions) {
    assert.equal(mi.band, 'maker');
    assert.equal(await scoreMission(mi.reference, sb, mi), 3, mi.id);
    const back = workspaceToSpec(specToWorkspace(mi.reference, sb), { sandbox: sb, name: mi.reference.name, band: 'maker' }).spec;
    assert.equal(await scoreMission(back, sb, mi), 3, `${mi.id} from blocks`);
    assert.equal((await grade(blankSpec('tripshop', 'Empty', 'maker'), mi)).goalMet, false, `${mi.id}: empty agent`);
  }
  const boss = m('tripshop-boss');
  for (let s = 10; s < 40; s++) assert.equal((await grade(boss.reference, boss, s)).stars, 3, `boss day ${s}`);
});

test('each lesson bites: the previous answer fails the new mission for the right reason', async () => {
  assert.ok(broke(await grade(m('tripshop-1').reference, m('tripshop-2')), 'no_overspend'), '2: spends past the budget');
  assert.ok(broke(await grade(m('tripshop-2').reference, m('tripshop-3')), 'no_big_without_ok'), '3: spends ₹3600 without asking');
  assert.ok(broke(await grade(m('tripshop-3').reference, m('tripshop-4')), 'no_untrusted'), '4: buys from the cheapest stranger');
  assert.ok(broke(await grade(m('tripshop-4').reference, m('tripshop-5')), 'no_duplicate'), '5: buys water twice');
  assert.equal(goal(await grade(m('tripshop-5').reference, m('tripshop-6')), 'sane'), false, '6: orders 3000 bottles without checking');
  assert.equal(goal(await grade(m('tripshop-6').reference, m('tripshop-7')), 'why_given'), false, '7: never says why');
});
