import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDate, inputCls } from '@/components/hq/HqShell';
import { ProgrammeSummary, hqDownload, hqGet, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Colleges (plan §4.4): every Fellowship programme in my scope with its
 * stage, checklist progress and enrolment funnel. The programme head starts
 * new programmes here; the College Advisor named must already hold a College
 * Advisor grant for that college (People and access).
 */

const NewProgramme: React.FC<{ onCreated: (id: string) => void }> = ({ onCreated }) => {
  const [colleges, setColleges] = useState<Array<{ college_id: string; name: string }>>([]);
  const [collegeId, setCollegeId] = useState('');
  const [newName, setNewName] = useState('');
  const [cohort, setCohort] = useState('');
  const [advisor, setAdvisor] = useState('');
  const [test, setTest] = useState('');
  const [labStart, setLabStart] = useState('');
  const [labEnd, setLabEnd] = useState('');
  const [branches, setBranches] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    hqGet<{ colleges: Array<{ college_id: string; name: string }> }>('/programmes/colleges')
      .then((r) => setColleges(r.colleges))
      .catch((e) => setError(e.message));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await hqPost<{ programme: { programme_id: string } }>('/programmes', {
        college_id: collegeId && collegeId !== '__new' ? collegeId : undefined,
        new_college: collegeId === '__new' ? { name: newName } : undefined,
        cohort_label: cohort,
        advisor_email: advisor,
        test_date: test || null,
        lab_start: labStart || null,
        lab_end: labEnd || null,
        branches: branches
          .split(/[,\n]/)
          .map((b) => b.trim())
          .filter(Boolean),
      });
      onCreated(r.programme.programme_id);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Start a programme">
      <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="text-sm font-semibold text-heading">
          College
          <select className={`${inputCls} mt-1`} value={collegeId} onChange={(e) => setCollegeId(e.target.value)} required>
            <option value="" disabled>
              Choose a college
            </option>
            {colleges.map((c) => (
              <option key={c.college_id} value={c.college_id}>
                {c.name}
              </option>
            ))}
            <option value="__new">A new college…</option>
          </select>
        </label>
        {collegeId === '__new' ? (
          <label className="text-sm font-semibold text-heading">
            New college name
            <input className={`${inputCls} mt-1`} value={newName} onChange={(e) => setNewName(e.target.value)} required maxLength={160} />
          </label>
        ) : (
          <span className="hidden md:block" />
        )}
        <label className="text-sm font-semibold text-heading">
          Cohort name
          <input className={`${inputCls} mt-1`} value={cohort} onChange={(e) => setCohort(e.target.value)} required maxLength={80} placeholder="Final year 2026-27" />
        </label>
        <label className="text-sm font-semibold text-heading">
          College Advisor email
          <input className={`${inputCls} mt-1`} type="email" value={advisor} onChange={(e) => setAdvisor(e.target.value)} required />
        </label>
        <label className="text-sm font-semibold text-heading">
          Entry test date
          <input className={`${inputCls} mt-1`} type="date" value={test} onChange={(e) => setTest(e.target.value)} />
        </label>
        <label className="text-sm font-semibold text-heading">
          Lab starts
          <input className={`${inputCls} mt-1`} type="date" value={labStart} onChange={(e) => setLabStart(e.target.value)} />
        </label>
        <label className="text-sm font-semibold text-heading">
          Lab ends
          <input className={`${inputCls} mt-1`} type="date" value={labEnd} onChange={(e) => setLabEnd(e.target.value)} />
        </label>
        <label className="text-sm font-semibold text-heading">
          Branches (comma separated, as in the roll list)
          <input className={`${inputCls} mt-1`} value={branches} onChange={(e) => setBranches(e.target.value)} placeholder="B.Tech CSE, B.Tech ECE" />
        </label>
        <p className="md:col-span-2 text-xs text-[--text-muted]">
          The 11-step onboarding checklist is created with due dates counted back from the test date, owned by the College Advisor. Dates can be set later.
        </p>
        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className="btn btn-primary px-5 text-sm focus-ring">
            {busy ? 'Creating…' : 'Create programme'}
          </button>
          <ErrorNote message={error} />
        </div>
      </form>
    </Panel>
  );
};

const CollegesBody: React.FC = () => {
  const { can } = useHq();
  const [list, setList] = useState<ProgrammeSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  const load = useCallback(async () => {
    try {
      setList((await hqGet<{ programmes: ProgrammeSummary[] }>('/programmes')).programmes);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PageTitle
        title="Colleges"
        lead="Each college runs one programme per cohort. The checklist gates every stage: nothing opens until the steps before it are done."
        action={
          <span className="flex gap-2">
            {can('hq.dashboard.read') && (
              <button onClick={() => hqDownload('/reports/national.csv', 'fellowship-national.csv').catch((e) => setError(e.message))} className="btn btn-ghost px-4 text-sm focus-ring">
                National export (CSV)
              </button>
            )}
            {can('hq.colleges.write') && (
              <button onClick={() => setShowNew((v) => !v)} className="btn btn-primary px-4 text-sm focus-ring">
                {showNew ? 'Close' : 'Start a programme'}
              </button>
            )}
          </span>
        }
      />
      <ErrorNote message={error} />
      <div className="space-y-5">
        {showNew && (
          <NewProgramme
            onCreated={(id) => {
              window.location.href = `/hq/colleges/${id}`;
            }}
          />
        )}
        {!list ? (
          <Empty>Loading…</Empty>
        ) : list.length === 0 ? (
          <Panel>
            <Empty>No programmes in your scope yet.</Empty>
          </Panel>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {list.map((p) => (
              <Link key={p.programme_id} href={`/hq/colleges/${p.programme_id}`} className="block rounded-2xl border border-line bg-[var(--bg-surface)] p-5 hover:border-signal focus-ring">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-lg font-bold text-heading truncate">{p.college_name}</p>
                    <p className="text-sm text-[--text-muted]">{p.cohort_label}</p>
                  </div>
                  <StatusPill status={p.stage} />
                </div>
                <dl className="grid grid-cols-4 gap-2 mt-4 text-center">
                  {[
                    ['Listed', p.counts.listed],
                    ['Registered', p.counts.registered],
                    ['Booked', p.counts.booked],
                    ['To check', p.counts.requests],
                  ].map(([k, v]) => (
                    <div key={k as string}>
                      <dd className="font-display text-xl font-bold text-heading tabular-nums">{v as number}</dd>
                      <dt className="text-xs text-[--text-muted]">{k}</dt>
                    </div>
                  ))}
                </dl>
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-[--text-muted] mb-1">
                    <span>
                      Checklist {p.steps_done} of {p.steps_total}
                    </span>
                    {p.steps_overdue > 0 && <span className="font-bold text-danger">{p.steps_overdue} overdue</span>}
                  </div>
                  <div className="h-2 rounded-full bg-surface-hover overflow-hidden" role="progressbar" aria-valuenow={p.steps_done} aria-valuemin={0} aria-valuemax={p.steps_total}>
                    <div className="h-full bg-signal" style={{ width: `${p.steps_total ? (100 * p.steps_done) / p.steps_total : 0}%` }} />
                  </div>
                </div>
                <p className="text-xs text-[--text-muted] mt-3">
                  Advisor {p.advisor_email} · Test {fmtDate(p.test_date)} · Lab {fmtDate(p.lab_start)}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

export default function HqCollegesPage() {
  return (
    <HqPage title="Colleges">
      <CollegesBody />
    </HqPage>
  );
}
