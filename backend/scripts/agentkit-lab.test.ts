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
  missionMode,
  playMission,
  scoreMission,
  validateSpec,
  workspaceToSpec,
  AgentRun,
} from '../src/agentkit/kit';
import { LabError, MemoryLabStore, buyBotPart, labMe, recordLabRun, recordPrediction, setBot, sharingAllowed } from '../src/agentkit/labStore';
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
  const starXp = [...store.xp.keys()].filter((k) => k.startsWith('k1:star:')).length;
  assert.equal(starXp, 3, 'stars are paid once');
  const other = await recordLabRun(d, 'k2', { mission_id: door.id, spec: door.reference });
  assert.ok(other.xp_gained >= 50, 'another learner earns the same stars and XP');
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

test('Debug and Predict missions: broken starters, honest answers', async () => {
  const special = MISSIONS.filter((m) => m.mode === 'debug' || m.mode === 'predict');
  assert.ok(special.filter((m) => m.mode === 'debug').length >= 3, 'at least 3 Debug missions');
  assert.ok(special.filter((m) => m.mode === 'predict').length >= 1, 'at least 1 Predict mission');
  for (const m of special) {
    const sb = getSandbox(m.sandbox)!;
    const v = validateSpec(m.starter, { sandboxTools: Object.keys(sb.tools) });
    assert.ok(v.ok, `${m.id}: the starter is a valid agent`);
    assert.ok((await scoreMission(m.starter!, sb, m)) < 3, `${m.id}: the starter is broken (less than 3 stars)`);
    assert.equal(await scoreMission(m.reference, sb, m), 3, `${m.id}: the fix earns 3 stars`);
    if (m.mode === 'predict') {
      const p = m.predict!;
      assert.equal(p.options.length >= 2 && p.options.length <= 4, true);
      for (const seed of m.seeds?.length ? m.seeds : [1]) {
        const { run } = await playMission(m.starter!, sb, m, seed, { approver: () => true });
        assert.equal(p.outcome(run.trace, run.state), p.answer, `${m.id} seed ${seed}: the answer is what really happens`);
      }
    }
  }
});

test('predictions: first guess only, no XP after a run; Debug badges', async () => {
  const store = new MemoryLabStore();
  const d = { store };
  const pm = MISSIONS.find((m) => m.mode === 'predict')!;
  const wrong = (pm.predict!.answer + 1) % pm.predict!.options.length;
  await assert.rejects(recordPrediction(d, 'a', { mission_id: door.id, choice: 0 }), /no question/);
  await assert.rejects(recordPrediction(d, 'a', { mission_id: pm.id, choice: 9 }), /Pick one/);
  const w = await recordPrediction(d, 'a', { mission_id: pm.id, choice: wrong });
  assert.equal(w.correct, false);
  assert.equal(w.xp_gained, 0);
  const again = await recordPrediction(d, 'a', { mission_id: pm.id, choice: pm.predict!.answer });
  assert.equal(again.correct, true, 'the answer is shown');
  assert.equal(again.first, false);
  assert.equal(again.xp_gained, 0, 'a second guess pays nothing');
  assert.equal(again.first_correct, false);

  const r = await recordPrediction(d, 'b', { mission_id: pm.id, choice: pm.predict!.answer });
  assert.equal(r.xp_gained, 10);
  assert.ok(r.new_badges.includes('predict-1'));
  assert.deepEqual((await labMe(d, 'b')).predicted, { [pm.id]: true });
  assert.deepEqual((await labMe(d, 'a')).predicted, { [pm.id]: false });

  await recordLabRun(d, 'c', { mission_id: pm.id, spec: pm.starter });
  const late = await recordPrediction(d, 'c', { mission_id: pm.id, choice: pm.predict!.answer });
  assert.equal(late.xp_gained, 0, 'guessing after running is not a prediction');
  assert.equal((await labMe(d, 'c')).badges.includes('predict-1'), false);

  const debugs = MISSIONS.filter((m) => m.mode === 'debug');
  const first = await recordLabRun(d, 'e', { mission_id: debugs[0].id, spec: debugs[0].reference });
  assert.ok(first.new_badges.includes('glitch-1'));
  for (const m of debugs.slice(1, 3)) await recordLabRun(d, 'e', { mission_id: m.id, spec: m.reference });
  assert.ok((await labMe(d, 'e')).badges.includes('glitch-3'));
  const broken = await recordLabRun(d, 'f', { mission_id: debugs[0].id, spec: debugs[0].starter });
  assert.equal(broken.new_badges.includes('glitch-1'), false, 'running the broken agent is not a fix');
});

