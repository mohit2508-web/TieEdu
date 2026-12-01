// Admin → Course library → Quality: every course's blueprint score, worst first.
import React from 'react';
import { Panel, Loading, ErrorNote, Pill } from '@/components/admin/course/CourseAdminUi';
import { fetchLibraryQuality, type QualityRow } from '@/lib/libraryApi';

export const LibraryQuality: React.FC<{ onOpenCourse: (id: string) => void }> = ({ onOpenCourse }) => {
  const [rows, setRows] = React.useState<QualityRow[] | null>(null);
  const [min, setMin] = React.useState(70);
  const [error, setError] = React.useState('');
  const [openId, setOpenId] = React.useState<string | null>(null);
  React.useEffect(() => {
    fetchLibraryQuality()
      .then((r) => {
        setRows(r.courses);
        setMin(r.min);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!rows) return <Loading label="Scoring courses" />;
  const below = rows.filter((r) => r.score < min).length;

  return (
    <Panel
      title="Quality bar"
      subtitle={`Each course is scored out of 100 against the library blueprint. A draft below ${min} cannot be published without a written reason. ${below} of ${rows.length} courses are below the bar.`}
    >
      <ul className="divide-y divide-[var(--border-subtle)]">
        {rows.map((r) => (
          <li key={r.id} className="py-3">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-xl text-base font-extrabold tabular-nums ${
                  r.score >= min ? 'bg-emerald-50 text-emerald-800' : r.score >= 50 ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-800'
                }`}
              >
                {r.score}
              </span>
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => onOpenCourse(r.id)} className="text-left font-bold text-heading hover:text-link hover:underline">
                  {r.title}
                </button>
                <p className="text-xs text-muted">
                  {r.category || 'No category'} · {r.missing.length} item{r.missing.length === 1 ? '' : 's'} to finish
                  {r.publish_override_reason ? ` · published with reason: “${r.publish_override_reason}”` : ''}
                </p>
              </div>
              {r.published ? <Pill tone="green">Live</Pill> : <Pill tone="amber">Draft</Pill>}
              {r.missing.length > 0 && (
                <button type="button" onClick={() => setOpenId(openId === r.id ? null : r.id)} className="text-xs font-bold text-link hover:underline">
                  {openId === r.id ? 'Hide' : 'What is missing'}
                </button>
              )}
            </div>
            {openId === r.id && (
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {r.missing.map((m) => (
                  <li key={m.key} className="rounded-xl border border-line bg-card px-3 py-2 text-sm">
                    <p className="font-semibold text-heading">
                      {m.label} <span className="text-xs font-normal text-muted">({Math.round(m.ratio * 100)}% · worth {m.weight})</span>
                    </p>
                    <p className="text-xs text-muted">{m.hint}</p>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
};
