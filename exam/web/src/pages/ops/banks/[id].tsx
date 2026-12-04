import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Empty, Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, human } from '@/lib/api';
import { CSV_TEMPLATE, csvToItems } from '@/lib/csv';
import type { Bank } from './index';

interface ItemRow {
  item_id: string;
  code: string;
  topic: string;
  difficulty: string;
  kind: string;
  status: string;
  current_version: number;
  approved_version: number | null;
  author_name: string | null;
  excerpt: string;
}
interface Passage { passage_id: string; title: string; body: string; status: string }

const KINDS: Record<string, string> = { mcq_single: 'Single choice', mcq_multi: 'Multiple choice', numeric: 'Numeric', fill: 'Fill in', coding: 'Coding', sql: 'SQL' };

function BankView() {
  const me = useMe();
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [bank, setBank] = useState<Bank | null>(null);
  const [items, setItems] = useState<ItemRow[] | null>(null);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [filter, setFilter] = useState({ status: '', topic: '', difficulty: '', kind: '', q: '' });
  const [tab, setTab] = useState<'items' | 'import' | 'passages' | 'topics'>('items');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [importProblems, setImportProblems] = useState<{ row: number; error: string }[]>([]);

  const loadBank = useCallback(() => {
    api<{ banks: Bank[] }>('/ops/banks').then((r) => {
      const b = r.banks.find((x) => x.bank_id === id);
      if (b) setBank(b);
      else setError('Bank not found, or you do not have access to it.');
    }, (e) => setError(errText(e)));
  }, [id]);
  const loadItems = useCallback(() => {
    if (!id) return;
    const p = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
    api<{ items: ItemRow[] }>(`/ops/banks/${id}/items?${p}`).then((r) => setItems(r.items), (e) => setError(errText(e)));
  }, [id, filter]);
  const loadPassages = useCallback(() => {
    if (id) api<{ passages: Passage[] }>(`/ops/banks/${id}/passages`).then((r) => setPassages(r.passages), () => {});
  }, [id]);
  useEffect(() => {
    if (id) {
      loadBank();
      loadPassages();
    }
  }, [id, loadBank, loadPassages]);
  useEffect(loadItems, [loadItems]);

  if (!bank) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const topicLabel = (k: string) => bank.topics.find((t) => t.key === k)?.label || k;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/ops/banks" className="text-teal underline">
          ← Question banks
        </Link>
      </p>
      <PageHead
        title={bank.name}
        sub={`${bank.org_name} · codes ${bank.code_prefix}-0001… · ${bank.approved} approved of ${bank.items}${bank.is_library ? ' · library bank' : ''}`}
        action={
          canDo(me, 'ex.item.write') && (
            <Link href={`/ops/items/new?bank=${bank.bank_id}`} className="btn-primary">
              New question
            </Link>
          )
        }
      />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
        {importProblems.length > 0 && (
          <Notice kind="warn">
            <p className="font-semibold">Rows not imported or imported with a problem:</p>
            <ul className="list-disc pl-5">
              {importProblems.map((p) => (
                <li key={p.row}>
                  Row {p.row}: {p.error}
                </li>
              ))}
            </ul>
          </Notice>
        )}
      </div>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {(['items', 'import', 'passages', 'topics'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'btn-primary' : 'btn-ghost'} onClick={() => setTab(t)}>
            {t === 'items' ? 'Questions' : t === 'import' ? 'Import' : t === 'passages' ? `Passages (${passages.length})` : 'Topics'}
          </button>
        ))}
      </div>

      {tab === 'items' && (
        <>
          <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <select className="input" aria-label="Status" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}>
              <option value="">Any status</option>
              {['draft', 'in_review', 'returned', 'approved', 'retired'].map((s) => (
                <option key={s} value={s}>
                  {human(s)}
                </option>
              ))}
            </select>
            <select className="input" aria-label="Topic" value={filter.topic} onChange={(e) => setFilter({ ...filter, topic: e.target.value })}>
              <option value="">Any topic</option>
              {bank.topics.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
            <select className="input" aria-label="Difficulty" value={filter.difficulty} onChange={(e) => setFilter({ ...filter, difficulty: e.target.value })}>
              <option value="">Any difficulty</option>
              {['easy', 'medium', 'hard'].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select className="input" aria-label="Type" value={filter.kind} onChange={(e) => setFilter({ ...filter, kind: e.target.value })}>
              <option value="">Any type</option>
              {Object.entries(KINDS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input className="input" aria-label="Search" placeholder="Search code or text" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
          </div>
          {items && items.length === 0 && <Empty>No questions match.</Empty>}
          {items && items.length > 0 && (
            <div className="card overflow-x-auto p-0">
              <table className="table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Question</th>
                    <th>Topic</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.item_id}>
                      <td className="whitespace-nowrap font-mono text-xs">
                        <Link href={`/ops/items/${it.item_id}`} className="font-semibold text-teal underline">
                          {it.code}
                        </Link>
                        <p className="text-ink-soft">v{it.current_version}</p>
                      </td>
                      <td className="max-w-md">
                        {it.excerpt}
                        <p className="text-xs text-ink-soft">
                          {KINDS[it.kind]} · {it.author_name || '—'}
                        </p>
                      </td>
                      <td className="text-xs">
                        {topicLabel(it.topic)}
                        <p className="text-ink-soft">{it.difficulty}</p>
                      </td>
                      <td>
                        <StatusChip status={it.status} />
                        {it.approved_version && it.status !== 'approved' && it.status !== 'retired' && <p className="mt-1 text-xs text-ink-soft">v{it.approved_version} approved</p>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'import' && <ImportPanel bank={bank} onDone={(m, problems) => { setMsg(m); setImportProblems(problems); setTab('items'); loadItems(); loadBank(); }} />}
      {tab === 'passages' && <PassagesPanel bankId={bank.bank_id} passages={passages} canWrite={canDo(me, 'ex.item.write')} onSaved={loadPassages} />}
      {tab === 'topics' && <TopicsPanel bank={bank} canManage={canDo(me, 'ex.bank.manage')} onSaved={(m) => { setMsg(m); loadBank(); }} />}
    </>
  );
}

function ImportPanel({ bank, onDone }: { bank: Bank; onDone: (msg: string, problems: { row: number; error: string }[]) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [problems, setProblems] = useState<{ row: number; error: string }[]>([]);
  const [busy, setBusy] = useState(false);

  const readFile = (f: File | undefined) => f && f.text().then(setText);
  const run = async () => {
    setError('');
    setProblems([]);
    let rows: unknown[];
    const trimmed = text.trim();
    if (trimmed.startsWith('[')) {
      try {
        rows = JSON.parse(trimmed);
      } catch {
        return setError('The JSON could not be read.');
      }
    } else {
      const r = csvToItems(trimmed, bank.topics);
      if (r.error) return setError(r.error);
      rows = r.items;
    }
    setBusy(true);
    try {
      const r = await api<{ created: number; problems: { row: number; error: string }[] }>(`/ops/banks/${bank.bank_id}/import`, { body: { rows } });
      setProblems(r.problems);
      if (r.created) onDone(`${r.created} question(s) imported as drafts. Each one still goes through review.`, r.problems);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card space-y-4">
      <p className="text-sm text-ink-soft">
        Upload a CSV saved from Excel or Google Sheets (or paste it). Columns: topic, difficulty, kind, stem, option_a … option_f, answer, tolerance, explanation, source_type,
        source_note. Up to 500 questions at a time. Imported questions are drafts until a reviewer approves them.
      </p>
      <a className="btn-ghost" download="tieedu-exam-questions-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(CSV_TEMPLATE)}`}>
        Download the template
      </a>
      <input type="file" accept=".csv,.json,text/csv,application/json" aria-label="Choose a CSV or JSON file" onChange={(e) => readFile(e.target.files?.[0])} className="block text-sm" />
      <textarea className="input min-h-40 font-mono text-xs" aria-label="CSV or JSON" placeholder="…or paste CSV / JSON here" value={text} onChange={(e) => setText(e.target.value)} />
      {error && <Notice kind="error">{error}</Notice>}
      {problems.length > 0 && (
        <Notice kind="warn">
          <ul className="list-disc pl-5">
            {problems.map((p) => (
              <li key={p.row}>
                Row {p.row}: {p.error}
              </li>
            ))}
          </ul>
        </Notice>
      )}
      <button className="btn-primary" disabled={!text.trim() || busy} onClick={run}>
        {busy ? 'Importing…' : 'Import as drafts'}
      </button>
    </div>
  );
}

function PassagesPanel({ bankId, passages, canWrite, onSaved }: { bankId: string; passages: Passage[]; canWrite: boolean; onSaved: () => void }) {
  const [edit, setEdit] = useState<{ id: string | null; title: string; body: string } | null>(null);
  const [error, setError] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setError('');
    try {
      await api(`/ops/banks/${bankId}/passages${edit.id ? `/${edit.id}` : ''}`, { method: edit.id ? 'PATCH' : 'POST', body: { title: edit.title, body: edit.body } });
      setEdit(null);
      onSaved();
    } catch (err) {
      setError(errText(err));
    }
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">A reading passage is shared by several questions. A blueprint section marked “one passage” gives each candidate all its questions from a single passage.</p>
      {canWrite && !edit && (
        <button className="btn-primary" onClick={() => setEdit({ id: null, title: '', body: '' })}>
          New passage
        </button>
      )}
      {edit && (
        <form onSubmit={save} className="card space-y-3">
          {error && <Notice kind="error">{error}</Notice>}
          <Field label="Title">
            <input className="input" required value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
          </Field>
          <Field label="Passage text" hint="At least 100 characters.">
            <textarea className="input min-h-48" required value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
          </Field>
          <div className="flex gap-2">
            <button className="btn-primary">Save passage</button>
            <button type="button" className="btn-ghost" onClick={() => setEdit(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {passages.length === 0 ? (
        <Empty>No passages yet.</Empty>
      ) : (
        passages.map((p) => (
          <div key={p.passage_id} className="card">
            <div className="flex items-start justify-between gap-3">
              <p className="font-bold">{p.title}</p>
              {canWrite && (
                <button className="btn-ghost" onClick={() => setEdit({ id: p.passage_id, title: p.title, body: p.body })}>
                  Edit
                </button>
              )}
            </div>
            <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-ink-soft">{p.body}</p>
          </div>
        ))
      )}
    </div>
  );
}

function TopicsPanel({ bank, canManage, onSaved }: { bank: Bank; canManage: boolean; onSaved: (m: string) => void }) {
  const [topics, setTopics] = useState(bank.topics);
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const save = async () => {
    setError('');
    try {
      await api(`/ops/banks/${bank.bank_id}`, { method: 'PATCH', body: { topics } });
      onSaved('Topics saved.');
    } catch (e) {
      setError(errText(e));
    }
  };
  return (
    <div className="card space-y-4">
      {error && <Notice kind="error">{error}</Notice>}
      <ul className="space-y-2">
        {topics.map((t, i) => (
          <li key={t.key} className="flex items-center gap-2">
            <input className="input" aria-label={`Topic ${t.key}`} disabled={!canManage} value={t.label} onChange={(e) => setTopics(topics.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <code className="text-xs text-ink-soft">{t.key}</code>
            {canManage && (
              <button className="btn-ghost" onClick={() => setTopics(topics.filter((_, j) => j !== i))}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <>
          <div className="flex gap-2">
            <input className="input" placeholder="New topic" aria-label="New topic" value={label} onChange={(e) => setLabel(e.target.value)} />
            <button
              className="btn-ghost"
              onClick={() => {
                const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
                if (key && !topics.some((t) => t.key === key)) setTopics([...topics, { key, label: label.trim() }]);
                setLabel('');
              }}
            >
              Add
            </button>
          </div>
          <button className="btn-primary" onClick={save}>
            Save topics
          </button>
          <p className="text-xs text-ink-soft">A topic that still has questions cannot be removed.</p>
        </>
      )}
    </div>
  );
}

export default function BankPage() {
  return (
    <OpsShell title="Question bank">
      <BankView />
    </OpsShell>
  );
}
