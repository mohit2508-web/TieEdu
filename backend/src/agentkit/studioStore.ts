/**
 * Agent Playground / Pro Studio server side (AGENTIC_PLAYGROUND_PLAN.md §11.3):
 * the brain-usage ledger in Postgres, its migration, and the gateway the
 * /api/studio routes use.
 *
 * Postgres is optional, like the other PG-only modules: without it the
 * gateway still works on an in-memory ledger (spend is then per process and
 * resets on restart), and boot says so in the log.
 */

import { getPool, isDbReachable } from '../db/client';
import type { Band, ModelBlock, ModelMessage, ModelRequest } from './kit';
import { BudgetLedger, BudgetLimits, DEFAULT_LIMITS, MemoryLedger, UsageEntry, anthropicProvider, createGateway, startOfDayIst } from './gateway';

export class PgLedger implements BudgetLedger {
  async spent(key: string, since: Date): Promise<number> {
    const [kind, ...rest] = key.split(':');
    const id = rest.join(':');
    const col = kind === 'learner' ? 'learner_id' : kind === 'class' ? 'class_id' : kind === 'org' ? 'org_id' : null;
    const sql = col ? `SELECT COALESCE(SUM(usd), 0) AS s FROM pg_brain_usage WHERE ${col} = $1 AND at >= $2` : 'SELECT COALESCE(SUM(usd), 0) AS s FROM pg_brain_usage WHERE at >= $1';
    const r = await getPool().query(sql, col ? [id, since] : [since]);
    return Number(r.rows?.[0]?.s || 0);
  }
  async charge(e: UsageEntry): Promise<void> {
    await getPool().query(
      'INSERT INTO pg_brain_usage (learner_id, class_id, org_id, provider, model, input_tokens, output_tokens, usd, at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [e.scope.learner, e.scope.class || null, e.scope.org || null, e.provider, e.model, e.input, e.output, e.usd, e.at],
    );
  }
}

export async function runPlaygroundMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_brain_usage (
      usage_id      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      learner_id    TEXT NOT NULL,
      class_id      TEXT,
      org_id        TEXT,
      provider      TEXT NOT NULL,
      model         TEXT NOT NULL,
      input_tokens  INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      usd           NUMERIC(12, 6) NOT NULL DEFAULT 0,
      at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  await getPool().query('CREATE INDEX IF NOT EXISTS pg_brain_usage_learner_at ON pg_brain_usage (learner_id, at)');
  await getPool().query('CREATE INDEX IF NOT EXISTS pg_brain_usage_class_at ON pg_brain_usage (class_id, at)');
  await getPool().query('CREATE INDEX IF NOT EXISTS pg_brain_usage_org_at ON pg_brain_usage (org_id, at)');
  await getPool().query('CREATE INDEX IF NOT EXISTS pg_brain_usage_at ON pg_brain_usage (at)');
  return true;
}

let ledger: BudgetLedger = new MemoryLedger();
let ledgerKind: 'postgres' | 'memory' = 'memory';

export async function runPlaygroundBoot(): Promise<void> {
  const ok = await runPlaygroundMigrations();
  if (ok) {
    ledger = new PgLedger();
    ledgerKind = 'postgres';
    console.log('✅ [Playground] Brain-usage ledger on Postgres.');
  } else console.log('💡 [Playground] No database: AI brain spend is tracked in memory until restart.');
}

/** Pro learners' daily cap can be raised for a pilot with STUDIO_DAILY_USD. */
export function studioLimits(): BudgetLimits {
  const daily = Number(process.env.STUDIO_DAILY_USD);
  return { ...DEFAULT_LIMITS, learnerDailyUsd: daily > 0 ? daily : 1, callsPerMinute: 30 };
}

let gateway: ReturnType<typeof createGateway> | null = null;
let gatewayLedger: BudgetLedger | null = null;
export function studioGateway() {
  if (!gateway || gatewayLedger !== ledger) {
    gateway = createGateway({ provider: anthropicProvider(), ledger, limits: studioLimits() });
    gatewayLedger = ledger;
  }
  return gateway;
}

