/**
 * Phase B part 2: a Pro agent of your own (open labs). Ids resolve to a lab
 * with no tests, the blank world takes custom HTTP tools, projects save on
 * open ids, and grading says plainly there is nothing to check.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { OPEN_WORLDS, getLab, isOpenLabId, newOpenLabId, openLab, starter } from '../src/agentkit/kit';
import { createStudioRouter } from '../src/routes/studio.routes';
import { MemoryProjectStore } from '../src/agentkit/projectStore';
import { MemoryGradeStore } from '../src/agentkit/gradeStore';

test('open lab ids resolve to labs with no tests', () => {
  const id = newOpenLabId('blank');
  assert.ok(isOpenLabId(id), id);
  const lab = getLab(id)!;
  assert.equal(lab.sandbox.id, 'blank');
  assert.equal(lab.cases('public').length + lab.hiddenCount, 0);
  assert.deepEqual(lab.tools, []);
  assert.equal(getLab('open-kirana-abc123')!.needsSql, true);
  assert.equal(getLab('open-knowledge-abc123')!.files, 'docs');
  assert.equal(openLab('open-home-abc123'), undefined, 'kids worlds are not Pro worlds');
  assert.equal(getLab('open-nowhere-abc123'), undefined);
  assert.equal(getLab('open-blank-x'), undefined, 'suffix too short');
  assert.ok(OPEN_WORLDS.length >= 9 && OPEN_WORLDS[0].sandbox.id === 'blank');
});

test('own agents save as projects; grading says there is nothing to check', async () => {
  const projects = new MemoryProjectStore();
  const grades = new MemoryGradeStore();
  const a = express();
  a.use(express.json({ limit: '500kb' }));
  a.use(
    '/api/studio',
    createStudioRouter({
      store: () => projects,
      grades: () => ({ projects, grades, model: async () => ({ content: [{ type: 'text', text: 'hi' }], stop: 'end', model: 'x', usage: { input: 0, output: 0 }, usd: 0 }) }),
      auth: (req: any, _res: any, next: any) => ((req.userId = 'pro1'), next()),
    }),
  );
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/studio`;
  const call = async (path: string, method = 'GET', body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  try {
    const id = newOpenLabId('blank');
    const spec = {
      ...starter('Weather bot', 'blank', ['get_weather'], 'Answer weather questions with the tool.'),
      customTools: [{ name: 'get_weather', description: 'Weather for a city.', method: 'GET', url: 'https://api.example.com/weather/{city}', params: { city: { type: 'string', in: 'path', required: true, description: 'City name' } } }],
    };
    const made = await call('/projects', 'POST', { lab_id: id, name: 'Weather bot', spec });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    const all = (await call('/projects?lab=')).body.projects;
    assert.ok(all.some((p: any) => p.lab_id === id && p.name === 'Weather bot'), 'listed with every project');
    const g = await call(`/projects/${made.body.project.project_id}/grades`, 'POST', { level: 'L1' });
    assert.equal(g.status, 400);
    assert.match(g.body.error, /no lab tests/);
    assert.equal((await call('/projects', 'POST', { lab_id: 'open-nowhere-abc123', name: 'x', spec })).status, 400);
    assert.equal((await call(`/projects/${made.body.project.project_id}`, 'DELETE')).status, 204);
  } finally {
    server.close();
  }
});
