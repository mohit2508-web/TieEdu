import React, { useState } from 'react';
import Head from 'next/head';
import { Upload, FileCheck2, AlertTriangle } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { commitAcademics, previewAcademics, type AcademicPreview } from '@/lib/placementCloudApi';

/**
 * Semester results import (TPO_PLACEMENT_CLOUD_PLAN.md M1.2). Paste from Excel
 * or choose a CSV; the server checks every row and writes nothing until the
 * Data Officer presses Load. Rows with problems can be skipped and fixed later.
 */
const SAMPLE = 'roll_no,semester,sgpa,cgpa,backlogs\n2315001184,5,8.12,7.94,0\n2315001185,5,6.40,6.75,1';

const Body: React.FC = () => {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<AcademicPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return setError('That file is over 5 MB. Split it into parts.');
    setFileName(f.name);
    setText(await f.text());
    setPreview(null);
    setDone(null);
  };

  const check = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setPreview(await previewAcademics(text));
    } catch (e: any) {
      setError(e?.message || 'Could not check the file');
    } finally {
      setBusy(false);
    }
  };

  const load = async () => {
    if (!preview) return;
    const problems = preview.errors.length + preview.unknown_count;
    setBusy(true);
    setError(null);
    try {
      const r = await commitAcademics(text, problems > 0, fileName ? `Semester results: ${fileName}` : 'Semester results (pasted)');
      setDone(`Loaded: ${r.inserted} new, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped` : ''}.`);
      setPreview(null);
      setText('');
      setFileName(null);
    } catch (e: any) {
      setError(e?.message || 'Could not load the rows');
    } finally {
      setBusy(false);
    }
  };

  const problems = preview ? preview.errors.length + preview.unknown_count : 0;

  return (
    <TpoShell title="Imports">
      <Head>
        <title>Imports · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={s.page} style={{ maxWidth: 1080 }}>
        <div className={s.pageHead}>
          <div>
            <h1>Semester results</h1>
            <p>Load SGPA, CGPA and backlogs for any semester. Re-loading a semester updates it. Nothing is saved until you press Load.</p>
          </div>
        </div>

        <div className={`${s.grid} ${s.g2}`}>
          <div className={s.card} style={{ display: 'grid', gap: 12 }}>
            <div className={s.cardHead} style={{ marginBottom: 0 }}>
              <h3>1. Add the sheet</h3>
              <small>CSV or paste from Excel</small>
            </div>
            <label className={`${s.btn} ${s.btnGhost}`} style={{ justifySelf: 'start' }}>
              <Upload size={15} /> Choose CSV file
              <input type="file" accept=".csv,.tsv,.txt,text/csv" style={{ display: 'none' }} onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            {fileName && <span className={s.note}>{fileName}</span>}
            <label htmlFor="imp-text" className={s.label} style={{ marginBottom: -6 }}>
              Or paste rows with a header line
            </label>
            <textarea
              id="imp-text"
              className={s.textarea}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setPreview(null);
                setDone(null);
              }}
              placeholder={SAMPLE}
              spellCheck={false}
            />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className={s.btn} onClick={check} disabled={busy || !text.trim()}>
                <FileCheck2 size={15} /> {busy && !preview ? 'Checking…' : 'Check rows'}
              </button>
              <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setText(SAMPLE)}>
                Show an example
              </button>
            </div>
            {error && <div className={s.err} role="alert">{error}</div>}
            {done && <div className={s.okBox} role="status">{done}</div>}
          </div>

          <div className={s.card} style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <div className={s.cardHead} style={{ marginBottom: 0 }}>
              <h3>Columns we understand</h3>
            </div>
            {[
              ['Roll number', 'roll_no, roll, enrollment'],
              ['Semester', 'semester, sem, term (1–12)'],
              ['SGPA', 'sgpa, spi, gpa (0–10)'],
              ['CGPA', 'cgpa, cpi (0–10)'],
              ['Live backlogs', 'backlogs, live_backlogs'],
              ['Cleared backlogs', 'cleared_backlogs (optional)'],
              ['Credits', 'credits (optional)'],
            ].map(([a, b]) => (
              <div key={a} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,9em) minmax(0,1fr)' }}>
                <span>{a}</span>
                <span className={s.note}>{b}</span>
              </div>
            ))}
            <p className={s.note} style={{ margin: 0 }}>Give at least SGPA or CGPA. Roll numbers must already exist in the student list.</p>
          </div>
        </div>

        {preview && (
          <div className={s.card} style={{ marginTop: 14, display: 'grid', gap: 14 }}>
            <div className={s.cardHead} style={{ marginBottom: 0 }}>
              <h3>2. Check and load</h3>
              <small>semester{preview.terms.length > 1 ? 's' : ''} {preview.terms.join(', ') || '–'}</small>
            </div>
            <div className={`${s.grid} ${s.g3}`}>
              <div className={s.kpi}>
                <small>Rows in file</small>
                <strong>{preview.total}</strong>
              </div>
              <div className={s.kpi}>
                <small>Ready to load</small>
                <strong style={{ color: 'var(--pc-ok)' }}>{preview.ready}</strong>
              </div>
              <div className={s.kpi}>
                <small>Need attention</small>
                <strong style={problems ? { color: 'var(--pc-org)' } : undefined}>{problems}</strong>
              </div>
            </div>
            {preview.errors.length > 0 && (
              <div className={s.tableWrap} style={{ maxHeight: 260 }}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th className={s.n}>Line</th>
                      <th>Roll</th>
                      <th>Problem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.errors.slice(0, 200).map((e, i) => (
                      <tr key={i}>
                        <td className={s.n}>{e.row}</td>
                        <td>{e.roll_no || '–'}</td>
                        <td>{e.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {preview.unknown_count > 0 && (
              <div className={s.err} style={{ display: 'flex', gap: 8 }}>
                <AlertTriangle size={16} style={{ flex: 'none', marginTop: 2 }} />
                <span>
                  {preview.unknown_count} roll number{preview.unknown_count > 1 ? 's are' : ' is'} not in the student list:{' '}
                  <span className="num">{preview.unknown_rolls.slice(0, 12).join(', ')}{preview.unknown_count > 12 ? '…' : ''}</span>
                </span>
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" className={`${s.btn} ${s.btnTeal}`} onClick={load} disabled={busy || preview.ready === 0}>
                {busy ? 'Loading…' : problems ? `Load ${preview.ready} good rows, skip ${problems}` : `Load ${preview.ready} rows`}
              </button>
              <span className={s.note}>The load is recorded in the audit log with your name.</span>
            </div>
          </div>
        )}
      </div>
    </TpoShell>
  );
};

const ImportsPage: React.FC = () => (
  <RequirePlacement>
    <Body />
  </RequirePlacement>
);

export default ImportsPage;
