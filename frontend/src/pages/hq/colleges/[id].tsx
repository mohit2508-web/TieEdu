import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { CheckCircle2, Circle, Lock } from 'lucide-react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDate, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import {
  EnrolRequest,
  EnrolmentRow,
  LabRoom,
  ProgrammeDetail,
  ProgrammeStep,
  RollReport,
  STAGE_LABEL,
  hqGet,
  hqPatch,
  hqPost,
} from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';
import { TestDayTab } from '@/components/hq/TestDayTab';
import { ResultsTab } from '@/components/hq/ResultsTab';
import { DeliveryTab } from '@/components/hq/DeliveryTab';
import { GradingTab } from '@/components/hq/GradingTab';
import { AgentsTab } from '@/components/hq/AgentsTab';
import { CertificationTab } from '@/components/hq/CertificationTab';
import { DemandTab } from '@/components/hq/DemandTab';
import { CampaignsTab } from '@/components/hq/CampaignsTab';
import { ReportsTab } from '@/components/hq/ReportsTab';

/**
 * College workspace (plan §4.4): the College Advisor's daily screen.
 * Checklist with hard gates, lab audit, roll list (preview then apply),
 * registrations to check, test slots, and settings. Every rule is enforced
 * by the server; this screen explains what is blocking what.
 */

type Tab = 'checklist' | 'lab' | 'students' | 'requests' | 'slots' | 'testday' | 'results' | 'delivery' | 'grading' | 'agents' | 'certification' | 'demand' | 'campaigns' | 'reports' | 'settings';

// ---------------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------------

