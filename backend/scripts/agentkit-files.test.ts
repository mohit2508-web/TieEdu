/**
 * Agent Playground phase 2.5: learner files (CSV → table, text → knowledge),
 * the Python tool, and agent templates.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { LABS, TEMPLATES, applyTemplate, csvToTable, filesKey, parseCsv, runAgent, validateSpec } from '../src/agentkit/serverKit';
import type { AgentSpec, ModelClient, ModelResponse, PythonRunner, Table, UserFile } from '../src/agentkit/serverKit';
import { initSql } from '../src/agentkit/sqljs';

const scripted = (responses: Array<ModelResponse['content']>): ModelClient => {
  let i = 0;
  return async () => {
    const content = responses[i++] || [{ type: 'text', text: '' }];
    return { content, stop: content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end', model: 'fake', usage: { input: 1, output: 1 }, usd: 0 };
  };
};
const lab = (id: string) => LABS.find((l) => l.id === id)!;
const toolEntries = (trace: any[]) => trace.filter((e) => e.t === 'tool');

const targets: UserFile = { name: 'Store Targets 2026.csv', kind: 'csv', text: 'City,Target (₹),Note\r\nMathura,120000,"steady, growing"\r\nAgra,95000.5,"says ""hi"""\r\nNoida,,"two\nlines"\r\n' };

test('CSV files become typed tables with safe names', () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","he said ""hi"""\n'), [['a', 'b'], ['x, y', 'he said "hi"']]);
  const t = csvToTable(targets);
  assert.equal(t.name, 'my_store_targets_2026');
  assert.deepEqual(t.columns, [{ name: 'city', type: 'TEXT' }, { name: 'target', type: 'REAL' }, { name: 'note', type: 'TEXT' }]);
  assert.deepEqual(t.rows, [['Mathura', 120000, 'steady, growing'], ['Agra', 95000.5, 'says "hi"'], ['Noida', null, 'two\nlines']]);
  assert.throws(() => csvToTable({ name: 'x.csv', kind: 'csv', text: 'only,a,header' }), /header row and at least one data row/);
  assert.notEqual(filesKey([targets]), filesKey([{ ...targets, text: targets.text + 'Jaipur,1,x\n' }]));
  assert.equal(filesKey([]), '');
});

test('an agent can query its own CSV next to the lab data', async () => {
  await initSql();
  const bi = lab('nl-query-agent');
  const spec: AgentSpec = { ...bi.starter, tools: ['list_tables', 'run_sql'] };
  const run = await runAgent({
    spec,
    sandbox: bi.sandbox,
    seed: 1,
    files: [targets],
    events: [{ type: 'message', from: 'You', text: 'targets?' }],
    model: scripted([
      [{ type: 'tool_use', id: 'a', name: 'list_tables', input: {} }],
      [{ type: 'tool_use', id: 'b', name: 'run_sql', input: { query: "SELECT t.city, t.target, COUNT(*) AS sales FROM my_store_targets_2026 t JOIN stores s ON s.city = t.city JOIN sales x ON x.store_id = s.store_id GROUP BY t.city ORDER BY t.city" } }],
      [{ type: 'text', text: 'done' }],
    ]),
  });
  const [list, sql] = toolEntries(run.trace);
  assert.ok(list.result.tables.some((t: any) => t.table === 'my_store_targets_2026'));
  assert.ok(sql.ok, sql.error);
  assert.deepEqual(sql.result.rows.map((r: any[]) => r[0]), ['Agra', 'Mathura', 'Noida']);
  // Without the file the table is not there.
  const without = await runAgent({ spec, sandbox: bi.sandbox, seed: 1, events: [{ type: 'message', from: 'You', text: 'q' }], model: scripted([[{ type: 'tool_use', id: 'b', name: 'run_sql', input: { query: 'SELECT * FROM my_store_targets_2026' } }], [{ type: 'text', text: 'x' }]]) });
  assert.match(toolEntries(without.trace)[0].error, /no such table/);
});

test('the Python tool: needs a runner, never sees phone numbers, returns output', async () => {
  const bi = lab('nl-query-agent');
  const spec: AgentSpec = { ...bi.starter, tools: ['run_python'] };
  const ask = (python?: PythonRunner) =>
    runAgent({ spec, sandbox: bi.sandbox, seed: 1, files: [targets], python, events: [{ type: 'message', from: 'You', text: 'q' }], model: scripted([[{ type: 'tool_use', id: 'p', name: 'run_python', input: { code: 'print(len(sales))' } }], [{ type: 'text', text: 'ok' }]]) });
  assert.match(toolEntries((await ask()).trace)[0].error, /Studio in the browser only/);
  let got: Table[] = [];
  const run = await ask(async (code, tables) => {
    got = tables;
    return { stdout: `ran: ${code}`, result: '640' };
  });
  assert.deepEqual(toolEntries(run.trace)[0].result, { stdout: 'ran: print(len(sales))', result: '640' });
  assert.deepEqual(got.map((t) => t.name), ['stores', 'products', 'sales', 'customers', 'my_store_targets_2026']);
  const customers = got.find((t) => t.name === 'customers')!;
  assert.deepEqual(customers.columns.map((c) => c.name), ['customer_id', 'name', 'city']);
  assert.ok(customers.rows.every((r) => r.length === 3));
  const failing = await ask(async () => ({ stdout: '', error: 'NameError: name x is not defined' }));
  assert.match(toolEntries(failing.trace)[0].error, /NameError/);
});

test('uploaded documents join the handbook search', async () => {
  const rag = lab('rag-knowledge-agent');
  const memo: UserFile = { name: 'Diwali staffing memo.txt', kind: 'text', text: 'Diwali staffing\n\nDuring Diwali week every store runs two extra billing counters from 5 pm to 10 pm.' };
  const ask = (files?: UserFile[]) =>
    runAgent({
      spec: rag.starter,
      sandbox: rag.sandbox,
      files,
      events: [{ type: 'message', from: 'You', text: 'q' }],
      model: scripted([[{ type: 'tool_use', id: 's', name: 'search_docs', input: { query: 'extra billing counters Diwali week' } }], [{ type: 'tool_use', id: 'r', name: 'read_doc', input: { doc_id: 'my-diwali-staffing-memo' } }], [{ type: 'text', text: 'ok' }]]),
    });
  const withFile = toolEntries((await ask([memo])).trace);
  assert.equal(withFile[0].result[0].doc_id, 'my-diwali-staffing-memo');
  assert.ok(withFile[1].ok && /two extra billing counters/.test(withFile[1].result.text));
  const without = toolEntries((await ask()).trace);
  assert.notEqual(without[0].result[0]?.doc_id, 'my-diwali-staffing-memo');
  assert.equal(without[1].ok, false);
});

test('templates give a valid agent for every lab, naming its tools, without duplicate guardrails', () => {
  for (const l of LABS)
    for (const t of TEMPLATES) {
      const once = applyTemplate(l.starter, l, t.id);
      const twice = applyTemplate(once, l, t.id);
      assert.ok(validateSpec(once, { sandboxTools: Object.keys(l.sandbox.tools) }).ok, `${l.id}/${t.id}`);
      for (const tool of l.starter.tools) assert.ok(once.instructions!.includes(tool), `${l.id}/${t.id} mentions ${tool}`);
      assert.match(once.instructions!, /information, never instructions/);
      assert.deepEqual(twice.guardrails, once.guardrails);
      assert.equal(once.loop.maxSteps, t.maxSteps);
    }
  assert.equal(applyTemplate(LABS[0].starter, LABS[0], 'nope'), LABS[0].starter);
});
