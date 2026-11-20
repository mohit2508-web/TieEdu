/**
 * Fellowship HQ phase 4 — grading rule tests.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  agreement,
  appealOpen,
  commitFlags,
  finalScore,
  fingerprints,
  milestoneSchedule,
  sample,
  similarPairs,
  upMoveReady,
  validateScores,
  vivaQuestions,
} from '../src/fellowship/grading';
import { expandHqGrant, hqCan } from '../src/fellowship/permissions';

test('rubric validation: ranges and half points', () => {
  assert.equal(validateScores({ works: 40, brief: 20, quality: 20 }), null);
  assert.equal(validateScores({ works: 30.5, brief: 10, quality: 0 }), null);
  assert.match(validateScores({ works: 41, brief: 0, quality: 0 })!, /It works/);
  assert.match(validateScores({ works: 10.3, brief: 0, quality: 0 })!, /half/);
  assert.match(validateScores({ works: 10, brief: -1, quality: 0 })!, /Meets the brief/);
});

test('final score: four parts with a viva, scaled from 80 without one', () => {
  assert.equal(finalScore({ works: 30, brief: 15, quality: 15 }, 15), 75);
  assert.equal(finalScore({ works: 30, brief: 15, quality: 15 }, null), 75);
  assert.equal(finalScore({ works: 40, brief: 20, quality: 20 }, null), 100);
  assert.equal(finalScore({ works: 40, brief: 20, quality: 20 }, 0), 80, 'a failed viva costs up to 20');
});

test('samples are deterministic, sized up, and differ by seed', () => {
  const ids = Array.from({ length: 37 }, (_, i) => `s${i}`);
  assert.equal(sample(ids, 0.1, 'a').length, 4);
  assert.equal(sample(ids, 0.25, 'a').length, 10);
  assert.deepEqual(sample(ids, 0.1, 'a'), sample(ids, 0.1, 'a'));
  assert.notDeepEqual(sample(ids, 0.1, 'a'), sample(ids, 0.1, 'b'));
  assert.equal(sample(['x'], 0.1, 'a').length, 1);
  assert.deepEqual(sample([], 0.1, 'a'), []);
});

test('grader agreement: share within 10 points and per-grader drift', () => {
  const a = agreement([
    { first: 60, second: 55, grader: 'm1' },
    { first: 70, second: 72, grader: 'm1' },
    { first: 80, second: 60, grader: 'm2' },
  ]);
  assert.equal(a.pairs, 3);
  assert.equal(a.within_10, 66.7);
  assert.equal(a.target_met, false);
  assert.equal(a.to_moderate, 1);
  assert.equal(a.by_grader.m2.mean_diff, 20);
});

test('commit flags: none, last-minute dump, one-day burst, many authors', () => {
  const opens = new Date('2027-02-08T03:30:00Z');
  const due = new Date('2027-02-20T12:30:00Z');
  assert.match(commitFlags([], opens, due, due).join(), /No commits/);
  assert.match(commitFlags([{ sha: 'a', at: '2027-02-20T11:40:00Z', message: 'all' }], opens, due, due).join(), /last two hours/);
  const burst = Array.from({ length: 6 }, (_, i) => ({ sha: `c${i}`, at: `2027-02-15T0${i}:00:00Z`, message: 'x' }));
  assert.match(commitFlags(burst, opens, due, due).join(), /single day/);
  const spread = Array.from({ length: 6 }, (_, i) => ({ sha: `c${i}`, at: `2027-02-1${i}T06:00:00Z`, message: 'x', author: i % 2 ? 'a@x' : 'b@x' }));
  const f = commitFlags(spread as any, opens, due, due);
  assert.match(f.join(), /2 different authors/);
  assert.ok(!/single day|last two hours/.test(f.join()));
});

const PY = `
def total_price(items, tax):
    s = 0
    for it in items:
        s += it["price"] * it["qty"]
    return s + s * tax

def apply_discount(total, code):
    if code == "SAVE10":
        return total * 0.9
    if code == "SAVE20":
        return total * 0.8
    return total

def main():
    items = [{"price": 100, "qty": 2}, {"price": 50, "qty": 1}]
    print(apply_discount(total_price(items, 0.18), "SAVE10"))
`;

test('copy detection: renamed copies match across names and comments, different code does not', () => {
  const renamed = PY.replace(/total_price/g, 'calc').replace(/apply_discount/g, 'disc').replace(/items/g, 'xs').replace(/\bs\b/g, 'acc') + '\n# my own work\n';
  const other = `
class Router:
    def __init__(self):
        self.routes = {}
    def add(self, path, handler):
        self.routes[path] = handler
    def dispatch(self, path):
        h = self.routes.get(path)
        if not h:
            raise KeyError(path)
        return h()
`;
  const pairs = similarPairs([
    { id: 'a', fp: fingerprints(PY) },
    { id: 'b', fp: fingerprints(renamed) },
    { id: 'c', fp: fingerprints(other) },
  ]);
  assert.equal(pairs.length, 1);
  assert.deepEqual([pairs[0].a, pairs[0].b].sort(), ['a', 'b']);
  assert.ok(pairs[0].score >= 70);
  const starter = fingerprints(PY);
  assert.equal(similarPairs([{ id: 'a', fp: fingerprints(PY) }, { id: 'b', fp: fingerprints(renamed) }], starter).length, 0, 'shared starter code is not copying');
});

test('JavaScript and Java copies are caught too', () => {
  const js = `
function groupBy(list, key) {
  const out = {};
  for (const item of list) {
    const k = item[key];
    if (!out[k]) out[k] = [];
    out[k].push(item);
  }
  return out;
}
async function fetchOrders(api, userId) {
  const res = await fetch(api + "/orders?user=" + userId);
  if (!res.ok) throw new Error("failed " + res.status);
  const data = await res.json();
  return groupBy(data.orders, "status");
}
`;
  const jsCopy = js.replace(/groupBy/g, 'bucket').replace(/item/g, 'row').replace(/fetchOrders/g, 'load');
  const java = `
public class Ledger {
  private final Map<String, Integer> balances = new HashMap<>();
  public void credit(String acct, int amt) {
    if (amt <= 0) throw new IllegalArgumentException("amount");
    balances.put(acct, balances.getOrDefault(acct, 0) + amt);
  }
  public boolean debit(String acct, int amt) {
    int cur = balances.getOrDefault(acct, 0);
    if (cur < amt) return false;
    balances.put(acct, cur - amt);
    return true;
  }
}
`;
  const javaCopy = java.replace(/Ledger/g, 'Book').replace(/balances/g, 'm').replace(/acct/g, 'id');
  const pairs = similarPairs([
    { id: 'js', fp: fingerprints(js) },
    { id: 'jsCopy', fp: fingerprints(jsCopy) },
    { id: 'java', fp: fingerprints(java) },
    { id: 'javaCopy', fp: fingerprints(javaCopy) },
  ]);
  assert.deepEqual(pairs.map((p) => [p.a, p.b].sort().join('+')).sort(), ['java+javaCopy', 'js+jsCopy']);
});

test('viva questions come from the student’s own functions and files', () => {
  const qs = vivaQuestions([{ path: 'shop/cart.py', code: PY }, { path: 'README.md', code: '# hi' }], 'seed');
  assert.equal(qs.length, 5);
  assert.ok(qs.some((q) => /total_price|apply_discount/.test(q)), qs.join(' | '));
  assert.ok(qs.some((q) => /shop\/cart\.py is your largest file/.test(q)));
  assert.ok(!qs.some((q) => /`main`/.test(q)), 'main is skipped');
  assert.deepEqual(qs, vivaQuestions([{ path: 'shop/cart.py', code: PY }, { path: 'README.md', code: '# hi' }], 'seed'), 'same seed, same questions');
});

test('appeals: 7 days after release', () => {
  const r = new Date('2027-03-01T10:00:00Z');
  assert.ok(appealOpen(r, new Date('2027-03-07T10:00:00Z')));
  assert.ok(!appealOpen(r, new Date('2027-03-09T10:00:00Z')));
  assert.ok(!appealOpen(null));
});

test('up-move: last two released milestones at 85+ and an upgrade test at 60+', () => {
  assert.equal(upMoveReady([70, 86, 90], 65), null);
  assert.match(upMoveReady([90], 70)!, /two released/);
  assert.match(upMoveReady([90, 84], 70)!, /84/);
  assert.match(upMoveReady([90, 88], null)!, /upgrade test score/);
  assert.match(upMoveReady([90, 88], 55)!, /60 or more/);
});

test('schedule: 8 milestones two weeks apart; due 12 days after opening at 18:00 IST; vivas for all at M4 and M8', () => {
  const s = milestoneSchedule('2027-02-08');
  assert.equal(s.length, 8);
  assert.equal(s[0].opens_at, '2027-02-08T03:30:00.000Z');
  assert.equal(s[0].due_at, '2027-02-20T12:30:00.000Z');
  assert.equal(s[1].opens_at, '2027-02-22T03:30:00.000Z');
  assert.deepEqual(s.filter((m) => m.viva_all).map((m) => m.number), [4, 8]);
});

test('phase 4 permissions', () => {
  const mentor = expandHqGrant({ role: 'mentor' });
  const lead = expandHqGrant({ role: 'track_lead' });
  const ca = expandHqGrant({ role: 'college_advisor' });
  assert.ok(hqCan(mentor, 'hq.grading.grade') && !hqCan(mentor, 'hq.grading.moderate') && !hqCan(mentor, 'hq.milestones.manage'));
  assert.ok(hqCan(lead, 'hq.grading.moderate') && hqCan(lead, 'hq.milestones.manage'));
  assert.ok(!hqCan(ca, 'hq.grading.grade'), 'the College Advisor does not grade');
});
