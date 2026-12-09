import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import { BadgeCheck, Undo2 } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { listOffers, verifyOffers, type OfferRow } from '@/lib/placementCloudApi';

/**
 * Offer proof (P6b). An offer counts in public numbers only after someone
 * records what they checked: the offer letter, or the company's result mail.
 * Drive Room offers arrive already checked (the company's result list).
 */

const PROOFS = ['Offer letter seen', 'Company result mail', 'Company result list'];

const Body: React.FC = () => {
  const [status, setStatus] = useState<'unverified' | 'verified'>('unverified');
  const [season, setSeason] = useState<string | undefined>();
  const [data, setData] = useState<{ season: string | null; seasons: string[]; total: number; verified: number; offers: OfferRow[] } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [proof, setProof] = useState(PROOFS[0]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(null);
    listOffers(season, status)
      .then((d) => {
        setData(d);
        setPicked(new Set());
      })
      .catch((e) => setError(e?.message || 'Could not load'));
  }, [season, status]);
  useEffect(load, [load]);

  const all = useMemo(() => data?.offers || [], [data]);
  const allPicked = all.length > 0 && all.every((o) => picked.has(o.offer_id));

  const act = async (undo: boolean) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await verifyOffers([...picked], proof, undo);
      setMsg(`${r.changed} offer${r.changed === 1 ? '' : 's'} ${undo ? 'moved back to unchecked' : 'marked as checked'}.`);
      load();
    } catch (e: any) {
      setError(e?.message || 'That did not work');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <div>
          <h1>Offer proof</h1>
          <p>Only offers you have checked count in published numbers and the recruiter brochure. Record what you saw for each one.</p>
        </div>
      </div>

      {data && (
        <div className={`${s.grid} ${s.g3}`}>
          <div className={`${s.card} ${s.kpi}`}>
            <small>Offers recorded · {data.season || '–'}</small>
            <strong style={{ fontSize: 22 }}>{data.total}</strong>
          </div>
          <div className={`${s.card} ${s.kpi}`}>
            <small>Checked</small>
            <strong style={{ fontSize: 22 }}>{data.verified}</strong>
          </div>
          <div className={`${s.card} ${s.kpi}`}>
            <small>Still to check</small>
            <strong style={{ fontSize: 22 }}>{data.total - data.verified}</strong>
          </div>
        </div>
      )}

      <div className={s.card} style={{ marginTop: 14 }}>
        <div className={s.cardHead} style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className={s.chips} role="tablist" aria-label="Which offers">
            {(['unverified', 'verified'] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={status === k} className={`${s.btn} ${s.btnSm} ${status === k ? s.btnTeal : s.btnGhost}`} onClick={() => setStatus(k)}>
                {k === 'unverified' ? 'To check' : 'Checked'}
              </button>
            ))}
          </div>
          {data && data.seasons.length > 1 && (
            <select className={s.select} aria-label="Season" value={data.season || ''} onChange={(e) => setSeason(e.target.value)}>
              {data.seasons.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          )}
        </div>

        {picked.size > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '4px 0 12px' }}>
            <b className="num">{picked.size} selected</b>
            {status === 'unverified' ? (
              <>
                <label htmlFor="of-proof" className="sr-only">
                  What you checked
                </label>
                <input id="of-proof" className={s.input} list="of-proofs" style={{ minWidth: 200, flex: '1 1 200px' }} value={proof} onChange={(e) => setProof(e.target.value)} />
                <datalist id="of-proofs">
                  {PROOFS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
                <button type="button" className={`${s.btn} ${s.btnTeal}`} disabled={busy || proof.trim().length < 3} onClick={() => act(false)}>
                  <BadgeCheck size={15} /> Mark as checked
                </button>
              </>
            ) : (
              <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={() => act(true)}>
                <Undo2 size={15} /> Move back to unchecked
              </button>
            )}
          </div>
        )}
        {msg && <div className={s.okBox} role="status">{msg}</div>}
        {error && <div className={s.err}>{error}</div>}

        {!data ? (
          <div className={s.skel} style={{ height: 240 }} />
        ) : all.length === 0 ? (
          <div className={s.empty}>
            <b>{status === 'unverified' ? 'Nothing to check' : 'No checked offers yet'}</b>
            {status === 'unverified' ? 'Every recorded offer this season has proof.' : 'Offers from the Drive Room arrive checked; others appear here once you mark them.'}
          </div>
        ) : (
          <div className={s.tableWrap} style={{ maxHeight: 560 }}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th style={{ width: 36 }}>
                    <input type="checkbox" aria-label="Select all" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(all.map((o) => o.offer_id)))} />
                  </th>
                  <th>Student</th>
                  <th>Company</th>
                  <th className={s.n}>CTC</th>
                  <th className={s.hideSm}>Date</th>
                  <th className={s.hideSm}>{status === 'verified' ? 'Proof' : 'Source'}</th>
                </tr>
              </thead>
              <tbody>
                {all.map((o) => (
                  <tr key={o.offer_id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${o.roll_no} ${o.company}`}
                        checked={picked.has(o.offer_id)}
                        onChange={() => {
                          const n = new Set(picked);
                          if (n.has(o.offer_id)) n.delete(o.offer_id);
                          else n.add(o.offer_id);
                          setPicked(n);
                        }}
                      />
                    </td>
                    <td>
                      <span className={s.name}>{o.name || o.roll_no}</span>
                      <span className={s.sub}>
                        {o.roll_no}
                        {o.branch ? ` · ${o.branch}` : ''}
                      </span>
                    </td>
                    <td>{o.company}</td>
                    <td className={s.n}>{o.ctc_lpa != null ? `${o.ctc_lpa} LPA` : '–'}</td>
                    <td className={s.hideSm}>{o.offer_date ? String(o.offer_date).slice(0, 10) : '–'}</td>
                    <td className={s.hideSm}>{status === 'verified' ? o.proof || '–' : o.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

const OffersPage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Offer proof">
      <Head>
        <title>Offer proof · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default OffersPage;
