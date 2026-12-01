// Admin → Course library → Credentials: course sets that earn one signed credential, and their bundle coupon.
import React from 'react';
import { Panel, Loading, ErrorNote, OkNote, Btn, Field, TextInput, Select, Toggle, Pill, Empty } from '@/components/admin/course/CourseAdminUi';
import { fetchAdminCourses } from '@/lib/coursesApi';
import {
  createAdminCredential,
  deleteAdminCredential,
  fetchAdminCredentials,
  fetchAdminLibraryTree,
  updateAdminCredential,
  type AdminCredential,
  type AdminTreeCategory,
} from '@/lib/libraryApi';

type Draft = Omit<AdminCredential, 'id'> & { id?: string };
const EMPTY: Draft = { slug: '', title: '', description: '', category_id: null, course_ids: [], bundle_coupon_code: null, published: false };

export const LibraryCredentials: React.FC = () => {
  const [rows, setRows] = React.useState<AdminCredential[] | null>(null);
  const [courses, setCourses] = React.useState<{ id: string; title: string }[]>([]);
  const [cats, setCats] = React.useState<AdminTreeCategory[]>([]);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [error, setError] = React.useState('');
  const [ok, setOk] = React.useState('');

  const load = React.useCallback(() => {
    fetchAdminCredentials()
      .then((r) => setRows(r.credentials))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  React.useEffect(() => {
    load();
    fetchAdminCourses().then((r) => setCourses(r.courses.map((c) => ({ id: c.id, title: c.title })))).catch(() => undefined);
    fetchAdminLibraryTree().then((r) => setCats(r.categories)).catch(() => undefined);
  }, [load]);

  const save = async () => {
    if (!draft) return;
    setError('');
    setOk('');
    try {
      const body = { ...draft, bundle_coupon_code: draft.bundle_coupon_code || '' };
      if (draft.id) await updateAdminCredential(draft.id, body);
      else await createAdminCredential(body);
      setOk('Credential saved.');
      setDraft(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    }
  };

  if (!rows) return error ? <ErrorNote>{error}</ErrorNote> : <Loading label="Loading credentials" />;

  return (
    <div className="space-y-5">
      {error && <ErrorNote>{error}</ErrorNote>}
      {ok && <OkNote>{ok}</OkNote>}
      <Panel
        title="Credentials"
        subtitle="A set of courses that earns one signed certificate when every course (with its exam and project) is finished. Optionally sold together with a coupon scoped to those courses."
        actions={<Btn variant="primary" onClick={() => setDraft({ ...EMPTY })}>New credential</Btn>}
      >
        {rows.length === 0 ? (
          <Empty>No credentials yet.</Empty>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {rows.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="font-bold text-heading">{c.title}</span>
                <span className="text-xs text-muted">{c.course_ids.length} courses{c.bundle_coupon_code ? ` · bundle code ${c.bundle_coupon_code}` : ''}</span>
                {c.published ? <Pill tone="green">Live</Pill> : <Pill tone="amber">Draft</Pill>}
                <span className="ml-auto flex gap-2">
                  <Btn onClick={() => setDraft({ ...c })}>Edit</Btn>
                  <Btn variant="danger" onClick={async () => { if (window.confirm('Delete this credential?')) { try { await deleteAdminCredential(c.id); load(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete'); } } }}>Delete</Btn>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {draft && (
        <Panel title={draft.id ? `Edit: ${draft.title}` : 'New credential'}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Title"><TextInput value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="AI Foundations" /></Field>
            <Field label="Page address" hint={`/credentials/${draft.slug || '…'}`}><TextInput value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} /></Field>
            <Field label="Description" className="sm:col-span-2"><TextInput value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
            <Field label="Category">
              <Select value={draft.category_id || ''} onChange={(e) => setDraft({ ...draft, category_id: e.target.value || null })}>
                <option value="">—</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Bundle coupon code" hint="An existing coupon scoped to every course in the set (Coupons tab). Empty = no bundle offer.">
              <TextInput value={draft.bundle_coupon_code || ''} onChange={(e) => setDraft({ ...draft, bundle_coupon_code: e.target.value.toUpperCase() })} />
            </Field>
            <Field label={`Courses (${draft.course_ids.length}) — in order`} className="sm:col-span-2">
              <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-line p-2">
                {courses.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={draft.course_ids.includes(c.id)}
                      onChange={(e) =>
                        setDraft({ ...draft, course_ids: e.target.checked ? [...draft.course_ids, c.id] : draft.course_ids.filter((x) => x !== c.id) })
                      }
                    />
                    {c.title}
                  </label>
                ))}
              </div>
            </Field>
            <Toggle checked={draft.published} onChange={(v) => setDraft({ ...draft, published: v })} label="Published" />
          </div>
          <div className="mt-4 flex gap-2">
            <Btn variant="primary" disabled={draft.title.trim().length < 3 || draft.course_ids.length < 2} onClick={save}>Save</Btn>
            <Btn onClick={() => setDraft(null)}>Cancel</Btn>
          </div>
        </Panel>
      )}
    </div>
  );
};
