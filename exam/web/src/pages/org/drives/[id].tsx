import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import OrgShell, { orgCan, useOrg } from '@/components/OrgShell';
import { Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate, human } from '@/lib/api';
import RoundResults from '@/components/RoundResults';
import DriveReport from '@/components/DriveReport';

interface Slot { slot_id: string; starts_at: string; capacity: number; booked: number; duration_minutes: number }
interface Round { round_id: string; seq: number; title: string; kind: string; assessment_title: string | null; version: number | null; level: string | null; require_side_cam?: boolean; slots: Slot[] }
interface Drive {
  drive_id: string; slug: string; title: string; role_title: string; description: string; location: string; ctc_text: string; batch_years: number[]; degrees: string[]; branches: string[]; colleges: string[];
  min_cgpa: number | null; max_backlogs: number | null; registration_opens_at: string; registration_closes_at: string; visibility: string; capacity: number | null; status: string; status_reason: string | null;
}
interface Detail { drive: Drive; rounds: Round[]; counts: { registered: number; invites: number; invitesUsed: number }; launchProblems: string[]; needsApproval: boolean }
interface Reg { candidate_id: string; exam_id: string; name: string; email: string; status: string; source: string; profile: Record<string, unknown>; rounds: { seq: number; status: string; starts_at: string | null }[] }

