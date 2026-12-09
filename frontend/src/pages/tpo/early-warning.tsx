import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { getRisk, type RiskStudent } from '@/lib/placementCloudApi';

/**
 * Early warning (TPO_PLACEMENT_CLOUD_PLAN.md wave 2): students not yet placed
 * who look likely to end the season without an offer, from 3rd semester on,
 * with the reasons, so mentors can act in time.
 */
const LEVEL: Record<string, { label: string; cls: string }> = {
  high: { label: 'High', cls: s.pBad },
  medium: { label: 'Medium', cls: s.pAmb },
  low: { label: 'Low', cls: '' },
};

const Body: React.FC = () => {
  const [data, setData] = useState<Awaited<ReturnType<typeof getRisk>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState<'all' | 'high' | 'medium' | 'low'>('high');
  useEffect(() => {
    getRisk()
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not load'));
  }, []);
  const list: RiskStudent[] = (data?.students || []).filter((x) => level === 'all' || x.level === level);

  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <div>
          <h1>Early warning</h1>
          <p>Students not yet placed who need help now: no verified skills, falling grades, backlogs, or not ready for any company that visits.</p>
        </div>
      </div>
      {error && <div className={s.err}>{error}</div>}
      {data && (
        <>
          <div className={`${s.grid} ${s.g3}`}>
            {(['high', 'medium', 'low'] as const).map((l) => (
              <div key={l} className={`${s.card} ${s.kpi}`}>
                <small>{LEVEL[l].label} risk</small>
                <strong style={{ color: l === 'high' ? 'var(--pc-bad)' : l === 'medium' ? 'var(--pc-amb)' : undefined }}>{data.counts[l]}</strong>
              </div>
            ))}
          </div>
          {data.top_reasons.length > 0 && (
            <div className={s.card} style={{ marginTop: 14 }}>
              <div className={s.cardHead}>
                <h3>Most common reasons</h3>
              </div>
              {data.top_reasons.map((r) => (
                <div key={r.reason} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                  <span style={{ color: 'var(--pc-ink)' }}>{r.reason.replace(/#/g, 'n')}</span>
                  <b className="num">{r.n}</b>
                </div>
              ))}
            </div>
          )}
          {data.students ? (
            <div className={s.card} style={{ marginTop: 14 }}>
              <div className={s.chips} role="group" aria-label="Risk level" style={{ marginBottom: 10 }}>
                {(['high', 'medium', 'low', 'all'] as const).map((l) => (
                  <button key={l} type="button" className={s.chip} aria-pressed={level === l} onClick={() => setLevel(l)}>
                    {l === 'all' ? 'All' : LEVEL[l].label}
                  </button>
                ))}
              </div>
              <div className={s.tableWrap} style={{ maxHeight: 600 }}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th className={s.hideSm}>Branch</th>
                      <th className={s.n}>CGPA</th>
                      <th>Why</th>
                      <th>Risk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((x) => (
                      <tr key={x.roll_no}>
                        <td>
                          <Link href={`/tpo/students/${encodeURIComponent(x.roll_no)}`} className={s.name} style={{ color: 'var(--pc-ink)', textDecoration: 'none' }}>
                            {x.name}
                          </Link>
                          <span className={s.sub}>{x.roll_no}</span>
                        </td>
                        <td className={s.hideSm}>{x.branch || '–'}</td>
                        <td className={s.n}>{x.cgpa != null ? x.cgpa.toFixed(2) : '–'}</td>
                        <td style={{ fontSize: 13 }}>{x.reasons.join(' · ')}</td>
                        <td>
                          <span className={`${s.pill} ${LEVEL[x.level].cls}`}>{LEVEL[x.level].label}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {list.length === 0 && <div className={s.empty}>No student at this level.</div>}
              </div>
            </div>
          ) : (
            <p className={s.note} style={{ marginTop: 14 }}>Your role sees the counts only.</p>
          )}
        </>
      )}
    </div>
  );
};

const EarlyWarningPage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Early warning">
      <Head>
        <title>Early warning · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default EarlyWarningPage;
