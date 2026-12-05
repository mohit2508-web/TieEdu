/** TiEEdu Exam E7a: contest board, freeze, teams, certificates (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { certificates, cleanBoardName, freezeAt, leaderboard, slugOk, type EntryResult } from '../src/contest/rules';

const t0 = new Date('2026-12-20T10:00:00Z');
const at = (min: number) => new Date(t0.getTime() + min * 60_000);
const e = (id: string, score: number | null, timeMin: number, submitMin: number | null, extra: Partial<EntryResult> = {}): EntryResult => ({ candidateId: id, teamId: null, board: id, submittedAt: submitMin === null ? null : at(submitMin), score, timeMs: timeMin * 60_000, integrity: 'clear', ...extra });

test('ranking: score first, then less time; equal both share a rank; no submission, no row', () => {
  const rows = leaderboard([e('ana', 80, 40, 40), e('ben', 90, 50, 50), e('cy', 80, 35, 35), e('dev', 80, 35, 35), e('eli', null, 0, null)], new Map());
  assert.deepEqual(rows.map((r) => [r.board, r.rank]), [['ben', 1], ['cy', 2], ['dev', 2], ['ana', 4]]);
});

test('teams: members add up; the board shows the team', () => {
  const teams = new Map([['t1', 'Bit Brigade'], ['t2', 'Null Pointers']]);
  const rows = leaderboard([e('a', 50, 30, 30, { teamId: 't1' }), e('b', 40, 20, 20, { teamId: 't1' }), e('c', 80, 40, 40, { teamId: 't2' }), e('d', null, 0, null, { teamId: 't2' })], teams);
  assert.deepEqual(rows.map((r) => [r.board, r.score, r.members.length]), [['Bit Brigade', 90, 2], ['Null Pointers', 80, 1]]);
});

test('freeze: the public board shows only what was submitted before the freeze', () => {
  const ends = at(60);
  const fz = freezeAt(ends, 15);
  assert.equal(fz.toISOString(), at(45).toISOString());
  const all = [e('early', 70, 40, 40), e('late', 95, 55, 55)];
  assert.deepEqual(leaderboard(all, new Map(), { upTo: fz }).map((r) => r.board), ['early']);
  assert.deepEqual(leaderboard(all, new Map()).map((r) => r.board), ['late', 'early'], 'staff see everything');
});

test('integrity: invalid attempts are removed; attempts in review are marked', () => {
  const rows = leaderboard([e('cheat', 100, 10, 10, { integrity: 'invalid' }), e('check', 90, 20, 20, { integrity: 'review' }), e('ok', 80, 30, 30)], new Map());
  assert.deepEqual(rows.map((r) => [r.board, r.rank, r.underReview]), [['check', 1, true], ['ok', 2, false]]);
});

test('certificates: winners, then merit (top %), then participation', () => {
  const rows = leaderboard(Array.from({ length: 20 }, (_, i) => e(`p${i}`, 100 - i, 30, 30)), new Map());
  const c = certificates(rows, 3, 25);
  const kinds = rows.map((r) => c.get(r.key)!.kind);
  assert.deepEqual(kinds.slice(0, 3), ['winner', 'winner', 'winner']);
  assert.deepEqual(kinds.slice(3, 5), ['merit', 'merit'], 'top 25% of 20 = 5 ranks, after the 3 winners');
  assert.ok(kinds.slice(5).every((k) => k === 'participation'));
  const tied = leaderboard([e('a', 90, 30, 30), e('b', 90, 30, 30), e('c', 90, 30, 30), e('d', 90, 30, 30)], new Map());
  assert.ok([...certificates(tied, 3, 0).values()].every((x) => x.kind === 'winner'), 'a tie for a winning rank: all win');
});

test('public names and web addresses', () => {
  assert.equal(cleanBoardName('  Code   Ninja  '), 'Code Ninja');
  assert.equal(cleanBoardName('रवि_123'), 'रवि_123');
  assert.equal(cleanBoardName('me@mail.com'), null);
  assert.equal(cleanBoardName('www.spam.in'), null);
  assert.equal(cleanBoardName('ab'), null);
  assert.ok(slugOk('aiq-2027') && !slugOk('AIQ 2027') && !slugOk('a'));
});
