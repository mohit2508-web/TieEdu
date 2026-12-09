import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';

interface Slot { bank_id: string; topic: string; difficulty: string; count: number }
interface Section { key: string; title: string; minutes: number; marks: { correct: number; wrong: number }; passage: boolean; slots: Slot[] }
interface Spec { variety: 'randomised' | 'fixed'; shuffle_options: boolean; partial_multi: boolean; timed_sections?: boolean; sections: Section[] }
interface BankOpt { bank_id: string; name: string; is_library: boolean; topics: { key: string; label: string }[] }
interface Detail {
  assessment: { assessment_id: string; title: string; description: string; status: string; spec: Spec; latest_version: number | null; publish_requested_by: string | null; updated_by: string | null; publish_note: string | null; org_id: string };
  banks: BankOpt[];
  checks: {
    errors: string[];
    warnings: string[];
    coverage: { section: string; topic: string; difficulty: string; count: number; eligible: number; needed: number; ok: boolean }[];
    preview: { average: number; max_deviation: number; within_3pct: boolean; overlap: number } | null;
    totals: { items: number; minutes: number; maxMarks: number };
  };
  versions: { version: number; created_at: string; requested_by_name: string; approved_by_name: string; pool_size: number }[];
  changedSincePublish: boolean | null;
}

