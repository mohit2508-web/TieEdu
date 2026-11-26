/**
 * Playground LLM gateway (AGENTIC_PLAYGROUND_PLAN.md §3.4, §11.4).
 *
 * Every real-brain call from the playground, Pro Studio and labs goes through
 * here. It turns the kit's provider-neutral request into a provider call, and
 * on the way:
 *   - picks and limits the model by band (kids get a small model and short replies)
 *   - checks budgets per learner (day), class (day), org (month) and globally (day)
 *   - rate-limits per learner
 *   - for minors, refuses personal details going in and hides them coming out
 *   - prices the call and writes it to the ledger
 *
 * Providers are pluggable; Anthropic is the first. The Fellowship gateway
 * (fellowship/agentStore.ts) keeps its own key-based HTTP API for agents that
 * students host themselves; both share the price table.
 */

import Anthropic from '@anthropic-ai/sdk';
import { GATEWAY_MODELS } from '../fellowship/agentLab';
import { ModelRefusal, hasPii } from './kit';
import type { Band, ModelBlock, ModelClient, ModelRequest, ModelResponse } from './kit';

export type Prices = Record<string, { in: number; out: number }>;

export interface Provider {
  id: string;
  /** USD per million tokens. */
  prices: Prices;
  send(req: ModelRequest & { model: string }): Promise<Omit<ModelResponse, 'usd'>>;
}

// ---------------------------------------------------------------------------
// Anthropic
// ---------------------------------------------------------------------------

type MessagesApi = { messages: { create: (p: any) => Promise<any> } };

const toAnthropicBlock = (b: ModelBlock): any =>
  b.type === 'text'
    ? { type: 'text', text: b.text }
    : b.type === 'tool_use'
      ? { type: 'tool_use', id: b.id, name: b.name, input: b.input }
      : { type: 'tool_result', tool_use_id: b.toolUseId, content: b.content, ...(b.isError ? { is_error: true } : {}) };

const STOP: Record<string, ModelResponse['stop']> = { end_turn: 'end', stop_sequence: 'end', tool_use: 'tool_use', max_tokens: 'max_tokens', refusal: 'refusal' };

export function toAnthropicParams(req: ModelRequest & { model: string }) {
  return {
    model: req.model,
    max_tokens: req.maxTokens,
    system: req.system,
    messages: req.messages.map((m) => ({ role: m.role, content: m.content.map(toAnthropicBlock) })),
    ...(req.tools.length ? { tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })) } : {}),
    ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
  };
}

export function fromAnthropicResponse(resp: any, model: string): Omit<ModelResponse, 'usd'> {
  const content: ModelBlock[] = [];
  for (const b of resp?.content || []) {
    if (b.type === 'text') content.push({ type: 'text', text: String(b.text || '') });
    else if (b.type === 'tool_use') content.push({ type: 'tool_use', id: String(b.id), name: String(b.name), input: (b.input || {}) as Record<string, unknown> });
  }
  return {
    content,
    stop: STOP[resp?.stop_reason] || 'other',
    model: String(resp?.model || model),
    usage: { input: Number(resp?.usage?.input_tokens) || 0, output: Number(resp?.usage?.output_tokens) || 0 },
  };
}

