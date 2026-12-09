import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import OpsShell from '@/components/OpsShell';
import { Empty, Field, Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { Trophy } from 'lucide-react';

interface Row { contestId: string; slug: string; title: string; format: string; teamSize: number; startsAt: string; status: string; phase: string; entries: number }
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Contests (plan §4.7): create on a published assessment, publish, then publish final results. */
function Contests() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [published, setPublished] = useState<{ assessment_id: string; title: string; latest_version: number | null }[]>([]);
  const [open, setOpen] = useState(false);
  const day = 24 * 3600_000;
  const [f, setF] = useState({ slug: '', title: '', tagline: '', description: '', rules: '', format: 'quiz', teamSize: 1, assessmentId: '', practiceAssessmentId: '', level: 'L1', registrationOpensAt: local(new Date(Date.now() + 3600_000)), registrationClosesAt: local(new Date(Date.now() + 6 * day)), startsAt: local(new Date(Date.now() + 7 * day)), freezeMinutes: 15, winners: 3, meritPercent: 10, sponsorName: '', sponsorUrl: '' });
  const [error, setError] = useState('');
  const load = useCallback(() => api<{ contests: Row[] }>('/ops/contests').then((r) => setRows(r.contests), (e) => setError(errText(e))), []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (open) api<{ assessments: typeof published }>('/ops/assessments').then((r) => setPublished(r.assessments.filter((a) => a.latest_version)), () => {});
  }, [open]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const iso = (s: string) => new Date(s).toISOString();
      await api('/ops/contests', { body: { ...f, practiceAssessmentId: f.practiceAssessmentId || null, registrationOpensAt: iso(f.registrationOpensAt), registrationClosesAt: iso(f.registrationClosesAt), startsAt: iso(f.startsAt), sponsors: f.sponsorName ? [{ name: f.sponsorName, url: f.sponsorUrl }] : [] } });
      setOpen(false);
      void load();
    } catch (err) {
      setError(errText(err));
    }
  };
  const set = (k: keyof typeof f, v: string | number) => setF({ ...f, [k]: v });

  return (
    <>
      <PageHead icon={Trophy} title="Contests" sub="Public quizzes and coding contests with a live leaderboard and certificates." action={!open && <button className="btn-primary" onClick={() => setOpen(true)}>New contest</button>} />
      {error && <Notice kind="error">{error}</Notice>}
      {open && (
        <form className="card mb-6 grid gap-4 md:grid-cols-2" onSubmit={create}>
          <Field label="Title">
            <input className="input" required value={f.title} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Web address" hint="exam.tieedu.in/contests/…">
            <input className="input font-mono" required value={f.slug} onChange={(e) => set('slug', e.target.value.toLowerCase())} />
          </Field>
          <Field label="One line about it">
            <input className="input" value={f.tagline} onChange={(e) => set('tagline', e.target.value)} />
          </Field>
          <Field label="Format">
            <select className="input" value={f.format} onChange={(e) => set('format', e.target.value)}>
              <option value="quiz">Quiz</option>
              <option value="coding">Coding (part marks from tests)</option>
            </select>
          </Field>
          <Field label="Contest assessment">
            <select className="input" required value={f.assessmentId} onChange={(e) => set('assessmentId', e.target.value)}>
              <option value="">Choose…</option>
              {published.map((a) => (
                <option key={a.assessment_id} value={a.assessment_id}>
                  {a.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Practice round (optional)">
            <select className="input" value={f.practiceAssessmentId} onChange={(e) => set('practiceAssessmentId', e.target.value)}>
              <option value="">None</option>
              {published.map((a) => (
                <option key={a.assessment_id} value={a.assessment_id}>
                  {a.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Team size" hint="1 = solo">
            <input className="input" type="number" min={1} max={4} value={f.teamSize} onChange={(e) => set('teamSize', Number(e.target.value))} />
          </Field>
          <Field label="Security level">
            <select className="input" value={f.level} onChange={(e) => set('level', e.target.value)}>
              <option value="L1">L1 secure mode</option>
              <option value="L2">L2 proctored (camera, screen)</option>
              <option value="L0">L0 open</option>
            </select>
          </Field>
          <Field label="Registration opens">
            <input className="input" type="datetime-local" value={f.registrationOpensAt} onChange={(e) => set('registrationOpensAt', e.target.value)} />
          </Field>
          <Field label="Registration closes">
            <input className="input" type="datetime-local" value={f.registrationClosesAt} onChange={(e) => set('registrationClosesAt', e.target.value)} />
          </Field>
          <Field label="Starts (everyone together)">
            <input className="input" type="datetime-local" value={f.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
          </Field>
          <Field label="Freeze the board for the last (minutes)">
            <input className="input" type="number" min={0} max={60} value={f.freezeMinutes} onChange={(e) => set('freezeMinutes', Number(e.target.value))} />
          </Field>
          <Field label="Winners (top ranks)">
            <input className="input" type="number" min={1} max={10} value={f.winners} onChange={(e) => set('winners', Number(e.target.value))} />
          </Field>
          <Field label="Merit certificates (top %)">
            <input className="input" type="number" min={0} max={50} value={f.meritPercent} onChange={(e) => set('meritPercent', Number(e.target.value))} />
          </Field>
          <Field label="Sponsor (optional)">
            <input className="input" value={f.sponsorName} onChange={(e) => set('sponsorName', e.target.value)} />
          </Field>
          <Field label="Sponsor link (https)">
            <input className="input" value={f.sponsorUrl} onChange={(e) => set('sponsorUrl', e.target.value)} />
          </Field>
          <div className="md:col-span-2">
            <Field label="About the contest">
              <textarea className="input h-24" value={f.description} onChange={(e) => set('description', e.target.value)} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Rules">
              <textarea className="input h-24" value={f.rules} onChange={(e) => set('rules', e.target.value)} />
            </Field>
          </div>
          <div className="flex gap-2 md:col-span-2">
            <button className="btn-primary">Create draft</button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {rows && rows.length === 0 && <Empty>No contests yet.</Empty>}
      {rows && rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Contest</th>
                <th>Starts</th>
                <th>Status</th>
                <th>Registered</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.contestId}>
                  <td>
                    <Link className="font-semibold text-teal underline" href={`/ops/contests/${r.contestId}`}>
                      {r.title}
                    </Link>
                    <p className="text-xs text-ink-soft">
                      /{r.slug} · {r.format} · {r.teamSize > 1 ? `teams of ${r.teamSize}` : 'solo'}
                    </p>
                  </td>
                  <td className="text-sm">{fmtDate(r.startsAt)}</td>
                  <td className="text-sm">{r.phase.replace('_', ' ')}</td>
                  <td>{r.entries}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function ContestsPage() {
  return (
    <OpsShell title="Contests">
      <Contests />
    </OpsShell>
  );
}
