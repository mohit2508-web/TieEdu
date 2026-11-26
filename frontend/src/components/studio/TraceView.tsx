import React from 'react';
import type { Trace } from '@/lib/agentkit';
import { cn } from '@/lib/cn';

const short = (v: unknown, n = 1600) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v, null, 2);
  return s && s.length > n ? `${s.slice(0, n)}\n…` : s;
};

/** The Pro Studio trace: every model call, tool call and answer, in order. */
export function TraceView({ trace }: { trace: Trace }) {
  const rows = trace.filter((e) => e.t !== 'start');
  if (!rows.length) return <p className="text-sm text-muted">Each step of the run appears here: model calls with their cost, tool calls with inputs and results, and the answer.</p>;
  return (
    <ol className="flex flex-col gap-1.5 text-sm">
      {rows.map((e) => {
        switch (e.t) {
          case 'event':
            return (
              <li key={e.seq} className="rounded-lg bg-info-soft px-3 py-2 text-heading">
                <b>Question:</b> {String(e.event.text || e.event.type)}
              </li>
            );
          case 'model':
            return (
              <li key={e.seq} className="flex flex-wrap items-center gap-x-3 px-3 py-1 text-xs text-muted">
                <span className="font-semibold text-heading">🤖 {e.model}</span>
                <span>
                  {e.input.toLocaleString('en-IN')} in · {e.output.toLocaleString('en-IN')} out
                </span>
                <span className="tabular-nums">${e.usd.toFixed(5)}</span>
              </li>
            );
          case 'think':
            return (
              <li key={e.seq} className="px-3 py-1 text-muted">
                💭 {e.text}
              </li>
            );
          case 'tool':
            return (
              <li key={e.seq} className={cn('rounded-lg border px-3 py-2', e.ok ? 'border-line bg-card' : 'border-danger/40 bg-danger-soft')}>
                <details>
                  <summary className="cursor-pointer font-semibold text-heading">
                    🔧 {e.tool} {e.ok ? '✓' : `✗ ${e.error}`}
                  </summary>
                  <p className="mt-2 text-xs font-bold uppercase tracking-wide text-muted">Input</p>
                  <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded bg-surface-hover p-2 font-mono text-xs text-heading">{short(e.args)}</pre>
                  {e.ok && (
                    <>
                      <p className="mt-2 text-xs font-bold uppercase tracking-wide text-muted">Result</p>
                      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-surface-hover p-2 font-mono text-xs text-heading">{short(e.result)}</pre>
                    </>
                  )}
                </details>
              </li>
            );
          case 'say':
            return (
              <li key={e.seq} className="rounded-lg border border-success/40 bg-success-soft px-3 py-2 text-heading">
                <b>Answer:</b> <span className="whitespace-pre-wrap">{e.text}</span>
              </li>
            );
          case 'blocked':
            return (
              <li key={e.seq} className="rounded-lg bg-danger-soft px-3 py-2 text-heading">
                🛡 Blocked {e.what}: {e.reason}
              </li>
            );
          case 'error':
            return (
              <li key={e.seq} className="rounded-lg bg-danger-soft px-3 py-2 text-heading">
                ⚠ {e.message}
              </li>
            );
          case 'end':
            return (
              <li key={e.seq} className="px-3 py-1 text-xs text-muted">
                ■ {e.status}: {e.reason}
              </li>
            );
          default:
            return (
              <li key={e.seq} className="px-3 py-1 text-xs text-muted">
                {e.t}
              </li>
            );
        }
      })}
    </ol>
  );
}
