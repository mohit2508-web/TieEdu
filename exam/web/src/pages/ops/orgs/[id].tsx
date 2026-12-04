import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Empty, Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate, human } from '@/lib/api';

interface Kyc {
  gstin?: string;
  cin?: string;
  aishe_code?: string;
  affiliation?: string;
  owner_name?: string;
  owner_email?: string;
  owner_phone?: string;
  contact_note?: string;
}
interface OrgDetail {
  org: {
    org_id: string;
    name: string;
    slug: string;
    type: string;
    domain: string | null;
    status: string;
    status_reason: string | null;
    kyc: Kyc;
    problems: string[];
    submitted_by: string | null;
    submitted_at: string | null;
    verified_at: string | null;
  };
  members: { member_id: string; email: string; name: string; role: string; status: string; joined: boolean }[];
  page: { status: string; hidden_reason: string | null; tagline: string; updated_at: string } | null;
  agreement: { version: string; accepted_at: string } | null;
  history: { seq: number; at: string; action: string; actor_id: string; detail: Record<string, unknown> }[];
}

const MEMBER_ROLES = ['org_owner', 'recruiter', 'author', 'reviewer', 'org_proctor', 'org_viewer'];

function OrgView() {
  const me = useMe();
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [d, setD] = useState<OrgDetail | null>(null);
  const [form, setForm] = useState<{ name: string; domain: string; kyc: Kyc }>({ name: '', domain: '', kyc: {} });
  const [member, setMember] = useState({ email: '', name: '', role: 'recruiter' });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    if (!id) return;
    api<OrgDetail>(`/ops/orgs/${id}`).then(
      (r) => {
        setD(r);
        setForm({ name: r.org.name, domain: r.org.domain || '', kyc: r.org.kyc });
      },
      (e) => setError(errText(e))
    );
  }, [id]);
  useEffect(load, [load]);

  const act = async (path: string, body: Record<string, unknown> = {}, method = 'POST', ok = '') => {
    setError('');
    setMsg('');
    try {
      await api(`/ops/orgs/${id}${path}`, { method, body });
      if (ok) setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };

  const sendInvite = async (memberId: string) => {
    setError('');
    setMsg('');
    try {
      const r = await api<{ inviteUrl: string }>(`/ops/orgs/${id}/members/${memberId}/invite`, { body: {} });
      setMsg(`One-time sign-in link (valid 72 hours), send it privately: ${r.inviteUrl}`);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };

  if (!d) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const o = d.org;
  const editable = canDo(me, 'ex.org.manage') && o.type !== 'tieedu' && ['draft', 'rejected', 'suspended'].includes(o.status);
  const isMaker = o.submitted_by === me.staff.staffId;
  const k = (key: keyof Kyc) => ({ value: form.kyc[key] || '', onChange: (e: { target: { value: string } }) => setForm({ ...form, kyc: { ...form.kyc, [key]: e.target.value } }) });

  const save = (e: FormEvent) => {
    e.preventDefault();
    act('', { name: form.name, domain: form.domain, kyc: form.kyc }, 'PATCH', 'Saved.');
  };

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/ops/orgs" className="text-teal underline">
          ← Organisations
        </Link>
      </p>
      <PageHead title={o.name} sub={`${human(o.type)} · ${o.domain || 'no domain'} · page address /c/${o.slug}`} action={<StatusChip status={o.status} />} />
      <div className="space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
        {o.status_reason && <Notice kind="warn">Reason: {o.status_reason}</Notice>}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <form onSubmit={save} className="card space-y-4">
            <h2 className="text-lg font-bold">Details and KYC</h2>
            {!editable && o.type !== 'tieedu' &&<p className="text-sm text-ink-soft">Details are locked while the organisation is {human(o.status)}.</p>}
            <fieldset disabled={!editable} className="grid gap-4 md:grid-cols-2">
              <Field label="Name">
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Official website domain">
                <input className="input" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} />
              </Field>
              <Field label="Owner name">
                <input className="input" {...k('owner_name')} />
              </Field>
              <Field label="Owner work email" hint={o.type === 'company' ? `Must be on ${o.domain || 'the company domain'}` : undefined}>
                <input className="input" type="email" {...k('owner_email')} />
              </Field>
              <Field label="Owner phone">
                <input className="input" {...k('owner_phone')} />
              </Field>
              {o.type === 'company' && (
                <>
                  <Field label="GSTIN" hint="GSTIN or CIN is required">
                    <input className="input font-mono uppercase" {...k('gstin')} />
                  </Field>
                  <Field label="CIN">
                    <input className="input font-mono uppercase" {...k('cin')} />
                  </Field>
                </>
              )}
              {o.type === 'college' && (
                <>
                  <Field label="AISHE code" hint="e.g. C-12345 or U-0123">
                    <input className="input font-mono uppercase" {...k('aishe_code')} />
                  </Field>
                  <Field label="University affiliation">
                    <input className="input" {...k('affiliation')} />
                  </Field>
                </>
              )}
              <div className="md:col-span-2">
                <Field label="Notes for the checker (documents seen, calls made)">
                  <textarea className="input min-h-20" {...k('contact_note')} />
                </Field>
              </div>
            </fieldset>
            {editable && <button className="btn-ghost">Save</button>}
          </form>

          <div className="card space-y-4">
            <h2 className="text-lg font-bold">People at this organisation</h2>
            <p className="text-sm text-ink-soft">Who the organisation says its staff are. They get their own sign-in when the org workspace opens (phase E3).</p>
            {d.members.length === 0 ? (
              <Empty>No members yet.</Empty>
            ) : (
              <table className="table">
                <tbody>
                  {d.members.map((m) => (
                    <tr key={m.member_id}>
                      <td>
                        <span className="font-semibold">{m.name || m.email}</span>
                        <p className="text-xs text-ink-soft">{m.email}</p>
                      </td>
                      <td>
                        {human(m.role)}
                        <p className="text-xs text-ink-soft">{m.joined ? 'Signed up' : 'No sign-in yet'}</p>
                      </td>
                      <td className="space-y-1 text-right">
                        {canDo(me, 'ex.org.manage') && !m.joined && o.status === 'verified' && (
                          <button className="btn-ghost" onClick={() => sendInvite(m.member_id)}>
                            Send sign-in invite
                          </button>
                        )}
                        {canDo(me, 'ex.org.manage') && (
                          <button className="btn-ghost" onClick={() => window.confirm(`Remove ${m.email}?`) && act(`/members/${m.member_id}`, {}, 'DELETE')}>
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {canDo(me, 'ex.org.manage') && o.type !== 'tieedu' && (
              <form
                className="grid gap-3 md:grid-cols-4 md:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  act('/members', member, 'POST', 'Member added.').then(() => setMember({ email: '', name: '', role: 'recruiter' }));
                }}
              >
                <Field label="Email">
                  <input className="input" type="email" required value={member.email} onChange={(e) => setMember({ ...member, email: e.target.value })} />
                </Field>
                <Field label="Name">
                  <input className="input" value={member.name} onChange={(e) => setMember({ ...member, name: e.target.value })} />
                </Field>
                <Field label="Role">
                  <select className="input" value={member.role} onChange={(e) => setMember({ ...member, role: e.target.value })}>
                    {MEMBER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {human(r)}
                      </option>
                    ))}
                  </select>
                </Field>
                <button className="btn-ghost">Add member</button>
              </form>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card space-y-3">
            <h2 className="text-lg font-bold">Verification</h2>
            {o.type === 'tieedu' && <p className="text-sm text-ink-soft">TiEEdu&apos;s own organisation is verified by the platform.</p>}
            {['draft', 'rejected', 'suspended'].includes(o.status) && o.type !== 'tieedu' && (
              <>
                {o.problems.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm text-danger">
                    {o.problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ok">KYC is complete.</p>
                )}
                {canDo(me, 'ex.org.manage') && (
                  <button className="btn-primary w-full" disabled={o.problems.length > 0} onClick={() => act('/submit', {}, 'POST', 'Sent for verification. A second person must now check it.')}>
                    Send for verification
                  </button>
                )}
              </>
            )}
            {o.status === 'pending_verification' && (
              <>
                <p className="text-sm text-ink-soft">Sent {fmtDate(o.submitted_at)}. A different person must check the documents and decide.</p>
                {canDo(me, 'ex.org.verify') && !isMaker && (
                  <div className="flex gap-2">
                    <button className="btn-primary flex-1" onClick={() => window.confirm('Verify this organisation? Its page can go public.') && act('/verify', {}, 'POST', 'Verified.')}>
                      Verify
                    </button>
                    <button
                      className="btn-danger flex-1"
                      onClick={() => {
                        const reason = window.prompt('Reason for rejecting (the organisation will see it):');
                        if (reason) act('/reject', { reason });
                      }}
                    >
                      Reject
                    </button>
                  </div>
                )}
                {isMaker && <Notice kind="info">You sent this for verification, so someone else must decide.</Notice>}
              </>
            )}
            {o.status === 'verified' && (
              <>
                <p className="text-sm text-ok">Verified {fmtDate(o.verified_at)}.</p>
                {o.type !== 'tieedu' && me.staff.roles.some((r) => r.role === 'super_admin' || r.role === 'ops_manager') && (
                  <button
                    className="btn-danger w-full"
                    onClick={() => {
                      const reason = window.prompt('Reason for suspending (e.g. job-scam report, fee charged to candidates):');
                      if (reason) act('/suspend', { reason });
                    }}
                  >
                    Suspend
                  </button>
                )}
              </>
            )}
          </div>

          {o.type !== 'tieedu' && (
            <div className="card space-y-2 text-sm">
              <h2 className="text-lg font-bold">Public page</h2>
              <p>
                Status: <strong>{d.page ? human(d.page.status) : 'not started'}</strong>
                {d.page?.status === 'published' && (
                  <>
                    {' '}
                    ·{' '}
                    <a href={`/c/${o.slug}`} target="_blank" rel="noreferrer" className="text-teal underline">
                      view
                    </a>
                  </>
                )}
              </p>
              {d.page?.hidden_reason && <p className="text-danger">Hidden: {d.page.hidden_reason}</p>}
              <p>Agreement: {d.agreement ? `${d.agreement.version}, accepted ${fmtDate(d.agreement.accepted_at)}` : 'not accepted'}</p>
              {canDo(me, 'ex.org.verify') && d.page && d.page.status !== 'hidden' && (
                <button
                  className="btn-danger w-full"
                  onClick={() => {
                    const reason = window.prompt('Why hide this page? (the organisation sees it)');
                    if (reason) act('/page/hide', { reason }, 'Page hidden.');
                  }}
                >
                  Hide page
                </button>
              )}
              {canDo(me, 'ex.org.verify') && d.page?.status === 'hidden' && (
                <button className="btn-ghost w-full" onClick={() => act('/page/unhide', {}, 'Page back to draft; the organisation can publish it again.')}>
                  Allow again
                </button>
              )}
            </div>
          )}

          <div className="card">
            <h2 className="mb-3 text-lg font-bold">History</h2>
            <ol className="space-y-3 text-sm">
              {d.history.map((h) => (
                <li key={h.seq} className="border-l-2 border-rule pl-3">
                  <p className="font-semibold">{human(h.action.replace('org.', ''))}</p>
                  <p className="text-xs text-ink-soft">
                    {fmtDate(h.at)} · entry #{h.seq}
                  </p>
                  {typeof h.detail?.reason === 'string' && <p className="text-xs">“{h.detail.reason}”</p>}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </>
  );
}

export default function OrgPage() {
  return (
    <OpsShell title="Organisation">
      <OrgView />
    </OpsShell>
  );
}
