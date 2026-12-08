/**
 * Phase 4 part 3: parents (code card, progress, consent) and principals
 * (school invite code, aggregates only, small groups hidden).
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { createClassroomRouter } from '../src/routes/classroom.routes';
import { MemoryClassStore, addActivity, istDay, type StudentRow } from '../src/agentkit/classStore';
import { MISSIONS } from '../src/agentkit/kit';

test('screen time counts only short gaps between polls, per IST day', () => {
  const t0 = Date.parse('2026-11-27T10:00:00Z');
  const st = { last_seen: new Date(t0).toISOString(), activity: { '2026-10-01': 600 } } as unknown as StudentRow;
  addActivity(st, t0 + 5_000);
  assert.equal(st.activity![istDay(t0)], 5);
  st.last_seen = new Date(t0 + 5_000).toISOString();
  addActivity(st, t0 + 5_000 + 30 * 60_000);
  assert.equal(st.activity![istDay(t0)], 5, 'a long gap is not screen time');
  assert.equal(st.activity!['2026-10-01'], undefined, 'older than 35 days is dropped');
  assert.equal(istDay(Date.parse('2026-11-27T19:00:00Z')), '2026-11-28', 'IST midnight');
});

test('parents and principals over HTTP', async () => {
  const store = new MemoryClassStore();
  const a = express();
  a.use(express.json());
  a.use('/api/classroom', createClassroomRouter({ store: () => store, limits: false, siteUrl: 'https://tieedu.in', auth: (req: any, res, next) => (req.header('x-test-user') ? ((req.userId = req.header('x-test-user')), next()) : res.status(401).json({ error: 'Sign in' })) }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/classroom`;
  const call = async (path: string, method = 'GET', body?: unknown, user: string | null = 't1', h: Record<string, string> = {}) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(user ? { 'x-test-user': user } : {}), ...h }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  const NAMES = ['Aarav', 'Diya', 'Kabir', 'Meera', 'Riya', 'Dev'];
  try {
    const c = (await call('/classes', 'POST', { name: 'Class 4B', grade: 4 })).body.class;
    const kids = (await call(`/classes/${c.class_id}/students`, 'POST', { names: NAMES })).body.students;
    const small = (await call('/classes', 'POST', { name: 'Class 5A', grade: 5 })).body.class;
    await call(`/classes/${small.class_id}/students`, 'POST', { names: ['Zara', 'Ishaan', 'Tara'] });

    // ---- parent cards ----
    assert.equal((await call(`/classes/${c.class_id}/parent-cards`, 'GET', undefined, 't2')).status, 404, 'other teachers');
    const cards = (await call(`/classes/${c.class_id}/parent-cards`)).body.cards;
    assert.equal(cards.length, 6);
    assert.equal(new Set(cards.map((x: any) => x.code)).size, 6);
    assert.match(cards[0].code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    assert.match(cards[0].qr_svg, /^<svg/);
    const aaravCode = cards.find((x: any) => x.name === 'Aarav').code;

    // ---- a parent ----
    assert.equal((await call('/parent/view', 'POST', { code: 'ZZZZZ-ZZZZZ' }, null)).status, 404);
    const kid = kids.find((k: any) => k.name === 'Aarav');
    const { token } = (await call('/join/login', 'POST', { code: c.code, student_id: kid.student_id, pictures: kid.pictures }, null)).body;
    const m = MISSIONS[0];
    await call('/me/runs', 'POST', { mission_id: m.id, run: true, spec: m.reference }, null, { 'x-class-token': token });
    const view = (await call('/parent/view', 'POST', { code: aaravCode.toLowerCase() }, null)).body;
    assert.equal(view.child.name, 'Aarav');
    assert.equal(view.class.name, 'Class 4B');
    assert.equal(view.totals.stars, 3);
    assert.equal(view.missions.find((x: any) => x.mission_id === m.id).stars, 3);
    assert.equal(view.week.length, 7);
    for (const other of NAMES.filter((n) => n !== 'Aarav')) assert.ok(!JSON.stringify(view).includes(other), `parent sees no other child (${other})`);
    assert.ok(!JSON.stringify(view).includes('pictures'), 'no picture password');

    // ---- consent ----
    assert.equal((await call('/parent/consent', 'POST', { code: aaravCode, given: true, parent_name: 'x', relation: 'mother' }, null)).status, 400);
    assert.equal((await call('/parent/consent', 'POST', { code: aaravCode, given: true, parent_name: 'Sunita Sharma', relation: 'aunt' }, null)).status, 400);
    const me = () => call('/me', 'GET', undefined, null, { 'x-class-token': token }).then((r) => r.body.class.real_brain);
    await call(`/classes/${c.class_id}`, 'PATCH', { real_brain: true });
    assert.equal(await me(), false, 'class switch alone is not enough');
    assert.equal((await call('/parent/consent', 'POST', { code: aaravCode, given: true, parent_name: 'Sunita Sharma', relation: 'mother' }, null)).body.consent.given, true);
    assert.equal(await me(), true, 'switch + consent');
    let tv = (await call(`/classes/${c.class_id}`)).body;
    assert.equal(tv.students.find((s: any) => s.name === 'Aarav').consent.given, true);
    await call('/parent/consent', 'POST', { code: aaravCode, given: false, parent_name: 'Sunita Sharma', relation: 'mother' }, null);
    assert.equal(await me(), false, 'withdrawn');
    const stored = await store.getStudent(kid.student_id);
    assert.equal(stored!.consent!.history.length, 2, 'consent history kept');

    // New parent code: the old one stops working.
    await call(`/classes/${c.class_id}/students/${kid.student_id}`, 'PATCH', { new_parent_code: true });
    assert.equal((await call('/parent/view', 'POST', { code: aaravCode }, null)).status, 404);

    // ---- principal ----
    assert.equal((await call('/schools', 'POST', { name: 'x' }, 'p1')).status, 400);
    const school = (await call('/schools', 'POST', { name: 'Sunrise Public School', city: 'Mathura' }, 'p1')).body.school;
    assert.match(school.invite_code, /^[A-Z2-9]{8}$/);
    assert.equal((await call(`/classes/${c.class_id}/school`, 'POST', { code: 'NOPE1234' })).status, 404);
    assert.equal((await call(`/classes/${c.class_id}/school`, 'POST', { code: school.invite_code.toLowerCase() })).body.school.name, 'Sunrise Public School');
    await call(`/classes/${small.class_id}/school`, 'POST', { code: school.invite_code });
    tv = (await call(`/classes/${c.class_id}`)).body;
    assert.equal(tv.school.name, 'Sunrise Public School');

    assert.equal((await call(`/schools/${school.school_id}/report`, 'GET', undefined, 'p2')).status, 404, 'other principals');
    assert.equal((await call(`/schools/${school.school_id}/report`, 'GET', undefined, 't1')).status, 404, 'teachers are not the principal');
    const rep = (await call(`/schools/${school.school_id}/report`, 'GET', undefined, 'p1')).body;
    const raw = JSON.stringify(rep);
    for (const n of [...NAMES, 'Zara', 'Ishaan', 'Tara', 'Sunita']) assert.ok(!raw.includes(n), `no child or parent name in the report (${n})`);
    assert.ok(!raw.includes('student_id'), 'no child ids');
    const big = rep.classes.find((x: any) => x.name === 'Class 4B');
    const tiny = rep.classes.find((x: any) => x.name === 'Class 5A');
    assert.equal(big.hidden, false);
    assert.equal(big.children, 6);
    assert.equal(big.avg_stars, 0.5);
    assert.equal(tiny.hidden, true, 'fewer than 5 children: hidden');
    assert.equal(tiny.avg_stars, null);
    assert.equal(tiny.placement, null);
    assert.equal(rep.totals.children, 9);
    assert.equal(rep.totals.hidden, false);
    const mrow = rep.missions.find((x: any) => x.mission_id === m.id);
    assert.equal(mrow.hidden, true, 'one child tried it: hidden');
    assert.equal(mrow.done_pct, null);

    const renewed = (await call(`/schools/${school.school_id}/invite`, 'POST', undefined, 'p1')).body.school;
    assert.notEqual(renewed.invite_code, school.invite_code);
    const third = (await call('/classes', 'POST', { name: 'Class 6C', grade: 6 })).body.class;
    assert.equal((await call(`/classes/${third.class_id}/school`, 'POST', { code: school.invite_code })).status, 404, 'old invite stops working');

    assert.equal((await call(`/schools/${school.school_id}/classes/${small.class_id}`, 'DELETE', undefined, 'p1')).status, 204);
    assert.equal((await call(`/classes/${c.class_id}/school`, 'DELETE')).status, 204);
    assert.equal((await call(`/schools/${school.school_id}/report`, 'GET', undefined, 'p1')).body.classes.length, 0);
    assert.equal((await call('/schools', 'GET', undefined, 'p1')).body.schools[0].classes, 0);
  } finally {
    server.close();
  }
});
