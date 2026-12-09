import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import CandidateShell from '@/components/CandidateShell';
import { BadgeCheck, Database, Download, GraduationCap, Save } from 'lucide-react';
import { Field, Notice, PageHead, Skeleton, Tag } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';

interface Profile { college: string; degree: string; branch: string; batch_year: number | null; cgpa: number | null; backlogs: number | null; city: string; verified: boolean; updated_at: string }
const EMPTY = { college: '', degree: '', branch: '', batch_year: '', cgpa: '', backlogs: '', city: '' };

/** The facts drive eligibility reads (plan §3.4). Self-declared; checked at offer time. */
function ProfileForm() {
  const [f, setF] = useState<Record<string, string>>(EMPTY);
  const [meta, setMeta] = useState<{ verified: boolean; updated_at: string } | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  // Show the form only after the saved profile is in: typing earlier would be overwritten when it arrives.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    api<{ profile: Profile | null }>('/candidate/profile').then((r) => {
      setLoaded(true);
      if (!r.profile) return;
      const p = r.profile;
      setF({ college: p.college, degree: p.degree, branch: p.branch, batch_year: p.batch_year?.toString() ?? '', cgpa: p.cgpa?.toString() ?? '', backlogs: p.backlogs?.toString() ?? '', city: p.city });
      setMeta({ verified: p.verified, updated_at: p.updated_at });
    }, (e) => {
      setLoaded(true);
      setError(errText(e));
    });
  }, []);
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const filled = Math.round((Object.values(f).filter((v) => String(v).trim() !== '').length / Object.keys(EMPTY).length) * 100);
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
  if (!loaded) return <Skeleton lines={2} label="Loading your profile…" />;
  return (
    <>
      <PageHead icon={GraduationCap} eyebrow="Profile" title="My profile" sub="Drives use these details to check who can register. Fill them in truthfully: organisations check your documents before any offer." />
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-rule/80 bg-card px-5 py-4 shadow-card">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-ink">Profile complete</span>
            <span className="font-semibold tabular-nums text-teal">{filled}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-sand">
            <div className="h-2 rounded-full bg-teal transition-all" style={{ width: `${filled}%` }} />
          </div>
        </div>
        {meta && (
          <Tag tone={meta.verified ? 'ok' : 'muted'}>
            {meta.verified ? <BadgeCheck aria-hidden className="h-3.5 w-3.5" /> : null}
            {meta.verified ? 'Verified by your college' : 'Not verified yet'}
          </Tag>
        )}
      </div>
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
          <button className="btn-primary">
            <Save aria-hidden className="h-4 w-4" />
            Save
          </button>
          {meta && <span className="text-xs text-ink-faint">Last saved {fmtDate(meta.updated_at)}.</span>}
        </div>
      </form>
    </>
  );
}

/** E9c (DPDP Act 2023): a copy of everything we hold, and deleting the account. */
function YourData() {
  const [blockers, setBlockers] = useState<string[] | null>(null);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const download = async () => {
    setError('');
    try {
      const data = await api('/candidate/my-data');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `tieedu-exam-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errText(e));
    }
  };
  const startDelete = async () => {
    setError('');
    setOpen(true);
    try {
      setBlockers((await api<{ blockers: string[] }>('/candidate/account/delete')).blockers);
    } catch (e) {
      setError(errText(e));
    }
  };
  const remove = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/candidate/account/delete', { body: { password, confirm } });
      setDone(true);
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  };
  if (done) {
    return (
      <section className="card mt-8 space-y-2" aria-labelledby="data-h">
        <h2 id="data-h" className="text-lg font-semibold">Your account is deleted</h2>
        <p className="text-sm">Your name, email, phone, profile and pictures are removed. Scores stay without your name, as our privacy notice explains. You can create a new account any time.</p>
        <Link href="/" className="text-sm font-semibold text-teal underline">Go to the home page</Link>
      </section>
    );
  }
  return (
    <section className="card mt-8 space-y-3" aria-labelledby="data-h">
      <h2 id="data-h" className="flex items-center gap-2 text-lg font-semibold">
        <Database aria-hidden className="h-4 w-4 text-teal" /> Your data
      </h2>
      <p className="text-sm text-ink-soft">
        Download everything we hold about you, or delete your account. How long we keep each kind of data is in our <Link href="/privacy" className="link">privacy notice</Link>.
      </p>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={download}>
          <Download aria-hidden className="h-4 w-4" />
          Download my data
        </button>
        {!open && (
          <button type="button" className="btn-danger" onClick={startDelete}>
            Delete my account
          </button>
        )}
      </div>
      {open && blockers && blockers.length > 0 && <Notice kind="warn">{blockers.join(' ')}</Notice>}
      {open && blockers && blockers.length === 0 && (
        <form onSubmit={remove} className="space-y-3 rounded-2xl border border-danger/40 bg-danger-soft/30 p-5" aria-label="Delete my account">
          <p className="text-sm">
            This removes your name, email, phone, profile, pictures and sign-ins now, and takes you off exams you have not taken yet. Scores of exams you took stay <strong>without your name</strong> (organisations rely on them). Certificates will no longer show your name. This cannot be undone.
          </p>
          <Field label="Password" hint="Leave empty if you always sign in through tieedu.in.">
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Type DELETE to confirm">
            <input className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <button className="btn-danger" disabled={busy || confirm.trim().toUpperCase() !== 'DELETE'}>
              {busy ? 'Deleting…' : 'Delete my account'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              Keep my account
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export default function ProfilePage() {
  return (
    <CandidateShell title="My profile">
      {() => (
        <>
          <ProfileForm />
          <YourData />
        </>
      )}
    </CandidateShell>
  );
}
