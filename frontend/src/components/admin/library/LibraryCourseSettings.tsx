// Admin → Course library → Course settings: everything the library knows about one course.
import React from 'react';
import { Panel, Loading, ErrorNote, OkNote, Btn, Field, TextInput, Select, Empty } from '@/components/admin/course/CourseAdminUi';
import { fetchAdminCourse, fetchAdminCourses } from '@/lib/coursesApi';
import { apiAssetUrl } from '@/lib/api';
import {
  addCourseChangelog,
  deleteCourseChangelog,
  fetchAdminAuthors,
  fetchAdminLibraryTree,
  fetchCourseLibrarySettings,
  markCourseReviewed,
  saveLessonSimpleSummary,
  updateCourseLibrarySettings,
  type AdminAuthor,
  type AdminTreeCategory,
  type CourseLibrarySettings,
} from '@/lib/libraryApi';
import type { UniversityMapping } from '@/types/library';

const TYPE_LABELS: Record<string, string> = {
  syllabus: 'University syllabus',
  skill: 'Skill course',
  career: 'Career & placement',
  exam_prep: 'Exam prep',
  short: 'Short course',
};
const AUDIENCE_LABELS: Record<string, string> = {
  school: 'School students',
  college: 'College students',
  professional: 'Working professionals',
  lifelong: 'Lifelong learners (any age)',
  teacher: 'Teachers',
};

const Chips: React.FC<{ options: { id: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; max?: number }> = ({ options, value, onChange, max }) => (
  <div className="flex flex-wrap gap-1.5">
    {options.map((o) => {
      const on = value.includes(o.id);
      return (
        <button
          key={o.id}
          type="button"
          aria-pressed={on}
          disabled={!on && !!max && value.length >= max}
          onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}
          className={`min-h-[34px] rounded-full border px-3 text-xs font-bold disabled:opacity-40 ${on ? 'border-[var(--brand-sky)] bg-[var(--brand-sky)] text-white' : 'border-line bg-card text-heading'}`}
        >
          {o.label}
        </button>
      );
    })}
  </div>
);

