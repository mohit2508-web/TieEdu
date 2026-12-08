/**
 * Phase 4 part 1: classrooms. Teachers make classes and add children;
 * children join with a code and three pictures; runs are scored on the
 * server; teachers see stars and who is stuck; live mode reaches children.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { createClassroomRouter } from '../src/routes/classroom.routes';
import { MemoryClassStore } from '../src/agentkit/classStore';
import { MISSIONS, cleanStudentName, isStuck, normalizeCode, scoreMission, getSandbox } from '../src/agentkit/kit';
import { signAccessToken } from '../src/middleware/auth';

test('names and codes are checked in plain words', () => {
  assert.equal(cleanStudentName('  Aarav   K ').name, 'Aarav K');
  assert.equal(cleanStudentName('Zoë').name, 'Zoë');
  assert.equal(cleanStudentName('आरव').name, 'आरव', 'Hindi names work');
  assert.match(cleanStudentName('kid@mail.com').error!, /only have letters|email/);
  assert.match(cleanStudentName('9876543210').error!, /letters/);
  assert.match(cleanStudentName('').error!, /Type a name/);
  assert.equal(normalizeCode('abc-23k'), 'ABC23K');
  assert.ok(isStuck({ stars: 0, runs: 3, hints: 0 }) && !isStuck({ stars: 1, runs: 9, hints: 9 }));
});

test('every mission reference scores 3 on the server; an empty agent scores 0', async () => {
  for (const m of MISSIONS) assert.equal(await scoreMission(m.reference, getSandbox(m.sandbox)!, m), 3, m.id);
  const m = MISSIONS[0];
  assert.equal(await scoreMission({ ...m.reference, rules: [] }, getSandbox(m.sandbox)!, m), 0);
});

test('class flow over HTTP', async () => {
  const store = new MemoryClassStore();
  const a = express();
  a.use(express.json());
  const teacher = (req: any, res: any, next: any) => {
    const u = req.header('x-test-user');
    if (!u) return res.status(401).json({ error: 'Sign in' });
    req.userId = u;
    next();
  };
  a.use('/api/classroom', createClassroomRouter({ auth: teacher, store: () => store, limits: false }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/classroom`;
  const call = async (path: string, method = 'GET', body?: unknown, h: Record<string, string> = { 'x-test-user': 't1' }) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...h }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  try {
    assert.equal((await call('/classes', 'GET', undefined, {})).status, 401);
    assert.equal((await call('/classes', 'POST', { name: '', grade: 4 })).status, 400);
    assert.equal((await call('/classes', 'POST', { name: 'Class 4B', grade: 2 })).status, 400);
    const c = (await call('/classes', 'POST', { name: 'Class 4B', grade: 4 })).body.class;
    assert.match(c.code, /^[A-HJ-NP-Z2-9]{6}$/);
    assert.equal((await call(`/classes/${c.class_id}`, 'GET', undefined, { 'x-test-user': 't2' })).status, 404, 'other teachers cannot see it');

    assert.equal((await call(`/classes/${c.class_id}/students`, 'POST', { names: ['Aarav', 'aarav'] })).status, 400, 'duplicate names');
    assert.equal((await call(`/classes/${c.class_id}/students`, 'POST', { names: ['me@x.com'] })).status, 400);
    const kids = (await call(`/classes/${c.class_id}/students`, 'POST', { names: ['Aarav', 'Diya S', 'Kabir'] })).body.students;
    assert.equal(kids.length, 3);
    assert.ok(kids.every((k: any) => k.pictures.length === 3 && new Set(k.pictures).size === 3));
    assert.equal((await call(`/classes/${c.class_id}/students`, 'POST', { names: Array.from({ length: 38 }, (_, i) => `Kid ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`) })).status, 409, '40 per class');

    // Child joins.
    const look = (await call('/join/lookup', 'POST', { code: c.code.toLowerCase().slice(0, 3) + '-' + c.code.slice(3) }, {})).body;
    assert.equal(look.class_name, 'Class 4B');
    assert.deepEqual(look.students.map((s: any) => s.name), ['Aarav', 'Diya S', 'Kabir']);
    assert.ok(!JSON.stringify(look).includes('pictures'), 'lookup never shows pictures');
    assert.equal((await call('/join/lookup', 'POST', { code: 'ZZZZZZ' }, {})).status, 404);
    const aarav = kids[0];
    const wrong = aarav.pictures.map((p: number) => (p + 1) % 12);
    assert.equal((await call('/join/login', 'POST', { code: c.code, student_id: aarav.student_id, pictures: wrong }, {})).status, 401);
    const login = (await call('/join/login', 'POST', { code: c.code, student_id: aarav.student_id, pictures: aarav.pictures }, {})).body;
    assert.ok(login.token);
    const kid = { 'x-class-token': login.token };

    // Lockout after five wrong tries; the teacher unlocks.
    const kabir = kids[2];
    for (let i = 0; i < 5; i++) await call('/join/login', 'POST', { code: c.code, student_id: kabir.student_id, pictures: kabir.pictures.map((p: number) => (p + 1) % 12) }, {});
    assert.equal((await call('/join/login', 'POST', { code: c.code, student_id: kabir.student_id, pictures: kabir.pictures }, {})).status, 423);
    assert.ok((await call(`/classes/${c.class_id}`)).body.students.find((s: any) => s.name === 'Kabir').locked);
    await call(`/classes/${c.class_id}/students/${kabir.student_id}`, 'PATCH', { unlock: true });
    assert.equal((await call('/join/login', 'POST', { code: c.code, student_id: kabir.student_id, pictures: kabir.pictures }, {})).status, 200);

    // Tokens: a main-site token is not a class token, and a class token is not a teacher.
    assert.equal((await call('/me', 'GET', undefined, { 'x-class-token': signAccessToken({ id: aarav.student_id, role: 'student' }) })).status, 401);
    assert.equal((await call('/classes', 'GET', undefined, kid)).status, 401);

    // Runs are scored on the server.
    const m = MISSIONS[0];
    const empty = { ...m.reference, rules: [] };
    for (let i = 0; i < 3; i++) assert.equal((await call('/me/runs', 'POST', { mission_id: m.id, run: true, spec: empty, work: { blocks: [] }, hints: i }, kid)).body.stars, 0);
    let view = (await call(`/classes/${c.class_id}`)).body;
    let p = view.progress.find((x: any) => x.mission_id === m.id);
    assert.ok(isStuck(p), 'stuck after three empty runs');
    assert.equal(p.work, undefined, 'the dashboard does not carry blocks');
    assert.equal((await call('/me/runs', 'POST', { mission_id: m.id, run: true, spec: { ...m.reference, sandbox: 'kirana' } }, kid)).status, 400, 'agent for another world');
    assert.equal((await call('/me/runs', 'POST', { mission_id: m.id, run: true, spec: m.reference, stars: 3 }, kid)).body.stars, 3);
    p = (await call(`/classes/${c.class_id}`)).body.progress.find((x: any) => x.mission_id === m.id);
    assert.equal(p.stars, 3);
    assert.equal(p.runs, 4);
    assert.ok(!isStuck(p));
    assert.deepEqual((await call(`/me/work/${m.id}`, 'GET', undefined, kid)).body.work, { blocks: [] });

    // Assignments and live mode reach the child; online status reaches the teacher.
    assert.equal((await call(`/classes/${c.class_id}`, 'PATCH', { assignments: [{ mission_id: 'nope' }] })).status, 400);
    await call(`/classes/${c.class_id}`, 'PATCH', { assignments: [{ mission_id: m.id, due: '2026-12-01' }], live: { mission_id: MISSIONS[1].id, paused: false }, real_brain: true });
    let home = (await call(`/me?at=${MISSIONS[1].id}`, 'GET', undefined, kid)).body;
    assert.equal(home.class.live.mission_id, MISSIONS[1].id);
    assert.equal(home.class.assignments[0].due, '2026-12-01');
    // The real brain needs the teacher's switch AND the parent's consent (DPDP Act 2023).
    assert.equal(home.class.real_brain, false, 'teacher switch alone is not enough');
    const cards = (await call(`/classes/${c.class_id}/parent-cards`)).body.cards;
    const aaravCode = cards.find((x: any) => x.name === 'Aarav').code;
    const consent = await call('/parent/consent', 'POST', { code: aaravCode, given: true, parent_name: 'Sunita Sharma', relation: 'mother' }, {});
    assert.equal(consent.body.consent.given, true);
    home = (await call(`/me?at=${MISSIONS[1].id}`, 'GET', undefined, kid)).body;
    assert.equal(home.class.real_brain, true, 'switch + consent');
    assert.equal(home.stars[m.id], 3);
    view = (await call(`/classes/${c.class_id}`)).body;
    const a1 = view.students.find((s: any) => s.name === 'Aarav');
    assert.ok(a1.online && a1.at_mission === MISSIONS[1].id);
    await call(`/classes/${c.class_id}`, 'PATCH', { live: { mission_id: MISSIONS[1].id, paused: true } });
    home = (await call('/me', 'GET', undefined, kid)).body;
    assert.equal(home.class.live.paused, true);

    // New pictures log the old ones out of new sign-ins; removing a child ends their token.
    const np = (await call(`/classes/${c.class_id}/students/${aarav.student_id}`, 'PATCH', { new_pictures: true })).body.student;
    assert.equal(np.pictures.length, 3);
    await call(`/classes/${c.class_id}/students/${aarav.student_id}`, 'DELETE');
    assert.equal((await call('/me', 'GET', undefined, kid)).status, 401);

    // Deleting the class.
    assert.equal((await call(`/classes/${c.class_id}`, 'DELETE', undefined, { 'x-test-user': 't2' })).status, 404);
    assert.equal((await call(`/classes/${c.class_id}`, 'DELETE')).status, 204);
    assert.equal((await call('/join/lookup', 'POST', { code: c.code }, {})).status, 404);
  } finally {
    server.close();
  }
});
