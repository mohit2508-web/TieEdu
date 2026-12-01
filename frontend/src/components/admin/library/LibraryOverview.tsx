// Admin → Course library → Overview: real numbers, coverage map, drop-off, searches.
import React from 'react';
import { Panel, Loading, ErrorNote, Empty } from '@/components/admin/course/CourseAdminUi';
import { fetchLibraryAnalytics, type LibraryAnalytics, type LibraryRoll } from '@/lib/libraryApi';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const pct = (n: number | null) => (n === null ? '—' : `${n}%`);

const Stat: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="rounded-2xl border border-line bg-card px-4 py-3">
    <p className="text-xs font-bold uppercase tracking-widest text-muted">{label}</p>
    <p className="mt-1 text-2xl font-extrabold text-heading tabular-nums">{value}</p>
  </div>
);

const RollTable: React.FC<{ rows: (LibraryRoll & { id: string; name: string; public?: boolean })[]; nameLabel: string }> = ({ rows, nameLabel }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[640px] text-left text-sm">
      <thead className="text-xs uppercase tracking-wider text-muted">
        <tr>
          <th className="py-2 pr-3">{nameLabel}</th>
          <th className="py-2 pr-3 text-right">Courses</th>
          <th className="py-2 pr-3 text-right">Enrolled</th>
          <th className="py-2 pr-3 text-right">Completed</th>
          <th className="py-2 pr-3 text-right">Completion</th>
          <th className="py-2 pr-3 text-right">Rating</th>
          <th className="py-2 text-right">Revenue</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="border-t border-line">
            <td className="py-2 pr-3 font-semibold text-heading">
              {r.name}
              {r.public === false && <span className="ml-2 text-xs font-bold text-amber-700">not public</span>}
            </td>
            <td className="py-2 pr-3 text-right tabular-nums">{r.courses}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{r.enrolled}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{r.completed}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{pct(r.completion_percent)}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{r.rating_avg ?? '—'}</td>
            <td className="py-2 text-right tabular-nums">{inr(r.revenue_inr)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const LibraryOverview: React.FC<{ onOpenCourse: (id: string) => void }> = ({ onOpenCourse }) => {
  const [data, setData] = React.useState<LibraryAnalytics | null>(null);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    fetchLibraryAnalytics()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Loading label="Loading library analytics" />;
  const maxCell = Math.max(1, ...data.coverage.flatMap((c) => c.levels.map((l) => l.count)));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Published courses" value={data.totals.courses} />
        <Stat label="Enrolments" value={data.totals.enrolled.toLocaleString('en-IN')} />
        <Stat label="Completions" value={data.totals.completed.toLocaleString('en-IN')} />
        <Stat label="Completion rate" value={pct(data.totals.completion_percent)} />
        <Stat label="Avg rating" value={data.totals.rating_avg ?? '—'} />
        <Stat label="Course revenue" value={inr(data.totals.revenue_inr)} />
      </div>

      <Panel title="Coverage map" subtitle="Published courses per category and level. Empty cells are the gaps to fill next.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="py-2 pr-3 text-left">Category</th>
                <th className="py-2 px-2">Beginner</th>
                <th className="py-2 px-2">Intermediate</th>
                <th className="py-2 px-2">Advanced</th>
                <th className="py-2 pl-3 text-left">Subjects with no course</th>
              </tr>
            </thead>
            <tbody>
              {data.coverage.map((c) => (
                <tr key={c.category.id} className="border-t border-line">
                  <td className="py-2 pr-3 font-semibold text-heading">
                    <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: c.category.accent }} />
                    {c.category.name}
                  </td>
                  {c.levels.map((l) => (
                    <td key={l.level} className="px-2 py-1.5 text-center">
                      <span
                        className={`inline-flex h-9 w-14 items-center justify-center rounded-lg text-sm font-bold tabular-nums ${l.count === 0 ? 'border border-dashed border-red-300 text-red-700' : 'text-white'}`}
                        style={l.count ? { background: c.category.accent, opacity: 0.35 + 0.65 * (l.count / maxCell) } : undefined}
                        title={`${l.count} ${l.level} course(s)`}
                      >
                        {l.count}
                      </span>
                    </td>
                  ))}
                  <td className="py-2 pl-3 text-xs text-muted">
                    {c.subjects.filter((s) => s.count === 0).map((s) => s.name).join(', ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="By category">
        <RollTable rows={data.by_category} nameLabel="Category" />
      </Panel>
      <Panel title="By subject">{data.by_subject.length ? <RollTable rows={data.by_subject} nameLabel="Subject" /> : <Empty>No subjects with courses yet.</Empty>}</Panel>
      <Panel title="By author">
        {data.by_author.length ? <RollTable rows={data.by_author} nameLabel="Author" /> : <Empty>No courses have an author assigned yet.</Empty>}
      </Panel>

      <Panel title="Courses" subtitle="Where learners stop: the first lesson each unfinished learner has not completed.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="py-2 pr-3">Course</th>
                <th className="py-2 pr-3 text-right">Enrolled</th>
                <th className="py-2 pr-3 text-right">Completion</th>
                <th className="py-2 pr-3 text-right">Avg progress</th>
                <th className="py-2 pr-3 text-right">Rating</th>
                <th className="py-2">Most learners stop at</th>
              </tr>
            </thead>
            <tbody>
              {data.courses.map((c) => (
                <tr key={c.id} className="border-t border-line align-top">
                  <td className="py-2 pr-3">
                    <button type="button" onClick={() => onOpenCourse(c.id)} className="text-left font-semibold text-link hover:underline">
                      {c.title}
                    </button>
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{c.enrolled}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{pct(c.completion_percent)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{pct(c.avg_progress_percent)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{c.rating_avg === null ? '—' : `${c.rating_avg} (${c.rating_count})`}</td>
                  <td className="py-2 text-xs text-body">
                    {c.drop_off.length
                      ? c.drop_off.map((d) => (
                          <span key={d.lesson_id} className="block">
                            {d.title} <span className="text-muted">({d.learners})</span>
                          </span>
                        ))
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Searches with no result" subtitle="What learners looked for and did not find — the list of what to build next.">
          {data.searches.no_result.length ? (
            <ul className="divide-y divide-[var(--border-subtle)] text-sm">
              {data.searches.no_result.map((s) => (
                <li key={s.q} className="flex justify-between gap-3 py-1.5">
                  <span className="font-semibold text-heading">{s.q}</span>
                  <span className="tabular-nums text-muted">{s.zero}×</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No empty searches recorded yet.</Empty>
          )}
        </Panel>
        <Panel title="Top searches">
          {data.searches.top.length ? (
            <ul className="divide-y divide-[var(--border-subtle)] text-sm">
              {data.searches.top.map((s) => (
                <li key={s.q} className="flex justify-between gap-3 py-1.5">
                  <span className="font-semibold text-heading">{s.q}</span>
                  <span className="tabular-nums text-muted">{s.count}×</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No searches recorded yet.</Empty>
          )}
        </Panel>
      </div>
    </div>
  );
};