const local = (d: string | Date) => {
  const x = new Date(d);
  return new Date(x.getTime() - x.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function DriveView() {
  const { home } = useOrg();
  const manage = orgCan(home, 'org.drive.manage');
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [d, setD] = useState<Detail | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [assessments, setAssessments] = useState<{ assessmentId: string; title: string; version: number; minutes: number; questions: number }[]>([]);
  const [regs, setRegs] = useState<Reg[] | null>(null);
  const [tab, setTab] = useState<'setup' | 'registrations' | 'invites' | 'results' | 'report'>('setup');
  const [resultRound, setResultRound] = useState('');
  const [invites, setInvites] = useState<{ email: string; url: string }[]>([]);
  const [emails, setEmails] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    if (!id) return;
    api<Detail>(`/org/drives/${id}`).then((r) => {
      setD(r);
      const x = r.drive;
      setF({
        title: x.title, role_title: x.role_title, description: x.description, location: x.location, ctc_text: x.ctc_text, batch_years: x.batch_years.join(', '), degrees: x.degrees.join(', '),
        branches: x.branches.join(', '), colleges: x.colleges.join('\n'), min_cgpa: x.min_cgpa?.toString() ?? '', max_backlogs: x.max_backlogs?.toString() ?? '',
        registration_opens_at: local(x.registration_opens_at), registration_closes_at: local(x.registration_closes_at), visibility: x.visibility, capacity: x.capacity?.toString() ?? '',
      });
    }, (e) => setError(errText(e)));
  }, [id]);
  useEffect(load, [load]);
  useEffect(() => {
    api<{ assessments: typeof assessments }>('/org/assessments').then((r) => setAssessments(r.assessments), () => {});
  }, []);
  useEffect(() => {
    if (tab === 'registrations' && id) api<{ registrations: Reg[] }>(`/org/drives/${id}/registrations`).then((r) => setRegs(r.registrations), (e) => setError(errText(e)));
  }, [tab, id]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };
  if (!d) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const x = d.drive;
  const draft = x.status === 'draft';
  const set = (k: string, v: string) => setF((o) => ({ ...o, [k]: v }));
  const save = () =>
    act(() => api(`/org/drives/${id}`, { method: 'PATCH', body: { ...f, registration_opens_at: new Date(f.registration_opens_at).toISOString(), registration_closes_at: new Date(f.registration_closes_at).toISOString() } }), 'Saved.');

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/org/drives" className="text-teal underline">
          ← Drives
        </Link>
      </p>
      <PageHead title={x.title} sub={`${x.role_title} · ${d.counts.registered} registered${x.capacity ? ` of ${x.capacity}` : ''}`} action={<StatusChip status={x.status === 'open' ? 'active' : x.status === 'pending_approval' ? 'pending' : x.status} />} />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
        {x.status_reason && <Notice kind="warn">{x.status_reason}</Notice>}
        {x.status === 'open' && (
          <Notice kind="info">
            Candidates register at{' '}
            <a className="font-semibold underline" href={`/drives/${x.slug}`} target="_blank" rel="noreferrer">
              /drives/{x.slug}
            </a>
            {x.visibility === 'invite_only' && ' (only with an invite link)'}
          </Notice>
        )}
        {x.status === 'pending_approval' && <Notice kind="warn">Waiting for the TiEEdu Exam team to approve (drives above 500 candidates are checked so we can plan proctors and servers).</Notice>}
      </div>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {(['setup', 'registrations', 'invites', 'results', 'report'] as const).filter((t) => (t === 'results' || t === 'report' ? orgCan(home, 'org.results.view') : true)).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'btn-primary' : 'btn-ghost'} onClick={() => setTab(t)}>
            {t === 'setup' ? 'Set-up' : t === 'registrations' ? `Registrations (${d.counts.registered})` : t === 'invites' ? `Invites (${d.counts.invitesUsed}/${d.counts.invites} used)` : t === 'results' ? 'Results' : 'Report'}
          </button>
        ))}
      </div>

      {tab === 'setup' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <fieldset disabled={!manage || ['closed', 'cancelled', 'pending_approval'].includes(x.status)} className="space-y-6 lg:col-span-2">
            <div className="card grid gap-4 md:grid-cols-2">
              <Field label="Drive title">
                <input className="input" value={f.title} onChange={(e) => set('title', e.target.value)} />
              </Field>
              <Field label="Role">
                <input className="input" value={f.role_title} onChange={(e) => set('role_title', e.target.value)} />
              </Field>
              <div className="md:col-span-2">
                <Field label="Description" hint="What the job is, where, the pay, and how selection works. No fees, no guaranteed jobs.">
                  <textarea className="input min-h-32" value={f.description} onChange={(e) => set('description', e.target.value)} />
                </Field>
              </div>
              <Field label="Location">
                <input className="input" value={f.location} onChange={(e) => set('location', e.target.value)} />
              </Field>
              <Field label="Pay (CTC)">
                <input className="input" placeholder="₹6 LPA" value={f.ctc_text} onChange={(e) => set('ctc_text', e.target.value)} />
              </Field>
              <Field label="Registration opens">
                <input className="input" type="datetime-local" disabled={!draft} value={f.registration_opens_at} onChange={(e) => set('registration_opens_at', e.target.value)} />
              </Field>
              <Field label="Registration closes">
                <input className="input" type="datetime-local" value={f.registration_closes_at} onChange={(e) => set('registration_closes_at', e.target.value)} />
              </Field>
            </div>
            <fieldset disabled={!draft} className="card grid gap-4 md:grid-cols-2">
              <legend className="sr-only">Eligibility</legend>
              <p className="text-sm text-ink-soft md:col-span-2">Eligibility (fixed once the drive opens). Leave a box empty for “any”.</p>
              <Field label="Passing-out years">
                <input className="input" placeholder="2027" value={f.batch_years} onChange={(e) => set('batch_years', e.target.value)} />
              </Field>
              <Field label="Degrees">
                <input className="input" placeholder="B.Tech, MCA" value={f.degrees} onChange={(e) => set('degrees', e.target.value)} />
              </Field>
              <Field label="Branches">
                <input className="input" placeholder="CSE, IT" value={f.branches} onChange={(e) => set('branches', e.target.value)} />
              </Field>
              <Field label="Minimum CGPA">
                <input className="input" inputMode="decimal" value={f.min_cgpa} onChange={(e) => set('min_cgpa', e.target.value)} />
              </Field>
              <Field label="Maximum active backlogs">
                <input className="input" inputMode="numeric" value={f.max_backlogs} onChange={(e) => set('max_backlogs', e.target.value)} />
              </Field>
              <Field label="Candidate limit" hint="Above 500 needs the TiEEdu Exam team's approval.">
                <input className="input" inputMode="numeric" value={f.capacity} onChange={(e) => set('capacity', e.target.value)} />
              </Field>
              <Field label="Who can register">
                <select className="input" value={f.visibility} onChange={(e) => set('visibility', e.target.value)}>
                  <option value="public">Anyone eligible (listed publicly)</option>
                  <option value="invite_only">Only people I invite</option>
                </select>
              </Field>
              <Field label="Only these colleges (optional)" hint="One per line.">
                <textarea className="input min-h-16" value={f.colleges} onChange={(e) => set('colleges', e.target.value)} />
              </Field>
            </fieldset>
            {manage && !['closed', 'cancelled', 'pending_approval'].includes(x.status) && (
              <button type="button" className="btn-ghost" onClick={save}>
                Save details
              </button>
            )}

            <div className="space-y-4">
              <h2 className="text-lg font-bold">Rounds</h2>
              {d.rounds.map((r) => (
                <div key={r.round_id} className="card space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">
                        Round {r.seq}: {r.title}
                      </p>
                      <p className="text-sm text-ink-soft">{r.kind === 'assessment' ? `${r.assessment_title} (v${r.version}) · ${r.level === 'L3' ? 'Safe Exam Browser' : r.level === 'L2' ? `proctored (camera + screen${r.require_side_cam ? ' + phone' : ''})` : r.level === 'L1' ? 'secure mode' : 'practice mode'}` : 'Interview: results are entered by your team (next update).'}</p>
                    </div>
                    {manage && draft && r.seq === d.rounds.length && (
                      <button type="button" className="btn-ghost" onClick={() => window.confirm('Remove this round?') && act(() => api(`/org/drives/${id}/rounds/${r.round_id}`, { method: 'DELETE' }), 'Round removed.')}>
                        Remove
                      </button>
                    )}
                  </div>
                  {r.kind === 'assessment' && (
                    <>
                      <table className="table text-sm">
                        <thead>
                          <tr>
                            <th>Slot</th>
                            <th>Seats</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {r.slots.map((s) => (
                            <tr key={s.slot_id}>
                              <td>
                                {fmtDate(s.starts_at)} <span className="text-ink-soft">({s.duration_minutes} min)</span>
                              </td>
                              <td>
                                {s.booked} / {s.capacity}
                              </td>
                              <td className="text-right">
                                {manage && s.booked === 0 && (
                                  <button type="button" className="text-sm text-danger underline" onClick={() => act(() => api(`/org/drives/${id}/slots/${s.slot_id}`, { method: 'DELETE' }), 'Slot removed.')}>
                                    Remove
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {manage && !['closed', 'cancelled'].includes(x.status) && (
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => {
                            const when = window.prompt('Slot start (YYYY-MM-DD HH:MM, your time)', local(new Date(Date.now() + 3 * 86400_000)).replace('T', ' '));
                            if (!when) return;
                            const seats = window.prompt('Seats in this slot', '100');
                            if (!seats) return;
                            act(() => api(`/org/drives/${id}/rounds/${r.round_id}/slots`, { body: { startsAt: new Date(when.replace(' ', 'T')).toISOString(), capacity: Number(seats) } }), 'Slot added.');
                          }}
                        >
                          Add slot
                        </button>
                      )}
                    </>
                  )}
                </div>
              ))}
              {manage && draft && (
                <div className="card flex flex-wrap items-end gap-3">
                  <Field label="Add a round">
                    <select className="input" id="new-round" defaultValue="">
                      <option value="" disabled>
                        Choose…
                      </option>
                      {assessments.map((a) => (
                        <option key={a.assessmentId} value={a.assessmentId}>
                          Online assessment: {a.title} ({a.questions} questions, {a.minutes} min)
                        </option>
                      ))}
                      <option value="interview">Interview</option>
                    </select>
                  </Field>
                  <Field label="Security">
                    <select className="input" id="new-round-level" defaultValue="L1">
                      <option value="L1">Secure mode (full screen, warnings)</option>
                      <option value="L2">Proctored (camera, microphone, screen)</option>
                      <option value="L2+phone">Proctored + phone side camera</option>
                      <option value="L3">Safe Exam Browser (locked computer; Windows and macOS only)</option>
                    </select>
                  </Field>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      const v = (document.getElementById('new-round') as HTMLSelectElement).value;
                      const lv = (document.getElementById('new-round-level') as HTMLSelectElement).value;
                      if (!v) return;
                      act(() => api(`/org/drives/${id}/rounds`, { body: v === 'interview' ? { kind: 'interview', title: 'Technical interview' } : { kind: 'assessment', assessmentId: v, title: 'Online assessment', level: lv === 'L1' ? 'L1' : lv === 'L3' ? 'L3' : 'L2', requireSideCam: lv === 'L2+phone' } }), 'Round added.');
                    }}
                  >
                    Add
                  </button>
                  {assessments.length === 0 && <p className="text-xs text-ink-soft">No published assessment yet. The TiEEdu Exam team builds and publishes your assessments with you.</p>}
                </div>
              )}
            </div>
          </fieldset>

          <div className="space-y-4">
            <div className="card space-y-3">
              <h2 className="text-lg font-bold">Launch</h2>
              {draft && (
                <>
                  {d.launchProblems.length ? (
                    <ul className="list-disc space-y-1 pl-5 text-sm text-danger">
                      {d.launchProblems.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ok">Ready.{d.needsApproval ? ' Above 500 candidates, so the TiEEdu Exam team approves it first.' : ''}</p>
                  )}
                  {manage && (
                    <button className="btn-primary w-full" disabled={d.launchProblems.length > 0} onClick={() => act(() => api(`/org/drives/${id}/launch`, { body: {} }), 'Launched.')}>
                      {d.needsApproval ? 'Send for approval' : 'Open registration'}
                    </button>
                  )}
                </>
              )}
              {x.status === 'pending_approval' && manage && (
                <button className="btn-ghost w-full" onClick={() => act(() => api(`/org/drives/${id}/withdraw`, { body: {} }), 'Back to draft.')}>
                  Withdraw the request
                </button>
              )}
              {x.status === 'open' && home.me.role === 'org_owner' && (
                <button
                  className="btn-ghost w-full"
                  onClick={() => {
                    const reason = window.prompt('Why close registration? (registered candidates see it)');
                    if (reason) act(() => api(`/org/drives/${id}/close`, { body: { reason } }), 'Closed.');
                  }}
                >
                  Close the drive
                </button>
              )}
              {!['closed', 'cancelled'].includes(x.status) && home.me.role === 'org_owner' && (
                <button
                  className="btn-danger w-full"
                  onClick={() => {
                    const reason = window.prompt('Why cancel? (only before anyone takes an exam)');
                    if (reason) act(() => api(`/org/drives/${id}/cancel`, { body: { reason } }), 'Cancelled.');
                  }}
                >
                  Cancel the drive
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'registrations' && (
        <div className="card overflow-x-auto p-0">
          {regs && regs.length === 0 && <p className="p-5 text-sm text-ink-soft">Nobody has registered yet.</p>}
          {regs && regs.length > 0 && (
            <table className="table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Profile</th>
                  <th>Rounds</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {regs.map((r) => (
                  <tr key={r.candidate_id}>
                    <td>
                      <span className="font-semibold">{r.name}</span>
                      <p className="text-xs text-ink-soft">
                        {r.exam_id} · {r.email}
                      </p>
                    </td>
                    <td className="text-xs">
                      {String(r.profile.college ?? '')}
                      <p className="text-ink-soft">
                        {String(r.profile.degree ?? '')} {String(r.profile.branch ?? '')} · {String(r.profile.batch_year ?? '')} · CGPA {String(r.profile.cgpa ?? '—')} · backlogs {String(r.profile.backlogs ?? '—')}
                      </p>
                    </td>
                    <td className="text-xs">
                      {r.rounds.map((x) => (
                        <p key={x.seq}>
                          R{x.seq}: {human(x.status)}
                          {x.starts_at ? `, ${fmtDate(x.starts_at)}` : ''}
                        </p>
                      ))}
                    </td>
                    <td>
                      <StatusChip status={r.status === 'registered' ? 'active' : 'revoked'} />
                      {r.source === 'invite' && <p className="text-xs text-ink-soft">invited</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'results' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {d.rounds.map((r) => (
              <button key={r.round_id} className={(resultRound || d.rounds[0]?.round_id) === r.round_id ? 'btn-primary' : 'btn-ghost'} onClick={() => setResultRound(r.round_id)}>
                Round {r.seq}: {r.title}
              </button>
            ))}
          </div>
          {d.rounds.length > 0 && <RoundResults key={resultRound || d.rounds[0].round_id} roundId={resultRound || d.rounds[0].round_id} canManage={orgCan(home, 'org.results.manage')} canRelease={orgCan(home, 'org.results.release')} />}
        </div>
      )}

      {tab === 'report' && <DriveReport driveId={id} />}

      {tab === 'invites' && (
        <div className="card space-y-4">
          <p className="text-sm text-ink-soft">Each link works only for a candidate signed in with that email. Invited candidates still have to meet the eligibility rules.</p>
          {manage && (
            <>
              <Field label="Emails" hint="Separate with commas, spaces or new lines (up to 5,000).">
                <textarea className="input min-h-24 font-mono text-xs" value={emails} onChange={(e) => setEmails(e.target.value)} />
              </Field>
              <button
                className="btn-primary"
                disabled={!emails.trim()}
                onClick={() =>
                  act(async () => {
                    const r = await api<{ invites: { email: string; url: string }[]; skipped: number; invalid: string[] }>(`/org/drives/${id}/invites`, { body: { emails } });
                    setInvites(r.invites);
                    setEmails('');
                    if (r.invalid.length || r.skipped) setMsg(`${r.invites.length} created. ${r.skipped} already invited. Not emails: ${r.invalid.join(', ') || 'none'}.`);
                  }, 'Invite links created.')
                }
              >
                Create invite links
              </button>
            </>
          )}
          {invites.length > 0 && (
            <div className="space-y-2">
              <a className="btn-ghost" download={`${x.slug}-invites.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(`email,link\n${invites.map((i) => `${i.email},${i.url}`).join('\n')}`)}`}>
                Download as CSV (to send by email)
              </a>
              <p className="text-xs text-ink-soft">The links are shown only now. Send each person their own link.</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default function OrgDrivePage() {
  return (
    <OrgShell title="Drive">
      <DriveView />
    </OrgShell>
  );
}
