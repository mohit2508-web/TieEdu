import { useCallback, useEffect, useMemo, useState } from 'react';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { Button, Card, Empty, ErrorNote, Field, inputCls, Sheet, Skeleton, toast } from '@/components/track/ui';
import { fmtDate, tget, tsend } from '@/lib/trackApi';

interface BatchRow { id: string; name: string; status: string; trainer_id: string | null; trainer_name: string; students: number; trainer_history: { name: string; from_at: string; to_at: string | null }[] }
interface Member { id: string; name: string; email: string; role: string; status: string; batch: string; roll_no: string; leads: string[] }

function Batches() {
  const { me, reload } = useTrack();
  const ro = me.role === 'viewer';
  const [batches, setBatches] = useState<BatchRow[] | null>(null);
  const [trainers, setTrainers] = useState<Member[]>([]);
  const [students, setStudents] = useState<Member[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [name, setName] = useState('');
  const [newTrainer, setNewTrainer] = useState('');
  const [rename, setRename] = useState<BatchRow | null>(null);
  const [q, setQ] = useState('');
  const [history, setHistory] = useState<BatchRow | null>(null);

  const load = useCallback(async () => {
    try {
      const [b, t, s] = await Promise.all([
        tget<{ batches: BatchRow[] }>('/batches'),
        tget<{ members: Member[] }>('/members?role=trainer'),
        tget<{ members: Member[] }>('/members?role=student'),
      ]);
      setBatches(b.batches);
      setTrainers(t.members.filter((m) => m.status === 'active'));
      setStudents(s.members.filter((m) => m.status === 'active'));
    } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const active = (batches || []).filter((b) => b.status === 'active');
  const create = async () => {
    try { await tsend('POST', '/batches', { name, trainer_id: newTrainer || undefined }); toast('Batch created'); setNewOpen(false); setName(''); setNewTrainer(''); void load(); void reload(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const assign = async (b: BatchRow, trainerId: string) => {
    try { await tsend('POST', `/batches/${b.id}/trainer`, { trainer_id: trainerId || null }); toast(trainerId ? 'Trainer assigned' : 'Trainer removed'); void load(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const doRename = async () => {
    if (!rename) return;
    try { await tsend('PUT', `/batches/${rename.id}`, { name: rename.name }); toast('Renamed'); setRename(null); void load(); void reload(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const archive = async (b: BatchRow) => {
    if (!confirm(`Archive ${b.name}? Its history stays in reports.`)) return;
    try { await tsend('PUT', `/batches/${b.id}`, { status: 'archived' }); toast('Archived'); void load(); void reload(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const move = async (studentId: string, batchId: string) => {
    try { await tsend('POST', `/students/${studentId}/move`, { batch_id: batchId || null }); toast('Student moved'); void load(); } catch (e: any) { toast(e.message, 'err'); }
  };

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = students.filter((s) => !n || `${s.name} ${s.roll_no} ${s.email}`.toLowerCase().includes(n));
    return (n ? list : list.filter((s) => !s.batch)).slice(0, 60);
  }, [students, q]);

  if (error) return <ErrorNote error={error} onRetry={load} />;
  if (!batches) return <Skeleton className="h-96" />;
  const batchIdByName = new Map(active.map((b) => [b.name, b.id]));

  return (
    <div className="space-y-5">
      <Sheet open={newOpen} onClose={() => setNewOpen(false)} title="New batch"
        footer={<><Button variant="ghost" onClick={() => setNewOpen(false)}>Cancel</Button><Button variant="primary" disabled={!name.trim()} onClick={create}>Create</Button></>}>
        <div className="space-y-3">
          <Field label="Batch name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Batch C — ECE" /></Field>
          <Field label="Trainer (optional)">
            <select className={inputCls} value={newTrainer} onChange={(e) => setNewTrainer(e.target.value)}>
              <option value="">Assign later</option>
              {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
        </div>
      </Sheet>
      <Sheet open={!!rename} onClose={() => setRename(null)} title="Rename batch"
        footer={<><Button variant="ghost" onClick={() => setRename(null)}>Cancel</Button><Button variant="primary" onClick={doRename}>Save</Button></>}>
        <input className={inputCls} value={rename?.name || ''} onChange={(e) => rename && setRename({ ...rename, name: e.target.value })} />
      </Sheet>
      <Sheet open={!!history} onClose={() => setHistory(null)} title={`Trainer history · ${history?.name || ''}`}>
        <ul className="space-y-2 text-sm">
          {history?.trainer_history.length === 0 && <li className="text-muted">No trainer assigned yet.</li>}
          {history?.trainer_history.map((h, i) => <li key={i}><b className="text-heading">{h.name}</b> <span className="text-muted">from {fmtDate(h.from_at, true)}{h.to_at ? ` to ${fmtDate(h.to_at, true)}` : ' (current)'}</span></li>)}
        </ul>
      </Sheet>

      <div className="flex justify-between gap-2">
        <p className="text-sm text-muted">{active.length} batches · {trainers.length} trainers · {students.length} students</p>
        {!ro && <Button variant="primary" onClick={() => setNewOpen(true)}>+ New batch</Button>}
      </div>

      {active.length === 0 ? <Empty title="No batches yet">Create batches here, or import a student list with a batch column.</Empty> : (
        <Card pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">Batch</th><th className="px-3 text-right font-medium">Students</th><th className="px-3 font-medium">Trainer</th><th className="px-3" /></tr>
              </thead>
              <tbody>
                {active.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-0">
                    <td className="px-5 py-2.5 font-medium text-heading">{b.name}</td>
                    <td className="px-3 text-right tabular-nums">{b.students}</td>
                    <td className="px-3">
                      <select className="w-full max-w-xs rounded-lg border border-line bg-card px-2 py-1.5 text-sm" disabled={ro} value={b.trainer_id || ''} onChange={(e) => assign(b, e.target.value)} aria-label={`Trainer for ${b.name}`}>
                        <option value="">— Not assigned —</option>
                        {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    </td>
                    <td className="whitespace-nowrap px-3 text-right text-xs">
                      <button className="text-link hover:underline" onClick={() => setHistory(b)}>History</button>
                      {!ro && <><button className="ml-3 text-link hover:underline" onClick={() => setRename({ ...b })}>Rename</button><button className="ml-3 text-muted hover:text-danger" onClick={() => archive(b)}>Archive</button></>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card title="Place or move students" action={<input className={`${inputCls} w-64`} placeholder="Search any student" value={q} onChange={(e) => setQ(e.target.value)} />}>
        {!q && filtered.length === 0 && <p className="text-sm text-muted">Every student is in a batch. Search above to move someone.</p>}
        {!q && filtered.length > 0 && <p className="mb-3 text-sm text-danger">{students.filter((s) => !s.batch).length} students are not in any batch.</p>}
        <ul className="divide-y divide-line">
          {filtered.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div><div className="text-sm font-medium text-heading">{s.name}</div><div className="text-xs text-muted">{s.roll_no} · {s.email}</div></div>
              <select className="rounded-lg border border-line bg-card px-2 py-1.5 text-sm" disabled={ro} value={batchIdByName.get(s.batch) || ''} onChange={(e) => move(s.id, e.target.value)} aria-label={`Batch for ${s.name}`}>
                <option value="">— No batch —</option>
                {active.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

export default function BatchesPage() {
  return (
    <TrackShell title="Batches & trainers" roles={['head', 'viewer', 'super']}>
      <Batches />
    </TrackShell>
  );
}