const StepItem: React.FC<{ pid: string; step: ProgrammeStep; canManage: boolean; onChanged: () => void }> = ({ pid, step, canManage, onChanged }) => {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);
  const done = step.status === 'done';
  const overdue = !done && step.due_at && new Date(step.due_at).getTime() < Date.now();

  const complete = async () => {
    setError(null);
    try {
      await hqPost(`/programmes/${pid}/steps/${step.key}/complete`, { note, link });
      setOpen(false);
      onChanged();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const reopen = async () => {
    const reason = window.prompt('Why is this step being reopened?');
    if (!reason?.trim()) return;
    try {
      await hqPost(`/programmes/${pid}/steps/${step.key}/reopen`, { reason });
      onChanged();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        {done ? <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" aria-label="Done" /> : <Circle className="w-5 h-5 text-[--text-muted] shrink-0 mt-0.5" aria-label="Not done" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`text-sm font-semibold ${done ? 'text-body' : 'text-heading'}`}>{step.title}</p>
            {step.system && <span className="text-xs font-bold text-[--text-muted] border border-line rounded-full px-2">Automatic</span>}
            {overdue && <StatusPill status="overdue" />}
          </div>
          <p className="text-xs text-[--text-muted]">
            {done ? `Done ${fmtDateTime(step.done_at)}` : `Due ${fmtDate(step.due_at)}`} · {step.help}
          </p>
          {step.evidence?.note && (
            <p className="text-xs text-body mt-1">
              Evidence: {step.evidence.note}
              {step.evidence.link && (
                <>
                  {' · '}
                  <a href={step.evidence.link} target="_blank" rel="noreferrer noopener" className="text-link underline">
                    link
                  </a>
                </>
              )}
            </p>
          )}
          {open && (
            <div className="mt-2 space-y-2">
              <textarea className={textareaCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was done, by whom, when" maxLength={1000} />
              <input className={inputCls} value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link to proof (optional, https://…)" />
              <div className="flex gap-2">
                <button onClick={complete} className="btn btn-primary px-4 text-sm focus-ring">
                  Mark done
                </button>
                <button onClick={() => setOpen(false)} className="btn btn-ghost px-4 text-sm focus-ring">
                  Cancel
                </button>
              </div>
            </div>
          )}
          {error && <p className="text-xs font-semibold text-danger mt-1">{error}</p>}
        </div>
        {canManage && !step.system && !open && (
          <button onClick={() => (done ? reopen() : setOpen(true))} className="text-sm font-bold text-link focus-ring rounded shrink-0">
            {done ? 'Reopen' : 'Mark done'}
          </button>
        )}
      </div>
    </li>
  );
};

const ChecklistTab: React.FC<{ d: ProgrammeDetail; canManage: boolean; reload: () => void }> = ({ d, canManage, reload }) => {
  const [error, setError] = useState<string | null>(null);
  const ns = d.gates.next_stage;
  const advance = async () => {
    if (!ns) return;
    if (!window.confirm(`Move ${d.programme.college_name} to "${STAGE_LABEL[ns.to]}"?`)) return;
    try {
      await hqPost(`/programmes/${d.programme.programme_id}/stage`, { to: ns.to });
      reload();
    } catch (e: any) {
      setError(e.message);
    }
  };
  return (
    <div className="space-y-5">
      {ns && (
        <Panel title={`Next stage: ${STAGE_LABEL[ns.to]}`}>
          {ns.ok ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-body">Everything this stage needs is done.</p>
              {canManage && (
                <button onClick={advance} className="btn btn-primary px-4 text-sm focus-ring">
                  Move to {STAGE_LABEL[ns.to]}
                </button>
              )}
            </div>
          ) : (
            <div>
              <p className="text-sm font-semibold text-heading flex items-center gap-2">
                <Lock className="w-4 h-4" /> Still needed
              </p>
              <ul className="list-disc pl-5 mt-1 text-sm text-body">
                {ns.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          <ErrorNote message={error} />
        </Panel>
      )}
      <Panel title="Onboarding checklist">
        <ul className="divide-y divide-line">
          {d.steps.map((s) => (
            <StepItem key={`${s.key}-${s.status}`} pid={d.programme.programme_id} step={s} canManage={canManage} onChanged={reload} />
          ))}
        </ul>
      </Panel>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Lab audit
// ---------------------------------------------------------------------------

const LabTab: React.FC<{ d: ProgrammeDetail; canManage: boolean; reload: () => void }> = ({ d, canManage, reload }) => {
  const last = d.lab_audit;
  const [rooms, setRooms] = useState<LabRoom[]>(last?.rooms?.length ? last.rooms : [{ name: '', seats: 0, working_machines: 0 }]);
  const [bandwidth, setBandwidth] = useState(String(last?.bandwidth_mbps ?? ''));
  const [power, setPower] = useState(!!last?.power_backup);
  const [invig, setInvig] = useState(String(last?.invigilators ?? ''));
  const [notes, setNotes] = useState(last?.notes || '');
  const [result, setResult] = useState<{ pass: boolean; usable_seats: number; reasons: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setRoom = (i: number, k: keyof LabRoom, v: string) =>
    setRooms((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: k === 'name' ? v : Number(v) } : r)));

  const submit = async () => {
    setError(null);
    try {
      const r = await hqPost<{ pass: boolean; usable_seats: number; reasons: string[] }>(`/programmes/${d.programme.programme_id}/lab-audit`, {
        rooms,
        bandwidth_mbps: Number(bandwidth),
        power_backup: power,
        invigilators: Number(invig),
        notes,
      });
      setResult(r);
      reload();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const shown = result || (last ? { pass: last.pass, usable_seats: last.usable_seats, reasons: last.reasons } : null);

  return (
    <div className="space-y-5">
      {shown && (
        <Panel title={shown.pass ? 'Latest audit: passed' : 'Latest audit: not passed'}>
          <p className="text-sm text-body">
            {shown.usable_seats} usable seats{last ? ` · submitted ${fmtDateTime(last.submitted_at)}` : ''}
          </p>
          {!shown.pass && (
            <ul className="list-disc pl-5 mt-2 text-sm text-danger">
              {shown.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      {canManage && (
        <Panel title="Submit a lab audit">
          <p className="text-sm text-[--text-muted] mb-3">
            Count working machines on the day you check, not the seats on paper. Bandwidth: run a speed test from a lab machine during college hours. Needed: 0.5 Mbps per seat (at least 20), power backup, 1 invigilator per 30 seats.
          </p>
          <div className="space-y-2">
            {rooms.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_100px_140px_auto] gap-2 items-end">
                <label className="text-xs font-semibold text-heading">
                  Room
                  <input className={`${inputCls} mt-1`} value={r.name} onChange={(e) => setRoom(i, 'name', e.target.value)} placeholder="Lab A" />
                </label>
                <label className="text-xs font-semibold text-heading">
                  Seats
                  <input className={`${inputCls} mt-1`} type="number" min={0} value={r.seats || ''} onChange={(e) => setRoom(i, 'seats', e.target.value)} />
                </label>
                <label className="text-xs font-semibold text-heading">
                  Working machines
                  <input className={`${inputCls} mt-1`} type="number" min={0} value={r.working_machines || ''} onChange={(e) => setRoom(i, 'working_machines', e.target.value)} />
                </label>
                <button onClick={() => setRooms((rs) => rs.filter((_, j) => j !== i))} disabled={rooms.length === 1} className="btn btn-ghost px-3 text-sm h-10 focus-ring" aria-label={`Remove room ${r.name || i + 1}`}>
                  Remove
                </button>
              </div>
            ))}
            <button onClick={() => setRooms((rs) => [...rs, { name: '', seats: 0, working_machines: 0 }])} className="text-sm font-bold text-link focus-ring rounded">
              Add a room
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
            <label className="text-sm font-semibold text-heading">
              Bandwidth (Mbps)
              <input className={`${inputCls} mt-1`} type="number" min={0} value={bandwidth} onChange={(e) => setBandwidth(e.target.value)} />
            </label>
            <label className="text-sm font-semibold text-heading">
              Invigilators named
              <input className={`${inputCls} mt-1`} type="number" min={0} value={invig} onChange={(e) => setInvig(e.target.value)} />
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold text-heading md:mt-6">
              <input type="checkbox" checked={power} onChange={(e) => setPower(e.target.checked)} /> Power backup for test days
            </label>
            <label className="md:col-span-3 text-sm font-semibold text-heading">
              Notes
              <textarea className={`${textareaCls} mt-1`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <button onClick={submit} className="btn btn-primary px-5 text-sm focus-ring">
              Submit audit
            </button>
            <ErrorNote message={error} />
          </div>
        </Panel>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Students (roll list)
// ---------------------------------------------------------------------------

const StudentsTab: React.FC<{ d: ProgrammeDetail; canManage: boolean; canSee: boolean; reload: () => void }> = ({ d, canManage, canSee, reload }) => {
  const pid = d.programme.programme_id;
  const [preview, setPreview] = useState<{ import_id: string; report: RollReport; filename: string } | null>(null);
  const [rows, setRows] = useState<EnrolmentRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canSee) return;
    const p = new URLSearchParams();
    if (status) p.set('status', status);
    if (q.trim()) p.set('q', q.trim());
    try {
      const r = await hqGet<{ total: number; rows: EnrolmentRow[] }>(`/programmes/${pid}/enrolments?${p.toString()}`);
      setRows(r.rows);
      setTotal(r.total);
    } catch (e: any) {
      setError(e.message);
    }
  }, [pid, status, q, canSee]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const onFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setApplied(null);
    if (/\.xlsx?$/i.test(file.name)) {
      setError('Save the sheet as CSV first (File → Save As → CSV), then choose the CSV file.');
      return;
    }
    const text = await file.text();
    try {
      const r = await hqPost<{ import_id: string; report: RollReport }>(`/programmes/${pid}/roll/preview`, { text, filename: file.name });
      setPreview({ ...r, filename: file.name });
    } catch (e: any) {
      setError(e.message);
    }
  };

  const apply = async () => {
    if (!preview) return;
    setError(null);
    try {
      const r = await hqPost<{ created: number; updated: number; unchanged: number; missing: number }>(`/programmes/${pid}/roll/${preview.import_id}/apply`);
      setApplied(`Applied: ${r.created} added, ${r.updated} updated, ${r.unchanged} unchanged.${r.missing ? ` ${r.missing} listed students were not in this file and were kept.` : ''}`);
      setPreview(null);
      reload();
      void load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const rep = preview?.report;

  return (
    <div className="space-y-5">
      <Panel title="Funnel">
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-sm min-w-[480px]">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                <th className="py-2 pr-3 font-bold">Branch</th>
                <th className="py-2 pr-3 font-bold text-right">Listed</th>
                <th className="py-2 pr-3 font-bold text-right">Registered</th>
                <th className="py-2 pr-3 font-bold text-right">Slot booked</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {d.funnel.by_branch.map((b) => (
                <tr key={b.branch}>
                  <td className="py-2 pr-3 text-heading">{b.branch}</td>
                  <td className="py-2 pr-3 text-right">{b.listed}</td>
                  <td className="py-2 pr-3 text-right">{b.registered}</td>
                  <td className="py-2 pr-3 text-right">{b.booked}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className="py-2 pr-3 text-heading">Total</td>
                <td className="py-2 pr-3 text-right">{d.funnel.total.listed}</td>
                <td className="py-2 pr-3 text-right">{d.funnel.total.registered}</td>
                <td className="py-2 pr-3 text-right">{d.funnel.total.booked}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      {canManage && (
        <Panel title="Import the roll list">
          <p className="text-sm text-[--text-muted]">
            A CSV with headers in the first row. Needed: Roll No, Name. Recommended: Email (college email), Branch or Course, Batch, Placed. You will see every change before anything is saved. Students missing from a new file are never removed automatically.
          </p>
          <label className="inline-flex mt-3 btn btn-ghost px-4 text-sm focus-within:ring-4 cursor-pointer">
            Choose CSV file
            <input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0] || null)} />
          </label>
          {applied && <p className="text-sm font-semibold text-success mt-3">{applied}</p>}
          <ErrorNote message={error} />
          {rep && (
            <div className="mt-4 space-y-3">
              <p className="text-sm font-semibold text-heading">Preview of {preview!.filename}</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                {[
                  ['To add', rep.create],
                  ['To update', rep.update],
                  ['Unchanged', rep.unchanged],
                  ['Rows with problems', rep.issue_count],
                  ['Not in file (kept)', rep.missing],
                ].map(([k, v]) => (
                  <div key={k as string} className="rounded-xl border border-line p-2">
                    <p className={`font-display text-xl font-bold tabular-nums ${k === 'Rows with problems' && (v as number) > 0 ? 'text-danger' : 'text-heading'}`}>{v as number}</p>
                    <p className="text-xs text-[--text-muted]">{k}</p>
                  </div>
                ))}
              </div>
              {!rep.columns.email && <p className="text-sm text-amber-deep">This file has no Email column. Every student will need a manual check when they register.</p>}
              {rep.issues.length > 0 && (
                <details open className="rounded-xl border border-line p-3">
                  <summary className="text-sm font-semibold text-heading cursor-pointer">Rows that will be skipped ({rep.issue_count})</summary>
                  <ul className="mt-2 text-sm text-body space-y-0.5 max-h-56 overflow-auto">
                    {rep.issues.map((i, n) => (
                      <li key={n}>
                        Line {i.line}
                        {i.roll_no ? ` (${i.roll_no})` : ''}: {i.problem}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {rep.conflicts.length > 0 && (
                <details className="rounded-xl border border-line p-3">
                  <summary className="text-sm font-semibold text-heading cursor-pointer">Kept as they are ({rep.conflicts.length})</summary>
                  <ul className="mt-2 text-sm text-body space-y-0.5">
                    {rep.conflicts.map((c) => (
                      <li key={c.roll_no}>
                        {c.roll_no}: {c.problem}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {rep.update_sample.length > 0 && (
                <details className="rounded-xl border border-line p-3">
                  <summary className="text-sm font-semibold text-heading cursor-pointer">Changes (first {rep.update_sample.length})</summary>
                  <ul className="mt-2 text-sm text-body space-y-0.5">
                    {rep.update_sample.map((u) => (
                      <li key={u.roll_no}>
                        {u.roll_no}:{' '}
                        {Object.entries(u.changes)
                          .map(([f, c]) => `${f} ${String(c.from ?? '—')} → ${String(c.to)}`)
                          .join('; ')}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="flex flex-wrap gap-2">
                <button onClick={apply} disabled={rep.create + rep.update === 0} className="btn btn-primary px-5 text-sm focus-ring">
                  Apply these changes
                </button>
                <button onClick={() => setPreview(null)} className="btn btn-ghost px-4 text-sm focus-ring">
                  Discard
                </button>
              </div>
            </div>
          )}
        </Panel>
      )}

      {canSee && (
        <Panel title={`Students (${total})`}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void load();
            }}
            className="flex flex-wrap gap-2 mb-3"
          >
            <input className={`${inputCls} w-64`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Roll number, name or email" aria-label="Search students" />
            <select className={`${inputCls} w-44`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
              <option value="">Everyone</option>
              <option value="listed">Not registered yet</option>
              <option value="registered">Registered</option>
              <option value="withdrawn">Withdrawn</option>
            </select>
            <button type="submit" className="btn btn-ghost px-4 text-sm focus-ring">
              Search
            </button>
          </form>
          {!rows ? (
            <Empty>Loading…</Empty>
          ) : rows.length === 0 ? (
            <Empty>No students match.</Empty>
          ) : (
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-sm min-w-[760px]">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                    <th className="py-2 pr-3 font-bold">Roll no</th>
                    <th className="py-2 pr-3 font-bold">Name</th>
                    <th className="py-2 pr-3 font-bold">Email</th>
                    <th className="py-2 pr-3 font-bold">Branch</th>
                    <th className="py-2 pr-3 font-bold">Status</th>
                    <th className="py-2 font-bold">Test slot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.enrol_id}>
                      <td className="py-2 pr-3 font-mono text-xs">{r.roll_no}</td>
                      <td className="py-2 pr-3 text-heading">{r.name}</td>
                      <td className="py-2 pr-3 text-body">{r.email || <span className="text-amber-deep">none</span>}</td>
                      <td className="py-2 pr-3 text-body">{r.branch || '—'}</td>
                      <td className="py-2 pr-3">
                        <StatusPill status={r.status} />
                      </td>
                      <td className="py-2 text-body">{r.slot ? `${fmtDateTime(r.slot.starts_at)} · ${r.slot.room}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {total > rows.length && <p className="text-xs text-[--text-muted] mt-2">Showing the first {rows.length}. Search to narrow down.</p>}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Registration requests
// ---------------------------------------------------------------------------

const RequestsTab: React.FC<{ pid: string; canDecide: boolean; reload: () => void }> = ({ pid, canDecide, reload }) => {
  const [list, setList] = useState<EnrolRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setList((await hqGet<{ requests: EnrolRequest[] }>(`/programmes/${pid}/requests`)).requests);
    } catch (e: any) {
      setError(e.message);
    }
  }, [pid]);
  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (r: EnrolRequest, decision: 'approve' | 'reject') => {
    let note = '';
    if (decision === 'reject') {
      note = window.prompt(`Why is ${r.name} (${r.roll_no}) not being registered? The student will see this.`) || '';
      if (!note.trim()) return;
    } else if (!window.confirm(`Register ${r.name}, roll ${r.roll_no}, ${r.email}? Check against the college records first.`)) return;
    try {
      await hqPost(`/programmes/${pid}/requests/${r.request_id}/decide`, { decision, note });
      await load();
      reload();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <Panel title="Registrations to check">
      <p className="text-sm text-[--text-muted] mb-3">
        These students tried to register but their roll number or email did not match the college list. Check each one against college records before approving.
      </p>
      <ErrorNote message={error} />
      {!list ? (
        <Empty>Loading…</Empty>
      ) : list.length === 0 ? (
        <Empty>Nothing to check.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((r) => (
            <li key={r.request_id} className="py-3 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-heading">
                  {r.name} · <span className="font-mono">{r.roll_no}</span>
                </p>
                <p className="text-xs text-[--text-muted]">
                  {r.email}
                  {r.branch ? ` · ${r.branch}` : ''} · {fmtDateTime(r.created_at)}
                </p>
                <p className="text-xs text-body mt-0.5">{r.reason}</p>
                {r.decided_note && <p className="text-xs text-body">Note: {r.decided_note}</p>}
              </div>
              <div className="flex items-center gap-2">
                <StatusPill status={r.status === 'pending' ? 'pending' : r.status} />
                {canDecide && r.status === 'pending' && (
                  <>
                    <button onClick={() => decide(r, 'approve')} className="btn btn-primary px-3 text-sm focus-ring">
                      Approve
                    </button>
                    <button onClick={() => decide(r, 'reject')} className="btn btn-ghost px-3 text-sm focus-ring">
                      Reject
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

// ---------------------------------------------------------------------------
// Slots
// ---------------------------------------------------------------------------

const SlotsTab: React.FC<{ d: ProgrammeDetail; canManage: boolean; reload: () => void }> = ({ d, canManage, reload }) => {
  const pid = d.programme.programme_id;
  const rooms = d.lab_audit?.pass ? d.lab_audit.rooms : [];
  const [date, setDate] = useState('');
  const [time, setTime] = useState('10:00');
  const [room, setRoom] = useState(rooms[0]?.name || '');
  const [capacity, setCapacity] = useState('');
  const [error, setError] = useState<string | null>(null);
  const capacityTotal = d.slots.filter((s) => s.status === 'open' && new Date(s.starts_at).getTime() > Date.now()).reduce((a, s) => a + s.capacity, 0);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await hqPost(`/programmes/${pid}/slots`, { starts_at: new Date(`${date}T${time}:00+05:30`).toISOString(), room, capacity: Number(capacity) });
      reload();
    } catch (err: any) {
      setError(err.message);
    }
  };
  const setStatus = async (slotId: string, status: 'open' | 'closed' | 'cancelled') => {
    let reason = '';
    if (status !== 'open') {
      reason = window.prompt(status === 'cancelled' ? 'Why is this slot cancelled? Students booked in it lose their booking and must rebook.' : 'Why is this slot closing to new bookings?') || '';
      if (!reason.trim()) return;
    }
    try {
      await hqPatch(`/programmes/${pid}/slots/${slotId}`, { status, reason });
      reload();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-5">
      {!d.gates.create_slots.ok ? (
        <Panel title="Slots are locked">
          <p className="text-sm text-body">Slots open after: {d.gates.create_slots.missing.join('; ')}.</p>
        </Panel>
      ) : (
        canManage && (
          <Panel title="Add a test slot">
            <p className="text-sm text-[--text-muted] mb-3">
              Each test is 150 minutes. Rooms come from the passed lab audit; capacity cannot exceed working machines. Open seats now cover {capacityTotal} of {d.funnel.total.listed} listed students.
            </p>
            <form onSubmit={create} className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
              <label className="text-sm font-semibold text-heading">
                Date
                <input className={`${inputCls} mt-1`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </label>
              <label className="text-sm font-semibold text-heading">
                Start (IST)
                <input className={`${inputCls} mt-1`} type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
              </label>
              <label className="text-sm font-semibold text-heading">
                Room
                <select className={`${inputCls} mt-1`} value={room} onChange={(e) => setRoom(e.target.value)}>
                  {rooms.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name} ({Math.min(r.seats, r.working_machines)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-heading">
                Capacity
                <input className={`${inputCls} mt-1`} type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} required />
              </label>
              <button type="submit" className="btn btn-primary px-4 text-sm h-10 focus-ring">
                Add slot
              </button>
            </form>
          </Panel>
        )
      )}
      <ErrorNote message={error} />
      <Panel title="Slots">
        {d.slots.length === 0 ? (
          <Empty>No slots yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {d.slots.map((s) => (
              <li key={s.slot_id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-heading">
                    {fmtDateTime(s.starts_at)} · {s.room}
                  </p>
                  <p className="text-xs text-[--text-muted] tabular-nums">
                    {s.booked} of {s.capacity} booked
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={s.status} />
                  {canManage && s.status === 'open' && (
                    <button onClick={() => setStatus(s.slot_id, 'closed')} className="text-sm font-bold text-link focus-ring rounded">
                      Close
                    </button>
                  )}
                  {canManage && s.status === 'closed' && (
                    <button onClick={() => setStatus(s.slot_id, 'open')} className="text-sm font-bold text-link focus-ring rounded">
                      Reopen
                    </button>
                  )}
                  {canManage && s.status !== 'cancelled' && (
                    <button onClick={() => setStatus(s.slot_id, 'cancelled')} className="text-sm font-bold text-danger focus-ring rounded">
                      Cancel
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const SettingsTab: React.FC<{ d: ProgrammeDetail; canManage: boolean; reload: () => void }> = ({ d, canManage, reload }) => {
  const p = d.programme;
  const [test, setTest] = useState(p.test_date || '');
  const [labStart, setLabStart] = useState(p.lab_start || '');
  const [labEnd, setLabEnd] = useState(p.lab_end || '');
  const [branches, setBranches] = useState(p.branches.join(', '));
  const [intro, setIntro] = useState(p.intro);
  const [approvalId, setApprovalId] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    setMsg(null);
    try {
      await hqPatch(`/programmes/${p.programme_id}`, {
        test_date: test || null,
        lab_start: labStart || null,
        lab_end: labEnd || null,
        branches: branches
          .split(/[,\n]/)
          .map((b) => b.trim())
          .filter(Boolean),
        intro,
        claims_approval_id: approvalId || undefined,
        reason,
      });
      setMsg('Saved.');
      setReason('');
      reload();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const publicUrl = typeof window !== 'undefined' ? `${window.location.origin}/fellowship/c/${p.slug}` : `/fellowship/c/${p.slug}`;

  return (
    <div className="space-y-5">
      <Panel title="Student registration page">
        <p className="text-sm text-body break-all">
          <a href={`/fellowship/c/${p.slug}`} target="_blank" rel="noreferrer" className="text-link underline">
            {publicUrl}
          </a>
        </p>
        <p className="text-xs text-[--text-muted] mt-1">{d.registration_open ? 'Registration is open.' : 'Registration opens when the programme moves to "Enrolment open".'}</p>
      </Panel>
      <Panel title="Settings">
        <fieldset disabled={!canManage} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="text-sm font-semibold text-heading">
            Entry test date
            <input className={`${inputCls} mt-1`} type="date" value={test} onChange={(e) => setTest(e.target.value)} />
          </label>
          <label className="text-sm font-semibold text-heading">
            Lab starts
            <input className={`${inputCls} mt-1`} type="date" value={labStart} onChange={(e) => setLabStart(e.target.value)} />
          </label>
          <label className="text-sm font-semibold text-heading">
            Lab ends
            <input className={`${inputCls} mt-1`} type="date" value={labEnd} onChange={(e) => setLabEnd(e.target.value)} />
          </label>
          <label className="md:col-span-3 text-sm font-semibold text-heading">
            Branches (comma separated; the roll list must use these)
            <input className={`${inputCls} mt-1`} value={branches} onChange={(e) => setBranches(e.target.value)} />
          </label>
          <label className="md:col-span-3 text-sm font-semibold text-heading">
            Introduction on the student page (checked for promises we cannot keep)
            <textarea className={`${textareaCls} mt-1`} rows={4} value={intro} onChange={(e) => setIntro(e.target.value)} maxLength={4000} />
          </label>
          <label className="text-sm font-semibold text-heading">
            Claims approval id (only if asked)
            <input className={`${inputCls} mt-1`} value={approvalId} onChange={(e) => setApprovalId(e.target.value)} />
          </label>
          <label className="md:col-span-2 text-sm font-semibold text-heading">
            Reason (required when moving the test or lab date)
            <input className={`${inputCls} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </label>
        </fieldset>
        {canManage && (
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <button onClick={save} className="btn btn-primary px-5 text-sm focus-ring">
              Save settings
            </button>
            {msg && <span className="text-sm font-semibold text-success">{msg}</span>}
            <ErrorNote message={error} />
          </div>
        )}
        <p className="text-xs text-[--text-muted] mt-3">
          Advisor: {p.advisor_email}. Moving a date moves every open checklist step with it. Need to word the intro carefully? Use the{' '}
          <Link href="/hq/claims" className="text-link underline">
            Claims checker
          </Link>{' '}
          first.
        </p>
      </Panel>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const WorkspaceBody: React.FC = () => {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const { can } = useHq();
  const [d, setD] = useState<ProgrammeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('checklist');

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setD(await hqGet<ProgrammeDetail>(`/programmes/${id}`));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error && !d) return <ErrorNote message={error} />;
  if (!d) return <Empty>Loading…</Empty>;

  const p = d.programme;
  const canManage = can('hq.programme.manage');
  const tabs: Array<[Tab, string]> = [
    ['checklist', 'Checklist'],
    ['lab', 'Lab audit'],
    ['students', 'Students'],
    ['requests', `To check${d.pending_requests ? ` (${d.pending_requests})` : ''}`],
    ['slots', 'Test slots'],
    ['testday', 'Test day'],
    ['results', 'Results'],
    ['delivery', 'Daily lab'],
    ['grading', 'Milestones'],
    ['agents', 'Agent lab'],
    ['certification', 'Certification'],
    ['demand', 'Demo Day and outcomes'],
    ['campaigns', 'Student campaigns'],
    ['reports', 'Reports'],
    ['settings', 'Settings'],
  ];

  return (
    <>
      <p className="text-sm mb-2">
        <Link href="/hq/colleges" className="text-link font-semibold focus-ring rounded">
          ← Colleges
        </Link>
      </p>
      <PageTitle title={p.college_name} lead={`${p.cohort_label} · Advisor ${p.advisor_email} · Test ${fmtDate(p.test_date)} · Lab ${fmtDate(p.lab_start)} to ${fmtDate(p.lab_end)}`} action={<StatusPill status={p.stage} />} />
      <div className="overflow-x-auto no-scrollbar -mx-1 mb-5">
        <div role="tablist" className="flex gap-1 min-w-max px-1">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-full text-sm font-bold whitespace-nowrap focus-ring ${tab === k ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ErrorNote message={error} />
      {tab === 'checklist' && <ChecklistTab d={d} canManage={canManage} reload={load} />}
      {tab === 'lab' && <LabTab key={d.lab_audit?.submitted_at || 'none'} d={d} canManage={canManage} reload={load} />}
      {tab === 'students' && <StudentsTab d={d} canManage={canManage} canSee={can('hq.enrol.read')} reload={load} />}
      {tab === 'requests' && (can('hq.enrol.read') ? <RequestsTab pid={p.programme_id} canDecide={can('hq.enrol.verify')} reload={load} /> : <Empty>Your role cannot see student details.</Empty>)}
      {tab === 'slots' && <SlotsTab d={d} canManage={canManage} reload={load} />}
      {tab === 'testday' && <TestDayTab programmeId={p.programme_id} />}
      {tab === 'results' && <ResultsTab programmeId={p.programme_id} />}
      {tab === 'delivery' && <DeliveryTab programmeId={p.programme_id} />}
      {tab === 'grading' && <GradingTab programmeId={p.programme_id} />}
      {tab === 'agents' && <AgentsTab programmeId={p.programme_id} />}
      {tab === 'certification' && (can('hq.certs.read') ? <CertificationTab programmeId={p.programme_id} /> : <Empty>Your role cannot see certification status.</Empty>)}
      {tab === 'campaigns' && <CampaignsTab programmeId={p.programme_id} />}
      {tab === 'reports' && <ReportsTab programmeId={p.programme_id} />}
      {tab === 'demand' && (can('hq.demand.read') ? <DemandTab programmeId={p.programme_id} /> : <Empty>Your role cannot see Demo Day or outcomes.</Empty>)}
      {tab === 'settings' && <SettingsTab key={p.programme_id + p.created_at} d={d} canManage={canManage} reload={load} />}
    </>
  );
};

export default function HqCollegeWorkspacePage() {
  return (
    <HqPage title="College workspace">
      <WorkspaceBody />
    </HqPage>
  );
}
