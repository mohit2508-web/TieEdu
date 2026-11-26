// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Evaluates spec expressions (JSON trees) and fills `{{path}}` templates.
 * No `eval`, no prototype access: a path segment like `__proto__` reads nothing.
 */

import type { Expr } from './spec';

export interface Scope {
  event: Record<string, unknown> | null;
  state: unknown;
  memory: Record<string, unknown>;
  last: unknown;
  step: number;
  slots: Record<string, unknown>;
  item?: unknown;
  /** Decides `{ intent }` expressions; only the toy brain sets one. */
  intent?: (name: string) => boolean;
}

const BLOCKED = new Set(['__proto__', 'prototype', 'constructor']);

export function readPath(scope: Scope, path: string): unknown {
  const parts = path.split('.');
  let cur: any = (scope as any)[parts[0]];
  for (let i = 1; i < parts.length; i++) {
    const k = parts[i];
    if (cur === null || cur === undefined || BLOCKED.has(k)) return undefined;
    if (typeof cur !== 'object') return undefined;
    cur = Object.prototype.hasOwnProperty.call(cur, k) ? cur[k] : undefined;
  }
  return cur;
}

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v));
const eq = (a: unknown, b: unknown) => (typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() === b.toLowerCase() : JSON.stringify(a) === JSON.stringify(b));

export function truthy(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  return !!v;
}

export function evalExpr(e: Expr | undefined, scope: Scope): unknown {
  if (e === undefined) return undefined;
  if (e === null || typeof e !== 'object') return e;
  if ('var' in e) return readPath(scope, e.var);
  if ('intent' in e) return scope.intent ? scope.intent(e.intent) : false;
  const a = e.args.map((x) => () => evalExpr(x, scope));
  switch (e.op) {
    case 'eq':
      return eq(a[0]?.(), a[1]?.());
    case 'neq':
      return !eq(a[0]?.(), a[1]?.());
    case 'gt':
      return num(a[0]?.()) > num(a[1]?.());
    case 'gte':
      return num(a[0]?.()) >= num(a[1]?.());
    case 'lt':
      return num(a[0]?.()) < num(a[1]?.());
    case 'lte':
      return num(a[0]?.()) <= num(a[1]?.());
    case 'and':
      return a.every((f) => truthy(f()));
    case 'or':
      return a.some((f) => truthy(f()));
    case 'not':
      return !truthy(a[0]?.());
    case 'contains': {
      const hay = a[0]?.();
      const needle = a[1]?.();
      if (Array.isArray(hay)) return hay.some((h) => eq(h, needle));
      return String(hay ?? '').toLowerCase().includes(String(needle ?? '').toLowerCase());
    }
    case 'in': {
      const list = a[1]?.();
      const v = a[0]?.();
      return Array.isArray(list) && list.some((x) => eq(x, v));
    }
    case 'exists': {
      const v = a[0]?.();
      return v !== undefined && v !== null && v !== '';
    }
    case 'len': {
      const v = a[0]?.();
      return Array.isArray(v) || typeof v === 'string' ? v.length : 0;
    }
    case 'lower':
      return String(a[0]?.() ?? '').toLowerCase();
    case 'add':
      return a.reduce((s, f) => s + num(f()), 0);
    case 'sub':
      return num(a[0]?.()) - num(a[1]?.());
    default:
      return undefined;
  }
}

/** `"Hi {{event.from}}!"` → `"Hi Riya!"`. Objects print as compact JSON. */
export function fillTemplate(text: string, scope: Scope): string {
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, path: string) => {
    const v = readPath(scope, path);
    if (v === undefined || v === null) return '';
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  });
}
