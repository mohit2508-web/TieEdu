import { useEffect, useState, type FormEvent } from 'react';
import CandidateShell from '@/components/CandidateShell';
import { Field, Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';

interface Profile { college: string; degree: string; branch: string; batch_year: number | null; cgpa: number | null; backlogs: number | null; city: string; verified: boolean; updated_at: string }
const EMPTY = { college: '', degree: '', branch: '', batch_year: '', cgpa: '', backlogs: '', city: '' };

/** The facts drive eligibility reads (plan §3.4). Self-declared; checked at offer time. */
function ProfileForm() {
  const [f, setF] = useState<Record<string, string>>(EMPTY);
  const [meta, setMeta] = useState<{ verified: boolean; updated_at: string } | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    api<{ profile: Profile | null }>('/candidate/profile').then((r) => {
      if (!r.profile) return;
      const p = r.profile;
      setF({ college: p.college, degree: p.degree, branch: p.branch, batch_year: p.batch_year?.toString() ?? '', cgpa: p.cgpa?.toString() ?? '', backlogs: p.backlogs?.toString() ?? '', city: p.city });
      setMeta({ verified: p.verified, updated_at: p.updated_at });
    }, (e) => setError(errText(e)));
  }, []);
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      await api('/candidate/profile', { method: 'PUT', body: f });
      setMsg('Saved.');
    } catch (err) {
      setError(errText(err));
    }
  };
  return (
    <>
      <PageHead title="My profile" sub="Drives use these details to check who can register. Fill them in truthfully: organisations check your documents before any offer." />
      <form onSubmit={save} className="card grid gap-4 md:grid-cols-2">
        {error && <div className="md:col-span-2"><Notice kind="error">{error}</Notice></div>}
        {msg && <div className="md:col-span-2"><Notice kind="ok">{msg}</Notice></div>}
        <div className="md:col-span-2">
          <Field label="College">
            <input className="input" required value={f.college} onChange={(e) => set('college', e.target.value)} />
          </Field>
        </div>
        <Field label="Degree">
          <input className="input" placeholder="B.Tech, MCA, BCA…" value={f.degree} onChange={(e) => set('degree', e.target.value)} />
        </Field>
        <Field label="Branch">
          <input className="input" placeholder="CSE, ECE…" value={f.branch} onChange={(e) => set('branch', e.target.value)} />
        </Field>
        <Field label="Passing-out year">
          <input className="input" inputMode="numeric" placeholder="2027" value={f.batch_year} onChange={(e) => set('batch_year', e.target.value)} />
        </Field>
        <Field label="CGPA (out of 10)">
          <input className="input" inputMode="decimal" value={f.cgpa} onChange={(e) => set('cgpa', e.target.value)} />
        </Field>
        <Field label="Active backlogs">
          <input className="input" inputMode="numeric" value={f.backlogs} onChange={(e) => set('backlogs', e.target.value)} />
        </Field>
        <Field label="City">
          <input className="input" value={f.city} onChange={(e) => set('city', e.target.value)} />
        </Field>
        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <button className="btn-primary">Save</button>
          {meta && <span className="text-xs text-ink-soft">{meta.verified ? 'Verified by your college.' : 'Not verified yet.'} Last saved {fmtDate(meta.updated_at)}.</span>}
        </div>
      </form>
    </>
  );
}

export default function ProfilePage() {
  return <CandidateShell title="My profile">{() => <ProfileForm />}</CandidateShell>;
}
