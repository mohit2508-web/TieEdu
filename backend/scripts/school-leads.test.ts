/**
 * /schools demo form (SCHOOLS_LANDING_PAGE_PLAN.md §6): checked in plain
 * words, bots get a quiet thanks, the team is told, admins work the pipeline.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { MemoryLeadStore, checkLead, type SchoolLead } from '../src/schools/leads';
import { createSchoolLeadsRouter } from '../src/routes/schoolLeads.routes';

const form = (extra: Record<string, unknown> = {}) => ({
  school: 'Sunrise Public School',
  city: 'Agra',
  state: 'Uttar Pradesh',
  board: 'cbse',
  size: '800_1500',
  classes: 'Class 3–8',
  interest: 'agent_lab',
  role: 'principal',
  name: 'R. Sharma',
  phone: '+91 98765 43210',
  email: 'principal@sunrise.example',
  time: 'morning',
  message: 'We want a demo for our staff.',
  source: 'hero',
  consent: true,
  ...extra,
});

test('the demo form is checked in plain words', () => {
  assert.ok(checkLead(form()).ok);
  assert.match((checkLead(form({ school: 'ab' })) as any).error, /school/);
  assert.match((checkLead(form({ phone: '12345' })) as any).error, /10-digit/);
  assert.match((checkLead(form({ email: 'nope' })) as any).error, /email/);
  assert.ok(checkLead(form({ email: '' })).ok, 'email is optional');
  assert.match((checkLead(form({ role: 'boss' })) as any).error, /role/);
  assert.match((checkLead(form({ consent: false })) as any).error, /contact you/);
  assert.equal((checkLead(form({ website: 'http://spam' })) as any).bot, true);
  const ok = checkLead(form({ board: 'xyz', source: 'hero<script>' })) as any;
  assert.equal(ok.lead.board, 'other');
  assert.equal(ok.lead.source, 'heroscript');
});

test('form → team email → admin pipeline', async () => {
  const store = new MemoryLeadStore();
  const told: SchoolLead[] = [];
  const a = express();
  a.use(express.json());
  const admin = (req: any, res: any, next: any) => (req.header('x-test-role') === 'admin' ? next() : res.status(403).json({ error: 'Admins only' }));
  a.use('/api/school-leads', createSchoolLeadsRouter({ store: () => store, admin: [admin], limits: false, notify: async (l) => told.push(l) }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/school-leads`;
  const call = async (path: string, method = 'GET', body?: unknown, h: Record<string, string> = {}) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...h }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  const boss = { 'x-test-role': 'admin' };
  try {
    assert.equal((await call('', 'POST', form({ phone: '1' }))).status, 400);
    assert.equal((await call('', 'POST', form())).status, 201);
    assert.equal((await call('', 'POST', form({ website: 'spam.example' }))).status, 201, 'bots get a quiet thanks');
    assert.equal((await store.list()).length, 1, 'the bot lead was not saved');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(told.length, 1, 'the team is told once');
    assert.equal(told[0].school, 'Sunrise Public School');

    assert.equal((await call('/admin')).status, 403, 'only admins see leads');
    const leads = (await call('/admin', 'GET', undefined, boss)).body.leads;
    assert.equal(leads.length, 1);
    assert.equal(leads[0].status, 'new');
    const moved = (await call(`/admin/${leads[0].id}`, 'PATCH', { status: 'demo_booked', notes: 'Demo on Monday 11am.' }, boss)).body.lead;
    assert.equal(moved.status, 'demo_booked');
    assert.equal(moved.notes, 'Demo on Monday 11am.');
    assert.equal((await call(`/admin/${leads[0].id}`, 'PATCH', { status: 'maybe' }, boss)).status, 400);
    assert.equal((await call('/admin/nope', 'PATCH', { status: 'won' }, boss)).status, 404);
  } finally {
    server.close();
  }
});

test('a failing email never fails the request', async () => {
  const store = new MemoryLeadStore();
  const a = express();
  a.use(express.json());
  a.use('/api/school-leads', createSchoolLeadsRouter({ store: () => store, limits: false, notify: async () => { throw new Error('smtp down'); } }));
  const server = a.listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/school-leads`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form()) });
    assert.equal(r.status, 201);
    assert.equal((await store.list()).length, 1);
  } finally {
    server.close();
  }
});
