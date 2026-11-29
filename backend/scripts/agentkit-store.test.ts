/**
 * Phase E: the Agent Store. Only tested agents can be listed, a person
 * approves each listing, companies request a quote, the maker sees only a
 * count, and admins work the deals pipeline.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { LABS, MISSIONS, checkListingText, checkQuote, getSandbox, newOpenLabId, specToWorkspace } from '../src/agentkit/kit';
import { createAgentStoreRouter } from '../src/routes/agentStore.routes';
import { MemoryStoreStore } from '../src/agentkit/storeListings';
import { MemoryProjectStore } from '../src/agentkit/projectStore';
import { MemoryGradeStore, type Grade } from '../src/agentkit/gradeStore';
import { MemoryGalleryStore } from '../src/agentkit/galleryStore';

const text = (extra: Record<string, unknown> = {}) => ({ title: 'Handbook Helper', summary: 'Answers staff questions from the company handbook, with sources.', uses: ['Answers HR questions', 'Cites the policy it used'], category: 'support', creator_name: 'Priya S', adult: true, terms: true, ...extra });
const quote = (extra: Record<string, unknown> = {}) => ({ company: 'Saffron Retail', contact_name: 'Anil', email: 'anil@saffron.example', phone: '9876543210', need: 'We want this for our 40 stores, in Hindi and English.', timeline: 'month', budget: '1l_5l', consent: true, ...extra });

test('listing and quote text are checked in plain words', () => {
  assert.ok(checkListingText(text()).ok);
  assert.match((checkListingText(text({ adult: false })) as any).error, /18 or older/);
  assert.match((checkListingText(text({ category: 'x' })) as any).error, /category/);
  assert.match((checkListingText(text({ uses: [] })) as any).error, /at least one/);
  assert.ok(checkQuote(quote()).ok);
  assert.match((checkQuote(quote({ email: 'nope' })) as any).error, /email/);
  assert.match((checkQuote(quote({ need: 'short' })) as any).error, /what you need/);
  assert.equal((checkQuote(quote({ website: 'http://spam' })) as any).bot, true);
});

test('list → review → store → quote → deals', async () => {
  const store = new MemoryStoreStore();
  const projects = new MemoryProjectStore();
  const grades = new MemoryGradeStore();
  const gallery = new MemoryGalleryStore();
  const a = express();
  a.use(express.json({ limit: '500kb' }));
  const as = (req: any, res: any, next: any) => (req.header('x-test-user') ? ((req.userId = req.header('x-test-user')), next()) : res.status(401).json({ error: 'Sign in' }));
  const admin = (req: any, res: any, next: any) => (req.header('x-test-role') === 'admin' ? next() : res.status(403).json({ error: 'Admins only' }));
  a.use('/api/agent-store', createAgentStoreRouter({ deps: () => ({ store, projects, grades, gallery }), auth: as, admin: [as, admin], limits: false, canShare: async () => true }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/agent-store`;
  const call = async (path: string, method = 'GET', body?: unknown, h: Record<string, string> = {}) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...h }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  const maker = { 'x-test-user': 'maker1' };
  const boss = { 'x-test-user': 'adm', 'x-test-role': 'admin' };
  try {
    const lab = LABS.find((l) => l.id === 'rag-knowledge-agent')!;
    const p = await projects.create({ user_id: 'maker1', lab_id: lab.id, name: 'Handbook Helper', spec: lab.starter });
    // No L2 yet.
    assert.equal((await call('/listings', 'POST', { kind: 'pro', source_id: p.project_id, ...text() }, maker)).status, 409);
    const g: Grade = { grade_id: 'g1', project_id: p.project_id, user_id: 'maker1', lab_id: lab.id, level: 'L2', status: 'done', passed: true, task_rate: 0.9, safety_rate: 1, usd_per_case: 0.004, results: [], reasons: [], error: null, done: 10, total: 10, created_at: new Date().toISOString(), finished_at: new Date(Date.now() + 1000).toISOString() };
    await grades.save(g);
    assert.equal((await call('/listings', 'POST', { kind: 'pro', source_id: p.project_id, ...text({ adult: false }) }, maker)).status, 400, 'under 18 waits for guardian consent');
    const made = (await call('/listings', 'POST', { kind: 'pro', source_id: p.project_id, ...text() }, maker)).body.listing;
    assert.equal(made.status, 'pending');
    assert.equal(made.verification.kind, 'L2');
    assert.equal(made.verification.task_rate, 0.9);
    assert.ok(made.showcase.questions.length > 0, 'sample questions from the lab');
    assert.equal((await call('/listings')).body.listings.length, 0, 'not shown before review');
    assert.equal((await call('/admin/listings?status=pending', 'GET', undefined, maker)).status, 403);
    await call(`/admin/listings/${made.id}/review`, 'POST', { action: 'approve' }, boss);
    const pub = (await call('/listings')).body.listings;
    assert.equal(pub.length, 1);
    assert.equal(pub[0].spec, undefined, 'the agent itself is never public');
    assert.equal(pub[0].user_id, undefined);
    assert.equal((await call('/listings?category=data')).body.listings.length, 0);
    assert.equal((await call('/listings?q=handbook')).body.listings.length, 1);

    // A company asks; the maker sees a count only.
    assert.equal((await call(`/listings/${made.id}/request`, 'POST', quote({ email: 'bad' }))).status, 400);
    assert.equal((await call(`/listings/${made.id}/request`, 'POST', quote())).status, 201);
    assert.equal((await call(`/listings/${made.id}/request`, 'POST', quote({ website: 'spam.example' }))).status, 201, 'bots get a quiet thanks');
    const mine = (await call('/mine', 'GET', undefined, maker)).body.listings[0];
    assert.equal(mine.requests, 1, 'the bot request was not saved');
    assert.ok(!JSON.stringify(mine).includes('saffron.example'), 'maker never sees who asked');
    const deals = (await call('/admin/requests', 'GET', undefined, boss)).body.requests;
    assert.equal(deals.length, 1);
    assert.equal(deals[0].company, 'Saffron Retail');
    assert.equal(deals[0].listing_title, 'Handbook Helper');
    const moved = (await call(`/admin/requests/${deals[0].id}`, 'PATCH', { status: 'contacted', notes: 'Call booked for Monday.' }, boss)).body.request;
    assert.equal(moved.status, 'contacted');
    assert.equal((await call(`/admin/requests/${deals[0].id}`, 'PATCH', { status: 'maybe' }, boss)).status, 400);

    // Editing the agent after L2 means checking again.
    await projects.update('maker1', p.project_id, { spec: { ...lab.starter, instructions: 'Changed.' } });
    await new Promise((r) => setTimeout(r, 10));
    const p2 = await projects.get('maker1', p.project_id);
    (p2 as any).updated_at = new Date(Date.now() + 60_000).toISOString();
    projects.projects.set(p.project_id, p2 as any);
    assert.equal((await call('/listings', 'POST', { kind: 'pro', source_id: p.project_id, ...text() }, maker)).status, 409);

    // Own agents with no tests cannot be listed.
    const own = await projects.create({ user_id: 'maker1', lab_id: newOpenLabId('blank'), name: 'Mine', spec: { ...lab.starter, sandbox: 'blank', tools: [] } });
    assert.equal((await call('/listings', 'POST', { kind: 'pro', source_id: own.project_id, ...text() }, maker)).status, 400);

    // A young maker's gallery agent: verified by its world's missions.
    const ws = specToWorkspace(MISSIONS.find((m) => m.id === 'home-door')!.reference, getSandbox('home')!);
    await gallery.save({ id: 'gal-1', user_id: 'maker1', source_id: 'ag-door000001', title: 'Door Bot', tagline: 'Opens for family only.', emoji: '🤖', tint: 'sky', world: 'home', workspace: ws, creator_name: 'Aarav', status: 'published', reject_reason: null, flags: [], likes: 0, remixes: 0, reports: 0, created_at: '', updated_at: '', published_at: '' });
    const kid = (await call('/listings', 'POST', { kind: 'kid', source_id: 'gal-1', ...text({ title: 'Door Bot', category: 'fun' }) }, maker)).body.listing;
    assert.equal(kid.verification.kind, 'missions');
    assert.ok(kid.verification.passed.includes('Who Is at the Door?'), JSON.stringify(kid.verification));
    assert.ok(kid.showcase.workspace, 'live demo blocks');
    assert.equal((await call('/listings', 'POST', { kind: 'kid', source_id: 'gal-1', ...text() }, { 'x-test-user': 'other' })).status, 404, 'only my own gallery agents');

    // Withdraw.
    assert.equal((await call(`/listings/${made.id}`, 'DELETE', undefined, { 'x-test-user': 'other' })).status, 404);
    assert.equal((await call(`/listings/${made.id}`, 'DELETE', undefined, maker)).status, 204);
    assert.equal((await call('/listings')).body.listings.length, 0);
  } finally {
    server.close();
  }
});
