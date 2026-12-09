import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { Download, Printer } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { usePlacement } from '@/context/PlacementContext';
import s from '@/components/pc/pc.module.css';
import { accreditationCsv, downloadRegister, getAccreditation, getRegister, saveCsv, type Accreditation, type RegisterRow } from '@/lib/placementCloudApi';

/**
 * Accreditation sheets (TPO_PLACEMENT_CLOUD_PLAN.md M8, wave 3 #4): the
 * placement numbers NAAC, NBA, NIRF and AISHE ask for, from the college's own
 * records, each table as CSV and the page printable. The named Placement
 * Register is for the TPO Head and Data Officer, and every download is logged.
 */

const n = (v: number | null | undefined, unit = '') => (v == null ? '–' : `${v}${unit}`);

const Csv: React.FC<{ table: string; season?: string }> = ({ table, season }) => (
  <button
    type="button"
    className={`${s.btn} ${s.btnGhost} ${s.btnSm} ${s.noPrint}`}
    onClick={async () => {
      const f = await accreditationCsv(table, season);
      saveCsv(f.filename, f.csv);
    }}
  >
    <Download size={13} /> CSV
  </button>
);

const Body: React.FC = () => {
  const { hasPermission } = usePlacement();
  const [season, setSeason] = useState<string | undefined>();
  const [data, setData] = useState<Accreditation | null>(null);
  const [reg, setReg] = useState<RegisterRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canRegister = hasPermission('placement.audit.read') && hasPermission('placement.students.read');

  const load = useCallback(() => {
    getAccreditation(season)
      .then((d) => {
        setData(d);
        if (canRegister && d.season) getRegister(d.season).then((r) => setReg(r.rows)).catch(() => setReg(null));
      })
      .catch((e) => setError(e?.message || 'Could not load'));
  }, [season, canRegister]);
  useEffect(load, [load]);

  if (error) return <div className={s.page}><div className={s.err}>{error}</div></div>;
  if (!data) return <div className={s.page}><div className={s.skel} style={{ height: 300 }} /></div>;
  if (data.empty || !data.season) {
    return (
      <div className={s.page}>
        <div className={s.card}>
          <div className={s.empty}>
            <b>No season recorded yet</b>Load the student masterfile and offers to fill these sheets.
          </div>
        </div>
      </div>
    );
  }
  const sm = data.summary;

  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <div>
          <h1>Accreditation sheets · {data.season}</h1>
          <p>Placement numbers for NAAC, NBA, NIRF and AISHE, from your own records. Check each against the current format before you submit.</p>
        </div>
        <div className={s.noPrint} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label htmlFor="ac-season" className="sr-only">
            Season
          </label>
          <select id="ac-season" className={s.select} value={data.season} onChange={(e) => setSeason(e.target.value)}>
            {data.seasons.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => window.print()}>
            <Printer size={15} /> Print / PDF
          </button>
        </div>
      </div>

      <div className={`${s.grid} ${s.g4}`}>
        {(
          [
            ['Final-year students', sm.students],
            ['Placed', `${sm.placed}${sm.placement_rate != null ? ` · ${sm.placement_rate}%` : ''}`],
            ['Higher studies · Entrepreneurs', `${sm.higher_studies} · ${sm.entrepreneurship}`],
            ['Median salary', n(sm.median_ctc, ' LPA')],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className={`${s.card} ${s.kpi}`}>
            <small>{k}</small>
            <strong style={{ fontSize: 22 }}>{v}</strong>
          </div>
        ))}
      </div>

      <div className={`${s.grid} ${s.g2}`} style={{ marginTop: 14 }}>
        <div className={s.card}>
          <div className={s.cardHead}>
            <h3>NBA · SAR 4.6 placement index</h3>
            <Csv table="nba" season={data.season} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', fontSize: 15, minWidth: 0 }}>
            <span className="num">
              ( X {data.nba.X} + Y {data.nba.Y} + Z {data.nba.Z} ) ÷ N {data.nba.N} =
            </span>
            <b className="num" style={{ fontSize: 30, fontWeight: 600, color: 'var(--pc-t)' }}>{n(data.nba.placement_index)}</b>
          </div>
          <p className={s.note} style={{ fontSize: 13, margin: '8px 0 0' }}>
            X placed, Y higher studies, Z entrepreneurs, N final-year students. {data.nba.note}
          </p>
        </div>
        <div className={s.card}>
          <div className={s.cardHead}>
            <h3>NAAC · Criterion 5.2</h3>
          </div>
          <div className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
            <span>5.2.1 Outgoing students placed</span>
            <b className="num">{data.naac.placed} of {data.naac.cohort}</b>
          </div>
          <div className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
            <span>5.2.2 Progressing to higher education</span>
            <b className="num">{data.naac.higher_education}</b>
          </div>
          <p className={s.note} style={{ fontSize: 13, margin: '8px 0 0' }}>{data.naac.note}</p>
        </div>
      </div>

      <div className={`${s.grid} ${s.g2}`} style={{ marginTop: 14 }}>
        <div className={s.card}>
          <div className={s.cardHead}>
            <h3>NIRF · Graduation outcomes</h3>
            <Csv table="nirf" season={data.season} />
          </div>
          <div style={{ overflowX: 'auto' }}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Season</th>
                <th className={s.n}>Graduating</th>
                <th className={s.n}>Placed</th>
                <th className={s.n}>Higher studies</th>
                <th className={s.n}>Median salary</th>
              </tr>
            </thead>
            <tbody>
              {data.nirf.map((r) => (
                <tr key={r.season}>
                  <td>{r.season}</td>
                  {r.not_recorded ? (
                    <td colSpan={4} className={s.note}>
                      Not recorded: load that season&apos;s student list to fill this row
                    </td>
                  ) : (
                    <>
                  <td className={s.n}>{r.graduating}</td>
                  <td className={s.n}>{r.placed}</td>
                  <td className={s.n}>{r.higher_studies}</td>
                  <td className={s.n}>{n(r.median_ctc, ' LPA')}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
        <div className={s.card}>
          <div className={s.cardHead}>
            <h3>AISHE · Placed by gender</h3>
            <Csv table="aishe" season={data.season} />
          </div>
          <div style={{ overflowX: 'auto' }}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Gender</th>
                <th className={s.n}>Students</th>
                <th className={s.n}>Placed</th>
              </tr>
            </thead>
            <tbody>
              {data.aishe.placed_by_gender.map((g) => (
                <tr key={g.gender}>
                  <td>{g.gender}</td>
                  <td className={s.n}>{g.students}</td>
                  <td className={s.n}>{g.placed}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      <div className={`${s.grid} ${s.g2}`} style={{ marginTop: 14 }}>
        <div className={s.card}>
          <div className={s.cardHead}>
            <h3>By branch</h3>
            <Csv table="branches" season={data.season} />
          </div>
          <div className="scroll" style={{ overflowX: 'auto' }}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Branch</th>
                  <th className={s.n}>Students</th>
                  <th className={s.n}>Placed</th>
                  <th className={s.n}>Higher st.</th>
                  <th className={s.n}>Median</th>
                </tr>
              </thead>
              <tbody>
                {data.branches.map((b) => (
                  <tr key={b.branch}>
                    <td>{b.branch}</td>
                    <td className={s.n}>{b.students}</td>
                    <td className={s.n}>{b.placed}</td>
                    <td className={s.n}>{b.higher_studies}</td>
                    <td className={s.n}>{n(b.median_ctc)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={s.note} style={{ fontSize: 12, margin: '8px 0 0' }}>Branches with fewer than 5 students are combined so no student can be picked out.</p>
        </div>
        <div className={s.card}>
          <div className={s.cardHead}>
            <h3>Recruiters</h3>
            <Csv table="recruiters" season={data.season} />
          </div>
          {data.recruiters.slice(0, 12).map((r) => (
            <div key={r.company} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto auto' }}>
              <span style={{ color: 'var(--pc-ink)' }}>{r.company}</span>
              <span className="num">{r.offers} offers</span>
              <span className={`${s.note} num`}>{r.best != null ? `up to ${r.best} LPA` : ''}</span>
            </div>
          ))}
        </div>
      </div>

      {canRegister && reg && (
        <div className={s.card} style={{ marginTop: 14 }}>
          <div className={s.cardHead}>
            <h3>Placement Register · {reg.length} offers</h3>
            <button
              type="button"
              className={`${s.btn} ${s.btnGhost} ${s.btnSm} ${s.noPrint}`}
              onClick={async () => {
                const f = await downloadRegister(data.season || undefined);
                saveCsv(f.filename, f.csv);
              }}
            >
              <Download size={13} /> Download (logged)
            </button>
          </div>
          <div className={s.tableWrap} style={{ maxHeight: 420 }}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th className={s.n}>#</th>
                  <th>Student</th>
                  <th className={s.hideSm}>Branch</th>
                  <th>Company</th>
                  <th className={s.n}>CTC</th>
                  <th className={s.hideSm}>Offer date</th>
                </tr>
              </thead>
              <tbody>
                {reg.map((r, i) => (
                  <tr key={r.offer_id}>
                    <td className={s.n}>{i + 1}</td>
                    <td>
                      <span className={s.name}>{r.name}</span>
                      <span className={s.sub}>{r.roll_no}</span>
                    </td>
                    <td className={s.hideSm}>{r.branch || '–'}</td>
                    <td>{r.company}</td>
                    <td className={s.n}>{r.ctc != null ? `${r.ctc} LPA` : 'Not recorded'}</td>
                    <td className={s.hideSm}>{r.offer_date || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className={s.note} style={{ marginTop: 14, fontSize: 12 }}>{data.sources}</p>
    </div>
  );
};

const AccreditationPage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Accreditation">
      <Head>
        <title>Accreditation · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default AccreditationPage;