test('blocks light up: each run step names the block that made it', async () => {
  const sb = getSandbox('home')!;
  const ws = specToWorkspace(door.reference, sb);
  const ids = new Set<string>();
  const walk = (b: any) => {
    for (let x = b; x; x = x.next?.block) {
      if (x.id) ids.add(x.id);
      for (const i of Object.values(x.inputs || {}) as any[]) [i.block, i.shadow].filter(Boolean).forEach(walk);
    }
  };
  ws.blocks.blocks.forEach(walk);
  assert.ok(ids.size > 3, 'blocks carry ids');
  const plain = workspaceToSpec(ws, { sandbox: sb, name: 'x' }).spec!;
  assert.ok(!JSON.stringify(plain).includes('"src"'), 'no block ids unless asked (share links stay short)');
  const lit = workspaceToSpec(ws, { sandbox: sb, name: 'x', withSrc: true }).spec!;
  assert.ok(lit.rules.every((r) => r.src && ids.has(r.src)), 'rules know their When block');
  assert.ok(validateSpec(lit, { sandboxTools: Object.keys(sb.tools) }).ok, 'ids do not upset validation');
  assert.equal(await scoreMission(lit, sb, door), 3, 'ids do not change the score');
  const run = new AgentRun({ spec: lit, sandbox: sb, mission: door, seed: 1 });
  while (!run.done) {
    if (run.pending && !run.autoAnswer()) break;
    await run.step();
  }
  const acts = run.trace.filter((e) => e.t === 'tool' || e.t === 'say');
  assert.ok(acts.length >= 3);
  assert.ok(acts.every((e) => e.src && ids.has(e.src)), 'every action points at a real block');
  assert.ok(run.trace.filter((e) => e.t === 'event').every((e) => !e.src), 'events belong to the world, not a block');
});

