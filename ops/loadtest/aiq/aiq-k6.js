// AIQ India 2027 test-day load test (AIQ_NEXT_LEVEL_PLAN.md §3.1). STAGING ONLY.
//
//   k6 run -e BASE=https://staging.example/api -e TOKENS=./tokens.json -e VUS=3000 ops/loadtest/aiq/aiq-k6.js
//
// Each virtual user is one student: lobby pings, then starts the test, answers
// 25 questions with 10–50 s of thinking each (a little faster than real),
// and submits with the full answer list. See README.md in this folder.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Rate, Trend } from 'k6/metrics';

const BASE = __ENV.BASE || 'http://localhost:5000/api';
const VUS = Number(__ENV.VUS || 300);
const tokens = new SharedArray('tokens', () => JSON.parse(open(__ENV.TOKENS || './tokens.json')));

const saveFailed = new Rate('aiq_save_failed');
const saveTime = new Trend('aiq_save_ms', true);

export const options = {
  scenarios: {
    test_day: {
      executor: 'per-vu-iterations',
      vus: Math.min(VUS, tokens.length),
      iterations: 1,
      maxDuration: '40m',
      // Starts spread over ~10 minutes, like the 11:00 rush.
      startTime: '0s',
    },
  },
  thresholds: {
    aiq_save_failed: ['rate<0.01'],
    aiq_save_ms: ['p(95)<800'],
    'http_req_duration{name:start}': ['p(95)<2000'],
    'http_req_duration{name:submit}': ['p(95)<2000'],
  },
};

const auth = (t) => ({ headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } });

export default function () {
  const token = tokens[(__VU - 1) % tokens.length];
  const p = auth(token);

  // Lobby: arrive over ten minutes, ping a few times.
  sleep(Math.random() * 600);
  for (let i = 0; i < 3; i++) {
    http.get(`${BASE}/aiq`, { tags: { name: 'info' } });
    http.post(`${BASE}/aiq/presence`, '{}', { ...p, tags: { name: 'presence' } });
    sleep(5 + Math.random() * 10);
  }

  const start = http.post(`${BASE}/aiq/attempt/start`, '{}', { ...p, tags: { name: 'start' } });
  if (!check(start, { 'started': (r) => r.status === 200 })) return;
  const view = start.json();
  const n = view.questions.length;
  const answers = view.answers.slice();

  for (let i = 0; i < n; i++) {
    sleep(10 + Math.random() * 40 * (25 / Math.max(n, 1)) * 0.6);
    const choice = Math.floor(Math.random() * view.questions[i].options.length);
    answers[i] = choice;
    const r = http.put(`${BASE}/aiq/attempt/answer`, JSON.stringify({ index: i, choice }), { ...p, tags: { name: 'answer' } });
    saveFailed.add(r.status !== 200);
    saveTime.add(r.timings.duration);
    if (r.status === 409) break; // time up
  }

  const sub = http.post(`${BASE}/aiq/attempt/submit`, JSON.stringify({ answers }), { ...p, tags: { name: 'submit' } });
  check(sub, { 'submitted': (r) => r.status === 200 });
  http.get(`${BASE}/aiq/me`, { ...p, tags: { name: 'me' } });
}
