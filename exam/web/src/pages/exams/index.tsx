import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import CandidateShell from '@/components/CandidateShell';
import { Empty, Field, Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';

interface Row {
  sittingId: string;
  title: string;
  org: string;
  mode: 'scheduled' | 'window';
  level: 'L0' | 'L1';
  opensAt: string;
  closesAt: string;
  lobbyOpensAt: string;
  minutes: number;
  attemptId: string | null;
  attemptStatus: string | null;
  canEnter: boolean;
}

function MyExams({ examId }: { examId: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [drives, setDrives] = useState<{ slug: string; title: string; org_name: string; status: string; drive_status: string }[]>([]);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => {
    api<{ sittings: Row[] }>('/candidate/sittings').then((r) => setRows(r.sittings), (e) => setError(errText(e)));
    api<{ drives: typeof drives }>('/candidate/drives').then((r) => setDrives(r.drives), () => {});
  }, []);
  useEffect(load, [load]);
  const join = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const r = await api<{ sittingId: string }>('/candidate/sittings/join', { body: { code } });
      router.push(`/exams/${r.sittingId}`);
    } catch (err) {
      setError(errText(err));
    }
  };
  return (
    <>
      <PageHead title="My exams" sub={`Your Exam ID is ${examId}. Exams you are registered for appear here.`} />
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
      <form onSubmit={join} className="card mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <Field label="Have an exam code?">
            <input className="input font-mono uppercase" maxLength={12} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. DEMO1" />
          </Field>
        </div>
        <button className="btn-primary" disabled={code.length < 4}>
          Join
        </button>
      </form>
      {drives.length > 0 && (
        <div className="card mb-6">
          <p className="mb-2 font-semibold">My drives</p>
          <ul className="space-y-1 text-sm">
            {drives.map((d) => (
              <li key={d.slug}>
                <Link href={`/drives/${d.slug}`} className="text-teal underline">
                  {d.title}
                </Link>{' '}
                <span className="text-ink-soft">
                  · {d.org_name} · {d.status === 'withdrawn' ? 'withdrawn' : d.drive_status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mb-4 text-sm">
        Looking for jobs?{' '}
        <Link href="/drives" className="font-semibold text-teal underline">
          See open hiring drives
        </Link>
      </p>
      {rows && rows.length === 0 && <Empty>No exams yet. When an organisation registers you, or you join with a code, the exam appears here.</Empty>}
      <div className="space-y-4">
        {rows?.map((r) => (
          <div key={r.sittingId} className="card flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-bold">{r.title}</p>
              <p className="text-sm text-ink-soft">
                {r.org} · {r.minutes} minutes · {r.level === 'L1' ? 'Secure mode (full screen)' : 'Practice mode'}
              </p>
              <p className="text-sm text-ink-soft">
                {r.mode === 'scheduled' ? `Starts ${fmtDate(r.opensAt)} for everyone` : `Start any time between ${fmtDate(r.opensAt)} and ${fmtDate(r.closesAt)}`}
              </p>
            </div>
            {r.attemptStatus === 'submitted' ? (
              <Link href={`/exams/receipt/${r.attemptId}`} className="btn-ghost">
                Submitted: view receipt
              </Link>
            ) : r.canEnter ? (
              <Link href={`/exams/${r.sittingId}`} className="btn-primary">
                {r.attemptStatus === 'in_progress' ? 'Continue' : 'Enter the lobby'}
              </Link>
            ) : (
              <span className="text-sm text-ink-soft">Lobby opens {fmtDate(r.lobbyOpensAt)}</span>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export default function ExamsPage() {
  return <CandidateShell title="My exams">{(c) => <MyExams examId={c.examId} />}</CandidateShell>;
}
