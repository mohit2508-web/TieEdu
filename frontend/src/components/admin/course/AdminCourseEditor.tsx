import React, { useState } from 'react';
import { Plus, Trash2, ChevronRight, ChevronDown, Copy, ArrowUp, ArrowDown } from 'lucide-react';
import type { AdminCourseForEditor, AdminLesson } from '@/types';
import {
  addModule,
  updateModule,
  deleteModule,
  reorderModules,
  addLesson,
  deleteLesson,
  reorderLessons,
  duplicateAdminCourse,
  deleteAdminCourse,
  setReadinessExamPortal,
} from '@/lib/coursesApi';
import { Btn, Field, TextInput, TextArea, Toggle, ErrorNote, Pill, Loading } from './CourseAdminUi';
import { AdminLessonEditor } from './AdminLessonEditor';
import { ModuleTestEditor } from './ModuleTestEditor';

/**
 * Course structure editor: course metadata, the module tree, and the selected
 * lesson's content.
 *
 * Structural changes (add/rename/reorder/delete) are saved immediately because
 * they each hit their own endpoint. Lesson *content* is edited in a draft and
 * saved explicitly, so a half-written lesson never lands in the database.
 */
export const AdminCourseEditor: React.FC<{
  course: AdminCourseForEditor;
  onChanged: () => Promise<void> | void;
  onBack: () => void;
}> = ({ course, onChanged, onBack }) => {
  const [openModules, setOpenModules] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((course.modules || []).map((m, i) => [m.id, i === 0]))
  );
  const [selectedLesson, setSelectedLesson] = useState<{ moduleId: string; lesson: AdminLesson } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newModule, setNewModule] = useState('');

  const run = async (fn: () => Promise<any>, after?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await onChanged();
      after?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That change could not be saved');
    } finally {
      setBusy(false);
    }
  };

  const createModule = () => {
    const title = newModule.trim();
    if (title.length < 2) {
      setError('Module title is required.');
      return;
    }
    run(() => addModule(course.id, { title }), () => setNewModule(''));
  };

  const moveModule = (index: number, dir: -1 | 1) => {
    const ids = (course.modules || []).map((m) => m.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    run(() => reorderModules(course.id, ids));
  };

  const moveLesson = (moduleId: string, index: number, dir: -1 | 1) => {
    const mod = (course.modules || []).find((m) => m.id === moduleId);
    if (!mod) return;
    const ids = (mod.lessons || []).map((l) => l.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    run(() => reorderLessons(moduleId, ids));
  };

  const dropModule = (id: string) => {
    if (!window.confirm('Delete this module and every lesson in it? Learner progress on those lessons is kept but the lessons disappear from the course.')) {
      return;
    }
    run(() => deleteModule(id), () => setSelectedLesson(null));
  };

  const dropLesson = (id: string) => {
    if (!window.confirm('Delete this lesson? The certificates already issued keep their lesson count, so a revoked course will not re-certify.')) {
      return;
    }
    run(() => deleteLesson(id), () => setSelectedLesson(null));
  };

  const addNewLesson = (moduleId: string) => {
    run(() => addLesson(moduleId, { title: 'New lesson', summary: '', duration_minutes: 10 }));
  };

  const selected = selectedLesson && (course.modules || []).find((m) => m.id === selectedLesson.moduleId)?.lessons
    .find((l) => l.id === selectedLesson.lesson.id)
    ? selectedLesson
    : null;

  if (selected) {
    const mod = (course.modules || []).find((m) => m.id === selected!.moduleId)!;
    return (
      <div className="space-y-4">
        <button
          onClick={() => setSelectedLesson(null)}
          className="text-xs font-bold text-link hover:underline flex items-center gap-1"
        >
          <ChevronRight className="w-3.5 h-3.5" /> Back to {mod.title}
        </button>
        <div>
          <h2 className="text-lg font-extrabold text-heading tracking-tight">{selected.lesson.title}</h2>
          <p className="text-xs text-text-light font-mono mt-0.5">{selected.lesson.id}</p>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <AdminLessonEditor lesson={selected.lesson} courseSlug={course.slug} onSaved={onChanged} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <button onClick={onBack} className="text-xs font-bold text-link hover:underline">
            ← All courses
          </button>
          <h2 className="text-lg font-extrabold text-heading tracking-tight mt-1">{course.title}</h2>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {course.published ? <Pill tone="green">Published</Pill> : <Pill tone="amber">Draft</Pill>}
            <Pill>{course.level}</Pill>
            <Pill>{course.stats.lesson_count} lessons</Pill>
            <Pill>{course.stats.quiz_count} quizzes</Pill>
            {course.certificate_eligible ? <Pill tone="green">Certificate</Pill> : <Pill>No certificate</Pill>}
          </div>
        </div>
        <div className="flex gap-2">
          <Btn onClick={() => run(() => duplicateAdminCourse(course.id))} busy={busy} title="Creates an unpublished copy">
            <Copy className="w-3.5 h-3.5" /> Duplicate
          </Btn>
          <Btn
            variant="danger"
            busy={busy}
            onClick={() => {
              if (window.confirm(`Delete "${course.title}"? Issued certificates stay verifiable but the course is gone.`)) {
                run(() => deleteAdminCourse(course.id), onBack);
              }
            }}
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </Btn>
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      {/*
        Publishing is the whole visibility switch, so state plainly what is
        still missing rather than letting an empty course go live.
      */}
      {(course as any).readiness && <ReadinessPortalPanel course={course} />}

      {course.published && course.stats.lesson_count === 0 && (
        <ErrorNote>
          This course is published but has no lessons. Students can see it and enrol in nothing.
        </ErrorNote>
      )}

      <div className="space-y-2.5">
        {(course.modules || []).map((m, mi) => {
          const open = openModules[m.id];
          return (
            <div key={m.id} className="rounded-xl border border-line bg-white overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3 bg-paper border-b border-line">
                <button
                  onClick={() => setOpenModules({ ...openModules, [m.id]: !open })}
                  className="text-text-light hover:text-heading"
                >
                  {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <input
                    defaultValue={m.title}
                    onBlur={(e) => {
                      const t = e.target.value.trim();
                      if (t && t !== m.title) run(() => updateModule(m.id, { title: t }));
                    }}
                    className="w-full bg-transparent text-sm font-bold text-heading outline-none focus:bg-white focus:px-2 focus:py-0.5 focus:rounded"
                  />
                  <p className="text-xs text-text-light px-2">
                    {m.lessons?.length || 0} lessons
                    {m.test ? ` · test (${m.test.bank?.length || 0} questions)` : ''}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Btn onClick={() => moveModule(mi, -1)} disabled={mi === 0} title="Move up">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </Btn>
                  <Btn onClick={() => moveModule(mi, 1)} disabled={mi === (course.modules || []).length - 1} title="Move down">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </Btn>
                  <Btn onClick={() => addNewLesson(m.id)} title="Add lesson">
                    <Plus className="w-3.5 h-3.5" />
                  </Btn>
                  <Btn variant="danger" onClick={() => dropModule(m.id)} title="Delete module">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Btn>
                </div>
              </div>

              {open && (
                <div className="p-3 space-y-1.5">
                  {(m.lessons || []).length === 0 && (
                    <p className="text-xs text-text-light px-2 py-2">No lessons in this module yet.</p>
                  )}
                  {(m.lessons || []).map((l, li) => (
                    <div
                      key={l.id}
                      className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 hover:border-signal/40"
                    >
                      <span className="text-xs font-mono text-text-light w-5">{li + 1}</span>
                      <button
                        onClick={() => setSelectedLesson({ moduleId: m.id, lesson: l })}
                        className="flex-1 text-left min-w-0"
                      >
                        <span className="block text-sm font-bold text-heading truncate">{l.title}</span>
                        <span className="block text-xs text-text-light">
                          {l.duration_minutes} min
                          {l.video ? ' · video' : ''}
                          {l.quiz ? ` · quiz (${l.quiz.questions?.length || 0})` : ''}
                          {(l.blocks || []).length ? ` · ${l.blocks.length} blocks` : ''}
                        </span>
                      </button>
                      <div className="flex gap-1.5">
                        <Btn onClick={() => moveLesson(m.id, li, -1)} disabled={li === 0} title="Move up">
                          <ArrowUp className="w-3.5 h-3.5" />
                        </Btn>
                        <Btn onClick={() => moveLesson(m.id, li, 1)} disabled={li === (m.lessons || []).length - 1} title="Move down">
                          <ArrowDown className="w-3.5 h-3.5" />
                        </Btn>
                        <Btn variant="danger" onClick={() => dropLesson(l.id)} title="Delete lesson">
                          <Trash2 className="w-3.5 h-3.5" />
                        </Btn>
                      </div>
                    </div>
                  ))}

                  {/* The end-of-module test. Saves through its own endpoint, so
                      a half-written bank never lands in the database and the
                      parent does not need a draft for it. */}
                  <div className="mt-3 pt-3 border-t border-line">
                    <p className="text-xs font-bold uppercase tracking-wider text-text-light px-2 mb-2">
                      End-of-module test
                    </p>
                    <ModuleTestEditor
                      moduleId={m.id}
                      test={m.test ?? null}
                      onSaved={() => onChanged()}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex gap-2">
        <TextInput
          value={newModule}
          placeholder="New module title"
          onChange={(e) => setNewModule(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') createModule();
          }}
          className="max-w-md"
        />
        <Btn variant="primary" onClick={createModule} busy={busy} disabled={newModule.trim().length < 2}>
          <Plus className="w-3.5 h-3.5" /> Add module
        </Btn>
      </div>
    </div>
  );
};

/**
 * E8c: the readiness test can run on TiEEdu Exam (exam.tieedu.in). Off by
 * default. The paper on TiEEdu Exam needs one section per module, with the
 * module id as the section key, so module credits still work.
 */
function ReadinessPortalPanel({ course }: { course: AdminCourseForEditor }) {
  const initial = (course as any).readiness?.examPortal || null;
  const [enabled, setEnabled] = useState<boolean>(initial?.enabled === true);
  const [examId, setExamId] = useState<string>(initial?.providerExamId || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const untestable: string[] = (course as any).readiness?.untestable_module_ids || [];
  const save = async () => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await setReadinessExamPortal(course.id, { enabled, providerExamId: examId.trim() });
      setMsg(r.examPortal?.enabled ? 'Saved. The next Start opens the test on TiEEdu Exam.' : 'Saved. The readiness test runs here (built-in paper).');
    } catch (e: any) {
      setErr(e?.message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-xl border border-line bg-white p-4 space-y-3">
      <p className="text-sm font-bold text-heading">Readiness test on TiEEdu Exam</p>
      <Toggle checked={enabled} onChange={setEnabled} label="Run the readiness test on TiEEdu Exam" hint="Secure exam on exam.tieedu.in; the module report, credits and offer price come back here. Turn off to go back to the built-in paper at once." />
      {enabled && (
        <>
          <Field label="On-demand exam id on TiEEdu Exam">
            <TextInput value={examId} onChange={(e) => setExamId(e.target.value)} placeholder="From TiEEdu Exam: Exams → the on-demand test → its id" />
          </Field>
          <div className="text-xs text-text-light">
            <p className="font-semibold">Section keys on TiEEdu Exam must be these module ids:</p>
            <ul className="mt-1 grid gap-0.5 sm:grid-cols-2">
              {(course.modules || []).map((m) => (
                <li key={m.id}>
                  <code>{m.id}</code> {m.title}
                  {untestable.includes(m.id) && ' (never tested out)'}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
      {err && <ErrorNote>{err}</ErrorNote>}
      {msg && <p className="text-xs text-text-light" role="status">{msg}</p>}
      <Btn variant="primary" onClick={save} busy={busy}>Save</Btn>
    </div>
  );
}
