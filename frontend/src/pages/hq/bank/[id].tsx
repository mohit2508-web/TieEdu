import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import { BankItem, BankMeta, CodingSpec, Difficulty, ItemKind, Passage, SectionCode, hqGet, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * One item: write it, submit it, review it (plan §4.6, §7.2). The server
 * decides what this person may see; a blind solver gets the item with no key.
 */

interface Detail {
  item: BankItem;
  passage: { passage_id: string; title: string; body: string; status: string } | null;
  reviews: Array<{ review_id: string; version: number; stage: string; reviewer_email: string; matched: boolean | null; verdict: string; notes: string; at: string }>;
  can: { edit: boolean; submit: boolean; blind_solve: boolean; language_check: boolean; retire: boolean };
}

const KIND_LABEL: Record<ItemKind, string> = { mcq_single: 'Single choice', mcq_multi: 'Multiple correct', numeric: 'Numeric answer', coding: 'Coding problem' };
const LANGS = ['python', 'cpp', 'java', 'c'];
const blankOptions = () => ['A', 'B', 'C', 'D'].map((id) => ({ id, text: '' }));

type Draft = Omit<BankItem, 'item_id' | 'code' | 'status' | 'version' | 'author_email' | 'checks' | 'p_value' | 'retired_reason' | 'updated_at' | 'key_visible'>;

const emptyDraft = (section: SectionCode = 'B1'): Draft => ({
  section,
  domain: '',
  difficulty: 'medium',
  kind: section === 'B2' ? 'coding' : 'mcq_single',
  stem: '',
  options: blankOptions(),
  answer: [],
  coding: section === 'B2' ? { languages: ['python', 'cpp', 'java'], starter: {}, reference: { lang: 'python', code: '' }, tests: [{ input: '', output: '', sample: true }] } : null,
  explanation: '',
  passage_id: null,
  source_type: 'original',
  source_note: '',
});

const Editor: React.FC<{ meta: BankMeta; initial: Draft; itemId: string | null; status: string | null; onSaved: (id: string) => void }> = ({ meta, initial, itemId, status, onSaved }) => {
  const [d, setD] = useState<Draft>(initial);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sec = meta.sections[d.section];
  useEffect(() => {
    hqGet<{ passages: Passage[] }>('/assessment/passages')
      .then((r) => setPassages(r.passages.filter((p) => p.status !== 'retired')))
      .catch(() => undefined);
  }, []);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setSection = (s: SectionCode) =>
    setD((x) => {
      const kinds = meta.sections[s].kinds;
      const kind = kinds.includes(x.kind) ? x.kind : kinds[0];
      return { ...x, section: s, domain: meta.sections[s].domains.length === 1 ? meta.sections[s].domains[0] : '', kind, passage_id: s === 'C' ? x.passage_id : null, ...(kind === 'coding' ? { coding: x.coding || emptyDraft('B2').coding, answer: null, options: [] } : {}) };
    });
  const setKind = (k: ItemKind) =>
    setD((x) => ({ ...x, kind: k, options: k === 'mcq_single' || k === 'mcq_multi' ? (x.options.length === 4 ? x.options : blankOptions()) : [], answer: k === 'numeric' ? { value: 0, tolerance: 0 } : k === 'coding' ? null : [], coding: k === 'coding' ? x.coding || emptyDraft('B2').coding : null }));
  const ans = Array.isArray(d.answer) ? d.answer : [];
  const toggle = (id: string) => set('answer', d.kind === 'mcq_single' ? [id] : ans.includes(id) ? ans.filter((a) => a !== id) : [...ans, id]);
  const coding = d.coding as CodingSpec | null;
  const setCoding = (c: Partial<CodingSpec>) => set('coding', { ...(coding as CodingSpec), ...c });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (itemId) {
        const r = await hqPut<{ item: BankItem }>(`/assessment/items/${itemId}`, { item: d, reason });
        onSaved(r.item.item_id);
      } else {
        const r = await hqPost<{ item: BankItem }>('/assessment/items', d);
        onSaved(r.item.item_id);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={itemId ? 'Edit item' : 'New item'}>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <label className="text-sm font-semibold text-heading">
          Section
          <select className={`${inputCls} mt-1`} value={d.section} onChange={(e) => setSection(e.target.value as SectionCode)}>
            {(Object.keys(meta.sections) as SectionCode[]).map((k) => (
              <option key={k} value={k}>
                {k} · {meta.sections[k].title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-heading">
          Domain
          <select className={`${inputCls} mt-1`} value={d.domain} onChange={(e) => set('domain', e.target.value)}>
            <option value="">Choose</option>
            {sec.domains.map((x) => (
              <option key={x} value={x}>
                {meta.domains[x]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-heading">
          Difficulty
          <select className={`${inputCls} mt-1`} value={d.difficulty} onChange={(e) => set('difficulty', e.target.value as Difficulty)}>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-heading">
          Type
          <select className={`${inputCls} mt-1`} value={d.kind} onChange={(e) => setKind(e.target.value as ItemKind)}>
            {sec.kinds.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        {d.section === 'C' && (
          <label className="md:col-span-4 text-sm font-semibold text-heading">
            Passage
            <select className={`${inputCls} mt-1`} value={d.passage_id || ''} onChange={(e) => set('passage_id', e.target.value || null)}>
              <option value="">Choose the reading passage</option>
              {passages.map((p) => (
                <option key={p.passage_id} value={p.passage_id}>
                  {p.title} ({p.status})
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="md:col-span-4 text-sm font-semibold text-heading">
          {d.kind === 'coding' ? 'Problem statement (input and output format, limits)' : 'Question'}
          <textarea className={`${textareaCls} mt-1`} rows={d.kind === 'coding' ? 8 : 4} value={d.stem} onChange={(e) => set('stem', e.target.value)} maxLength={6000} />
        </label>
      </div>

      {(d.kind === 'mcq_single' || d.kind === 'mcq_multi') && (
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold text-heading">Options · tick the correct {d.kind === 'mcq_single' ? 'one' : 'ones'}</legend>
          <div className="space-y-2 mt-2">
            {d.options.map((o, i) => (
              <div key={o.id} className="flex items-center gap-2">
                <input
                  type={d.kind === 'mcq_single' ? 'radio' : 'checkbox'}
                  name="correct"
                  checked={ans.includes(o.id)}
                  onChange={() => toggle(o.id)}
                  aria-label={`Option ${o.id} is correct`}
                />
                <span className="font-mono text-sm w-5">{o.id}</span>
                <input className={inputCls} value={o.text} onChange={(e) => set('options', d.options.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} maxLength={1000} />
              </div>
            ))}
          </div>
        </fieldset>
      )}

      {d.kind === 'numeric' && (
        <div className="grid grid-cols-2 gap-3 mt-4 max-w-md">
          <label className="text-sm font-semibold text-heading">
            Correct value
            <input className={`${inputCls} mt-1`} type="number" step="any" value={(d.answer as any)?.value ?? ''} onChange={(e) => set('answer', { value: Number(e.target.value), tolerance: (d.answer as any)?.tolerance ?? 0 })} />
          </label>
          <label className="text-sm font-semibold text-heading">
            Tolerance (±)
            <input className={`${inputCls} mt-1`} type="number" step="any" min={0} value={(d.answer as any)?.tolerance ?? 0} onChange={(e) => set('answer', { value: (d.answer as any)?.value ?? 0, tolerance: Number(e.target.value) })} />
          </label>
        </div>
      )}

      {d.kind === 'coding' && coding && (
        <div className="mt-4 space-y-3">
          <fieldset>
            <legend className="text-sm font-semibold text-heading">Languages students may use</legend>
            <div className="flex flex-wrap gap-3 mt-1">
              {LANGS.map((l) => (
                <label key={l} className="flex items-center gap-1.5 text-sm text-body">
                  <input type="checkbox" checked={coding.languages.includes(l)} onChange={(e) => setCoding({ languages: e.target.checked ? [...coding.languages, l] : coding.languages.filter((x) => x !== l) })} />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-3">
            <label className="text-sm font-semibold text-heading">
              Reference language
              <select className={`${inputCls} mt-1`} value={coding.reference.lang} onChange={(e) => setCoding({ reference: { ...coding.reference, lang: e.target.value } })}>
                {coding.languages.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold text-heading">
              Reference solution (checked against every test before review)
              <textarea className={`${textareaCls} mt-1 font-mono`} rows={8} value={coding.reference.code} onChange={(e) => setCoding({ reference: { ...coding.reference, code: e.target.value } })} spellCheck={false} />
            </label>
          </div>
          <div>
            <p className="text-sm font-semibold text-heading">
              Tests · {coding.tests.filter((t) => !t.sample).length} hidden, {coding.tests.filter((t) => t.sample).length} sample (need 8 or more hidden)
            </p>
            <div className="space-y-2 mt-2">
              {coding.tests.map((t, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_auto_auto] gap-2 items-start">
                  <textarea className={`${textareaCls} font-mono`} rows={2} placeholder="Input" value={t.input} onChange={(e) => setCoding({ tests: coding.tests.map((x, j) => (j === i ? { ...x, input: e.target.value } : x)) })} spellCheck={false} />
                  <textarea className={`${textareaCls} font-mono`} rows={2} placeholder="Expected output" value={t.output} onChange={(e) => setCoding({ tests: coding.tests.map((x, j) => (j === i ? { ...x, output: e.target.value } : x)) })} spellCheck={false} />
                  <label className="text-xs text-body flex items-center gap-1 mt-2">
                    <input type="checkbox" checked={t.sample} onChange={(e) => setCoding({ tests: coding.tests.map((x, j) => (j === i ? { ...x, sample: e.target.checked } : x)) })} /> Sample
                  </label>
                  <button onClick={() => setCoding({ tests: coding.tests.filter((_, j) => j !== i) })} className="text-sm font-bold text-danger mt-1.5 focus-ring rounded" aria-label={`Remove test ${i + 1}`}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <button onClick={() => setCoding({ tests: [...coding.tests, { input: '', output: '', sample: false }] })} className="text-sm font-bold text-link mt-2 focus-ring rounded">
              Add a test
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
        <label className="md:col-span-3 text-sm font-semibold text-heading">
          Explanation (why the right answer is right and why each wrong one is wrong)
          <textarea className={`${textareaCls} mt-1`} rows={3} value={d.explanation} onChange={(e) => set('explanation', e.target.value)} maxLength={6000} />
        </label>
        <label className="text-sm font-semibold text-heading">
          Source
          <select className={`${inputCls} mt-1`} value={d.source_type} onChange={(e) => set('source_type', e.target.value as Draft['source_type'])}>
            <option value="original">Written fresh</option>
            <option value="faculty">GLA faculty</option>
            <option value="adapted">Adapted from a TiEEdu bank</option>
            <option value="industry">Industry reviewer</option>
          </select>
        </label>
        <label className="md:col-span-2 text-sm font-semibold text-heading">
          Source note (required unless written fresh; never copy paid banks or past papers)
          <input className={`${inputCls} mt-1`} value={d.source_note} onChange={(e) => set('source_note', e.target.value)} maxLength={1000} />
        </label>
        {(status === 'approved' || status === 'live') && (
          <label className="md:col-span-3 text-sm font-semibold text-heading">
            Why is this approved item changing? (it goes back through review)
            <input className={`${inputCls} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button onClick={save} disabled={busy} className="btn btn-primary px-5 text-sm focus-ring">
          {busy ? 'Saving…' : 'Save'}
        </button>
        <span className="text-xs text-[--text-muted]">Drafts save even with problems; submitting for review needs them fixed.</span>
        <ErrorNote message={error} />
      </div>
    </Panel>
  );
};

const View: React.FC<{ meta: BankMeta; d: Detail }> = ({ meta, d }) => {
  const it = d.item;
  const key = Array.isArray(it.answer) ? it.answer : [];
  return (
    <Panel title="The item as students will see it">
      {d.passage && (
        <details className="mb-3 rounded-xl border border-line p-3">
          <summary className="text-sm font-semibold text-heading cursor-pointer">Passage: {d.passage.title}</summary>
          <p className="text-sm text-body whitespace-pre-line mt-2">{d.passage.body}</p>
        </details>
      )}
      <p className="text-base text-heading whitespace-pre-line">{it.stem}</p>
      {it.options.length > 0 && (
        <ol className="mt-3 space-y-1.5">
          {it.options.map((o) => (
            <li key={o.id} className={`text-sm rounded-lg px-3 py-2 border ${it.key_visible && key.includes(o.id) ? 'border-success bg-success-soft text-heading font-semibold' : 'border-line text-body'}`}>
              <span className="font-mono mr-2">{o.id}</span>
              {o.text}
            </li>
          ))}
        </ol>
      )}
      {it.kind === 'numeric' && it.key_visible && it.answer && !Array.isArray(it.answer) && (
        <p className="text-sm text-heading mt-3">
          Answer: <span className="font-mono">{it.answer.value}</span> ± {it.answer.tolerance}
        </p>
      )}
      {it.kind === 'coding' && it.coding && (
        <div className="mt-3 text-sm text-body space-y-1">
          <p>Languages: {it.coding.languages.join(', ')}</p>
          {it.coding.tests
            .filter((t) => t.sample)
            .map((t, i) => (
              <div key={i} className="grid grid-cols-2 gap-2">
                <pre className="bg-app-warm border border-line rounded-lg p-2 font-mono text-xs whitespace-pre-wrap">{t.input}</pre>
                <pre className="bg-app-warm border border-line rounded-lg p-2 font-mono text-xs whitespace-pre-wrap">{t.output}</pre>
              </div>
            ))}
          {it.key_visible && <p>{it.coding.tests.filter((t) => !t.sample).length} hidden tests</p>}
        </div>
      )}
      {it.key_visible && it.explanation && (
        <div className="mt-4 rounded-xl border border-line bg-app-warm p-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">Explanation</p>
          <p className="text-sm text-body whitespace-pre-line mt-1">{it.explanation}</p>
        </div>
      )}
      <p className="text-xs text-[--text-muted] mt-3">
        {meta.domains[it.domain] || it.domain} · {it.difficulty} · {KIND_LABEL[it.kind]}
        {it.key_visible ? ` · source: ${it.source_type}${it.source_note ? ` (${it.source_note})` : ''}` : ''}
      </p>
    </Panel>
  );
};

const BlindSolve: React.FC<{ d: Detail; onDone: () => void }> = ({ d, onDone }) => {
  const it = d.item;
  const [sel, setSel] = useState<string[]>([]);
  const [num, setNum] = useState('');
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const send = async (verdict?: 'pass' | 'return') => {
    setError(null);
    try {
      const r = await hqPost<{ verdict: string; matched: boolean | null; key?: any }>(`/assessment/items/${it.item_id}/blind-solve`, {
        answer: it.kind === 'numeric' ? num : sel,
        verdict,
        notes,
      });
      setResult(
        r.matched === null
          ? r.verdict === 'pass'
            ? 'Passed to the language check.'
            : 'Returned to the author.'
          : r.matched
            ? 'Your answer matched the key. The item moves to the language check.'
            : `Your answer did not match the key (${Array.isArray(r.key) ? r.key.join(', ') : JSON.stringify(r.key)}). The item went back to the author with your note.`
      );
      onDone();
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (result) return <Panel title="Blind solve">{<p className="text-sm font-semibold text-heading">{result}</p>}</Panel>;
  return (
    <Panel title="Blind solve: answer it yourself">
      {it.kind === 'coding' ? (
        <p className="text-sm text-body">The reference solution already passes every test. Judge the statement: is it clear, fair for its difficulty, and are the limits stated?</p>
      ) : it.kind === 'numeric' ? (
        <input className={`${inputCls} max-w-xs`} type="number" step="any" value={num} onChange={(e) => setNum(e.target.value)} placeholder="Your answer" aria-label="Your answer" />
      ) : (
        <div className="flex flex-wrap gap-3">
          {it.options.map((o) => (
            <label key={o.id} className="flex items-center gap-1.5 text-sm text-heading">
              <input
                type={it.kind === 'mcq_single' ? 'radio' : 'checkbox'}
                name="blind"
                checked={sel.includes(o.id)}
                onChange={() => setSel(it.kind === 'mcq_single' ? [o.id] : sel.includes(o.id) ? sel.filter((x) => x !== o.id) : [...sel, o.id])}
              />
              {o.id}
            </label>
          ))}
        </div>
      )}
      <label className="block text-sm font-semibold text-heading mt-3">
        Notes for the author (optional; required to return a coding problem)
        <textarea className={`${textareaCls} mt-1`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
      </label>
      <div className="flex gap-2 mt-3">
        {it.kind === 'coding' ? (
          <>
            <button onClick={() => send('pass')} className="btn btn-primary px-4 text-sm focus-ring">
              Clear and fair
            </button>
            <button onClick={() => send('return')} className="btn btn-ghost px-4 text-sm focus-ring">
              Return to author
            </button>
          </>
        ) : (
          <button onClick={() => send()} className="btn btn-primary px-4 text-sm focus-ring">
            Submit my answer
          </button>
        )}
        <ErrorNote message={error} />
      </div>
    </Panel>
  );
};

const LanguageCheck: React.FC<{ d: Detail; onDone: () => void }> = ({ d, onDone }) => {
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const send = async (verdict: 'pass' | 'return') => {
    setError(null);
    try {
      await hqPost(`/assessment/items/${d.item.item_id}/language-check`, { verdict, notes });
      onDone();
    } catch (e: any) {
      setError(e.message);
    }
  };
  return (
    <Panel title="Language check">
      <ul className="list-disc pl-5 text-sm text-body space-y-0.5">
        <li>Exactly one clear correct answer (or the stated set, for multiple correct).</li>
        <li>No trick wording, double negatives or cultural assumptions.</li>
        <li>Plain English a Hindi-medium student can follow.</li>
        <li>Units and rounding are stated for numeric answers.</li>
      </ul>
      <textarea className={`${textareaCls} mt-3`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (required to return)" maxLength={2000} />
      <div className="flex gap-2 mt-3">
        <button onClick={() => send('pass')} className="btn btn-primary px-4 text-sm focus-ring">
          Approve
        </button>
        <button onClick={() => send('return')} className="btn btn-ghost px-4 text-sm focus-ring">
          Return to author
        </button>
        <ErrorNote message={error} />
      </div>
    </Panel>
  );
};

const ItemBody: React.FC = () => {
  const router = useRouter();
  const { can } = useHq();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const isNew = id === 'new';
  const [meta, setMeta] = useState<BankMeta | null>(null);
  const [d, setD] = useState<Detail | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    hqGet<BankMeta>('/assessment/meta').then(setMeta).catch((e) => setError(e.message));
  }, []);
  const load = useCallback(async () => {
    if (!id || isNew) return;
    try {
      setD(await hqGet<Detail>(`/assessment/items/${id}`));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [id, isNew]);
  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (confirm = false) => {
    if (!d) return;
    setError(null);
    setMsg(null);
    try {
      await hqPost(`/assessment/items/${d.item.item_id}/submit`, { confirm_not_duplicate: confirm });
      setMsg('Submitted. A second expert will blind-solve it.');
      await load();
    } catch (e: any) {
      if (e.status === 409 && /looks like/.test(e.message) && window.confirm(`${e.message}\n\nIs this really a different question?`)) return submit(true);
      setError(e.message);
    }
  };
  const retire = async () => {
    const reason = window.prompt('Why is this item retired? (leaked, outdated, poor statistics...)');
    if (!reason?.trim() || !d) return;
    try {
      await hqPost(`/assessment/items/${d.item.item_id}/retire`, { reason });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const draft = useMemo<Draft | null>(() => {
    if (!d) return null;
    const x = d.item;
    return {
      section: x.section,
      domain: x.domain,
      difficulty: x.difficulty,
      kind: x.kind,
      stem: x.stem,
      options: x.options,
      answer: x.answer,
      coding: x.coding,
      explanation: x.explanation,
      passage_id: x.passage_id,
      source_type: x.source_type,
      source_note: x.source_note,
    };
  }, [d]);

  if (!meta) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  if (isNew) {
    if (!can('hq.items.write')) return <Empty>Your role cannot write items.</Empty>;
    const s = typeof router.query.section === 'string' ? (router.query.section as SectionCode) : 'B1';
    return (
      <>
        <p className="text-sm mb-2">
          <Link href="/hq/bank" className="text-link font-semibold focus-ring rounded">
            ← Question bank
          </Link>
        </p>
        <PageTitle title="New item" lead="Original wording only. Checks run on every save; submit for review once there is nothing left to fix." />
        <Editor meta={meta} initial={emptyDraft(s)} itemId={null} status={null} onSaved={(nid) => router.replace(`/hq/bank/${nid}`)} />
      </>
    );
  }
  if (error && !d) return <ErrorNote message={error} />;
  if (!d || !draft) return <Empty>Loading…</Empty>;
  const it = d.item;

  return (
    <>
      <p className="text-sm mb-2">
        <Link href="/hq/bank" className="text-link font-semibold focus-ring rounded">
          ← Question bank
        </Link>
      </p>
      <PageTitle
        title={`${it.code} · v${it.version}`}
        lead={`Section ${it.section} · ${meta.domains[it.domain] || it.domain} · ${it.difficulty} · by ${it.author_email} · updated ${fmtDateTime(it.updated_at)}`}
        action={<StatusPill status={it.status} />}
      />
      <div className="space-y-5">
        {it.retired_reason && <p className="text-sm font-semibold text-danger">Retired: {it.retired_reason}</p>}
        {it.key_visible && ((it.checks.errors?.length ?? 0) > 0 || (it.checks.warnings?.length ?? 0) > 0 || (it.checks.duplicates?.length ?? 0) > 0) && (
          <Panel title="Automatic checks">
            {(it.checks.errors || []).map((e) => (
              <p key={e} className="text-sm text-danger">
                Fix: {e}
              </p>
            ))}
            {(it.checks.warnings || []).map((w) => (
              <p key={w} className="text-sm text-amber-deep">
                Check: {w}
              </p>
            ))}
            {(it.checks.duplicates || []).map((x) => (
              <p key={x.code} className="text-sm text-amber-deep">
                Similar to {x.code} ({Math.round(x.score * 100)}%){it.checks.duplicates_acknowledged ? `, confirmed different by ${it.checks.duplicates_acknowledged}` : ''}
              </p>
            ))}
          </Panel>
        )}
        {editing ? (
          <Editor
            meta={meta}
            initial={draft}
            itemId={it.item_id}
            status={it.status}
            onSaved={() => {
              setEditing(false);
              void load();
            }}
          />
        ) : (
          <View meta={meta} d={d} />
        )}
        <div className="flex flex-wrap items-center gap-2">
          {d.can.edit && !editing && (
            <button onClick={() => setEditing(true)} className="btn btn-ghost px-4 text-sm focus-ring">
              Edit
            </button>
          )}
          {d.can.submit && !editing && (
            <button onClick={() => submit(false)} className="btn btn-primary px-4 text-sm focus-ring">
              Submit for review
            </button>
          )}
          {d.can.retire && !editing && (
            <button onClick={retire} className="btn btn-ghost px-4 text-sm text-danger focus-ring">
              Retire
            </button>
          )}
          {msg && <span className="text-sm font-semibold text-success">{msg}</span>}
          <ErrorNote message={error} />
        </div>
        {d.can.blind_solve && <BlindSolve d={d} onDone={load} />}
        {d.can.language_check && <LanguageCheck d={d} onDone={load} />}
        {d.reviews.length > 0 && (
          <Panel title="Review history">
            <ul className="divide-y divide-line">
              {d.reviews.map((r) => (
                <li key={r.review_id} className="py-2 text-sm">
                  <span className="font-semibold text-heading">
                    v{r.version} · {r.stage === 'blind_solve' ? 'Blind solve' : 'Language check'} · {r.verdict === 'pass' ? 'passed' : 'returned'}
                    {r.matched === false ? ' (answer did not match the key)' : ''}
                  </span>
                  <span className="text-[--text-muted]">
                    {' '}
                    · {r.reviewer_email} · {fmtDateTime(r.at)}
                  </span>
                  {r.notes && <p className="text-body">{r.notes}</p>}
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
};

export default function HqItemPage() {
  return (
    <HqPage title="Item">
      <ItemBody />
    </HqPage>
  );
}
