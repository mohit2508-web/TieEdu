import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Empty, Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate, human } from '@/lib/api';
import { KeyRound } from 'lucide-react';

interface Grant {
  grant_id: string;
  staff_id: string;
  staff_name: string;
  org_name: string;
  scope: string;
  reason: string;
  days: number;
  status: string;
  requested_by: string;
  requested_by_name: string | null;
  decided_by_name: string | null;
  expires_at: string | null;
  created_at: string;
}

const SCOPE_TEXT: Record<string, string> = {
  org_read: 'See the organisation',
  org_manage: 'Work on the organisation',
  question_bank: 'See its private questions',
  results: 'See its results',
};

function Access() {
  const me = useMe();
  const router = useRouter();
  const status = typeof router.query.status === 'string' ? router.query.status : '';
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [orgs, setOrgs] = useState<{ org_id: string; name: string }[]>([]);
  const [staff, setStaff] = useState<{ staffId: string; name: string }[]>([]);
  const [form, setForm] = useState({ staffId: '', orgId: '', scope: 'org_read', reason: '', days: 30 });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [asking, setAsking] = useState(false);

  const load = useCallback(() => {
    api<{ grants: Grant[] }>(`/ops/access${status ? `?status=${status}` : ''}`).then((r) => setGrants(r.grants), (e) => setError(errText(e)));
  }, [status]);
  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, load]);

  useEffect(() => {
    if (!asking) return;
    api<{ orgs: { org_id: string; name: string }[] }>('/ops/orgs').then((r) => setOrgs(r.orgs), () => {});
    if (canDo(me, 'ex.staff.view')) api<{ staff: { staffId: string; name: string }[] }>('/ops/staff').then((r) => setStaff(r.staff), () => {});
  }, [asking, me]);

  const act = async (path: string, body: Record<string, unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await api(path, { body });
      setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };

  const request = (e: FormEvent) => {
    e.preventDefault();
    act('/ops/access', { ...form, staffId: form.staffId || me.staff.staffId }, 'Request sent. A second person must approve it.').then(() => setAsking(false));
  };

  return (
    <>
      <PageHead icon={KeyRound}
        title="Access register"
        sub="Who in the TiEEdu team may see which organisation's data, why, and until when. Every grant is approved by a second person and ends on its own (30 days by default, 90 at most)."
        action={canDo(me, 'ex.access.request') && <button className="btn-primary" onClick={() => setAsking(!asking)}>{asking ? 'Cancel' : 'Request access'}</button>}
      />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>

      {asking && (
        <form onSubmit={request} className="card mb-6 grid gap-4 md:grid-cols-2">
          {staff.length > 0 && (
            <Field label="For">
              <select className="input" value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })}>
                <option value="">Me</option>
                {staff.filter((s) => s.staffId !== me.staff.staffId).map((s) => (
                  <option key={s.staffId} value={s.staffId}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Organisation">
            <select className="input" required value={form.orgId} onChange={(e) => setForm({ ...form, orgId: e.target.value })}>
              <option value="">Choose…</option>
              {orgs.map((o) => (
                <option key={o.org_id} value={o.org_id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Access">
            <select className="input" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}>
              {Object.entries(SCOPE_TEXT).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="For how many days" hint="At most 90">
            <input className="input" type="number" min={1} max={90} value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Why is it needed?">
              <textarea className="input min-h-20" required minLength={10} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            </Field>
          </div>
          <button className="btn-primary md:col-span-2 md:justify-self-start">Send request</button>
        </form>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {['', 'pending', 'active', 'expired', 'revoked', 'rejected'].map((s) => (
          <button key={s || 'all'} className={status === s ? 'btn-primary' : 'btn-ghost'} onClick={() => router.replace({ pathname: '/ops/access', query: s ? { status: s } : {} }, undefined, { shallow: true })}>
            {s ? human(s) : 'All'}
          </button>
        ))}
      </div>

      {grants && grants.length === 0 && <Empty>Nothing here.</Empty>}
      {grants && grants.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Who → what</th>
                <th>Why</th>
                <th>Asked / decided</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {grants.map((g) => {
                const canDecide = g.status === 'pending' && canDo(me, 'ex.access.approve') && g.requested_by !== me.staff.staffId && g.staff_id !== me.staff.staffId;
                const canRevoke = (g.status === 'active' || g.status === 'pending') && (canDo(me, 'ex.access.approve') || g.staff_id === me.staff.staffId);
                return (
                  <tr key={g.grant_id}>
                    <td>
                      <span className="font-semibold">{g.staff_name}</span> → {g.org_name}
                      <p className="text-xs text-ink-soft">
                        {SCOPE_TEXT[g.scope] || g.scope} · {g.days} days
                      </p>
                    </td>
                    <td className="max-w-xs text-ink-soft">{g.reason}</td>
                    <td className="text-xs text-ink-soft">
                      Asked by {g.requested_by_name || '—'} on {fmtDate(g.created_at)}
                      {g.decided_by_name && <p>Decided by {g.decided_by_name}</p>}
                      {g.expires_at && <p>Ends {fmtDate(g.expires_at)}</p>}
                    </td>
                    <td>
                      <StatusChip status={g.status} />
                    </td>
                    <td className="space-y-1 text-right">
                      {canDecide && (
                        <>
                          <button className="btn-primary" onClick={() => act(`/ops/access/${g.grant_id}/approve`, {}, 'Approved.')}>
                            Approve
                          </button>
                          <button className="btn-danger" onClick={() => act(`/ops/access/${g.grant_id}/reject`, {}, 'Rejected.')}>
                            Reject
                          </button>
                        </>
                      )}
                      {canRevoke && !canDecide && (
                        <button
                          className="btn-ghost"
                          onClick={() => {
                            const reason = window.prompt('Why end this access? (optional)') ?? null;
                            if (reason !== null) act(`/ops/access/${g.grant_id}/revoke`, { reason }, 'Access ended.');
                          }}
                        >
                          End access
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
    </>
  );
}

export default function AccessPage() {
  return (
    <OpsShell title="Access register">
      <Access />
    </OpsShell>
  );
}
