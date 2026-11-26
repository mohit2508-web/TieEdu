import React, { useState } from 'react';
import { Play } from 'lucide-react';
import type { Lab, UserFile } from '@/lib/agentkit';
import { browserPython, warmPython } from '@/lib/studio/python';

const STARTER = `# stores, products, sales and customers are pandas DataFrames.
# Your CSV files are here too, as my_<name>.
top = (sales.merge(stores, on="store_id")
             .groupby("city")["amount"].sum()
             .sort_values(ascending=False))
top.head()`;

/**
 * A Python scratchpad next to the agent (plan §5.2 PY): try pandas on the same
 * data the agent's run_python tool sees, before asking the agent to do it.
 */
export function Notebook({ lab, files }: { lab: Lab; files: UserFile[] }) {
  const [code, setCode] = useState(STARTER);
  const [busy, setBusy] = useState('');
  const [out, setOut] = useState<{ text: string; error: boolean } | null>(null);
  const tool = lab.sandbox.tools.run_python;

  const run = async () => {
    if (!tool) return;
    setBusy('Starting Python (the first time takes a few seconds)…');
    setOut(null);
    try {
      await warmPython();
    } catch (e: any) {
      setBusy('');
      setOut({ text: `Python could not start: ${e?.message || e}`, error: true });
      return;
    }
    setBusy('Running…');
    const res = await tool.run(lab.sandbox.create(1), { code }, { event: null, step: 0, files, python: browserPython });
    setBusy('');
    if (!res.ok) setOut({ text: res.error, error: true });
    else {
      const r = res.result as { stdout: string; result?: string };
      setOut({ text: [r.stdout.trim(), r.result].filter(Boolean).join('\n') || '(no output)', error: false });
    }
  };

  if (!tool) return <p className="p-4 text-sm text-muted">This lab has no Python data.</p>;
  return (
    <div className="flex h-full min-h-[420px] flex-col gap-2 p-4">
      <p className="text-sm text-muted">Python with pandas, running in your browser. It cannot reach the internet. Customers&apos; phone numbers are not included.</p>
      <label htmlFor="st-notebook" className="sr-only">
        Python code
      </label>
      <textarea id="st-notebook" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} className="min-h-[200px] flex-1 rounded-xl border border-line bg-[#1C1611] p-3 font-mono text-xs leading-relaxed text-[#F6ECDD]" />
      <div className="flex items-center gap-3">
        <button type="button" disabled={!!busy} onClick={() => void run()} className="inline-flex items-center gap-1.5 rounded-xl bg-signal px-4 py-2 text-sm font-bold text-on-primary disabled:opacity-50">
          <Play className="h-4 w-4" aria-hidden /> Run Python
        </button>
        <span className="text-sm text-muted" aria-live="polite">
          {busy}
        </span>
      </div>
      {out && <pre className={`max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border p-3 font-mono text-xs ${out.error ? 'border-danger/40 bg-danger-soft text-heading' : 'border-line bg-card text-heading'}`}>{out.text}</pre>}
    </div>
  );
}
