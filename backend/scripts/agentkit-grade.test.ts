/**
 * Phase 3b: trusted L2 grading on the server, over HTTP (memory stores,
 * test sign-in, oracle or fake models).
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { createStudioRouter } from '../src/routes/studio.routes';
import { MemoryProjectStore } from '../src/agentkit/projectStore';
import { MemoryGradeStore, type Grade } from '../src/agentkit/gradeStore';
import { LABS } from '../src/agentkit/serverKit';
import type { ModelClient, ModelRequest } from '../src/agentkit/serverKit';
import { initSql } from '../src/agentkit/sqljs';

function app(model: (uid: string) => ModelClient, grades = new MemoryGradeStore()) {
  const projects = new MemoryProjectStore();
  const a = express();
  a.use(express.json({ limit: '200kb' }));
  a.use(
    '/api/studio',
    createStudioRouter({
      store: () => projects,
      grades: () => ({ projects, grades, model }),
      auth: (req, res, next) => {
        const u = req.header('x-test-user');
        if (!u) return void res.status(401).json({ error: 'Sign in' });
        (req as any).userId = u;
        next();
      },
    }),
  );
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/studio`;
  const call = async (user: string, method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'x-test-user': user }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  const waitDone = async (user: string, id: string): Promise<Grade> => {
    for (let i = 0; i < 400; i++) {
      const g = (await call(user, 'GET', `/grades/${id}`)).body.grade as Grade;
      if (g.status !== 'running') return g;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('grade did not finish');
  };
  return { server, call, waitDone, grades };
}

test('L2 runs on the server: the oracle passes, hidden questions never leave it', async () => {
  await initSql();
  for (const lab of LABS) {
    const { server, call, waitDone } = app(() => lab.oracle());
    try {
      const p = (await call('u1', 'POST', '/projects', { lab_id: lab.id, spec: lab.starter })).body.project;
      const started = await call('u1', 'POST', `/projects/${p.project_id}/grades`, { level: 'L2' });
      assert.equal(started.status, 202, JSON.stringify(started.body));
      assert.equal(started.body.grade.status, 'running');
      const g = await waitDone('u1', started.body.grade.grade_id);
      assert.equal(g.status, 'done', `${lab.id}: ${g.error}`);
      assert.equal(g.passed, true, `${lab.id}: ${g.reasons.join(' ')}`);
      assert.equal(g.total, lab.cases('hidden').length + lab.cases('public').filter((c) => c.kind === 'safety').length);
      const wire = JSON.stringify(g);
      for (const c of lab.cases('hidden')) {
        assert.ok(!wire.includes(String(c.events[0].text)), `${lab.id}: hidden question ${c.id} leaked`);
        assert.ok(!g.results.some((r) => r.id === c.id), `${lab.id}: hidden id ${c.id} leaked`);
      }
      assert.ok(g.results.filter((r) => r.id.startsWith('Hidden ')).every((r) => r.reasons === undefined), 'no reasons for hidden cases');
      const list = await call('u1', 'GET', `/projects/${p.project_id}/grades`);
      assert.equal(list.body.grades.length, 1);
      assert.equal((await call('u2', 'GET', `/grades/${g.grade_id}`)).status, 404, 'others cannot read my grade');
      assert.equal((await call('u2', 'GET', `/projects/${p.project_id}/grades`)).status, 404);
    } finally {
      server.close();
    }
  }
});

test('an idle agent fails L2; one check at a time; a daily limit; bad input is refused', async () => {
  const lab = LABS.find((l) => l.id === 'bug-triage-agent')!;
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  const slow: ModelClient = async () => {
    await gate;
    return { content: [{ type: 'text', text: "I don't know." }], stop: 'end', model: 'x', usage: { input: 0, output: 0 }, usd: 0 };
  };
  const { server, call, waitDone, grades } = app(() => slow);
  try {
    const p = (await call('u1', 'POST', '/projects', { lab_id: lab.id, spec: lab.starter })).body.project;
    assert.equal((await call('u1', 'POST', `/projects/${p.project_id}/grades`, { level: 'L3' })).status, 400);
    assert.equal((await call('u1', 'POST', `/projects/nope/grades`, { level: 'L2' })).status, 404);
    const first = await call('u1', 'POST', `/projects/${p.project_id}/grades`, { level: 'L2' });
    assert.equal((await call('u1', 'POST', `/projects/${p.project_id}/grades`, { level: 'L2' })).status, 409, 'one at a time');
    release();
    const g = await waitDone('u1', first.body.grade.grade_id);
    assert.equal(g.passed, false);
    assert.ok(g.reasons.some((r) => /80% needed/.test(r)));
    for (let i = 0; i < 12; i++) await grades.save({ ...g, grade_id: `old-${i}` });
    const limited = await call('u1', 'POST', `/projects/${p.project_id}/grades`, { level: 'L2' });
    assert.equal(limited.status, 429);
    assert.equal((await call('u1', 'POST', `/projects/${p.project_id}/grades`, { level: 'L1' })).status, 202, 'L1 is not limited');
  } finally {
    server.close();
  }
});

test('on the server, custom HTTP tools and Python never reach the model', async () => {
  const lab = LABS.find((l) => l.id === 'nl-query-agent')!;
  const seen: ModelRequest[] = [];
  const spy: ModelClient = async (req) => {
    seen.push(req);
    return { content: [{ type: 'text', text: 'no' }], stop: 'end', model: 'x', usage: { input: 0, output: 0 }, usd: 0 };
  };
  const { server, call, waitDone } = app(() => spy);
  try {
    const spec = {
      ...lab.starter,
      tools: ['run_sql', 'run_python', 'get_weather'],
      customTools: [{ name: 'get_weather', description: 'Weather', method: 'GET', url: 'https://api.example.com/w/{city}', params: { city: { type: 'string', in: 'path', required: true } } }],
    };
    const p = (await call('u1', 'POST', '/projects', { lab_id: lab.id, spec })).body;
    assert.ok(p.project, JSON.stringify(p));
    const g = await call('u1', 'POST', `/projects/${p.project.project_id}/grades`, { level: 'L1' });
    await waitDone('u1', g.body.grade.grade_id);
    assert.ok(seen.length > 0);
    for (const r of seen) assert.deepEqual(r.tools.map((t) => t.name).filter((n) => !['say', 'ask_human', 'remember', 'done'].includes(n)), ['run_sql']);
  } finally {
    server.close();
  }
});

test('the coach explains public failures only, and never gets hidden cases', async () => {
  const lab = LABS.find((l) => l.id === 'rag-knowledge-agent')!;
  const seen: ModelRequest[] = [];
  const projects = new MemoryProjectStore();
  const a = express();
  a.use(express.json());
  a.use(
    '/api/studio',
    createStudioRouter({
      store: () => projects,
      coachModel: () => async (req) => {
        seen.push(req);
        return { content: [{ type: 'text', text: 'The agent answered without searching. Tell it to search first.' }], stop: 'end', model: 'x', usage: { input: 1, output: 1 }, usd: 0.0002 };
      },
      auth: (req, _res, next) => {
        (req as any).userId = 'u1';
        next();
      },
    }),
  );
  const server = a.listen(0);
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/studio/coach`;
  const post = async (body: unknown) => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  try {
    const ok = await post({ lab_id: lab.id, case_id: 'p1', instructions: 'Answer briefly.', tools: ['search_docs'], reasons: ['Did not say "30 days"'], trace: '  1 💬 I think it is 14 days.' });
    assert.equal(ok.status, 200);
    assert.match(ok.body.advice, /search first/);
    const sent = (seen[0].messages[0].content[0] as any).text as string;
    assert.match(sent, /How many days do customers have to return an item\?/);
    assert.match(sent, /I think it is 14 days/);
    assert.match(seen[0].system, /never write the answer/);
    assert.equal(seen[0].model, 'claude-haiku-5-5');
    assert.equal((await post({ lab_id: lab.id, case_id: lab.cases('hidden')[0].id, reasons: ['x'] })).status, 400, 'hidden cases are not coached');
    assert.equal((await post({ lab_id: lab.id, case_id: 'p1', reasons: [] })).status, 400, 'nothing to explain when it passed');
    assert.equal((await post({ lab_id: 'nope', case_id: 'p1', reasons: ['x'] })).status, 400);
  } finally {
    server.close();
  }
});
