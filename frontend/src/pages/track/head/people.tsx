import { useCallback, useEffect, useMemo, useState } from 'react';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { Button, Card, ErrorNote, Field, inputCls, Sheet, Skeleton, Tabs, toast, cx } from '@/components/track/ui';
import { fmtDate, tget, tsend } from '@/lib/trackApi';

type Kind = 'students' | 'trainers' | 'heads';
interface Member { id: string; role: string; name: string; email: string; phone: string; roll_no: string; branch: string; section: string; status: string; invite_sent_at: string | null; activated_at: string | null; batch: string; leads: string[] }
interface Preview { columns: string[]; errors: { line: number; message: string }[]; warnings: { line: number; message: string }[]; total: number; new_people: number; updates: number; existing_tieedu_accounts: string[]; new_batches: string[]; sample: any[] }

const TEMPLATES: Record<Kind, string> = {
  students: 'name,email,phone,roll_no,branch,section,year,batch,father_name,father_mobile\nAsha Verma,asha.verma@college.edu,9876543210,2101001,CSE,A,2027,Batch A,Ramesh Verma,9812345678\n',
  trainers: 'name,email,phone,batch\nRahul Mehta,rahul.mehta@college.edu,9811111111,Batch A | Batch B\n',
  heads: 'name,email,phone,role\nDr. Priya Singh,priya.singh@college.edu,9822222222,head\nTPO Office,tpo.view@college.edu,,viewer\n',
};
const KIND_ROLE: Record<Kind, string> = { students: 'student', trainers: 'trainer', heads: 'head' };

const downloadText = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

