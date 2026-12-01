/**
 * Phase D: the Agent Gallery. Publishing waits for a person; flags help that
 * person; likes, remixes and reports; three reports hide an item again.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { MISSIONS, getSandbox, moderationFlags, specToWorkspace, workspaceTexts, checkPublish } from '../src/agentkit/kit';
import { createGalleryRouter } from '../src/routes/gallery.routes';
import { MemoryGalleryStore } from '../src/agentkit/galleryStore';

const doorWs = () => specToWorkspace(MISSIONS.find((m) => m.id === 'home-door')!.reference, getSandbox('home')!);
const publishBody = (extra: Record<string, unknown> = {}) => ({ source_id: 'ag-0000aaaa', title: 'Door Bot', tagline: 'Opens the door for family only.', creator_name: 'Aarav', emoji: '🤖', tint: 'sky', world: 'home', workspace: doorWs(), ...extra });

test('moderation flags personal details, links and rude words', () => {
  assert.deepEqual(moderationFlags(['Call me at 9876543210']), ['phone number']);
  assert.deepEqual(moderationFlags(['visit www.example.com']), ['link']);
  assert.deepEqual(moderationFlags(['you are a chutiya']), ['rude word']);
  assert.deepEqual(moderationFlags(['Welcome home!']), []);
  assert.ok(workspaceTexts(doorWs()).some((t) => /Sorry, I can only open the door/.test(t)), 'say texts are read');
  const bad = checkPublish(publishBody({ tagline: 'Mail me: kid@example.com please' }));
  assert.ok(bad.ok && bad.item.flags.includes('email address'));
  assert.equal(checkPublish(publishBody({ workspace: { blocks: { languageVersion: 0, blocks: [] } } })).ok, false, 'no blocks, no publish');
  assert.equal(checkPublish(publishBody({ world: 'kirana' })).ok, false);
  assert.equal(checkPublish(publishBody({ tagline: 'x' })).ok, false);
});

test('publish → review → gallery, likes, remix, reports', async () => {
  const store = new MemoryGalleryStore();
  const a = express();
  a.use(express.json({ limit: '500kb' }));
  const as = (req: any, res: any, next: any) => (req.header('x-test-user') ? ((req.userId = req.header('x-test-user')), next()) : res.status(401).json({ error: 'Sign in' }));
  const admin = (req: any, res: any, next: any) => (req.header('x-test-role') === 'admin' ? next() : res.status(403).json({ error: 'Admins only' }));
  a.use('/api/gallery', createGalleryRouter({ store: () => store, auth: as, admin: [as, admin], limits: false, canShare: async () => true }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/gallery`;
  const call = async (path: string, method = 'GET', body?: unknown, h: Record<string, string> = {}) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...h }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  const kid = { 'x-test-user': 'kid1' };
  const boss = { 'x-test-user': 'adm', 'x-test-role': 'admin' };
  try {
    assert.equal((await call('', 'POST', publishBody())).status, 401, 'sign in to publish');
    const made = (await call('', 'POST', publishBody(), kid)).body.item;
    assert.equal(made.status, 'pending');
    assert.equal((await call('')).body.items.length, 0, 'not shown before review');
    assert.equal((await call(`/${made.id}`)).status, 404);
    assert.equal((await call('/admin/queue', 'GET', undefined, kid)).status, 403, 'only admins review');
    const queue = (await call('/admin/queue', 'GET', undefined, boss)).body.items;
    assert.equal(queue.length, 1);
    await call(`/admin/${made.id}/review`, 'POST', { approve: true }, boss);
    const list = (await call('')).body.items;
    assert.equal(list.length, 1);
    assert.equal(list[0].creator_name, 'Aarav');
    assert.equal(list[0].user_id, undefined, 'no owner id in public');
    assert.equal((await call('?world=city')).body.items.length, 0);
    assert.equal((await call('?q=door')).body.items.length, 1);

    // Likes toggle; remix counts.
    assert.equal((await call(`/${made.id}/like`, 'POST', undefined, { 'x-test-user': 'kid2' })).body.likes, 1);
    assert.equal((await call(`/${made.id}/like`, 'POST', undefined, { 'x-test-user': 'kid2' })).body.likes, 0);
    await call(`/${made.id}/like`, 'POST', undefined, { 'x-test-user': 'kid3' });
    assert.equal((await call(`/${made.id}/remix`, 'POST')).body.item.remixes, 1);
    assert.equal((await call('?sort=popular')).body.items[0].likes, 1);

    // Re-publishing the same agent updates the same item and sends it back for review.
    const again = (await call('', 'POST', publishBody({ tagline: 'Opens the door for family, says sorry to strangers.' }), kid)).body.item;
    assert.equal(again.id, made.id);
    assert.equal(again.status, 'pending');
    assert.equal(again.likes, 1, 'likes are kept');
    await call(`/admin/${made.id}/review`, 'POST', { approve: true }, boss);

    // Three reports hide it until reviewed.
    for (let i = 0; i < 3; i++) await call(`/${made.id}/report`, 'POST');
    assert.equal((await call('')).body.items.length, 0);
    assert.equal((await call('/admin/queue', 'GET', undefined, boss)).body.items[0].reports, 3);
    // Rejected: the maker sees why.
    await call(`/admin/${made.id}/review`, 'POST', { approve: false, reason: 'Please use a kinder message.' }, boss);
    const mine = (await call('/mine', 'GET', undefined, kid)).body.items[0];
    assert.equal(mine.status, 'rejected');
    assert.equal(mine.reject_reason, 'Please use a kinder message.');
    // Only the maker can take it down.
    assert.equal((await call(`/${made.id}`, 'DELETE', undefined, { 'x-test-user': 'kid2' })).status, 404);
    assert.equal((await call(`/${made.id}`, 'DELETE', undefined, kid)).status, 204);
  } finally {
    server.close();
  }
});
