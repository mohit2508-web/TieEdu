import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';

type Kind = 'mcq_single' | 'mcq_multi' | 'numeric' | 'fill' | 'coding' | 'sql' | 'subjective' | 'file' | 'audio' | 'typing';
const KINDS: Record<Kind, string> = { mcq_single: 'Single choice', mcq_multi: 'Multiple choice (several correct)', numeric: 'Numeric answer', fill: 'Fill in the blank', coding: 'Coding', sql: 'SQL query', subjective: 'Written answer (marked by people)', file: 'File upload: PDF or picture (marked by people)', audio: 'Spoken answer: audio (marked by people)', typing: 'Typing test (speed and accuracy)' };
const MARKED: Kind[] = ['subjective', 'file', 'audio'];
const LANGS = ['c', 'cpp', 'java', 'python', 'javascript'];
const LETTERS = 'ABCDEF';

interface Form {
  kind: Kind;
  topic: string;
  difficulty: string;
  passageId: string;
  stem: string;
  options: string[];
  correct: string[];
  numValue: string;
  numTol: string;
  accepted: string;
  langs: string[];
  refLang: string;
  refCode: string;
  tests: { input: string; output: string; sample: boolean }[];
  timeLimit: number;
  sqlSetup: string;
  sqlRef: string;
  orderMatters: boolean;
  rubric: string;
  wordLimit: string;
  fileTypes: string[];
  maxSeconds: string;
  typePassage: string;
  typeSeconds: string;
  typeTarget: string;
  explanation: string;
  sourceType: string;
  sourceNote: string;
}

const emptyForm = (topic = ''): Form => ({
  kind: 'mcq_single', topic, difficulty: 'medium', passageId: '', stem: '', options: ['', '', '', ''], correct: [], numValue: '', numTol: '0', accepted: '',
  langs: ['python', 'cpp', 'java'], refLang: 'python', refCode: '', tests: [{ input: '', output: '', sample: true }], timeLimit: 2000,
  sqlSetup: '', sqlRef: '', orderMatters: false, rubric: '', wordLimit: '200', fileTypes: ['pdf'], maxSeconds: '90', typePassage: '', typeSeconds: '60', typeTarget: '35', explanation: '', sourceType: 'original', sourceNote: '',
});

function fromContent(item: any, c: any): Form {
  const f = emptyForm(item.topic);
  return {
    ...f,
    kind: c.kind,
    topic: item.topic,
    difficulty: item.difficulty,
    passageId: item.passage_id || '',
    stem: c.stem,
    options: c.options?.length ? c.options.map((o: any) => o.text) : f.options,
    correct: Array.isArray(c.answer) ? c.answer : [],
    numValue: c.kind === 'numeric' ? String(c.answer?.value ?? '') : '',
    numTol: c.kind === 'numeric' ? String(c.answer?.tolerance ?? 0) : '0',
    accepted: c.kind === 'fill' ? (c.answer?.accepted || []).join(' | ') : '',
    langs: c.coding?.languages || f.langs,
    refLang: c.coding?.reference?.lang || f.refLang,
    refCode: c.coding?.reference?.code || '',
    tests: c.coding?.tests?.length ? c.coding.tests : f.tests,
    timeLimit: c.coding?.time_limit_ms || 2000,
    sqlSetup: c.sql?.setup || '',
    sqlRef: c.sql?.reference || '',
    orderMatters: !!c.sql?.order_matters,
    rubric: c.marked?.rubric || '',
    wordLimit: String(c.marked?.word_limit ?? f.wordLimit),
    fileTypes: c.marked?.file_types?.length ? c.marked.file_types : f.fileTypes,
    maxSeconds: String(c.marked?.max_seconds ?? f.maxSeconds),
    typePassage: c.typing?.passage || '',
    typeSeconds: String(c.typing?.seconds ?? f.typeSeconds),
    typeTarget: String(c.typing?.target_wpm ?? f.typeTarget),
    explanation: c.explanation,
    sourceType: c.source_type,
    sourceNote: c.source_note,
  };
}