export const LibraryCourseSettings: React.FC<{ courseId: string; onCourseChange: (id: string) => void }> = ({ courseId, onCourseChange }) => {
  const [courses, setCourses] = React.useState<{ id: string; title: string }[]>([]);
  const [tree, setTree] = React.useState<AdminTreeCategory[]>([]);
  const [authors, setAuthors] = React.useState<AdminAuthor[]>([]);
  const [s, setS] = React.useState<CourseLibrarySettings | null>(null);
  const [cover, setCover] = React.useState('');
  const [lessons, setLessons] = React.useState<{ id: string; title: string; module: string; simple_summary: string }[]>([]);
  const [error, setError] = React.useState('');
  const [ok, setOk] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    fetchAdminCourses().then((r) => setCourses(r.courses.map((c) => ({ id: c.id, title: c.title })))).catch(() => undefined);
    fetchAdminLibraryTree().then((r) => setTree(r.categories)).catch(() => undefined);
    fetchAdminAuthors().then((r) => setAuthors(r.authors)).catch(() => undefined);
  }, []);

  React.useEffect(() => {
    if (!courseId) return;
    setS(null);
    setError('');
    setOk('');
    fetchCourseLibrarySettings(courseId)
      .then((r) => setS(r.settings))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
    fetchAdminCourse(courseId)
      .then((r: any) => {
        const c = r.course || r;
        setCover(c.thumbnail_url || '');
        setLessons(
          (c.modules || []).flatMap((m: any) =>
            (m.lessons || []).map((l: any) => ({ id: l.id, title: l.title, module: m.title, simple_summary: l.simple_summary || '' }))
          )
        );
      })
      .catch(() => undefined);
  }, [courseId]);

  const patch = (p: Partial<CourseLibrarySettings>) => setS((x) => (x ? { ...x, ...p } : x));

  const save = async () => {
    if (!s) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      const r = await updateCourseLibrarySettings(s.id, {
        category_id: s.category_id,
        subject_id: s.subject_id,
        secondary_subject_ids: s.secondary_subject_ids,
        course_type: s.course_type,
        audiences: s.audiences,
        university_map: s.university_map,
        author_ids: s.author_ids,
        reviewer_ids: s.reviewer_ids,
        cover_focus: s.cover_focus,
        trailer_url: s.trailer_url || '',
        showcase_rank: s.showcase_rank ?? '',
        free_preview_modules: s.free_preview_modules ?? 0,
        edition: s.edition || '',
        glossary: s.glossary,
      });
      setS(r.settings);
      setOk('Library settings saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const picker = (
    <Field label="Course">
      <Select value={courseId} onChange={(e) => onCourseChange(e.target.value)}>
        <option value="">Choose a course…</option>
        {courses.map((c) => (
          <option key={c.id} value={c.id}>
            {c.title}
          </option>
        ))}
      </Select>
    </Field>
  );

  if (!courseId) return <Panel title="Course settings">{picker}</Panel>;
  if (!s) return error ? <ErrorNote>{error}</ErrorNote> : <Loading label="Loading course settings" />;

  const cat = tree.find((c) => c.id === s.category_id);
  const allSubjects = tree.flatMap((c) => c.subjects.map((x) => ({ id: x.id, label: `${c.name} › ${x.name}` })));
  const authorOpts = authors.map((a) => ({ id: a.id, label: `${a.name}${a.public ? '' : ' (not public)'}` }));
  const setMap = (i: number, m: Partial<UniversityMapping>) =>
    patch({ university_map: s.university_map.map((x, k) => (k === i ? { ...x, ...m } : x)) });
  const focus = s.cover_focus || { x: 50, y: 50 };

  return (
    <div className="space-y-5">
      <Panel title="Course settings" subtitle={`/courses/${s.slug}`}>
        {picker}
      </Panel>

      <Panel title={`Quality: ${s.quality.score}/100`} subtitle={s.quality.publishable ? 'Meets the library bar.' : `Below the bar of ${s.quality_min}.`}>
        {s.quality.missing.length === 0 ? (
          <p className="text-sm text-emerald-800">Every blueprint item is complete.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {s.quality.missing.map((m) => (
              <li key={m.key} className="rounded-xl border border-line px-3 py-2 text-sm">
                <p className="font-semibold text-heading">
                  {m.label} <span className="text-xs font-normal text-muted">({Math.round(m.ratio * 100)}%)</span>
                </p>
                <p className="text-xs text-muted">{m.hint}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Place in the library">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Category">
            <Select value={s.category_id || ''} onChange={(e) => patch({ category_id: e.target.value, subject_id: null })}>
              <option value="">Choose…</option>
              {tree.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Subject">
            <Select value={s.subject_id || ''} onChange={(e) => patch({ subject_id: e.target.value })}>
              <option value="">Choose…</option>
              {(cat?.subjects || []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </Field>
          <Field label="Also list under (up to 3)" className="sm:col-span-2">
            <Chips options={allSubjects.filter((x) => x.id !== s.subject_id)} value={s.secondary_subject_ids} onChange={(v) => patch({ secondary_subject_ids: v })} max={3} />
          </Field>
          <Field label="Kind of course">
            <Select value={s.course_type || ''} onChange={(e) => patch({ course_type: e.target.value })}>
              <option value="">Choose…</option>
              {Object.entries(TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Edition" hint="e.g. AKTU 2026-27 syllabus"><TextInput value={s.edition || ''} onChange={(e) => patch({ edition: e.target.value })} /></Field>
          <Field label="Made for" className="sm:col-span-2">
            <Chips options={Object.entries(AUDIENCE_LABELS).map(([id, label]) => ({ id, label }))} value={s.audiences} onChange={(v) => patch({ audiences: v })} />
          </Field>
        </div>
      </Panel>

      <Panel title="People" subtitle="Only verified authors with consent appear publicly.">
        <div className="space-y-3">
          <Field label="Authors (byline order = click order)">
            {authorOpts.length ? <Chips options={authorOpts} value={s.author_ids} onChange={(v) => patch({ author_ids: v })} max={6} /> : <Empty>No authors yet — add them in the Courses tab.</Empty>}
          </Field>
          {(() => {
            // A chosen author who is not public is silently left off every
            // public page, so say so here, with the reason and the fix.
            const hidden = s.author_ids
              .map((id) => authors.find((a) => a.id === id))
              .filter((a): a is AdminAuthor => !!a && !a.public);
            if (!hidden.length) return null;
            return (
              <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <strong>Not shown on the site:</strong>{' '}
                {hidden
                  .map((a) => {
                    const why = [!a.verified && 'not verified', !a.consent_at && 'no consent date', a.hidden && 'hidden'].filter(Boolean).join(', ');
                    return `${a.name} (${why || 'not public'})`;
                  })
                  .join('; ')}
                . Fix it in Course library → Authors: tick Verified and set the consent date.
                {s.author_ids.length > 0 && hidden.length === s.author_ids.length && ' Until then the course page shows no author at all.'}
              </div>
            );
          })()}
          <Field label="Reviewed by (subject experts)">
            <Chips options={authorOpts} value={s.reviewer_ids} onChange={(v) => patch({ reviewer_ids: v })} max={6} />
          </Field>
        </div>
      </Panel>

      <Panel title="University papers this course covers">
        <div className="space-y-2">
          {s.university_map.map((m, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr_2fr_auto]">
              <TextInput placeholder="University" value={m.university} onChange={(e) => setMap(i, { university: e.target.value })} />
              <TextInput placeholder="Semester" type="number" value={m.semester ?? ''} onChange={(e) => setMap(i, { semester: e.target.value ? Number(e.target.value) : undefined })} />
              <TextInput placeholder="Code" value={m.code || ''} onChange={(e) => setMap(i, { code: e.target.value })} />
              <TextInput placeholder="Units covered" value={m.units || ''} onChange={(e) => setMap(i, { units: e.target.value })} />
              <Btn variant="danger" onClick={() => patch({ university_map: s.university_map.filter((_, k) => k !== i) })}>Remove</Btn>
            </div>
          ))}
          <Btn onClick={() => patch({ university_map: [...s.university_map, { university: '' }] })}>Add a university paper</Btn>
        </div>
      </Panel>

      <Panel title="Cover and trailer">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Cover focal point" hint={cover ? 'Click the part of the image that must never be cropped.' : 'Upload a cover in the Courses tab first.'}>
            {cover ? (
              <button
                type="button"
                onClick={(e) => {
                  const r = (e.currentTarget as HTMLButtonElement).getBoundingClientRect();
                  patch({ cover_focus: { x: Math.round(((e.clientX - r.left) / r.width) * 100), y: Math.round(((e.clientY - r.top) / r.height) * 100) } });
                }}
                className="relative block w-full overflow-hidden rounded-xl border border-line"
                aria-label="Set the cover focal point"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- admin preview */}
                <img src={apiAssetUrl(cover)} alt="" className="block w-full" />
                <span className="absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[var(--brand-sky)] shadow" style={{ left: `${focus.x}%`, top: `${focus.y}%` }} />
              </button>
            ) : (
              <p className="text-sm text-muted">No cover uploaded.</p>
            )}
          </Field>
          {cover && (
            <Field label="How cards will crop it (16:9)">
              <div className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- admin preview */}
                <img src={apiAssetUrl(cover)} alt="" className="aspect-video w-full rounded-xl object-cover" style={{ objectPosition: `${focus.x}% ${focus.y}%` }} />
                {/* eslint-disable-next-line @next/next/no-img-element -- admin preview */}
                <img src={apiAssetUrl(cover)} alt="" className="aspect-square w-24 rounded-xl object-cover" style={{ objectPosition: `${focus.x}% ${focus.y}%` }} />
              </div>
            </Field>
          )}
          <Field label="Trailer (YouTube URL, 60-90 sec)" className="sm:col-span-2">
            <TextInput value={s.trailer_url || ''} onChange={(e) => patch({ trailer_url: e.target.value })} placeholder="https://youtu.be/…" />
          </Field>
          <Field label="Place on the /courses bookshelf (1 shows first; leave empty to keep it off)" className="sm:col-span-2">
            <TextInput
              type="number"
              min={1}
              max={99}
              inputMode="numeric"
              value={s.showcase_rank ?? ''}
              onChange={(e) => patch({ showcase_rank: e.target.value === '' ? null : Math.max(1, Math.floor(Number(e.target.value)) || 1) })}
              placeholder="Not on the shelf"
            />
          </Field>
          <Field label="Free preview on a paid course: first N modules (0 = none)" className="sm:col-span-2">
            <TextInput
              type="number"
              min={0}
              max={20}
              inputMode="numeric"
              value={s.free_preview_modules ?? 0}
              onChange={(e) => patch({ free_preview_modules: Math.max(0, Math.floor(Number(e.target.value)) || 0) })}
            />
          </Field>
        </div>
      </Panel>

      <Panel title="Glossary" subtitle="Hard words and a one-line meaning. Each lesson lists the ones it uses.">
        <div className="space-y-2">
          {s.glossary.map((g, i) => (
            <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_3fr_auto]">
              <TextInput placeholder="Word" value={g.term} onChange={(e) => patch({ glossary: s.glossary.map((x, k) => (k === i ? { ...x, term: e.target.value } : x)) })} />
              <TextInput placeholder="Meaning in one simple line" value={g.meaning} onChange={(e) => patch({ glossary: s.glossary.map((x, k) => (k === i ? { ...x, meaning: e.target.value } : x)) })} />
              <Btn variant="danger" onClick={() => patch({ glossary: s.glossary.filter((_, k) => k !== i) })}>Remove</Btn>
            </div>
          ))}
          <Btn onClick={() => patch({ glossary: [...s.glossary, { term: '', meaning: '' }] })}>Add a word</Btn>
        </div>
      </Panel>

      {error && <ErrorNote>{error}</ErrorNote>}
      {ok && <OkNote>{ok}</OkNote>}
      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" busy={busy} onClick={save}>Save library settings</Btn>
        <Btn
          onClick={async () => {
            try {
              const r = await markCourseReviewed(s.id);
              setS(r.settings);
              setOk('Marked as reviewed today. The course page now shows this month as "Updated".');
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not save');
            }
          }}
        >
          Content reviewed today
        </Btn>
        {s.last_reviewed_at && <span className="self-center text-xs text-muted">Last reviewed {new Date(s.last_reviewed_at).toLocaleDateString('en-IN')}</span>}
      </div>

      <ChangelogPanel s={s} onChange={setS} />
      <SummariesPanel lessons={lessons} onChange={setLessons} />
    </div>
  );
};

const ChangelogPanel: React.FC<{ s: CourseLibrarySettings; onChange: (s: CourseLibrarySettings) => void }> = ({ s, onChange }) => {
  const [note, setNote] = React.useState('');
  return (
    <Panel title="Corrections log" subtitle="Shown on the course page. Write what changed, in plain words.">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="What changed" className="min-w-[260px] flex-1"><TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="Fixed the answer in Lesson 4, example 2" /></Field>
        <Btn disabled={note.trim().length < 4} onClick={async () => { const r = await addCourseChangelog(s.id, note); onChange(r.settings); setNote(''); }}>Add</Btn>
      </div>
      {s.changelog.length > 0 && (
        <ul className="mt-3 divide-y divide-[var(--border-subtle)] text-sm">
          {s.changelog.map((c, i) => (
            <li key={`${c.date}-${i}`} className="flex items-center justify-between gap-3 py-1.5">
              <span><b>{new Date(c.date).toLocaleDateString('en-IN')}</b> {c.note}</span>
              <button type="button" className="text-xs font-bold text-red-700 hover:underline" onClick={async () => { const r = await deleteCourseChangelog(s.id, i); onChange(r.settings); }}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

const SummariesPanel: React.FC<{
  lessons: { id: string; title: string; module: string; simple_summary: string }[];
  onChange: (l: { id: string; title: string; module: string; simple_summary: string }[]) => void;
}> = ({ lessons, onChange }) => {
  const [saved, setSaved] = React.useState<Record<string, 'ok' | 'err'>>({});
  if (!lessons.length) return null;
  const done = lessons.filter((l) => l.simple_summary.trim()).length;
  return (
    <Panel title={`"In simple words" — ${done} of ${lessons.length} lessons`} subtitle="2-3 plain lines at the top of each lesson. Write it so a 12-year-old or an 80-year-old can follow.">
      <ul className="space-y-3">
        {lessons.map((l, i) => (
          <li key={l.id}>
            <p className="text-xs text-muted">{l.module}</p>
            <p className="text-sm font-bold text-heading">{l.title}</p>
            <div className="mt-1 flex gap-2">
              <textarea
                value={l.simple_summary}
                onChange={(e) => onChange(lessons.map((x, k) => (k === i ? { ...x, simple_summary: e.target.value } : x)))}
                rows={2}
                maxLength={600}
                className="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm"
              />
              <Btn
                onClick={async () => {
                  try {
                    await saveLessonSimpleSummary(l.id, l.simple_summary);
                    setSaved((s) => ({ ...s, [l.id]: 'ok' }));
                  } catch {
                    setSaved((s) => ({ ...s, [l.id]: 'err' }));
                  }
                }}
              >
                {saved[l.id] === 'ok' ? 'Saved' : saved[l.id] === 'err' ? 'Retry' : 'Save'}
              </Btn>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
};
