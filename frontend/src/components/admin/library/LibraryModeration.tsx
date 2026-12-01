// Admin → Course library → Reports and Q&A moderation (COURSE_LIBRARY_PLAN.md §10.3, §10.6).
import React from 'react';
import { Panel, Loading, ErrorNote, Btn, Pill, Empty, TextInput } from '@/components/admin/course/CourseAdminUi';
import {
  deleteQuestion,
  fetchAdminQuestions,
  fetchAdminReports,
  moderateAnswer,
  moderateQuestion,
  resolveAdminReport,
  type AdminQaQuestion,
  type AdminReport,
} from '@/lib/communityApi';

const FilterBar: React.FC<{ value: string; options: [string, string][]; onChange: (v: string) => void }> = ({ value, options, onChange }) => (
  <div className="mb-4 flex flex-wrap gap-1.5">
    {options.map(([k, l]) => (
      <button
        key={k}
        type="button"
        aria-pressed={value === k}
        onClick={() => onChange(k)}
        className={`min-h-[34px] rounded-full border px-3 text-xs font-bold ${value === k ? 'border-[var(--brand-sky)] bg-[var(--brand-sky)] text-white' : 'border-line bg-card text-heading'}`}
      >
        {l}
      </button>
    ))}
  </div>
);

export const LibraryReports: React.FC = () => {
  const [status, setStatus] = React.useState('open');
  const [rows, setRows] = React.useState<AdminReport[] | null>(null);
  const [error, setError] = React.useState('');
  const load = React.useCallback(() => {
    setRows(null);
    fetchAdminReports(status)
      .then((r) => setRows(r.reports))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, [status]);
  React.useEffect(load, [load]);

  return (
    <Panel title="Mistake reports" subtitle="From the “Report a mistake” button on courses and lessons. Fixing one can add a public line to the course's corrections log.">
      <FilterBar value={status} onChange={setStatus} options={[['open', 'Open'], ['fixed', 'Fixed'], ['dismissed', 'Dismissed'], ['all', 'All']]} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {!rows ? (
        <Loading label="Loading reports" />
      ) : rows.length === 0 ? (
        <Empty>No reports here.</Empty>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {rows.map((r) => (
            <ReportRow key={r.id} r={r} onDone={load} />
          ))}
        </ul>
      )}
    </Panel>
  );
};

const ReportRow: React.FC<{ r: AdminReport; onDone: () => void }> = ({ r, onDone }) => {
  const [log, setLog] = React.useState('');
  const act = async (status: string) => {
    await resolveAdminReport(r.id, { status, changelog_note: status === 'fixed' ? log : undefined });
    onDone();
  };
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={r.kind === 'mistake' ? 'red' : 'amber'}>{r.kind}</Pill>
        <span className="font-bold text-heading">{r.course_title}</span>
        {r.lesson_title && <span className="text-sm text-muted">› {r.lesson_title}</span>}
        <span className="ml-auto text-xs text-muted">{new Date(r.created_at).toLocaleString('en-IN')}</span>
      </div>
      <p className="mt-1.5 whitespace-pre-line text-sm text-body">{r.message}</p>
      {r.status === 'open' ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TextInput className="max-w-md" value={log} onChange={(e) => setLog(e.target.value)} placeholder="Corrections log line (optional, public)" />
          <Btn variant="primary" onClick={() => act('fixed')}>Fixed</Btn>
          <Btn onClick={() => act('dismissed')}>Dismiss</Btn>
        </div>
      ) : (
        <p className="mt-1 text-xs text-muted">
          {r.status}
          {r.resolution_note ? ` — ${r.resolution_note}` : ''} · <button type="button" className="font-bold text-link" onClick={() => act('open')}>Reopen</button>
        </p>
      )}
    </li>
  );
};

export const LibraryQa: React.FC = () => {
  const [filter, setFilter] = React.useState('reported');
  const [rows, setRows] = React.useState<AdminQaQuestion[] | null>(null);
  const [error, setError] = React.useState('');
  const load = React.useCallback(() => {
    setRows(null);
    fetchAdminQuestions(filter)
      .then((r) => setRows(r.questions))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, [filter]);
  React.useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    }
  };

  return (
    <Panel title="Lesson Q&A" subtitle="Three reports from different learners hide a post automatically until you look at it.">
      <FilterBar value={filter} onChange={setFilter} options={[['reported', 'Reported'], ['hidden', 'Hidden'], ['unanswered', 'Unanswered'], ['all', 'All']]} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {!rows ? (
        <Loading label="Loading questions" />
      ) : rows.length === 0 ? (
        <Empty>Nothing here.</Empty>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {rows.map((q) => (
            <li key={q.id} className="py-3">
              <p className="text-xs text-muted">
                {q.course_title}
                {q.lesson_title ? ` › ${q.lesson_title}` : ''} · {q.user_name} · {new Date(q.created_at).toLocaleDateString('en-IN')}
              </p>
              <p className="mt-1 text-sm font-semibold text-heading">
                {q.body} {q.hidden && <Pill tone="amber">Hidden</Pill>} {q.report_count > 0 && <Pill tone="red">{q.report_count} reports</Pill>}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <Btn onClick={() => run(() => moderateQuestion(q.id, { hidden: !q.hidden, clear_reports: q.hidden }))}>{q.hidden ? 'Restore' : 'Hide'}</Btn>
                {q.report_count > 0 && <Btn onClick={() => run(() => moderateQuestion(q.id, { clear_reports: true }))}>Clear reports</Btn>}
                <Btn variant="danger" onClick={() => window.confirm('Delete this question and its answers?') && void run(() => deleteQuestion(q.id))}>Delete</Btn>
              </div>
              {q.answers.length > 0 && (
                <ul className="mt-2 space-y-2 border-l-2 border-line pl-3">
                  {q.answers.map((a) => (
                    <li key={a.id} className="text-sm">
                      <span className="font-bold text-heading">{a.user_name}</span>
                      {a.is_author && <Pill tone="green">Author</Pill>} {a.pinned && <Pill tone="green">Pinned</Pill>} {a.hidden && <Pill tone="amber">Hidden</Pill>}{' '}
                      {a.report_count > 0 && <Pill tone="red">{a.report_count} reports</Pill>}
                      <p className="text-body">{a.body}</p>
                      <div className="mt-1 flex gap-2">
                        <Btn onClick={() => run(() => moderateAnswer(a.id, { hidden: !a.hidden, clear_reports: a.hidden }))}>{a.hidden ? 'Restore' : 'Hide'}</Btn>
                        <Btn onClick={() => run(() => moderateAnswer(a.id, { pinned: !a.pinned }))}>{a.pinned ? 'Unpin' : 'Pin as FAQ'}</Btn>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};