function toBody(f: Form) {
  const choice = f.kind === 'mcq_single' || f.kind === 'mcq_multi';
  return {
    kind: f.kind,
    topic: f.topic,
    difficulty: f.difficulty,
    passageId: f.passageId || null,
    content: {
      stem: f.stem,
      options: choice ? f.options.map((text, i) => ({ id: LETTERS[i], text })).filter((o) => o.text.trim()) : [],
      answer: choice ? f.correct : f.kind === 'numeric' ? { value: Number(f.numValue), tolerance: Number(f.numTol || 0) } : f.kind === 'fill' ? { accepted: f.accepted.split('|').map((x) => x.trim()).filter(Boolean), case_sensitive: false } : null,
      coding: f.kind === 'coding' ? { languages: f.langs, starter: {}, reference: { lang: f.refLang, code: f.refCode }, tests: f.tests, time_limit_ms: Number(f.timeLimit) } : null,
      sql: f.kind === 'sql' ? { setup: f.sqlSetup, reference: f.sqlRef, order_matters: f.orderMatters } : null,
      marked: MARKED.includes(f.kind) ? { rubric: f.rubric, word_limit: f.kind === 'subjective' ? Number(f.wordLimit) : null, file_types: f.kind === 'file' ? f.fileTypes : [], max_seconds: f.kind === 'audio' ? Number(f.maxSeconds) : null } : null,
      typing: f.kind === 'typing' ? { passage: f.typePassage, seconds: Number(f.typeSeconds), target_wpm: Number(f.typeTarget) } : null,
      explanation: f.explanation,
      source_type: f.sourceType,
      source_note: f.sourceNote,
    },
  };
}

interface Checks { errors: string[]; warnings: string[]; duplicates: { item_id: string; code: string; score: number }[] }

