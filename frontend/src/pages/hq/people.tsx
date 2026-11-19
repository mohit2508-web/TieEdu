import React, { useCallback, useEffect, useState } from 'react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDate, inputCls } from '@/components/hq/HqShell';
import { HqGrantRow, HqPeople, hqGet, hqPatch, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * People and access (plan §2). Who may open HQ, as what, for which colleges.
 * The person must already have a TiEEdu account; HQ never creates accounts.
 * Removing access needs a reason and takes effect on their next request.
 */

const TRACKS = [
  { value: '', label: 'All tracks' },
  { value: 'standard', label: 'Standard' },
  { value: 'development', label: 'Development' },
  { value: 'fde', label: 'FDE' },
];

const GrantForm: React.FC<{ people: HqPeople; onSaved: () => void }> = ({ people, onSaved }) => {
  const { me } = useHq();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(people.assignable[0] || '');
  const [national, setNational] = useState(me?.college_scope === null);
  const [colleges, setColleges] = useState<string[]>([]);
  const [track, setTrack] = useState('');
  const [expires, setExpires] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scopedActor = me?.college_scope !== null;
  const collegeChoices = scopedActor ? people.colleges.filter((c) => me?.college_scope?.includes(c.college_id)) : people.colleges;

  if (!people.assignable.length) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await hqPost('/people', {
        email: email.trim(),
        role,
        college_ids: national && !scopedActor ? undefined : colleges,
        track: track || undefined,
        expires_at: expires ? new Date(`${expires}T23:59:00+05:30`).toISOString() : undefined,
      });
      setEmail('');
      setColleges([]);
      setTrack('');
      setExpires('');
      onSaved();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const label = (r: string) => people.roles.find((x) => x.role === r)?.label || r;

  return (
    <Panel title="Grant access">
      <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="text-sm font-semibold text-heading">
          Email of their TiEEdu account
          <input className={`${inputCls} mt-1`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="text-sm font-semibold text-heading">
          Role
          <select className={`${inputCls} mt-1`} value={role} onChange={(e) => setRole(e.target.value)}>
            {people.assignable.map((r) => (
              <option key={r} value={r}>
                {label(r)}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="md:col-span-2">
          <legend className="text-sm font-semibold text-heading">Colleges</legend>
          {!scopedActor && (
            <label className="flex items-center gap-2 text-sm text-body mt-1">
              <input type="checkbox" checked={national} onChange={(e) => setNational(e.target.checked)} /> All colleges
            </label>
          )}
          {(!national || scopedActor) && (
            <div className="flex flex-wrap gap-2 mt-2">
              {collegeChoices.length === 0 && <span className="text-sm text-[--text-muted]">No colleges exist yet. Create the college in the admin console first.</span>}
              {collegeChoices.map((c) => (
                <label key={c.college_id} className="flex items-center gap-1.5 text-sm text-body border border-line rounded-full px-3 py-1">
                  <input
                    type="checkbox"
                    checked={colleges.includes(c.college_id)}
                    onChange={(e) => setColleges((xs) => (e.target.checked ? [...xs, c.college_id] : xs.filter((x) => x !== c.college_id)))}
                  />
                  {c.name}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <label className="text-sm font-semibold text-heading">
          Track (optional)
          <select className={`${inputCls} mt-1`} value={track} onChange={(e) => setTrack(e.target.value)}>
            {TRACKS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-heading">
          Access ends (optional)
          <input className={`${inputCls} mt-1`} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
        </label>
        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className="btn btn-primary px-5 text-sm focus-ring">
            {busy ? 'Saving…' : 'Grant access'}
          </button>
          <ErrorNote message={error} />
        </div>
      </form>
    </Panel>
  );
};

const PeopleBody: React.FC = () => {
  const { can, me } = useHq();
  const [people, setPeople] = useState<HqPeople | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPeople(await hqGet<HqPeople>('/people'));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const collegeName = (id: string) => people?.colleges.find((c) => c.college_id === id)?.name || id;

  const setStatus = async (g: HqGrantRow, status: 'active' | 'disabled') => {
    let reason = '';
    if (status === 'disabled') {
      reason = window.prompt(`Why is ${g.email} losing ${g.role_label} access?`) || '';
      if (!reason.trim()) return;
    }
    try {
      await hqPatch(`/people/${g.access_id}`, { status, reason });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <>
      <PageTitle title="People and access" lead="Who may open Fellowship HQ, in which role, for which colleges. Every change is recorded in the audit log." />
      <ErrorNote message={error} />
      <div className="space-y-5">
        {people && can('hq.people.write') && <GrantForm people={people} onSaved={load} />}
        <Panel title="Current access">
          {!people ? (
            <Empty>Loading…</Empty>
          ) : people.grants.length === 0 ? (
            <Empty>No one has HQ access yet.</Empty>
          ) : (
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-sm min-w-[720px]">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                    <th className="py-2 pr-3 font-bold">Person</th>
                    <th className="py-2 pr-3 font-bold">Role</th>
                    <th className="py-2 pr-3 font-bold">Colleges</th>
                    <th className="py-2 pr-3 font-bold">Track</th>
                    <th className="py-2 pr-3 font-bold">Ends</th>
                    <th className="py-2 pr-3 font-bold">Status</th>
                    <th className="py-2 font-bold sr-only">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {people.grants.map((g) => {
                    const editable = can('hq.people.write') && people.assignable.includes(g.role) && g.user_id !== me?.user.id;
                    return (
                      <tr key={g.access_id} className={g.status === 'disabled' ? 'opacity-60' : ''}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-heading">{g.name || g.email}</p>
                          <p className="text-xs text-[--text-muted]">{g.email}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-body">{g.role_label}</td>
                        <td className="py-2.5 pr-3 text-body">{g.college_ids === null ? 'All colleges' : g.college_ids.map(collegeName).join(', ')}</td>
                        <td className="py-2.5 pr-3 text-body">{g.track ? TRACKS.find((t) => t.value === g.track)?.label : 'All'}</td>
                        <td className="py-2.5 pr-3 text-body tabular-nums">{g.expires_at ? fmtDate(g.expires_at) : '—'}</td>
                        <td className="py-2.5 pr-3">
                          <StatusPill status={g.status} />
                        </td>
                        <td className="py-2.5 text-right">
                          {editable &&
                            (g.status === 'active' ? (
                              <button onClick={() => setStatus(g, 'disabled')} className="text-sm font-bold text-danger focus-ring rounded">
                                Remove
                              </button>
                            ) : (
                              <button onClick={() => setStatus(g, 'active')} className="text-sm font-bold text-link focus-ring rounded">
                                Restore
                              </button>
                            ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
};

export default function HqPeoplePage() {
  return (
    <HqPage title="People and access">
      <PeopleBody />
    </HqPage>
  );
}
