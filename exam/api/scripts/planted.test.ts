/**
 * TiEEdu Exam E6 done-when (TIEEDU_EXAM_PORTAL_PLAN.md §11): planted collusion
 * pairs and copied code in a test set are caught, and honest candidates are not
 * accused. 60 candidates: 49 honest (random ability, a common misconception),
 * 3 answer-sharing pairs, 2 copied-code pairs, 1 pasted block of code.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { createApp } from '../src/http/app';
import { permissionsFor } from '../src/auth/permissions';
import type { StaffCtx } from '../src/services/context';
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as sittings from '../src/services/sittings';
import { createRunnerEngine } from '../src/runner/engine';
import type { CodeExecutor } from '../src/runner/judge';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('6'.repeat(64));
const exec: CodeExecutor = { configured: true, async execute() { return { status: 'ok', stdout: '0', stderr: '', ms: 1 }; } };

let s = 12345;
const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 2 ** 32);

class Client {
  cookies = new Map<string, string>();
  constructor(private base: string) {}
  async call(method: string, p: string, body?: unknown) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-exam-client': 'web' };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`${this.base}/v1${p}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); this.cookies.set(k, v.join('=')); }
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
  }
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
}

const LONG = `def read_numbers():
    count = int(input().strip())
    values = list(map(int, input().split()))
    return count, values

def best_window(values, width):
    current = sum(values[:width])
    best = current
    for right in range(width, len(values)):
        current += values[right] - values[right - width]
        if current > best:
            best = current
    return best

def main():
    count, values = read_numbers()
    width = max(1, count // 3)
    print(best_window(values, width))

main()
`;
const LONG_RENAMED = `# my approach: sliding window
def get_input():
    n = int(input().strip())
    arr = list(map(int, input().split()))
    return n, arr

def window_max(arr, k):
    s = sum(arr[:k])  # first window
    ans = s
    for j in range(k, len(arr)):
        s += arr[j] - arr[j - k]
        if s > ans:
            ans = s
    return ans

def main():
    n, arr = get_input()
    k = max(1, n // 3)
    print(window_max(arr, k))

main()
`;
const LONG2 = `import sys

def solve():
    data = sys.stdin.read().split()
    total = int(data[0])
    nums = [int(x) for x in data[1:1 + total]]
    seen = {}
    pairs = 0
    for value in nums:
        need = 10 - value
        pairs += seen.get(need, 0)
        seen[value] = seen.get(value, 0) + 1
    sys.stdout.write(str(pairs) + "\\n")

solve()
`;
const LONG2_COPY = LONG2.replace(/data/g, 'tokens').replace(/nums/g, 'arr').replace(/seen/g, 'freq').replace(/pairs/g, 'count');
const SHORT = ['n = int(input())\nprint(sum(map(int, input().split())))\n', 'x=int(input());a=list(map(int,input().split()));print(max(a))\n', 'input()\nprint(len(input().split()))\n', 'n=int(input())\nprint(n*(n+1)//2)\n'];

test('E6 planted test set: collusion and copied code caught, honest not accused', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  await migrate(db);
  const engine = createRunnerEngine(db, KEY, exec, 4);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock, engine });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });
  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now: clock });

  const { bankId } = await content.createBank(db, ctx('a'), { name: 'Planted bank', codePrefix: 'PLT', topics: [{ label: 'Quant' }, { label: 'Code' }] });
  const add = async (input: Record<string, unknown>, blind: unknown) => {
    const r = await content.createItem(db, ctx('a'), bankId, input, KEY);
    assert.deepEqual(r.checks.errors, [], JSON.stringify(r.checks.errors));
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: blind, comment: 'Checked by hand, fine to use.' }, KEY);
  };
  const nouns = ['pens', 'books', 'bags', 'cups', 'lamps', 'chairs', 'shirts', 'plates', 'clocks', 'boxes', 'mats', 'jars'];
  for (let i = 0; i < 12; i++) await add({ kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `A shop sells ${i + 3} ${nouns[i]} for ${(i + 3) * (11 + i)} rupees. How much does one cost in rupees, roughly?`, options: [`${11 + i}`, `${13 + i}`, `${10 + i}`, `${15 + i}`], answer: ['A'], explanation: 'Divide the total by the number of items.' } }, ['A']);
  await add({ kind: 'coding', topic: 'code', difficulty: 'easy', content: { stem: 'Read n and a list of n numbers; print the largest sum of a window of n/3 numbers.', coding: { languages: ['python'], starter: { python: '# write your code' }, reference: { lang: 'python', code: 'print(0)' }, tests: [{ input: '3\n1 2 3', output: '3', sample: true }, ...[1, 2, 3, 4, 5].map((k) => ({ input: `${k}\n${k}`, output: `${k}`, sample: false }))], time_limit_ms: 2000 }, explanation: 'Slide a window of n/3 numbers and keep the best sum.' } }, null);
  const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title: 'Planted mock' });
  await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'fixed', shuffle_options: true, sections: [
    { key: 'q', title: 'Quant', minutes: 25, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 12 }] },
    { key: 'c', title: 'Code', minutes: 20, marks: { correct: 10, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'code', difficulty: 'easy', count: 1 }] },
  ] } });
  await assessments.requestPublish(db, ctx('a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('b'), assessmentId, true, {});

  type Who = { c: Client; examId: string; attempt: string; role: string };
  const people: Who[] = [];
  const roles = [...Array(49).fill('honest'), 'paster', 'collude1', 'collude1', 'collude2', 'collude2', 'collude3', 'collude3', 'copyA', 'copyA', 'copyB', 'copyB'];
  for (let i = 0; i < roles.length; i++) {
    const c = new Client(base);
    const r = await c.post('/candidate/auth/signup', { name: `Planted ${String(i + 1).padStart(2, '0')}`, email: `p${i}@plant.test`, password: 'exam-pass-123' });
    people.push({ c, examId: r.body.examId, attempt: '', role: roles[i] });
  }
  const opens = new Date(clock.getTime() + 20 * MIN);
  const { sittingId } = await sittings.createSitting(db, ctx('a'), { assessmentId, title: 'Planted mock', mode: 'scheduled', level: 'L1', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 50 * MIN).toISOString() });
  await sittings.addCandidates(db, ctx('a'), sittingId, { identifiers: people.map((p) => p.examId).join(', ') });
  advance(21 * MIN);
  const items: { mcq: string[]; code: string } = { mcq: [], code: '' };
  for (const p of people) {
    p.attempt = (await p.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;
    assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/start`, { client: { fullscreen: true } })).status, 200);
  }
  const paper = (await db.query<{ paper: any }>('SELECT paper FROM ex_attempt WHERE attempt_id = $1', [people[0].attempt])).rows[0].paper;
  for (const sec of (typeof paper === 'string' ? JSON.parse(paper) : paper).sections) for (const it of sec.items) (it.kind === 'coding' ? (items.code = it.item_id) : items.mcq.push(it.item_id));

  // What each kind of candidate answers.
  const shared: Record<string, string[]> = {};
  const answerFor = (p: Who): string[] => {
    if (p.role.startsWith('collude')) {
      // The pair copies each other: the same unusual wrong options (B or D) on 6 questions, right on the rest.
      shared[p.role] ??= items.mcq.map((_, i) => (i % 2 === 0 ? (rnd() < 0.5 ? 'B' : 'D') : 'A'));
      return shared[p.role];
    }
    const ability = 0.35 + rnd() * 0.6;
    return items.mcq.map(() => (rnd() < ability ? 'A' : rnd() < 0.7 ? 'C' : rnd() < 0.5 ? 'B' : 'D'));
  };
  const codeFor = (p: Who, i: number) => (p.role === 'copyA' ? (people.findIndex((x) => x.role === 'copyA') === i ? LONG : LONG_RENAMED) : p.role === 'copyB' ? (people.findIndex((x) => x.role === 'copyB') === i ? LONG2 : LONG2_COPY) : SHORT[i % SHORT.length]);
  let seq = 1;
  for (let i = 0; i < people.length; i++) {
    const p = people[i];
    const picks = answerFor(p);
    assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: items.mcq.map((id, k) => ({ itemId: id, response: [picks[k]], seq: seq++ })) })).status, 200);
    if (p.role === 'paster') {
      // Types the first line, then the whole solution appears two seconds later.
      await p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: [{ itemId: items.code, response: { lang: 'python', code: 'def read_numbers():\n' }, seq: seq++ }] });
      advance(2000);
      await p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: [{ itemId: items.code, response: { lang: 'python', code: LONG.replace(/values/g, 'xs').replace(/count/g, 'm') }, seq: seq++ }] });
    } else {
      await p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: [{ itemId: items.code, response: { lang: 'python', code: codeFor(p, i) }, seq: seq++ }] });
    }
    advance(20_000); // people spread out over the exam
  }
  advance(10 * MIN);
  for (const p of people) assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/submit`)).status, 200);
  await engine.worker.drain();
  advance(30 * MIN);
  await engine.housekeeping(clock);

  const rating = new Map((await db.query<{ attempt_id: string; rating: string; signals: { code: string; evidence?: any }[] }>('SELECT attempt_id, rating, signals FROM ex_integrity')).rows.map((r) => [r.attempt_id, r]));
  const has = (p: Who, code: string) => rating.get(p.attempt)!.signals.find((x) => x.code === code);
  const partner = (p: Who) => people.find((x) => x !== p && x.role === p.role)!;

  await t.test('every planted answer-sharing pair is caught, each naming the partner', async () => {
    for (const p of people.filter((x) => x.role.startsWith('collude'))) {
      const sg = has(p, 'pair:answers');
      assert.ok(sg, `${p.role} ${p.examId} caught`);
      assert.equal(sg!.evidence.other, partner(p).examId);
      assert.notEqual(rating.get(p.attempt)!.rating, 'green');
    }
  });

  await t.test('every copied-code pair is caught (renamed names and added comments do not hide it)', async () => {
    for (const p of people.filter((x) => x.role.startsWith('copy'))) {
      const all = rating.get(p.attempt)!.signals.filter((x) => x.code === 'pair:code').map((x) => x.evidence.other);
      assert.ok(all.includes(partner(p).examId), `${p.role} ${p.examId} matched with the partner (also: ${all.join(', ')})`);
    }
  });

  await t.test('the pasted block of code is flagged', async () => {
    assert.ok(has(people.find((p) => p.role === 'paster')!, 'event:text_jump'));
  });

  await t.test('no honest candidate is accused', async () => {
    const honest = people.filter((p) => p.role === 'honest');
    const wrong = honest.filter((p) => has(p, 'pair:answers') || has(p, 'pair:code') || has(p, 'event:text_jump'));
    for (const p of wrong) console.log('# wrongly flagged', p.examId, JSON.stringify(rating.get(p.attempt)!.signals));
    assert.deepEqual(wrong.map((p) => p.examId), [], 'no false pair or paste flags');
    assert.equal(honest.filter((p) => rating.get(p.attempt)!.rating === 'red').length, 0);
    const caught = people.filter((p) => p.role !== 'honest' && rating.get(p.attempt)!.rating !== 'green').length;
    console.log(`# planted: ${caught}/11 planted candidates rated amber/red; honest: ${honest.filter((p) => rating.get(p.attempt)!.rating === 'green').length}/49 green`);
  });
});
