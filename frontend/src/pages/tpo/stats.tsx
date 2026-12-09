import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { Copy, ExternalLink, Globe, EyeOff } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { mainSiteUrl } from '@/lib/tpoHost';
import { usePlacement } from '@/context/PlacementContext';
import { getStats, publishStats, type StatsOverview, type VerifiedStats } from '@/lib/placementCloudApi';

/**
 * Public placement record (P6b). Numbers count only checked offers; the TPO
 * Head publishes a frozen snapshot, which tieedu.in/placement-record/<college>
 * and the image badge show with its date. Aggregates only.
 */

const lpa = (v: number | null) => (v == null ? '–' : `${v} LPA`);

const Numbers: React.FC<{ st: VerifiedStats }> = ({ st }) => (
  <>
    <div className={`${s.grid} ${s.g4}`}>
      {(
        [
          ['Placed (checked offers)', `${st.placed} of ${st.seeking}`],
          ['Placement rate', st.rate != null ? `${st.rate}%` : '–'],
          ['Median salary', lpa(st.median_ctc)],
          ['Recruiters', String(st.recruiters)],
        ] as const
      ).map(([k, v]) => (
        <div key={k} className={`${s.card} ${s.kpi}`}>
          <small>{k}</small>
          <strong style={{ fontSize: 22 }}>{v}</strong>
        </div>
      ))}
    </div>
    <p className={s.note} style={{ fontSize: 13, margin: '10px 0 0' }}>
      {st.students} final-year students; {st.opted_out} chose higher studies, a start-up or not to sit placements, so {st.seeking} sought placement.{' '}
      {st.offers_verified} of {st.offers_recorded} recorded offers are checked; unchecked offers are left out.
      {st.median_ctc == null && st.placed > 0 ? ' Salary figures appear once 5 checked offers have a CTC.' : ''}
    </p>
    {st.branches.length > 0 && (
      <div className={s.tableWrap} style={{ marginTop: 12 }}>
        <table className={s.table}>
          <thead>
            <tr>
              <th>Branch</th>
              <th className={s.n}>Seeking</th>
              <th className={s.n}>Placed</th>
              <th className={s.n}>Rate</th>
            </tr>
          </thead>
          <tbody>
            {st.branches.map((b) => (
              <tr key={b.branch}>
                <td>{b.branch}</td>
                <td className={s.n}>{b.seeking}</td>
                <td className={s.n}>{b.placed}</td>
                <td className={s.n}>{b.rate != null ? `${b.rate}%` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </>
);

const Body: React.FC = () => {
  const { hasPermission } = usePlacement();
  const isHead = hasPermission('placement.nudges.approve');
  const [season, setSeason] = useState<string | undefined>();
  const [data, setData] = useState<StatsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    getStats(season).then(setData).catch((e) => setError(e?.message || 'Could not load'));
  }, [season]);
  useEffect(load, [load]);

  if (error) return <div className={s.page}><div className={s.err}>{error}</div></div>;
  if (!data) return <div className={s.page}><div className={s.skel} style={{ height: 300 }} /></div>;
  if (!data.season || !data.live) {
    return (
      <div className={s.page}>
        <div className={s.card}>
          <div className={s.empty}>
            <b>No batch recorded yet</b>Load a season&apos;s student list and offers first.
          </div>
        </div>
      </div>
    );
  }
  const published = data.published.find((p) => p.season_id === data.season);
  const pageUrl = data.slug && typeof window !== 'undefined' ? mainSiteUrl(`/placement-record/${data.slug}`) : '';
  const absolute = pageUrl.startsWith('http') ? pageUrl : typeof window !== 'undefined' ? `${window.location.origin}${pageUrl}` : pageUrl;
  const badge = absolute ? absolute.replace(/\/placement-record\/.*$/, `/api/placement/public/stats/${data.slug}/badge.svg`) : '';
  const embed = `<a href="${absolute}"><img src="${badge}" alt="Placement record, verified on TiEEdu" width="360" height="76"></a>`;

  const doPublish = async (unpublish: boolean) => {
    setBusy(true);
    try {
      await publishStats(data.season as string, unpublish);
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
          <h1>Public placement record · {data.season}</h1>
          <p>Numbers you can show parents, students and recruiters. Only checked offers count, and nothing goes public until the TPO Head publishes it.</p>
        </div>
        {data.seasons.length > 1 && (
          <select className={s.select} aria-label="Season" value={data.season} onChange={(e) => setSeason(e.target.value)}>
            {data.seasons.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className={s.card}>
        <div className={s.cardHead} style={{ flexWrap: 'wrap', gap: 8 }}>
          <h3>Today, from checked offers</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {data.can_publish && (
              <button type="button" className={`${s.btn} ${s.btnTeal}`} disabled={busy} onClick={() => doPublish(false)}>
                <Globe size={15} /> {published ? 'Publish again' : 'Publish'}
              </button>
            )}
          </div>
        </div>
        <Numbers st={data.live} />
        {data.reason && <p className={s.note} style={{ marginTop: 10 }}>Cannot publish yet: {data.reason}.</p>}
        {!data.reason && !isHead && <p className={s.note} style={{ marginTop: 10 }}>Only the TPO Head can publish.</p>}
      </div>

      <div className={s.card} style={{ marginTop: 14 }}>
        <div className={s.cardHead}>
          <h3>Published</h3>
        </div>
        {data.published.length === 0 ? (
          <div className={s.empty}>
            <b>Nothing published</b>Once published, the numbers are frozen with their date. Publish again to update them.
          </div>
        ) : (
          <>
            {data.published.map((p) => (
              <div key={p.season_id} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto auto' }}>
                <span>
                  {p.season_id}: {p.snapshot.placed} of {p.snapshot.seeking} placed
                </span>
                <span className={s.note}>as of {p.snapshot.as_of}</span>
                {isHead ? (
                  <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} disabled={busy} onClick={() => publishStats(p.season_id, true).then(load)}>
                    <EyeOff size={13} /> Take down
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
            {absolute && (
              <div style={{ marginTop: 14 }}>
                <a className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} href={absolute} target="_blank" rel="noreferrer">
                  <ExternalLink size={13} /> Open the public page
                </a>
                <p className={s.label} style={{ marginTop: 14 }}>Badge for your college website</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={badge} alt="Placement record badge preview" width={360} height={76} style={{ display: 'block', maxWidth: '100%', height: 'auto', margin: '6px 0 10px' }} />
                <textarea className={s.textarea} readOnly rows={3} value={embed} aria-label="Badge code" style={{ width: '100%', minHeight: 0, height: 86, fontFamily: 'var(--pc-mono, monospace)', fontSize: 12 }} />
                <button
                  type="button"
                  className={`${s.btn} ${s.btnGhost} ${s.btnSm}`}
                  style={{ marginTop: 6 }}
                  onClick={() => {
                    navigator.clipboard?.writeText(embed).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    });
                  }}
                >
                  <Copy size={13} /> {copied ? 'Copied' : 'Copy code'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const StatsPage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Public record">
      <Head>
        <title>Public record · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default StatsPage;
