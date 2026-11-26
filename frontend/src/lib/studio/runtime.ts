/**
 * Pro Studio in the browser (AGENTIC_PLAYGROUND_PLAN.md phase 2): the agent,
 * its tools, SQL and search run here; only model calls go to the server
 * (/api/studio/model), so TiEEdu's key never reaches the browser.
 */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import { ModelRefusal, setSqlFactory, tableSql, hasSql } from '@/lib/agentkit';
import type { AgentSpec, Band, HttpClient, ModelClient, ModelResponse } from '@/lib/agentkit';

// ---- SQL (sql.js, SQLite in WebAssembly; wasm served from /sqljs) ----

let sqlReady: Promise<void> | null = null;

export function ensureSql(): Promise<void> {
  if (hasSql()) return Promise.resolve();
  sqlReady ??= import('sql.js')
    .then(async (mod: any) => {
      const init = (mod.default || mod) as (o: { locateFile: (f: string) => string }) => Promise<any>;
      const SQL = await init({ locateFile: (f) => `/sqljs/${f}` });
      setSqlFactory((tables) => {
        const db = new SQL.Database();
        for (const t of tables) {
          const { create, insert } = tableSql(t);
          db.run(create);
          const st = db.prepare(insert);
          for (const r of t.rows) st.run(r);
          st.free();
        }
        return {
          query(sql: string) {
            const res = db.exec(sql) as Array<{ columns: string[]; values: unknown[][] }>;
            const last = res[res.length - 1];
            return last ? { columns: last.columns, rows: last.values } : { columns: [], rows: [] };
          },
        };
      });
    })
    .catch((e) => {
      sqlReady = null;
      throw e;
    });
  return sqlReady;
}

// ---- the AI brain ----

export function studioModel(band: Band = 'pro'): ModelClient {
  return async (req) => {
    const res = await apiFetch(`${API_BASE_URL}/studio/model`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...req, band }),
    });
    const body = await res.json().catch(() => null);
    if (res.status === 401) throw new ModelRefusal('unavailable', 'Sign in to use the AI brain.');
    if (!res.ok) throw new ModelRefusal((body?.code as any) || 'unavailable', body?.error || `The AI brain could not answer (${res.status}).`);
    return body as ModelResponse;
  };
}

export interface Usage {
  spent_usd: number;
  limit_usd: number;
}

export async function fetchUsage(): Promise<Usage | null> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/studio/usage`);
    return res.ok ? ((await res.json()) as Usage) : null;
  } catch {
    return null;
  }
}

// ---- saved work (this device) ----

const KEY = 'tieedu.studio.v1';

export function loadAgent(labId: string): AgentSpec | null {
  try {
    const raw = localStorage.getItem(`${KEY}.agent.${labId}`);
    return raw ? (JSON.parse(raw) as AgentSpec) : null;
  } catch {
    return null;
  }
}

export function saveAgent(labId: string, spec: AgentSpec): boolean {
  try {
    localStorage.setItem(`${KEY}.agent.${labId}`, JSON.stringify(spec));
    return true;
  } catch {
    return false;
  }
}

export type LevelState = Partial<Record<'L1' | 'L2', { passed: boolean; at: string }>>;

export function loadLevels(labId: string): LevelState {
  try {
    return JSON.parse(localStorage.getItem(`${KEY}.levels.${labId}`) || '{}');
  } catch {
    return {};
  }
}

export function saveLevel(labId: string, level: 'L1' | 'L2', passed: boolean): LevelState {
  const all = loadLevels(labId);
  if (passed || !all[level]?.passed) all[level] = { passed, at: new Date().toISOString() };
  try {
    localStorage.setItem(`${KEY}.levels.${labId}`, JSON.stringify(all));
  } catch {
    /* kept for this visit only */
  }
  return all;
}

// ---- custom HTTP tools: called straight from this browser ----

/**
 * The learner's own API calls go from their browser, not our servers, so a
 * custom tool can never reach TiEEdu's network. The API must allow browser
 * calls (CORS); if it does not, the agent sees a clear error.
 */
export const browserHttp: HttpClient = async (req) => {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10_000);
  try {
    const res = await fetch(req.url, {
      method: req.method,
      headers: req.body ? { 'Content-Type': 'application/json' } : undefined,
      body: req.body,
      signal: ctl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    return { status: res.status, body: (await res.text()).slice(0, 20_000) };
  } catch (e: any) {
    throw new Error(e?.name === 'AbortError' ? 'The API took longer than 10 seconds.' : 'The API could not be reached from the browser (it may not allow browser calls).');
  } finally {
    clearTimeout(timer);
  }
};
