'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Panel, Empty, ErrorNote, StatusPill, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import { hqGet, hqPatch, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Milestones and grading (plan §4.8). Mentors grade their pods and do vivas;
 * second markers grade blind; track leads close, moderate, release, and
 * decide integrity cases and appeals. Every rule is enforced by the server.
 */

interface Milestone {
  milestone_id: string;
  track: string;
  number: number;
  title: string;
  brief: string;
  opens_at: string;
  due_at: string;
  viva_all: boolean;
  closed_at: string | null;
  released_at: string | null;
  submitted: number;
  graded: number;
  appeals_open: number;
  cases_open: number;
  blockers: string[];
}
interface Grade {
  works: number;
  brief: number;
  quality: number;
  total: number;
  notes: string;
  grader_email: string;
}
interface Row {
  submission_id: string;
  roll_no: string;
  name: string;
  pod: string | null;
  repo: string;
  head_sha: string;
  submitted_at: string;
  late: boolean;
  languages: string[];
  files_count: number;
  commits: number;
  flags: string[];
  role: 'primary' | 'second' | 'moderator';
  primary: Grade | null;
  second: Grade | null;
  moderated: Grade | null;
  second_assigned: boolean;
  viva: { required: boolean; score?: number | null; notes?: string; questions?: string[] };
  final: number | null;
}

const ScoreForm: React.FC<{ initial: Grade | null; label: string; onSave: (g: { works: number; brief: number; quality: number; notes: string }) => Promise<void> }> = ({ initial, label, onSave }) => {
  const [g, setG] = useState({ works: initial?.works ?? '', brief: initial?.brief ?? '', quality: initial?.quality ?? '', notes: initial?.notes ?? '' } as any);
  const total = [g.works, g.brief, g.quality].every((x: any) => x !== '') ? Number(g.works) + Number(g.brief) + Number(g.quality) : null;
  return (
    <div className="grid grid-cols-3 md:grid-cols-[90px_90px_90px_1fr_auto] gap-2 items-end">
      {(
        [
          ['works', 'Works /40', 40],
          ['brief', 'Brief /20', 20],
          ['quality', 'Quality /20', 20],
        ] as const
      ).map(([k, l, max]) => (
        <label key={k} className="text-xs font-semibold text-heading">
          {l}
          <input className={`${inputCls} mt-1`} type="number" step="0.5" min={0} max={max} value={g[k]} onChange={(e) => setG({ ...g, [k]: e.target.value })} />
        </label>
      ))}
      <label className="col-span-3 md:col-span-1 text-xs font-semibold text-heading">
        Feedback for the student (required under 40)
        <input className={`${inputCls} mt-1`} value={g.notes} onChange={(e) => setG({ ...g, notes: e.target.value })} maxLength={4000} />
      </label>
      <button onClick={() => onSave({ works: Number(g.works), brief: Number(g.brief), quality: Number(g.quality), notes: g.notes })} className="btn btn-primary px-3 text-sm h-10 focus-ring">
        {label}
        {total !== null ? ` (${total}/80)` : ''}
      </button>
    </div>
  );
};