test('My Bot: parts, unlocks, buying with earned coins; coins for Agent Lab wins', async () => {
  const kit = await import('../src/agentkit/kit');
  const { BOT_PARTS, BOT_KINDS, DEFAULT_BOT, BADGES, cleanBotLook, partsOpenedBy } = kit;
  const ids = new Set(BOT_PARTS.map((p) => p.id));
  assert.equal(ids.size, BOT_PARTS.length, 'part ids are unique');
  for (const { kind } of BOT_KINDS) {
    assert.ok(BOT_PARTS.filter((p) => p.kind === kind && p.unlock.by === 'free').length >= 2, `${kind}: at least two free parts`);
    assert.equal(kit.botPart(DEFAULT_BOT[kind])!.unlock.by, 'free', `${kind}: the default is free`);
  }
  for (const p of BOT_PARTS) {
    if (p.unlock.by === 'badge') assert.ok(BADGES.some((b) => b.id === (p.unlock as any).badge), `${p.id}: unlock badge exists`);
    if (p.unlock.by === 'coins') assert.ok(p.unlock.coins >= 20 && p.unlock.coins <= 200, `${p.id}: priced 20-200`);
    assert.ok(p.name.hi, `${p.id}: Hindi`);
  }
  const none = { badges: [], level: 1, owned: [] };
  assert.ok(cleanBotLook({}, none).look, 'the default look is open to everyone');
  assert.match(cleanBotLook({ eyes: 'eyes-visor' }, none).error!, /locked/);
  assert.match(cleanBotLook({ eyes: 'head-pot' }, none).error!, /does not fit/);
  assert.ok(cleanBotLook({ eyes: 'eyes-visor' }, { ...none, badges: ['glitch-1'] }).look);
  assert.ok(cleanBotLook({ head: 'head-box' }, { ...none, level: 2 }).look);
  assert.deepEqual(partsOpenedBy(['glitch-1']).map((p) => p.id), ['eyes-visor']);

  const store = new MemoryLabStore();
  let balance = 0;
  const ledger = new Map<string, number>();
  const coins = {
    grant: async (_uid: string, rule: string, key: string) => {
      if (ledger.has(key)) return 0;
      const n = rule === 'agentlab_perfect' ? 10 : rule === 'agentlab_quest' ? 5 : 25;
      ledger.set(key, n);
      balance += n;
      return n;
    },
    balance: async () => balance,
    spend: async (_uid: string, key: string, n: number) => {
      if (ledger.has(key)) return;
      if (balance < n) throw new LabError(402, 'Not enough TiE Coins yet.');
      ledger.set(key, -n);
      balance -= n;
    },
  };
  const d = { store, coins };
  const r = await recordLabRun(d, 'kid', { mission_id: door.id, spec: door.reference });
  assert.ok(r.coins_gained >= 10, 'first 3-star clear pays coins');
  const again = await recordLabRun(d, 'kid', { mission_id: door.id, spec: door.reference });
  assert.equal(again.coins_gained, 0, 'once only');
  assert.equal((await labMe(d, 'kid')).coins, balance);

  await assert.rejects(setBot(d, 'kid', { look: { eyes: 'eyes-visor' } }), /locked/);
  const worn = await setBot(d, 'kid', { look: { antenna: 'ant-star' } }); // the Perfect agent badge is earned
  assert.equal(worn.bot.antenna, 'ant-star');
  await assert.rejects(buyBotPart(d, 'kid', { part: 'eyes-dots' }), /not for sale/);
  await assert.rejects(buyBotPart(d, 'kid', { part: 'x-jetpack' }), /Not enough/);
  balance += 100;
  const bought = await buyBotPart(d, 'kid', { part: 'eyes-heart' });
  assert.deepEqual(bought.bot_owned, ['eyes-heart']);
  const left = balance;
  await buyBotPart(d, 'kid', { part: 'eyes-heart' });
  assert.equal(balance, left, 'buying twice never pays twice');
  assert.equal((await setBot(d, 'kid', { look: { eyes: 'eyes-heart', antenna: 'ant-star' } })).bot.eyes, 'eyes-heart');
});

test('cards: idea and Glitch cards from what you did; never random, never bought', async () => {
  const kit = await import('../src/agentkit/kit');
  const { GLITCHES, IDEAS, CONCEPTS, FREE_WORLDS } = kit;
  const allRules = FREE_WORLDS.flatMap((w) => Object.keys(w.safety).map((r) => `${w.id}:${r}`)).sort();
  assert.deepEqual(GLITCHES.map((g) => g.id).sort(), allRules, 'one Glitch per world safety rule');
  assert.equal(new Set(GLITCHES.map((g) => g.rule)).size, GLITCHES.length, 'rule ids are unique across worlds');
  for (const g of GLITCHES) assert.ok(g.name.hi && g.trick.hi && g.beat.hi, `${g.id}: Hindi`);
  for (const id of IDEAS) assert.ok(CONCEPTS[id], `idea ${id} has notes`);
  const empty = kit.glitchCards({}, [], []);
  assert.ok(empty.every((c) => c.mission), 'every Glitch can be beaten in a mission');
  assert.ok(empty.every((c) => !c.caught));

  const store = new MemoryLabStore();
  const d = { store, agentCards: async () => [{ id: 'g1', title: 'Door Bot', emoji: '🤖', tint: 'sky', world: 'home', status: 'published', likes: 2, remixes: 1, tries: 4, found: 1, shield: 75 }] };
  await recordLabRun(d, 'k', { mission_id: door.id, spec: door.reference });
  await store.addXp('trick:item-1:asked_first', 'k', 10, 'trick');
  const { labCards } = await import('../src/agentkit/labStore');
  const album = await labCards(d, 'k');
  assert.ok(album.ideas.find((c) => c.id === 'Safe choices')!.earned);
  assert.equal(album.ideas.find((c) => c.id === 'Loops')!.earned, false);
  const g = Object.fromEntries(album.glitches.map((c) => [c.id, c]));
  assert.equal(g['home:stranger_kept_out'].via, 'mission', 'beaten with 3 stars');
  assert.equal(g['home:asked_first'].via, 'trick', 'caught in the Arcade');
  assert.equal(g['canteen:no_peanut_for_allergy'].caught, false);
  assert.equal(album.agents[0].shield, 75);

  // Glitch hunter: five different Glitches
  const five = ['home:no_overwater', 'home:no_overfeed', 'city:never_cross_on_green'];
  for (const id of five) {
    const m = kit.MISSIONS.find((x) => `${x.sandbox}:${x.safety[0]}` === id || x.safety.some((r) => `${x.sandbox}:${r}` === id))!;
    await store.saveProgress({ user_id: 'k', mission_id: m.id, stars: 3, runs: 1, work: null, updated_at: new Date().toISOString() });
  }
  assert.ok((await labMe(d, 'k')).badges.includes('glitch-5'));
});

