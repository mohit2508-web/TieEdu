import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { Check, EyeOff, X } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { usePlacement } from '@/context/PlacementContext';
import s from '@/components/pc/pc.module.css';
import { CORRECTION_FIELDS, anonymiseBatch, decideCorrection, getRetention, listCorrections, setRetention, type Correction, type RetentionView } from '@/lib/placementCloudApi';

/**
 * Data requests (P6, DPA §3.7 and §5.2): students' correction requests, and
 * how long graduated batches are kept. Anonymising a batch removes names,
 * contacts and roll numbers for good but keeps the counts that accreditation
 * reports need. It never runs on its own.
 */

const label = (f: string) => CORRECTION_FIELDS.find(([k]) => k === f)?.[1] || f;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const Requests: React.FC = () => {
  const [status, setStatus] = useState<'open' | 'done' | 'rejected'>('open');
  const [data, setData] = useState<{ counts: Record<string, number>; can_decide: boolean; requests: Correction[] } | null>(null);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    listCorrections(status).then(setData).catch((e) => setError(e?.message || 'Could not load'));
  }, [status]);
  useEffect(load, [load]);
  const decide = (id: string, st: 'done' | 'rejected') =>
    decideCorrection(id, st, reply[id] || '')
      .then(load)
      .catch((e) => setError(e?.message));

  return (
    <div className={s.card}>
      <div className={s.cardHead} style={{ flexWrap: 'wrap', gap: 8 }}>
        <h3>Correction requests from students</h3>
        <div className={s.chips} role="tablist" aria-label="Which requests">
          {(['open', 'done', 'rejected'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={status === k} className={`${s.btn} ${s.btnSm} ${status === k ? s.btnTeal : s.btnGhost}`} onClick={() => setStatus(k)}>
              {k === 'open' ? 'Waiting' : k === 'done' ? 'Fixed' : 'Not changed'}
              {data?.counts[k] ? ` · ${data.counts[k]}` : ''}
            </button>
          ))}
        </div>
      </div>
      {error && <div className={s.err}>{error}</div>}
      {!data ? (
        <div className={s.skel} style={{ height: 120 }} />
      ) : data.requests.length === 0 ? (
        <div className={s.empty}>
          <b>{status === 'open' ? 'Nothing waiting' : 'None yet'}</b>Students ask from their TiEEdu drive page under &quot;Your placement data&quot;.
        </div>
      ) : (
        data.requests.map((r) => (
          <div key={r.id} style={{ borderTop: '1px solid var(--pc-line, #e6e8ec)', padding: '10px 0' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <b style={{ color: 'var(--pc-ink)' }}>{r.name || r.roll_no}</b>
              <span className={s.note}>
                {r.roll_no}
                {r.branch ? ` · ${r.branch}` : ''} · {day(r.created_at)}
              </span>
            </div>
            <p style={{ margin: '4px 0', fontSize: 14 }}>
              <b>{label(r.field)}</b> should be: {r.requested}
            </p>
            {r.note && <p className={s.note} style={{ margin: 0 }}>“{r.note}”</p>}
            {r.reply && <p className={s.note} style={{ margin: '4px 0 0' }}>Reply: {r.reply}</p>}
            {status === 'open' && data.can_decide && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                <input
                  className={s.input}
                  style={{ flex: '1 1 220px' }}
                  aria-label={`Reply to ${r.name || r.roll_no}`}
                  placeholder="Reply to the student (needed if you keep it as is)"
                  maxLength={400}
                  value={reply[r.id] || ''}
                  onChange={(e) => setReply({ ...reply, [r.id]: e.target.value })}
                />
                <button type="button" className={`${s.btn} ${s.btnTeal} ${s.btnSm}`} onClick={() => decide(r.id, 'done')}>
                  <Check size={13} /> Mark as fixed
                </button>
                <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={() => decide(r.id, 'rejected')}>
                  <X size={13} /> Keep as is
                </button>
              </div>
            )}
          </div>
        ))
      )}
      {status === 'open' && data && data.requests.length > 0 && (
        <p className={s.note} style={{ fontSize: 12, marginTop: 8 }}>Fix the record first (Imports or the student&apos;s page), then mark the request as fixed.</p>
      )}
    </div>
  );
};

