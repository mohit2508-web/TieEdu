'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Panel, Empty, ErrorNote, StatusPill, inputCls } from '@/components/hq/HqShell';
import { hqGet, hqPatch, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * The daily lab (plan §4.5, §8): today, pods with each student's attendance
 * and hours against the bar, students at risk, absences to decide, track
 * moves, lab settings and the check-in screen. Mentors and TAs see only
 * their own pods (server-enforced).
 */

interface Student {
  enrol_id: string;
  roll_no: string;
  name: string;
  track: string | null;
  pod_id: string | null;
  attendance_pct: number;
  absent_streak: number;
  hours: number;
  today: { in_at: string | null; out_at: string | null; logged: boolean };
  bar: { on_track: boolean; hours_reachable: boolean };
}
interface Overview {
  stage: string;
  lab: { start: string | null; end: string | null; days_so_far: number; holidays: string[]; ip_prefixes: string[] };
  today: { date: string; lab_day: boolean; present: number; checked_out: number; students: number };
  averages: { attendance: number | null; hours: number | null };
  bar: { attendance_pct: number; hours: number };
  pods: Array<{ pod_id: string; track: string; name: string; mentor_email: string | null; ta_email: string | null; members: Student[] }>;
  unpodded: Student[];
  at_risk: Student[];
  absences: Array<{ absence_id: string; roll_no: string; name: string; from: string; to: string; kind: string; detail: string; evidence: string | null; status: string; decided_note: string | null }>;
  remaps: Array<{ remap_id: string; enrol_id: string; roll_no: string; name: string; from: string; to: string; trigger: string; reason: string; status: string; decided_note: string | null }>;
}

const t = (iso: string | null) => (iso ? new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso)) : '—');
const TRACK_DOWN: Record<string, string> = { fde: 'development', development: 'standard' };
const TRACK_UP: Record<string, string> = { standard: 'development', development: 'fde' };

