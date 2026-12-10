import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Link2, Plus, UserPlus } from 'lucide-react';
import {
  PLACEMENT_ROLES,
  createCollege,
  createInvite,
  grantAccess,
  inviteLink,
  listColleges,
  listGrants,
  listInvites,
  placementOverview,
  revokeInvite,
  roleLabel,
  updateCollege,
  updateGrant,
  type AdminCollege,
  type AdminGrant,
  type AdminInvite,
  type PlacementRoleId,
} from '@/lib/placementAdmin';
import { cn } from '@/lib/cn';

const input = 'rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm text-heading';
const btn = 'rounded-lg border border-line px-3 py-1.5 text-sm font-bold text-heading hover:bg-surface-hover disabled:opacity-50';
const btnPrimary = 'rounded-lg bg-heading px-3 py-1.5 text-sm font-bold text-card disabled:opacity-50';
const fmtDate = (s: string) => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * College access: which colleges are on tpo.tieedu.in and who at each college
 * can open it. A person who already has a TiEEdu account gets access at once;
 * anyone else gets a 7-day invite link that the admin sends themselves
 * (WhatsApp or email). Nothing is emailed automatically.
 */
export function CollegeAccessTab() {
  const [overview, setOverview] = useState<{ colleges: number; active_grants: number; pending_invites: number } | null>(null);
  const [colleges, setColleges] = useState<AdminCollege[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [selected, setSelected] = useState<string>('');
  const [msg, setMsg] = useState('');
  const [newName, setNewName] = useState('');
  const [newShort, setNewShort] = useState('');
  const [busy, setBusy] = useState(false);

  const loadColleges = useCallback(() => {
    listColleges(showArchived)
      .then((cs) => {
        setColleges(cs);
        setSelected((s) => (s && cs.some((c) => c.college_id === s) ? s : cs.find((c) => !c.slug.startsWith('sample-'))?.college_id || cs[0]?.college_id || ''));
      })
      .catch((e) => (setMsg(e.message), setColleges([])));
    placementOverview().then(setOverview).catch(() => {});
  }, [showArchived]);
  useEffect(loadColleges, [loadColleges]);

  const addCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setBusy(true);
    try {
      const c = await createCollege({ name: newName.trim(), short_name: newShort.trim() || undefined });
      setNewName('');
      setNewShort('');
      setSelected(c.college_id);
      loadColleges();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const college = (colleges || []).find((c) => c.college_id === selected) || null;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-extrabold text-heading">College access</h2>
        <p className="text-sm text-muted">
          Colleges on tpo.tieedu.in and the people who can open each one. College staff only view readiness; TiEEdu adds companies and students.
        </p>
      </div>

      {overview && (
        <div className="grid grid-cols-3 gap-3 max-w-xl">
          {[
            ['Colleges', overview.colleges],
            ['People with access', overview.active_grants],
            ['Invites waiting', overview.pending_invites],
          ].map(([l, n]) => (
            <div key={l as string} className="rounded-xl border border-line bg-card p-3">
              <div className="text-2xl font-extrabold text-heading">{n}</div>
              <div className="text-xs text-muted">{l}</div>
            </div>
          ))}
        </div>
      )}

      {msg && <p role="alert" className="rounded-lg bg-warning-soft p-2 text-sm text-heading">{msg}</p>}

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-heading">Colleges</h3>
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived
            </label>
          </div>
          {colleges === null ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : colleges.length === 0 ? (
            <p className="text-sm text-muted">No colleges yet. Add the first one below.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {colleges.map((c) => (
                <li key={c.college_id}>
                  <button
                    type="button"
                    onClick={() => setSelected(c.college_id)}
                    aria-pressed={c.college_id === selected}
                    className={cn(
                      'w-full rounded-lg border px-3 py-2 text-left text-sm',
                      c.college_id === selected ? 'border-heading bg-surface-hover' : 'border-line bg-card hover:bg-surface-hover'
                    )}
                  >
                    <span className="block font-bold text-heading">{c.name}</span>
                    <span className="block text-xs text-muted">
                      {c.slug}
                      {c.slug.startsWith('sample-') && ' · demo'}
                      {c.status === 'archived' && ' · archived'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={addCollege} className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3">
            <h3 className="text-sm font-extrabold text-heading">Add a college</h3>
            <label className="text-xs text-muted">
              Full name
              <input className={cn(input, 'mt-1 w-full')} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="GLA University, Mathura" required minLength={3} />
            </label>
            <label className="text-xs text-muted">
              Short name (optional)
              <input className={cn(input, 'mt-1 w-full')} value={newShort} onChange={(e) => setNewShort(e.target.value)} placeholder="GLA" maxLength={40} />
            </label>
            <button type="submit" className={cn(btnPrimary, 'inline-flex items-center justify-center gap-1.5')} disabled={busy || newName.trim().length < 3}>
              <Plus className="h-4 w-4" /> Add college
            </button>
          </form>
        </div>

        {college ? <CollegePeople key={college.college_id} college={college} onChanged={loadColleges} /> : null}
      </div>
    </div>
  );
}

function CollegePeople({ college, onChanged }: { college: AdminCollege; onChanged: () => void }) {
  const [grants, setGrants] = useState<AdminGrant[] | null>(null);
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<PlacementRoleId>('tpo_head');
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState<{ kind: 'granted' | 'invited'; email: string; link?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');

  const load = useCallback(() => {
    listGrants(college.college_id)
      .then(setGrants)
      .catch((e) => (setMsg(e.message), setGrants([])));
    listInvites(college.college_id).then(setInvites).catch(() => setInvites([]));
  }, [college.college_id]);
  useEffect(load, [load]);

  const refresh = () => {
    load();
    onChanged();
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setDone(null);
    setBusy(true);
    const addr = email.trim().toLowerCase();
    try {
      // People who already have a TiEEdu account get access straight away;
      // the backend answers invite_required for everyone else.
      await grantAccess(college.college_id, { email: addr, role });
      setDone({ kind: 'granted', email: addr });
      setEmail('');
      refresh();
    } catch (err: any) {
      if (err.inviteRequired) {
        try {
          const inv = await createInvite(college.college_id, { email: addr, role });
          setDone({ kind: 'invited', email: addr, link: inviteLink(inv.token) });
          setEmail('');
          refresh();
        } catch (err2: any) {
          setMsg(err2.message);
        }
      } else {
        setMsg(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<unknown>) => {
    setMsg('');
    try {
      await fn();
      refresh();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      setMsg('Could not copy. Select the link and copy it by hand.');
    }
  };

  const shareText = (link: string) =>
    `You have been given access to ${college.name} on TiEEdu Placement Cloud. Open this link within 7 days and sign in with this email address: ${link}`;

  const pending = invites.filter((i) => i.usable);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-lg font-extrabold text-heading">{college.name}</h3>
          <p className="text-xs text-muted">
            {college.slug} · added {fmtDate(college.created_at)}
          </p>
        </div>
        <button
          type="button"
          className={btn}
          onClick={() => {
            const archiving = college.status === 'active';
            if (archiving && !window.confirm(`Archive ${college.name}? It will be hidden from the list. People keep their access until you turn it off.`)) return;
            act(() => updateCollege(college.college_id, { status: archiving ? 'archived' : 'active' }));
          }}
        >
          {college.status === 'active' ? 'Archive college' : 'Restore college'}
        </button>
      </div>

      <form onSubmit={add} className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3">
        <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-heading">
          <UserPlus className="h-4 w-4" /> Give someone access
        </h4>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="ca-email">Email</label>
          <input id="ca-email" type="email" className={cn(input, 'min-w-[220px] flex-1')} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tpo@college.edu.in" required />
          <label className="sr-only" htmlFor="ca-role">Role</label>
          <select id="ca-role" className={input} value={role} onChange={(e) => setRole(e.target.value as PlacementRoleId)}>
            {PLACEMENT_ROLES.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
          <button type="submit" className={btnPrimary} disabled={busy || !email.trim()}>
            {busy ? 'Adding…' : 'Give access'}
          </button>
        </div>
        <p className="text-xs text-muted">
          If they already have a TiEEdu account, access starts now. If not, you get a link to send them on WhatsApp or email. The link works for 7 days.
        </p>
        {done?.kind === 'granted' && (
          <p className="rounded-lg bg-success-soft p-2 text-sm text-heading">
            {done.email} can now sign in at tpo.tieedu.in with their TiEEdu account.
          </p>
        )}
        {done?.kind === 'invited' && done.link && (
          <div className="flex flex-col gap-2 rounded-lg bg-surface-hover p-2 text-sm text-heading">
            <span>
              {done.email} has no TiEEdu account yet. Send them this link. They create an account with this email, then get access.
            </span>
            <code className="break-all rounded bg-card px-2 py-1 text-xs">{done.link}</code>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={cn(btn, 'inline-flex items-center gap-1.5')} onClick={() => copy(done.link!)}>
                {copied === done.link ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied === done.link ? 'Copied' : 'Copy link'}
              </button>
              <a className={btn} href={`https://wa.me/?text=${encodeURIComponent(shareText(done.link))}`} target="_blank" rel="noreferrer">
                Send on WhatsApp
              </a>
              <a className={btn} href={`mailto:${done.email}?subject=${encodeURIComponent('Your TiEEdu Placement Cloud access')}&body=${encodeURIComponent(shareText(done.link))}`}>
                Send by email
              </a>
            </div>
          </div>
        )}
      </form>

      {msg && <p role="alert" className="rounded-lg bg-warning-soft p-2 text-sm text-heading">{msg}</p>}

      <section className="flex flex-col gap-2">
        <h4 className="text-sm font-extrabold text-heading">People with access</h4>
        {grants === null ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : grants.length === 0 ? (
          <p className="text-sm text-muted">Nobody yet. Start with the college&rsquo;s Training & Placement Head.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-surface-hover text-left text-xs text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Person</th>
                  <th className="px-3 py-2 font-semibold">Role</th>
                  <th className="px-3 py-2 font-semibold">Since</th>
                  <th className="px-3 py-2 font-semibold">Access</th>
                </tr>
              </thead>
              <tbody>
                {grants.map((g) => {
                  const off = g.status === 'disabled';
                  return (
                    <tr key={g.access_id} className={cn('border-t border-line', off && 'opacity-60')}>
                      <td className="px-3 py-2">
                        <span className="block font-semibold text-heading">{g.name || g.email}</span>
                        {g.name && <span className="block text-xs text-muted">{g.email}</span>}
                      </td>
                      <td className="px-3 py-2">
                        {PLACEMENT_ROLES.some((r) => r.id === g.placement_role) ? (
                          <select
                            aria-label={`Role of ${g.email}`}
                            className={input}
                            value={g.placement_role}
                            disabled={off}
                            onChange={(e) => act(() => updateGrant(g.access_id, { role: e.target.value as PlacementRoleId }))}
                          >
                            {PLACEMENT_ROLES.map((r) => (
                              <option key={r.id} value={r.id}>{r.label}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-heading">{roleLabel(g.placement_role)}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted">{fmtDate(g.created_at)}</td>
                      <td className="px-3 py-2">
                        {off ? (
                          <button type="button" className={btn} onClick={() => act(() => updateGrant(g.access_id, { status: 'active', reason: 'access turned back on' }))}>
                            Turn on again
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={btn}
                            onClick={() => {
                              if (!window.confirm(`Turn off ${g.email}'s access to ${college.name}? They are signed out of this college at once.`)) return;
                              act(() => updateGrant(g.access_id, { status: 'disabled', reason: 'turned off by admin' }));
                            }}
                          >
                            Turn off
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {pending.length > 0 && (
        <section className="flex flex-col gap-2">
          <h4 className="text-sm font-extrabold text-heading">Invites not used yet</h4>
          <ul className="flex flex-col gap-1.5">
            {pending.map((i) => {
              const link = inviteLink(i.token);
              return (
                <li key={i.token} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-card px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-semibold text-heading">{i.email}</span>
                    <span className="text-muted"> · {roleLabel(i.role)} · link works until {fmtDate(i.expires_at)}</span>
                  </span>
                  <span className="flex gap-2">
                    <button type="button" className={cn(btn, 'inline-flex items-center gap-1.5')} onClick={() => copy(link)}>
                      {copied === link ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />} {copied === link ? 'Copied' : 'Copy link'}
                    </button>
                    <button
                      type="button"
                      className={btn}
                      onClick={() => {
                        if (!window.confirm(`Cancel the invite for ${i.email}? The link stops working.`)) return;
                        act(() => revokeInvite(i.token));
                      }}
                    >
                      Cancel invite
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