function Builder() {
  const me = useMe();
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [d, setD] = useState<Detail | null>(null);
  const [spec, setSpec] = useState<Spec | null>(null);
  const [title, setTitle] = useState('');
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    if (!id) return;
    api<Detail>(`/ops/assessments/${id}`).then(
      (r) => {
        setD(r);
        setSpec(r.assessment.spec);
        setTitle(r.assessment.title);
        setDirty(false);
      },
      (e) => setError(errText(e))
    );
  }, [id]);
  useEffect(load, [load]);

  const edit = (fn: (s: Spec) => Spec) => {
    setSpec((s) => (s ? fn(structuredClone(s)) : s));
    setDirty(true);
  };
  const act = async (path: string, body: Record<string, unknown>, ok: string, method = 'POST') => {
    setError('');
    setMsg('');
    try {
      await api(`/ops/assessments/${id}${path}`, { method, body });
      setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };

  if (!d || !spec) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const a = d.assessment;
  const editable = canDo(me, 'ex.assessment.write') && a.status === 'draft';
  const pending = a.status === 'pending_publish';
  const canPublish = canDo(me, 'ex.assessment.publish') && pending && a.publish_requested_by !== me.staff.staffId && a.updated_by !== me.staff.staffId;
  const bank = (bid: string) => d.banks.find((b) => b.bank_id === bid);
  const firstBank = d.banks[0];

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/ops/assessments" className="back-link">
          ← Assessments
        </Link>
      </p>
      <PageHead
        title={a.title}
        sub={`${d.checks.totals.items} questions · ${d.checks.totals.minutes} minutes · ${d.checks.totals.maxMarks} marks${a.latest_version ? ` · published v${a.latest_version}${d.changedSincePublish ? ' (changed since)' : ''}` : ''}`}
        action={<StatusChip status={pending ? 'pending' : a.latest_version ? 'active' : 'draft'} />}
      />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
        {a.publish_note && a.status === 'draft' && <Notice kind="info">Last publish note: “{a.publish_note}”</Notice>}
        {pending && !canPublish && <Notice kind="info">Waiting for a different person (who did not request or last edit it) to publish.</Notice>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <fieldset disabled={!editable} className="min-w-0 space-y-4 lg:col-span-2">
          <div className="card grid gap-4">
            <div className="md:col-span-3">
              <Field label="Title">
                <input className="input" value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} />
              </Field>
            </div>
            <Field label="Papers">
              <select className="input" value={spec.variety} onChange={(e) => edit((s) => ({ ...s, variety: e.target.value as Spec['variety'] }))}>
                <option value="randomised">Randomised: a different equal paper each</option>
                <option value="fixed">Fixed: same questions, order shuffled</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-rule/80 bg-sand/40 px-3.5 py-2 text-sm font-medium transition hover:border-teal/30">
              <input type="checkbox" checked={spec.shuffle_options} onChange={(e) => edit((s) => ({ ...s, shuffle_options: e.target.checked }))} /> Shuffle options
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-rule/80 bg-sand/40 px-3.5 py-2 text-sm font-medium transition hover:border-teal/30">
              <input type="checkbox" checked={spec.partial_multi} onChange={(e) => edit((s) => ({ ...s, partial_multi: e.target.checked }))} /> Part marks on multiple choice
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-rule/80 bg-sand/40 px-3.5 py-2 text-sm font-medium transition hover:border-teal/30" title="Each section has its own time on the server; only the current section can be answered; candidates may move on early but cannot go back.">
              <input type="checkbox" checked={!!spec.timed_sections} onChange={(e) => edit((s) => ({ ...s, timed_sections: e.target.checked }))} /> Timed sections (each section has its own time; no going back)
            </label>
            </div>
          </div>

          {spec.sections.map((sec, si) => (
            <div key={si} className="card space-y-3">
              <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_auto] md:items-end">
                <Field label="Section title">
                  <input className="input" value={sec.title} onChange={(e) => edit((s) => { s.sections[si].title = e.target.value; return s; })} />
                </Field>
                <Field label="Minutes">
                  <input className="input" type="number" min={1} value={sec.minutes} onChange={(e) => edit((s) => { s.sections[si].minutes = Number(e.target.value); return s; })} />
                </Field>
                <Field label="Marks if right">
                  <input className="input" type="number" step="0.25" value={sec.marks.correct} onChange={(e) => edit((s) => { s.sections[si].marks.correct = Number(e.target.value); return s; })} />
                </Field>
                <Field label="Marks if wrong">
                  <input className="input" type="number" step="0.25" max={0} value={sec.marks.wrong} onChange={(e) => edit((s) => { s.sections[si].marks.wrong = Number(e.target.value); return s; })} />
                </Field>
                <button type="button" className="btn-ghost" onClick={() => edit((s) => { s.sections.splice(si, 1); return s; })}>
                  Remove
                </button>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={sec.passage} onChange={(e) => edit((s) => { s.sections[si].passage = e.target.checked; return s; })} /> All questions from one reading passage
              </label>
              <div className="-mx-5 overflow-x-auto px-5">
              <table className="table min-w-[560px]">
                <thead>
                  <tr>
                    <th>Bank</th>
                    <th>Topic</th>
                    <th>Level</th>
                    <th>Questions</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {sec.slots.map((sl, li) => (
                    <tr key={li}>
                      <td>
                        <select className="input" aria-label="Bank" value={sl.bank_id} onChange={(e) => edit((s) => { s.sections[si].slots[li] = { ...sl, bank_id: e.target.value, topic: bank(e.target.value)?.topics[0]?.key || '' }; return s; })}>
                          {d.banks.map((b) => (
                            <option key={b.bank_id} value={b.bank_id}>
                              {b.name}
                              {b.is_library ? ' (library)' : ''}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select className="input min-w-[9rem]" aria-label="Topic" value={sl.topic} onChange={(e) => edit((s) => { s.sections[si].slots[li].topic = e.target.value; return s; })}>
                          {(bank(sl.bank_id)?.topics || []).map((t) => (
                            <option key={t.key} value={t.key}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select className="input min-w-[7rem]" aria-label="Level" value={sl.difficulty} onChange={(e) => edit((s) => { s.sections[si].slots[li].difficulty = e.target.value; return s; })}>
                          {['easy', 'medium', 'hard'].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input className="input w-20" aria-label="Questions" type="number" min={1} value={sl.count} onChange={(e) => edit((s) => { s.sections[si].slots[li].count = Number(e.target.value); return s; })} />
                      </td>
                      <td>
                        <button type="button" className="text-sm text-danger underline" onClick={() => edit((s) => { s.sections[si].slots.splice(li, 1); return s; })}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              {firstBank && (
                <button type="button" className="btn-ghost" onClick={() => edit((s) => { s.sections[si].slots.push({ bank_id: firstBank.bank_id, topic: firstBank.topics[0]?.key || '', difficulty: 'easy', count: 5 }); return s; })}>
                  Add slot
                </button>
              )}
            </div>
          ))}
          {editable && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => edit((s) => { s.sections.push({ key: `s${s.sections.length + 1}`, title: `Section ${s.sections.length + 1}`, minutes: 20, marks: { correct: 1, wrong: 0 }, passage: false, slots: [] }); return s; })}
              >
                Add section
              </button>
              <button type="button" className="btn-primary" disabled={!dirty} onClick={() => act('', { title, spec }, 'Saved. Checks updated.', 'PATCH')}>
                Save blueprint
              </button>
            </div>
          )}
          {!d.banks.length && <Notice kind="warn">No banks can be used here yet. Create a bank for this organisation, or a TiEEdu library bank.</Notice>}
        </fieldset>

        <div className="space-y-6">
          <div className="card space-y-3">
            <h2 className="text-lg font-bold">Checks</h2>
            {dirty && <Notice kind="warn">Save to update the checks.</Notice>}
            {d.checks.errors.length === 0 ? <p className="text-sm text-ok">Ready to publish.</p> : (
              <ul className="list-disc space-y-1 pl-5 text-sm text-danger">
                {d.checks.errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
            {d.checks.warnings.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
                {d.checks.warnings.map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
            {d.checks.coverage.length > 0 && (
              <table className="table text-xs">
                <thead>
                  <tr>
                    <th>Slot</th>
                    <th>Approved</th>
                    <th>Needed</th>
                  </tr>
                </thead>
                <tbody>
                  {d.checks.coverage.map((c, i) => (
                    <tr key={i} className={c.ok ? '' : 'text-danger'}>
                      <td>
                        {c.section}: {c.topic} ({c.difficulty}) × {c.count}
                      </td>
                      <td>{c.eligible}</td>
                      <td>{c.needed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {d.checks.preview && (
              <p className="text-xs text-ink-soft">
                Across 20 sample papers, difficulty varies by {Math.round(d.checks.preview.max_deviation * 100)}% ({d.checks.preview.within_3pct ? 'within' : 'outside'} the 3% target). Two candidates share about{' '}
                {Math.round(d.checks.preview.overlap * 100)}% of their questions.
              </p>
            )}
            {a.status === 'draft' && canDo(me, 'ex.assessment.write') && (
              <button className="btn-primary w-full" disabled={dirty || d.checks.errors.length > 0} onClick={() => act('/request-publish', {}, 'Sent for publishing. A different person must check and publish it.')}>
                Request publishing
              </button>
            )}
            {pending && canDo(me, 'ex.assessment.write') && a.publish_requested_by === me.staff.staffId && (
              <button className="btn-ghost w-full" onClick={() => act('/withdraw', {}, 'Request withdrawn.')}>
                Withdraw request
              </button>
            )}
            {canPublish && (
              <>
                <button className="btn-primary w-full" onClick={() => window.confirm('Publish this version? Drives can then use it.') && act('/publish', {}, 'Published.')}>
                  Publish
                </button>
                <button
                  className="btn-danger w-full"
                  onClick={() => {
                    const note = window.prompt('What must change before it can be published?');
                    if (note) act('/reject', { note }, 'Sent back.');
                  }}
                >
                  Send back
                </button>
              </>
            )}
          </div>
          <div className="card">
            <h2 className="mb-3 text-lg font-bold">Published versions</h2>
            {d.versions.length === 0 ? (
              <p className="text-sm text-ink-soft">None yet.</p>
            ) : (
              <ol className="space-y-2 text-sm">
                {d.versions.map((v) => (
                  <li key={v.version}>
                    <span className="font-semibold">v{v.version}</span> · pool of {v.pool_size} questions
                    <p className="text-xs text-ink-soft">
                      Asked by {v.requested_by_name}, published by {v.approved_by_name}, {fmtDate(v.created_at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default function AssessmentPage() {
  return (
    <OpsShell title="Assessment">
      <Builder />
    </OpsShell>
  );
}
