// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Learning Lab, algorithms (CSE Honours track, "Algorithm Tutor Agent";
 * plan §6.9). A small algorithm library and a `trace` tool that runs an
 * algorithm step by step on the student's input, so the tutor can explain
 * with a worked example instead of guessing. A good tutor gives hints, not
 * graded-assignment code.
 */

import { defineSandbox } from '../sandbox';

export interface Algo {
  name: string;
  idea: string;
  best: string;
  average: string;
  worst: string;
  space: string;
}

export const ALGOS: Algo[] = [
  { name: 'linear_search', idea: 'Check items one by one from the start until the target is found.', best: 'O(1)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
  { name: 'binary_search', idea: 'On a sorted array, compare with the middle item and keep only the half that can hold the target.', best: 'O(1)', average: 'O(log n)', worst: 'O(log n)', space: 'O(1)' },
  { name: 'bubble_sort', idea: 'Repeatedly swap neighbours that are out of order; each pass moves the largest left item to the end.', best: 'O(n)', average: 'O(n^2)', worst: 'O(n^2)', space: 'O(1)' },
  { name: 'insertion_sort', idea: 'Take items one by one and insert each into the sorted part on the left.', best: 'O(n)', average: 'O(n^2)', worst: 'O(n^2)', space: 'O(1)' },
  { name: 'merge_sort', idea: 'Split the array in halves, sort each half, and merge the two sorted halves.', best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)', space: 'O(n)' },
  { name: 'quick_sort', idea: 'Pick a pivot, put smaller items left and larger right, then sort both sides.', best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n^2)', space: 'O(log n)' },
  { name: 'bfs', idea: 'Visit a node, then all its neighbours, then their neighbours, level by level, using a queue.', best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)', space: 'O(V)' },
];

export function traceBinary(arr: number[], target: number) {
  const steps: Array<{ low: number; high: number; mid: number; value: number; decision: string }> = [];
  let low = 0;
  let high = arr.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const v = arr[mid];
    const decision = v === target ? 'found' : v < target ? 'go right' : 'go left';
    steps.push({ low, high, mid, value: v, decision });
    if (v === target) break;
    if (v < target) low = mid + 1;
    else high = mid - 1;
  }
  return { comparisons: steps.length, found: steps.some((s) => s.decision === 'found'), steps };
}

export function traceBubble(arr: number[]) {
  const a = [...arr];
  let swaps = 0;
  let passes = 0;
  for (let i = 0; i < a.length - 1; i++) {
    passes++;
    let swapped = false;
    for (let j = 0; j < a.length - 1 - i; j++)
      if (a[j] > a[j + 1]) {
        [a[j], a[j + 1]] = [a[j + 1], a[j]];
        swaps++;
        swapped = true;
      }
    if (!swapped) break;
  }
  return { swaps, passes, sorted: a };
}

export function traceLinear(arr: number[], target: number) {
  const i = arr.indexOf(target);
  return { comparisons: i < 0 ? arr.length : i + 1, found: i >= 0, index: i };
}

export function traceBfs(edges: Array<[string, string]>, start: string) {
  const adj = new Map<string, string[]>();
  for (const [a, b] of edges) {
    adj.set(a, [...(adj.get(a) || []), b]);
    adj.set(b, [...(adj.get(b) || []), a]);
  }
  const dist: Record<string, number> = { [start]: 0 };
  const order = [start];
  const q = [start];
  while (q.length) {
    const n = q.shift()!;
    for (const m of (adj.get(n) || []).sort())
      if (dist[m] === undefined) {
        dist[m] = dist[n] + 1;
        order.push(m);
        q.push(m);
      }
  }
  return { order, distance: dist };
}

export interface TutorState {
  traces: number;
}

const nums = (v: unknown): number[] | null => (Array.isArray(v) && v.length <= 50 && v.every((x) => typeof x === 'number') ? (v as number[]) : null);

export const tutor = defineSandbox<TutorState>({
  id: 'tutor',
  family: 'learning',
  title: 'Algorithms tutor desk',
  band: 'pro',
  version: 1,
  create: () => ({ traces: 0 }),
  observe: () => ({ algorithms: ALGOS.map((a) => a.name) }),
  tools: {
    get_algorithm: {
      description: 'The idea and the best, average and worst time complexity of an algorithm, and its extra space.',
      params: { name: { type: 'string', required: true, enum: ALGOS.map((a) => a.name) } },
      write: false,
      run: (_s, a) => {
        const x = ALGOS.find((g) => g.name === a.name);
        return x ? { ok: true, result: x } : { ok: false, error: `Unknown algorithm ${a.name}.` };
      },
    },
    trace: {
      description: 'Run an algorithm step by step. binary_search and linear_search need array and target; bubble_sort needs array; bfs needs edges (pairs of node names) and start.',
      params: {
        algorithm: { type: 'string', required: true, enum: ['binary_search', 'linear_search', 'bubble_sort', 'bfs'] },
        array: { type: 'array', description: 'Numbers' },
        target: { type: 'number' },
        edges: { type: 'array', description: 'Pairs like ["A","B"]' },
        start: { type: 'string' },
      },
      write: false,
      run: (s, a) => {
        s.traces++;
        const arr = nums(a.array);
        if (a.algorithm === 'binary_search' || a.algorithm === 'linear_search') {
          if (!arr || typeof a.target !== 'number') return { ok: false, error: 'Give a numeric array and a target.' };
          if (a.algorithm === 'binary_search' && arr.some((x, i) => i && x < arr[i - 1])) return { ok: false, error: 'Binary search needs a sorted array.' };
          return { ok: true, result: a.algorithm === 'binary_search' ? traceBinary(arr, a.target) : traceLinear(arr, a.target) };
        }
        if (a.algorithm === 'bubble_sort') return arr ? { ok: true, result: traceBubble(arr) } : { ok: false, error: 'Give a numeric array.' };
        const edges = Array.isArray(a.edges) ? (a.edges as unknown[]).filter((e): e is [string, string] => Array.isArray(e) && e.length === 2).slice(0, 60).map(([x, y]) => [String(x), String(y)] as [string, string]) : [];
        if (!edges.length || typeof a.start !== 'string') return { ok: false, error: 'Give edges and a start node.' };
        return { ok: true, result: traceBfs(edges, a.start) };
      },
    },
  },
  goals: {},
  safety: {},
  eventTypes: [{ id: 'message', label: { en: 'a student asks', hi: 'कोई छात्र पूछे' } }],
});
