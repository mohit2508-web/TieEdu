// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Provider-neutral model interface. The kit never imports an SDK: the host
 * (backend gateway, a test, or a learner's exported code) passes a
 * `ModelClient`. The backend adapts this to Anthropic and can add others.
 */

export type ModelBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; toolUseId: string; content: string; isError?: boolean };

export interface ModelMessage {
  role: 'user' | 'assistant';
  content: ModelBlock[];
}

export interface ModelTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ModelRequest {
  model?: string;
  system: string;
  messages: ModelMessage[];
  tools: ModelTool[];
  maxTokens: number;
  temperature?: number;
}

export interface ModelResponse {
  content: ModelBlock[];
  stop: 'end' | 'tool_use' | 'max_tokens' | 'refusal' | 'other';
  model: string;
  usage: { input: number; output: number };
  /** Filled by the gateway, which knows prices. */
  usd: number;
}

export type ModelClient = (req: ModelRequest) => Promise<ModelResponse>;

/** Thrown by a gateway when a call is refused (budget, moderation, model). */
export class ModelRefusal extends Error {
  constructor(public code: 'budget' | 'moderation' | 'model' | 'unavailable' | 'rate', message: string) {
    super(message);
  }
}
