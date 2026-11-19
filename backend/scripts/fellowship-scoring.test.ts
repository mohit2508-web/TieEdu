/**
 * Fellowship HQ phase 2b — scoring, track rule, release checks, pilot statistics.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFAULT_BLUEPRINT, drawPaper, type PoolItem } from '../src/fellowship/assessment';
import {
  PILOT_RULES,
  itemStatistics,
  paperFrom,
  placeTrack,
  releaseChecks,
  rescoreFlat,
  scoreAttempt,
  scoreItem,
  type FrozenItem,
  type PaperSection,
  type Response,
} from '../src/fellowship/scoring';

const mcq = (id: string, key: string[], over: Partial<FrozenItem> = {}): FrozenItem => ({ item_id: id, kind: key.length > 1 ? 'mcq_multi' : 'mcq_single', answer: key, domain: 'networking', section: 'B1', ...over });

test('item scoring: +1 or 0, no negative marking; multi-select is all-or-nothing', () => {
  assert.equal(scoreItem(mcq('a', ['A']), { item_id: 'a', answer: ['A'] }), 1);
  assert.equal(scoreItem(mcq('a', ['A']), { item_id: 'a', answer: ['B'] }), 0);
  assert.equal(scoreItem(mcq('a', ['A']), undefined), 0);
  assert.equal(scoreItem(mcq('m', ['A', 'C']), { item_id: 'm', answer: ['C', 'A'] }), 1);
  assert.equal(scoreItem(mcq('m', ['A', 'C']), { item_id: 'm', answer: ['A'] }), 0);
  const num: FrozenItem = { item_id: 'n', kind: 'numeric', answer: { value: 12.5, tolerance: 0.05 }, domain: 'quant', section: 'A' };
  assert.equal(scoreItem(num, { item_id: 'n', answer: '12.54' }), 1);
  assert.equal(scoreItem(num, { item_id: 'n', answer: '' }), 0, 'blank is not zero-valued');
  assert.equal(scoreItem(num, { item_id: 'n', answer: '0' }), 0);
  const code: FrozenItem = { item_id: 'c', kind: 'coding', answer: null, domain: 'coding', section: 'B2' };
  assert.equal(scoreItem(code, { item_id: 'c', coding_share: 0.75 }), 0.75, 'partial credit');
  assert.equal(scoreItem(code, { item_id: 'c', coding_share: null }), 0);
});

function fixture() {
  const paper: PaperSection[] = [
    { code: 'A', minutes: 40, weight: 30, passage_id: null, items: [{ item_id: 'a1', version: 1 }, { item_id: 'a2', version: 1 }] },
    { code: 'B1', minutes: 35, weight: 20, passage_id: null, items: [{ item_id: 'w1', version: 1 }, { item_id: 'p1', version: 1 }] },
    { code: 'B2', minutes: 45, weight: 30, passage_id: null, items: [{ item_id: 'c1', version: 1 }, { item_id: 'c2', version: 1 }] },
    { code: 'C', minutes: 30, weight: 20, passage_id: 'x', items: [{ item_id: 'g1', version: 1 }] },
  ];
  const items = new Map<string, FrozenItem>([
    ['a1', { item_id: 'a1', kind: 'mcq_single', answer: ['A'], domain: 'quant', section: 'A' }],
    ['a2', { item_id: 'a2', kind: 'numeric', answer: { value: 4, tolerance: 0 }, domain: 'quant', section: 'A' }],
    ['w1', { item_id: 'w1', kind: 'mcq_single', answer: ['B'], domain: 'web', section: 'B1' }],
    ['p1', { item_id: 'p1', kind: 'mcq_single', answer: ['C'], domain: 'python_ai', section: 'B1' }],
    ['c1', { item_id: 'c1', kind: 'coding', answer: null, domain: 'coding', section: 'B2' }],
    ['c2', { item_id: 'c2', kind: 'coding', answer: null, domain: 'coding', section: 'B2' }],
    ['g1', { item_id: 'g1', kind: 'mcq_single', answer: ['D'], domain: 'agility', section: 'C' }],
  ]);
  return { paper, items };
}

test('attempt scoring: sections, domains and the weighted TRACK score', () => {
  const { paper, items } = fixture();
  const responses: Response[] = [
    { item_id: 'a1', answer: ['A'] },
    { item_id: 'a2', answer: '5' },
    { item_id: 'w1', answer: ['B'] },
    { item_id: 'p1', answer: ['C'] },
    { item_id: 'c1', coding_share: 1 },
    { item_id: 'c2', coding_share: 0.5 },
    { item_id: 'g1', answer: ['D'] },
  ];
  const s = scoreAttempt(paper, items, responses);
  assert.deepEqual(s.sections.A, { score: 1, max: 2, pct: 50, weight: 30 });
  assert.equal(s.sections.B2.pct, 75);
  assert.equal(s.domains.web.pct, 100);
  assert.equal(s.domains.python_ai.pct, 100);
  assert.equal(s.domains.coding.pct, 75);
  // 0.3*50 + 0.2*100 + 0.3*75 + 0.2*100 = 15 + 20 + 22.5 + 20
  assert.equal(s.track_score, 77.5);
});

test('the second scorer agrees on random answer sheets', () => {
  const { paper, items } = fixture();
  const opts = ['A', 'B', 'C', 'D'];
  let seed = 7;
  const r = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let k = 0; k < 300; k++) {
    const responses: Response[] = [];
    for (const [id, it] of items) {
      if (r() < 0.15) continue;
      if (it.kind === 'coding') responses.push({ item_id: id, coding_share: Math.round(r() * 10) / 10 });
      else if (it.kind === 'numeric') responses.push({ item_id: id, answer: String(Math.floor(r() * 6)) });
      else responses.push({ item_id: id, answer: [opts[Math.floor(r() * 4)]] });
    }
    assert.equal(rescoreFlat(paper, items, responses), scoreAttempt(paper, items, responses).track_score);
  }
});

test('track rule: FDE, Development, Standard, with reasons a student can read', () => {
  const sc = (t: number, coding: number, web: number, py: number) => ({ track_score: t, sections: { B2: { score: 0, max: 2, pct: coding, weight: 30 } }, domains: { web: { score: 0, max: 5, pct: web }, python_ai: { score: 0, max: 5, pct: py } } });
  assert.equal(placeTrack(sc(80, 60, 0, 60)).track, 'fde');
  const nearFde = placeTrack(sc(80, 60, 60, 40));
  assert.equal(nearFde.track, 'development');
  assert.match(nearFde.reasons.join(), /FDE needs Python and AI 60 \(yours 40\)/);
  assert.equal(placeTrack(sc(55, 40, 50, 0)).track, 'development');
  const std = placeTrack(sc(55, 30, 80, 80));
  assert.equal(std.track, 'standard');
  assert.match(std.reasons.join(), /Development needs coding 40 \(yours 30\)/);
  assert.equal(placeTrack(sc(49.99, 100, 100, 100)).track, 'standard', 'cut-offs are hard');
});

test('release is blocked by open, unscored, pending or mismatched attempts', () => {
  const base = { slot_id: 's1', status: 'submitted', stored_track: 50, recomputed: 50, coding_pending: false };
  assert.deepEqual(releaseChecks([{ attempt_id: '1', ...base }]).blockers, []);
  const b = releaseChecks([
    { attempt_id: '1', ...base, status: 'in_progress' },
    { attempt_id: '2', ...base, coding_pending: true, stored_track: null, recomputed: null },
    { attempt_id: '3', ...base, stored_track: null, recomputed: null },
    { attempt_id: '4', ...base, recomputed: 51 },
  ]).blockers.join(' | ');
  assert.match(b, /1 attempts are still in progress/);
  assert.match(b, /coding answers waiting/);
  assert.match(b, /1 attempts are not scored/);
  assert.match(b, /second scorer/);
});

test('release warnings: a slot far from the rest, and too many zeros', () => {
  const rows = [
    ...Array.from({ length: 12 }, (_, i) => ({ attempt_id: `a${i}`, slot_id: 'normal', status: 'submitted', stored_track: 50, recomputed: 50, coding_pending: false })),
    ...Array.from({ length: 12 }, (_, i) => ({ attempt_id: `b${i}`, slot_id: 'leaky-slot', status: 'submitted', stored_track: 80, recomputed: 80, coding_pending: false })),
    ...Array.from({ length: 3 }, (_, i) => ({ attempt_id: `z${i}`, slot_id: 'normal', status: 'submitted', stored_track: 0, recomputed: 0, coding_pending: false })),
  ];
  const w = releaseChecks(rows).warnings.join(' | ');
  assert.match(w, /more than 8 points apart/);
  assert.match(w, /scored 0/);
});

test('pilot statistics: easy, hard, good and reversed items are told apart', () => {
  // 40 students with ability 0..39; "good" tracks ability, "reversed" goes against it.
  const m: Array<Record<string, number>> = [];
  for (let i = 0; i < 40; i++) {
    const strong = i >= 20;
    m.push({
      easy: 1,
      good: strong ? 1 : 0,
      reversed: strong ? 0 : 1,
      helper1: strong ? 1 : i % 3 === 0 ? 1 : 0,
      helper2: strong ? 1 : 0,
    });
  }
  const s = Object.fromEntries(itemStatistics(m, ['easy', 'good', 'reversed']).map((x) => [x.item_id, x]));
  assert.equal(s.easy.p_value, 1);
  assert.ok(!s.easy.ok, 'everyone right: too easy');
  assert.ok(s.good.ok && s.good.discrimination! > 0.5, JSON.stringify(s.good));
  assert.ok(!s.reversed.ok && s.reversed.discrimination! < 0);
  const few = itemStatistics(m.slice(0, PILOT_RULES.min_n - 1), ['good'])[0];
  assert.ok(!few.ok, 'too few answers');
});

test('a paper built from a draw keeps the blueprint minutes, weights and item versions', () => {
  const pool: PoolItem[] = [];
  let n = 0;
  for (const s of DEFAULT_BLUEPRINT.sections)
    for (const pid of s.code === 'C' ? ['p'] : [null])
      for (const sl of s.slots) for (let i = 0; i < sl.count; i++) pool.push({ item_id: `i${n++}`, section: s.code, domain: sl.domain, difficulty: sl.difficulty, passage_id: pid, p_value: null });
  const drawn = drawPaper(DEFAULT_BLUEPRINT, pool, 3);
  const versions = new Map(pool.map((p) => [p.item_id, 2]));
  const paper = paperFrom(DEFAULT_BLUEPRINT, drawn.sections, versions);
  assert.deepEqual(paper.map((s) => [s.code, s.minutes, s.weight]), [['A', 40, 30], ['B1', 35, 20], ['B2', 45, 30], ['C', 30, 20]]);
  assert.ok(paper.every((s) => s.items.every((x) => x.version === 2)));
  assert.equal(paper.reduce((a, s) => a + s.items.length, 0), 71);
});
