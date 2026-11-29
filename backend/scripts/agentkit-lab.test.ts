/**
 * W1 (AGENT_LAB_MASTER_PLAN.md): the Agent Lab account. Bands and safe names,
 * server-scored runs that pay XP once, quests, badges, device merge without
 * XP, guardian consent, and the gallery gate for children.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import {
  MISSIONS,
  displayNameChoices,
  getSandbox,
  isSafeDisplayName,
  levelFromXp,
  specToWorkspace,
  streakFrom,
  weekKey,
  dayKey,
} from '../src/agentkit/kit';
import { MemoryLabStore, recordLabRun, sharingAllowed } from '../src/agentkit/labStore';
import { createAgentLabRouter } from '../src/routes/agentLab.routes';
import { createGalleryRouter } from '../src/routes/gallery.routes';
import { MemoryGalleryStore } from '../src/agentkit/galleryStore';

const door = MISSIONS.find((m) => m.id === 'home-door')!;

test('game rules: levels, safe names, streaks, weeks', () => {
  assert.deepEqual(levelFromXp(0), { level: 1, into: 0, need: 100 });
  assert.deepEqual(levelFromXp(100), { level: 2, into: 0, need: 150 });
  assert.deepEqual(levelFromXp(260), { level: 3, into: 10, need: 200 });
  const names = displayNameChoices('u1');
  assert.equal(names.length, 6);
  assert.equal(new Set(names).size, 6);
  assert.deepEqual(displayNameChoices('u1'), names, 'stable per learner');
  assert.ok(names.every(isSafeDisplayName));
  for (const bad of ['Aarav Sharma', 'Blue', 'Blue Falcon x', '', 42, 'blue falcon']) assert.equal(isSafeDisplayName(bad), false, String(bad));
  assert.equal(streakFrom(['2026-11-27', '2026-11-28', '2026-11-29'], '2026-11-29'), 3);
  assert.equal(streakFrom(['2026-11-27', '2026-11-28'], '2026-11-29'), 2, 'yesterday still counts');
  assert.equal(streakFrom(['2026-11-26'], '2026-11-29'), 0);
  assert.equal(weekKey(Date.parse('2026-11-29T10:00:00Z')), '2026-11-23', 'Sunday belongs to the week of Monday 23rd');
  assert.equal(weekKey(Date.parse('2026-11-29T19:00:00Z')), '2026-11-30', 'after midnight in India it is Monday');
  assert.equal(dayKey(Date.parse('2026-11-29T19:00:00Z')), '2026-11-30');
});

test('runs: scored on the server, XP paid once, bad agents refused', async () => {
  const store = new MemoryLabStore();
  const d = { store };
  const r1 = await recordLabRun(d, 'k1', { mission_id: door.id, spec: door.reference });
  assert.equal(r1.stars, 3);
  assert.ok(r1.xp_gained >= 3 * 10 + 20, 'three stars and the perfect bonus');
  assert.ok(r1.new_badges.includes('first-run') && r1.new_badges.includes('first-star') && r1.new_badges.includes('perfect'));
  const r2 = await recordLabRun(d, 'k1', { mission_id: door.id, spec: door.reference });
  assert.equal(r2.best, 3);
  const starXp = [...store.xp.keys()].filter((k) => k.startsWith('star:')).length;
  assert.equal(starXp, 3, 'stars are paid once');
  assert.equal(r2.xp, await store.xpTotal('k1'));
  await assert.rejects(recordLabRun(d, 'k1', { mission_id: 'nope', spec: door.reference }), /Unknown mission/);
  await assert.rejects(recordLabRun(d, 'k1', { mission_id: door.id, spec: { hello: 1 } }), /does not fit/);
  const city = MISSIONS.find((m) => m.sandbox !== door.sandbox)!;
  await assert.rejects(recordLabRun(d, 'k1', { mission_id: city.id, spec: door.reference }), /does not fit/, 'a home agent cannot be scored on another world');
  await assert.rejects(recordLabRun(d, 'k1', { mission_id: door.id, spec: door.reference, work: 'x'.repeat(70_000) }), /too large/);
  assert.equal((await store.days('k1')).length, 1, 'the day is counted for the streak');
});

test('the account over HTTP: profile, quests, merge, consent, gallery gate', async () => {
  const store = new MemoryLabStore();
  const mails: { to: string; link: string; name: string }[] = [];
  const deps = () => ({
    store,
    agentCount: async () => 0,
    mail: async (to: string, link: string, name: string) => {
      mails.push({ to, link, name });
      return true;
    },
  });
  const gallery = new MemoryGalleryStore();
  const a = express();
  a.use(express.json({ limit: '500kb' }));
  const as = (req: any, res: any, next: any) => (req.header('x-test-user') ? ((req.userId = req.header('x-test-user')), next()) : res.status(401).json({ error: 'Sign in' }));
  a.use('/api/agentlab', createAgentLabRouter({ auth: as, deps, limits: false, siteBase: 'https://tieedu.in' }));
  a.use(
    '/api/gallery',
    createGalleryRouter({
      store: () => gallery,
      auth: as,
      limits: false,
      canShare: (u) => sharingAllowed(u, store),
      shareName: async (u) => (await store.getProfile(u))?.display_name || null,
    })
  );
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const call = async (path: string, method = 'GET', body?: unknown, user?: string) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(user ? { 'x-test-user': user } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  try {
    assert.equal((await call('/agentlab/me')).status, 401, 'signed in only');
    const me0 = (await call('/agentlab/me', 'GET', undefined, 'kid')).body;
    assert.equal(me0.profile.band, null);
    assert.equal(me0.can_share, false);
    assert.equal(me0.xp, 0);
    assert.equal(me0.name_choices.length, 6);
    assert.equal(me0.quests.daily.progress, 0);
    assert.ok(me0.quests.daily.goal >= 1 && me0.quests.weekly.goal >= 1);

    assert.equal((await call('/agentlab/me/profile', 'PUT', { band: 'grade9' }, 'kid')).status, 400);
    assert.equal((await call('/agentlab/me/profile', 'PUT', { display_name: 'Aarav Sharma' }, 'kid')).status, 400, 'no real names');
    const name = me0.name_choices[0];
    const me1 = (await call('/agentlab/me/profile', 'PUT', { band: 'explorer', display_name: name, avatar: { emoji: '🦊', tint: 'sky' } }, 'kid')).body;
    assert.equal(me1.profile.band, 'explorer');
    assert.equal(me1.profile.display_name, name);
    assert.equal(me1.profile.consent, 'none');
    assert.equal(me1.can_share, false, 'a child cannot share yet');
    assert.deepEqual(me1.name_choices, []);

    // a run moves the daily quest and shows on /me
    const run = (await call('/agentlab/me/runs', 'POST', { mission_id: door.id, spec: door.reference, work: { blocks: {} } }, 'kid')).body;
    assert.equal(run.stars, 3);
    const me2 = (await call('/agentlab/me', 'GET', undefined, 'kid')).body;
    assert.equal(me2.stars[door.id], 3);
    assert.ok(me2.xp >= 50);
    assert.ok(me2.quests.daily.progress >= 1);
    assert.equal(me2.stats.runs, 1);
    assert.ok(me2.badges.includes('perfect'));

    // device merge: stars come along, no XP for them, never lowers a score, ignores junk
    const other = MISSIONS.find((m) => m.id !== door.id)!;
    const merged = (await call('/agentlab/me/merge', 'POST', { stars: { [door.id]: 1, [other.id]: 2, 'not-a-mission': 3, x: 'y' } }, 'kid')).body;
    assert.equal(merged.merged, 1);
    assert.equal(merged.me.stars[door.id], 3, 'never lowered');
    assert.equal(merged.me.stars[other.id], 2);
    assert.equal(merged.me.xp, me2.xp, 'no XP for merged stars');

    // gallery gate: a child is stopped until a guardian says yes
    const ws = specToWorkspace(door.reference, getSandbox('home')!);
    const pub = { source_id: 'ag-0000aaaa', title: 'Door Bot', tagline: 'Opens the door for family only.', creator_name: 'Aarav Sharma', emoji: '🤖', tint: 'sky', world: 'home', workspace: ws };
    assert.equal((await call('/gallery', 'POST', pub, 'kid')).status, 403);
    assert.equal((await call('/gallery', 'POST', pub, 'nobody')).status, 403, 'no profile, no sharing');

    // consent
    assert.equal((await call('/agentlab/me/consent', 'POST', { guardian_email: 'not-an-email' }, 'kid')).status, 400);
    const sent = (await call('/agentlab/me/consent', 'POST', { guardian_email: 'Parent@Example.com' }, 'kid')).body;
    assert.equal(sent.consent, 'pending');
    assert.equal(sent.token, undefined, 'the token goes only to the guardian');
    assert.equal(mails.length, 1);
    assert.equal(mails[0].to, 'parent@example.com');
    assert.equal(mails[0].name, name);
    assert.match(mails[0].link, /^https:\/\/tieedu\.in\/agent-lab\/consent\?token=[a-f0-9]{48}$/);
    assert.equal((await call('/agentlab/me/consent', 'POST', { guardian_email: 'parent@example.com' }, 'kid')).status, 429, 'one mail per 10 minutes');
    const me3 = (await call('/agentlab/me', 'GET', undefined, 'kid')).body;
    assert.equal(me3.profile.consent, 'pending');
    assert.equal(me3.profile.guardian_email_hint, 'p•••@example.com');
    const token = mails[0].link.split('token=')[1];
    assert.equal((await call('/agentlab/consent/abc')).status, 404);
    assert.equal((await call(`/agentlab/consent/${'0'.repeat(48)}`)).status, 404);
    const info = (await call(`/agentlab/consent/${token}`)).body;
    assert.deepEqual(info, { display_name: name, band: 'explorer' });
    assert.equal((await call(`/agentlab/consent/${token}/approve`, 'POST')).status, 200);
    assert.equal((await call(`/agentlab/consent/${token}/approve`, 'POST')).status, 404, 'a link works once');
    assert.equal((await call('/agentlab/me', 'GET', undefined, 'kid')).body.can_share, true);
    assert.equal((await call('/agentlab/me/consent', 'POST', { guardian_email: 'x@example.com' }, 'kid')).status, 409);

    const item = (await call('/gallery', 'POST', pub, 'kid')).body.item;
    assert.equal(item.status, 'pending');
    assert.equal(item.creator_name, name, 'the display name is shown, never the typed real name');

    // Pro needs no guardian; moving back into a child band asks again
    const pro = (await call('/agentlab/me/profile', 'PUT', { band: 'pro' }, 'adult')).body;
    assert.equal(pro.profile.consent, 'not_needed');
    assert.equal(pro.can_share, true);
    assert.equal((await call('/agentlab/me/consent', 'POST', { guardian_email: 'x@example.com' }, 'adult')).status, 400);
    const back = (await call('/agentlab/me/profile', 'PUT', { band: 'builder' }, 'adult')).body;
    assert.equal(back.profile.consent, 'none');
    assert.equal(back.can_share, false);
    // a child moving between child bands keeps the yes
    assert.equal((await call('/agentlab/me/profile', 'PUT', { band: 'builder' }, 'kid')).body.can_share, true);

    const n1 = (await call('/agentlab/names', 'GET', undefined, 'kid')).body.names;
    const n2 = (await call('/agentlab/names?shuffle=1', 'GET', undefined, 'kid')).body.names;
    assert.equal(n1.length, 6);
    assert.notDeepEqual(n1, n2, 'shuffle gives other names');
  } finally {
    server.close();
  }
});
