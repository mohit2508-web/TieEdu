import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import { BankMeta, Blueprint, BlueprintSpec, Difficulty, SectionCode, hqGet, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Blueprint editor and readiness (plan §4.6, §7.1): sections, minutes,
 * weights and slots; coverage at 5 items per drawn question; twenty sample
 * papers and their difficulty spread; then a request that the programme head
 * approves. Published blueprints are locked.
 */

interface Readiness {
  blueprint: Blueprint;
  coverage: Array<{ section: string; domain: string; difficulty: string; count: number; eligible: number; needed: number; ok: boolean }>;
  preview: { draws: Array<{ seed: number; items: number; mean: number; shortages: string[] }>; average: number; max_deviation: number; within_3pct: boolean; overlap: number };
  ready: boolean;
  problems: string[];
}

const BlueprintBody: React.FC = () => {
  const router = useRouter();
  const { can } = useHq();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [meta, setMeta] = useState<BankMeta | null>(null);
  const [r, setR] = useState<Readiness | null>(null);
  const [spec, setSpec] = useState<BlueprintSpec | null>(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const x = await hqGet<Readiness>(`/assessment/blueprints/${id}/readiness`);
      setR(x);
      setSpec(x.blueprint.spec);
      setName(x.blueprint.name);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);
  useEffect(() => {
    hqGet<BankMeta>('/assessment/meta').then(setMeta).catch(() => undefined);
    void load();
  }, [load]);

  if (error && !r) return <ErrorNote message={error} />;
  if (!r || !spec || !meta) return <Empty>Loading…</Empty>;
  const bp = r.blueprint;
  const editable = bp.status === 'draft' && can('hq.items.manage');
  const totals = { items: spec.sections.reduce((a, s) => a + s.slots.reduce((b, x) => b + x.count, 0), 0), minutes: spec.sections.reduce((a, s) => a + s.minutes, 0), weight: spec.sections.reduce((a, s) => a + s.weight, 0) };

  const setSection = (i: number, k: 'minutes' | 'weight', v: number) => setSpec({ sections: spec.sections.map((s, j) => (j === i ? { ...s, [k]: v } : s)) });
  const setSlot = (i: number, k: number, count: number) =>
    setSpec({ sections: spec.sections.map((s, j) => (j === i ? { ...s, slots: s.slots.map((sl, m) => (m === k ? { ...sl, count } : sl)) } : s)) });
  const addSlot = (i: number, domain: string, difficulty: Difficulty) =>
    setSpec({ sections: spec.sections.map((s, j) => (j === i ? { ...s, slots: [...s.slots, { domain, difficulty, count: 1 }] } : s)) });
  const removeSlot = (i: number, k: number) => setSpec({ sections: spec.sections.map((s, j) => (j === i ? { ...s, slots: s.slots.filter((_, m) => m !== k) } : s)) });

  const save = async () => {
    setError(null);
    setMsg(null);
    try {
      await hqPut(`/assessment/blueprints/${id}`, { name, purpose: bp.purpose, spec });
      setMsg('Saved.');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const requestPublish = async () => {
    setError(null);
    try {
      await hqPost(`/assessment/blueprints/${id}/request-publish`, { note });
      setMsg('Sent to the programme head for approval.');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const covFor = (code: string, domain: string, difficulty: string) => r.coverage.find((c) => c.section === code && c.domain === domain && c.difficulty === difficulty);

  return (
    <>
      <p className="text-sm mb-2">
        <Link href="/hq/bank" className="text-link font-semibold focus-ring rounded">
          ← Question bank
        </Link>
      </p>
      <PageTitle
        title={bp.name}
        lead={`${bp.purpose === 'pilot' ? 'Pilot: draws from approved items' : 'Live: draws only from piloted items'} · ${totals.items} items · ${totals.minutes} minutes · weights ${totals.weight}${bp.published_at ? ` · published ${fmtDateTime(bp.published_at)}` : ''}`}
        action={<StatusPill status={bp.status} />}
      />
      <div className="space-y-5">
        <Panel title={r.ready ? 'Ready to publish' : 'Not ready yet'}>
          {r.ready ? (
            <p className="text-sm text-body">Every slot is covered, and twenty sample papers stay within 3% of each other in difficulty.</p>
          ) : (
            <ul className="list-disc pl-5 text-sm text-danger space-y-0.5 max-h-48 overflow-auto">
              {r.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-[--text-muted] mt-2 tabular-nums">
            Sample papers: average hardness {r.preview.average} on a 1 to 3 scale · largest difference {Math.round(r.preview.max_deviation * 1000) / 10}% · two papers share {Math.round(r.preview.overlap * 100)}% of items on average
          </p>
          {bp.status === 'draft' && can('hq.items.manage') && (
            <div className="mt-3 space-y-2">
              <textarea className={textareaCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the programme head (what this is for, when it is used)" maxLength={1000} />
              <button onClick={requestPublish} disabled={!r.ready} className="btn btn-primary px-4 text-sm focus-ring">
                Ask the programme head to publish
              </button>
            </div>
          )}
          {bp.status === 'pending' && <p className="text-sm text-body mt-2">Waiting for the programme head on the Approvals page. The blueprint is locked meanwhile.</p>}
        </Panel>

        <Panel title="Sections and slots">
          {editable && (
            <label className="block text-sm font-semibold text-heading mb-3">
              Name
              <input className={`${inputCls} mt-1 max-w-md`} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
            </label>
          )}
          <div className="space-y-5">
            {spec.sections.map((s, i) => (
              <div key={s.code} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-end gap-3">
                  <p className="font-display text-base font-bold text-heading mr-auto">
                    {s.code} · {meta.sections[s.code as SectionCode].title}
                  </p>
                  <label className="text-xs font-semibold text-heading">
                    Minutes
                    <input className={`${inputCls} mt-1 w-24`} type="number" min={5} value={s.minutes} disabled={!editable} onChange={(e) => setSection(i, 'minutes', Number(e.target.value))} />
                  </label>
                  <label className="text-xs font-semibold text-heading">
                    Weight %
                    <input className={`${inputCls} mt-1 w-24`} type="number" min={0} value={s.weight} disabled={!editable} onChange={(e) => setSection(i, 'weight', Number(e.target.value))} />
                  </label>
                </div>
                <table className="w-full text-sm mt-3 tabular-nums">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                      <th className="py-1.5 pr-3 font-bold">Domain</th>
                      <th className="py-1.5 pr-3 font-bold">Difficulty</th>
                      <th className="py-1.5 pr-3 font-bold text-right">Draws</th>
                      <th className="py-1.5 pr-3 font-bold text-right">Bank</th>
                      <th className="py-1.5 font-bold sr-only">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {s.slots.map((sl, k) => {
                      const cv = covFor(s.code, sl.domain, sl.difficulty);
                      return (
                        <tr key={`${sl.domain}${sl.difficulty}`}>
                          <td className="py-1.5 pr-3">{meta.domains[sl.domain]}</td>
                          <td className="py-1.5 pr-3">{sl.difficulty}</td>
                          <td className="py-1.5 pr-3 text-right">
                            {editable ? <input className={`${inputCls} w-20 text-right`} type="number" min={1} value={sl.count} onChange={(e) => setSlot(i, k, Number(e.target.value))} aria-label={`Draws for ${sl.domain} ${sl.difficulty}`} /> : sl.count}
                          </td>
                          <td className={`py-1.5 pr-3 text-right ${cv && !cv.ok ? 'text-danger font-semibold' : ''}`}>{cv ? `${cv.eligible} / ${cv.needed}` : 'save to check'}</td>
                          <td className="py-1.5 text-right">
                            {editable && (
                              <button onClick={() => removeSlot(i, k)} className="text-xs font-bold text-danger focus-ring rounded">
                                Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {editable && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {meta.sections[s.code as SectionCode].domains.flatMap((dm) =>
                      (['easy', 'medium', 'hard'] as Difficulty[])
                        .filter((df) => !s.slots.some((sl) => sl.domain === dm && sl.difficulty === df))
                        .map((df) => (
                          <button key={`${dm}${df}`} onClick={() => addSlot(i, dm, df)} className="text-xs font-semibold text-link border border-line rounded-full px-2 py-0.5 focus-ring">
                            + {meta.domains[dm]} {df}
                          </button>
                        ))
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          {editable && (
            <div className="flex flex-wrap items-center gap-3 mt-4">
              <button onClick={save} className="btn btn-primary px-5 text-sm focus-ring">
                Save and re-check
              </button>
              {msg && <span className="text-sm font-semibold text-success">{msg}</span>}
            </div>
          )}
          <ErrorNote message={error} />
        </Panel>
      </div>
    </>
  );
};

export default function HqBlueprintPage() {
  return (
    <HqPage title="Blueprint">
      <BlueprintBody />
    </HqPage>
  );
}
