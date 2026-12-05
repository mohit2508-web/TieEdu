/** TiEEdu Exam E6a: written/file/audio items and double marking (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateItem, type ItemContent } from '../src/content/rules';
import { answerCode, markState, validPoints, wordCount } from '../src/runner/marking';
import { leaksSecrets, scoreAttempt, type PaperRef } from '../src/runner/rules';

const base = (kind: ItemContent['kind'], marked: ItemContent['marked']): ItemContent => ({ kind, stem: 'Explain, in your own words, why indexes speed up reads.', options: [], answer: null, coding: null, sql: null, marked, explanation: 'A good answer covers lookups, ordering and write cost.', source_type: 'original', source_note: '' });
const meta = (kind: ItemContent['kind']) => ({ topic: 't', difficulty: 'easy' as const, kind, passage_id: null });
const rubric = 'Full marks: lookups, ordering and the write cost. Half: two of these. None: off topic.';

test('marked items need a rubric and sensible limits', () => {
  assert.deepEqual(validateItem(meta('subjective'), base('subjective', { rubric, word_limit: 200, file_types: [], max_seconds: null }), ['t']).errors, []);
  assert.ok(validateItem(meta('subjective'), base('subjective', { rubric: 'short', word_limit: 200, file_types: [], max_seconds: null }), ['t']).errors.some((e) => /rubric/.test(e)));
  assert.ok(validateItem(meta('subjective'), base('subjective', { rubric, word_limit: 5, file_types: [], max_seconds: null }), ['t']).errors.some((e) => /word limit/.test(e)));
  assert.ok(validateItem(meta('file'), base('file', { rubric, word_limit: null, file_types: [], max_seconds: null }), ['t']).errors.some((e) => /file types/.test(e)));
  assert.deepEqual(validateItem(meta('file'), base('file', { rubric, word_limit: null, file_types: ['pdf', 'image'], max_seconds: null }), ['t']).errors, []);
  assert.ok(validateItem(meta('audio'), base('audio', { rubric, word_limit: null, file_types: [], max_seconds: 5 }), ['t']).errors.some((e) => /recording/.test(e)));
  assert.ok(validateItem(meta('audio'), base('audio', null), ['t']).errors.some((e) => /marking guide/.test(e)));
  assert.ok(validateItem(meta('subjective'), { ...base('subjective', { rubric, word_limit: 200, file_types: [], max_seconds: null }), answer: ['A'] }, ['t']).errors.some((e) => /marked by people/.test(e)));
});

test('double marking: close marks average; far apart needs a third; the odd one out is dropped', () => {
  const m = (markerId: string, points: number) => ({ markerId, points, max: 10 });
  assert.equal(markState([]).state, 'needs_first');
  assert.equal(markState([m('a', 6)]).state, 'needs_second');
  assert.deepEqual(markState([m('a', 6), m('b', 8)]), { state: 'final', fraction: 0.7 });
  assert.deepEqual(markState([m('a', 2), m('b', 8)]), { state: 'needs_third', fraction: null });
  assert.deepEqual(markState([m('a', 2), m('b', 8), m('c', 7)]), { state: 'final', fraction: 0.75 }, '2 is dropped');
  assert.deepEqual(markState([m('a', 2), m('b', 8), m('c', 3)]), { state: 'final', fraction: 0.25 }, '8 is dropped');
});

test('marks: 0 to max in steps of 0.5; markers see a code, not a name; words are counted', () => {
  assert.equal(validPoints('3.5', 4), 3.5);
  assert.equal(validPoints(4.25, 5), null);
  assert.equal(validPoints(-1, 5), null);
  assert.equal(validPoints(6, 5), null);
  assert.match(answerCode('att-1', 'item-1'), /^[0-9A-F]{8}$/);
  assert.notEqual(answerCode('att-1', 'item-1'), answerCode('att-2', 'item-1'));
  assert.equal(wordCount('  an index  is a sorted\ncopy '), 6);
});

test('scoring: marked answers use the final marks; never negative; the rubric is never sent', () => {
  const ref: PaperRef = { sections: [{ key: 's', title: 'Written', marks: { correct: 10, wrong: -2 }, passage_id: null, items: [{ item_id: 'w1', version: 1, kind: 'subjective', option_order: [] }, { item_id: 'w2', version: 1, kind: 'audio', option_order: [] }] }] };
  const r = scoreAttempt(ref, new Map(), new Map([['w1', 'some text'], ['w2', { mediaId: 'm' }]]), new Map([['w1', 0.7], ['w2', 0]]), { partialMulti: false });
  assert.equal(r.score, 7, 'a zero mark is 0, not the negative marking of a wrong objective answer');
  const c = base('subjective', { rubric, word_limit: 200, file_types: [], max_seconds: null });
  const delivered = { title: '', minutes: 0, passages: {}, sections: [{ key: 's', title: '', marks: { correct: 1, wrong: 0 }, items: [{ item_id: 'w1', no: 1, kind: 'subjective' as const, stem: c.stem, options: [], multi: false, coding: null, sql: null, marked: { word_limit: 200, file_types: [], max_seconds: null }, passage_id: null }] }] };
  assert.deepEqual(leaksSecrets(delivered, [c]), []);
  assert.deepEqual(leaksSecrets({ ...delivered, title: rubric }, [c]), ['marking rubric']);
});
