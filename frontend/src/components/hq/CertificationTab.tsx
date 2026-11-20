'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Panel, Empty, ErrorNote, StatusPill, fmtDate, fmtDateTime, inputCls } from '@/components/hq/HqShell';
import { hqGet, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Certification (plan §4.10): the seven-condition bar for every student, the
 * scores only people can give (week-8 practical, capstone, agents without a
 * sandbox), extension rounds, batch proposals (the programme head signs in
 * Approvals), revoke requests and agent-layer renewals.
 */

type CondState = 'met' | 'not_met' | 'pending';
interface Row {
  enrol_id: string;
  roll_no: string;
  name: string;
  track: string | null;
  eligible: boolean;
  grade: string | null;
  milestone_avg: number | null;
  conditions: Array<{ n: number; key: string; label: string; state: CondState; detail: string }>;
  failing: number[];
  capstone: { score: number; title: string; url: string } | null;
  practical: { score: number } | null;
  agents: Array<{ key: string; title: string; score: number | null; passed: boolean; source: string | null }>;
  certificate: { serial: string; status: string; grade: string; layer_valid_until: string; layer_state: string | null; deploy_check: string | null; revoke_pending: boolean; verification_url: string } | null;
  extension: { status: string; due_at: string; reason: string } | null;
  extension_blocker: string | null;
}
interface Overview {
  lab_over: boolean;
  lab_end: string | null;
  counts: { registered: number; eligible: number; certified: number; ready_to_batch: number };
  rows: Row[];
  batches: Array<{ batch_id: string; status: string; count: number; preview: any; created_at: string; signed_at: string | null }>;
}

const SHORT = ['', 'Attend', 'Hours', 'Mile', 'Cap', 'Viva', 'Integ', 'Layers'];
const dot = (s: CondState) => (s === 'met' ? 'bg-success' : s === 'not_met' ? 'bg-danger' : 'bg-line');
const GRADE: Record<string, string> = { distinction: 'Distinction', merit: 'Merit', pass: 'Pass' };

export const CertificationTab: React.FC<{ programmeId: string }> = ({ programmeId }) => {
  const { can } = useHq();
  const [o, setO] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'eligible' | 'failing' | 'certified'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [ev, setEv] = useState({ kind: 'practical', key: '', score: '', title: '', url: '', note: '' });
  const canScore = can('hq.grading.moderate');
  const canPropose = can('hq.certs.propose');
  const canRevoke = can('hq.certs.revoke');
  const canRenew = can('hq.agents.manage');

  const load = useCallback(async () => {
    try {
      setO(await hqGet<Overview>(`/programmes/${programmeId}/certification`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [programmeId]);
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
  const rows = useMemo(() => {
    const all = o?.rows || [];
    if (filter === 'eligible') return all.filter((r) => r.eligible && r.certificate?.status !== 'active');
    if (filter === 'failing') return all.filter((r) => r.failing.length);
    if (filter === 'certified') return all.filter((r) => r.certificate);
    return all;
  }, [o, filter]);
  if (!o) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const pending = o.batches.find((b) => b.status === 'pending');

  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}

      <Panel
        title="Certification bar"
        action={
          canPropose && (
            <button
              disabled={!o.lab_over || !o.counts.ready_to_batch || !!pending}
              onClick={() => {
                const note = window.prompt(`Propose certificates for ${o.counts.ready_to_batch} students? The programme head signs them in Approvals. Note for them (optional):`, '');
                if (note !== null) void act(() => hqPost(`/programmes/${programmeId}/certification/batch`, { note }), 'Batch proposed. It now waits for the programme head in Approvals.');
              }}
              className="btn btn-primary px-4 text-sm focus-ring"
            >
              Propose batch ({o.counts.ready_to_batch})
            </button>
          )
        }
      >
        <p className="text-sm text-body">
          {o.counts.registered} students · {o.counts.eligible} meet all seven conditions · {o.counts.certified} certified.{' '}
          {o.lab_over ? 'The lab has ended, so attendance and hours are final.' : `Batches can be proposed after the last lab day (${fmtDate(o.lab_end)}).`}
          {pending && ' A batch is waiting to be signed.'}
        </p>
        <div className="flex flex-wrap gap-2 mt-3" role="tablist" aria-label="Filter students">
          {(['all', 'eligible', 'failing', 'certified'] as const).map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className={`px-3 py-1 rounded-full text-xs font-bold focus-ring ${filter === f ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}>
              {f === 'all' ? 'All' : f === 'eligible' ? 'Ready for a batch' : f === 'failing' ? 'Failing a condition' : 'Certified'}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto -mx-5 px-5 mt-3">
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                <th className="py-1.5 pr-3 font-bold">Student</th>
                <th className="py-1.5 pr-3 font-bold">Conditions</th>
                <th className="py-1.5 pr-3 font-bold">Average</th>
                <th className="py-1.5 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <React.Fragment key={r.enrol_id}>
                  <tr className="align-top cursor-pointer hover:bg-surface-hover" onClick={() => setOpen(open === r.enrol_id ? null : r.enrol_id)}>
                    <td className="py-2 pr-3">
                      <button className="text-left focus-ring rounded" aria-expanded={open === r.enrol_id}>
                        <span className="font-semibold text-heading">{r.roll_no}</span> {r.name}
                        <span className="block text-xs text-[--text-muted]">{r.track || 'no track'}</span>
                      </button>
                    </td>
                    <td className="py-2 pr-3">
                      <span className="flex gap-1">
                        {r.conditions.map((k) => (
                          <span key={k.n} title={`${k.n}. ${k.label}: ${k.detail}`} className="flex flex-col items-center gap-0.5">
                            <span className={`w-3 h-3 rounded-full ${dot(k.state)}`} />
                            <span className="text-[10px] text-[--text-muted]">{SHORT[k.n]}</span>
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className="py-2 pr-3 tabular-nums">{r.milestone_avg ?? '—'}</td>
                    <td className="py-2">
                      {r.certificate ? (
                        <span className="flex flex-wrap items-center gap-1">
                          <StatusPill status={r.certificate.status} /> {GRADE[r.certificate.grade]}
                          {r.certificate.layer_state === 'renewal_due' && <span className="text-xs text-amber-deep">renewal due</span>}
                          {r.certificate.layer_state === 'expired' && <span className="text-xs text-danger">agent layer expired</span>}
                          {r.certificate.deploy_check === 'due' && <span className="text-xs text-amber-deep">90-day check due</span>}
                          {r.certificate.deploy_check === 'missed' && <span className="text-xs text-danger">90-day check missed</span>}
                        </span>
                      ) : r.eligible ? (
                        <span className="text-success font-semibold">Ready · {GRADE[r.grade || 'pass']}</span>
                      ) : r.extension?.status === 'open' ? (
                        <span className="text-amber-deep">Extension to {fmtDate(r.extension.due_at)}</span>
                      ) : r.failing.length ? (
                        <span className="text-danger">Fails {r.failing.join(', ')}</span>
                      ) : (
                        <span className="text-[--text-muted]">In progress</span>
                      )}
                    </td>
                  </tr>
                  {open === r.enrol_id && (
                    <tr>
                      <td colSpan={4} className="pb-4">
                        <div className="rounded-xl border border-line p-3 space-y-3">
                          <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1">
                            {r.conditions.map((k) => (
                              <li key={k.n} className="flex gap-2">
                                <span className={`w-2.5 h-2.5 mt-1.5 rounded-full shrink-0 ${dot(k.state)}`} />
                                <span>
                                  {k.n}. {k.label} <span className="text-[--text-muted]">· {k.detail}</span>
                                </span>
                              </li>
                            ))}
                          </ul>
                          <p className="text-xs text-[--text-muted]">
                            Agents: {r.agents.map((a) => `${a.key} ${a.score ?? '—'}${a.passed ? ' passed' : ''}${a.source === 'mentor' ? ' (reviewed by hand)' : ''}`).join(' · ')}
                            {r.capstone && ` · Capstone: ${r.capstone.title} (${r.capstone.score})`}
                            {r.practical && ` · Practical: ${r.practical.score}`}
                          </p>

                          {canScore && r.certificate?.status !== 'active' && (
                            <div className="flex flex-wrap gap-2 items-end">
                              <select className={`${inputCls} w-auto`} value={ev.kind} onChange={(e) => setEv({ ...ev, kind: e.target.value })} aria-label="What to score">
                                <option value="practical">Week-8 practical</option>
                                <option value="capstone">Capstone</option>
                                <option value="agent">Agent reviewed by hand</option>
                              </select>
                              {ev.kind === 'agent' && (
                                <select className={`${inputCls} w-auto`} value={ev.key} onChange={(e) => setEv({ ...ev, key: e.target.value })} aria-label="Agent">
                                  <option value="">Agent</option>
                                  {r.agents.map((a) => (
                                    <option key={a.key} value={a.key}>
                                      {a.key} {a.title}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <input className={`${inputCls} w-24`} inputMode="numeric" placeholder="Score" value={ev.score} onChange={(e) => setEv({ ...ev, score: e.target.value.replace(/[^\d.]/g, '') })} aria-label="Score out of 100" />
                              {ev.kind === 'capstone' && (
                                <>
                                  <input className={`${inputCls} w-56`} placeholder="Capstone title" value={ev.title} onChange={(e) => setEv({ ...ev, title: e.target.value })} aria-label="Capstone title" />
                                  <input className={`${inputCls} w-64`} placeholder="https:// link" value={ev.url} onChange={(e) => setEv({ ...ev, url: e.target.value })} aria-label="Capstone link" />
                                </>
                              )}
                              <input className={`${inputCls} flex-1 min-w-[200px]`} placeholder="What you checked (required)" value={ev.note} onChange={(e) => setEv({ ...ev, note: e.target.value })} aria-label="Note" />
                              <button
                                onClick={() => act(() => hqPut(`/programmes/${programmeId}/certification/evidence`, { enrol_id: r.enrol_id, kind: ev.kind, key: ev.key, score: Number(ev.score), title: ev.title, url: ev.url, note: ev.note }), 'Score saved.')}
                                className="btn btn-ghost px-3 text-sm focus-ring"
                              >
                                Save score
                              </button>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-3 text-sm">
                            {canPropose && !r.certificate && !r.extension && !r.extension_blocker && (
                              <button
                                onClick={() => {
                                  const reason = window.prompt('Why does this student get a 30-day extension round?');
                                  if (reason) void act(() => hqPost(`/programmes/${programmeId}/certification/extension`, { enrol_id: r.enrol_id, reason }), 'Extension round opened for 30 days.');
                                }}
                                className="font-bold text-link focus-ring rounded"
                              >
                                Open extension round
                              </button>
                            )}
                            {!r.certificate && r.extension_blocker && !r.eligible && <span className="text-xs text-[--text-muted]">No extension: {r.extension_blocker}</span>}
                            {r.certificate && (
                              <a href={r.certificate.verification_url} target="_blank" rel="noopener noreferrer" className="font-bold text-link focus-ring rounded">
                                Verify page
                              </a>
                            )}
                            {canRevoke && r.certificate?.status === 'active' && !r.certificate.revoke_pending && (
                              <button
                                onClick={() => {
                                  const reason = window.prompt('Why must this certificate be revoked? This reason is shown on the public verify page.');
                                  if (reason) void act(() => hqPost(`/programmes/${programmeId}/certification/revoke`, { serial: r.certificate!.serial, reason }), 'Revoke requested. The programme head decides in Approvals.');
                                }}
                                className="font-bold text-danger focus-ring rounded"
                              >
                                Ask to revoke
                              </button>
                            )}
                            {r.certificate?.revoke_pending && <span className="text-xs text-amber-deep">Revoke waiting for approval</span>}
                            {canRenew && r.certificate?.status === 'active' && r.certificate.layer_state !== 'valid' && (
                              <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/certification/renew`, { serial: r.certificate!.serial }), 'Agent layer renewed for 12 months.')} className="font-bold text-link focus-ring rounded">
                                Renew agent layer
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[--text-muted] mt-2">
          The seven conditions: attendance 80%, 450 hours, milestone average 60, capstone 65, final viva 12/20, no confirmed integrity case, the week-8 practical and every agent of the track passed. Grey means still in progress.
        </p>
      </Panel>

      <Panel title="Batches">
        {o.batches.length === 0 ? (
          <Empty>No batch proposed yet.</Empty>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {o.batches.map((b) => (
              <li key={b.batch_id} className="py-2">
                <p className="flex flex-wrap items-center gap-2">
                  <StatusPill status={b.status} /> {b.count} certificates · proposed {fmtDateTime(b.created_at)}
                  {b.signed_at && ` · signed ${fmtDateTime(b.signed_at)}`}
                </p>
                <p className="text-xs text-[--text-muted]">
                  {Object.entries(b.preview?.by_track || {}).map(([t, n]) => `${t} ${n}`).join(' · ')} · distinction {b.preview?.by_grade?.distinction || 0}, merit {b.preview?.by_grade?.merit || 0}, pass {b.preview?.by_grade?.pass || 0}
                  {b.preview?.flags?.length ? ` · ${b.preview.flags.length} students flagged for a second look` : ''}
                </p>
                {b.preview?.college_outlier && <p className="text-xs text-amber-deep">{b.preview.college_outlier}</p>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
