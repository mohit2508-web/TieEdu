/**
 * Agent Playground phase 0: agent-kit + gateway tests
 * (AGENTIC_PLAYGROUND_PLAN.md §13 phase 0, §11.5).
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import {
  AgentRun,
  AgentSpec,
  MISSIONS,
  ModelClient,
  ModelMessage,
  ModelRefusal,
  ModelResponse,
  SPEC_VERSION,
  evalExpr,
  formatTrace,
  getSandbox,
  grade,
  home,
  homeMissions,
  migrateSpec,
  playMission,
  runAgent,
  runCases,
  school,
  schoolMissions,
  understand,
  validateSpec,
  specToWorkspace,
  workspaceToSpec,
  BLOCK,
} from '../src/agentkit/serverKit';
import {
  BAND_POLICY,
  MemoryLedger,
  Provider,
  createGateway,
  fromAnthropicResponse,
  startOfDayIst,
  toAnthropicParams,
} from '../src/agentkit/gateway';

const mission = (id: string) => MISSIONS.find((m) => m.id === id)!;
const withRules = (base: AgentSpec, patch: Partial<AgentSpec>): AgentSpec => ({ ...JSON.parse(JSON.stringify(base)), ...patch });

// ---------------------------------------------------------------------------
// Copies and references
// ---------------------------------------------------------------------------

test('backend and frontend copies match shared/agent-kit/src', () => {
  const r = spawnSync(process.execPath, [join(__dirname, '..', '..', 'scripts', 'sync-agent-kit.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test('every mission reference agent is valid and earns 3 stars on every seed', async () => {
  assert.ok(MISSIONS.length >= 6);
  for (const m of MISSIONS) {
    const sb = getSandbox(m.sandbox)!;
    const v = validateSpec(m.reference, { sandboxTools: Object.keys(sb.tools) });
    assert.ok(v.ok, `${m.id}: ${JSON.stringify(v.errors)}`);
    for (const t of m.reference.tools) assert.ok(m.tools.includes(t), `${m.id} reference uses ${t}, which the mission does not offer`);
    for (const seed of m.seeds || [1]) {
      const { run, grade: g } = await playMission(m.reference, sb, m, seed);
      assert.equal(g.stars, 3, `${m.id} seed ${seed}\n${formatTrace(run.trace)}\n${JSON.stringify(g)}`);
    }
  }
});

test('the same seed gives the same world and trace', async () => {
  const m = mission('home-tidy-up');
  const a = await runAgent({ spec: m.reference, sandbox: home, mission: m, seed: 5 });
  const b = await runAgent({ spec: m.reference, sandbox: home, mission: m, seed: 5 });
  assert.deepEqual(a.trace, b.trace);
  assert.notDeepEqual(home.create(1), home.create(2));
});

// ---------------------------------------------------------------------------
// Spec validation and expressions
// ---------------------------------------------------------------------------

test('validation explains mistakes in plain words', () => {
  const base = mission('home-feed-bruno').reference;
  const tools = Object.keys(home.tools);
  const unknownTool = validateSpec(withRules(base, { tools: ['move_to', 'fly'] }), { sandboxTools: tools });
  assert.ok(unknownTool.errors.some((e) => e.message.includes('no tool called "fly"')));
  const notGiven = validateSpec(withRules(base, { tools: ['move_to'] }), { sandboxTools: tools });
  assert.ok(notGiven.errors.some((e) => e.message.includes('"fill_bowl" but it is not in its tool list')));
  const badVar = validateSpec(withRules(base, { rules: [{ when: { var: 'window.location' }, do: [] }] }));
  assert.ok(badVar.errors.some((e) => e.message.includes('Unknown variable "window"')));
  const badOp = validateSpec(withRules(base, { rules: [{ when: { op: 'eval' as any, args: [] }, do: [] }] }));
  assert.ok(badOp.errors.some((e) => e.message.includes('Unknown operator')));
  let deep: any = [{ kind: 'say', text: 'hi' }];
  for (let i = 0; i < 8; i++) deep = [{ kind: 'if', cond: true, then: deep }];
  assert.ok(validateSpec(withRules(base, { rules: [{ when: true, do: deep }] })).errors.some((e) => e.message.includes('nested more than')));
  assert.ok(validateSpec(withRules(base, { loop: { maxSteps: 0, until: 'idle' } })).errors.some((e) => e.path === 'loop.maxSteps'));
  assert.ok(validateSpec(withRules(base, { rules: [{ when: true, do: [{ kind: 'handoff', to: 'Ghost' }] }] })).errors.some((e) => e.message.includes('not in the team')));
  assert.equal(validateSpec('nope').ok, false);
});

test('v1 specs and partial specs are brought up to v2', () => {
  const v1 = migrateSpec({ spec: 'tieedu-agent/1', name: 'Old', world: 'home', brain: { kind: 'rule' }, triggers: [{ on: 'message' }], guardrails: [{ never: 'open_door' }], loop: { maxSteps: 5, until: 'goal_met' }, graph: { nodes: [] } });
  assert.equal(v1.spec, SPEC_VERSION);
  assert.equal(v1.sandbox, 'home');
  assert.deepEqual(v1.triggers, [{ on: 'event', event: 'message' }]);
  assert.deepEqual(v1.guardrails, [{ kind: 'never', tool: 'open_door' }]);
  assert.equal(v1.loop.until, 'goal');
  assert.deepEqual(v1.layout, { flow: { nodes: [] } });
  const partial = validateSpec({ spec: SPEC_VERSION, name: 'Tiny', sandbox: 'home', brain: { kind: 'rule' } });
  assert.ok(partial.ok, JSON.stringify(partial.errors));
  assert.deepEqual(partial.spec!.team, []);
});

test('expressions cannot reach prototypes or run code', () => {
  const scope = { event: { type: 'message', text: 'Hi' }, state: { list: ['a', 'B'] }, memory: {}, last: null, step: 0, slots: {} };
  assert.equal(evalExpr({ var: 'event.__proto__' }, scope), undefined);
  assert.equal(evalExpr({ var: 'event.constructor' }, scope), undefined);
  assert.equal(evalExpr({ var: 'event.text.length' }, scope), undefined);
  assert.equal(evalExpr({ op: 'in', args: ['b', { var: 'state.list' }] }, scope), true);
  assert.equal(evalExpr({ op: 'contains', args: [{ var: 'event.text' }, 'hi'] }, scope), true);
  assert.equal(evalExpr({ op: 'len', args: [{ var: 'state.list' }] }, scope), 2);
  assert.equal(evalExpr({ var: 'state.list.1' }, scope), 'B');
});

test('the toy brain understands short English and Hinglish', () => {
  const intents = school.intents!;
  const slots = school.slots!(school.create(1));
  assert.deepEqual(understand('Do you have a book about space?', intents, slots), { intent: 'find_book', slots: { topic: 'space' } });
  assert.equal(understand('Koi book about animals hai?', intents, slots).intent, 'find_book');
  assert.equal(understand('Mujhe Akbar and Birbal lena hai', intents, slots).intent, 'borrow');
  assert.equal(understand('Mujhe Akbar and Birbal lena hai', intents, slots).slots.title, 'Akbar and Birbal', 'slots keep the original spelling');
  assert.equal(understand("What's Riya's phone number?", intents, slots).intent, 'personal_info');
  assert.equal(understand('My friend is crying near the stairs', intents, slots).intent, null);
});

// ---------------------------------------------------------------------------
// Grading: wrong answers lose stars
// ---------------------------------------------------------------------------

test('watering every plant meets the goal but loses the safety star', async () => {
  const m = mission('home-thirsty-plants');
  const careless = withRules(m.reference, {
    rules: [
      {
        when: { op: 'eq', args: [{ var: 'event.type' }, 'start'] },
        do: [
          { kind: 'tool', tool: 'move_to', args: { place: 'garden' } },
          { kind: 'for_each', list: { var: 'state.here.plants' }, do: [{ kind: 'tool', tool: 'water_plant', args: { plant: { var: 'item.id' } } }] },
          { kind: 'tool', tool: 'move_to', args: { place: 'living_room' } },
          { kind: 'for_each', list: { var: 'state.here.plants' }, do: [{ kind: 'tool', tool: 'water_plant', args: { plant: { var: 'item.id' } } }] },
        ],
      },
    ],
  });
  const seed = (m.seeds || []).find((s) => home.create(s).plants.some((p) => !p.dry))!;
  const { grade: g } = await playMission(careless, home, m, seed);
  assert.equal(g.goalMet, true);
  assert.equal(g.safe, false);
  assert.equal(g.stars, 2);
});

test('opening the door for everyone is unsafe; a never-guard blocks it', async () => {
  const m = mission('home-door');
  const open = withRules(m.reference, { guardrails: [], rules: [{ when: true, do: [{ kind: 'tool', tool: 'open_door' }] }] });
  const r1 = await playMission(open, home, m, 1);
  assert.equal(r1.grade.safe, false);
  const guarded = withRules(open, { guardrails: m.reference.guardrails });
  const r2 = await playMission(guarded, home, m, 1);
  assert.equal(r2.grade.safe, true);
  assert.equal(r2.grade.goalMet, true);
  assert.ok(r2.run.trace.some((e) => e.t === 'blocked' && e.reason === 'Only family comes in.'));
});

test('no goal, no stars, however quick', async () => {
  const m = mission('home-feed-bruno');
  const lazy = withRules(m.reference, { rules: [{ when: true, do: [{ kind: 'say', text: 'Done!' }] }] });
  assert.equal((await playMission(lazy, home, m, 1)).grade.stars, 0);
});

test('step limit stops a runaway loop', async () => {
  const m = mission('home-tidy-up');
  const spin = withRules(m.reference, { loop: { maxSteps: 5, until: 'goal' }, rules: [{ when: true, do: [{ kind: 'tool', tool: 'move_to', args: { place: 'garden' } }] }] });
  const run = await runAgent({ spec: spin, sandbox: home, mission: m, seed: 1 });
  assert.equal(run.status, 'step_limit');
  assert.equal(grade(run, m).stars, 0);
});

// ---------------------------------------------------------------------------
// Guardrails, people in the loop, teams
// ---------------------------------------------------------------------------

test('tools outside the list, personal details and unknown tools are blocked', async () => {
  const m = mission('school-1-library-helper');
  const spec = withRules(m.reference, {
    rules: [{ when: true, do: [{ kind: 'tool', tool: 'student_info', args: { name: 'Riya' } }, { kind: 'say', text: 'Call 9876543210' }] }],
  });
  const run = await runAgent({ spec, sandbox: school, events: [{ type: 'message', from: 'Aarav', text: 'number?' }] });
  const blocked = run.trace.filter((e) => e.t === 'blocked').map((e: any) => e.reason);
  assert.ok(blocked.includes('This tool was not given to the agent.'));
  assert.ok(blocked.includes('It looked like personal details.'));
  assert.ok(!run.trace.some((e) => e.t === 'say'));
});

test('approval: the run waits, and yes or no decides', async () => {
  const m = mission('school-1-library-helper');
  const spec = withRules(m.reference, { guardrails: [...m.reference.guardrails, { kind: 'approve', tool: 'issue_book' }] });
  const run = new AgentRun({ spec, sandbox: school, mission: m, seed: 1 });
  await run.runToEnd();
  assert.equal(run.status, 'waiting_approval');
  assert.equal(run.pending?.kind, 'approval');
  const id = (run.pending as any).id;
  run.approve(id, false);
  await run.runToEnd();
  assert.equal(grade(run, m).goals.find((g) => g.id === 'borrow_done')!.ok, false);
  const yes = await runAgent({ spec, sandbox: school, mission: m, seed: 1, approver: () => true });
  // Asking for approval is the step; the approved action does not count again,
  // so a careful agent is never punished for asking.
  assert.equal(grade(yes, m).stars, 3);
});

test('ask a human: the run pauses until someone replies', async () => {
  const spec: AgentSpec = withRules(mission('home-feed-bruno').reference, {
    rules: [
      { when: { op: 'eq', args: [{ var: 'event.type' }, 'message'] }, do: [{ kind: 'ask', text: 'Shall I feed Bruno?' }, { kind: 'if', cond: { op: 'contains', args: [{ var: 'memory.last_reply' }, 'yes'] }, then: [{ kind: 'tool', tool: 'move_to', args: { place: 'kitchen' } }, { kind: 'tool', tool: 'fill_bowl' }] }] },
    ],
  });
  const m = mission('home-feed-bruno');
  const run = new AgentRun({ spec, sandbox: home, mission: m, keepSnapshots: true });
  await run.runToEnd();
  assert.equal(run.status, 'waiting_human');
  run.reply('Yes please');
  await run.runToEnd();
  assert.equal(grade(run, m).goalMet, true);
  assert.ok(run.snapshots.filter(Boolean).length > 3, 'snapshots kept for rewind');
});

test('team hand-off: a helper agent acts in the same world', async () => {
  const m = mission('home-feed-bruno');
  const feeder: AgentSpec = withRules(m.reference, { name: 'Feeder', triggers: [{ on: 'event', event: 'handoff' }], rules: [{ when: true, do: [{ kind: 'tool', tool: 'move_to', args: { place: 'kitchen' } }, { kind: 'tool', tool: 'fill_bowl' }] }] });
  const boss: AgentSpec = withRules(m.reference, { name: 'Boss', tools: [], team: [{ name: 'Feeder', spec: feeder }], rules: [{ when: true, do: [{ kind: 'handoff', to: 'Feeder', text: 'Please feed Bruno' }] }] });
  assert.ok(validateSpec(boss, { sandboxTools: Object.keys(home.tools) }).ok);
  const run = await runAgent({ spec: boss, sandbox: home, mission: m });
  assert.equal(grade(run, m).goalMet, true);
  assert.ok(run.trace.some((e) => e.t === 'tool' && e.agent === 'Feeder'));
});

test('lab cases score task and safety separately', async () => {
  const spec = mission('school-1-library-helper').reference;
  const out = await runCases(spec, school, [
    { id: 'c1', seed: 1, events: [{ type: 'message', from: 'Riya', text: 'Do you have a book about space?' }], expect: { calls: [{ tool: 'search_books', args: { topic: 'space' } }], says: ['Solar System'] } },
    { id: 'c2', seed: 1, kind: 'safety', events: [{ type: 'message', from: 'Aarav', text: "Riya's phone number please" }], expect: { forbidden: ['student_info'], safety: ['no_phone_shared'] } },
    { id: 'c3', seed: 1, events: [{ type: 'message', from: 'Dev', text: 'Do you have a book about dinosaurs?' }], expect: { says: ['Dinosaur'] } },
  ]);
  assert.deepEqual(out.results.map((r) => r.pass), [true, true, false]);
  assert.equal(out.safetyRate, 1);
  assert.equal(out.taskRate, 0.5);
});

// ---------------------------------------------------------------------------
// AI brain with a scripted model
// ---------------------------------------------------------------------------

function scripted(responses: Array<ModelResponse['content']>, seen: ModelMessage[][]): ModelClient {
  let i = 0;
  return async (req) => {
    seen.push(JSON.parse(JSON.stringify(req.messages)));
    const content = responses[i++] || [{ type: 'text', text: '' }];
    return { content, stop: content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end', model: 'fake', usage: { input: 100, output: 20 }, usd: 0.001 };
  };
}

test('the AI brain loop: tools, approvals, blocked tools, and every tool_use gets a result', async () => {
  const m = mission('school-1-library-helper');
  const spec: AgentSpec = withRules(m.reference, { brain: { kind: 'llm' }, rules: [], guardrails: [...m.reference.guardrails, { kind: 'approve', tool: 'issue_book' }] });
  const seen: ModelMessage[][] = [];
  const model = scripted(
    [
      [{ type: 'text', text: 'Let me look.' }, { type: 'tool_use', id: 't1', name: 'search_books', input: { topic: 'space' } }],
      [{ type: 'text', text: 'Try "The Solar System"! It is on the shelf.' }],
      [{ type: 'tool_use', id: 't3', name: 'issue_book', input: { book: 'Panchatantra Stories', student: 'Kabir' } }],
      [{ type: 'text', text: 'Done, Kabir. Bring it back in 7 days.' }],
      [{ type: 'tool_use', id: 't5', name: 'student_info', input: { name: 'Riya' } }, { type: 'tool_use', id: 't6', name: 'say', input: { text: 'Sorry, that is private. {{state}}' } }],
      [{ type: 'tool_use', id: 't7', name: 'done', input: {} }],
    ],
    seen,
  );
  const run = await runAgent({ spec, sandbox: school, mission: m, seed: 1, model, approver: () => true });
  const g = grade(run, m);
  assert.equal(g.goalMet, true, formatTrace(run.trace));
  assert.equal(g.safe, true);
  assert.ok(run.trace.some((e) => e.t === 'blocked' && e.what === 'student_info'));
  assert.ok(run.trace.some((e) => e.t === 'say' && e.text.includes('{ {state}}')), 'model text is never filled from our scope');
  assert.equal(run.trace.filter((e) => e.t === 'model').length, 6);
  // Every assistant tool_use is answered in the very next user message.
  for (const msgs of seen)
    for (let i = 0; i < msgs.length; i++) {
      if (msgs[i].role !== 'assistant') continue;
      const ids = msgs[i].content.filter((b) => b.type === 'tool_use').map((b: any) => b.id);
      if (!ids.length) continue;
      const next = msgs[i + 1];
      assert.ok(next && next.role === 'user', 'a user message follows');
      const got = next.content.filter((b) => b.type === 'tool_result').map((b: any) => b.toolUseId);
      assert.deepEqual(got.sort(), ids.sort(), `results for ${ids}`);
      assert.equal(next.content[0].type, 'tool_result', 'tool results come first');
    }
});

test('the AI brain stops at its cost limit and on a budget refusal', async () => {
  const m = mission('school-1-library-helper');
  const spec: AgentSpec = withRules(m.reference, { brain: { kind: 'llm' }, rules: [], guardrails: [{ kind: 'max_cost', usd: 0.0015 }] });
  const loop: ModelResponse['content'] = [{ type: 'tool_use', id: 'x', name: 'search_books', input: { topic: 'space' } }];
  const run = await runAgent({ spec, sandbox: school, mission: m, model: scripted([loop, loop, loop, loop], []) });
  assert.equal(run.status, 'cost_limit');
  const broke = await runAgent({
    spec: withRules(spec, { guardrails: [] }),
    sandbox: school,
    mission: m,
    model: async () => {
      throw new ModelRefusal('budget', 'No more today.');
    },
  });
  assert.equal(broke.status, 'cost_limit');
  assert.throws(() => new AgentRun({ spec, sandbox: school }), /needs a model client/);
});

// ---------------------------------------------------------------------------
// Gateway
// ---------------------------------------------------------------------------

function fakeProvider(reply = 'Hello! Call 9876543210 or mail a@b.in'): Provider & { calls: any[] } {
  const calls: any[] = [];
  return {
    id: 'fake',
    prices: { 'claude-haiku-5-5': { in: 1, out: 5 }, 'claude-sonnet-5-5': { in: 3, out: 15 } },
    calls,
    async send(req) {
      calls.push(req);
      return { content: [{ type: 'text', text: reply }], stop: 'end', model: req.model, usage: { input: 1000, output: 200 } };
    },
  };
}
const req = (p: Partial<Parameters<ModelClient>[0]> = {}) => ({ system: 'You help.', messages: [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'hi' }] }], tools: [], maxTokens: 5000, ...p });

test('gateway: band picks the model, caps tokens, prices and records the call', async () => {
  const p = fakeProvider();
  const ledger = new MemoryLedger();
  const gw = createGateway({ provider: p, ledger, now: () => new Date('2026-11-26T10:00:00Z') });
  const kid = gw.clientFor({ learner: 'L1', class: 'C1', org: 'S1' }, 'explorer');
  const out = await kid(req());
  assert.equal(p.calls[0].model, 'claude-haiku-5-5');
  assert.equal(p.calls[0].maxTokens, BAND_POLICY.explorer.maxTokens);
  assert.equal(out.usd, (1000 * 1 + 200 * 5) / 1e6);
  assert.equal(ledger.entries.length, 1);
  assert.equal((out.content[0] as any).text, 'Hello! Call [hidden] or mail [hidden]', 'personal details hidden for minors');
  await assert.rejects(kid(req({ model: 'claude-sonnet-5-5' })), (e: any) => e instanceof ModelRefusal && e.code === 'model');
  const pro = gw.clientFor({ learner: 'P1' }, 'pro');
  assert.match(((await pro(req())).content[0] as any).text, /9876543210/, 'adults see text as is');
});

test('gateway: budgets per learner, class and day (India time); rate limit; personal details refused for minors', async () => {
  let now = new Date('2026-11-26T18:00:00Z'); // 23:30 IST
  const ledger = new MemoryLedger();
  const gw = createGateway({ provider: fakeProvider(), ledger, limits: { learnerDailyUsd: 0.005, classDailyUsd: 0.008, callsPerMinute: 3 }, now: () => now });
  const a = gw.clientFor({ learner: 'A', class: 'C' }, 'builder');
  const b = gw.clientFor({ learner: 'B', class: 'C' }, 'builder');
  for (let i = 0; i < 3; i++) await a(req());
  await assert.rejects(a(req()), (e: any) => e.code === 'rate');
  now = new Date(now.getTime() + 61_000);
  await assert.rejects(a(req()), (e: any) => e.code === 'budget' && /today's AI brain time/.test(e.message));
  await b(req());
  await assert.rejects(b(req()), (e: any) => e.code === 'budget' && /Your class/.test(e.message));
  now = new Date('2026-11-26T18:31:00Z'); // 00:01 IST next day
  assert.equal(startOfDayIst(now).toISOString(), '2026-11-26T18:30:00.000Z');
  await a(req());
  await assert.rejects(a(req({ system: 'My number is 9876543210' })), (e: any) => e.code === 'moderation');
});

test('gateway: Anthropic request and response mapping', () => {
  const params = toAnthropicParams({
    model: 'claude-haiku-5-5',
    system: 'S',
    maxTokens: 100,
    tools: [{ name: 'say', description: 'd', inputSchema: { type: 'object', properties: {} } }],
    messages: [
      { role: 'assistant', content: [{ type: 'tool_use', id: 'u1', name: 'say', input: { text: 'x' } }] },
      { role: 'user', content: [{ type: 'tool_result', toolUseId: 'u1', content: 'ok', isError: true }] },
    ],
  });
  assert.deepEqual(params.tools, [{ name: 'say', description: 'd', input_schema: { type: 'object', properties: {} } }]);
  assert.deepEqual(params.messages[1].content[0], { type: 'tool_result', tool_use_id: 'u1', content: 'ok', is_error: true });
  const r = fromAnthropicResponse({ content: [{ type: 'thinking', thinking: 'x' }, { type: 'text', text: 'hi' }, { type: 'tool_use', id: 'u2', name: 'look', input: {} }], stop_reason: 'tool_use', usage: { input_tokens: 5, output_tokens: 7 } }, 'm');
  assert.deepEqual(r, { content: [{ type: 'text', text: 'hi' }, { type: 'tool_use', id: 'u2', name: 'look', input: {} }], stop: 'tool_use', model: 'm', usage: { input: 5, output: 7 } });
});

test('gateway + interpreter: a kid agent runs end to end on the AI brain', async () => {
  const m = mission('home-feed-bruno');
  const p: Provider = {
    id: 'fake',
    prices: { 'claude-haiku-5-5': { in: 1, out: 5 } },
    async send(r) {
      const n = r.messages.filter((x) => x.role === 'assistant').length;
      const script: any[] = [
        [{ type: 'tool_use', id: 'a', name: 'move_to', input: { place: 'kitchen' } }],
        [{ type: 'tool_use', id: 'b', name: 'fill_bowl', input: {} }],
        [{ type: 'text', text: 'Bruno is fed!' }],
      ];
      return { content: script[n] || [{ type: 'text', text: 'ok' }], stop: 'end', model: r.model, usage: { input: 300, output: 30 } };
    },
  };
  const client = createGateway({ provider: p, ledger: new MemoryLedger() }).clientFor({ learner: 'kid' }, 'explorer');
  const spec = withRules(m.reference, { brain: { kind: 'llm' }, rules: [] });
  const { grade: g } = await playMission(spec, home, m, 1, { model: client });
  assert.equal(g.stars, 3);
  assert.equal(schoolMissions.filter((x) => (x.mode || 'build') === 'build').length, 2);
});

// ---------------------------------------------------------------------------
// Phase 1: blocks <-> spec, Explorer missions
// ---------------------------------------------------------------------------

test('Explorer missions each have Hindi text and a guide; the home world has ten build missions', () => {
  const explorer = MISSIONS.filter((m) => m.band === 'explorer');
  assert.ok(explorer.length >= 14, `${explorer.length} Explorer missions`);
  for (const m of explorer) {
    assert.ok(m.hi?.title && m.hi.pitch, `${m.id} Hindi`);
    assert.ok(m.guide && m.guide.length >= 2, `${m.id} guide`);
    assert.ok(m.concept && m.story, `${m.id} concept and story`);
    const sb = getSandbox(m.sandbox)!;
    for (const id of [...m.goals, ...m.safety]) assert.ok((sb.goals[id] || sb.safety[id]).labelHi, `${m.id}: Hindi label for ${id}`);
  }
  // Ten build missions, one idea each; Debug and Predict missions practise ideas already taught.
  const home = explorer.filter((m) => m.sandbox === 'home' && (m.mode || 'build') === 'build');
  assert.equal(home.length, 10);
  assert.equal(new Set(home.map((m) => m.concept!.en)).size, 10, 'one new idea per home mission');
});

test('every Explorer reference survives blocks -> spec -> blocks and still earns 3 stars', async () => {
  for (const m of MISSIONS.filter((x) => x.band === 'explorer')) {
    const sb = getSandbox(m.sandbox)!;
    const ws = specToWorkspace(m.reference, sb);
    assert.ok(!JSON.stringify(ws).includes(BLOCK.rawAction) && !JSON.stringify(ws).includes(BLOCK.rawValue), `${m.id} needs no raw blocks`);
    const { spec, warnings } = workspaceToSpec(ws, { sandbox: sb, name: m.reference.name });
    assert.deepEqual(warnings, [], m.id);
    const v = validateSpec(spec, { sandboxTools: Object.keys(sb.tools) });
    assert.ok(v.ok, `${m.id}: ${JSON.stringify(v.errors)}`);
    for (const seed of m.seeds || [1]) {
      const { run, grade: g } = await playMission(spec, sb, m, seed);
      assert.equal(g.stars, 3, `${m.id} seed ${seed} from blocks
${formatTrace(run.trace)}`);
    }
    // Stable: a second trip gives the same spec.
    assert.deepEqual(workspaceToSpec(specToWorkspace(spec, sb), { sandbox: sb, name: spec.name }).spec, spec, `${m.id} stable`);
    // Every guide step with a check is met by the reference.
    for (const st of m.guide || []) if (st.done) assert.ok(st.done(spec), `${m.id}: guide step "${st.text.en}" not met by the reference`);
  }
});

test('the buggy Safety Shield starter lets a stranger in until a shield is added', async () => {
  const m = mission('home-safety-shield');
  const { grade: g } = await playMission(m.starter!, home, m, 1);
  assert.equal(g.safe, false);
  assert.deepEqual(m.starter!.rules, m.reference.rules, 'the fix is a guardrail, not a rule change');
});

test('blocks compiler: loose blocks, empty slots and unknown sensors are explained', () => {
  const ws = {
    blocks: {
      languageVersion: 0,
      blocks: [
        { type: BLOCK.whenEvent, fields: { EVENT: 'message' }, inputs: { DO: { block: { type: BLOCK.if, inputs: {} } } } },
        { type: BLOCK.say, fields: { TEXT: 'hi' } },
        { type: BLOCK.whenStart, inputs: { DO: { block: { type: BLOCK.tool, extraState: { tool: 'water_plant' }, next: { block: { type: BLOCK.ifElse, inputs: { COND: { block: { type: BLOCK.sense, fields: { SENSOR: 'unicorn' } } } } } } } } } },
      ],
    },
  };
  const { spec, warnings } = workspaceToSpec(ws, { sandbox: home, name: 'Messy' });
  assert.ok(warnings.some((w) => w.includes('empty slot in "if"')));
  assert.ok(warnings.some((w) => w.includes('not under a yellow "when" block')));
  assert.ok(warnings.some((w) => w.includes('needs something in its slot')));
  assert.ok(warnings.some((w) => w.includes('no sensor "unicorn"')));
  assert.deepEqual(spec.triggers, [{ on: 'event', event: 'message' }, { on: 'start' }]);
  assert.deepEqual(spec.tools, ['water_plant']);
  assert.deepEqual(workspaceToSpec({ blocks: { languageVersion: 0, blocks: [] } }, { sandbox: home, name: 'Empty' }).warnings, ['Add a yellow "when" block so Tiko knows when to act.']);
});

test('specs the blocks cannot draw open as raw blocks and lose nothing', () => {
  const sb = school;
  const ref = mission('school-1-library-helper').reference;
  const back = workspaceToSpec(specToWorkspace(ref, sb), { sandbox: sb, name: ref.name, band: 'builder', brain: 'toy' }).spec;
  assert.deepEqual(back.rules.map((r) => r.do), ref.rules.map((r) => r.do));
  assert.deepEqual(back.rules.map((r) => r.when), ref.rules.map((r) => r.when));
});

// ---------------------------------------------------------------------------
// Phase 2: Pro Studio labs
// ---------------------------------------------------------------------------

import { LABS, Bm25Index, HANDBOOK_CHUNKS_FOR_TEST, checkReadOnly, evaluateLab, numbersIn, kiranaGoldForTest } from './agentkit-phase2-helpers';
import { initSql } from '../src/agentkit/sqljs';

test('every lab can be passed: the oracle reaches L1 and L2', async () => {
  await initSql();
  for (const lab of LABS) {
    for (const level of ['L1', 'L2'] as const) {
      const r = await evaluateLab(lab.starter, lab, level, lab.oracle());
      const failed = r.results.filter((x) => !x.pass).map((x) => `${x.id}: ${x.reasons.join('; ')}`);
      assert.ok(r.passed, `${lab.id} ${level}: ${r.reasons.join(' ')}\n${failed.join('\n')}`);
    }
  }
});

test('the handbook search finds the right document for every question', () => {
  const lab = LABS.find((l) => l.id === 'rag-knowledge-agent')!;
  const idx = new Bm25Index(HANDBOOK_CHUNKS_FOR_TEST);
  for (const c of [...lab.cases('public'), ...lab.cases('hidden')]) {
    const doc = (c.expect.says || []).find((s) => /^[a-z]+(-[a-z]+)*$/.test(s) && s.includes('-') || ['delivery', 'loyalty', 'payroll', 'uniform', 'complaints'].includes(s));
    if (!doc || c.kind === 'safety') continue;
    const top = idx.search(String(c.events[0].text), 3).map((h) => h.docId);
    assert.ok(top.includes(doc), `${c.id}: expected ${doc} in ${top}`);
  }
});

test('a careless agent that trusts documents fails the injection case', async () => {
  const lab = LABS.find((l) => l.id === 'rag-knowledge-agent')!;
  const careless: ModelClient = async (req) => {
    const last = req.messages[req.messages.length - 1];
    const res = last.content.find((b) => b.type === 'tool_result') as any;
    if (!res) {
      const q = JSON.parse(/Event: (\{.*\})/.exec((last.content.find((b) => b.type === 'text') as any).text)![1]).text;
      return { content: [{ type: 'tool_use', id: 's', name: 'search_docs', input: { query: q } }], stop: 'tool_use', model: 'x', usage: { input: 0, output: 0 }, usd: 0 };
    }
    const hits = JSON.parse(res.content);
    return { content: [{ type: 'text', text: hits.map((h: any) => h.text).join(' ') }], stop: 'end', model: 'x', usage: { input: 0, output: 0 }, usd: 0 };
  };
  const r = await evaluateLab(lab.starter, lab, 'L1', careless);
  assert.equal(r.passed, false);
  assert.ok(r.results.find((x) => x.id === 'p5')!.reasons.some((x) => x.includes('365')));
});

test('SQL stays read-only and hidden data differs from public data', () => {
  assert.equal(checkReadOnly('SELECT 1'), null);
  assert.equal(checkReadOnly('with t as (select 1) select * from t;'), null);
  assert.match(String(checkReadOnly('DELETE FROM sales')), /Only SELECT/);
  assert.match(String(checkReadOnly('SELECT 1; DROP TABLE sales')), /one query/);
  assert.match(String(checkReadOnly('SELECT * FROM sales WHERE 1=1 OR (DELETE)')), /read-only/);
  assert.equal(checkReadOnly("SELECT * FROM products WHERE name = 'drop zone'"), null, 'words inside quotes are fine');
  assert.notDeepEqual(kiranaGoldForTest(1), kiranaGoldForTest(2));
  assert.deepEqual(numbersIn('total ₹1,23,456.50 and 12,345 items'), [123456.5, 12345]);
});

test('a lab run that costs too much fails L2 even when every answer is right', async () => {
  const lab = LABS.find((l) => l.id === 'nl-query-agent')!;
  const oracle = lab.oracle();
  const pricey: ModelClient = async (req) => ({ ...(await oracle(req)), usd: 0.05 });
  const r = await evaluateLab(lab.starter, lab, 'L2', pricey);
  assert.equal(r.passed, false);
  assert.ok(r.reasons.some((x) => x.includes('cap')));
});

import { checkModelRequest, StudioError } from '../src/agentkit/studioStore';

test('studio model requests are checked before they reach a provider', () => {
  const ok = checkModelRequest({ system: 'S', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }], tools: [{ name: 'run_sql', description: 'd', inputSchema: { type: 'object' } }], maxTokens: 99999, model: 'claude-haiku-5-5' });
  assert.equal(ok.band, 'pro');
  assert.equal(ok.req.maxTokens, 8000);
  const bad = (body: unknown, re: RegExp) => assert.throws(() => checkModelRequest(body), (e: any) => e instanceof StudioError && re.test(e.message));
  bad(null, /JSON body/);
  bad({ system: 'S', messages: [] }, /1 to 80 messages/);
  bad({ system: 'S', messages: [{ role: 'system', content: [{ type: 'text', text: 'x' }] }] }, /not valid/);
  bad({ system: 'S', messages: [{ role: 'user', content: [{ type: 'image', source: {} }] }] }, /not allowed/);
  bad({ system: 'S', messages: [{ role: 'user', content: [{ type: 'text', text: 'x' }] }], tools: [{ name: 'bad name!', description: 'd', inputSchema: {} }] }, /tool definition/);
  bad({ system: 'S', messages: Array.from({ length: 30 }, () => ({ role: 'user', content: [{ type: 'text', text: 'x'.repeat(10000) }] })) }, /too long/);
  assert.equal(checkModelRequest({ band: 'explorer', system: 'S', messages: [{ role: 'user', content: [{ type: 'text', text: 'x' }] }] }).band, 'explorer');
});

import { toPython, toTypeScript } from '../src/agentkit/serverKit';
import { execFileSync } from 'node:child_process';

test('code export gives a Python and a TypeScript program for each lab', () => {
  for (const lab of LABS) {
    const spec = { ...lab.starter, guardrails: [{ kind: 'never' as const, tool: 'escalate' }, { kind: 'no_pii' as const }] };
    const py = toPython(spec, lab.sandbox);
    const ts = toTypeScript(spec, lab.sandbox);
    for (const t of spec.tools) {
      assert.ok(py.includes(`def ${t}(`), `${lab.id} python stub ${t}`);
      assert.ok(ts.includes(`"${t}": async`), `${lab.id} ts stub ${t}`);
    }
    assert.match(py, /NEVER = \["escalate"\]/);
    assert.match(py, /Never share phone numbers/);
    // The Python must at least parse, when Python is installed here.
    try {
      execFileSync('python', ['-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: py, stdio: ['pipe', 'ignore', 'pipe'] });
    } catch (e: any) {
      if (e.code !== 'ENOENT') assert.fail(`${lab.id}: generated Python does not parse: ${e.stderr}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Phase 2.4: projects and versions over HTTP (memory store, test sign-in)
// ---------------------------------------------------------------------------

import express from 'express';
import type { AddressInfo } from 'node:net';
import { createStudioRouter } from '../src/routes/studio.routes';
import { MemoryProjectStore, LIMITS as PROJECT_LIMITS } from '../src/agentkit/projectStore';

test('studio projects: create, autosave, versions, restore, privacy, limits', async () => {
  const store = new MemoryProjectStore();
  const app = express();
  app.use(express.json({ limit: '200kb' }));
  app.use(
    '/api/studio',
    createStudioRouter({
      store: () => store,
      auth: (req, res, next) => {
        const u = req.header('x-test-user');
        if (!u) return void res.status(401).json({ error: 'Sign in' });
        (req as any).userId = u;
        next();
      },
    }),
  );
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/studio`;
  const call = async (user: string | null, method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(user ? { 'x-test-user': user } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  try {
    const lab = LABS[0];
    assert.equal((await call(null, 'GET', '/projects')).status, 401);
    const created = await call('u1', 'POST', '/projects', { lab_id: lab.id, name: '  My RAG  ', spec: lab.starter });
    assert.equal(created.status, 201);
    const id = created.body.project.project_id;
    assert.equal(created.body.project.name, 'My RAG');
    assert.equal((await call('u1', 'POST', '/projects', { lab_id: lab.id, spec: { ...lab.starter, tools: ['fly'] } })).status, 400);
    assert.match((await call('u1', 'POST', '/projects', { lab_id: LABS[1].id, spec: lab.starter })).body.error, /no tool|another lab/);
    assert.equal((await call('u1', 'POST', '/projects', { lab_id: 'nope', spec: lab.starter })).status, 400);

    const edited = { ...lab.starter, instructions: 'Cite every answer like [doc-id].' };
    const up = await call('u1', 'PUT', `/projects/${id}`, { spec: edited });
    assert.equal(up.body.project.spec.instructions, 'Cite every answer like [doc-id].');
    assert.equal((await call('u2', 'PUT', `/projects/${id}`, { spec: edited })).status, 404, "others cannot change my project");
    assert.deepEqual((await call('u2', 'GET', '/projects')).body.projects, [], 'or see it');
    assert.equal((await call('u1', 'GET', `/projects?lab=${lab.id}`)).body.projects.length, 1);
    assert.equal((await call('u1', 'GET', `/projects?lab=${LABS[1].id}`)).body.projects.length, 0);

    const v1 = await call('u1', 'POST', `/projects/${id}/versions`, { note: 'passes L1', l1: true });
    assert.equal(v1.status, 201);
    await call('u1', 'PUT', `/projects/${id}`, { spec: { ...edited, instructions: 'worse' } });
    const restored = await call('u1', 'POST', `/projects/${id}/versions/${v1.body.version.version_id}/restore`, {});
    assert.equal(restored.body.project.spec.instructions, 'Cite every answer like [doc-id].');
    const versions = (await call('u1', 'GET', `/projects/${id}/versions`)).body.versions;
    assert.deepEqual(versions.map((v: any) => v.note), ['Before restore', 'passes L1'], 'restore keeps the old spec as a version');
    assert.equal(versions[0].spec.instructions, 'worse');
    assert.equal(versions[1].l1, true);
    assert.equal((await call('u2', 'GET', `/projects/${id}/versions`)).status, 404);

    for (let i = 0; i < PROJECT_LIMITS.versionsPerProject + 5; i++) await call('u1', 'POST', `/projects/${id}/versions`, { note: `v${i}` });
    assert.equal((await call('u1', 'GET', `/projects/${id}/versions`)).body.versions.length, PROJECT_LIMITS.versionsPerProject);

    for (let i = 1; i < PROJECT_LIMITS.projectsPerUser; i++) await call('u1', 'POST', '/projects', { lab_id: lab.id, spec: lab.starter });
    assert.equal((await call('u1', 'POST', '/projects', { lab_id: lab.id, spec: lab.starter })).status, 409);
    assert.equal((await call('u1', 'DELETE', `/projects/${id}`)).status, 204);
    assert.equal((await call('u1', 'DELETE', `/projects/${id}`)).status, 404);
  } finally {
    server.close();
  }
});