const Queue: React.FC<{ pid: string; ms: Milestone; onChanged: () => void }> = ({ pid, ms, onChanged }) => {
  const [data, setData] = useState<{ can_moderate: boolean; submissions: Row[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await hqGet(`/programmes/${pid}/milestones/${ms.milestone_id}/queue`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [pid, ms.milestone_id]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
      onChanged();
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (!data) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  if (!data.submissions.length) return <Empty>No submissions for you here.</Empty>;
  return (
    <div className="space-y-2">
      <ErrorNote message={error} />
      {data.submissions.map((s) => {
        const mine = s.role === 'primary' || data.can_moderate;
        const done = s.role === 'second' ? !!s.second : !!s.primary;
        const big = s.primary && s.second && Math.abs(s.primary.total - s.second.total) > 15;
        return (
          <div key={s.submission_id} className="rounded-xl border border-line p-3">
            <button onClick={() => setOpen(open === s.submission_id ? null : s.submission_id)} className="w-full flex flex-wrap items-center gap-2 text-left focus-ring rounded">
              <span className="font-mono text-xs">{s.roll_no}</span>
              <span className="text-sm font-semibold text-heading">{s.name}</span>
              <span className="text-xs text-[--text-muted]">
                {s.pod} · {s.role === 'second' ? 'second marking (blind)' : s.role}
              </span>
              {s.late && <StatusPill status="overdue" />}
              {s.flags.length > 0 && <span className="text-xs font-bold text-amber-deep">{s.flags.length} flag</span>}
              {s.viva.required && <span className="text-xs font-bold text-brand-ink">viva</span>}
              {big && <span className="text-xs font-bold text-danger">markers disagree</span>}
              <span className="ml-auto">{done ? <StatusPill status="done" /> : <StatusPill status="not_started" />}</span>
            </button>
            {open === s.submission_id && (
              <div className="mt-3 space-y-3 text-sm">
                <p className="text-body">
                  <a href={`https://github.com/${s.repo}/tree/${s.head_sha}`} target="_blank" rel="noreferrer noopener" className="text-link underline">
                    {s.repo} @ {s.head_sha.slice(0, 7)}
                  </a>{' '}
                  · {s.files_count} code files ({s.languages.join(', ')}) · {s.commits} commits · submitted {fmtDateTime(s.submitted_at)}
                </p>
                {s.flags.map((f) => (
                  <p key={f} className="text-amber-deep">
                    Flag: {f}
                  </p>
                ))}
                {s.primary && <p className="text-body">First grade: {s.primary.total}/80 by {s.primary.grader_email}. {s.primary.notes}</p>}
                {s.second && data.can_moderate && <p className="text-body">Second grade: {s.second.total}/80 by {s.second.grader_email}. {s.second.notes}</p>}
                {s.moderated && <p className="text-body">Moderated: {s.moderated.total}/80. {s.moderated.notes}</p>}
                {!ms.released_at && s.role === 'primary' && <ScoreForm initial={s.primary} label="Sign grade" onSave={(g) => act(() => hqPost(`/programmes/${pid}/submissions/${s.submission_id}/grade`, { kind: 'primary', ...g }))} />}
                {!ms.released_at && s.role === 'second' && <ScoreForm initial={s.second} label="Sign second grade" onSave={(g) => act(() => hqPost(`/programmes/${pid}/submissions/${s.submission_id}/grade`, { kind: 'second', ...g }))} />}
                {!ms.released_at && data.can_moderate && !s.primary && <ScoreForm initial={null} label="Sign grade" onSave={(g) => act(() => hqPost(`/programmes/${pid}/submissions/${s.submission_id}/grade`, { kind: 'primary', ...g }))} />}
                {!ms.released_at && data.can_moderate && big && <ScoreForm initial={s.moderated} label="Moderate" onSave={(g) => act(() => hqPost(`/programmes/${pid}/submissions/${s.submission_id}/grade`, { kind: 'moderated', ...g }))} />}
                {s.viva.required && mine && (
                  <div className="rounded-lg border border-line p-3">
                    <p className="font-semibold text-heading">Viva (10 minutes){s.viva.score !== null && s.viva.score !== undefined ? `: ${s.viva.score}/20` : ''}</p>
                    <ol className="list-decimal pl-5 text-body mt-1 space-y-0.5">
                      {(s.viva.questions || []).map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ol>
                    {!ms.released_at && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        <input id={`vs-${s.submission_id}`} className={`${inputCls} w-24`} type="number" min={0} max={20} placeholder="/20" aria-label="Viva score" />
                        <input id={`vn-${s.submission_id}`} className={`${inputCls} flex-1 min-w-[200px]`} placeholder="What they could and could not explain" aria-label="Viva notes" />
                        <button
                          onClick={() => {
                            const sc = (document.getElementById(`vs-${s.submission_id}`) as HTMLInputElement).value;
                            const nt = (document.getElementById(`vn-${s.submission_id}`) as HTMLInputElement).value;
                            void act(() => hqPost(`/programmes/${pid}/submissions/${s.submission_id}/viva`, { score: Number(sc), notes: nt }));
                          }}
                          className="btn btn-ghost px-3 text-sm focus-ring"
                        >
                          Save viva
                        </button>
                      </div>
                    )}
                    <p className="text-xs text-[--text-muted] mt-1">Below 8 out of 20 opens an integrity case automatically.</p>
                  </div>
                )}
                {s.final !== null && <p className="font-semibold text-heading">Released score: {s.final}/100</p>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const GradingTab: React.FC<{ programmeId: string }> = ({ programmeId }) => {
  const { can } = useHq();
  const [data, setData] = useState<{ milestones: Milestone[]; agreement: any } | null>(null);
  const [cases, setCases] = useState<{ cases: any[]; appeals: any[] } | null>(null);
  const [track, setTrack] = useState('standard');
  const [sel, setSel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const mod = can('hq.grading.moderate');

  const load = useCallback(async () => {
    try {
      setData(await hqGet(`/programmes/${programmeId}/milestones`));
      if (can('hq.grading.grade')) setCases(await hqGet(`/programmes/${programmeId}/integrity`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [programmeId, can]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!data) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const list = data.milestones.filter((m) => m.track === track);
  const ms = list.find((m) => m.milestone_id === sel) || null;
  const a = data.agreement;

  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}
      {data.milestones.length === 0 ? (
        <Panel title="Milestones">
          <Empty>No milestones yet.</Empty>
          {can('hq.milestones.manage') && (
            <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/milestones/schedule`), 'Milestones created.')} className="btn btn-primary px-4 text-sm focus-ring">
              Create the 8 milestones (every two weeks from the lab start)
            </button>
          )}
        </Panel>
      ) : (
        <>
          <div role="tablist" className="flex gap-1">
            {['standard', 'development', 'fde'].map((t) => (
              <button key={t} role="tab" aria-selected={track === t} onClick={() => { setTrack(t); setSel(null); }} className={`px-3 py-1.5 rounded-full text-sm font-bold focus-ring ${track === t ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}>
                {t === 'fde' ? 'FDE' : t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
          <Panel title="Milestones">
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-sm min-w-[720px] tabular-nums">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                    <th className="py-1.5 pr-3 font-bold">Milestone</th>
                    <th className="py-1.5 pr-3 font-bold">Due</th>
                    <th className="py-1.5 pr-3 font-bold text-right">Submitted</th>
                    <th className="py-1.5 pr-3 font-bold text-right">Graded</th>
                    <th className="py-1.5 pr-3 font-bold">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {list.map((m) => (
                    <tr key={m.milestone_id} className={m.milestone_id === sel ? 'bg-signal-soft' : ''}>
                      <td className="py-1.5 pr-3">
                        <button onClick={() => setSel(m.milestone_id)} className="text-link font-semibold focus-ring rounded text-left">
                          M{m.number} · {m.title}
                        </button>
                        {m.viva_all && <span className="text-xs text-[--text-muted]"> · viva for all</span>}
                      </td>
                      <td className="py-1.5 pr-3 text-xs">{fmtDateTime(m.due_at)}</td>
                      <td className="py-1.5 pr-3 text-right">{m.submitted}</td>
                      <td className="py-1.5 pr-3 text-right">{m.graded}</td>
                      <td className="py-1.5 pr-3">
                        <StatusPill status={m.released_at ? 'published' : m.closed_at ? 'in_review' : new Date(m.opens_at) > new Date() ? 'not_started' : 'open'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {a?.pairs > 0 && (
              <p className="text-xs text-[--text-muted] mt-2">
                Grader agreement: {a.within_10}% of {a.pairs} double-marked submissions within 10 points (target 90%). {a.to_moderate} needed moderation.
              </p>
            )}
          </Panel>

          {ms && (
            <Panel title={`M${ms.number} · ${ms.title}`}>
              {can('hq.milestones.manage') && !ms.closed_at && (
                <details className="mb-4">
                  <summary className="text-sm font-semibold text-link cursor-pointer">Edit title, brief and dates</summary>
                  <form
                    className="space-y-2 mt-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const due = String(f.get('due'));
                      void act(
                        () =>
                          hqPatch(`/programmes/${programmeId}/milestones/${ms.milestone_id}`, {
                            title: f.get('title'),
                            brief: f.get('brief'),
                            due_at: due ? new Date(`${due}:00+05:30`).toISOString() : undefined,
                            reason: f.get('reason'),
                          }),
                        'Milestone saved.'
                      );
                    }}
                  >
                    <input name="title" className={inputCls} defaultValue={ms.title} aria-label="Title" />
                    <textarea name="brief" className={textareaCls} rows={8} defaultValue={ms.brief} placeholder="Context · Client story · Your task · Data and access · Acceptance tests · Rubric · Hints · Submission" aria-label="Brief" />
                    <div className="flex flex-wrap gap-2">
                      <label className="text-xs font-semibold text-heading">
                        Due (IST)
                        <input name="due" type="datetime-local" className={`${inputCls} mt-1`} defaultValue={new Date(new Date(ms.due_at).getTime() + 330 * 60_000).toISOString().slice(0, 16)} />
                      </label>
                      <label className="text-xs font-semibold text-heading flex-1 min-w-[200px]">
                        Reason (needed when the due time moves)
                        <input name="reason" className={`${inputCls} mt-1`} />
                      </label>
                    </div>
                    <button type="submit" className="btn btn-ghost px-4 text-sm focus-ring">
                      Save
                    </button>
                  </form>
                </details>
              )}
              {mod && !ms.released_at && (
                <div className="mb-4 space-y-2">
                  {ms.blockers.length > 0 && (
                    <ul className="list-disc pl-5 text-sm text-danger">
                      {ms.blockers.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  )}
                  <div className="flex gap-2">
                    {!ms.closed_at && (
                      <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/milestones/${ms.milestone_id}/close`), 'Closed: samples drawn, copy check done.')} className="btn btn-ghost px-4 text-sm focus-ring">
                        Close (after the due time)
                      </button>
                    )}
                    <button disabled={ms.blockers.length > 0} onClick={() => act(() => hqPost(`/programmes/${programmeId}/milestones/${ms.milestone_id}/release`), 'Grades released to students.')} className="btn btn-primary px-4 text-sm focus-ring">
                      Release grades
                    </button>
                  </div>
                  <p className="text-xs text-[--text-muted]">Closing draws the viva sample (25%, everyone at M4 and M8), the 10% second-marking sample, and runs the copy check across every college on the same brief.</p>
                </div>
              )}
              {can('hq.grading.grade') ? <Queue key={ms.milestone_id} pid={programmeId} ms={ms} onChanged={load} /> : <Empty>Your role does not grade.</Empty>}
            </Panel>
          )}
        </>
      )}

      {cases && (cases.cases.length > 0 || cases.appeals.length > 0) && (
        <Panel title="Integrity cases and appeals">
          <ul className="divide-y divide-line">
            {cases.cases.map((c) => (
              <li key={c.case_id} className="py-3 text-sm">
                <p className="font-semibold text-heading">
                  {c.track} M{c.number} · {c.kind === 'similarity' ? `${c.evidence.score}% similar` : c.kind === 'viva' ? `viva ${c.evidence.viva_score}/20` : 'commit pattern'} · {c.students.map((x: any) => `${x.roll_no} ${x.name}`).join(' and ')}
                  <span className="ml-2">
                    <StatusPill status={c.status === 'open' ? 'pending' : c.status === 'cleared' ? 'done' : 'rejected'} />
                  </span>
                </p>
                {c.kind === 'commit_pattern' && <p className="text-body">{(c.evidence.flags || []).join(' ')}</p>}
                {Object.keys(c.responses || {}).length > 0 && <p className="text-body">Student replies: {Object.values(c.responses).join(' | ')}</p>}
                {c.note && <p className="text-body">Decision: {c.note}</p>}
                {c.status === 'open' && mod && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    <button
                      onClick={() => {
                        const note = window.prompt('Why is this cleared?');
                        if (note) void act(() => hqPost(`/programmes/${programmeId}/integrity/${c.case_id}/decide`, { decision: 'cleared', note }), 'Cleared.');
                      }}
                      className="text-sm font-bold text-link focus-ring rounded"
                    >
                      Clear
                    </button>
                    <button
                      onClick={() => {
                        const own = c.students.filter((x: any) => x.roll_no !== 'other college');
                        const who = window.prompt(`Roll numbers whose work is confirmed as not their own (from: ${own.map((x: any) => x.roll_no).join(', ')})`);
                        if (!who) return;
                        const ids = own.filter((x: any) => who.split(/[ ,]+/).includes(x.roll_no)).map((x: any) => x.submission_id);
                        const faculty = window.prompt('Email of the GLA faculty member who reviewed this with you');
                        const note = faculty ? window.prompt('Reasoning (the evidence and what the students said)') : null;
                        if (note) void act(() => hqPost(`/programmes/${programmeId}/integrity/${c.case_id}/decide`, { decision: 'confirmed', confirmed_ids: ids, faculty_email: faculty, note }), 'Confirmed.');
                      }}
                      className="text-sm font-bold text-danger focus-ring rounded"
                    >
                      Confirm
                    </button>
                  </div>
                )}
              </li>
            ))}
            {cases.appeals.map((x) => (
              <li key={x.appeal_id} className="py-3 text-sm">
                <p className="font-semibold text-heading">
                  Appeal · {x.track} M{x.number} · {x.roll_no} {x.name}
                  <span className="ml-2">
                    <StatusPill status={x.status === 'open' ? 'pending' : 'done'} />
                  </span>
                </p>
                <p className="text-body">{x.reason}</p>
                {x.note && <p className="text-body">Decision ({x.outcome}): {x.note}</p>}
                {x.status === 'open' && mod && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    <button
                      onClick={() => {
                        const note = window.prompt('Why does the grade stand?');
                        if (note) void act(() => hqPost(`/programmes/${programmeId}/appeals/${x.appeal_id}/decide`, { outcome: 'kept', note }), 'Appeal decided.');
                      }}
                      className="text-sm font-bold text-link focus-ring rounded"
                    >
                      Keep grade
                    </button>
                    <button
                      onClick={() => {
                        const v = window.prompt('New scores: works, brief, quality (for example 32, 16, 18)');
                        if (!v) return;
                        const [w, b, q] = v.split(/[ ,]+/).map(Number);
                        const note = window.prompt('Explain the change to the student');
                        if (note) void act(() => hqPost(`/programmes/${programmeId}/appeals/${x.appeal_id}/decide`, { outcome: 'changed', works: w, brief: b, quality: q, note }), 'Grade changed.');
                      }}
                      className="text-sm font-bold text-link focus-ring rounded"
                    >
                      Change grade
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-[--text-muted] mt-2">Students get 3 days to reply before a case is confirmed; confirming needs a GLA faculty reviewer. Appeals are decided by a track lead who did not sign the original grade.</p>
        </Panel>
      )}
    </div>
  );
};
