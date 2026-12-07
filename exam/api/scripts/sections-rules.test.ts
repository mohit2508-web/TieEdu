/**
 * TiEEdu Exam E8d-1 (pure): timed sections, topic scores, and the independent
 * second scorer agreeing with the live scorer on random answer sheets.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { currentSection, endAfterMovingOn, sectionWritable } from '../src/runner/sections';
import { canStart, scoreAttempt, topicScores, type PaperRef } from '../src/runner/rules';
import { rescoreFlat } from '../src/runner/rescore';
import type { ItemContent } from '../src/content/rules';

const MIN = 60_000;
const t0 = new Date('2026-12-20T09:00:00.000Z');
const at = (m: number) => new Date(t0.getTime() + m * MIN);

test('timed sections: the clock moves on at each deadline; being away gains nothing', () => {
  const plan = [30, 20, 40];
  const end = at(90);
  assert.deepEqual(currentSection(plan, 0, t0, end, at(10)), { index: 0, startedAt: t0, endsAt: at(30), last: false });
  const c = currentSection(plan, 0, t0, end, at(35));
  assert.equal(c.index, 1, 'section 2 started at 30:00 even if nobody was there');
  assert.equal(c.startedAt.getTime(), at(30).getTime());
  assert.equal(c.endsAt.getTime(), at(50).getTime());
  assert.equal(currentSection(plan, 0, t0, end, at(200)).index, 2, 'never past the last section');
  assert.equal(currentSection(plan, 0, t0, at(80), at(60)).endsAt.getTime(), at(80).getTime(), 'capped by the overall end');
});

test('timed sections: moving on early, extra time, writable rules', () => {
  const plan = [30, 20, 40];
  // Moved on at 10:00: section 2 runs 10–30, section 3 30–70; the overall end comes forward.
  const end = endAfterMovingOn(plan, 1, at(10), at(90));
  assert.equal(end.getTime(), at(70).getTime());
  assert.equal(endAfterMovingOn(plan, 1, at(10), at(60)).getTime(), at(60).getTime(), 'never later than before');
  const c = currentSection(plan, 1, at(10), end, at(15));
  assert.equal(c.index, 1);
  // Extra time of 5 min moves the current section's start: 15–35.
  assert.equal(currentSection(plan, 1, at(15), at(75), at(32)).index, 1);
  // Writable: the current section; the previous one only within the grace.
  const now = at(30.1);
  const cl = currentSection(plan, 0, t0, at(90), now);
  assert.equal(cl.index, 1);
  assert.equal(sectionWritable(1, cl, now, 10_000), true);
  assert.equal(sectionWritable(0, cl, now, 10_000), true, 'an answer in flight at the bell');
  assert.equal(sectionWritable(0, cl, at(31), 10_000), false, 'locked after the grace');
  assert.equal(sectionWritable(2, cl, now, 10_000), false, 'not started yet');
});

test('late entry cut-off for scheduled exams', () => {
  const s = { mode: 'scheduled' as const, opens_at: t0, closes_at: at(200), lobby_minutes: 30, duration_minutes: 150, late_entry_minutes: 30 };
  assert.equal(canStart(s, at(29)), null);
  assert.match(canStart(s, at(31)) || '', /Late entry closed 30 minutes/);
  assert.equal(canStart({ ...s, late_entry_minutes: null }, at(31)), null);
  assert.equal(canStart({ ...s, mode: 'window' }, at(31)), null, 'windows are not affected');
});

// ---- scorers -------------------------------------------------------------
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

function randomPaper(): { ref: PaperRef; keys: Map<string, ItemContent>; topics: Map<string, string> } {
  const keys = new Map<string, ItemContent>();
  const topics = new Map<string, string>();
  const sections: PaperRef['sections'] = [];
  for (let s = 0; s < 3; s++) {
    const marks = pick([{ correct: 1, wrong: 0 }, { correct: 4, wrong: -1 }, { correct: 2, wrong: -0.5 }]);
    const items: PaperRef['sections'][number]['items'] = [];
    for (let i = 0; i < 8; i++) {
      const id = `s${s}i${i}`;
      const kind = pick(['mcq_single', 'mcq_multi', 'numeric', 'fill', 'coding'] as const);
      const content: any = { kind, stem: 'x', options: ['A', 'B', 'C', 'D'].map((o) => ({ id: o, text: o })), explanation: '' };
      if (kind === 'mcq_single') content.answer = [pick(['A', 'B', 'C', 'D'])];
      if (kind === 'mcq_multi') content.answer = ['A', 'C'];
      if (kind === 'numeric') content.answer = { value: 42, tolerance: 0.5 };
      if (kind === 'fill') content.answer = { accepted: ['Primary Key', 'PK'], case_sensitive: false };
      keys.set(`${id}@1`, content);
      topics.set(`${id}@1`, pick(['coding', 'web', 'python_ai']));
      items.push({ item_id: id, version: 1, kind, option_order: ['A', 'B', 'C', 'D'] });
    }
    sections.push({ key: ['A', 'B1', 'B2'][s], title: `S${s}`, marks, passage_id: null, items });
  }
  return { ref: { sections }, keys, topics };
}
function randomAnswers(ref: PaperRef) {
  const answers = new Map<string, unknown>();
  const graded = new Map<string, number>();
  for (const s of ref.sections) for (const it of s.items) {
    if (rnd() < 0.15) continue; // unanswered
    if (it.kind === 'mcq_single') answers.set(it.item_id, pick([['A'], ['B'], 'C', ['D'], []]));
    if (it.kind === 'mcq_multi') answers.set(it.item_id, pick([['A', 'C'], ['A'], ['A', 'B'], ['C', 'A'], ['A', 'B', 'C', 'D'], []]));
    if (it.kind === 'numeric') answers.set(it.item_id, pick(['42', '42.4', '43', ' 42 ', '4,2', '', 'abc']));
    if (it.kind === 'fill') answers.set(it.item_id, pick(['primary key', ' Primary   Key ', 'pk', 'foreign key', '']));
    if (it.kind === 'coding') {
      answers.set(it.item_id, { code: pick(['print(1)', '', '  ']), lang: 'python' });
      graded.set(it.item_id, pick([0, 0.25, 0.5, 1]));
    }
  }
  return { answers, graded };
}

test('the second scorer agrees with the live scorer on 500 random answer sheets', () => {
  for (let n = 0; n < 500; n++) {
    const { ref, keys } = randomPaper();
    const { answers, graded } = randomAnswers(ref);
    const partial = rnd() < 0.5;
    const live = scoreAttempt(ref, keys, answers, graded, { partialMulti: partial });
    const second = rescoreFlat(ref, keys, answers, graded, partial);
    assert.ok(Math.abs(live.score - second) < 0.005, `sheet ${n}: live ${live.score} vs second ${second}`);
  }
});

test('the second scorer catches a wrong key', () => {
  const { ref, keys } = randomPaper();
  const { answers, graded } = randomAnswers(ref);
  const live = scoreAttempt(ref, keys, answers, graded, { partialMulti: false });
  // Someone changes one key after scoring (or a bug scores it differently): the totals differ.
  const it = ref.sections[0].items.find((i) => i.kind === 'mcq_single' && answers.has(i.item_id) && (answers.get(i.item_id) as string[]).length);
  if (!it) return;
  const k = keys.get(`${it.item_id}@1`)! as any;
  const given = [].concat(answers.get(it.item_id) as any)[0];
  k.answer = [given === 'A' ? 'B' : 'A'];
  k.answer = k.answer[0] === given ? ['D'] : k.answer;
  const second = rescoreFlat(ref, keys, answers, graded, false);
  assert.notEqual(second, live.score);
});

test('topic (domain) scores add up to the section scores', () => {
  const { ref, keys, topics } = randomPaper();
  const { answers, graded } = randomAnswers(ref);
  const live = scoreAttempt(ref, keys, answers, graded, { partialMulti: false });
  const ts = topicScores(live.items, topics);
  for (const s of live.sections) {
    const mine = ts.filter((t) => t.section === s.key);
    assert.ok(Math.abs(mine.reduce((a, t) => a + t.score, 0) - s.score) < 0.005, `section ${s.key}`);
    assert.equal(mine.reduce((a, t) => a + t.total, 0), s.total);
    assert.equal(mine.reduce((a, t) => a + t.correct, 0), s.correct);
  }
});