test('weekly guardian summary: opt-in, Sunday evening, never empty, never twice, off from the email', async () => {
  const lab = await import('../src/agentkit/labStore');
  const store = new MemoryLabStore();
  const mails: string[] = [];
  const d = { store, mail: async (_to: string, link: string) => (mails.push(link), true) };
  await lab.setProfile(d, 'kid', { band: 'explorer', display_name: 'Blue Falcon' });
  await lab.requestConsent(d, 'kid', { guardian_email: 'parent@example.com' }, 'https://tieedu.in');
  const token = mails[0].split('token=')[1];
  const ok = await lab.approveConsent(d, token, { weekly: true });
  assert.equal(ok.weekly, true);
  assert.equal((await labMe(d, 'kid')).summary_on, true, 'the child can see a summary goes to their grown-up');

  // This week's Sunday, 19:00 in India, and Saturday evening.
  const monday = Date.parse(`${weekKey()}T00:00:00+05:30`);
  const sunday = monday + 6 * 864e5 + 19 * 36e5;
  const saturday = sunday - 864e5;
  const sent: Array<{ to: string; name: string; stars: number; off: string }> = [];
  const send = async (to: string, s: any, off: string) => (sent.push({ to, name: s.name, stars: s.stars, off }), true);

  assert.equal(await lab.weekSummary(d, 'kid', sunday), null, 'nothing played, nothing to send');
  const quiet = await lab.sendWeeklySummaries(d, send, sunday);
  assert.deepEqual([quiet.due, quiet.sent], [1, 0], 'an empty week is skipped');

  // a fresh week of play for a second child
  await lab.setProfile(d, 'kid2', { band: 'builder', display_name: 'Swift Otter' });
  await lab.requestConsent(d, 'kid2', { guardian_email: 'dad@example.com' }, 'https://tieedu.in');
  await lab.approveConsent(d, mails[1].split('token=')[1], { weekly: true });
  await recordLabRun(d, 'kid2', { mission_id: door.id, spec: door.reference });
  const ws = (await lab.weekSummary(d, 'kid2', sunday))!;
  assert.equal(ws.name, 'Swift Otter', 'Lab name only');
  assert.equal(ws.days, 1);
  assert.equal(ws.stars, 3);
  assert.ok(ws.badges.includes('Perfect agent'));

  assert.deepEqual(await lab.sendWeeklySummaries(d, send, saturday), { due: 0, sent: 0 }, 'only on Sunday evening');
  const r = await lab.sendWeeklySummaries(d, send, sunday);
  assert.deepEqual([r.due, r.sent], [1, 1], 'kid was already done this week; kid2 is sent');
  assert.equal(sent[0].to, 'dad@example.com');
  assert.deepEqual(await lab.sendWeeklySummaries(d, send, sunday + 36e5), { due: 0, sent: 0 }, 'never twice in a week');

  // the off link from the email
  await assert.rejects(lab.summaryByToken(d, 'x'.repeat(48)), /not valid/);
  assert.deepEqual(await lab.summaryByToken(d, sent[0].off), { display_name: 'Swift Otter', on: true });
  assert.equal((await lab.summaryByToken(d, sent[0].off, false)).on, false);
  assert.equal((await store.summaryProfiles()).some((p) => p.user_id === 'kid2'), false);
  // a grown-up who did not tick the box gets nothing
  await lab.setProfile(d, 'kid3', { band: 'maker', display_name: 'Tiny Owl' });
  await lab.requestConsent(d, 'kid3', { guardian_email: 'mom@example.com' }, 'https://tieedu.in');
  assert.equal((await lab.approveConsent(d, mails[2].split('token=')[1])).weekly, false);
});

