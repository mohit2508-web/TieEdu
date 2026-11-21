import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { Button, Card, Empty, ErrorNote, Field, inputCls, Sheet, Skeleton, toast, cx } from '@/components/track/ui';
import { fmtDate, istToday, tdownload, tget, tsend } from '@/lib/trackApi';

const KINDS = [['daily', 'Daily test'], ['weekly', 'Weekly test'], ['mock', 'Mock test'], ['company', 'Company test']];
interface TestRow { id: string; title: string; kind: string; company_tag: string; date: string; max_marks: number; pass_pct: number; batch_id: string | null; batch_name: string; entered: number; eligible: number; avg_pct: number | null; editable: boolean }
interface Grid {
  test: TestRow;
  students: { id: string; name: string; roll_no: string; batch_name: string; score: { marks: number | null; attempted: boolean; attentiveness: number | null } | null }[];
  editable: boolean;
}

function MarksGrid({ testId, onBack }: { testId: string; onBack: () => void }) {
  const [g, setG] = useState<Grid | null>(null);
  const [vals, setVals] = useState<Record<string, { marks: string; absent: boolean; att: number | null; touched: boolean }>>({});
  const [busy, setBusy] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csv, setCsv] = useState('');
  const [csvPreview, setCsvPreview] = useState<{ matched: number; errors: { line: number; message: string }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const load = useCallback(async () => {
    try {
      const r = await tget<Grid>(`/tests/${testId}`);
      setG(r);
      const v: typeof vals = {};
      r.students.forEach((s) => { v[s.id] = { marks: s.score?.marks != null ? String(s.score.marks) : '', absent: !!s.score && !s.score.attempted, att: s.score?.attentiveness ?? null, touched: false }; });
      setVals(v);
    } catch (e: any) { setError(e.message); }
  }, [testId]);
  useEffect(() => { void load(); }, [load]);

  const stats = useMemo(() => {
    if (!g) return null;
    const nums = Object.values(vals).filter((v) => !v.absent && v.marks !== '').map((v) => Number(v.marks)).filter((n) => Number.isFinite(n));
    if (!nums.length) return null;
    const max = g.test.max_marks;
    return {
      avg: Math.round((nums.reduce((a, b) => a + b, 0) / nums.length / max) * 100),
      hi: Math.max(...nums), lo: Math.min(...nums), n: nums.length,
      fail: nums.filter((n) => (n / max) * 100 < g.test.pass_pct).length,
    };
  }, [vals, g]);

  const save = async () => {
    if (!g) return;
    const rows = Object.entries(vals).filter(([, v]) => v.touched).map(([member_id, v]) => {
      if (v.absent) return { member_id, attempted: false, marks: null, attentiveness: v.att };
      if (v.marks === '') return { member_id, clear: true };
      return { member_id, marks: Number(v.marks), attempted: true, attentiveness: v.att };
    });
    if (!rows.length) return toast('Nothing changed');
    const bad = rows.find((r: any) => r.attempted && (!Number.isFinite(r.marks) || r.marks < 0 || r.marks > g.test.max_marks));
    if (bad) return toast(`Marks must be from 0 to ${g.test.max_marks}.`, 'err');
    setBusy(true);
    try { const r = await tsend<{ saved: number }>('PUT', `/tests/${g.test.id}/scores`, { rows }); toast(`Saved marks for ${r.saved} students`); void load(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  const previewCsv = async (commit = false) => {
    try {
      const r = await tsend<any>('POST', `/tests/${testId}/scores-csv`, { csv, commit, skip_errors: commit });
      if (commit) { toast(`Saved ${r.saved} marks${r.skipped ? `, skipped ${r.skipped}` : ''}`); setCsvOpen(false); setCsv(''); setCsvPreview(null); void load(); } else setCsvPreview(r);
    } catch (e: any) { toast(e.message, 'err'); }
  };

  if (error) return <ErrorNote error={error} />;
  if (!g) return <Skeleton className="h-96" />;
  const ro = !g.editable;
  const t = g.test;

  return (
    <div className="space-y-4">
      <Sheet open={csvOpen} onClose={() => setCsvOpen(false)} title="Upload marks (CSV)" wide
        footer={<><Button variant="ghost" onClick={() => setCsvOpen(false)}>Cancel</Button><Button onClick={() => previewCsv(false)} disabled={!csv.trim()}>Check</Button><Button variant="primary" disabled={!csvPreview || !csvPreview.matched} onClick={() => previewCsv(true)}>Save {csvPreview?.matched || ''} marks</Button></>}>
        <p className="mb-2 text-sm text-muted">Columns: <code>roll_no</code> (or <code>email</code>) and <code>marks</code>. Leave marks blank or write AB for absent. You can paste straight from Excel.</p>
        <input type="file" accept=".csv,.txt" className="mb-2 text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setCsv(await f.text()); setCsvPreview(null); } }} />
        <textarea className={`${inputCls} min-h-[160px] font-mono text-xs`} value={csv} onChange={(e) => { setCsv(e.target.value); setCsvPreview(null); }} placeholder={'roll_no,marks\n101,42\n102,AB'} />
        {csvPreview && (
          <div className="mt-3 text-sm">
            <div className="font-medium text-heading">{csvPreview.matched} rows match students.</div>
            {csvPreview.errors.length > 0 && <ul className="mt-1 max-h-40 overflow-y-auto text-xs text-danger">{csvPreview.errors.map((e) => <li key={e.line}>Line {e.line}: {e.message}</li>)}</ul>}
          </div>
        )}
      </Sheet>

      <button onClick={onBack} className="text-sm text-link hover:underline">← All tests</button>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-heading">{t.title}</div>
            <div className="text-sm text-muted">{fmtDate(t.date, true)} · {KINDS.find(([k]) => k === t.kind)?.[1]}{t.company_tag ? ` · ${t.company_tag}` : ''} · out of {t.max_marks} · pass {t.pass_pct}% · {t.batch_name}</div>
          </div>
          {!ro && <Button onClick={() => setCsvOpen(true)}>⇪ Upload CSV</Button>}
        </div>
        {stats && (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[['Entered', `${stats.n}/${g.students.length}`], ['Average', `${stats.avg}%`], ['Highest', `${stats.hi}`], ['Lowest', `${stats.lo}`], ['Below pass', String(stats.fail)]].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-paper px-3 py-2"><div className="text-[11px] uppercase tracking-wide text-muted">{l}</div><div className="text-lg font-bold tabular-nums text-heading">{v}</div></div>
            ))}
          </div>
        )}
      </Card>

      <Card pad={false}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted">
            <tr className="border-b border-line"><th className="px-4 py-2.5 font-medium">Student</th><th className="hidden px-3 font-medium sm:table-cell">Batch</th><th className="px-3 font-medium">Marks / {t.max_marks}</th><th className="px-3 font-medium">Absent</th><th className="hidden px-3 font-medium md:table-cell">Attentive</th></tr>
          </thead>
          <tbody>
            {g.students.map((s, i) => {
              const v = vals[s.id];
              if (!v) return null;
              const n = Number(v.marks);
              const low = !v.absent && v.marks !== '' && (n / t.max_marks) * 100 < t.pass_pct;
              const over = v.marks !== '' && (!Number.isFinite(n) || n > t.max_marks || n < 0);
              return (
                <tr key={s.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2"><div className="font-medium text-heading">{s.name}</div><div className="text-xs text-muted">{s.roll_no}</div></td>
                  <td className="hidden px-3 text-xs sm:table-cell">{s.batch_name}</td>
                  <td className="px-3">
                    <input ref={(el) => { inputs.current[i] = el; }} inputMode="decimal" disabled={ro || v.absent}
                      className={cx('w-24 rounded-lg border bg-card px-2 py-1.5 text-right tabular-nums', over ? 'border-danger' : 'border-line', low && 'text-danger')}
                      value={v.absent ? '' : v.marks}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); inputs.current[i + 1]?.focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); inputs.current[i - 1]?.focus(); } }}
                      onChange={(e) => setVals((x) => ({ ...x, [s.id]: { ...x[s.id], marks: e.target.value.replace(/[^\d.]/g, ''), touched: true } }))} aria-label={`Marks for ${s.name}`} />
                  </td>
                  <td className="px-3"><input type="checkbox" className="h-4 w-4" disabled={ro} checked={v.absent} onChange={(e) => setVals((x) => ({ ...x, [s.id]: { ...x[s.id], absent: e.target.checked, touched: true } }))} aria-label={`${s.name} absent`} /></td>
                  <td className="hidden px-3 md:table-cell">
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((k) => (
                        <button key={k} disabled={ro} onClick={() => setVals((x) => ({ ...x, [s.id]: { ...x[s.id], att: x[s.id].att === k ? null : k, touched: true } }))}
                          className={cx('h-6 w-6 rounded-md text-[11px]', v.att !== null && k <= v.att ? 'trk-accent-bg text-white' : 'border border-line text-muted')} aria-label={`Attentive ${k}`}>{k}</button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      {!ro && <div className="sticky bottom-3 z-30 flex justify-end"><Button variant="primary" className="shadow-lg" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save marks'}</Button></div>}
    </div>
  );
}

function TestsList() {
  const router = useRouter();
  const { me } = useTrack();
  const testId = typeof router.query.test === 'string' ? router.query.test : '';
  const [batch, setBatch] = useState('');
  const [list, setList] = useState<TestRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const isHead = me.role === 'head' || me.role === 'super';
  const batches = me.batches || [];
  const [form, setForm] = useState({ batch_id: '', kind: 'daily', title: '', company_tag: '', date: istToday(), max_marks: '20', pass_pct: '40' });

  const load = useCallback(async () => {
    try { setList((await tget<{ tests: TestRow[] }>(`/tests${batch ? `?batch=${batch}` : ''}`)).tests); } catch (e: any) { setError(e.message); }
  }, [batch]);
  useEffect(() => { if (!testId) void load(); }, [load, testId]);

  const create = async () => {
    try {
      const batchId = form.batch_id === 'all' ? null : form.batch_id || (isHead ? null : batches[0]?.id);
      const r = await tsend<{ id: string }>('POST', '/tests', { ...form, batch_id: batchId, max_marks: Number(form.max_marks), pass_pct: Number(form.pass_pct) });
      setOpen(false);
      void router.push(`/track/tests?test=${r.id}`);
    } catch (e: any) { toast(e.message, 'err'); }
  };
  const remove = async (t: TestRow) => {
    if (!confirm(`Delete "${t.title}"${t.entered ? ` and its ${t.entered} marks` : ''}?`)) return;
    try { await tsend('DELETE', `/tests/${t.id}`); toast('Test deleted'); void load(); } catch (e: any) { toast(e.message, 'err'); }
  };

  if (testId) return <MarksGrid testId={testId} onBack={() => router.push('/track/tests')} />;
  const canCreate = me.role !== 'viewer' && (isHead || batches.length > 0);

  return (
    <div className="space-y-4">
      <Sheet open={open} onClose={() => setOpen(false)} title="New test"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" disabled={!form.title.trim()} onClick={create}>Create and enter marks</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Field label="Title"><input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Weekly Test 3 — Quant + Reasoning" /></Field></div>
          <Field label="Type"><select className={inputCls} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="For">
            <select className={inputCls} value={form.batch_id || (isHead ? 'all' : batches[0]?.id || '')} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
              {isHead && <option value="all">All batches</option>}
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Maximum marks"><input className={inputCls} inputMode="decimal" value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} /></Field>
          <Field label="Pass mark %"><input className={inputCls} inputMode="decimal" value={form.pass_pct} onChange={(e) => setForm({ ...form, pass_pct: e.target.value })} /></Field>
          {form.kind === 'company' && <Field label="Company"><input className={inputCls} value={form.company_tag} onChange={(e) => setForm({ ...form, company_tag: e.target.value })} placeholder="e.g. Infosys" /></Field>}
        </div>
      </Sheet>

      <div className="flex flex-wrap items-center gap-2">
        {batches.length > 1 && (
          <select className="rounded-xl border border-line bg-card px-3 py-2 text-sm" value={batch} onChange={(e) => setBatch(e.target.value)} aria-label="Batch">
            <option value="">All batches</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => tdownload(`/reports/marks.csv${batch ? `?batch=${batch}` : ''}`).catch((e) => toast(e.message, 'err'))}>⇩ All marks (CSV)</Button>
          {canCreate && <Button variant="primary" onClick={() => setOpen(true)}>+ New test</Button>}
        </div>
      </div>
      {error && <ErrorNote error={error} onRetry={load} />}
      {!list && !error && <Skeleton className="h-80" />}
      {list && list.length === 0 && <Empty title="No tests yet">Create a daily or weekly test, then enter marks or upload a CSV.</Empty>}
      {list && list.length > 0 && (
        <Card pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">Date</th><th className="px-3 font-medium">Test</th><th className="px-3 font-medium">Type</th><th className="px-3 font-medium">For</th><th className="px-3 text-right font-medium">Marks entered</th><th className="px-3 text-right font-medium">Average</th><th className="px-3" /></tr>
              </thead>
              <tbody>
                {list.map((t) => (
                  <tr key={t.id} className="border-b border-line last:border-0 hover:bg-paper">
                    <td className="px-5 py-2.5">{fmtDate(t.date, true)}</td>
                    <td className="px-3 font-medium text-heading">{t.title}{t.company_tag && <span className="ml-1 text-xs text-muted">· {t.company_tag}</span>}</td>
                    <td className="px-3 capitalize">{t.kind}</td>
                    <td className="px-3 text-xs">{t.batch_name}</td>
                    <td className={cx('px-3 text-right tabular-nums', t.entered < t.eligible && t.date < istToday() && 'text-danger')}>{t.entered}/{t.eligible}</td>
                    <td className="px-3 text-right font-semibold tabular-nums">{t.avg_pct === null ? '—' : `${t.avg_pct}%`}</td>
                    <td className="whitespace-nowrap px-3 text-right">
                      <Link href={`/track/tests?test=${t.id}`} className="text-link hover:underline">{t.entered ? 'View marks' : 'Enter marks'}</Link>
                      {t.editable && me.role !== 'viewer' && <button className="ml-3 text-xs text-muted hover:text-danger" onClick={() => remove(t)}>Delete</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

export default function TestsPage() {
  return (
    <TrackShell title="Tests & marks" roles={['head', 'viewer', 'super', 'trainer']}>
      <TestsList />
    </TrackShell>
  );
}
