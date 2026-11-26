/**
 * Agent Playground phase 2.4: custom HTTP tools, OpenAPI import, code export
 * of custom tools (AGENTIC_PLAYGROUND_PLAN.md §5.2 TOOL).
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { LABS, buildRequest, checkCustomTool, openApiToTools, runAgent, toPython, toTypeScript, validateSpec } from '../src/agentkit/serverKit';
import type { AgentSpec, CustomTool, HttpRequest, ModelClient, ModelResponse } from '../src/agentkit/serverKit';

function scripted(responses: Array<ModelResponse['content']>): ModelClient {
  let i = 0;
  return async () => {
    const content = responses[i++] || [{ type: 'text', text: '' }];
    return { content, stop: content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end', model: 'fake', usage: { input: 10, output: 5 }, usd: 0 };
  };
}

const weather: CustomTool = {
  name: 'get_weather',
  description: 'Current weather for a city.',
  method: 'GET',
  url: 'https://api.example.com/v1/weather/{city}',
  params: { city: { type: 'string', in: 'path', required: true }, units: { type: 'string', in: 'query', enum: ['metric', 'imperial'] } },
};
const ticket: CustomTool = {
  name: 'open_ticket',
  description: 'Open a support ticket.',
  method: 'POST',
  url: 'https://api.example.com/v1/tickets',
  params: { title: { type: 'string', in: 'body', required: true }, priority: { type: 'number', in: 'body' } },
};

test('custom tools: only safe https hosts, clear mistakes', () => {
  assert.deepEqual(checkCustomTool(weather), []);
  const bad = (patch: Partial<CustomTool>, re: RegExp) => {
    const errs = checkCustomTool({ ...weather, ...patch });
    assert.ok(errs.some((m) => re.test(m)), `${JSON.stringify(patch)} gave ${JSON.stringify(errs)}`);
  };
  bad({ url: 'http://api.example.com/x/{city}' }, /https/);
  bad({ url: 'https://localhost:3000/x/{city}' }, /not allowed/);
  bad({ url: 'https://10.0.0.5/x/{city}' }, /not allowed/);
  bad({ url: 'https://[::1]/x/{city}' }, /not allowed/);
  bad({ url: 'https://metadata.google.internal/x/{city}' }, /not allowed/);
  bad({ url: 'https://user:pw@api.example.com/x/{city}' }, /password/);
  bad({ url: 'https://api.example.com/x/{town}' }, /\{town\}/);
  bad({ name: 'Get Weather' }, /small letters/);
  bad({ name: 'say' }, /already used/);
  bad({ params: { city: { type: 'string', in: 'body' } } as any }, /GET request has no body|\{city\}/);
});

test('custom tools: requests are built from args', () => {
  assert.deepEqual(buildRequest(weather, { city: 'New Delhi', units: 'metric' }), { method: 'GET', url: 'https://api.example.com/v1/weather/New%20Delhi?units=metric' });
  assert.deepEqual(buildRequest(ticket, { title: 'Printer down', priority: 2 }), { method: 'POST', url: 'https://api.example.com/v1/tickets', body: '{"title":"Printer down","priority":2}' });
});

test('custom tools run inside an agent: results, errors, approval for writes', async () => {
  const lab = LABS[0];
  const sandboxTools = Object.keys(lab.sandbox.tools);
  const seen: HttpRequest[] = [];
  const http = async (req: HttpRequest) => {
    seen.push(req);
    if (req.url.includes('Atlantis')) return { status: 404, body: 'no such city' };
    return { status: 200, body: req.method === 'GET' ? '{"temp_c":31,"sky":"sunny"}' : '{"ticket":"T-9"}' };
  };
  const spec: AgentSpec = { ...lab.starter, tools: ['get_weather', 'open_ticket'], customTools: [weather, ticket], guardrails: [{ kind: 'approve', tool: 'open_ticket' }] };
  assert.ok(validateSpec(spec, { sandboxTools }).ok, JSON.stringify(validateSpec(spec, { sandboxTools }).errors));
  assert.ok(!validateSpec({ ...spec, customTools: [weather, weather] }, { sandboxTools }).ok, 'duplicate names are refused');
  assert.ok(!validateSpec({ ...spec, customTools: [{ ...weather, name: 'search_docs' }] }, { sandboxTools }).ok, 'cannot shadow a world tool');

  const model = scripted([
    [
      { type: 'tool_use', id: 'w1', name: 'get_weather', input: { city: 'Agra' } },
      { type: 'tool_use', id: 'w2', name: 'get_weather', input: { city: 'Atlantis' } },
    ],
    [{ type: 'tool_use', id: 't1', name: 'open_ticket', input: { title: 'AC broken' } }],
    [{ type: 'text', text: 'It is 31 C and sunny in Agra. Ticket T-9 is open.' }],
  ]);
  const asked: string[] = [];
  const run = await runAgent({ spec, sandbox: lab.sandbox, events: [{ type: 'message', from: 'You', text: 'weather?' }], model, http, approver: (tool) => (asked.push(tool), true) });
  const tools = run.trace.filter((e) => e.t === 'tool') as any[];
  assert.deepEqual(tools.map((e) => [e.tool, e.ok]), [['get_weather', true], ['get_weather', false], ['open_ticket', true]]);
  assert.match(tools[1].error, /HTTP 404/);
  assert.deepEqual(tools[0].result, { temp_c: 31, sky: 'sunny' });
  assert.deepEqual(asked, ['open_ticket'], 'the POST tool waited for approval');
  assert.equal(seen.length, 3);
  assert.equal(run.status, 'idle');

  const noHttp = await runAgent({ spec, sandbox: lab.sandbox, events: [{ type: 'message', from: 'You', text: 'weather?' }], model: scripted([[{ type: 'tool_use', id: 'w', name: 'get_weather', input: { city: 'Agra' } }], [{ type: 'text', text: 'ok' }]]) });
  assert.match((noHttp.trace.find((e) => e.t === 'tool') as any).error, /not available/);
});

test('OpenAPI import turns operations into custom tools and skips unsafe ones', () => {
  const doc = {
    openapi: '3.0.0',
    servers: [{ url: 'https://api.kirana.example/v2/' }],
    paths: {
      '/stores/{storeId}/stock': {
        parameters: [{ name: 'storeId', in: 'path', schema: { type: 'integer' } }],
        get: { operationId: 'getStoreStock', summary: 'Stock for a store', parameters: [{ name: 'category', in: 'query', schema: { type: 'string', enum: ['Dairy', 'Snacks'] } }] },
      },
      '/orders': { post: { operationId: 'createOrder', summary: 'Place an order', requestBody: { content: { 'application/json': { schema: { required: ['sku'], properties: { sku: { type: 'string' }, qty: { type: 'integer' } } } } } } } },
    },
  };
  const { tools, skipped } = openApiToTools(doc);
  assert.deepEqual(skipped, []);
  assert.deepEqual(
    tools.map((t) => [t.name, t.method, t.url]),
    [
      ['get_store_stock', 'GET', 'https://api.kirana.example/v2/stores/{storeId}/stock'],
      ['create_order', 'POST', 'https://api.kirana.example/v2/orders'],
    ],
  );
  assert.deepEqual(tools[0].params.storeId, { type: 'number', in: 'path', required: true });
  assert.deepEqual(tools[0].params.category.enum, ['Dairy', 'Snacks']);
  assert.equal(tools[1].params.sku.required, true);
  const local = openApiToTools({ ...doc, servers: [{ url: 'https://127.0.0.1' }] });
  assert.equal(local.tools.length, 0);
  assert.equal(local.skipped.length, 2);
});

test('code export writes real HTTP calls for custom tools', () => {
  const lab = LABS[0];
  const spec: AgentSpec = { ...lab.starter, tools: ['search_docs', 'get_weather', 'open_ticket'], customTools: [weather, ticket] };
  const py = toPython(spec, lab.sandbox);
  assert.ok(py.includes('requests.request("GET", "https://api.example.com/v1/weather/{city}".format(city=quote(str(city), safe=""))'), py);
  assert.ok(py.includes('import requests'));
  const ts = toTypeScript(spec, lab.sandbox);
  assert.ok(ts.includes('new URL(`https://api.example.com/v1/weather/${encodeURIComponent(String(city))}`)'));
  assert.ok(ts.includes(`method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, priority })`));
  try {
    execFileSync('python', ['-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: py, stdio: ['pipe', 'ignore', 'pipe'] });
  } catch (e: any) {
    if (e.code !== 'ENOENT') assert.fail(`generated Python does not parse: ${e.stderr}`);
  }
});
