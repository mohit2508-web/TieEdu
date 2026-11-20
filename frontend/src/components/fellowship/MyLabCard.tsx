'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Clock, Users } from 'lucide-react';
import { MyLab, myLab, requestAbsence, writeLog } from '@/lib/fellowshipApi';

/**
 * The student's daily-lab view on their programme page (plan §4.5, §5):
 * track, pod and mentor, today's check-in, the daily log, hours and
 * attendance against the certification bar, absence requests and track moves.
 */

const TRACK: Record<string, string> = { fde: 'FDE Track', development: 'Development Track', standard: 'Standard Track' };
const KINDS: Array<[string, string]> = [
  ['interview', 'Job interview'],
  ['university_exam', 'University exam'],
  ['medical', 'Medical'],
  ['college_duty', 'College duty'],
  ['family_emergency', 'Family emergency'],
];
const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso)) : '—');
const input = 'w-full h-11 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-base text-heading focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10';

const Bar: React.FC<{ label: string; value: number; target: number; unit: string }> = ({ label, value, target, unit }) => (
  <div>
    <div className="flex justify-between text-sm">
      <span className="text-body">{label}</span>
      <span className="font-semibold tabular-nums">
        {value}
        {unit} of {target}
        {unit}
      </span>
    </div>
    <div className="h-2 rounded-full bg-surface-hover overflow-hidden mt-1" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={target} aria-label={label}>
      <div className={`h-full ${value >= target ? 'bg-success' : 'bg-signal'}`} style={{ width: `${Math.min(100, (100 * value) / target)}%` }} />
    </div>
  </div>
);

