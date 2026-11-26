/**
 * Python in the browser for data labs (plan §5.2 PY): Pyodide 0.29.5 in a Web
 * Worker, with pandas. Tables arrive as DataFrames in a fresh namespace for
 * every run.
 *
 * Safety: the worker runs on this page's origin, so once pandas has loaded it
 * switches off fetch, XMLHttpRequest, WebSocket and importScripts. Code an
 * agent writes (possibly steered by text hidden in the data) can then reach
 * neither TiEEdu's API nor anywhere else. A run that takes longer than 20 s
 * is stopped by ending the worker.
 */

import type { PythonResult, PythonRunner, Table } from '@/lib/agentkit';

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/';

const WORKER = `
importScripts('${PYODIDE}pyodide.js');
let py = null;
const ready = (async () => {
  py = await loadPyodide({ indexURL: '${PYODIDE}' });
  await py.loadPackage(['numpy', 'pandas']);
  // No network from here on: user and agent code stay inside this worker.
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']) { try { self[k] = undefined; } catch (e) {} }
  self.importScripts = () => { throw new Error('Network access is switched off.'); };
})();
self.onmessage = async (e) => {
  const { id, code, tables } = e.data;
  let out = '';
  try {
    await ready;
    py.setStdout({ batched: (s) => { if (out.length < 20000) out += s + '\\n'; } });
    py.setStderr({ batched: (s) => { if (out.length < 20000) out += s + '\\n'; } });
    const ns = py.globals.get('dict')();
    ns.set('_tables_json', JSON.stringify(tables));
    await py.runPythonAsync("import json, pandas as pd\\nfor _t in json.loads(_tables_json):\\n    globals()[_t['name']] = pd.DataFrame(_t['rows'], columns=[c['name'] for c in _t['columns']])\\nglobals().pop('_t', None)\\ndel _tables_json", { globals: ns });
    const value = await py.runPythonAsync(code, { globals: ns });
    let result;
    if (value !== undefined && value !== null) {
      result = py.globals.get('repr')(value);
      if (value && typeof value.destroy === 'function') value.destroy();
    }
    ns.destroy();
    self.postMessage({ id, stdout: out, result: result === undefined ? undefined : String(result) });
  } catch (err) {
    const msg = String((err && err.message) || err);
    // Keep the useful last lines of a Python traceback.
    self.postMessage({ id, stdout: out, error: msg.split('\\n').filter(Boolean).slice(-4).join('\\n') });
  }
};
`;

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, (r: PythonResult) => void>();
let warm: Promise<void> | null = null;

function start(): Worker {
  const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
  const w = new Worker(url);
  URL.revokeObjectURL(url);
  w.onmessage = (e) => {
    const done = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    done?.({ stdout: e.data.stdout || '', result: e.data.result, error: e.data.error });
  };
  w.onerror = (e) => {
    for (const [, done] of waiting) done({ stdout: '', error: `Python stopped: ${e.message || 'the worker failed'}` });
    waiting.clear();
    worker = null;
    warm = null;
  };
  return w;
}

function stop() {
  worker?.terminate();
  worker = null;
  warm = null;
}

function send(code: string, tables: Table[], ms: number): Promise<PythonResult> {
  worker ??= start();
  const id = ++seq;
  const plain = tables.map((t) => ({ name: t.name, columns: t.columns, rows: t.rows }));
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      stop();
      resolve({ stdout: '', error: `Stopped after ${Math.round(ms / 1000)} seconds. Make the code faster or the data smaller.` });
    }, ms);
    waiting.set(id, (r) => {
      clearTimeout(timer);
      resolve(r);
    });
    worker!.postMessage({ id, code, tables: plain });
  });
}

/** Load Python and pandas ahead of the first run (takes a few seconds once). */
export function warmPython(): Promise<void> {
  warm ??= send('1', [], 90_000).then((r) => {
    if (r.error) {
      warm = null;
      throw new Error(r.error);
    }
  });
  return warm;
}

export const browserPython: PythonRunner = async (code, tables) => {
  try {
    await warmPython();
  } catch (e: any) {
    return { stdout: '', error: `Python could not start: ${e?.message || e}` };
  }
  return send(code, tables, 20_000);
};
