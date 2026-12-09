import { useCallback, useEffect, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Empty, Field, Notice, PageHead } from '@/components/ui';
import { api, errText } from '@/lib/api';
import { Warehouse } from 'lucide-react';

interface Centre { centreId: string; name: string; city: string; address: string; contact: string | null; rows: number; cols: number; blocked: string[]; networks: string[]; status: string; seats: number }
const blank = { name: '', city: '', address: '', contact: '', rows: '5', cols: '8', blocked: '', networks: '', status: 'active' };

/** Test centres (L4): a college lab with its seat layout and network (plan §7.1). */
function Centres() {
  const [list, setList] = useState<Centre[] | null>(null);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    api<{ centres: Centre[] }>('/ops/centres').then((r) => setList(r.centres), (e) => setError(errText(e)));
  }, []);
  useEffect(() => load(), [load]);

  const edit = (c: Centre) => {
    setEditing(c.centreId);
    setForm({ name: c.name, city: c.city, address: c.address, contact: c.contact || '', rows: String(c.rows), cols: String(c.cols), blocked: c.blocked.join(', '), networks: c.networks.join(', '), status: c.status });
    setOpen(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      const body = { ...form, rows: Number(form.rows), cols: Number(form.cols) };
      if (editing) await api(`/ops/centres/${editing}`, { method: 'PUT', body });
      else await api('/ops/centres', { body });
      setMsg(editing ? 'Centre saved.' : 'Centre added.');
      setOpen(false);
      setEditing(null);
      setForm(blank);
      load();
    } catch (err) {
      setError(errText(err));
    }
  };
  const seatsPreview = Math.max(0, (Number(form.rows) || 0) * (Number(form.cols) || 0) - form.blocked.split(/[\s,]+/).filter(Boolean).length);

  return (
    <>
      <PageHead icon={Warehouse}
        title="Test centres"
        sub="College labs for L4 exams: seats, broken PCs, and the lab's internet addresses (the exam opens only from there)."
        action={
          !open && (
            <button className="btn-primary" onClick={() => { setEditing(null); setForm(blank); setOpen(true); }}>
              Add a centre
            </button>
          )
        }
      />
      <div className="mb-4 space-y-2" aria-live="polite">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>
      {open && (
        <form className="card mb-6 grid gap-4 md:grid-cols-2" onSubmit={save}>
          <h2 className="font-bold md:col-span-2">{editing ? 'Edit centre' : 'New centre'}</h2>
          <Field label="Name">
            <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="City">
            <input className="input" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </Field>
          <Field label="Full address (candidates see it)">
            <input className="input" required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <Field label="Contact on the day (name and phone)">
            <input className="input" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
          </Field>
          <Field label="Rows of PCs" hint="Rows are A, B, C… from the front.">
            <input className="input" type="number" min={1} max={40} value={form.rows} onChange={(e) => setForm({ ...form, rows: e.target.value })} />
          </Field>
          <Field label="PCs per row" hint={`About ${seatsPreview} usable seats.`}>
            <input className="input" type="number" min={1} max={40} value={form.cols} onChange={(e) => setForm({ ...form, cols: e.target.value })} />
          </Field>
          <Field label="Seats not to use (broken PCs)" hint="For example: A1, C4">
            <input className="input" value={form.blocked} onChange={(e) => setForm({ ...form, blocked: e.target.value })} />
          </Field>
          <Field label="Lab internet addresses" hint="Ask the college IT team, for example 103.21.4.0/24. Leave empty only for a trial: then any network is accepted.">
            <input className="input font-mono" value={form.networks} onChange={(e) => setForm({ ...form, networks: e.target.value })} />
          </Field>
          {editing && (
            <Field label="Status">
              <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </Field>
          )}
          <div className="flex gap-2 md:col-span-2">
            <button className="btn-primary">{editing ? 'Save' : 'Add centre'}</button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {list && list.length === 0 && <Empty>No centres yet.</Empty>}
      {list && list.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Centre</th>
                <th>Seats</th>
                <th>Network</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.centreId} className={c.status === 'archived' ? 'opacity-60' : ''}>
                  <td>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-xs text-ink-soft">
                      {c.city} · {c.address}
                    </p>
                  </td>
                  <td className="text-sm">
                    {c.seats} ({c.rows}×{c.cols}
                    {c.blocked.length ? `, ${c.blocked.length} off` : ''})
                  </td>
                  <td className="font-mono text-xs">{c.networks.length ? c.networks.join(', ') : <span className="font-sans text-danger">any network (no check)</span>}</td>
                  <td>
                    <button className="btn-ghost" onClick={() => edit(c)}>
                      Edit
                    </button>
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

export default function CentresPage() {
  return (
    <OpsShell title="Test centres">
      <Centres />
    </OpsShell>
  );
}
