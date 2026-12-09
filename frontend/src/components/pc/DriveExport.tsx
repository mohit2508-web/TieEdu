'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Lock, FileSpreadsheet } from 'lucide-react';
import s from './pc.module.css';
import { downloadExport, driveExportInfo, requestDriveExport, type ExportInfo } from '@/lib/placementCloudApi';

/**
 * Company-format export (wave 3 #1): pick the company's columns once (they are
 * remembered per company), ask, the TPO Head approves, download within 10
 * minutes. The file carries who asked, who approved and why.
 */
export const DriveExport: React.FC<{ driveId: string }> = ({ driveId }) => {
  const [info, setInfo] = useState<ExportInfo | null>(null);
  const [cols, setCols] = useState<string[]>([]);
  const [audience, setAudience] = useState('registered');
  const [purpose, setPurpose] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => {
    driveExportInfo(driveId)
      .then((r) => {
        setInfo(r);
        setCols((c) => (c.length ? c : r.template));
      })
      .catch(() => setInfo(null));
  }, [driveId]);
  useEffect(load, [load]);
  if (!info) return null;

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const r = await requestDriveExport(driveId, { audience, columns: cols, purpose });
      setMsg({ ok: true, text: r.status === 'approved' ? 'Approved. Download it below within 10 minutes.' : 'Sent to the TPO Head for approval.' });
      load();
    } catch (e2: any) {
      setMsg({ ok: false, text: e2?.message || 'Could not ask for the file' });
    }
  };

  const get = async (id: string) => {
    setMsg(null);
    try {
      const f = await downloadExport(id);
      const url = URL.createObjectURL(new Blob([f.csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = f.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      load();
    } catch (e2: any) {
      setMsg({ ok: false, text: e2?.message || 'Could not download' });
    }
  };

  const live = (x: { status: string; expires_at: string | null }) => x.status === 'approved' && !!x.expires_at && new Date(x.expires_at).getTime() > Date.now();

  return (
    <div className={s.card}>
      <div className={s.cardHead}>
        <h3>List for the company</h3>
        <small>{info.can_approve ? 'your own requests are approved at once' : 'the TPO Head approves every file'}</small>
      </div>
      <form onSubmit={ask} style={{ display: 'grid', gap: 10 }}>
        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend className={s.label}>Columns, in the company&apos;s order</legend>
          <div className={s.chips}>
            {info.columns.map((c) => {
              const on = cols.includes(c.id);
              const locked = c.pii && !info.can_pii;
              return (
                <button key={c.id} type="button" className={s.chip} aria-pressed={on} disabled={locked} title={locked ? 'Needs permission to see contact details' : undefined} onClick={() => setCols(on ? cols.filter((x) => x !== c.id) : [...cols, c.id])} style={locked ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}>
                  {c.pii && <Lock size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />}
                  {c.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label htmlFor="ex-aud" className="sr-only">
            Which students
          </label>
          <select id="ex-aud" className={s.select} value={audience} onChange={(e) => setAudience(e.target.value)}>
            <option value="registered">Registered students</option>
            <option value="eligible">All eligible students</option>
            <option value="shortlisted">Shortlisted (cleared round 1)</option>
            <option value="selected">Selected</option>
          </select>
          <label htmlFor="ex-why" className="sr-only">
            What the file is for
          </label>
          <input id="ex-why" className={s.input} style={{ flex: '1 1 220px' }} maxLength={200} placeholder="What is it for? e.g. Shortlist for Infosys HR" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
        </div>
        {msg && <div className={msg.ok ? s.okBox : s.err}>{msg.text}</div>}
        <div>
          <button type="submit" className={`${s.btn} ${s.btnGhost}`} disabled={!cols.length || purpose.trim().length < 5}>
            <FileSpreadsheet size={15} /> {info.can_approve ? 'Make the file' : 'Ask for the file'}
          </button>
        </div>
      </form>
      {info.exports.length > 0 && (
        <div style={{ marginTop: 12 }}>
          {info.exports.map((x) => (
            <div key={x.id} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
              <span>
                <span style={{ color: 'var(--pc-ink)' }}>{x.purpose}</span>
                <span className={s.sub}>
                  {x.audience} · {x.columns.length} columns · {new Date(x.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  {x.downloads ? ` · downloaded ${x.downloads}×` : ''}
                </span>
              </span>
              {x.mine && live(x) ? (
                <button type="button" className={`${s.btn} ${s.btnTeal} ${s.btnSm}`} onClick={() => get(x.id)}>
                  <Download size={14} /> Download
                </button>
              ) : (
                <span className={`${s.pill} ${x.status === 'approved' ? '' : x.status === 'pending' ? s.pAmb : s.pBad}`}>{x.status === 'approved' ? 'Link expired' : x.status === 'pending' ? 'Waiting for Head' : 'Not approved'}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
