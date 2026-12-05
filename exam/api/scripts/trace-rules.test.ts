/** TiEEdu Exam E6b: typing tests, writing history, canary marks, leak matching (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { typingScore, validateItem, type ItemContent } from '../src/content/rules';
import { canary, containment, findCanaries, isJump, keepSnapshot, optionOrderIn, stripInvisible, textOf } from '../src/runner/trace';
import { buildPaper } from '../src/runner/rules';

const passage = 'The quick brown fox jumps over the lazy dog while the cat sleeps by the warm window on a quiet afternoon in May.';

test('typing: net speed counts only correct characters; over the whole time unless finished; the slower clock wins', () => {
  const t = { passage, seconds: 30, target_wpm: 40 };
  const exact = passage.slice(0, 100);
  const r = typingScore(t, { typed: exact, ms: 30_000 });
  assert.equal(r.correct, 100);
  assert.equal(r.accuracy, 1);
  assert.equal(r.netWpm, 40, '100 chars = 20 words in 30 s = 40 wpm');
  assert.equal(r.fraction, 1);
  assert.equal(typingScore(t, { typed: passage.slice(0, 50), ms: 3000 }).netWpm, 20, 'stopping early: 10 words over the whole 30 s, not 3 s');
  const done = typingScore({ passage, seconds: 60, target_wpm: 40 }, { typed: passage, ms: 1000, _server_ms: 30_000 });
  assert.equal(done.seconds, 30, 'finished early: the slower clock (the server saw 30 s) counts, not the 1 s the browser claimed');
  const typos = exact.replace(/[aeo]/g, 'x');
  assert.ok(typingScore(t, { typed: typos, ms: 30_000 }).accuracy < 0.9);
  assert.ok(typingScore(t, { typed: typos, ms: 30_000 }).fraction < 1);
  assert.equal(typingScore(t, { typed: '', ms: 5000 }).fraction, 0);
  assert.equal(typingScore(t, { typed: exact, ms: 999_999 }).seconds, 30, 'never more than the time allowed');
  const item: ItemContent = { kind: 'typing', stem: 'Type the passage below as fast and accurately as you can.', options: [], answer: null, coding: null, sql: null, typing: { passage: 'too short', seconds: 60, target_wpm: 40 }, explanation: 'Speed and accuracy are measured on the passage.', source_type: 'original', source_note: '' };
  assert.ok(validateItem({ topic: 't', difficulty: 'easy', kind: 'typing', passage_id: null }, item, ['t']).errors.some((e) => /100 to 3,000/.test(e)));
  assert.deepEqual(validateItem({ topic: 't', difficulty: 'easy', kind: 'typing', passage_id: null }, { ...item, typing: { passage: passage.repeat(3), seconds: 60, target_wpm: 40 } }, ['t']).errors, []);
});

test('writing history: text faster than typing is a jump; offline gaps are not; snapshots are thinned', () => {
  assert.equal(isJump(400, 2000), true, '400 characters in 2 seconds');
  assert.equal(isJump(70, 2000), false, 'a fast typist between two saves');
  assert.equal(isJump(120, 9000), false, 'after a gap (offline), text could have been typed');
  assert.equal(isJump(120, null), false);
  assert.equal(isJump(100, 6000), true, '100 characters in 6 s is 200 words a minute');
  assert.equal(keepSnapshot(true, false, null, 0), true, 'the first one');
  assert.equal(keepSnapshot(true, false, 3000, 5), false, 'too soon');
  assert.equal(keepSnapshot(true, true, 3000, 5), true, 'a jump is always kept');
  assert.equal(keepSnapshot(false, false, 60_000, 5), false, 'nothing changed');
  assert.equal(keepSnapshot(true, true, 3000, 400), false, 'capped');
  assert.equal(textOf('coding', { lang: 'python', code: 'print(1)' }), 'print(1)');
  assert.equal(textOf('subjective', 'my answer'), 'my answer');
  assert.equal(textOf('typing', { typed: 'abc' }), 'abc');
  assert.equal(textOf('mcq_single', ['A']), null);
});

test('canary: invisible, survives copy and paste, decodes back; several in one paste', () => {
  const c = canary(0xdeadbeef);
  assert.equal(stripInvisible(c), '', 'nothing visible');
  assert.deepEqual(findCanaries(`Q1. What is 2+2?${c} A) 3 B) 4`), [0xdeadbeef]);
  assert.deepEqual(findCanaries(`a${canary(7)} b${canary(9)} c${canary(7)}`).sort(), [7, 9]);
  assert.deepEqual(findCanaries('no mark here'), []);
});

test('leak matching: question text found despite spacing and case; option order read from the text', () => {
  const stem = 'A train covers 120 km in 2 hours. What is its average speed in km/h?';
  assert.ok(containment(stem, `forwarded msg:\n${stem.toUpperCase().replace(/ /g, '  ')}\nans??`) >= 0.9);
  assert.ok(containment(stem, 'A completely different question about pens and shops in a city.') < 0.2);
  const opts = [{ id: 'A', text: '40 km/h' }, { id: 'B', text: '60 km/h' }, { id: 'C', text: '80 km/h' }, { id: 'D', text: '120 km/h' }];
  assert.deepEqual(optionOrderIn('Options: a) 80 km/h b) 40 km/h c) 120 km/h d) 60 km/h', opts), ['C', 'A', 'D', 'B']);
  assert.deepEqual(optionOrderIn('only 40 km/h mentioned', opts), [], 'fewer than 3 options: no order');
});

test('the paper carries the mark only when one is given; the rest of the question is unchanged', () => {
  const spec = { variety: 'fixed' as const, shuffle_options: false, sections: [{ key: 's', title: 'S', minutes: 5, marks: { correct: 1, wrong: 0 }, slots: [] }] };
  const drawn = { sections: [{ key: 's', passage_id: null, items: [{ item_id: 'i1', version: 1 }] }], shortages: [] };
  const content: ItemContent = { kind: 'mcq_single', stem: 'Pick the second option from the list.', options: [{ id: 'A', text: 'a' }, { id: 'B', text: 'b' }], answer: ['B'], coding: null, sql: null, explanation: 'The second one is B.', source_type: 'original', source_note: '' };
  const contents = new Map([['i1@1', content]]);
  const plain = buildPaper('T', spec as any, drawn as any, contents, new Map(), 1, 5);
  const marked = buildPaper('T', spec as any, drawn as any, contents, new Map(), 1, 5, 0xabc);
  assert.equal(plain.delivered.sections[0].items[0].stem, content.stem);
  assert.equal(stripInvisible(marked.delivered.sections[0].items[0].stem), content.stem);
  assert.deepEqual(findCanaries(marked.delivered.sections[0].items[0].stem), [0xabc]);
});