const Retention: React.FC = () => {
  const [data, setData] = useState<RetentionView | null>(null);
  const [years, setYears] = useState('');
  const [confirm, setConfirm] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    getRetention()
      .then((d) => {
        setData(d);
        setYears(d.retention_years == null ? '' : String(d.retention_years));
      })
      .catch((e) => setError(e?.message || 'Could not load'));
  }, []);
  useEffect(load, [load]);
  if (!data) return error ? <div className={s.err}>{error}</div> : <div className={s.skel} style={{ height: 160 }} />;

  return (
    <div className={s.card} style={{ marginTop: 14 }}>
      <div className={s.cardHead}>
        <h3>How long we keep graduated batches</h3>
      </div>
      <p className={s.note} style={{ marginTop: 0 }}>
        After this many years from the end of a season, the TPO Head can anonymise that batch: names, contacts, account links and roll numbers are removed for good. Placement counts stay, so accreditation sheets still add up. Nothing is anonymised automatically.
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <label htmlFor="ret-years" className={s.label} style={{ margin: 0 }}>
          Keep for
        </label>
        <input id="ret-years" className={s.input} style={{ width: 80 }} inputMode="numeric" value={years} disabled={!data.can_set} onChange={(e) => setYears(e.target.value.replace(/\D/g, ''))} placeholder="years" />
        <span className={s.note}>years after the season ends</span>
        {data.can_set && (
          <button
            type="button"
            className={`${s.btn} ${s.btnGhost} ${s.btnSm}`}
            onClick={() =>
              setRetention(years ? Number(years) : null)
                .then(() => {
                  setMsg('Saved.');
                  load();
                })
                .catch((e) => setError(e?.message))
            }
          >
            Save
          </button>
        )}
      </div>
      {msg && <div className={s.okBox} role="status" style={{ marginTop: 8 }}>{msg}</div>}
      {error && <div className={s.err} style={{ marginTop: 8 }}>{error}</div>}
      <div className={s.tableWrap} style={{ marginTop: 12 }}>
        <table className={s.table}>
          <thead>
            <tr>
              <th>Season</th>
              <th className={s.n}>Students</th>
              <th className={s.n}>Anonymised</th>
              <th>Keep until</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.seasons.map((r) => (
              <tr key={r.season}>
                <td>{r.season}</td>
                <td className={s.n}>{r.students}</td>
                <td className={s.n}>{r.anonymised}</td>
                <td>{r.keep_until ?? '–'}</td>
                <td>
                  {r.due && r.students > 0 && data.can_anonymise ? (
                    <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                      <input
                        className={s.input}
                        style={{ width: 110 }}
                        aria-label={`Type ${r.season} to confirm`}
                        placeholder={`Type ${r.season}`}
                        value={confirm[r.season] || ''}
                        onChange={(e) => setConfirm({ ...confirm, [r.season]: e.target.value })}
                      />
                      <button
                        type="button"
                        className={`${s.btn} ${s.btnGhost} ${s.btnSm}`}
                        disabled={confirm[r.season] !== r.season}
                        onClick={() =>
                          anonymiseBatch(r.season, confirm[r.season])
                            .then((x) => {
                              setMsg(`${x.students} students of ${r.season} anonymised.`);
                              load();
                            })
                            .catch((e) => setError(e?.message))
                        }
                      >
                        <EyeOff size={13} /> Anonymise
                      </button>
                    </span>
                  ) : r.due && r.students > 0 ? (
                    <span className={s.note}>Due; the TPO Head can anonymise</span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const Body: React.FC = () => {
  const { hasPermission } = usePlacement();
  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <div>
          <h1>Data requests</h1>
          <p>Students can download what you hold about them and ask for corrections. Answer each one here.</p>
        </div>
      </div>
      <Requests />
      {hasPermission('placement.audit.read') && <Retention />}
    </div>
  );
};

const DataRightsPage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Data requests">
      <Head>
        <title>Data requests · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default DataRightsPage;
