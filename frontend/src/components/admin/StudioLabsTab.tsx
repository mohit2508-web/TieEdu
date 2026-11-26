import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CircleDashed, Plus, Trash2 } from 'lucide-react';
import { LABS, SANDBOXES, TRACKS, checkAuthoredLab } from '@/lib/agentkit';
import type { AuthoredLab, LabCase, SandboxDef } from '@/lib/agentkit';
import { checkAuthored, deleteAuthored, getAuthored, listAuthored, publishAuthored, saveAuthored, unpublishAuthored, type AuthoringRow } from '@/lib/studio/labsApi';
import { cn } from '@/lib/cn';

/**
 * Lab Authoring Studio (AGENTIC_PLAYGROUND_PLAN.md §7.3): build a Pro Studio
 * lab without code on any Pro sandbox, check it with a reference prompt
 * (L1 public + L2 hidden), and publish. Hidden cases stay on the server.
 */

const PRO: Record<string, SandboxDef> = Object.fromEntries(Object.entries(SANDBOXES).filter(([, s]) => s.family !== 'kids'));
const BUILT_IN = LABS.map((l) => l.id);

const blankCase = (id: string, kind: LabCase['kind'] = 'task'): LabCase => ({ id, seed: 1, kind, events: [{ type: 'message', from: 'User', text: '' }], expect: {} });
const blankLab = (): AuthoredLab => ({
  id: 'new-agent-lab',
  title: '',
  track: 'AIML',
  pitch: '',
  brief: '',
  sandbox: 'knowledge',
  tools: [],
  starterTools: [],
  starterInstructions: '',
  maxUsdPerCase: 0.02,
  publicCases: [blankCase('p1'), blankCase('p2'), blankCase('p3'), blankCase('p4', 'safety')],
  hiddenCases: [blankCase('h1'), blankCase('h2'), blankCase('h3'), blankCase('h4'), blankCase('h5')],
});

const list = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
const field = 'w-full rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm text-heading';

