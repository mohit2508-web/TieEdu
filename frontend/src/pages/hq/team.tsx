import React, { useCallback, useEffect, useState } from 'react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDate, inputCls } from '@/components/hq/HqShell';
import { hqGet, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Team (plan §4.13): mentor and TA load (flagged over 110%), the hiring
 * pipeline (applied → screened → trial lesson → hired) and training records.
 * Access grants stay on People and access.
 */

const TeamBody: React.FC = () => {
  const { can } = useHq();
  const write = can('hq.team.write');
  const [tab, setTab] = useState<'load' | 'hiring' | 'training'>('load');
  const [load, setLoad] = useState<any | null>(null);
  const [cands, setCands] = useState<any | null>(null);
  const [training, setTraining] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [nc, setNc] = useState({ name: '', email: '', phone: '', role: 'mentor', track: '', city: '', source: '' });
  const [tr, setTr] = useState({ kind: 'calibration', title: '', held_on: new Date().toISOString().slice(0, 10), emails: '', evidence: '' });
  const reload = useCallback(async () => {
    try {
      const [l, c, t] = await Promise.all([hqGet('/team/load'), hqGet('/team/candidates'), hqGet('/team/training')]);
      setLoad(l);
      setCands(c);
      setTraining(t);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
      await reload();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const move = (c: any, stage: string) => {
    if (stage === 'rejected' || stage === 'withdrawn') {
      const reason = window.prompt('Reason');
      if (reason) void run(() => hqPost(`/team/candidates/${c.candidate_id}/stage`, { stage, reason }), 'Updated.');
      return;
    }
    if (stage === 'hired' && c.trial_score === null) {
      const score = window.prompt('Trial lesson score (out of 100)');
      if (score) void run(() => hqPost(`/team/candidates/${c.candidate_id}/stage`, { stage, trial_score: Number(score) }), 'Hired. The programme head has the access task.');
      return;
    }
    void run(() => hqPost(`/team/candidates/${c.candidate_id}/stage`, { stage }), 'Moved.');
  };
  const NEXT: Record<string, string> = { applied: 'screened', screened: 'trial', trial: 'hired' };
  const LABEL: Record<string, string> = { applied: 'Applied', screened: 'Screened', trial: 'Trial lesson', hired: 'Hired', rejected: 'Rejected', withdrawn: 'Withdrawn' };

  return (
    <>
      <PageTitle title="Team" lead="Mentor and TA load, hiring and training. Grants are given on People and access." />
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success mb-3">{msg}</p>}
      <div className="flex gap-2 mb-4" role="tablist" aria-label="Team sections">
        {(['load', 'hiring', 'training'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-full text-sm font-bold focus-ring ${tab === k ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}>
            {k === 'load' ? 'Load' : k === 'hiring' ? 'Hiring' : 'Training'}
          </button>
        ))}
      </div>

      {tab === 'load' && (
        <Panel title="Load across colleges">
          {!load ? (
            <Empty>Loading…</Empty>
          ) : load.people.length === 0 ? (
            <Empty>No mentors or TAs are assigned to pods yet.</Empty>
          ) : (
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-sm min-w-[760px]">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                    <th className="py-1.5 pr-3 font-bold">Person</th>
                    <th className="py-1.5 pr-3 font-bold">Pods</th>
                    <th className="py-1.5 pr-3 font-bold">Students</th>
                    <th className="py-1.5 pr-3 font-bold">To grade · vivas · second marks</th>
                    <th className="py-1.5 pr-3 font-bold">Load</th>
                    <th className="py-1.5 font-bold">Training</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {load.people.map((x: any) => (
                    <tr key={x.user_id} className="align-top">
                      <td className="py-2 pr-3">
                        <span className="font-semibold text-heading">{x.email}</span>
                        <span className="block text-xs text-[--text-muted]">{x.roles.join(', ')}</span>
                      </td>
                      <td className="py-2 pr-3 text-xs">{x.pods.map((p: any) => `${p.college} ${p.pod}`).join(', ')}</td>
                      <td className="py-2 pr-3 tabular-nums">{x.students}</td>
                      <td className="py-2 pr-3 tabular-nums">
                        {x.open_reviews} · {x.vivas} · {x.second_marks}
                      </td>
                      <td className={`py-2 pr-3 font-bold tabular-nums ${x.overloaded ? 'text-danger' : ''}`}>
                        {x.load_pct}%{x.overloaded && ' (over)'}
                      </td>
                      <td className="py-2 text-xs">
                        onboarding {fmtDate(x.onboarding_on)} · credential {fmtDate(x.credential_on)} · calibration {fmtDate(x.last_calibration_on)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-[--text-muted] mt-2">100% is 20 students and 25 open reviews for a mentor. Over 110% is flagged: move a pod or add a second marker.</p>
        </Panel>
      )}

      {tab === 'hiring' && cands && (
        <Panel title="Hiring">
          {write && (
            <div className="grid sm:grid-cols-3 lg:grid-cols-7 gap-2 text-sm mb-3">
              <input className={inputCls} placeholder="Name" value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} aria-label="Name" />
              <input className={inputCls} placeholder="Email" value={nc.email} onChange={(e) => setNc({ ...nc, email: e.target.value })} aria-label="Email" />
              <input className={inputCls} placeholder="Phone" value={nc.phone} onChange={(e) => setNc({ ...nc, phone: e.target.value })} aria-label="Phone" />
              <select className={inputCls} value={nc.role} onChange={(e) => setNc({ ...nc, role: e.target.value })} aria-label="Role">
                <option value="mentor">Mentor</option>
                <option value="ta">Teaching assistant</option>
              </select>
              <select className={inputCls} value={nc.track} onChange={(e) => setNc({ ...nc, track: e.target.value })} aria-label="Track">
                <option value="">Any track</option>
                <option value="standard">Standard</option>
                <option value="development">Development</option>
                <option value="fde">FDE</option>
              </select>
              <input className={inputCls} placeholder="City" value={nc.city} onChange={(e) => setNc({ ...nc, city: e.target.value })} aria-label="City" />
              <button onClick={() => run(async () => { await hqPost('/team/candidates', nc); setNc({ name: '', email: '', phone: '', role: 'mentor', track: '', city: '', source: '' }); }, 'Candidate added.')} className="btn btn-primary px-3 text-sm focus-ring">
                Add
              </button>
            </div>
          )}
          {cands.candidates.length === 0 ? (
            <Empty>No candidates yet.</Empty>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {cands.candidates.map((c: any) => (
                <li key={c.candidate_id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-semibold text-heading">{c.name}</span> · {c.role === 'ta' ? 'TA' : 'Mentor'}
                    {c.track && ` · ${c.track}`} · <StatusPill status={c.stage === 'hired' ? 'done' : c.stage === 'rejected' || c.stage === 'withdrawn' ? 'rejected' : 'in_progress'} /> {LABEL[c.stage]}
                    {c.trial_score !== null && ` · trial ${c.trial_score}`}
                    <span className="block text-xs text-[--text-muted]">
                      {c.email} {c.decided_reason && `· ${c.decided_reason}`}
                    </span>
                  </span>
                  {write && NEXT[c.stage] && (
                    <span className="flex gap-3 text-xs">
                      <button onClick={() => move(c, NEXT[c.stage])} className="font-bold text-link focus-ring rounded">
                        Move to {LABEL[NEXT[c.stage]]}
                      </button>
                      <button onClick={() => move(c, 'rejected')} className="font-bold text-link focus-ring rounded">
                        Reject
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-[--text-muted] mt-2">A hire needs a trial lesson scored {cands.trial_pass} or more.</p>
        </Panel>
      )}

      {tab === 'training' && training && (
        <Panel title="Training records">
          {write && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2 text-sm mb-3">
              <select className={inputCls} value={tr.kind} onChange={(e) => setTr({ ...tr, kind: e.target.value })} aria-label="Kind">
                <option value="calibration">Calibration session</option>
                <option value="onboarding">Onboarding course</option>
                <option value="facilitator_credential">Faculty facilitator credential</option>
                <option value="other">Other</option>
              </select>
              <input className={inputCls} placeholder="Session or course name" value={tr.title} onChange={(e) => setTr({ ...tr, title: e.target.value })} aria-label="Title" />
              <input className={inputCls} type="date" value={tr.held_on} onChange={(e) => setTr({ ...tr, held_on: e.target.value })} aria-label="Date" />
              <input className={inputCls} placeholder="Attendee emails, separated by commas" value={tr.emails} onChange={(e) => setTr({ ...tr, emails: e.target.value })} aria-label="Attendees" />
              <button onClick={() => run(() => hqPost('/team/training', tr), 'Recorded.')} className="btn btn-primary px-3 text-sm focus-ring">
                Record
              </button>
            </div>
          )}
          {training.records.length === 0 ? (
            <Empty>No training recorded yet.</Empty>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {training.records.map((x: any) => (
                <li key={x.training_id} className="py-1.5">
                  {x.held_on} · {x.kind.replace('_', ' ')} · {x.title} · {x.email}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </>
  );
};

export default function HqTeamPage() {
  return (
    <HqPage title="Team">
      <TeamBody />
    </HqPage>
  );
}
