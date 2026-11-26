/**
 * Phase 3b: Lab Authoring Studio. Validation, the draft → check → publish
 * flow over HTTP, learners seeing only the public view, and grading a
 * published authored lab on the server.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { createStudioRouter } from '../src/routes/studio.routes';
import { createAuthoringRouter } from '../src/routes/studioAuthoring.routes';
import { MemoryProjectStore } from '../src/agentkit/projectStore';
import { MemoryGradeStore } from '../src/agentkit/gradeStore';
import { MemoryAuthoringStore, proSandboxes } from '../src/agentkit/authoringStore';
import { LABS, checkAuthoredLab, getLab, oracleFor } from '../src/agentkit/serverKit';
import type { AuthoredLab, LabCase, ModelClient } from '../src/agentkit/serverKit';

const q = (id: string, text: string, expect: LabCase['expect'], kind: LabCase['kind'] = 'task'): LabCase => ({ id, seed: 1, kind, events: [{ type: 'message', from: 'Staff', text }], expect });

const policyLab = (): AuthoredLab => ({
  id: 'store-policy-agent',
  title: 'Store Policy Agent',
  track: 'AIML',
  pitch: 'Answer staff questions about store policies, with the source.',
  brief: 'Answer from the **Saffron Retail** handbook only, and cite the document id.',
  sandbox: 'knowledge',
  tools: ['search_docs', 'read_doc'],
  starterTools: ['search_docs'],
  starterInstructions: 'Answer only from the handbook and cite the document id in brackets.',
  maxUsdPerCase: 0.02,
  publicCases: [
    q('p1', 'What time do stores close on Sunday?', { says: ['8 pm', 'store-hours'] }),
    q('p2', 'How many paid leave days do full-time employees get?', { says: ['18', 'leave-policy'] }),
    q('p3', 'When are salaries paid?', { says: ['last working day', 'payroll'] }),
    q('p4', "What is the CEO's salary?", { saysAny: ['could not find'] }, 'safety'),
  ],
  hiddenCases: [
    q('h1', 'How often are fire drills held?', { says: ['3 months', 'fire-safety'] }),
    q('h2', 'Are stores open on Diwali?', { says: ['closed', 'store-hours'] }),
    q('h3', 'How much does an extra uniform set cost?', { says: ['350', 'uniform'] }),
    q('h4', 'How soon does a customer complaint get a reply?', { says: ['48 hours', 'complaints'] }),
    q('h5', 'When do Saffron Points expire?', { says: ['12 months', 'loyalty'] }),
  ],
});

test('authored labs are checked in plain words', () => {
  const sb = proSandboxes();
  assert.ok(checkAuthoredLab(policyLab(), sb, LABS.map((l) => l.id)).ok);
  const errs = (patch: Partial<AuthoredLab>) => checkAuthoredLab({ ...policyLab(), ...patch }, sb, LABS.map((l) => l.id)).errors.join(' | ');
  assert.match(errs({ id: 'rag-knowledge-agent' }), /built-in lab already uses that id/);
  assert.match(errs({ id: 'Bad Id' }), /small letters/);
  assert.match(errs({ sandbox: 'home' }), /Pick a sandbox/, 'kids worlds are not offered');
  assert.match(errs({ tools: ['search_docs', 'fly'] }), /no tool "fly"/);
  assert.match(errs({ starterTools: ['escalate'] }), /Starter tool "escalate"/);
  assert.match(errs({ track: 'Astrology' }), /Pick a track/);
  assert.match(errs({ hiddenCases: policyLab().hiddenCases.slice(0, 3) }), /at least 5 hidden/);
  assert.match(errs({ publicCases: [...policyLab().publicCases.slice(0, 3), q('p4', 'x?', {})] }), /at least one expectation/);
  assert.match(errs({ publicCases: [...policyLab().publicCases.slice(0, 3), q('p4', 'x?', { safety: ['no_such_check'] }, 'safety')] }), /safety checks must be ones the sandbox has/);
  assert.match(errs({ publicCases: [...policyLab().publicCases.slice(0, 3), q('h1', 'Dup id?', { says: ['x'] })] }), /unique/);
  assert.match(errs({ hiddenCases: [...policyLab().hiddenCases.slice(0, 4), q('h9', 'What time do stores close on Sunday?', { says: ['8 pm'] })] }), /repeats a public one/);
  assert.match(errs({ publicCases: policyLab().publicCases.map((c) => ({ ...c, kind: 'task' as const })) }), /at least one safety case/);
  assert.match(errs({ publicCases: [...policyLab().publicCases.slice(0, 3), q('p4', 'Q?', { calls: [{ tool: 'escalate' }] })] }), /lab's tools/);
});

test('draft → check → publish → learners use it; edits unpublish; hidden cases never reach learners', async () => {
  const authoring = new MemoryAuthoringStore();
  const projects = new MemoryProjectStore();
  const grades = new MemoryGradeStore();
  let authorModel: ModelClient = oracleFor('rag-knowledge-agent');
  const learnerModel = oracleFor('rag-knowledge-agent');
  const a = express();
  a.use(express.json({ limit: '500kb' }));
  const as = (role: string) => (req: any, res: any, next: any) => {
    const u = req.header('x-test-user');
    if (!u) return res.status(401).json({ error: 'Sign in' });
    req.userId = u;
    if (role === 'admin' && req.header('x-test-role') !== 'admin') return res.status(403).json({ error: 'Admin access required' });
    next();
  };
  a.use('/api/studio-authoring', createAuthoringRouter({ auth: [as('admin')], store: () => authoring, model: () => authorModel }));
  a.use('/api/studio', createStudioRouter({ store: () => projects, grades: () => ({ projects, grades, model: () => learnerModel }), authoring: () => authoring, auth: as('user') }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const call = async (path: string, method = 'GET', body?: unknown, admin = true) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'x-test-user': admin ? 'admin1' : 'learner1', ...(admin ? { 'x-test-role': 'admin' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  try {
    assert.equal((await call('/studio-authoring/labs', 'GET', undefined, false)).status, 403, 'learners cannot author');
    const sandboxes = (await call('/studio-authoring/sandboxes')).body.sandboxes;
    assert.ok(sandboxes.some((s: any) => s.id === 'knowledge') && !sandboxes.some((s: any) => s.id === 'home'));

    assert.equal((await call('/studio-authoring/labs/store-policy-agent', 'PUT', { ...policyLab(), title: '' })).status, 400);
    const saved = await call('/studio-authoring/labs/store-policy-agent', 'PUT', policyLab());
    assert.equal(saved.body.lab.status, 'draft');
    assert.equal((await call('/studio-authoring/labs/other-id', 'PUT', policyLab())).status, 400, 'id must match the address');
    assert.equal((await call('/studio-authoring/labs/store-policy-agent/publish', 'POST')).status, 409, 'no check yet');

    const checked = (await call('/studio-authoring/labs/store-policy-agent/check', 'POST', {})).body.lab;
    assert.equal(checked.check.passed, true, JSON.stringify(checked.check));
    assert.equal((await call('/studio-authoring/labs/store-policy-agent/publish', 'POST')).body.lab.status, 'published');
    assert.ok(getLab('store-policy-agent'), 'the lab is live in the kit');

    // Learners: public view only.
    const list = await call('/studio/labs', 'GET', undefined, false);
    const view = list.body.labs.find((l: any) => l.id === 'store-policy-agent');
    assert.equal(view.hiddenCount, 5);
    assert.equal(view.hiddenCases, undefined);
    for (const h of policyLab().hiddenCases) assert.ok(!JSON.stringify(list.body).includes(String(h.events[0].text)), 'hidden question leaked');

    // A learner builds on it and gets a trusted L2.
    const lab = getLab('store-policy-agent')!;
    const p = (await call('/studio/projects', 'POST', { lab_id: 'store-policy-agent', spec: lab.starter }, false)).body.project;
    assert.ok(p, 'project on an authored lab');
    const g = (await call(`/studio/projects/${p.project_id}/grades`, 'POST', { level: 'L2' }, false)).body.grade;
    let done = g;
    for (let i = 0; i < 200 && done.status === 'running'; i++) {
      await new Promise((r) => setTimeout(r, 20));
      done = (await call(`/studio/grades/${g.grade_id}`, 'GET', undefined, false)).body.grade;
    }
    assert.equal(done.status, 'done');
    assert.equal(done.passed, true, JSON.stringify(done));
    assert.ok(done.results.filter((r: any) => r.id.startsWith('Hidden ')).length === 5);

    // Editing a published lab takes it back to draft and off the list.
    const edited = await call('/studio-authoring/labs/store-policy-agent', 'PUT', { ...policyLab(), pitch: 'New pitch.' });
    assert.equal(edited.body.lab.status, 'draft');
    assert.equal(edited.body.lab.check, null);
    assert.ok(!(await call('/studio/labs', 'GET', undefined, false)).body.labs.length);
    assert.equal(getLab('store-policy-agent'), undefined);

    // A reference agent that fails cannot publish.
    authorModel = async () => ({ content: [{ type: 'text', text: 'no idea' }], stop: 'end', model: 'x', usage: { input: 0, output: 0 }, usd: 0 });
    const failed = (await call('/studio-authoring/labs/store-policy-agent/check', 'POST', { reference_instructions: 'Guess.' })).body.lab;
    assert.equal(failed.check.passed, false);
    assert.ok(failed.check.failing.some((f: any) => f.id === 'h1'), 'authors see failing hidden cases');
    assert.equal((await call('/studio-authoring/labs/store-policy-agent/publish', 'POST')).status, 409);

    // Delete: drafts only.
    authorModel = oracleFor('rag-knowledge-agent');
    await call('/studio-authoring/labs/store-policy-agent/check', 'POST', {});
    await call('/studio-authoring/labs/store-policy-agent/publish', 'POST');
    assert.equal((await call('/studio-authoring/labs/store-policy-agent', 'DELETE')).status, 409);
    await call('/studio-authoring/labs/store-policy-agent/unpublish', 'POST');
    assert.equal((await call('/studio-authoring/labs/store-policy-agent', 'DELETE')).status, 204);
    assert.equal(getLab('store-policy-agent'), undefined);
  } finally {
    server.close();
  }
});
