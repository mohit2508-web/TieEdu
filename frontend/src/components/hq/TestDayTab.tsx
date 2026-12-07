'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Panel, Empty, ErrorNote, StatusPill, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import { Blueprint, hqGet, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Test-day control room (plan §4.6): start a slot after the room checklist,
 * watch every seat, give extra time, void an attempt for a re-sit, log
 * incidents. Refreshes every 15 seconds.
 */

interface Room {
  blueprint_id: string | null;
  room_checklist: string[];
  /** E8d-2: the test runs on TiEEdu Exam (null = here). */
  exam_portal: { enabled: boolean; weights: Record<string, number> } | null;
  exam_console: string | null;
  slots: Array<{ exam_sitting_id: string | null; exam_control_room: string | null; slot_id: string; starts_at: string; room: string; status: string; started_at: string | null; booked: number; started: number; in_progress: number; finished: number; with_strikes: number }>;
  students: Array<{ on_exam?: boolean; integrity?: string | null; roll_no: string; name: string; attempt_id: string | null; status: string; section: string | null; strikes: number; resit_required: boolean; last_seen_at: string | null; seconds_left: number | null }>;
  incidents: Array<{ incident_id: string; kind: string; note: string; by_email: string; at: string }>;
}

const mm = (s: number | null) => (s === null ? '—' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

export const TestDayTab: React.FC<{ programmeId: string }> = ({ programmeId }) => {
  const { can } = useHq();
  const [room, setRoom] = useState<Room | null>(null);
  const [slot, setSlot] = useState<string>('');
  const [checks, setChecks] = useState<string[]>([]);
  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [incident, setIncident] = useState({ kind: 'network', note: '' });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRoom(await hqGet<Room>(`/programmes/${programmeId}/test-day${slot ? `?slot=${slot}` : ''}`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [programmeId, slot]);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 15_000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    if (can('hq.results.manage'))
      hqGet<{ blueprints: Blueprint[] }>('/assessment/blueprints')
        .then((r) => setBlueprints(r.blueprints.filter((b) => b.status === 'published')))
        .catch(() => undefined);
  }, [can]);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!room) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const current = room.slots.find((x) => x.slot_id === slot);
  const onExam = !!room.exam_portal;

  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      <Panel title="Where the test runs">
        {onExam ? (
          <p className="text-sm text-body">
            On <strong>TiEEdu Exam</strong>: L4 in the college lab with Safe Exam Browser, door check-in, timed sections, integrity review. Results, track placement and release stay here. Weights{' '}
            {Object.entries(room.exam_portal!.weights).map(([k, v]) => `${k} ${v}`).join(' · ')}.
          </p>
        ) : (
          <p className="text-sm text-body">Here, in the HQ test runner (browser secure mode).</p>
        )}
        {can('hq.results.manage') && (
          <button
            onClick={() => {
              const msg = onExam ? 'Run the entry test here instead of TiEEdu Exam?' : 'Run the entry test on TiEEdu Exam? Each slot then needs its exam id from TiEEdu Exam.';
              if (window.confirm(msg)) void act(() => hqPut(`/programmes/${programmeId}/exam-portal`, { enabled: !onExam }));
            }}
            className="btn btn-ghost px-4 text-sm mt-2 focus-ring"
          >
            {onExam ? 'Run it here instead' : 'Run it on TiEEdu Exam'}
          </button>
        )}
      </Panel>
      {!onExam && (
      <Panel title="Test paper">
        {room.blueprint_id ? (
          <p className="text-sm text-body">A published blueprint is set. Every student gets their own random paper from it.</p>
        ) : (
          <p className="text-sm text-danger">No blueprint set yet. Slots cannot start until the assessment lead sets one.</p>
        )}
        {can('hq.results.manage') && (
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <select
              className={`${inputCls} max-w-sm`}
              defaultValue={room.blueprint_id || ''}
              onChange={(e) => e.target.value && act(() => hqPut(`/programmes/${programmeId}/blueprint`, { blueprint_id: e.target.value }))}
              aria-label="Blueprint"
            >
              <option value="">Choose a published blueprint</option>
              {blueprints.map((b) => (
                <option key={b.blueprint_id} value={b.blueprint_id}>
                  {b.name} ({b.purpose})
                </option>
              ))}
            </select>
          </div>
        )}
      </Panel>
      )}

      <Panel title="Slots">
        {room.slots.length === 0 ? (
          <Empty>No slots.</Empty>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-sm min-w-[720px] tabular-nums">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                  <th className="py-2 pr-3 font-bold">Slot</th>
                  <th className="py-2 pr-3 font-bold text-right">Booked</th>
                  <th className="py-2 pr-3 font-bold text-right">Started</th>
                  <th className="py-2 pr-3 font-bold text-right">Writing</th>
                  <th className="py-2 pr-3 font-bold text-right">Done</th>
                  <th className="py-2 pr-3 font-bold text-right">Warnings</th>
                  <th className="py-2 font-bold">Status</th>
                  {onExam && <th className="py-2 pl-3 font-bold">TiEEdu Exam</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {room.slots.map((x) => (
                  <tr key={x.slot_id} className={x.slot_id === slot ? 'bg-signal-soft' : ''}>
                    <td className="py-2 pr-3">
                      <button onClick={() => setSlot(x.slot_id)} className="text-link font-semibold focus-ring rounded text-left">
                        {fmtDateTime(x.starts_at)} · {x.room}
                      </button>
                    </td>
                    <td className="py-2 pr-3 text-right">{x.booked}</td>
                    <td className="py-2 pr-3 text-right">{x.started}</td>
                    <td className="py-2 pr-3 text-right">{x.in_progress}</td>
                    <td className="py-2 pr-3 text-right">{x.finished}</td>
                    <td className={`py-2 pr-3 text-right ${x.with_strikes ? 'text-danger font-semibold' : ''}`}>{x.with_strikes}</td>
                    <td className="py-2">{x.started_at ? <StatusPill status="in_progress" /> : <StatusPill status={x.status} />}</td>
                    {onExam && (
                      <td className="py-2 pl-3 whitespace-nowrap">
                        {x.exam_control_room ? (
                          <a href={x.exam_control_room} target="_blank" rel="noreferrer" className="text-link font-semibold text-xs mr-3">
                            Control room
                          </a>
                        ) : (
                          <span className="text-xs text-danger mr-3">No exam yet</span>
                        )}
                        {can('hq.programme.manage') && (
                          <button
                            onClick={() => {
                              const id = window.prompt('Exam id from TiEEdu Exam for this slot (L4 + Safe Exam Browser):', x.exam_sitting_id || '');
                              if (id !== null) void act(() => hqPut(`/programmes/${programmeId}/test-day/slots/${x.slot_id}/exam-sitting`, { sitting_id: id.trim() }));
                            }}
                            className="text-xs font-bold text-link focus-ring rounded"
                          >
                            {x.exam_sitting_id ? 'Change' : 'Set exam'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {current && !current.started_at && !onExam && can('hq.programme.manage') && (
        <Panel title={`Start ${current.room} at ${fmtDateTime(current.starts_at)}`}>
          <p className="text-sm text-[--text-muted] mb-2">Confirm each point in the room before students can begin. Entry closes 30 minutes after you start.</p>
          <ul className="space-y-1.5">
            {room.room_checklist.map((c) => (
              <li key={c}>
                <label className="flex items-center gap-2 text-sm text-heading">
                  <input type="checkbox" checked={checks.includes(c)} onChange={(e) => setChecks((xs) => (e.target.checked ? [...xs, c] : xs.filter((x) => x !== c)))} />
                  {c}
                </label>
              </li>
            ))}
          </ul>
          <button
            disabled={checks.length !== room.room_checklist.length}
            onClick={() => act(() => hqPost(`/programmes/${programmeId}/test-day/slots/${current.slot_id}/start`, { confirmed: checks }))}
            className="btn btn-primary px-5 text-sm mt-3 focus-ring"
          >
            Start the slot
          </button>
        </Panel>
      )}

      {current && (
        <Panel title={`Seats · ${current.room}`}>
          {room.students.length === 0 ? (
            <Empty>No bookings in this slot.</Empty>
          ) : (
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-sm min-w-[760px] tabular-nums">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                    <th className="py-2 pr-3 font-bold">Roll no</th>
                    <th className="py-2 pr-3 font-bold">Name</th>
                    <th className="py-2 pr-3 font-bold">Status</th>
                    <th className="py-2 pr-3 font-bold">Section</th>
                    <th className="py-2 pr-3 font-bold text-right">Time left</th>
                    <th className="py-2 pr-3 font-bold text-right">Warnings</th>
                    <th className="py-2 pr-3 font-bold">Last seen</th>
                    <th className="py-2 font-bold sr-only">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {room.students.map((x) => (
                    <tr key={x.roll_no}>
                      <td className="py-2 pr-3 font-mono text-xs">{x.roll_no}</td>
                      <td className="py-2 pr-3">{x.name}</td>
                      <td className="py-2 pr-3">
                        <StatusPill status={x.resit_required ? 'returned' : x.status === 'not_started' ? 'not_started' : x.status === 'in_progress' ? 'in_progress' : 'done'} />
                        {x.resit_required && <span className="text-xs text-danger ml-1">re-sit</span>}
                        {x.on_exam && <span className="text-xs text-[--text-muted] ml-1">{x.integrity ? `integrity: ${x.integrity}` : x.status === 'in_progress' ? '' : 'integrity review open'}</span>}
                      </td>
                      <td className="py-2 pr-3">{x.section || '—'}</td>
                      <td className="py-2 pr-3 text-right">{mm(x.seconds_left)}</td>
                      <td className={`py-2 pr-3 text-right ${x.strikes ? 'text-danger font-semibold' : ''}`}>{x.strikes}</td>
                      <td className="py-2 pr-3 text-xs">{x.last_seen_at ? fmtDateTime(x.last_seen_at) : '—'}</td>
                      <td className="py-2 text-right whitespace-nowrap">
                        {x.attempt_id && x.status === 'in_progress' && !x.on_exam && can('hq.programme.manage') && (
                          <button
                            onClick={() => {
                              const m = window.prompt(`Extra minutes for ${x.name} (1 to 30)`);
                              const reason = m ? window.prompt('Why? (power cut, accommodation, device change)') : null;
                              if (m && reason) void act(() => hqPost(`/programmes/${programmeId}/test-day/attempts/${x.attempt_id}/extra-time`, { minutes: Number(m), reason }));
                            }}
                            className="text-xs font-bold text-link mr-3 focus-ring rounded"
                          >
                            Extra time
                          </button>
                        )}
                        {x.attempt_id && can('hq.programme.manage') && (
                          <button
                            onClick={() => {
                              const reason = window.prompt(`Void ${x.name}'s attempt so they can re-sit? Their answers are kept for the record. Reason:`);
                              if (reason?.trim()) void act(() => hqPost(`/programmes/${programmeId}/test-day/attempts/${x.attempt_id}/void`, { reason }));
                            }}
                            className="text-xs font-bold text-danger focus-ring rounded"
                          >
                            Void
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      <Panel title="Incident log">
        {can('hq.programme.manage') && (
          <div className="flex flex-wrap gap-2 mb-3">
            <select className={`${inputCls} w-40`} value={incident.kind} onChange={(e) => setIncident({ ...incident, kind: e.target.value })} aria-label="Kind">
              <option value="network">Network</option>
              <option value="power">Power</option>
              <option value="device">Device</option>
              <option value="unwell">Student unwell</option>
              <option value="other">Other</option>
            </select>
            <textarea className={`${textareaCls} flex-1 min-w-[240px]`} rows={1} value={incident.note} onChange={(e) => setIncident({ ...incident, note: e.target.value })} placeholder="What happened, where, what was done" />
            <button
              onClick={() => act(async () => {
                await hqPost(`/programmes/${programmeId}/test-day/incidents`, { ...incident, slot_id: slot || undefined });
                setIncident({ kind: 'network', note: '' });
              })}
              className="btn btn-ghost px-4 text-sm focus-ring"
            >
              Log
            </button>
          </div>
        )}
        {room.incidents.length === 0 ? (
          <Empty>No incidents.</Empty>
        ) : (
          <ul className="divide-y divide-line max-h-72 overflow-auto">
            {room.incidents.map((i) => (
              <li key={i.incident_id} className="py-2 text-sm">
                <span className="font-semibold text-heading">{i.kind}</span> · {i.note} <span className="text-xs text-[--text-muted]">· {i.by_email} · {fmtDateTime(i.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