function People() {
  const { me, reload } = useTrack();
  const ro = me.role === 'viewer';
  const isAiq = me.org?.type === 'aiq';
  // An AIQ outreach organisation has callers and heads only; its volunteers come from AIQ registrations.
  const [tab, setTab] = useState<Kind>(isAiq ? 'trainers' : 'students');
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [edit, setEdit] = useState<Member | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);

  const load = useCallback(async () => {
    try { setMembers((await tget<{ members: Member[] }>('/members')).members); } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const list = useMemo(() => {
    const role = KIND_ROLE[tab];
    const n = q.trim().toLowerCase();
    return (members || []).filter((m) => (tab === 'heads' ? m.role === 'head' || m.role === 'viewer' : m.role === role))
      .filter((m) => !n || `${m.name} ${m.email} ${m.roll_no}`.toLowerCase().includes(n));
  }, [members, tab, q]);
  const pending = (members || []).filter((m) => m.status === 'active' && !m.activated_at && !m.invite_sent_at);
  const pendingTab = pending.filter((m) => (tab === 'heads' ? m.role === 'head' || m.role === 'viewer' : m.role === KIND_ROLE[tab]));

  const runPreview = async () => {
    setBusy(true);
    try { setPreview(await tsend<Preview>('POST', '/import/preview', { kind: tab, csv })); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const commit = async () => {
    setBusy(true);
    try {
      const r = await tsend<any>('POST', '/import/commit', { kind: tab, csv, skip_errors: true });
      toast(`Imported: ${r.created} new, ${r.updated} updated${r.batches_created ? `, ${r.batches_created} batches created` : ''}`);
      setImportOpen(false); setCsv(''); setPreview(null); void load(); void reload();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const add = async () => {
    try {
      const role = tab === 'heads' ? (form.role || 'head') : KIND_ROLE[tab];
      await tsend('POST', '/members', { ...form, role });
      toast('Added'); setAddOpen(false); setForm({}); void load();
    } catch (e: any) { toast(e.message, 'err'); }
  };
  const saveEdit = async () => {
    if (!edit) return;
    try {
      await tsend('PUT', `/members/${edit.id}`, { name: edit.name, phone: edit.phone, roll_no: edit.roll_no, branch: edit.branch, section: edit.section, ...(edit.role !== 'student' ? { role: edit.role } : {}) });
      toast('Saved'); setEdit(null); void load();
    } catch (e: any) { toast(e.message, 'err'); }
  };
  const setStatus = async (m: Member, status: 'active' | 'inactive') => {
    if (status === 'inactive' && !confirm(`Deactivate ${m.name}? They lose access; their records stay.`)) return;
    try { await tsend('PUT', `/members/${m.id}`, { status }); toast(status === 'inactive' ? 'Deactivated' : 'Reactivated'); void load(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const invite = async (ids: string[] | 'pending') => {
    setBusy(true);
    try {
      const r = await tsend<{ sent: number; failed: number }>('POST', '/invites', ids === 'pending' ? { all_pending: true, role: tab === 'heads' ? '' : KIND_ROLE[tab] } : { member_ids: ids });
      toast(`Login emails sent: ${r.sent}${r.failed ? `, failed: ${r.failed}` : ''}`, r.failed ? 'err' : 'ok');
      setInviteOpen(false); void load();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  if (error) return <ErrorNote error={error} onRetry={load} />;
  if (!members) return <Skeleton className="h-96" />;
  const counts = {
    students: members.filter((m) => m.role === 'student').length,
    trainers: members.filter((m) => m.role === 'trainer').length,
    heads: members.filter((m) => m.role === 'head' || m.role === 'viewer').length,
  };

  return (
    <div className="space-y-4">
      <Sheet open={importOpen} onClose={() => setImportOpen(false)} title={`Import ${tab}`} wide
        footer={<><Button variant="ghost" onClick={() => setImportOpen(false)}>Cancel</Button><Button disabled={!csv.trim() || busy} onClick={runPreview}>Check file</Button><Button variant="primary" disabled={!preview || busy || preview.total === 0} onClick={commit}>Import {preview ? `${preview.total} ${preview.total === 1 ? 'row' : 'rows'}` : 'rows'}</Button></>}>
        <div className="space-y-3 text-sm">
          <p className="text-muted">Save your Excel sheet as <b>CSV</b>, then choose it here or paste the rows. Headers like &quot;Student Name&quot;, &quot;Mobile&quot;, &quot;Father Mobile&quot; are understood. Re-importing the same file updates people; nobody is duplicated.</p>
          <div className="flex flex-wrap items-center gap-3">
            <input type="file" accept=".csv,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setCsv(await f.text()); setPreview(null); } }} />
            <button className="text-link hover:underline" onClick={() => downloadText(`${tab}-template.csv`, TEMPLATES[tab])}>Download template</button>
          </div>
          <textarea className={`${inputCls} min-h-[140px] font-mono text-xs`} value={csv} onChange={(e) => { setCsv(e.target.value); setPreview(null); }} placeholder={TEMPLATES[tab]} />
          {preview && (
            <div className="space-y-2 rounded-xl bg-paper p-3">
              <div className="font-medium text-heading">{preview.total} valid rows · {preview.new_people} new · {preview.updates} updates</div>
              <div className="text-xs text-muted">Columns read: {preview.columns.join(', ')}</div>
              {preview.new_batches.length > 0 && <div className="text-xs">New batches will be created: <b>{preview.new_batches.join(', ')}</b></div>}
              {preview.existing_tieedu_accounts.length > 0 && <div className="text-xs text-muted">{preview.existing_tieedu_accounts.length} already have a TiEEdu account; they keep it and sign in with their existing password.</div>}
              {preview.errors.length > 0 && <div><div className="text-xs font-semibold text-danger">{preview.errors.length} {preview.errors.length === 1 ? 'row' : 'rows'} will be skipped:</div><ul className="max-h-32 overflow-y-auto text-xs text-danger">{preview.errors.map((e, i) => <li key={i}>Line {e.line}: {e.message}</li>)}</ul></div>}
              {preview.warnings.length > 0 && <details className="text-xs"><summary className="cursor-pointer text-muted">{preview.warnings.length} warnings</summary><ul className="mt-1 max-h-32 overflow-y-auto text-muted">{preview.warnings.map((w, i) => <li key={i}>Line {w.line}: {w.message}</li>)}</ul></details>}
            </div>
          )}
        </div>
      </Sheet>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title={`Add ${tab === 'heads' ? 'programme head' : tab.slice(0, -1)}`}
        footer={<><Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button><Button variant="primary" onClick={add}>Add</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          {[['name', 'Name'], ['email', 'Email'], ['phone', 'Mobile']].map(([k, l]) => (
            <div key={k} className={k === 'name' ? 'col-span-2' : ''}><Field label={l}><input className={inputCls} value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field></div>
          ))}
          {tab === 'students' && [['roll_no', 'Roll no'], ['branch', 'Branch'], ['parent1_name', 'Father / parent name'], ['parent1_phone', 'Father / parent mobile']].map(([k, l]) => (
            <Field key={k} label={l}><input className={inputCls} value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value, ...(k === 'parent1_name' ? { parent1_relation: 'Father' } : {}) })} /></Field>
          ))}
          {tab === 'students' && (
            <div className="col-span-2"><Field label="Batch">
              <select className={inputCls} value={form.batch_id || ''} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                <option value="">No batch yet</option>
                {(me.batches || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field></div>
          )}
          {tab === 'heads' && (
            <div className="col-span-2"><Field label="Access">
              <select className={inputCls} value={form.role || 'head'} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="head">Programme head (can edit)</option>
                <option value="viewer">View only</option>
              </select>
            </Field></div>
          )}
        </div>
      </Sheet>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={`Edit ${edit?.name || ''}`}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" onClick={saveEdit}>Save</Button></>}>
        {edit && (
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Field label="Name"><input className={inputCls} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field></div>
            <Field label="Mobile"><input className={inputCls} value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            {edit.role === 'student' ? (
              <>
                <Field label="Roll no"><input className={inputCls} value={edit.roll_no} onChange={(e) => setEdit({ ...edit, roll_no: e.target.value })} /></Field>
                <Field label="Branch"><input className={inputCls} value={edit.branch} onChange={(e) => setEdit({ ...edit, branch: e.target.value })} /></Field>
                <Field label="Section"><input className={inputCls} value={edit.section} onChange={(e) => setEdit({ ...edit, section: e.target.value })} /></Field>
              </>
            ) : (
              <Field label="Role">
                <select className={inputCls} value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>
                  <option value="trainer">Trainer</option><option value="head">Programme head</option><option value="viewer">View only</option>
                </select>
              </Field>
            )}
            <p className="col-span-2 text-xs text-muted">Email is the login and cannot be changed here. Parent details can be updated by re-importing the student list.</p>
          </div>
        )}
      </Sheet>

      <Sheet open={inviteOpen} onClose={() => setInviteOpen(false)} title="Send login emails"
        footer={<><Button variant="ghost" onClick={() => setInviteOpen(false)}>Cancel</Button><Button variant="primary" disabled={busy || !pendingTab.length} onClick={() => invite('pending')}>{busy ? 'Sending…' : `Send to ${pendingTab.length}`}</Button></>}>
        <p className="text-sm text-body">Each person gets an email from <b>{me.org?.name}</b> with a link to set their password (valid for 7 days). People who already have a TiEEdu account are told to sign in with their existing password.</p>
        <p className="mt-2 text-sm text-muted">{pendingTab.length} {tab} have not been sent a login yet. You can resend to anyone from their row.</p>
      </Sheet>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={tab} onChange={(t) => { setTab(t); setPreview(null); }} items={isAiq
          ? [{ id: 'trainers', label: 'Callers', count: counts.trainers }, { id: 'heads', label: 'Campaign heads', count: counts.heads }]
          : [{ id: 'students', label: 'Students', count: counts.students }, { id: 'trainers', label: 'Trainers', count: counts.trainers }, { id: 'heads', label: 'Programme heads', count: counts.heads }]} />
        <input className={`${inputCls} max-w-xs`} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        {!ro && (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button onClick={() => setAddOpen(true)}>+ Add one</Button>
            <Button onClick={() => setImportOpen(true)}>⇪ Import CSV</Button>
            <Button variant="primary" disabled={!pendingTab.length} onClick={() => setInviteOpen(true)}>✉ Send logins ({pendingTab.length})</Button>
          </div>
        )}
      </div>

      <Card pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-2.5 font-medium">Name</th><th className="px-3 font-medium">Email</th><th className="px-3 font-medium">Mobile</th>
                <th className="px-3 font-medium">{tab === 'students' ? 'Batch' : tab === 'trainers' ? (isAiq ? 'Role' : 'Leads') : 'Access'}</th><th className="px-3 font-medium">Login</th><th className="px-3" />
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={6} className="px-5 py-8 text-center text-muted">Nobody here yet. Use Import CSV or Add one.</td></tr>}
              {list.map((m) => (
                <tr key={m.id} className={cx('border-b border-line last:border-0', m.status !== 'active' && 'opacity-50')}>
                  <td className="px-5 py-2.5"><div className="font-medium text-heading">{m.name}</div>{m.roll_no && <div className="text-xs text-muted">{m.roll_no} · {m.branch}</div>}</td>
                  <td className="px-3 text-xs">{m.email}</td>
                  <td className="px-3 text-xs tabular-nums">{m.phone || <span className="text-danger">missing</span>}</td>
                  <td className="px-3 text-xs">{tab === 'students' ? (m.batch || <span className="text-danger">No batch</span>) : tab === 'trainers' ? (isAiq ? 'Caller' : m.leads.join(', ') || '—') : (m.role === 'viewer' ? 'View only' : 'Can edit')}</td>
                  <td className="px-3 text-xs">
                    {m.status !== 'active' ? 'Deactivated' : m.activated_at ? <span className="trk-pill trk-pill-ready rounded-full px-2 py-0.5">Active since {fmtDate(m.activated_at)}</span>
                      : m.invite_sent_at ? <span className="trk-pill trk-pill-on_track rounded-full px-2 py-0.5">Invited {fmtDate(m.invite_sent_at)}</span>
                        : <span className="trk-pill trk-pill-not_started rounded-full px-2 py-0.5">Not sent</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 text-right text-xs">
                    {!ro && m.status === 'active' && (
                      <>
                        {!m.activated_at && <button className="text-link hover:underline" onClick={() => { if (confirm(`Send a login email to ${m.email}?`)) void invite([m.id]); }}>{m.invite_sent_at ? 'Resend' : 'Send login'}</button>}
                        <button className="ml-3 text-link hover:underline" onClick={() => setEdit({ ...m })}>Edit</button>
                        {m.id !== me.member?.id && <button className="ml-3 text-muted hover:text-danger" onClick={() => setStatus(m, 'inactive')}>Deactivate</button>}
                      </>
                    )}
                    {!ro && m.status !== 'active' && <button className="text-link hover:underline" onClick={() => setStatus(m, 'active')}>Reactivate</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {pending.length > 0 && <p className="text-xs text-muted">{pending.length} people across all tabs have not been sent a login yet.</p>}
    </div>
  );
}

export default function PeoplePage() {
  return (
    <TrackShell title="People & import" roles={['head', 'viewer', 'super']}>
      <People />
    </TrackShell>
  );
}
