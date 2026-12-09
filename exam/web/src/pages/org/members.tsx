import { useCallback, useEffect, useState, type FormEvent } from 'react';
import OrgShell, { orgCan, useOrg } from '@/components/OrgShell';
import { Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { Users } from 'lucide-react';

interface Member { member_id: string; email: string; name: string; role: string; roleLabel: string; status: string; totp_enabled: boolean; last_login_at: string | null }
const ROLES: [string, string][] = [
  ['org_owner', 'Owner'],
  ['recruiter', 'Recruiter / drive manager'],
  ['author', 'Question author'],
  ['reviewer', 'Question reviewer'],
  ['org_proctor', 'Proctor'],
  ['org_viewer', 'Viewer (read-only)'],
];

function Members() {
  const { home } = useOrg();
  const manage = orgCan(home, 'org.members.manage');
  const [rows, setRows] = useState<Member[] | null>(null);
  const [form, setForm] = useState({ email: '', name: '', role: 'recruiter' });
  const [invite, setInvite] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => {
    api<{ members: Member[] }>('/org/members').then((r) => setRows(r.members), (e) => setError(errText(e)));
  }, []);
  useEffect(load, [load]);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const r = await api<{ inviteUrl: string }>('/org/members', { body: form });
      setInvite(r.inviteUrl);
      setForm({ email: '', name: '', role: 'recruiter' });
      load();
    } catch (err) {
      setError(errText(err));
    }
  };
  const act = async (fn: () => Promise<{ inviteUrl?: string } | unknown>) => {
    setError('');
    try {
      const r = (await fn()) as { inviteUrl?: string };
      if (r?.inviteUrl) setInvite(r.inviteUrl);
      load();
    } catch (err) {
      setError(errText(err));
    }
  };

  return (
    <>
      <PageHead icon={Users} title="People" sub={`Everyone here signs in with two-factor.${home.org.type === 'company' && home.org.domain ? ` Company emails on ${home.org.domain} only.` : ''}`} />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {invite && (
          <Notice kind="warn">
            <p className="font-semibold">One-time invite link (valid 72 hours)</p>
            <p className="mt-1 break-all font-mono text-xs">{invite}</p>
            <p className="mt-1">Send it to the person privately. It is shown only now.</p>
          </Notice>
        )}
      </div>
      {manage && (
        <form onSubmit={add} className="card mb-6 grid gap-4 md:grid-cols-4 md:items-end">
          <Field label="Work email">
            <input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Name">
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Role">
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {ROLES.map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <button className="btn-primary">Invite</button>
        </form>
      )}
      {rows && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.member_id}>
                  <td>
                    <span className="font-semibold">{m.name || m.email}</span>
                    <p className="text-xs text-ink-soft">{m.email}</p>
                  </td>
                  <td>{m.roleLabel}</td>
                  <td>
                    <StatusChip status={m.status} />
                  </td>
                  <td className="text-ink-soft">{fmtDate(m.last_login_at)}</td>
                  <td className="space-y-1 text-right">
                    {manage && m.status === 'invited' && (
                      <button className="btn-ghost" onClick={() => act(() => api(`/org/members/${m.member_id}/reinvite`, { body: {} }))}>
                        New invite link
                      </button>
                    )}
                    {manage && m.email !== home.me.email && (
                      <button className="btn-danger" onClick={() => window.confirm(`Remove ${m.email}? They are signed out at once.`) && act(() => api(`/org/members/${m.member_id}`, { method: 'DELETE' }))}>
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function OrgMembersPage() {
  return (
    <OrgShell title="People">
      <Members />
    </OrgShell>
  );
}
