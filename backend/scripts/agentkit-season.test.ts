/**
 * W3 part 4: Season 1 (Republic Day Parade). The window, the free pass,
 * season-only parts and the badge.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { BADGES, SEASONS, botPart, episodesOpen, partOpen, seasonAt, seasonEndMs, seasonStartMs, seasonTier, seasonTitle } from '../src/agentkit/kit';
import { MemoryLabStore, seasonTiers, seasonView } from '../src/agentkit/labStore';

const s1 = SEASONS.find((s) => s.id === 's1')!;
const DAY = 864e5;

test('Season 1 is set up right: dates, rewards, story', () => {
  assert.ok(s1.start < s1.end);
  assert.equal(new Date(`${s1.start}T00:00:00Z`).getUTCDay(), 1, 'starts on a Monday');
  assert.equal(s1.tiers, 30);
  assert.equal(s1.episodes.length, Math.ceil((seasonEndMs(s1) - seasonStartMs(s1)) / (7 * DAY)), 'one episode a week');
  for (const e of s1.episodes) assert.ok(e.title.hi && e.story.hi);
  for (const r of s1.rewards) {
    assert.ok(r.tier >= 1 && r.tier <= s1.tiers);
    assert.ok(r.name.hi);
    if (r.kind === 'part') {
      const p = botPart(r.id)!;
      assert.ok(p, `${r.id} exists`);
      assert.deepEqual(p.unlock, { by: 'season', season: 's1', tier: r.tier }, `${r.id} opens at its tier`);
    }
    if (r.kind === 'badge') assert.ok(BADGES.some((b) => b.id === r.id));
  }
  assert.ok(!JSON.stringify(s1).toLowerCase().includes('flag'), 'no national flag artwork (Flag Code)');
});

test('the season timeline: preview, live, then nothing', () => {
  const before = seasonStartMs(s1) - 3 * DAY;
  const during = seasonStartMs(s1) + 15 * DAY;
  const after = seasonEndMs(s1) + DAY;
  assert.deepEqual([seasonAt(before)!.season.id, seasonAt(before)!.live], ['s1', false]);
  assert.equal(seasonAt(during)!.live, true);
  assert.equal(seasonAt(seasonEndMs(s1) - 1000)!.live, true, 'the last day counts');
  assert.equal(seasonAt(after), null);
  assert.equal(episodesOpen(s1, before), 0);
  assert.equal(episodesOpen(s1, during), 3, 'week 3');
  assert.equal(episodesOpen(s1, seasonEndMs(s1) - 1000), s1.episodes.length);
  assert.deepEqual(seasonTier(s1, 0), { tier: 0, into: 0, need: 100 });
  assert.deepEqual(seasonTier(s1, 1250), { tier: 12, into: 50, need: 100 });
  assert.equal(seasonTier(s1, 99999).tier, 30, 'capped');
  assert.equal(seasonTitle(s1, 0), null);
  assert.equal(seasonTitle(s1, 13), 'Parade Leader');
  assert.equal(seasonTitle(s1, 30), 'Parade Captain');
});

test('season XP: only XP earned inside the window counts; parts and the badge follow the tier', async () => {
  const store = new MemoryLabStore();
  const d = { store };
  const during = seasonStartMs(s1) + 10 * DAY;
  await store.addXp('star:a:1', 'k', 900, 'star');
  await store.addXp('star:a:2', 'k', 600, 'star');
  await store.addXp('old', 'k', 5000, 'star');
  // put the rows at their moments
  for (const [k, r] of store.xp) {
    if (k.endsWith(':old')) r.at = new Date(seasonStartMs(s1) - DAY).toISOString();
    else r.at = new Date(seasonStartMs(s1) + 2 * DAY).toISOString();
  }
  assert.deepEqual(await seasonTiers(d, 'k', during), { s1: 15 }, 'XP from before the season does not count');
  assert.deepEqual(await seasonTiers(d, 'k', seasonStartMs(s1) - DAY), {}, 'nothing before it starts');
  const v = (await seasonView(d, 'k', during))!;
  assert.deepEqual([v.live, v.tier, v.title_now, v.episodes_open], [true, 15, 'Parade Leader', 2]);
  assert.equal((await seasonView(d, null, during))!.tier, 0, 'no learner, no tier');
  const preview = (await seasonView(d, 'k', seasonStartMs(s1) - DAY))!;
  assert.deepEqual([preview.live, preview.tier], [false, 0]);

  const ctx = { badges: [], level: 1, owned: [], seasons: { s1: 15 } };
  assert.equal(partOpen(botPart('col-saffron')!, ctx), true);
  assert.equal(partOpen(botPart('x-medal')!, ctx), false);
  assert.equal(partOpen(botPart('col-saffron')!, { ...ctx, seasons: {} }), false);
  const badge = BADGES.find((b) => b.id === 'season-1')!;
  const base = { starsTotal: 0, perfectCount: 0, runs: 0, worldDone: {}, worldSize: {}, questsDone: 0, streak: 0, agents: 0, debugDone: 0, predictRight: 0, tricksFound: 0, fixesMade: 0 };
  assert.equal(badge.test({ ...base, seasonTiers: { s1: 29 } }), false);
  assert.equal(badge.test({ ...base, seasonTiers: { s1: 30 } }), true);
});
