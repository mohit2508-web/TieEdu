// Admin → Course library → Categories: create, rename, reorder, hide categories and subjects.
import React from 'react';
import { Panel, Loading, ErrorNote, OkNote, Btn, Field, TextInput, Select, Toggle, Pill } from '@/components/admin/course/CourseAdminUi';
import {
  createLibraryCategory,
  createLibrarySubject,
  deleteLibraryCategory,
  deleteLibrarySubject,
  fetchAdminLibraryTree,
  updateLibraryCategory,
  updateLibrarySubject,
  type AdminTreeCategory,
  type AdminTreeSubject,
} from '@/lib/libraryApi';

const ICON_CHOICES = ['GraduationCap', 'BrainCircuit', 'Code2', 'Wrench', 'Dna', 'Brain', 'Briefcase', 'Sun', 'BookOpen'];

export const LibraryTaxonomy: React.FC = () => {
  const [tree, setTree] = React.useState<AdminTreeCategory[] | null>(null);
  const [error, setError] = React.useState('');
  const [ok, setOk] = React.useState('');
  const [editing, setEditing] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    fetchAdminLibraryTree()
      .then((r) => setTree(r.categories))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  React.useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setError('');
    setOk('');
    try {
      await fn();
      setOk(done);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    }
  };

  if (!tree) return error ? <ErrorNote>{error}</ErrorNote> : <Loading label="Loading categories" />;

  return (
    <div className="space-y-5">
      {error && <ErrorNote>{error}</ErrorNote>}
      {ok && <OkNote>{ok}</OkNote>}
      <NewCategory onCreate={(body) => run(() => createLibraryCategory(body), 'Category created.')} />
      {tree.map((cat) => (
        <Panel
          key={cat.id}
          title={cat.name}
          subtitle={`${cat.all_course_count} course(s) · ${cat.course_count} published · /learn/${cat.slug}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {!cat.published && <Pill tone="amber">Hidden</Pill>}
              <Btn onClick={() => setEditing(editing === cat.id ? null : cat.id)}>{editing === cat.id ? 'Close' : 'Edit'}</Btn>
            </div>
          }
        >
          {editing === cat.id && (
            <CategoryForm
              cat={cat}
              onSave={(body) => run(() => updateLibraryCategory(cat.id, body), 'Category saved.')}
              onDelete={() => {
                if (window.confirm(`Delete "${cat.name}"? Only possible when it has no courses or subjects.`)) {
                  void run(() => deleteLibraryCategory(cat.id), 'Category deleted.');
                }
              }}
            />
          )}
          <ul className="divide-y divide-[var(--border-subtle)]">
            {cat.subjects.map((s) => (
              <SubjectRow key={s.id} s={s} onSave={(body) => run(() => updateLibrarySubject(s.id, body), 'Subject saved.')} onDelete={() => {
                if (window.confirm(`Delete subject "${s.name}"?`)) void run(() => deleteLibrarySubject(s.id), 'Subject deleted.');
              }} />
            ))}
          </ul>
          <NewSubject categoryId={cat.id} onCreate={(body) => run(() => createLibrarySubject(body), 'Subject created.')} />
        </Panel>
      ))}
    </div>
  );
};

const CategoryForm: React.FC<{ cat: AdminTreeCategory; onSave: (b: Record<string, unknown>) => void; onDelete: () => void }> = ({ cat, onSave, onDelete }) => {
  const [f, setF] = React.useState({
    name: cat.name,
    slug: cat.slug,
    tagline: cat.tagline,
    description: cat.description,
    icon: cat.icon,
    accent: cat.accent,
    order: cat.order,
    published: cat.published,
  });
  return (
    <div className="mb-4 grid grid-cols-1 gap-3 rounded-2xl border border-line p-4 sm:grid-cols-2">
      <Field label="Name"><TextInput value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="URL slug" hint="Changing it changes the page address."><TextInput value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></Field>
      <Field label="Tagline" className="sm:col-span-2"><TextInput value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} /></Field>
      <Field label="Description" className="sm:col-span-2">
        <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={3} className="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm" />
      </Field>
      <Field label="Icon">
        <Select value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })}>
          {ICON_CHOICES.map((i) => <option key={i} value={i}>{i}</option>)}
        </Select>
      </Field>
      <Field label="Accent colour">
        <div className="flex items-center gap-2">
          <input type="color" value={f.accent} onChange={(e) => setF({ ...f, accent: e.target.value })} className="h-10 w-14 rounded-lg border border-line" aria-label="Accent colour" />
          <TextInput value={f.accent} onChange={(e) => setF({ ...f, accent: e.target.value })} />
        </div>
      </Field>
      <Field label="Order"><TextInput type="number" value={f.order} onChange={(e) => setF({ ...f, order: Number(e.target.value) })} /></Field>
      <Toggle checked={f.published} onChange={(v) => setF({ ...f, published: v })} label="Shown publicly (when it has courses)" />
      <div className="flex gap-2 sm:col-span-2">
        <Btn variant="primary" onClick={() => onSave(f)}>Save category</Btn>
        <Btn variant="danger" onClick={onDelete}>Delete</Btn>
      </div>
    </div>
  );
};

const SubjectRow: React.FC<{ s: AdminTreeSubject; onSave: (b: Record<string, unknown>) => void; onDelete: () => void }> = ({ s, onSave, onDelete }) => {
  const [open, setOpen] = React.useState(false);
  const [f, setF] = React.useState({ name: s.name, slug: s.slug, description: s.description, order: s.order, published: s.published });
  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-heading">{s.name}</span>
        <span className="text-xs text-muted">{s.all_course_count} course(s)</span>
        {!s.published && <Pill tone="amber">Hidden</Pill>}
        <button type="button" onClick={() => setOpen(!open)} className="ml-auto text-xs font-bold text-link hover:underline">
          {open ? 'Close' : 'Edit'}
        </button>
      </div>
      {open && (
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name"><TextInput value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="URL slug"><TextInput value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><TextInput value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <Field label="Order"><TextInput type="number" value={f.order} onChange={(e) => setF({ ...f, order: Number(e.target.value) })} /></Field>
          <Toggle checked={f.published} onChange={(v) => setF({ ...f, published: v })} label="Shown publicly" />
          <div className="flex gap-2 sm:col-span-2">
            <Btn variant="primary" onClick={() => onSave(f)}>Save subject</Btn>
            <Btn variant="danger" onClick={onDelete}>Delete</Btn>
          </div>
        </div>
      )}
    </li>
  );
};

const NewSubject: React.FC<{ categoryId: string; onCreate: (b: Record<string, unknown>) => void }> = ({ categoryId, onCreate }) => {
  const [name, setName] = React.useState('');
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
      <Field label="New subject" className="min-w-[220px] flex-1"><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Design Thinking" /></Field>
      <Btn disabled={name.trim().length < 2} onClick={() => { onCreate({ name, category_id: categoryId }); setName(''); }}>Add subject</Btn>
    </div>
  );
};

const NewCategory: React.FC<{ onCreate: (b: Record<string, unknown>) => void }> = ({ onCreate }) => {
  const [name, setName] = React.useState('');
  const [tagline, setTagline] = React.useState('');
  return (
    <Panel title="Add a category">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Name" className="min-w-[200px] flex-1"><TextInput value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Tagline" className="min-w-[260px] flex-[2]"><TextInput value={tagline} onChange={(e) => setTagline(e.target.value)} /></Field>
        <Btn variant="primary" disabled={name.trim().length < 2} onClick={() => { onCreate({ name, tagline }); setName(''); setTagline(''); }}>Create</Btn>
      </div>
    </Panel>
  );
};