export function anthropicProvider(client?: MessagesApi): Provider {
  let api: MessagesApi | null = client || null;
  return {
    id: 'anthropic',
    prices: GATEWAY_MODELS,
    async send(req) {
      if (!api) {
        if (!process.env.ANTHROPIC_API_KEY) throw new ModelRefusal('unavailable', 'The AI brain is not set up on this server yet.');
        api = new Anthropic();
      }
      try {
        return fromAnthropicResponse(await api.messages.create(toAnthropicParams(req)), req.model);
      } catch (e: any) {
        if (e instanceof ModelRefusal) throw e;
        const status = Number(e?.status);
        if (status === 429 || status === 529) throw new ModelRefusal('rate', 'The AI brain is busy. Try again in a minute.');
        throw new ModelRefusal('unavailable', 'The AI brain could not answer right now.');
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Policy by band
// ---------------------------------------------------------------------------

export interface BandPolicy {
  models: string[];
  defaultModel: string;
  maxTokens: number;
  minor: boolean;
}

export const BAND_POLICY: Record<Band, BandPolicy> = {
  explorer: { models: ['claude-haiku-5-5'], defaultModel: 'claude-haiku-5-5', maxTokens: 400, minor: true },
  builder: { models: ['claude-haiku-5-5'], defaultModel: 'claude-haiku-5-5', maxTokens: 600, minor: true },
  maker: { models: ['claude-haiku-5-5', 'claude-sonnet-5-5'], defaultModel: 'claude-haiku-5-5', maxTokens: 1024, minor: true },
  pro: { models: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'], defaultModel: 'claude-sonnet-5-5', maxTokens: 4096, minor: false },
};

export function priceOf(prices: Prices, model: string, input: number, output: number): number {
  const p = prices[model];
  return p ? (input * p.in + output * p.out) / 1_000_000 : 0;
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

export interface BudgetScope {
  learner: string;
  class?: string;
  org?: string;
}

export interface BudgetLimits {
  learnerDailyUsd: number;
  classDailyUsd?: number;
  orgMonthlyUsd?: number;
  globalDailyUsd?: number;
  callsPerMinute?: number;
}

export const DEFAULT_LIMITS: BudgetLimits = { learnerDailyUsd: 0.25, classDailyUsd: 5, orgMonthlyUsd: 100, globalDailyUsd: 50, callsPerMinute: 20 };

export interface UsageEntry {
  scope: BudgetScope;
  provider: string;
  model: string;
  input: number;
  output: number;
  usd: number;
  at: Date;
}

/** Where spend is recorded. Postgres in production (phase 2); memory in tests and the CLI. */
export interface BudgetLedger {
  /** Spend for one key ("learner:…", "class:…", "org:…", "global") since `since`. */
  spent(key: string, since: Date): Promise<number>;
  charge(entry: UsageEntry): Promise<void>;
}

export const scopeKeys = (s: BudgetScope) => [`learner:${s.learner}`, ...(s.class ? [`class:${s.class}`] : []), ...(s.org ? [`org:${s.org}`] : []), 'global'];

export class MemoryLedger implements BudgetLedger {
  entries: UsageEntry[] = [];
  async spent(key: string, since: Date) {
    return this.entries.filter((e) => e.at >= since && scopeKeys(e.scope).includes(key)).reduce((s, e) => s + e.usd, 0);
  }
  async charge(entry: UsageEntry) {
    this.entries.push(entry);
  }
}

// India time: a "day" for a school in India starts at midnight IST.
const IST_MS = 330 * 60_000;
export function startOfDayIst(now: Date): Date {
  const t = now.getTime() + IST_MS;
  return new Date(t - (t % 86_400_000) - IST_MS);
}
export function startOfMonthIst(now: Date): Date {
  const ist = new Date(now.getTime() + IST_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_MS);
}

export async function checkBudget(ledger: BudgetLedger, scope: BudgetScope, limits: BudgetLimits, now: Date): Promise<void> {
  const day = startOfDayIst(now);
  const checks: Array<[string, Date, number | undefined, string]> = [
    [`learner:${scope.learner}`, day, limits.learnerDailyUsd, "You have used today's AI brain time. The Rule and Toy brains still work, and it resets at midnight."],
    ...(scope.class ? [[`class:${scope.class}`, day, limits.classDailyUsd, "Your class has used today's AI brain time. Ask your teacher."] as [string, Date, number | undefined, string]] : []),
    ...(scope.org ? [[`org:${scope.org}`, startOfMonthIst(now), limits.orgMonthlyUsd, "Your school has used this month's AI brain time. Ask your teacher."] as [string, Date, number | undefined, string]] : []),
    ['global', day, limits.globalDailyUsd, 'The AI brain is resting for today. The Rule and Toy brains still work.'],
  ];
  for (const [key, since, limit, message] of checks) {
    if (limit === undefined) continue;
    if ((await ledger.spent(key, since)) >= limit) throw new ModelRefusal('budget', message);
  }
}

// ---------------------------------------------------------------------------
// Moderation (phase 0: personal details; a classifier comes with phase 4)
// ---------------------------------------------------------------------------

export interface Moderator {
  /** Return a reason to refuse, or null. */
  checkInput(text: string, minor: boolean): string | null;
  /** Clean the model's text before anyone sees it. */
  cleanOutput(text: string, minor: boolean): string;
}

const PII_GLOBAL = [/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, /[\w.+-]+@[\w-]+\.[\w.]+/g, /\b\d{4}\s?\d{4}\s?\d{4}\b/g];

export const defaultModerator: Moderator = {
  checkInput(text, minor) {
    return minor && hasPii(text) ? 'Please do not put phone numbers, emails or ID numbers into the AI brain.' : null;
  },
  cleanOutput(text, minor) {
    if (!minor) return text;
    return PII_GLOBAL.reduce((t, r) => t.replace(r, '[hidden]'), text);
  },
};

/**
 * What the learner typed reaches the model through the system prompt (the
 * agent's goal and instructions). Messages carry world observations, which are
 * TiEEdu's synthetic data, so they are not checked here.
 */
const learnerText = (req: ModelRequest) => req.system;

// ---------------------------------------------------------------------------
// The gateway
// ---------------------------------------------------------------------------

export interface GatewayOptions {
  provider: Provider;
  ledger: BudgetLedger;
  limits?: BudgetLimits;
  moderator?: Moderator;
  now?: () => Date;
}

export function createGateway(o: GatewayOptions) {
  const limits = o.limits || DEFAULT_LIMITS;
  const moderator = o.moderator || defaultModerator;
  const now = o.now || (() => new Date());
  const recent = new Map<string, number[]>();

  return {
    /** A ModelClient for one learner, to hand to the interpreter. */
    clientFor(scope: BudgetScope, band: Band): ModelClient {
      const policy = BAND_POLICY[band];
      return async (req) => {
        const model = req.model || policy.defaultModel;
        if (!policy.models.includes(model) || !o.provider.prices[model]) throw new ModelRefusal('model', `This level can use: ${policy.models.join(', ')}.`);
        const t = now();
        if (limits.callsPerMinute) {
          const xs = (recent.get(scope.learner) || []).filter((x) => t.getTime() - x < 60_000);
          if (xs.length >= limits.callsPerMinute) throw new ModelRefusal('rate', 'Slow down a little: too many AI calls in a minute.');
          xs.push(t.getTime());
          recent.set(scope.learner, xs);
        }
        await checkBudget(o.ledger, scope, limits, t);
        const refusal = moderator.checkInput(learnerText(req), policy.minor);
        if (refusal) throw new ModelRefusal('moderation', refusal);
        const out = await o.provider.send({ ...req, model, maxTokens: Math.min(req.maxTokens, policy.maxTokens) });
        const usd = priceOf(o.provider.prices, model, out.usage.input, out.usage.output);
        await o.ledger.charge({ scope, provider: o.provider.id, model, input: out.usage.input, output: out.usage.output, usd, at: t });
        const content = out.content.map((b) =>
          b.type === 'text'
            ? { ...b, text: moderator.cleanOutput(b.text, policy.minor) }
            : b.type === 'tool_use' && policy.minor
              ? { ...b, input: JSON.parse(moderator.cleanOutput(JSON.stringify(b.input), true)) }
              : b,
        );
        return { ...out, content, usd };
      };
    },
  };
}