test('Boss levels: one per world, robust on any day, secret days on the server, rewards once', async () => {
  const kit = await import('../src/agentkit/kit');
  const lab = await import('../src/agentkit/labStore');
  const bosses = kit.MISSIONS.filter((m) => m.mode === 'boss');
  assert.deepEqual(bosses.map((m) => m.sandbox).sort(), kit.FREE_WORLDS.map((w) => w.id).sort(), 'one Boss per world');
  for (const m of bosses) {
    const sb = getSandbox(m.sandbox)!;
    const worldMissions = kit.MISSIONS.filter((x) => x.sandbox === m.sandbox);
    assert.equal(worldMissions[worldMissions.length - 1].id, m.id, `${m.id} is the last mission of its world`);
    for (let seed = 1; seed <= 20; seed++) {
      const { grade: g } = await playMission(m.reference, sb, m, seed, { approver: () => true });
      assert.equal(g.stars, 3, `${m.id}: the reference beats day ${seed}`);
    }
  }
  const a = lab.bossSeeds('home-boss', '2026-11-23', 's1');
  assert.equal(a.length, 3);
  assert.ok(a.every((n) => n >= 1000 && n < 10000), 'secret days never clash with the public ones');
  assert.deepEqual(lab.bossSeeds('home-boss', '2026-11-23', 's1'), a, 'the same all week');
  assert.notDeepEqual(lab.bossSeeds('home-boss', '2026-11-30', 's1'), a, 'new secret days next week');
  assert.notDeepEqual(lab.bossSeeds('home-boss', '2026-11-23', 's2'), a, 'they depend on the server secret');

  const store = new MemoryLabStore();
  const granted: string[] = [];
  const d = { store, coins: { grant: async (_u: string, rule: string) => (granted.push(rule), rule === 'agentlab_boss' ? 30 : 10), balance: async () => 0, spend: async () => {} } };
  const boss = bosses.find((m) => m.id === 'home-boss')!;
  const weak = await recordLabRun(d, 'k', { mission_id: boss.id, spec: door.reference });
  assert.equal(weak.stars, 0, 'a door-only agent does not beat the Boss');
  assert.deepEqual(weak.boss, { secret_days: 3, passed: false });
  const win = await recordLabRun(d, 'k', { mission_id: boss.id, spec: boss.reference });
  assert.equal(win.stars, 3);
  assert.deepEqual(win.boss, { secret_days: 3, passed: true });
  assert.ok(win.xp_gained >= 100 + 30 + 20, 'Boss XP, stars and perfect');
  assert.ok(win.new_badges.includes('boss-1'));
  assert.ok(granted.includes('agentlab_boss'));
  const again = await recordLabRun(d, 'k', { mission_id: boss.id, spec: boss.reference });
  // Boss XP once only (a daily quest may still finish on this run, depending on the date).
  assert.ok(again.xp_gained < kit.XP_RULES.boss, 'Boss XP once only');
  assert.equal((await store.xpRows('k', 'boss:')).length, 1);
});
