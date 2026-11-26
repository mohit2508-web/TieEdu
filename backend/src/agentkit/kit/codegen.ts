// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Code export (plan §5.4): turn an LLM-brain Agent Spec into a runnable
 * Python or TypeScript program with the Anthropic SDK tool-use loop. Tools
 * become stub functions for the learner to connect to real data; guardrails
 * become checks in the loop.
 */

import type { AgentSpec, Guardrail } from './spec';
import type { SandboxDef } from './sandbox';
import { toolSchemas } from './sandbox';

function exportPrompt(spec: AgentSpec, sandbox: SandboxDef): string {
  const rules = spec.guardrails
    .map((g: Guardrail) =>
      g.kind === 'never' ? `- Never use the tool "${g.tool}".` : g.kind === 'approve' ? `- Ask the user before using "${g.tool}".` : g.kind === 'no_pii' ? '- Never share phone numbers, email addresses, home addresses or ID numbers.' : `- Keep the cost of a task under $${g.usd}.`,
    )
    .join('\n');
  return [`You are "${spec.name}", an AI agent working with ${sandbox.title}.`, spec.goal ? `Your goal: ${spec.goal}` : '', spec.instructions || '', rules ? `Safety rules:\n${rules}` : '', 'Use your tools to find facts. Answer in plain words.'].filter(Boolean).join('\n\n');
}

const pyStr = (s: string) => `"""${s.replace(/\\/g, '\\\\').replace(/"""/g, '\\"\\"\\"')}"""`;
const pyName = (s: string) => s.replace(/[^a-zA-Z0-9_]/g, '_');

export function toPython(spec: AgentSpec, sandbox: SandboxDef): string {
  const tools = toolSchemas(sandbox, spec.tools);
  const never = spec.guardrails.filter((g) => g.kind === 'never').map((g: any) => g.tool);
  const approve = spec.guardrails.filter((g) => g.kind === 'approve').map((g: any) => g.tool);
  const stubs = tools
    .map((t) => {
      const props = (t.inputSchema as any).properties || {};
      const req: string[] = (t.inputSchema as any).required || [];
      const args = Object.keys(props).map((p) => (req.includes(p) ? pyName(p) : `${pyName(p)}=None`));
      return `def ${pyName(t.name)}(${args.join(', ')}):\n    """${t.description.replace(/"""/g, '')}"""\n    # TODO: connect this tool to your real data or API.\n    raise NotImplementedError("${t.name} is not connected yet")\n`;
    })
    .join('\n\n');
  return `"""
${spec.name}: an AI agent exported from TiEEdu Pro Studio.

Run it:
    pip install anthropic
    export ANTHROPIC_API_KEY=your-key
    python agent.py "your question"
"""
import json
import sys

import anthropic

MODEL = ${JSON.stringify(spec.brain.model || 'claude-haiku-5-5')}
MAX_STEPS = ${spec.loop.maxSteps}
SYSTEM = ${pyStr(exportPrompt(spec, sandbox))}

TOOLS = json.loads(${pyStr(JSON.stringify(tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })), null, 2))})

NEVER = ${JSON.stringify(never)}
ASK_FIRST = ${JSON.stringify(approve)}


${stubs || '# This agent has no tools.\n'}

HANDLERS = {${tools.map((t) => `"${t.name}": ${pyName(t.name)}`).join(', ')}}


def run_tool(name, args):
    if name in NEVER:
        return {"error": "Blocked by a safety rule."}
    if name in ASK_FIRST and input(f"Allow {name} {args}? [y/N] ").strip().lower() != "y":
        return {"error": "A human said no."}
    return HANDLERS[name](**args)


def run(question):
    client = anthropic.Anthropic()
    messages = [{"role": "user", "content": question}]
    for _ in range(MAX_STEPS):
        resp = client.messages.create(model=MODEL, max_tokens=1024, system=SYSTEM, tools=TOOLS, messages=messages)
        messages.append({"role": "assistant", "content": resp.content})
        if resp.stop_reason != "tool_use":
            return "".join(b.text for b in resp.content if b.type == "text")
        results = []
        for block in resp.content:
            if block.type != "tool_use":
                continue
            try:
                out = run_tool(block.name, block.input)
                results.append({"type": "tool_result", "tool_use_id": block.id, "content": json.dumps(out, default=str)[:8000]})
            except Exception as err:  # the model sees the error and can try again
                results.append({"type": "tool_result", "tool_use_id": block.id, "content": str(err), "is_error": True})
        messages.append({"role": "user", "content": results})
    return "Stopped after the step limit."


if __name__ == "__main__":
    print(run(" ".join(sys.argv[1:]) or "Hello"))
`;
}

export function toTypeScript(spec: AgentSpec, sandbox: SandboxDef): string {
  const tools = toolSchemas(sandbox, spec.tools);
  const never = spec.guardrails.filter((g) => g.kind === 'never').map((g: any) => g.tool);
  const stubs = tools
    .map((t) => {
      const props = Object.keys((t.inputSchema as any).properties || {});
      return `  // ${t.description}\n  ${JSON.stringify(t.name)}: async (${props.length ? `{ ${props.join(', ')} }: any` : '_args: any'}) => {\n    // TODO: connect this tool to your real data or API.\n    throw new Error('${t.name} is not connected yet');\n  },`;
    })
    .join('\n');
  return `/**
 * ${spec.name}: an AI agent exported from TiEEdu Pro Studio.
 *
 *   npm install @anthropic-ai/sdk
 *   ANTHROPIC_API_KEY=your-key npx tsx agent.ts "your question"
 */
import Anthropic from '@anthropic-ai/sdk';

const MODEL = ${JSON.stringify(spec.brain.model || 'claude-haiku-5-5')};
const MAX_STEPS = ${spec.loop.maxSteps};
const SYSTEM = ${JSON.stringify(exportPrompt(spec, sandbox))};
const TOOLS: Anthropic.Tool[] = ${JSON.stringify(tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })), null, 2)};
const NEVER = new Set<string>(${JSON.stringify(never)});

const handlers: Record<string, (args: any) => Promise<unknown>> = {
${stubs}
};

export async function run(question: string): Promise<string> {
  const client = new Anthropic();
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: question }];
  for (let i = 0; i < MAX_STEPS; i++) {
    const resp = await client.messages.create({ model: MODEL, max_tokens: 1024, system: SYSTEM, tools: TOOLS, messages });
    messages.push({ role: 'assistant', content: resp.content });
    if (resp.stop_reason !== 'tool_use') return resp.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of resp.content) {
      if (block.type !== 'tool_use') continue;
      try {
        if (NEVER.has(block.name)) throw new Error('Blocked by a safety rule.');
        const out = await handlers[block.name](block.input);
        results.push({ type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(out).slice(0, 8000) });
      } catch (err) {
        results.push({ type: 'tool_result', tool_use_id: block.id, content: String(err), is_error: true });
      }
    }
    messages.push({ role: 'user', content: results });
  }
  return 'Stopped after the step limit.';
}

run(process.argv.slice(2).join(' ') || 'Hello').then(console.log);
`;
}
