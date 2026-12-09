import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState, type FormEvent } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Empty, Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { FileStack } from 'lucide-react';

interface Row {
  assessment_id: string;
  title: string;
  org_name: string;
  status: string;
  latest_version: number | null;
  updated_at: string;
  totals: { items: number; minutes: number; maxMarks: number };
}

function List() {
  const me = useMe();
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [orgs, setOrgs] = useState<{ org_id: string; name: string }[]>([]);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ orgId: 'org-tieedu', title: '', description: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ assessments: Row[] }>('/ops/assessments').then((r) => setRows(r.assessments), (e) => setError(errText(e)));
  }, []);
  useEffect(() => {
    if (adding && !me.org) api<{ orgs: { org_id: string; name: string }[] }>('/ops/orgs?status=verified').then((r) => setOrgs(r.orgs), () => {});
  }, [adding, me.org]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const r = await api<{ assessmentId: string }>('/ops/assessments', { body: me.org ? { title: form.title, description: form.description } : form });
      router.push(`/ops/assessments/${r.assessmentId}`);
    } catch (err) {
      setError(errText(err));
    }
  };

  return (
    <>
      <PageHead icon={FileStack}
        title="Assessments"
        sub="A blueprint says how many questions of which topic and level each section draws. Publishing needs a second person and freezes a version that drives will use."
        action={canDo(me, 'ex.assessment.write') && <button className="btn-primary" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'New assessment'}</button>}
      />
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
      {adding && (
        <form onSubmit={create} className="card mb-6 grid gap-4 md:grid-cols-3 md:items-end">
          {me.org ? (
            <Field label="For">
              <input className="input" disabled value={me.org.name} />
            </Field>
          ) : (
            <Field label="For">
              <select className="input" value={form.orgId} onChange={(e) => setForm({ ...form, orgId: e.target.value })}>
                {orgs.map((o) => (
                  <option key={o.org_id} value={o.org_id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Title">
            <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Aptitude mock 1" />
          </Field>
          <button className="btn-primary">Create</button>
        </form>
      )}
      {rows && rows.length === 0 && <Empty>No assessments yet.</Empty>}
      {rows && rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Size</th>
                <th>Published</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.assessment_id}>
                  <td>
                    <Link href={`/ops/assessments/${r.assessment_id}`} className="font-semibold text-teal underline">
                      {r.title}
                    </Link>
                    <p className="text-xs text-ink-soft">
                      {r.org_name} · updated {fmtDate(r.updated_at)}
                    </p>
                  </td>
                  <td className="text-sm">
                    {r.totals.items} questions · {r.totals.minutes} min · {r.totals.maxMarks} marks
                  </td>
                  <td>{r.latest_version ? `v${r.latest_version}` : '—'}</td>
                  <td>
                    <StatusChip status={r.status === 'pending_publish' ? 'pending' : r.status} />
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

export default function AssessmentsPage() {
  return (
    <OpsShell title="Assessments">
      <List />
    </OpsShell>
  );
}
