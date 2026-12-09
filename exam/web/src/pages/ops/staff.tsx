import { useCallback, useEffect, useState, type FormEvent } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { Users } from 'lucide-react';

interface StaffMember {
  staffId: string;
  email: string;
  name: string;
  status: string;
  twoFactor: boolean;
  lastLoginAt: string | null;
  roles: { role: string; label: string; status: string }[];
}

const LABELS: Record<string, string> = {
  super_admin: 'Exam Super Admin',
  ops_manager: 'Exam Ops Manager',
  onboarding: 'Org Onboarding / KYC',
  content_lead: 'Content Lead',
  question_editor: 'Question Editor',
  proctor_lead: 'Proctor Lead',
  proctor: 'Live Proctor',
  integrity_reviewer: 'Integrity Reviewer',
  support: 'Candidate Support',
  auditor: 'Auditor (read-only)',
  finance: 'Finance',
};

function Staff() {
  const me = useMe();
  const isSuper = me.staff.roles.some((r) => r.role === 'super_admin');
  const [list, setList] = useState<StaffMember[] | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [invite, setInvite] = useState<{ email: string; url: string } | null>(null);
  const [form, setForm] = useState({ email: '', name: '', roles: [] as string[] });
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    api<{ staff: StaffMember[] }>('/ops/staff').then((r) => setList(r.staff), (e) => setError(errText(e)));
  }, []);
  useEffect(load, [load]);

  const act = async (path: string, ok: string, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setError('');
    setMsg('');
    try {
      const r = await api<{ inviteUrl?: string }>(path, { body: {} });
      if (r.inviteUrl) setInvite({ email: '', url: r.inviteUrl });
      setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      const r = await api<{ inviteUrl: string; roles: Record<string, string> }>('/ops/staff', { body: form });
      setInvite({ email: form.email, url: r.inviteUrl });
      const pending = Object.entries(r.roles).filter(([, s]) => s === 'pending');
      setMsg(pending.length ? `Account created. ${pending.map(([k]) => LABELS[k]).join(', ')} waits for the other super admin to approve.` : 'Account created.');
      setForm({ email: '', name: '', roles: [] });
      setAdding(false);
      load();
    } catch (err) {
      setError(errText(err));
    }
  };

  const toggleRole = (r: string) => setForm((f) => ({ ...f, roles: f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r] }));

  return (
    <>
      <PageHead icon={Users}
        title="Exam team"
        sub="Separate accounts from tieedu.in. Every account must use two-factor. Super admin, Ops Manager and Auditor roles need a second super admin to approve."
        action={canDo(me, 'ex.staff.manage') && <button className="btn-primary" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'Add team member'}</button>}
      />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
        {invite && (
          <Notice kind="warn">
            <p className="font-semibold">One-time invite link{invite.email ? ` for ${invite.email}` : ''} (valid 72 hours)</p>
            <p className="mt-1 break-all font-mono text-xs">{invite.url}</p>
            <p className="mt-1">Send it to the person privately. It is shown only now; you can make a new one later with “New invite link”.</p>
            <button className="btn-ghost mt-2" onClick={() => navigator.clipboard?.writeText(invite.url)}>
              Copy link
            </button>
          </Notice>
        )}
      </div>

      {adding && (
        <form onSubmit={create} className="card mb-6 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Work email">
              <input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Full name">
              <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
          </div>
          <fieldset>
            <legend className="label">Roles</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {me.assignableRoles.map((r) => (
                <label key={r} className="flex items-center gap-2 rounded-lg border border-rule px-3 py-2 text-sm">
                  <input type="checkbox" checked={form.roles.includes(r)} onChange={() => toggleRole(r)} /> {LABELS[r] || r}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="btn-primary" disabled={form.roles.length === 0}>
            Create and get invite link
          </button>
        </form>
      )}

      {list && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Roles</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.staffId}>
                  <td>
                    <span className="font-semibold">{s.name}</span>
                    <p className="text-xs text-ink-soft">{s.email}</p>
                  </td>
                  <td>
                    <ul className="space-y-1">
                      {s.roles.map((r) => (
                        <li key={r.role} className="flex flex-wrap items-center gap-2">
                          <span>{r.label}</span>
                          {r.status === 'pending' && <StatusChip status="pending" />}
                          {r.status === 'pending' && isSuper && (
                            <>
                              <button className="text-xs font-semibold text-teal underline" onClick={() => act(`/ops/staff/${s.staffId}/roles/${r.role}/approve`, 'Role approved.')}>
                                Approve
                              </button>
                              <button className="text-xs font-semibold text-danger underline" onClick={() => act(`/ops/staff/${s.staffId}/roles/${r.role}/reject`, 'Role rejected.')}>
                                Reject
                              </button>
                            </>
                          )}
                          {canDo(me, 'ex.staff.manage') && me.assignableRoles.includes(r.role) && s.staffId !== me.staff.staffId && (
                            <button className="text-xs text-ink-soft underline" onClick={() => act(`/ops/staff/${s.staffId}/roles/${r.role}/revoke`, 'Role removed.', `Remove ${r.label} from ${s.name}? They will be signed out.`)}>
                              remove
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td>
                    <StatusChip status={s.status} />
                    {s.status === 'active' && !s.twoFactor && <p className="mt-1 text-xs text-ink-soft">2FA not set up yet</p>}
                  </td>
                  <td className="text-ink-soft">{fmtDate(s.lastLoginAt)}</td>
                  <td className="space-y-1 text-right">
                    {canDo(me, 'ex.staff.manage') && s.status === 'invited' && (
                      <button className="btn-ghost" onClick={() => act(`/ops/staff/${s.staffId}/reinvite`, 'New invite link made. The old one no longer works.')}>
                        New invite link
                      </button>
                    )}
                    {canDo(me, 'ex.staff.manage') && s.staffId !== me.staff.staffId && s.status !== 'disabled' && (
                      <button className="btn-danger" onClick={() => act(`/ops/staff/${s.staffId}/disable`, 'Account disabled and signed out.', `Disable ${s.name}? They are signed out at once.`)}>
                        Disable
                      </button>
                    )}
                    {canDo(me, 'ex.staff.manage') && s.status === 'disabled' && (
                      <button className="btn-ghost" onClick={() => act(`/ops/staff/${s.staffId}/enable`, 'Account enabled.')}>
                        Enable
                      </button>
                    )}
                    {isSuper && s.staffId !== me.staff.staffId && s.twoFactor && (
                      <button className="btn-ghost" onClick={() => act(`/ops/staff/${s.staffId}/reset-2fa`, 'Two-factor reset. They set it up again at next sign-in.', `Reset two-factor for ${s.name}? Only do this after confirming who they are (lost phone).`)}>
                        Reset 2FA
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

export default function StaffPage() {
  return (
    <OpsShell title="Exam team">
      <Staff />
    </OpsShell>
  );
}
