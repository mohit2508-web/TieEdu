import React, { useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { checkCustomTool, openApiToTools } from '@/lib/agentkit';
import type { AgentSpec, CustomParam, CustomTool, HttpMethod, Lab } from '@/lib/agentkit';
import { cn } from '@/lib/cn';

/**
 * Custom HTTP tools (plan §7.2 tool builder): describe an API call, or paste
 * an OpenAPI 3 document, and the agent can use it. Calls go from the browser.
 */

interface Draft {
  name: string;
  description: string;
  method: HttpMethod;
  url: string;
  params: Array<{ name: string; type: CustomParam['type']; in: CustomParam['in']; required: boolean; description: string }>;
}

const EMPTY: Draft = { name: '', description: '', method: 'GET', url: 'https://', params: [] };
const toTool = (d: Draft): CustomTool => ({
  name: d.name.trim(),
  description: d.description.trim(),
  method: d.method,
  url: d.url.trim(),
  params: Object.fromEntries(d.params.filter((p) => p.name.trim()).map((p) => [p.name.trim(), { type: p.type, in: p.in, required: p.required, ...(p.description.trim() ? { description: p.description.trim() } : {}) }])),
});

export function CustomToolsEditor({ lab, spec, onChange }: { lab: Lab; spec: AgentSpec; onChange: (spec: AgentSpec) => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openapi, setOpenapi] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const tools = spec.customTools || [];
  const taken = [...Object.keys(lab.sandbox.tools), ...tools.map((t) => t.name)];
  const errors = draft ? checkCustomTool(toTool(draft), taken) : [];
  const field = 'w-full rounded-lg border border-line bg-card px-2 py-1.5 text-sm text-heading';

  const add = (list: CustomTool[]) =>
    onChange({ ...spec, customTools: [...tools, ...list], tools: [...spec.tools, ...list.map((t) => t.name).filter((n) => !spec.tools.includes(n))] });
  const remove = (name: string) =>
    onChange({ ...spec, customTools: tools.filter((t) => t.name !== name), tools: spec.tools.filter((t) => t !== name), guardrails: spec.guardrails.filter((g) => (g as any).tool !== name) });

  const importDoc = () => {
    try {
      const { tools: found, skipped } = openApiToTools(JSON.parse(openapi || ''));
      const fresh = found.filter((t) => !taken.includes(t.name));
      add(fresh);
      setNotes([`Added ${fresh.length} tool${fresh.length === 1 ? '' : 's'}.`, ...skipped, ...found.filter((t) => taken.includes(t.name)).map((t) => `${t.name}: a tool with that name already exists.`)]);
      setOpenapi(null);
    } catch {
      setNotes(['That is not valid JSON. Paste an OpenAPI 3 document in JSON form.']);
    }
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-xs font-bold uppercase tracking-wide text-muted">Custom tools (your APIs)</legend>
      <p className="text-xs text-muted">Calls go from your browser to the API, which must allow browser calls (CORS). Use https and public APIs only. Tools that change data (POST, PUT, DELETE) should ask you first.</p>
      {tools.map((t) => (
        <div key={t.name} className="flex items-start justify-between gap-2 rounded-xl border border-line bg-card p-2.5 text-sm">
          <span className="min-w-0">
            <code className="font-mono font-semibold text-heading">{t.name}</code> <span className="rounded bg-surface-hover px-1 text-xs font-bold">{t.method}</span>
            <span className="block break-all text-xs text-muted">{t.url}</span>
            <span className="block text-muted">{t.description}</span>
            {t.method !== 'GET' && (
              <label className="mt-1 flex items-center gap-1.5 text-xs text-heading">
                <input
                  id={`st-ask-${t.name}`}
                  type="checkbox"
                  checked={spec.guardrails.some((g) => g.kind === 'approve' && g.tool === t.name)}
                  onChange={(e) => onChange({ ...spec, guardrails: e.target.checked ? [...spec.guardrails, { kind: 'approve', tool: t.name }] : spec.guardrails.filter((g) => !(g.kind === 'approve' && g.tool === t.name)) })}
                />
                Ask me before each call
              </label>
            )}
          </span>
          <button type="button" onClick={() => remove(t.name)} className="rounded-lg p-1 text-muted hover:bg-surface-hover hover:text-danger" aria-label={`Remove ${t.name}`}>
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ))}

      {draft ? (
        <div className="flex flex-col gap-2 rounded-xl border border-signal bg-card p-3">
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <input id="st-ct-name" className={field} placeholder="name, e.g. get_weather" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <select id="st-ct-method" className={field} value={draft.method} onChange={(e) => setDraft({ ...draft, method: e.target.value as HttpMethod })}>
              {['GET', 'POST', 'PUT', 'DELETE'].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          <input id="st-ct-url" className={cn(field, 'font-mono text-xs')} placeholder="https://api.example.com/v1/items/{id}" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
          <input id="st-ct-desc" className={field} placeholder="What it does, so the model knows when to use it" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          <p className="text-xs font-bold text-heading">Parameters</p>
          {draft.params.map((p, i) => {
            const set = (patch: Partial<Draft['params'][number]>) => setDraft({ ...draft, params: draft.params.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <div key={i} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-1.5">
                <input id={`st-ct-p-${i}`} aria-label="Parameter name" className={field} placeholder="name" value={p.name} onChange={(e) => set({ name: e.target.value })} />
                <select aria-label="Type" className={field} value={p.type} onChange={(e) => set({ type: e.target.value as any })}>
                  {['string', 'number', 'boolean'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select aria-label="Where" className={field} value={p.in} onChange={(e) => set({ in: e.target.value as any })}>
                  {['query', 'path', 'body'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <label className="flex items-center gap-1 text-xs text-heading">
                  <input type="checkbox" checked={p.required} onChange={(e) => set({ required: e.target.checked })} /> needed
                </label>
              </div>
            );
          })}
          <button type="button" onClick={() => setDraft({ ...draft, params: [...draft.params, { name: '', type: 'string', in: 'query', required: false, description: '' }] })} className="w-fit text-xs font-semibold text-link">
            + Add a parameter
          </button>
          {errors.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-danger">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={errors.length > 0}
              onClick={() => {
                add([toTool(draft)]);
                setDraft(null);
              }}
              className="rounded-lg bg-heading px-3 py-1.5 text-sm font-bold text-card disabled:opacity-50"
            >
              Add tool
            </button>
            <button type="button" onClick={() => setDraft(null)} className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-heading">
              Cancel
            </button>
          </div>
        </div>
      ) : openapi !== null ? (
        <div className="flex flex-col gap-2 rounded-xl border border-signal bg-card p-3">
          <label htmlFor="st-openapi" className="text-xs font-bold text-heading">
            Paste an OpenAPI 3 document (JSON)
          </label>
          <textarea id="st-openapi" value={openapi} onChange={(e) => setOpenapi(e.target.value)} className="min-h-[140px] rounded-lg border border-line bg-paper p-2 font-mono text-xs" />
          <div className="flex gap-2">
            <button type="button" onClick={importDoc} className="rounded-lg bg-heading px-3 py-1.5 text-sm font-bold text-card">
              Import
            </button>
            <button type="button" onClick={() => setOpenapi(null)} className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-heading">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setDraft(EMPTY)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-heading hover:bg-surface-hover">
            <Plus className="h-4 w-4" aria-hidden /> HTTP tool
          </button>
          <button type="button" onClick={() => setOpenapi('')} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-heading hover:bg-surface-hover">
            <Upload className="h-4 w-4" aria-hidden /> Import OpenAPI
          </button>
        </div>
      )}
      {notes.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-muted">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
