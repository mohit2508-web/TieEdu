/**
 * Maker part: the Flow view. Every mission answer becomes a clean
 * flowchart: one box per step, arrows only between boxes that exist, no
 * two boxes in the same place, words not code, and block ids kept so the
 * running step can light up.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { FLOW_LAYOUT, MISSIONS, getSandbox, specToFlow, specToWorkspace, workspaceToSpec } from '../src/agentkit/kit';
import type { Action } from '../src/agentkit/kit';

const count = (as: Action[]): number => as.reduce((n, a) => n + 1 + (a.kind === 'if' ? count(a.then) + count(a.else || []) : a.kind === 'for_each' ? count(a.do) : 0), 0);

test('every mission answer lays out as a clean flowchart', () => {
  for (const m of MISSIONS) {
    const sb = getSandbox(m.sandbox)!;
    const f = specToFlow(m.reference, sb);
    const steps = m.reference.rules.reduce((n, r) => n + 1 + count(r.do), 0) + (m.reference.guardrails.length ? 1 : 0);
    assert.equal(f.nodes.length, steps, `${m.id}: one box per step`);
    const ids = new Set(f.nodes.map((n) => n.id));
    assert.equal(ids.size, f.nodes.length, `${m.id}: unique ids`);
    for (const e of f.edges) assert.ok(ids.has(e.from) && ids.has(e.to), `${m.id}: edge ${e.id}`);
    const spots = new Set(f.nodes.map((n) => `${n.x},${n.y}`));
    assert.equal(spots.size, f.nodes.length, `${m.id}: no two boxes overlap`);
    for (const n of f.nodes) {
      assert.doesNotMatch(n.label, /\{\{|undefined|\[object/, `${m.id}: ${n.label}`);
      assert.ok(n.x <= f.width && n.y <= f.height, `${m.id}: inside the canvas`);
    }
  }
});

test('if and for each: yes/no branches and a loop back', () => {
  const m = MISSIONS.find((x) => x.id === 'planner-6-when-it-wont-fit')!;
  const f = specToFlow(m.reference, getSandbox('planner')!);
  const loop = f.nodes.find((n) => n.kind === 'loop')!;
  assert.ok(f.edges.some((e) => e.from === loop.id && e.label === 'each'));
  assert.ok(f.edges.some((e) => e.to === loop.id && e.back), 'the body loops back');
  assert.ok(f.edges.some((e) => e.from === loop.id && e.label === 'done'), 'then the plan goes on');
  const branch = MISSIONS.find((x) => x.id === 'helpdesk-5-private-stays-private')!;
  const g = specToFlow(branch.reference, getSandbox('helpdesk')!);
  assert.ok(g.edges.some((e) => e.label === 'yes') && g.edges.some((e) => e.label === 'no'));
  const ifs = g.nodes.filter((n) => n.kind === 'if');
  for (const d of ifs) {
    const yes = g.edges.find((e) => e.from === d.id && e.label === 'yes');
    const no = g.edges.find((e) => e.from === d.id && e.label === 'no');
    if (yes && no) {
      const a = g.nodes.find((n) => n.id === yes.to)!;
      const b = g.nodes.find((n) => n.id === no.to)!;
      assert.ok(b.x >= a.x, 'the "no" branch sits to the right');
    }
  }
  assert.ok(FLOW_LAYOUT.col > FLOW_LAYOUT.w, 'columns do not overlap');
});

test('block ids survive, so the running step can light up', () => {
  const m = MISSIONS.find((x) => x.id === 'tripshop-3-ask-before-big-spends')!;
  const sb = getSandbox('tripshop')!;
  const spec = workspaceToSpec(specToWorkspace(m.reference, sb), { sandbox: sb, name: 'x', band: 'maker', withSrc: true }).spec;
  const f = specToFlow(spec, sb);
  const withSrc = f.nodes.filter((n) => n.src);
  assert.equal(withSrc.length, f.nodes.filter((n) => n.kind !== 'safety').length, 'every step box knows its block');
  assert.ok(withSrc.every((n) => n.id === `b:${n.src}`));
});