export const MyLabCard: React.FC<{ slug: string }> = ({ slug }) => {
  const [lab, setLab] = useState<MyLab | null>(null);
  const [log, setLog] = useState('');
  const [abs, setAbs] = useState({ from: '', to: '', kind: 'interview', detail: '', evidence: '' });
  const [showAbs, setShowAbs] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const l = await myLab(slug);
      setLab(l);
      setLog(l.today_log || '');
    } catch (e: any) {
      setError(e.message);
    }
  }, [slug]);
  useEffect(() => {
    void load();
  }, [load]);

  if (!lab) return error ? <p className="text-sm text-danger">{error}</p> : null;

  const saveLog = async () => {
    setError(null);
    setMsg(null);
    try {
      await writeLog(slug, log);
      setMsg('Log saved. Today counts in full.');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const sendAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await requestAbsence(slug, { ...abs, evidence: abs.evidence || undefined });
      setMsg('Absence request sent to your mentor.');
      setShowAbs(false);
      setAbs({ from: '', to: '', kind: 'interview', detail: '', evidence: '' });
      await load();
    } catch (er: any) {
      setError(er.message);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[--text-muted]">Your lab</p>
          <h2 className="font-display text-2xl font-bold text-heading">{lab.track ? TRACK[lab.track] : 'Track pending'}</h2>
        </div>
        {lab.pod && (
          <p className="text-sm text-body flex items-center gap-1.5">
            <Users className="w-4 h-4" /> Pod {lab.pod.name}
            {lab.pod.mentor_email ? ` · mentor ${lab.pod.mentor_email}` : ''}
            {lab.pod.ta_email ? ` · TA ${lab.pod.ta_email}` : ''}
          </p>
        )}
      </div>

      {lab.stage === 'lab' && (
        <div className="rounded-xl border border-line bg-app-warm p-4">
          <p className="text-sm font-semibold text-heading flex items-center gap-2">
            <Clock className="w-4 h-4" /> Today: in {time(lab.today?.in_at ?? null)} · out {time(lab.today?.out_at ?? null)}
          </p>
          <p className="text-xs text-[--text-muted] mt-1">Scan the code on the lab screen when you arrive and when you leave. A day with no log counts half.</p>
          {lab.today?.in_at && (
            <div className="mt-3 space-y-2">
              <label className="block text-sm font-semibold text-heading">
                Daily log: what you worked on, what got stuck, what is next
                <textarea className={`${input} h-auto py-2 mt-1`} rows={3} value={log} onChange={(e) => setLog(e.target.value)} maxLength={3000} />
              </label>
              <button onClick={saveLog} className="btn btn-primary px-4 text-sm focus-ring">
                {lab.today.logged ? 'Update log' : 'Save log'}
              </button>
            </div>
          )}
        </div>
      )}

      {lab.bar && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-heading">Towards your certificate</p>
          <Bar label="Practice hours" value={lab.bar.hours} target={lab.bar.hours_needed} unit=" h" />
          <Bar label="Attendance" value={lab.bar.attendance_pct} target={lab.bar.attendance_needed} unit="%" />
          {lab.milestones && lab.milestones.released > 0 && lab.milestones.average !== null && (
            <Bar label={`Milestone average (${lab.milestones.released} released)`} value={lab.milestones.average} target={lab.milestones.needed} unit="" />
          )}
          {!lab.bar.hours_reachable && <p className="text-sm font-semibold text-danger">At the current pace you cannot reach {lab.bar.hours_needed} hours. Talk to your mentor about catch-up labs.</p>}
          <p className="text-xs text-[--text-muted]">The capstone, the technical exam and the agents also count; they appear here as you complete them.</p>
        </div>
      )}

      <div>
        <button onClick={() => setShowAbs((v) => !v)} className="text-sm font-bold text-link focus-ring rounded flex items-center gap-1.5">
          <CalendarCheck className="w-4 h-4" /> {showAbs ? 'Close' : 'Request an approved absence'}
        </button>
        {showAbs && (
          <form onSubmit={sendAbsence} className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            <label className="text-sm font-semibold text-heading">
              From
              <input className={`${input} mt-1`} type="date" value={abs.from} onChange={(e) => setAbs({ ...abs, from: e.target.value })} required />
            </label>
            <label className="text-sm font-semibold text-heading">
              To
              <input className={`${input} mt-1`} type="date" value={abs.to} onChange={(e) => setAbs({ ...abs, to: e.target.value })} required />
            </label>
            <label className="text-sm font-semibold text-heading">
              Reason
              <select className={`${input} mt-1`} value={abs.kind} onChange={(e) => setAbs({ ...abs, kind: e.target.value })}>
                {KINDS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold text-heading">
              Evidence link (optional)
              <input className={`${input} mt-1`} value={abs.evidence} onChange={(e) => setAbs({ ...abs, evidence: e.target.value })} placeholder="https://…" />
            </label>
            <label className="sm:col-span-2 text-sm font-semibold text-heading">
              Details (company and round, exam name…)
              <input className={`${input} mt-1`} value={abs.detail} onChange={(e) => setAbs({ ...abs, detail: e.target.value })} required maxLength={1000} />
            </label>
            <p className="sm:col-span-2 text-xs text-[--text-muted]">Approved absences never count against your attendance. Up to 10 days per request.</p>
            <button type="submit" className="btn btn-primary px-4 text-sm w-fit focus-ring">
              Send request
            </button>
          </form>
        )}
        {lab.absences.length > 0 && (
          <ul className="mt-3 text-sm space-y-1">
            {lab.absences.map((a) => (
              <li key={a.absence_id} className="text-body">
                {a.from} to {a.to} · {a.kind.replace('_', ' ')} · <span className={a.status === 'approved' ? 'text-success font-semibold' : a.status === 'rejected' ? 'text-danger font-semibold' : ''}>{a.status}</span>
                {a.note ? ` · ${a.note}` : ''}
              </li>
            ))}
          </ul>
        )}
      </div>

      {lab.moves.length > 0 && (
        <div>
          <p className="text-sm font-semibold text-heading">Track changes</p>
          <ul className="text-sm text-body mt-1 space-y-0.5">
            {lab.moves.map((m, i) => (
              <li key={i}>
                {TRACK[m.from]} → {TRACK[m.to]}: {m.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
    </section>
  );
};