export const DeliveryTab: React.FC<{ programmeId: string }> = ({ programmeId }) => {
  const { can } = useHq();
  const [o, setO] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [holidays, setHolidays] = useState('');
  const [prefixes, setPrefixes] = useState('');
  const manage = can('hq.delivery.manage');

  const load = useCallback(async () => {
    try {
      const x = await hqGet<Overview>(`/programmes/${programmeId}/delivery`);
      setO(x);
      setHolidays(x.lab.holidays.join(', '));
      setPrefixes(x.lab.ip_prefixes.join(', '));
    } catch (e: any) {
      setError(e.message);
    }
  }, [programmeId]);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setError(null);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg(ok);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!o) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;

  const row = (s: Student) => (
    <tr key={s.enrol_id}>
      <td className="py-1.5 pr-3 font-mono text-xs">{s.roll_no}</td>
      <td className="py-1.5 pr-3">{s.name}</td>
      <td className="py-1.5 pr-3 text-xs">
        {t(s.today.in_at)} / {t(s.today.out_at)}
        {s.today.logged ? ' · log' : ''}
      </td>
      <td className={`py-1.5 pr-3 text-right ${s.attendance_pct < o.bar.attendance_pct ? 'text-danger font-semibold' : ''}`}>{s.attendance_pct}%</td>
      <td className={`py-1.5 pr-3 text-right ${!s.bar.hours_reachable ? 'text-danger font-semibold' : ''}`}>{s.hours}</td>
      <td className={`py-1.5 pr-3 text-right ${s.absent_streak >= 2 ? 'text-danger font-semibold' : ''}`}>{s.absent_streak || ''}</td>
      <td className="py-1.5 text-right whitespace-nowrap">
        {can('hq.remap.propose') && s.track && TRACK_DOWN[s.track] && (
          <button
            onClick={() => {
              const trigger = window.confirm('Is this because attendance dropped below 60% over the last two weeks?\nOK = low attendance, Cancel = the student asked to move down.') ? 'low_attendance' : 'student_request';
              const reason = window.prompt(`Move ${s.name} to the ${TRACK_DOWN[s.track!]} track: what was discussed with the student?`);
              if (reason?.trim()) void act(() => hqPost(`/programmes/${programmeId}/delivery/remaps`, { enrol_id: s.enrol_id, to: TRACK_DOWN[s.track!], trigger, reason }), 'Track move proposed; a track lead decides.');
            }}
            className="text-xs font-bold text-link focus-ring rounded"
          >
            Move down
          </button>
        )}
        {can('hq.remap.propose') && s.track && TRACK_UP[s.track] && (
          <button
            onClick={() => {
              const t = window.prompt(`Upgrade test score for ${s.name} (60 or more needed; the last two milestones must be 85 or more)`);
              const reason = t ? window.prompt(`Move ${s.name} up to the ${TRACK_UP[s.track!]} track: what was discussed with the student?`) : null;
              if (t && reason?.trim()) void act(() => hqPost(`/programmes/${programmeId}/delivery/remaps`, { enrol_id: s.enrol_id, to: TRACK_UP[s.track!], trigger: 'milestones', reason, upgrade_test: Number(t) }), 'Up-move proposed; a track lead decides.');
            }}
            className="text-xs font-bold text-link ml-3 focus-ring rounded"
          >
            Move up
          </button>
        )}
      </td>
    </tr>
  );
  const table = (list: Student[]) => (
    <div className="overflow-x-auto -mx-5 px-5">
      <table className="w-full text-sm min-w-[680px] tabular-nums">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
            <th className="py-1.5 pr-3 font-bold">Roll no</th>
            <th className="py-1.5 pr-3 font-bold">Name</th>
            <th className="py-1.5 pr-3 font-bold">Today in / out</th>
            <th className="py-1.5 pr-3 font-bold text-right">Attendance</th>
            <th className="py-1.5 pr-3 font-bold text-right">Hours</th>
            <th className="py-1.5 pr-3 font-bold text-right">Days absent</th>
            <th className="py-1.5 font-bold sr-only">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{list.map(row)}</tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['In the lab today', o.today.lab_day ? `${o.today.present} / ${o.today.students}` : 'No lab'],
          ['Average attendance', o.averages.attendance === null ? '—' : `${o.averages.attendance}%`],
          ['Average hours', o.averages.hours ?? '—'],
          ['At risk', o.at_risk.length],
        ].map(([k, v]) => (
          <div key={k as string} className="rounded-2xl border border-line bg-[var(--bg-surface)] px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">{k}</p>
            <p className="font-display text-2xl font-bold text-heading tabular-nums">{v as React.ReactNode}</p>
          </div>
        ))}
      </div>

      {manage && (
        <Panel title="Check-in screen and pods">
          <div className="flex flex-wrap gap-2">
            <Link href={`/hq/colleges/${programmeId}/checkin-screen`} className="btn btn-primary px-4 text-sm focus-ring">
              Open the check-in screen
            </Link>
            <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/delivery/pods`), 'Pods formed.')} className="btn btn-ghost px-4 text-sm focus-ring">
              Form pods for students without one
            </button>
          </div>
          <p className="text-xs text-[--text-muted] mt-2">Pods of 10 within each track, balanced by entry score. The check-in screen shows a code that changes every minute; put it on the lab projector.</p>
        </Panel>
      )}

      {o.at_risk.length > 0 && <Panel title={`At risk (${o.at_risk.length})`}>{table(o.at_risk)}</Panel>}

      {o.pods.length === 0 && o.unpodded.length === 0 ? (
        <Panel>
          <Empty>{manage ? 'No pods yet. Pods are formed after test results are released.' : 'No pods are assigned to you yet.'}</Empty>
        </Panel>
      ) : (
        o.pods.map((p) => (
          <Panel
            key={p.pod_id}
            title={`${p.name} · ${p.members.length} students`}
            action={
              manage ? (
                <button
                  onClick={() => {
                    const m = window.prompt(`Mentor email for ${p.name} (blank to remove)`, p.mentor_email || '');
                    if (m === null) return;
                    const ta = window.prompt(`TA email for ${p.name} (blank to remove)`, p.ta_email || '');
                    if (ta === null) return;
                    void act(() => hqPatch(`/programmes/${programmeId}/delivery/pods/${p.pod_id}`, { mentor_email: m.trim(), ta_email: ta.trim() }), 'Pod staff updated.');
                  }}
                  className="text-sm font-bold text-link focus-ring rounded"
                >
                  Mentor {p.mentor_email || 'not set'} · TA {p.ta_email || 'not set'}
                </button>
              ) : (
                <span className="text-xs text-[--text-muted]">
                  Mentor {p.mentor_email || '—'} · TA {p.ta_email || '—'}
                </span>
              )
            }
          >
            {table(p.members)}
          </Panel>
        ))
      )}

      {manage && o.unpodded.length > 0 && (
        <Panel title={`Without a pod (${o.unpodded.length})`}>
          <ul className="divide-y divide-line">
            {o.unpodded.map((s) => (
              <li key={s.enrol_id} className="py-2 flex flex-wrap items-center gap-3 text-sm">
                <span className="font-mono text-xs">{s.roll_no}</span> {s.name} · {s.track}
                <select
                  className={`${inputCls} w-40 ml-auto`}
                  defaultValue=""
                  onChange={(e) => e.target.value && act(() => hqPost(`/programmes/${programmeId}/delivery/move`, { enrol_id: s.enrol_id, pod_id: e.target.value, reason: 'Placed after a track move' }), 'Placed.')}
                  aria-label={`Pod for ${s.name}`}
                >
                  <option value="">Place in pod…</option>
                  {o.pods
                    .filter((p) => p.track === s.track)
                    .map((p) => (
                      <option key={p.pod_id} value={p.pod_id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Absence requests">
        {o.absences.length === 0 ? (
          <Empty>None.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {o.absences.map((a) => (
              <li key={a.absence_id} className="py-2 flex flex-wrap items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-heading">
                    {a.roll_no} {a.name} · {a.from} to {a.to} · {a.kind.replace('_', ' ')}
                  </p>
                  <p className="text-body">
                    {a.detail}
                    {a.evidence && (
                      <>
                        {' · '}
                        <a href={a.evidence} target="_blank" rel="noreferrer noopener" className="text-link underline">
                          evidence
                        </a>
                      </>
                    )}
                    {a.decided_note ? ` · ${a.decided_note}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={a.status} />
                  {a.status === 'pending' && can('hq.absence.approve') && (
                    <>
                      <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/delivery/absences/${a.absence_id}/decide`, { decision: 'approve' }))} className="text-sm font-bold text-link focus-ring rounded">
                        Approve
                      </button>
                      <button
                        onClick={() => {
                          const note = window.prompt('Why is this not approved? The student sees this.');
                          if (note?.trim()) void act(() => hqPost(`/programmes/${programmeId}/delivery/absences/${a.absence_id}/decide`, { decision: 'reject', note }));
                        }}
                        className="text-sm font-bold text-danger focus-ring rounded"
                      >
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

      <Panel title="Track moves">
        {o.remaps.length === 0 ? (
          <Empty>None.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {o.remaps.map((r) => (
              <li key={r.remap_id} className="py-2 flex flex-wrap items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-heading">
                    {r.roll_no} {r.name}: {r.from} → {r.to}
                  </p>
                  <p className="text-body">
                    {r.trigger === 'low_attendance' ? 'Low attendance' : 'Student asked'} · {r.reason}
                    {r.decided_note ? ` · ${r.decided_note}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={r.status === 'proposed' ? 'pending' : r.status} />
                  {r.status === 'proposed' && can('hq.remap.approve') && (
                    <>
                      <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/delivery/remaps/${r.remap_id}/decide`, { decision: 'approve' }), 'Move approved.')} className="text-sm font-bold text-link focus-ring rounded">
                        Approve
                      </button>
                      <button
                        onClick={() => {
                          const note = window.prompt('Why not?');
                          if (note?.trim()) void act(() => hqPost(`/programmes/${programmeId}/delivery/remaps/${r.remap_id}/decide`, { decision: 'reject', note }));
                        }}
                        className="text-sm font-bold text-danger focus-ring rounded"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-[--text-muted] mt-2">Moves go one track at a time: down when the student asks or attendance falls below 60% over two weeks. Moving up needs the last two milestones at 85 or more and an upgrade test at 60 or more.</p>
      </Panel>

      {manage && (
        <Panel title="Lab settings">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-sm font-semibold text-heading">
              Holidays (YYYY-MM-DD, comma separated)
              <input className={`${inputCls} mt-1`} value={holidays} onChange={(e) => setHolidays(e.target.value)} />
            </label>
            <label className="text-sm font-semibold text-heading">
              Lab network address starts (blank = any network)
              <input className={`${inputCls} mt-1`} value={prefixes} onChange={(e) => setPrefixes(e.target.value)} placeholder="10.20., 172.16.5." />
            </label>
          </div>
          <button
            onClick={() => {
              const reason = window.prompt('Why are the lab settings changing?');
              if (reason?.trim())
                void act(
                  () =>
                    hqPut(`/programmes/${programmeId}/delivery/settings`, {
                      holidays: holidays.split(',').map((x) => x.trim()).filter(Boolean),
                      ip_prefixes: prefixes.split(',').map((x) => x.trim()).filter(Boolean),
                      reason,
                    }),
                  'Saved.'
                );
            }}
            className="btn btn-ghost px-4 text-sm mt-3 focus-ring"
          >
            Save lab settings
          </button>
          <p className="text-xs text-[--text-muted] mt-2">
            Lab days are Monday to Saturday from {o.lab.start || '—'} to {o.lab.end || '—'}, minus holidays ({o.lab.days_so_far} so far). With a lab network set, students can only check in from it.
          </p>
        </Panel>
      )}
    </div>
  );
};