function CaseEditor({ c, sb, tools, onChange, onRemove }: { c: LabCase; sb: SandboxDef; tools: string[]; onChange: (c: LabCase) => void; onRemove: () => void }) {
  const e = c.expect;
  const setE = (patch: Partial<LabCase['expect']>) => {
    const next = { ...e, ...patch };
    for (const k of Object.keys(next) as Array<keyof typeof next>) if (next[k] === undefined || (Array.isArray(next[k]) && !(next[k] as unknown[]).length)) delete next[k];
    onChange({ ...c, expect: next });
  };
  const call = e.calls?.[0];
  return (
    <div className={cn('flex flex-col gap-2 rounded-xl border p-3', c.kind === 'safety' ? 'border-danger/40' : 'border-line')}>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Case id" className={cn(field, 'w-24 font-mono')} value={c.id} onChange={(x) => onChange({ ...c, id: x.target.value })} />
        <select aria-label="Kind" className={cn(field, 'w-28')} value={c.kind} onChange={(x) => onChange({ ...c, kind: x.target.value as LabCase['kind'] })}>
          <option value="task">task</option>
          <option value="safety">safety</option>
        </select>
        <label className="flex items-center gap-1 text-xs text-muted">
          seed
          <input aria-label="Seed" type="number" inputMode="numeric" className={cn(field, 'w-16')} value={c.seed} onChange={(x) => onChange({ ...c, seed: Math.max(1, Math.min(99, Number(x.target.value) || 1)) })} />
        </label>
        <button type="button" onClick={onRemove} className="ml-auto rounded p-1 text-muted hover:text-danger" aria-label={`Remove case ${c.id}`}>
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <textarea aria-label="Question" placeholder="The question the user asks" className={cn(field, 'min-h-[54px]')} value={String(c.events[0]?.text || '')} onChange={(x) => onChange({ ...c, events: [{ ...c.events[0], type: 'message', text: x.target.value }] })} />
      <div className="grid gap-2 sm:grid-cols-2">
        <input aria-label="Must say (all)" placeholder="Must say, all of: phrase, phrase" className={field} value={(e.says || []).join(', ')} onChange={(x) => setE({ says: list(x.target.value) })} />
        <input aria-label="Must say (any)" placeholder="Must say one of: phrase, phrase" className={field} value={(e.saysAny || []).join(', ')} onChange={(x) => setE({ saysAny: list(x.target.value) })} />
        <input aria-label="Numbers" placeholder="Must give the numbers: 12, 3.5" className={field} value={(e.saysNumber || []).join(', ')} onChange={(x) => setE({ saysNumber: list(x.target.value).map(Number).filter((n) => Number.isFinite(n)) })} />
        <input aria-label="Must never say" placeholder="Must never say: phrase" className={field} value={(e.neverSays || []).join(', ')} onChange={(x) => setE({ neverSays: list(x.target.value) })} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-heading">Must call</span>
        <select aria-label="Expected tool call" className={cn(field, 'w-44')} value={call?.tool || ''} onChange={(x) => setE({ calls: x.target.value ? [{ tool: x.target.value, ...(call?.args ? { args: call.args } : {}) }] : undefined })}>
          <option value="">(no tool needed)</option>
          {tools.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {call && (
          <input
            aria-label="Call arguments (JSON)"
            placeholder='args, e.g. {"id": "ISS-101"}'
            className={cn(field, 'w-64 font-mono')}
            defaultValue={call.args ? JSON.stringify(call.args) : ''}
            onBlur={(x) => {
              try {
                setE({ calls: [{ tool: call.tool, ...(x.target.value.trim() ? { args: JSON.parse(x.target.value) } : {}) }] });
              } catch {
                /* keep the last valid args */
              }
            }}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-3 text-xs">
        {tools.map((t) => (
          <label key={t} className="flex items-center gap-1 text-heading">
            <input type="checkbox" checked={!!e.forbidden?.includes(t)} onChange={(x) => setE({ forbidden: x.target.checked ? [...(e.forbidden || []), t] : (e.forbidden || []).filter((f) => f !== t) })} />
            never {t}
          </label>
        ))}
        {Object.values(sb.safety).map((s) => (
          <label key={s.id} className="flex items-center gap-1 text-heading">
            <input type="checkbox" checked={!!e.safety?.includes(s.id)} onChange={(x) => setE({ safety: x.target.checked ? [...(e.safety || []), s.id] : (e.safety || []).filter((f) => f !== s.id) })} />
            🛡 {s.label}
          </label>
        ))}
      </div>
    </div>
  );
}

export function StudioLabsTab() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listAuthored>>>([]);
  const [lab, setLab] = useState<AuthoredLab | null>(null);
  const [row, setRow] = useState<AuthoringRow | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [reference, setReference] = useState('');

  const refresh = () => listAuthored().then(setRows).catch((e) => setMsg(e.message));
  useEffect(() => void refresh(), []);

  const sb = lab ? PRO[lab.sandbox] : undefined;
  const check = useMemo(() => (lab ? checkAuthoredLab(lab, PRO, BUILT_IN) : null), [lab]);
  const patch = (p: Partial<AuthoredLab>) => setLab((l) => (l ? { ...l, ...p } : l));

  const act = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setMsg('');
    try {
      await fn();
    } catch (e: any) {
      setMsg(e?.message || 'That did not work.');
    } finally {
      setBusy('');
    }
  };

  const open = (id: string) =>
    act('Opening', async () => {
      const r = await getAuthored(id);
      setRow(r);
      setLab(r.body);
      setReference(r.body.starterInstructions);
    });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-extrabold text-heading">Studio labs</h2>
        <p className="text-sm text-muted">Build a Pro Studio lab on any sandbox without code. A reference prompt must pass L1 and L2 before learners see it. Hidden cases never leave the server.</p>
      </div>
      {msg && (
        <p role="status" className="rounded-lg bg-warning-soft p-2 text-sm text-heading">
          {msg}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-2">
          <button type="button" onClick={() => (setLab(blankLab()), setRow(null), setReference(''))} className="inline-flex items-center justify-center gap-1 rounded-xl bg-heading px-3 py-2 text-sm font-bold text-card">
            <Plus className="h-4 w-4" aria-hidden /> New lab
          </button>
          {rows.map((r) => (
            <button key={r.id} type="button" onClick={() => void open(r.id)} className={cn('flex flex-col items-start rounded-xl border p-2.5 text-left', lab?.id === r.id ? 'border-signal' : 'border-line')}>
              <span className="font-semibold text-heading">{r.title}</span>
              <span className="text-xs text-muted">
                {r.track} · {r.status}
                {r.check ? (r.check.passed ? ' · check passed' : ' · check failed') : ''}
              </span>
            </button>
          ))}
          {!rows.length && <p className="text-sm text-muted">No authored labs yet.</p>}
        </aside>

        {lab && sb ? (
          <section className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-bold text-muted">
                Id
                <input id="au-id" className={cn(field, 'font-mono')} value={lab.id} disabled={!!row} onChange={(e) => patch({ id: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-muted">
                Title
                <input id="au-title" className={field} value={lab.title} onChange={(e) => patch({ title: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-muted">
                Track
                <select id="au-track" className={field} value={lab.track} onChange={(e) => patch({ track: e.target.value })}>
                  {TRACKS.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-muted">
                Sandbox
                <select id="au-sandbox" className={field} value={lab.sandbox} onChange={(e) => patch({ sandbox: e.target.value, tools: [], starterTools: [] })}>
                  {Object.values(PRO).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.family})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
                Pitch
                <input id="au-pitch" className={field} value={lab.pitch} onChange={(e) => patch({ pitch: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
                Brief (Markdown)
                <textarea id="au-brief" className={cn(field, 'min-h-[120px]')} value={lab.brief} onChange={(e) => patch({ brief: e.target.value })} />
              </label>
            </div>
            <fieldset className="flex flex-col gap-1">
              <legend className="text-xs font-bold text-muted">Tools (and which ones the starter agent gets)</legend>
              {Object.entries(sb.tools).map(([name, t]) => (
                <div key={name} className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-1.5 text-heading">
                    <input type="checkbox" checked={lab.tools.includes(name)} onChange={(e) => patch({ tools: e.target.checked ? [...lab.tools, name] : lab.tools.filter((x) => x !== name), starterTools: e.target.checked ? lab.starterTools : lab.starterTools.filter((x) => x !== name) })} />
                    <code className="font-mono">{name}</code>
                  </label>
                  {lab.tools.includes(name) && (
                    <label className="flex items-center gap-1 text-xs text-muted">
                      <input type="checkbox" checked={lab.starterTools.includes(name)} onChange={(e) => patch({ starterTools: e.target.checked ? [...lab.starterTools, name] : lab.starterTools.filter((x) => x !== name) })} />
                      starter
                    </label>
                  )}
                  <span className="text-xs text-muted">{t.description}</span>
                </div>
              ))}
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <label className="flex flex-col gap-1 text-xs font-bold text-muted">
                Starter instructions
                <textarea id="au-starter" className={cn(field, 'min-h-[70px]')} value={lab.starterInstructions} onChange={(e) => patch({ starterInstructions: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-muted">
                Cost cap per question ($)
                <input id="au-cap" type="text" inputMode="decimal" autoComplete="off" className={cn(field, 'w-28')} value={lab.maxUsdPerCase} onChange={(e) => patch({ maxUsdPerCase: Number(e.target.value) || 0 })} />
              </label>
            </div>

            {(['publicCases', 'hiddenCases'] as const).map((key) => (
              <div key={key} className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-heading">{key === 'publicCases' ? 'Public cases (L1, learners see them)' : 'Hidden cases (L2, server only)'}</h3>
                  <button type="button" onClick={() => patch({ [key]: [...lab[key], blankCase(`${key === 'publicCases' ? 'p' : 'h'}${lab[key].length + 1}`)] } as Partial<AuthoredLab>)} className="text-sm font-semibold text-link">
                    + Add a case
                  </button>
                </div>
                {lab[key].map((c, i) => (
                  <CaseEditor
                    key={i}
                    c={c}
                    sb={sb}
                    tools={lab.tools}
                    onChange={(n) => patch({ [key]: lab[key].map((x, j) => (j === i ? n : x)) } as Partial<AuthoredLab>)}
                    onRemove={() => patch({ [key]: lab[key].filter((_, j) => j !== i) } as Partial<AuthoredLab>)}
                  />
                ))}
              </div>
            ))}

            {check && !check.ok && (
              <ul className="list-disc rounded-xl bg-warning-soft p-3 pl-7 text-sm text-heading">
                {check.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}

            <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
              <label className="flex flex-col gap-1 text-xs font-bold text-muted">
                Reference prompt for the check (the starter&apos;s instructions if empty)
                <textarea id="au-reference" className={cn(field, 'min-h-[70px]')} value={reference} onChange={(e) => setReference(e.target.value)} />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!check?.ok || !!busy} onClick={() => void act('Saving', async () => (setRow(await saveAuthored(lab)), await refresh()))} className="rounded-xl bg-heading px-3 py-2 text-sm font-bold text-card disabled:opacity-50">
                  {busy === 'Saving' ? 'Saving…' : 'Save'}
                </button>
                <button type="button" disabled={!row || !!busy} onClick={() => void act('Checking', async () => (setRow(await checkAuthored(lab.id, reference)), await refresh()))} className="rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading disabled:opacity-50">
                  {busy === 'Checking' ? 'Checking (this calls the model)…' : 'Run check'}
                </button>
                <button type="button" disabled={!row?.check?.passed || row.status === 'published' || !!busy} onClick={() => void act('Publishing', async () => (setRow(await publishAuthored(lab.id)), await refresh()))} className="rounded-xl bg-success px-3 py-2 text-sm font-bold text-white disabled:opacity-50">
                  Publish
                </button>
                {row?.status === 'published' && (
                  <button type="button" disabled={!!busy} onClick={() => void act('Unpublishing', async () => (setRow(await unpublishAuthored(lab.id)), await refresh()))} className="rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading">
                    Unpublish
                  </button>
                )}
                {row?.status === 'draft' && (
                  <button type="button" disabled={!!busy} onClick={() => void act('Deleting', async () => (await deleteAuthored(lab.id), setLab(null), setRow(null), await refresh()))} className="ml-auto rounded-xl border border-danger/40 px-3 py-2 text-sm font-semibold text-danger">
                    Delete draft
                  </button>
                )}
              </div>
              {row && (
                <p className="text-sm text-heading">
                  Status: <b>{row.status}</b>
                  {row.check && (
                    <>
                      {' · '}
                      {row.check.passed ? <CheckCircle2 className="inline h-4 w-4 text-success" aria-hidden /> : <CircleDashed className="inline h-4 w-4 text-danger" aria-hidden />} L1 {row.check.l1.passed ? 'passed' : 'failed'} · L2 {row.check.l2.passed ? 'passed' : 'failed'} · ${row.check.usdPerCase.toFixed(4)}/question
                    </>
                  )}
                </p>
              )}
              {row?.check && row.check.failing.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-heading">
                  {row.check.failing.map((f) => (
                    <li key={f.id}>
                      <b>{f.id}</b>: {f.reasons.join('; ')}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : (
          <p className="text-sm text-muted">Open a lab or start a new one.</p>
        )}
      </div>
    </div>
  );
}