function Editor() {
  const me = useMe();
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const isNew = id === 'new';
  const [bankId, setBankId] = useState('');
  const [bank, setBank] = useState<{ name: string; topics: { key: string; label: string }[] } | null>(null);
  const [passages, setPassages] = useState<{ passage_id: string; title: string }[]>([]);
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [checks, setChecks] = useState<Checks | null>(null);
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!router.isReady) return;
    try {
      if (isNew) {
        const b = typeof router.query.bank === 'string' ? router.query.bank : '';
        const banks = (await api<{ banks: any[] }>('/ops/banks')).banks;
        const found = banks.find((x) => x.bank_id === b);
        if (!found) return setError('Choose a bank first.');
        setBankId(b);
        setBank(found);
        setData(null);
        setChecks(null);
        setSqlError(null);
        setForm(emptyForm(found.topics[0]?.key || ''));
      } else {
        const d = await api<any>(`/ops/items/${id}`);
        setData(d);
        setBankId(d.bank.bank_id);
        setBank(d.bank);
        setForm(fromContent(d.item, d.content));
        setChecks(d.checks);
      }
    } catch (e) {
      setError(errText(e));
    }
  }, [router.isReady, router.query.bank, id, isNew]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (bankId) api<{ passages: any[] }>(`/ops/banks/${bankId}/passages`).then((r) => setPassages(r.passages.filter((p) => p.status === 'active')), () => {});
  }, [bankId]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const status: string = data?.item?.status || 'draft';
  const locked = !isNew && (status === 'in_review' || status === 'retired');
  const canWrite = canDo(me, 'ex.item.write') && !locked;

  const save = async () => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      if (isNew) {
        const r = await api<{ itemId: string; code: string }>(`/ops/banks/${bankId}/items`, { body: toBody(form) });
        router.replace(`/ops/items/${r.itemId}?saved=${r.code}`);
        return;
      }
      const r = await api<{ checks: Checks; sqlError: string | null; version: number; unchanged?: boolean }>(`/ops/items/${id}`, { method: 'PATCH', body: toBody(form) });
      setChecks(r.checks);
      setSqlError(r.sqlError);
      setMsg(r.unchanged ? 'No changes to save.' : `Saved as version ${r.version}.`);
      const d = await api<any>(`/ops/items/${id}`);
      setData(d);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (confirmNotDuplicate = false) => {
    setError('');
    setMsg('');
    try {
      await api(`/ops/items/${id}/submit`, { body: { confirmNotDuplicate } });
      setMsg('Sent for review. Someone who did not write it will solve it blind and decide.');
      load();
    } catch (e) {
      const t = errText(e);
      if (/confirm it is not a duplicate/.test(t) && window.confirm(`${t}\n\nSend it anyway?`)) return submit(true);
      setError(t);
    }
  };

  const retire = async () => {
    const reason = window.prompt('Why retire this question? (e.g. leaked, outdated, wrong key)');
    if (!reason) return;
    try {
      await api(`/ops/items/${id}/retire`, { body: { reason } });
      load();
    } catch (e) {
      setError(errText(e));
    }
  };

  if (!bank || (!isNew && !data)) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const choice = form.kind === 'mcq_single' || form.kind === 'mcq_multi';
  const savedCode = typeof router.query.saved === 'string' ? router.query.saved : '';

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/ops/banks/${bankId}`} className="text-teal underline">
          ← {bank.name}
        </Link>
      </p>
      <PageHead
        title={isNew ? 'New question' : `${data.item.code} · version ${data.item.current_version}`}
        sub={isNew ? 'Saved questions are drafts until a reviewer approves them.' : data.item.approved_version ? `Version ${data.item.approved_version} is the approved one used in papers.` : 'Not approved yet.'}
        action={!isNew && <StatusChip status={status} />}
      />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
        {savedCode && !msg && <Notice kind="ok">Saved as {savedCode}.</Notice>}
        {status === 'in_review' && <Notice kind="info">This version is being reviewed, so it cannot be edited now.</Notice>}
        {status === 'returned' && data?.reviews?.[0] && <Notice kind="warn">Returned by {data.reviews[0].reviewer_name}: “{data.reviews[0].comment}”</Notice>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <fieldset disabled={!canWrite} className="card space-y-4 lg:col-span-2">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Type">
              <select className="input" value={form.kind} onChange={(e) => set('kind', e.target.value as Kind)}>
                {Object.entries(KINDS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Topic">
              <select className="input" value={form.topic} onChange={(e) => set('topic', e.target.value)}>
                {bank.topics.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Difficulty">
              <select className="input" value={form.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
                {['easy', 'medium', 'hard'].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {passages.length > 0 && (
            <Field label="Reading passage (optional)">
              <select className="input" value={form.passageId} onChange={(e) => set('passageId', e.target.value)}>
                <option value="">None</option>
                {passages.map((p) => (
                  <option key={p.passage_id} value={p.passage_id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Question" hint={form.kind === 'fill' ? 'Show the blank as ___' : undefined}>
            <textarea className="input min-h-28" value={form.stem} onChange={(e) => set('stem', e.target.value)} />
          </Field>

          {choice && (
            <fieldset className="space-y-2">
              <legend className="label">Options (tick the correct {form.kind === 'mcq_multi' ? 'ones' : 'one'})</legend>
              {form.options.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    type={form.kind === 'mcq_multi' ? 'checkbox' : 'radio'}
                    name="correct"
                    aria-label={`Option ${LETTERS[i]} is correct`}
                    checked={form.correct.includes(LETTERS[i])}
                    onChange={(e) =>
                      set('correct', form.kind === 'mcq_multi' ? (e.target.checked ? [...form.correct, LETTERS[i]] : form.correct.filter((x) => x !== LETTERS[i])) : [LETTERS[i]])
                    }
                  />
                  <span className="w-5 font-mono text-sm">{LETTERS[i]}</span>
                  <input className="input" aria-label={`Option ${LETTERS[i]}`} value={o} onChange={(e) => set('options', form.options.map((x, j) => (j === i ? e.target.value : x)))} />
                </div>
              ))}
              <div className="flex gap-2">
                {form.options.length < 6 && (
                  <button type="button" className="btn-ghost" onClick={() => set('options', [...form.options, ''])}>
                    Add option
                  </button>
                )}
                {form.options.length > 2 && (
                  <button type="button" className="btn-ghost" onClick={() => set('options', form.options.slice(0, -1))}>
                    Remove last
                  </button>
                )}
              </div>
            </fieldset>
          )}

          {form.kind === 'numeric' && (
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Correct value">
                <input className="input" inputMode="decimal" value={form.numValue} onChange={(e) => set('numValue', e.target.value)} />
              </Field>
              <Field label="Tolerance (± allowed)" hint="0 for an exact answer">
                <input className="input" inputMode="decimal" value={form.numTol} onChange={(e) => set('numTol', e.target.value)} />
              </Field>
            </div>
          )}

          {form.kind === 'fill' && (
            <Field label="Accepted answers" hint="Separate with |. Matching ignores case and extra spaces.">
              <input className="input" value={form.accepted} onChange={(e) => set('accepted', e.target.value)} />
            </Field>
          )}

          {form.kind === 'typing' && (
            <div className="space-y-4">
              <Field label="Passage to type" hint={`100 to 3,000 characters (now ${form.typePassage.length}). Candidates type it exactly; mistakes lower their net speed.`}>
                <textarea className="input h-32" value={form.typePassage} onChange={(e) => set('typePassage', e.target.value)} />
              </Field>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Time allowed (seconds)" hint="30 to 600.">
                  <input className="input w-32" inputMode="numeric" value={form.typeSeconds} onChange={(e) => set('typeSeconds', e.target.value)} />
                </Field>
                <Field label="Net speed for full marks (words per minute)" hint="15 to 120. Below it, marks fall in proportion.">
                  <input className="input w-32" inputMode="numeric" value={form.typeTarget} onChange={(e) => set('typeTarget', e.target.value)} />
                </Field>
              </div>
            </div>
          )}

          {MARKED.includes(form.kind) && (
            <div className="space-y-4">
              <Field label="Marking guide (rubric), seen only by markers" hint="What earns full marks, part marks and none. Two markers use it on their own; a third marks if they differ.">
                <textarea className="input h-28" value={form.rubric} onChange={(e) => set('rubric', e.target.value)} />
              </Field>
              {form.kind === 'subjective' && (
                <Field label="Word limit" hint="20 to 3,000. Candidates see a counter.">
                  <input className="input w-32" inputMode="numeric" value={form.wordLimit} onChange={(e) => set('wordLimit', e.target.value)} />
                </Field>
              )}
              {form.kind === 'file' && (
                <fieldset>
                  <legend className="label">File types allowed</legend>
                  <div className="flex flex-wrap gap-4 text-sm">
                    {[
                      ['pdf', 'PDF'],
                      ['image', 'Picture (JPEG, PNG)'],
                    ].map(([v, l]) => (
                      <label key={v} className="flex items-center gap-2">
                        <input type="checkbox" checked={form.fileTypes.includes(v)} onChange={(e) => set('fileTypes', e.target.checked ? [...form.fileTypes, v] : form.fileTypes.filter((x) => x !== v))} />
                        {l}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {form.kind === 'audio' && (
                <Field label="Longest recording (seconds)" hint="15 to 600.">
                  <input className="input w-32" inputMode="numeric" value={form.maxSeconds} onChange={(e) => set('maxSeconds', e.target.value)} />
                </Field>
              )}
            </div>
          )}

          {form.kind === 'coding' && (
            <div className="space-y-4">
              <fieldset>
                <legend className="label">Languages allowed</legend>
                <div className="flex flex-wrap gap-3">
                  {LANGS.map((l) => (
                    <label key={l} className="flex items-center gap-1 text-sm">
                      <input type="checkbox" checked={form.langs.includes(l)} onChange={(e) => set('langs', e.target.checked ? [...form.langs, l] : form.langs.filter((x) => x !== l))} /> {l}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Reference solution language">
                  <select className="input" value={form.refLang} onChange={(e) => set('refLang', e.target.value)}>
                    {form.langs.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Time limit (ms)">
                  <input className="input" type="number" min={500} max={10000} value={form.timeLimit} onChange={(e) => set('timeLimit', Number(e.target.value))} />
                </Field>
              </div>
              <Field label="Reference solution">
                <textarea className="input min-h-40 font-mono text-xs" value={form.refCode} onChange={(e) => set('refCode', e.target.value)} />
              </Field>
              <fieldset className="space-y-2">
                <legend className="label">Tests (at least 1 sample and 5 hidden)</legend>
                {form.tests.map((tc, i) => (
                  <div key={i} className="grid gap-2 rounded-lg border border-rule p-2 md:grid-cols-[1fr_1fr_auto]">
                    <textarea className="input min-h-16 font-mono text-xs" aria-label={`Test ${i + 1} input`} placeholder="Input" value={tc.input} onChange={(e) => set('tests', form.tests.map((x, j) => (j === i ? { ...x, input: e.target.value } : x)))} />
                    <textarea className="input min-h-16 font-mono text-xs" aria-label={`Test ${i + 1} expected output`} placeholder="Expected output" value={tc.output} onChange={(e) => set('tests', form.tests.map((x, j) => (j === i ? { ...x, output: e.target.value } : x)))} />
                    <div className="flex flex-col gap-1 text-xs">
                      <label className="flex items-center gap-1">
                        <input type="checkbox" checked={tc.sample} onChange={(e) => set('tests', form.tests.map((x, j) => (j === i ? { ...x, sample: e.target.checked } : x)))} /> Sample (shown)
                      </label>
                      <button type="button" className="text-left text-danger underline" onClick={() => set('tests', form.tests.filter((_, j) => j !== i))}>
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
                <button type="button" className="btn-ghost" onClick={() => set('tests', [...form.tests, { input: '', output: '', sample: false }])}>
                  Add test
                </button>
              </fieldset>
              <p className="text-xs text-ink-soft">Tests are checked against the reference solution by the judge from phase E2. Until then the reviewer checks them by hand.</p>
            </div>
          )}

          {form.kind === 'sql' && (
            <div className="space-y-4">
              <Field label="Set-up (CREATE TABLE + INSERT)">
                <textarea className="input min-h-32 font-mono text-xs" value={form.sqlSetup} onChange={(e) => set('sqlSetup', e.target.value)} />
              </Field>
              <Field label="Reference query (one SELECT)">
                <textarea className="input min-h-20 font-mono text-xs" value={form.sqlRef} onChange={(e) => set('sqlRef', e.target.value)} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.orderMatters} onChange={(e) => set('orderMatters', e.target.checked)} /> Row order matters
              </label>
              {sqlError && <Notice kind="error">{sqlError}</Notice>}
              {data?.content?.sql?.expected && (
                <div className="overflow-x-auto">
                  <p className="label">Expected result (from the reference, run in a sandbox on save)</p>
                  <table className="table font-mono text-xs">
                    <thead>
                      <tr>
                        {data.content.sql.expected.columns.map((c: string) => (
                          <th key={c}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.content.sql.expected.rows.slice(0, 20).map((r: unknown[], i: number) => (
                        <tr key={i}>
                          {r.map((c, j) => (
                            <td key={j}>{String(c)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <Field label="Explanation" hint="Why the right answer is right and the others are wrong. Candidates may see it after results.">
            <textarea className="input min-h-20" value={form.explanation} onChange={(e) => set('explanation', e.target.value)} />
          </Field>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Source">
              <select className="input" value={form.sourceType} onChange={(e) => set('sourceType', e.target.value)}>
                <option value="original">Original (written by us)</option>
                <option value="faculty">Faculty</option>
                <option value="adapted">Adapted from elsewhere</option>
                <option value="industry">Industry partner</option>
              </select>
            </Field>
            <Field label="Source note">
              <input className="input" value={form.sourceNote} onChange={(e) => set('sourceNote', e.target.value)} />
            </Field>
          </div>
          {canWrite && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={save} disabled={busy}>
                {busy ? 'Saving…' : 'Save'}
              </button>
              {!isNew && (status === 'draft' || status === 'returned') && (
                <button type="button" className="btn-ghost" onClick={() => submit()} disabled={busy || (checks?.errors.length ?? 1) > 0}>
                  Send for review
                </button>
              )}
            </div>
          )}
        </fieldset>

        <div className="space-y-6">
          {checks && (
            <div className="card space-y-3">
              <h2 className="text-lg font-bold">Checks</h2>
              {checks.errors.length === 0 && <p className="text-sm text-ok">No blocking problems.</p>}
              {checks.errors.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-sm text-danger">
                  {checks.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
              {checks.warnings.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
                  {checks.warnings.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
              {checks.duplicates.length > 0 && (
                <Notice kind="warn">
                  Looks like{' '}
                  {checks.duplicates.map((d, i) => (
                    <span key={d.item_id}>
                      {i > 0 && ', '}
                      <Link className="underline" href={`/ops/items/${d.item_id}`}>
                        {d.code}
                      </Link>{' '}
                      ({Math.round(d.score * 100)}%)
                    </span>
                  ))}
                </Notice>
              )}
            </div>
          )}
          {!isNew && (
            <div className="card">
              <h2 className="mb-3 text-lg font-bold">Reviews</h2>
              {data.reviews.length === 0 ? (
                <p className="text-sm text-ink-soft">None yet.</p>
              ) : (
                <ol className="space-y-3 text-sm">
                  {data.reviews.map((r: any, i: number) => (
                    <li key={i} className="border-l-2 border-rule pl-3">
                      <p className="font-semibold">
                        v{r.version} {r.decision === 'approve' ? 'approved' : 'returned'} by {r.reviewer_name}
                      </p>
                      {r.blind_match !== null && <p className="text-xs text-ink-soft">Blind solve {r.blind_match ? 'matched the key' : 'did NOT match the key'}</p>}
                      {r.comment && <p className="text-xs">“{r.comment}”</p>}
                      <p className="text-xs text-ink-soft">{fmtDate(r.created_at)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
          {!isNew && (
            <div className="card">
              <h2 className="mb-3 text-lg font-bold">Versions</h2>
              <ol className="space-y-2 text-sm">
                {data.versions.map((v: any) => (
                  <li key={v.version}>
                    <span className="font-semibold">v{v.version}</span> · {v.created_by_name || '—'} · {fmtDate(v.created_at)}
                    {v.version === data.item.approved_version && <span className="chip ml-2 bg-ok-soft text-ok">approved</span>}
                    <p className="font-mono text-[10px] text-ink-soft">{v.content_hash.slice(0, 16)}…</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {!isNew && canDo(me, 'ex.bank.manage') && status !== 'retired' && (
            <button className="btn-danger w-full" onClick={retire}>
              Retire question
            </button>
          )}
        </div>
      </div>
    </>
  );
}

export default function ItemPage() {
  return (
    <OpsShell title="Question">
      <Editor />
    </OpsShell>
  );
}
