// Admin → Course library → Pipeline: author applications + content calendar (COURSE_LIBRARY_PLAN.md §10.7).
import React from 'react';
import { Panel, Loading, ErrorNote, Btn, Field, TextInput, Select, Pill, Empty } from '@/components/admin/course/CourseAdminUi';
import {
  createPipelineItem,
  deletePipelineItem,
  fetchPipeline,
  PIPELINE_STAGE_LABELS,
  updatePipelineItem,
  type PipelineItem,
} from '@/lib/communityApi';
import { fetchAdminAuthors, fetchAdminLibraryTree, type AdminAuthor, type AdminTreeCategory } from '@/lib/libraryApi';

export const LibraryPipeline: React.FC = () => {
  const [items, setItems] = React.useState<PipelineItem[] | null>(null);
  const [stages, setStages] = React.useState<string[]>([]);
  const [cats, setCats] = React.useState<AdminTreeCategory[]>([]);
  const [authors, setAuthors] = React.useState<AdminAuthor[]>([]);
  const [error, setError] = React.useState('');
  const [view, setView] = React.useState<'board' | 'calendar'>('board');
  const [openId, setOpenId] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    fetchPipeline()
      .then((r) => {
        setItems(r.items);
        setStages(r.stages);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  React.useEffect(() => {
    load();
    fetchAdminLibraryTree().then((r) => setCats(r.categories)).catch(() => undefined);
    fetchAdminAuthors().then((r) => setAuthors(r.authors)).catch(() => undefined);
  }, [load]);

  const save = async (id: string, body: Record<string, unknown>) => {
    try {
      await updatePipelineItem(id, body);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    }
  };

  if (!items) return error ? <ErrorNote>{error}</ErrorNote> : <Loading label="Loading the pipeline" />;
  const catName = (id: string | null) => cats.find((c) => c.id === id)?.name || 'No category';
  const dated = items.filter((i) => i.due_date && !['published', 'rejected'].includes(i.stage)).sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1));

  return (
    <div className="space-y-5">
      {error && <ErrorNote>{error}</ErrorNote>}
      <NewPlanned cats={cats} authors={authors} onCreate={async (b) => { await createPipelineItem(b); load(); }} />
      <div className="flex gap-1.5">
        {(['board', 'calendar'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-[36px] rounded-full border px-4 text-xs font-bold ${view === v ? 'border-[var(--brand-sky)] bg-[var(--brand-sky)] text-white' : 'border-line bg-card text-heading'}`}>
            {v === 'board' ? 'Board' : 'Content calendar'}
          </button>
        ))}
      </div>

      {view === 'calendar' ? (
        <Panel title="Content calendar" subtitle="Courses being written, by due date.">
          {dated.length === 0 ? (
            <Empty>No due dates set yet.</Empty>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] text-sm">
              {dated.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="w-24 font-bold tabular-nums text-heading">{i.due_date}</span>
                  <span className="flex-1 font-semibold text-heading">{i.title}</span>
                  <span className="text-xs text-muted">{catName(i.category_id)}</span>
                  <span className="text-xs text-muted">{authors.find((a) => a.id === i.author_id)?.name || i.applicant_name || '—'}</span>
                  <Pill tone="amber">{PIPELINE_STAGE_LABELS[i.stage] || i.stage}</Pill>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {stages.map((st) => {
            const col = items.filter((i) => i.stage === st);
            return (
              <section key={st} className="w-[260px] shrink-0 rounded-2xl border border-line bg-card p-3">
                <h3 className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-widest text-muted">
                  {PIPELINE_STAGE_LABELS[st] || st} <span>{col.length}</span>
                </h3>
                <ul className="space-y-2">
                  {col.map((i) => (
                    <li key={i.id} className="rounded-xl border border-line bg-[var(--bg-surface)] p-2.5">
                      <button type="button" onClick={() => setOpenId(openId === i.id ? null : i.id)} className="w-full text-left">
                        <p className="text-sm font-bold text-heading">{i.title}</p>
                        <p className="text-xs text-muted">
                          {i.type === 'application' ? `Application · ${i.applicant_name}` : 'Planned'} · {catName(i.category_id)}
                          {i.due_date ? ` · due ${i.due_date}` : ''}
                        </p>
                      </button>
                      {openId === i.id && <ItemEditor item={i} stages={stages} cats={cats} authors={authors} onSave={(b) => save(i.id, b)} onDelete={async () => { if (window.confirm('Delete this item?')) { await deletePipelineItem(i.id); load(); } }} />}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

const ItemEditor: React.FC<{
  item: PipelineItem;
  stages: string[];
  cats: AdminTreeCategory[];
  authors: AdminAuthor[];
  onSave: (b: Record<string, unknown>) => void;
  onDelete: () => void;
}> = ({ item, stages, cats, authors, onSave, onDelete }) => {
  const [f, setF] = React.useState({ stage: item.stage, category_id: item.category_id || '', author_id: item.author_id || '', due_date: item.due_date || '', notes: item.notes });
  return (
    <div className="mt-2 space-y-2 border-t border-line pt-2 text-xs">
      {item.type === 'application' && (
        <div className="space-y-1.5 text-body">
          <p><b>Email:</b> {item.applicant_email}</p>
          <p><b>Subject:</b> {item.subject_area}</p>
          <p><b>Experience:</b> {item.credentials}</p>
          <p><b>Proposal:</b> {item.proposal}</p>
          {item.sample_url && <p><b>Sample:</b> <a className="text-link underline" href={item.sample_url} target="_blank" rel="noopener noreferrer nofollow">{item.sample_url}</a></p>}
          {item.sample_text && <details><summary className="cursor-pointer font-bold">Sample text</summary><p className="whitespace-pre-line">{item.sample_text}</p></details>}
          {item.languages && <p><b>Languages:</b> {item.languages}</p>}
          {item.links && <p><b>Links:</b> {item.links}</p>}
        </div>
      )}
      <Field label="Stage">
        <Select value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>
          {stages.map((s) => <option key={s} value={s}>{PIPELINE_STAGE_LABELS[s] || s}</option>)}
        </Select>
      </Field>
      <Field label="Category">
        <Select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
          <option value="">—</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Field label="Author record">
        <Select value={f.author_id} onChange={(e) => setF({ ...f, author_id: e.target.value })}>
          <option value="">—</option>
          {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      </Field>
      <Field label="Due date"><TextInput type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
      <Field label="Notes"><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={3} className="w-full rounded-xl border border-line bg-card px-2 py-1.5 text-xs" /></Field>
      <div className="flex gap-2">
        <Btn variant="primary" onClick={() => onSave(f)}>Save</Btn>
        <Btn variant="danger" onClick={onDelete}>Delete</Btn>
      </div>
    </div>
  );
};

const NewPlanned: React.FC<{ cats: AdminTreeCategory[]; authors: AdminAuthor[]; onCreate: (b: Record<string, unknown>) => Promise<void> }> = ({ cats, authors, onCreate }) => {
  const [f, setF] = React.useState({ title: '', category_id: '', author_id: '', due_date: '' });
  return (
    <Panel title="Plan a course" subtitle="Add a course you intend to write — it appears on the board and the content calendar.">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-end">
        <Field label="Title"><TextInput value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Design Thinking for Beginners" /></Field>
        <Field label="Category">
          <Select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
            <option value="">—</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Author">
          <Select value={f.author_id} onChange={(e) => setF({ ...f, author_id: e.target.value })}>
            <option value="">—</option>
            {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
        <Field label="Due"><TextInput type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
        <Btn variant="primary" disabled={f.title.trim().length < 3} onClick={async () => { await onCreate(f); setF({ title: '', category_id: '', author_id: '', due_date: '' }); }}>Add</Btn>
      </div>
    </Panel>
  );
};
