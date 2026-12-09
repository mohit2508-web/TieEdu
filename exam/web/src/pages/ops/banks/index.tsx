import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import OpsShell, { canDo, isOrgMode, useMe } from '@/components/OpsShell';
import { Empty, Field, Notice, PageHead } from '@/components/ui';
import { api, errText } from '@/lib/api';
import { Library } from 'lucide-react';

export interface Bank {
  bank_id: string;
  org_id: string;
  org_name: string;
  name: string;
  description: string;
  code_prefix: string;
  topics: { key: string; label: string }[];
  is_library: boolean;
  status: string;
  items: number;
  approved: number;
  in_review: number;
}

function Banks() {
  const me = useMe();
  const router = useRouter();
  const [banks, setBanks] = useState<Bank[] | null>(null);
  const [orgs, setOrgs] = useState<{ org_id: string; name: string }[]>([]);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ orgId: 'org-tieedu', name: '', codePrefix: '', topics: '', description: '', isLibrary: true });

  const load = useCallback(() => {
    api<{ banks: Bank[] }>('/ops/banks').then((r) => setBanks(r.banks), (e) => setError(errText(e)));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    if (adding && !me.org) api<{ orgs: { org_id: string; name: string; status: string }[] }>('/ops/orgs?status=verified').then((r) => setOrgs(r.orgs), () => {});
  }, [adding, me.org]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const topics = form.topics.split(/[,\n]/).map((t) => t.trim()).filter(Boolean).map((label) => ({ label }));
      const body = isOrgMode(me) ? { name: form.name, codePrefix: form.codePrefix, description: form.description, topics } : { ...form, topics, isLibrary: form.orgId === 'org-tieedu' && form.isLibrary };
      const r = await api<{ bankId: string }>('/ops/banks', { body });
      router.push(`/ops/banks/${r.bankId}`);
    } catch (err) {
      setError(errText(err));
    }
  };

  return (
    <>
      <PageHead icon={Library}
        title="Question banks"
        sub={
          me.org
            ? `Questions are stored encrypted. These banks belong to ${me.org.name}; nobody outside it sees them unless you ask TiEEdu for help and access is approved.`
            : "Questions are stored encrypted. You see TiEEdu's banks, and another organisation's banks only while you hold question-bank access to it."
        }
        action={canDo(me, 'ex.bank.manage') && <button className="btn-primary" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'New bank'}</button>}
      />
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
      {adding && (
        <form onSubmit={create} className="card mb-6 grid gap-4 md:grid-cols-2">
          {!me.org && (
            <Field label="Belongs to">
              <select className="input" value={form.orgId} onChange={(e) => setForm({ ...form, orgId: e.target.value })}>
                {orgs.map((o) => (
                  <option key={o.org_id} value={o.org_id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Bank name">
            <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={me.org ? 'CSE internal tests' : 'Aptitude library'} />
          </Field>
          <Field label="Code prefix" hint="2–6 capital letters. Questions get codes like APT-0001.">
            <input className="input font-mono uppercase" required maxLength={6} value={form.codePrefix} onChange={(e) => setForm({ ...form, codePrefix: e.target.value.toUpperCase() })} />
          </Field>
          <Field label="Topics" hint="Separate with commas, e.g. Quantitative, Logical reasoning, Verbal">
            <input className="input" required value={form.topics} onChange={(e) => setForm({ ...form, topics: e.target.value })} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Description (optional)">
              <textarea className="input min-h-16" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
          </div>
          {!me.org && form.orgId === 'org-tieedu' && (
            <label className="flex items-center gap-2 text-sm md:col-span-2">
              <input type="checkbox" checked={form.isLibrary} onChange={(e) => setForm({ ...form, isLibrary: e.target.checked })} />
              Library bank: companies and colleges can draw from it in their blueprints (they never see the questions themselves)
            </label>
          )}
          <button className="btn-primary md:justify-self-start">Create bank</button>
        </form>
      )}
      {banks && banks.length === 0 && <Empty>No banks yet.</Empty>}
      {banks && banks.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {banks.map((b) => (
            <Link key={b.bank_id} href={`/ops/banks/${b.bank_id}`} className="card block hover:ring-2 hover:ring-signal/40">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-ink">{b.name}</p>
                  <p className="text-xs text-ink-soft">
                    {b.org_name} · <span className="font-mono">{b.code_prefix}</span>
                    {b.status === 'archived' && ' · archived'}
                  </p>
                </div>
                {b.is_library && <span className="chip bg-teal-soft text-teal">Library</span>}
              </div>
              <p className="mt-3 text-sm text-ink-soft">{b.topics.map((t) => t.label).join(' · ')}</p>
              <p className="mt-3 text-sm">
                <strong>{b.approved}</strong> approved · {b.items} total{b.in_review > 0 && <> · <strong>{b.in_review}</strong> in review</>}
              </p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

export default function BanksPage() {
  return (
    <OpsShell title="Question banks">
      <Banks />
    </OpsShell>
  );
}
