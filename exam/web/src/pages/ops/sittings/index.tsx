import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState, type FormEvent } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Empty, Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { CalendarClock } from 'lucide-react';

interface Row { on_demand?: boolean; sitting_id: string; title: string; org_name: string; mode: string; level: string; opens_at: string; closes_at: string; status: string; join_code: string | null; candidates: number; started: number; submitted: number }

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function Sittings() {
  const me = useMe();
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [published, setPublished] = useState<{ assessment_id: string; title: string; org_name: string; latest_version: number | null; totals: { minutes: number } }[]>([]);
  const [adding, setAdding] = useState(false);
  const soon = new Date(Date.now() + 60 * 60_000);
  const [form, setForm] = useState({ assessmentId: '', title: '', mode: 'scheduled', level: 'L1', opensAt: local(soon), closesAt: local(new Date(soon.getTime() + 2 * 3600_000)), lobbyMinutes: 30, strikeLimit: 3, lateEntryMinutes: '', joinCode: '', snapshotSeconds: 20, requireSideCam: false, centreId: '', seatSpacing: false, centreSeb: false });
  const [centres, setCentres] = useState<{ centreId: string; name: string; city: string; seats: number; status: string }[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ sittings: Row[] }>('/ops/sittings').then((r) => setRows(r.sittings), (e) => setError(errText(e)));
  }, []);
  useEffect(() => {
    if (adding) api<{ assessments: typeof published }>('/ops/assessments').then((r) => setPublished(r.assessments.filter((a) => a.latest_version)), () => {});
    if (adding && !me.org) api<{ centres: typeof centres }>('/ops/centres').then((r) => setCentres(r.centres.filter((c) => c.status === 'active')), () => {});
  }, [adding, me.org]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const r = await api<{ sittingId: string }>('/ops/sittings', { body: { ...form, lateEntryMinutes: form.mode === 'scheduled' && form.lateEntryMinutes !== '' ? Number(form.lateEntryMinutes) : null, mode: form.mode === 'on_demand' ? 'window' : form.mode, onDemand: form.mode === 'on_demand', opensAt: new Date(form.opensAt).toISOString(), closesAt: new Date(form.closesAt).toISOString() } });
      router.push(`/ops/sittings/${r.sittingId}`);
    } catch (err) {
      setError(errText(err));
    }
  };
  const chosen = published.find((p) => p.assessment_id === form.assessmentId);

  return (
    <>
      <PageHead icon={CalendarClock}
        title="Exams"
        sub="Each exam is one published assessment with its time window, level of checks and list of candidates. Hiring drives create these for each round."
        action={canDo(me, 'ex.sitting.manage') && <button className="btn-primary" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'Schedule an exam'}</button>}
      />
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
      {adding && (
        <form onSubmit={create} className="card mb-6 grid gap-4 md:grid-cols-2">
          <Field label="Assessment (published)">
            <select className="input" required value={form.assessmentId} onChange={(e) => setForm({ ...form, assessmentId: e.target.value, title: form.title || published.find((p) => p.assessment_id === e.target.value)?.title || '' })}>
              <option value="">Choose…</option>
              {published.map((p) => (
                <option key={p.assessment_id} value={p.assessment_id}>
                  {p.title} (v{p.latest_version}, {p.org_name})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Title candidates see">
            <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field
            label="Timing"
            hint={
              form.mode === 'on_demand'
                ? 'Students start it from tieedu.in whenever they like between open and close; each start gets its own exam. Paste this exam’s id into the tieedu.in test (Admin → Skill tests). L0 to L2 only.'
                : chosen
                  ? `The test takes ${chosen.totals.minutes} minutes.`
                  : undefined
            }
          >
            <select className="input" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
              <option value="scheduled">Scheduled: everyone starts together</option>
              <option value="window">Window: start any time between open and close</option>
              {!me.org && <option value="on_demand">On demand: started from tieedu.in (skill tests, company mocks)</option>}
            </select>
          </Field>
          <Field label="Security level" hint={me.org && form.level === 'L2' ? 'Camera proctoring and the integrity review are done by the TiEEdu team. Talk to them before you choose L2.' : undefined}>
            <select className="input" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
              <option value="L1">L1 secure mode: full screen, strikes, no copy/paste</option>
              <option value="L0">L0 practice: records events, no strikes</option>
              <option value="L2">L2 proctored: L1 + camera, microphone, entire-screen share, ID check</option>
              <option value="L3">L3 Safe Exam Browser: opens only inside SEB with this exam&apos;s settings (Windows, macOS)</option>
              {!me.org && <option value="L4">L4 test centre: in a college lab with seats, door check-in and an invigilator</option>}
            </select>
          </Field>
          {form.level === 'L4' && (
            <>
              <Field label="Test centre" hint={centres.length ? undefined : 'Add a centre first under Test centres.'}>
                <select className="input" required value={form.centreId} onChange={(e) => setForm({ ...form, centreId: e.target.value })}>
                  <option value="">Choose…</option>
                  {centres.map((c) => (
                    <option key={c.centreId} value={c.centreId}>
                      {c.name}, {c.city} ({c.seats} seats)
                    </option>
                  ))}
                </select>
              </Field>
              <div className="space-y-2 self-end text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.seatSpacing} onChange={(e) => setForm({ ...form, seatSpacing: e.target.checked })} />
                  Leave every other seat empty
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.centreSeb} onChange={(e) => setForm({ ...form, centreSeb: e.target.checked })} />
                  Lab PCs use Safe Exam Browser
                </label>
              </div>
            </>
          )}
          {form.level === 'L2' && (
            <>
              <Field label="Camera picture every (seconds)" hint="10 to 60. Shorter gives reviewers more to see; 20 is a good default.">
                <input className="input" type="number" min={10} max={60} value={form.snapshotSeconds} onChange={(e) => setForm({ ...form, snapshotSeconds: Number(e.target.value) })} />
              </Field>
              <label className="flex items-center gap-2 self-end text-sm">
                <input type="checkbox" checked={form.requireSideCam} onChange={(e) => setForm({ ...form, requireSideCam: e.target.checked })} />
                Also require a phone side camera
              </label>
            </>
          )}
          <Field label="Opens">
            <input className="input" type="datetime-local" required value={form.opensAt} onChange={(e) => setForm({ ...form, opensAt: e.target.value })} />
          </Field>
          <Field label="Closes">
            <input className="input" type="datetime-local" required value={form.closesAt} onChange={(e) => setForm({ ...form, closesAt: e.target.value })} />
          </Field>
          {form.mode === 'scheduled' && (
            <Field label="Late entry closes after (minutes, optional)" hint="Nobody can start later than this after the start. Empty: until the end.">
              <input className="input" type="number" min={0} max={240} value={form.lateEntryMinutes} onChange={(e) => setForm({ ...form, lateEntryMinutes: e.target.value })} />
            </Field>
          )}
          <Field label="Lobby opens (minutes before)">
            <input className="input" type="number" min={5} max={120} value={form.lobbyMinutes} onChange={(e) => setForm({ ...form, lobbyMinutes: Number(e.target.value) })} />
          </Field>
          <Field label="Warnings before auto-submit (L1, L2)">
            <input className="input" type="number" min={1} max={10} value={form.strikeLimit} onChange={(e) => setForm({ ...form, strikeLimit: Number(e.target.value) })} />
          </Field>
          <Field label="Exam code (optional)" hint="Anyone with the code can join. Leave empty for a closed list.">
            <input className="input font-mono uppercase" maxLength={12} value={form.joinCode} onChange={(e) => setForm({ ...form, joinCode: e.target.value.toUpperCase() })} />
          </Field>
          <button className="btn-primary md:self-end md:justify-self-start">Schedule</button>
        </form>
      )}
      {rows && rows.length === 0 && <Empty>No exams scheduled yet.</Empty>}
      {rows && rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Exam</th>
                <th>When</th>
                <th>Candidates</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.sitting_id}>
                  <td>
                    <Link href={`/ops/sittings/${r.sitting_id}`} className="font-semibold text-teal underline">
                      {r.title}
                    </Link>
                    <p className="text-xs text-ink-soft">
                      {r.org_name} · {r.level} · {r.on_demand ? 'on demand (tieedu.in)' : r.mode}
                      {r.join_code && ` · code ${r.join_code}`}
                    </p>
                  </td>
                  <td className="text-xs">
                    {fmtDate(r.opens_at)}
                    <p className="text-ink-soft">to {fmtDate(r.closes_at)}</p>
                  </td>
                  <td className="text-sm">
                    {r.candidates} registered · {r.started} started · {r.submitted} submitted
                  </td>
                  <td>
                    <StatusChip status={r.status === 'cancelled' ? 'revoked' : 'active'} />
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

export default function SittingsPage() {
  return (
    <OpsShell title="Exams">
      <Sittings />
    </OpsShell>
  );
}