export async function usageToday(learner: string) {
  const limits = studioLimits();
  return { spent_usd: Math.round((await ledger.spent(`learner:${learner}`, startOfDayIst(new Date()))) * 1e6) / 1e6, limit_usd: limits.learnerDailyUsd, ledger: ledgerKind };
}

// ---------------------------------------------------------------------------
// Request checks: the browser sends the model request, so its shape and size
// are checked here before any of it reaches a provider.
// ---------------------------------------------------------------------------

export class StudioError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const LIMITS = { system: 20_000, messages: 80, blockText: 20_000, tools: 24, totalChars: 200_000 };
const BANDS: Band[] = ['explorer', 'builder', 'maker', 'pro'];

export function checkModelRequest(body: unknown): { req: ModelRequest; band: Band } {
  if (!isObj(body)) throw new StudioError(400, 'Send a JSON body.');
  const band: Band = BANDS.includes(body.band) ? body.band : 'pro';
  if (typeof body.system !== 'string' || body.system.length > LIMITS.system) throw new StudioError(400, 'The system prompt is missing or too long.');
  if (!Array.isArray(body.messages) || !body.messages.length || body.messages.length > LIMITS.messages) throw new StudioError(400, `Send 1 to ${LIMITS.messages} messages.`);
  let total = body.system.length;
  const messages: ModelMessage[] = body.messages.map((m: any, i: number): ModelMessage => {
    if (!isObj(m) || !['user', 'assistant'].includes(m.role) || !Array.isArray(m.content) || !m.content.length) throw new StudioError(400, `Message ${i + 1} is not valid.`);
    return {
      role: m.role,
      content: m.content.map((b: any): ModelBlock => {
        if (!isObj(b)) throw new StudioError(400, `Message ${i + 1} has a bad block.`);
        if (b.type === 'text' && typeof b.text === 'string' && b.text.length <= LIMITS.blockText) return (total += b.text.length), { type: 'text', text: b.text as string };
        if (b.type === 'tool_use' && typeof b.id === 'string' && typeof b.name === 'string' && isObj(b.input)) return (total += JSON.stringify(b.input).length), { type: 'tool_use', id: b.id.slice(0, 64), name: b.name.slice(0, 64), input: b.input };
        if (b.type === 'tool_result' && typeof b.toolUseId === 'string' && typeof b.content === 'string' && b.content.length <= LIMITS.blockText)
          return (total += b.content.length), { type: 'tool_result', toolUseId: b.toolUseId.slice(0, 64), content: b.content, ...(b.isError ? { isError: true } : {}) };
        throw new StudioError(400, `Message ${i + 1} has a block that is not allowed.`);
      }),
    };
  });
  if (total > LIMITS.totalChars) throw new StudioError(413, 'This conversation is too long. Start a new run.');
  const tools = Array.isArray(body.tools) ? body.tools : [];
  if (tools.length > LIMITS.tools) throw new StudioError(400, `At most ${LIMITS.tools} tools.`);
  const cleanTools = tools.map((t: any) => {
    if (!isObj(t) || typeof t.name !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(t.name) || typeof t.description !== 'string' || !isObj(t.inputSchema)) throw new StudioError(400, 'A tool definition is not valid.');
    return { name: t.name, description: t.description.slice(0, 2000), inputSchema: t.inputSchema };
  });
  const maxTokens = Math.max(1, Math.min(8000, Number(body.maxTokens) || 1024));
  const temperature = typeof body.temperature === 'number' && body.temperature >= 0 && body.temperature <= 1 ? body.temperature : undefined;
  return { band, req: { model: typeof body.model === 'string' ? body.model : undefined, system: body.system, messages, tools: cleanTools, maxTokens, ...(temperature !== undefined ? { temperature } : {}) } };
}

export const REFUSAL_STATUS: Record<string, number> = { budget: 402, moderation: 400, model: 400, rate: 429, unavailable: 503 };
