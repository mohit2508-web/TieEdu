/**
 * Phase 4 part 2: teaching material and the placement test.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { CONCEPTS, MISSIONS, PLACEMENT, ROLE_BADGES, UNITS, agentCards, conceptOf, lessonFor, scorePlacement } from '../src/agentkit/kit';
import { createClassroomRouter } from '../src/routes/classroom.routes';
import { MemoryClassStore } from '../src/agentkit/classStore';

test('every mission has a full lesson whose answer key reads as words', () => {
  const inUnits = UNITS.flatMap((u) => u.missions);
  assert.deepEqual([...inUnits].sort(), MISSIONS.map((m) => m.id).sort(), 'every mission sits in exactly one unit');
  for (const m of MISSIONS) {
    const l = lessonFor(m.id);
    assert.ok(l, m.id);
    assert.ok(CONCEPTS[conceptOf(m)], `${m.id}: concept "${conceptOf(m)}" has notes`);
    assert.equal(l.sections.reduce((n, s) => n + s.minutes, 0), 40, 'one 40-minute period');
    assert.ok(l.answerKey.length >= 2, m.id);
    const text = l.answerKey.map((w) => w.text).join('\n');
    assert.doesNotMatch(text, /\{\{|undefined|\[object|state\.|event\.|_/, `${m.id} answer key:\n${text}`);
    assert.ok(l.goals.length && l.goals.every((g) => g.en && g.hi));
  }
  for (const [name, c] of Object.entries(CONCEPTS)) {
    assert.ok(c.exit.answer >= 0 && c.exit.answer < c.exit.options.length, name);
    assert.ok(c.exit.options.every((o) => o.en && o.hi) && c.idea.hi && c.warmUpQuestion.hi, `${name} has Hindi for children`);
  }
});

test('Unplugged Kit: cards for every unit, five roles', () => {
  for (const u of UNITS) {
    const cards = agentCards(u.id);
    for (const kind of ['when', 'tool', 'talk', 'shield'] as const) assert.ok(cards.some((c) => c.kind === kind), `${u.id} has ${kind} cards`);
    assert.ok(cards.every((c) => c.title.en && c.title.hi), u.id);
    assert.equal(u.board.cells.length, 4);
  }
  assert.equal(ROLE_BADGES.length, 5);
});

test('placement test bands', () => {
  const right = Object.fromEntries(PLACEMENT.map((q) => [q.id, q.answer]));
  const wrong = Object.fromEntries(PLACEMENT.map((q) => [q.id, (q.answer + 1) % q.options.length]));
  assert.deepEqual(scorePlacement(right), { band: 'maker', scores: { explorer: 4, builder: 4, maker: 4 }, start: 'helpdesk-1-ask-the-handbook' });
  assert.deepEqual(scorePlacement(wrong)?.band, 'explorer');
  assert.equal(scorePlacement(wrong)?.start, 'home-hello');
  const explorerOnly = { ...wrong, ...Object.fromEntries(PLACEMENT.filter((q) => q.band === 'explorer').map((q) => [q.id, q.answer])) };
  assert.equal(scorePlacement(explorerOnly)?.band, 'explorer');
  assert.equal(scorePlacement(explorerOnly)?.start, 'home-door', 'strong explorers skip the basics');
  const makerOnly = { ...wrong, ...Object.fromEntries(PLACEMENT.filter((q) => q.band === 'maker').map((q) => [q.id, q.answer])) };
  assert.equal(scorePlacement(makerOnly)?.band, 'explorer', 'bands build on each other');
  assert.equal(scorePlacement({ ...right, e1: undefined }), null);
  assert.equal(scorePlacement({ ...right, e1: 9 }), null);
  assert.equal(scorePlacement('nope'), null);
});

test('a class child takes the test; the teacher sees the band', async () => {
  const store = new MemoryClassStore();
  const a = express();
  a.use(express.json());
  a.use('/api/classroom', createClassroomRouter({ store: () => store, limits: false, auth: (req: any, _res, next) => ((req.userId = 't1'), next()) }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/classroom`;
  const call = async (path: string, method = 'GET', body?: unknown, h: Record<string, string> = {}) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...h }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  try {
    const c = (await call('/classes', 'POST', { name: 'Class 6A', grade: 6 })).body.class;
    const [kid] = (await call(`/classes/${c.class_id}/students`, 'POST', { names: ['Riya'] })).body.students;
    const { token } = (await call('/join/login', 'POST', { code: c.code, student_id: kid.student_id, pictures: kid.pictures })).body;
    const h = { 'x-class-token': token };
    assert.equal((await call('/me/placement', 'POST', { answers: { e1: 1 } }, h)).status, 400);
    assert.equal((await call('/me/placement', 'POST', { answers: {} })).status, 401);
    const answers = Object.fromEntries(PLACEMENT.map((q) => [q.id, q.band === 'maker' ? 0 : q.answer]));
    assert.equal((await call('/me/placement', 'POST', { answers }, h)).body.placement.band, 'builder');
    const view = (await call(`/classes/${c.class_id}`)).body;
    assert.equal(view.students[0].placement.band, 'builder');
    assert.deepEqual(view.students[0].placement.scores, { explorer: 4, builder: 4, maker: 0 });
  } finally {
    server.close();
  }
});
