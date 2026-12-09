import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Empty, Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate, human } from '@/lib/api';
import { Building2 } from 'lucide-react';

export interface Org {
  org_id: string;
  slug: string;
  name: string;
  type: string;
  domain: string | null;
  status: string;
  status_reason: string | null;
  updated_at: string;
  problems: string[];
}

const STATUSES = ['', 'draft', 'pending_verification', 'verified', 'rejected', 'suspended'];

function Orgs() {
  const me = useMe();
  const router = useRouter();
  const status = typeof router.query.status === 'string' ? router.query.status : '';
  const [q, setQ] = useState('');
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', type: 'company', domain: '' });

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (status) p.set('status', status);
    if (q.trim()) p.set('q', q.trim());
    api<{ orgs: Org[] }>(`/ops/orgs?${p}`).then((r) => setOrgs(r.orgs), (e) => setError(errText(e)));
  }, [status, q]);
  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, load]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const o = await api<Org>('/ops/orgs', { body: form });
      router.push(`/ops/orgs/${o.org_id}`);
    } catch (err) {
      setError(errText(err));
    }
  };

  return (
    <>
      <PageHead icon={Building2}
        title="Organisations"
        sub="Companies, colleges and contest hosts. A page goes public only after KYC and a second person's verification."
        action={canDo(me, 'ex.org.manage') && <button className="btn-primary" onClick={() => setCreating(!creating)}>{creating ? 'Cancel' : 'Add organisation'}</button>}
      />
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}

      {creating && (
        <form onSubmit={create} className="card mb-6 grid gap-4 md:grid-cols-4 md:items-end">
          <Field label="Name">
            <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Acme Software Pvt Ltd" />
          </Field>
          <Field label="Type">
            <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="company">Company</option>
              <option value="college">College</option>
              <option value="contest_host">Contest host</option>
            </select>
          </Field>
          <Field label="Official website domain">
            <input className="input" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} placeholder="acme.in" />
          </Field>
          <button className="btn-primary">Create draft</button>
        </form>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button
            key={s || 'all'}
            className={status === s ? 'btn-primary' : 'btn-ghost'}
            onClick={() => router.replace({ pathname: '/ops/orgs', query: s ? { status: s } : {} }, undefined, { shallow: true })}
          >
            {s ? human(s) : 'All'}
          </button>
        ))}
        <input className="input max-w-xs" placeholder="Search name or domain" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search organisations" />
      </div>

      {orgs && orgs.length === 0 && <Empty>No organisations here yet.</Empty>}
      {orgs && orgs.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Organisation</th>
                <th>Type</th>
                <th>Status</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.org_id}>
                  <td>
                    <Link href={`/ops/orgs/${o.org_id}`} className="font-semibold text-teal underline">
                      {o.name}
                    </Link>
                    <p className="text-xs text-ink-soft">{o.domain || o.slug}</p>
                  </td>
                  <td>{human(o.type)}</td>
                  <td>
                    <StatusChip status={o.status} />
                    {o.status === 'draft' && o.problems.length > 0 && <p className="mt-1 text-xs text-ink-soft">{o.problems.length} KYC item(s) missing</p>}
                  </td>
                  <td className="text-ink-soft">{fmtDate(o.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function OrgsPage() {
  return (
    <OpsShell title="Organisations">
      <Orgs />
    </OpsShell>
  );
}
