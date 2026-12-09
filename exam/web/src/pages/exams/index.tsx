import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import CandidateShell from '@/components/CandidateShell';
import { ArrowRight, Briefcase, Building2, CalendarClock, Camera, Check, ClipboardCheck, Clock, Copy, Gauge, Lock, MonitorCheck, Search, Ticket, Timer, type LucideIcon } from 'lucide-react';
import { Segmented } from '@/components/NavTabs';
import { Empty, Field, Notice, PageHead, Skeleton } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';

interface Row {
  sittingId: string;
  title: string;
  org: string;
  mode: 'scheduled' | 'window';
  level: 'L0' | 'L1' | 'L2' | 'L3' | 'L4';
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
  const order = (r: Row) => (r.attemptStatus === 'in_progress' ? 0 : r.attemptStatus === 'submitted' ? 3 : r.canEnter ? 1 : 2);
  const sorted = [...(rows || [])].sort((a, b) => order(a) - order(b) || +new Date(a.opensAt) - +new Date(b.opensAt));
  const groups: Record<Tab, Row[]> = {
    open: sorted.filter((r) => order(r) <= 1),
    upcoming: sorted.filter((r) => order(r) === 2),
    done: sorted.filter((r) => order(r) === 3),
  };
  const [pick, setPick] = useState<Tab | null>(null);
  const tab: Tab = pick || (groups.open.length ? 'open' : groups.upcoming.length ? 'upcoming' : groups.done.length ? 'done' : 'open');
  const list = groups[tab];
  const [copied, setCopied] = useState(false);
  const copyId = () => navigator.clipboard?.writeText(examId).then(() => {
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, () => {});

  return (
    <>
      <PageHead
        title="My exams"
        sub={
          <>
            Your Exam ID is{' '}
            <button type="button" onClick={copyId} className="inline-flex items-center gap-1 rounded-md bg-teal-soft px-1.5 py-0.5 font-mono text-[13px] font-semibold text-teal transition hover:bg-teal/15" title="Copy your Exam ID">
              {examId}
              {copied ? <Check aria-hidden className="h-3.5 w-3.5" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
            </button>
            . Exams you are registered for appear here.
          </>
        }
      />
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-8">
          {!rows && <Skeleton lines={2} />}
          {rows && rows.length === 0 && (
            <Empty icon={CalendarClock} title="No exams yet" action={<Link href="/system-check" className="btn-ghost btn-sm">Run the system check</Link>}>
              No exams yet. When an organisation registers you, or you join with a code, the exam appears here.
            </Empty>
          )}
          {rows && rows.length > 0 && (
            <div className="space-y-4">
              <Segmented<Tab>
                label="Show exams"
                value={tab}
                onChange={setPick}
                options={[
                  { value: 'open', label: <>Open now <span className="ml-1 text-[11.5px] text-ink-faint">{groups.open.length}</span></> },
                  { value: 'upcoming', label: <>Coming up <span className="ml-1 text-[11.5px] text-ink-faint">{groups.upcoming.length}</span></> },
                  { value: 'done', label: <>Completed <span className="ml-1 text-[11.5px] text-ink-faint">{groups.done.length}</span></> },
                ]}
              />
              {list.length === 0 ? (
                <Empty icon={CalendarClock}>{tab === 'open' ? 'Nothing is open right now.' : tab === 'upcoming' ? 'No exams coming up.' : 'No completed exams yet.'}</Empty>
              ) : (
                <div key={tab} className="overflow-hidden rounded-2xl border border-rule bg-card shadow-card">
                  {list.map((r, k) => {
                    const d = new Date(r.opensAt);
                    const lv = LEVELS[r.level] || LEVELS.L0;
                    return (
                      <div key={r.sittingId} className="rise grid grid-cols-[3.5rem_1fr] items-center gap-x-4 gap-y-3 border-b border-rule/60 px-5 py-5 transition-colors last:border-b-0 hover:bg-[#FBFAF7] sm:grid-cols-[3.5rem_1fr_auto]" style={{ ['--d' as string]: k }}>
                        <div aria-hidden className="flex h-[3.6rem] w-14 flex-col items-center justify-center rounded-xl border border-rule bg-card">
                          <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-danger">{d.toLocaleString('en-IN', { month: 'short' })}</span>
                          <span className="font-display text-[22px] leading-none text-ink">{d.getDate()}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[15.5px] font-semibold leading-snug text-ink">{r.title}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-soft">
                            <span>{r.org}</span>
                            <span className="inline-flex items-center gap-1.5">
                              <Timer aria-hidden className="h-3.5 w-3.5" /> {r.minutes} min
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <lv.icon aria-hidden className="h-3.5 w-3.5" /> {lv.label}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-ink-faint">
                            {r.mode === 'scheduled' ? `Starts ${fmtDate(r.opensAt)} for everyone` : `Start any time between ${fmtDate(r.opensAt)} and ${fmtDate(r.closesAt)}`}
                          </p>
                        </div>
                        <div className="col-span-2 flex flex-col items-stretch gap-2 sm:col-span-1 sm:items-end">
                          {r.attemptStatus === 'in_progress' && (
                            <span className="chip self-start bg-signal-soft text-signal-deep sm:self-end">
                              <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-signal" /> In progress
                            </span>
                          )}
                          {r.attemptStatus !== 'in_progress' && r.canEnter && (
                            <span className="chip self-start bg-danger-soft text-danger sm:self-end">
                              <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-danger" /> Lobby open
                            </span>
                          )}
                          {r.attemptStatus === 'submitted' ? (
                            <Link href={`/exams/receipt/${r.attemptId}`} className="btn-ghost">
                              Submitted: view receipt
                            </Link>
                          ) : r.canEnter ? (
                            <Link href={`/exams/${r.sittingId}`} className="btn-primary">
                              {r.attemptStatus === 'in_progress' ? 'Continue' : 'Enter the lobby'}
                              <ArrowRight aria-hidden className="h-4 w-4" />
                            </Link>
                          ) : (
                            <span className="flex items-center gap-1.5 rounded-[10px] bg-sand px-3 py-2 text-sm text-ink-soft">
                              <Clock aria-hidden className="h-4 w-4" /> Lobby opens {fmtDate(r.lobbyOpensAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        <aside className="space-y-4">
          <form onSubmit={join} className="card">
            <div className="mb-3 flex items-center gap-2">
              <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-lg bg-signal-soft text-signal-deep">
                <Ticket className="h-4 w-4" />
              </span>
              <p className="text-sm font-semibold text-ink">Join with a code</p>
            </div>
            <Field label="Have an exam code?">
              <input className="input font-mono uppercase tracking-wider" maxLength={12} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. DEMO1" />
            </Field>
            <button className="btn-primary mt-3 w-full" disabled={code.length < 4}>
              Join
            </button>
          </form>
          {drives.length > 0 && (
            <div className="card">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Briefcase aria-hidden className="h-4 w-4 text-teal" /> My drives
              </p>
              <ul className="space-y-2.5 text-sm">
                {drives.map((d) => (
                  <li key={d.slug}>
                    <Link href={`/drives/${d.slug}`} className="font-medium text-ink hover:text-teal">
                      {d.title}
                    </Link>
                    <span className="block text-xs text-ink-faint">
                      {d.org_name} · {d.status === 'withdrawn' ? 'withdrawn' : d.drive_status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="panel space-y-3 text-sm">
            <Link href="/system-check" className="flex items-center gap-2.5 font-medium text-ink hover:text-teal">
              <Gauge aria-hidden className="h-4 w-4 text-teal" /> Check your device before an exam
            </Link>
            <p className="flex items-center gap-2.5 text-ink">
              <Search aria-hidden className="h-4 w-4 text-teal" />
              <span>
                Looking for jobs?{' '}
                <Link href="/drives" className="link">
                  See open hiring drives
                </Link>
              </span>
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}

type Tab = 'open' | 'upcoming' | 'done';

const LEVELS: Record<string, { label: string; icon: LucideIcon }> = {
  L0: { label: 'Practice mode', icon: ClipboardCheck },
  L1: { label: 'Secure mode (full screen)', icon: MonitorCheck },
  L2: { label: 'Proctored (camera)', icon: Camera },
  L3: { label: 'Safe Exam Browser', icon: Lock },
  L4: { label: 'Test centre', icon: Building2 },
};

export default function ExamsPage() {
  return <CandidateShell title="My exams">{(c) => <MyExams examId={c.examId} />}</CandidateShell>;
}
