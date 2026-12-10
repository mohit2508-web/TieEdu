import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowUpRight, Upload, AlertTriangle } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { usePlacement } from '@/context/PlacementContext';
import s from '@/components/pc/pc.module.css';
import { getForecast, getOverview, getRisk, getSkillSummary, type Forecast, type Overview, type SkillSummary } from '@/lib/placementCloudApi';
import { BAND_META } from '@/components/pc/Band';
import { ReadinessHome } from '@/components/pc/ReadinessHome';
import { TPO_FULL } from '@/lib/tpoModules';

/** Season forecast as a range on a 0–100% track, with today's position and the trust report. */
const ForecastCard: React.FC<{ f: Forecast; risk: { high: number; medium: number } | null }> = ({ f, risk }) => {
  if (!f.season || !f.pool) return null;
  const pos = (n: number) => `${(n / f.pool) * 100}%`;
  return (
    <div className={s.card}>
      <div className={s.cardHead}>
        <h3>Season forecast</h3>
        <small>a range, not a promise</small>
      </div>
      <p style={{ margin: '0 0 12px', fontSize: 15 }}>
        Likely <b className="num">{f.range.low_pct}–{f.range.high_pct}%</b> placed by the end of {f.season}, from <b className="num">{f.placed_now_pct}%</b> today.
      </p>
      <div style={{ position: 'relative', height: 18, borderRadius: 9, background: 'var(--pc-soft)' }} role="img" aria-label={`Placed now ${f.placed_now_pct}%, likely ${f.range.low_pct} to ${f.range.high_pct}%`}>
        <div style={{ position: 'absolute', left: 0, width: pos(f.placed_now), top: 0, bottom: 0, borderRadius: 9, background: 'var(--pc-t)' }} />
        <div style={{ position: 'absolute', left: pos(f.range.low), width: `calc(${pos(f.range.high)} - ${pos(f.range.low)})`, top: 0, bottom: 0, borderRadius: 9, background: 'color-mix(in srgb, var(--pc-t) 28%, transparent)', outline: '2px dashed var(--pc-t)', outlineOffset: -2 }} />
      </div>
      <div className={s.note} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginTop: 4 }}>
        <span>0</span>
        <span className="num">{f.pool} students in the pool</span>
      </div>
      <div className={s.note} style={{ fontSize: 12, margin: '12px 0 4px' }}>
        Trust report: of registered students in your past drives, how many were selected
      </div>
      {f.trust.filter((t) => t.band !== 'not_started').map((t) => (
        <div key={t.band} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto', padding: '5px 0' }}>
          <span>{BAND_META[t.band].label}</span>
          <span className="num" style={{ fontSize: 13 }}>
            {t.from_history ? <b>{t.rate}%</b> : <span className={s.note}>{t.used}% (starting estimate)</span>}
            {t.decided ? <span className={s.note}> · {t.selected}/{t.decided}</span> : null}
          </span>
        </div>
      ))}
      {risk && (risk.high || risk.medium) ? (
        <Link href="/tpo/early-warning" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} style={{ marginTop: 10 }}>
          {risk.high} high-risk, {risk.medium} medium-risk students <ArrowUpRight size={14} />
        </Link>
      ) : null}
    </div>
  );
};

/**
 * Command Center (TPO_PLACEMENT_CLOUD_PLAN.md §7.1). Real numbers from the
 * college's own records for the current season, or an honest empty state.
 * Skill readiness, drives and forecasts join this screen as their phases land.
 */

const RM = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Counts up once on first show. */
const Count: React.FC<{ to: number | null; decimals?: number; suffix?: string }> = ({ to, decimals = 0, suffix = '' }) => {
  const [v, setV] = useState(RM || to == null ? to : 0);
  useEffect(() => {
    if (to == null || RM) return setV(to);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      setV(to * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  if (v == null) return <>–</>;
  return (
    <>
      {decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString('en-IN')}
      {suffix}
    </>
  );
};

/** Horizontal bar that grows in on first paint. */
const Bar: React.FC<{ pct: number; color: string; height?: number }> = ({ pct, color, height = 8 }) => {
  const [w, setW] = useState(RM ? pct : 0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setW(pct));
    return () => cancelAnimationFrame(id);
  }, [pct]);
  return (
    <div style={{ height, borderRadius: height / 2, background: 'var(--pc-soft)', overflow: 'hidden' }}>
      <div style={{ width: `${Math.max(0, Math.min(100, w))}%`, height: '100%', borderRadius: height / 2, background: color, transition: 'width 1s cubic-bezier(.2,.7,.2,1)' }} />
    </div>
  );
};

const monthLabel = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short' });

const Body: React.FC = () => {
  const { hasPermission } = usePlacement();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skills, setSkills] = useState<SkillSummary | null>(null);
  const [fc, setFc] = useState<Forecast | null>(null);
  const [risk, setRisk] = useState<{ high: number; medium: number } | null>(null);

  useEffect(() => {
    getSkillSummary()
      .then(setSkills)
      .catch(() => undefined);
    getForecast()
      .then(setFc)
      .catch(() => undefined);
    getRisk()
      .then((r) => setRisk(r.counts))
      .catch(() => undefined);
    getOverview()
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not load the season numbers'));
  }, []);

  const t = data?.totals;
  const maxCompany = Math.max(1, ...(data?.companies.map((c) => c.offers) || [1]));
  const maxMonth = Math.max(1, ...(data?.offers_by_month.map((m) => m.offers) || [1]));
  const bands = data?.cgpa_bands.filter((b) => b.students > 0) || [];
  const rate = (p: number, n: number) => (n ? Math.round((p / n) * 100) : 0);
  const lowBand = bands[0];
  const highBand = bands[bands.length - 1];

  return (
    <TpoShell title="Command Center">
      <Head>
        <title>Command Center · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={s.page}>
        <div className={s.pageHead}>
          <div>
            <h1>Season {data?.season_id || '2026–27'}</h1>
            <p>Placements so far, by branch and company, from your college&apos;s own records.</p>
          </div>
          {hasPermission('placement.students.read') && (
            <Link href="/tpo/students?placed=no&max_backlogs=0" className={`${s.btn} ${s.btnGhost}`}>
              Eligible and not placed <ArrowUpRight size={15} />
            </Link>
          )}
        </div>

        {error && <div className={s.err} role="alert">{error}</div>}

        {!data && !error && (
          <div className={`${s.grid} ${s.g4}`}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={s.card}>
                <div className={s.skel} style={{ width: '50%' }} />
                <div className={s.skel} style={{ height: 28, marginTop: 10 }} />
              </div>
            ))}
          </div>
        )}

        {data && t && t.students === 0 && (
          <div className={s.card}>
            <div className={s.empty}>
              <b>No student records yet</b>
              Once the college&apos;s student masterfile and results are loaded, this screen fills in.
              {hasPermission('placement.imports.write') && (
                <div style={{ marginTop: 12 }}>
                  <Link href="/tpo/imports" className={s.btn}>
                    <Upload size={15} /> Go to Imports
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}

        {data && t && t.students > 0 && (
          <div className={s.grid}>
            <div className={`${s.grid} ${s.g4}`}>
              <div className={`${s.card} ${s.kpi}`}>
                <small>Placement rate</small>
                <strong>
                  <Count to={t.placement_rate} decimals={1} suffix="%" />
                </strong>
                <em>
                  {t.placed.toLocaleString('en-IN')} of {t.in_pool.toLocaleString('en-IN')} students
                </em>
              </div>
              <div className={`${s.card} ${s.kpi}`}>
                <small>Eligible students placed</small>
                <strong>
                  <Count to={t.eligible_placement_rate} decimals={1} suffix="%" />
                </strong>
                <em>{t.eligible.toLocaleString('en-IN')} eligible, no live backlog</em>
              </div>
              <div className={`${s.card} ${s.kpi}`}>
                <small>Offers</small>
                <strong>
                  <Count to={t.offers} />
                </strong>
                <em>from {t.companies} compan{t.companies === 1 ? 'y' : 'ies'}</em>
              </div>
              <div className={`${s.card} ${s.kpi}`}>
                <small>Median CTC</small>
                <strong>
                  {t.median_ctc != null ? <Count to={t.median_ctc} decimals={1} suffix=" LPA" /> : '–'}
                </strong>
                <em>{t.highest_ctc != null ? `highest ${t.highest_ctc} LPA` : 'no packages recorded'}</em>
              </div>
            </div>

            <div className={`${s.grid} ${s.g2}`}>
              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>Placement by branch</h3>
                  <small>placed / students in the pool</small>
                </div>
                <div style={{ display: 'grid', gap: 12 }}>
                  {data.branches.map((b) => (
                    <div key={b.branch} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,7em) minmax(0,1fr) auto', gap: 12, alignItems: 'center', fontSize: 14 }}>
                      <span style={{ fontWeight: 500 }}>{b.branch}</span>
                      <Bar pct={rate(b.placed, b.students)} color="var(--pc-t)" height={10} />
                      <span className="num" style={{ whiteSpace: 'nowrap', minWidth: '7.5em', textAlign: 'right' }}>
                        <b style={{ fontWeight: 600 }}>{rate(b.placed, b.students)}%</b> <span className={s.note}>{b.placed}/{b.students}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>Offers by company</h3>
                  <small>median CTC</small>
                </div>
                {data.companies.length ? (
                  <div style={{ display: 'grid', gap: 10 }}>
                    {data.companies.slice(0, 8).map((c, i) => (
                      <div key={c.company} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,7.5em) minmax(0,1fr) auto', gap: 12, alignItems: 'center', fontSize: 14 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.company}</span>
                        <Bar pct={(c.offers / maxCompany) * 100} color={i === 0 ? 'var(--pc-org)' : 'var(--pc-t)'} height={10} />
                        <span className="num" style={{ whiteSpace: 'nowrap', minWidth: '6.5em', textAlign: 'right' }}>
                          <b style={{ fontWeight: 600 }}>{c.offers}</b> <span className={s.note}>{c.median_ctc != null ? `${c.median_ctc} LPA` : '–'}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className={s.note}>No offers recorded this season yet.</p>
                )}
              </div>
            </div>

            <div className={`${s.grid} ${s.g2}`}>
              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>CGPA and placement</h3>
                  <small>placed share in each CGPA band</small>
                </div>
                {lowBand && highBand && lowBand !== highBand && (
                  <p style={{ margin: '0 0 12px', fontSize: 14 }}>
                    Placement rises from <b>{rate(lowBand.placed, lowBand.students)}%</b> ({lowBand.label}) to <b>{rate(highBand.placed, highBand.students)}%</b> ({highBand.label}).
                  </p>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, bands.length)}, minmax(0,1fr))`, gap: 12, alignItems: 'end', height: 180 }}>
                  {bands.map((b) => {
                    const max = Math.max(...bands.map((x) => x.students));
                    const h = (b.students / max) * 140;
                    const ph = b.students ? (b.placed / b.students) * h : 0;
                    return (
                      <div key={b.label} style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
                        <span className="num" style={{ fontSize: 12, color: 'var(--pc-mut)' }}>{rate(b.placed, b.students)}%</span>
                        <div title={`${b.label}: ${b.placed} placed of ${b.students}`} style={{ width: '70%', height: h, borderRadius: 6, background: 'var(--pc-soft)', position: 'relative', overflow: 'hidden' }}>
                          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: ph, background: 'var(--pc-t)' }} />
                        </div>
                        <span style={{ fontSize: 12 }}>{b.label}</span>
                      </div>
                    );
                  })}
                </div>
                <div className={s.note} style={{ marginTop: 8, display: 'flex', gap: 14 }}>
                  <span>
                    <i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: 'var(--pc-t)', marginRight: 6 }} />
                    Placed
                  </span>
                  <span>
                    <i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: 'var(--pc-soft)', border: '1px solid var(--pc-line)', marginRight: 6 }} />
                    Not placed yet
                  </span>
                </div>
              </div>

              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>Offers by month</h3>
                  <small>this season</small>
                </div>
                {data.offers_by_month.length ? (
                  <div style={{ display: 'grid', gridTemplateColumns: `repeat(${data.offers_by_month.length}, minmax(0,1fr))`, gap: 10, alignItems: 'end', height: 180 }}>
                    {data.offers_by_month.map((m) => (
                      <div key={m.month} style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
                        <span className="num" style={{ fontSize: 12, fontWeight: 600 }}>{m.offers}</span>
                        <div style={{ width: '60%', height: (m.offers / maxMonth) * 140, borderRadius: 6, background: 'var(--pc-t)' }} />
                        <span style={{ fontSize: 12, color: 'var(--pc-mut)' }}>{monthLabel(m.month)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className={s.note}>Offer dates appear here as they are recorded.</p>
                )}
              </div>
            </div>

            {fc && <ForecastCard f={fc} risk={risk} />}

            {skills && (
              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>Skill Passport</h3>
                  <Link href="/tpo/skills" className={s.note} style={{ textDecoration: 'none', color: 'var(--pc-t)' }}>
                    Open Skills <ArrowUpRight size={13} style={{ verticalAlign: '-2px' }} />
                  </Link>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,13em) minmax(0,1fr)', gap: 24, alignItems: 'center' }}>
                  <div className={s.kpi}>
                    <small>Students with a verified skill</small>
                    <strong>
                      <Count to={skills.coverage} decimals={1} suffix="%" />
                    </strong>
                    <em>
                      {skills.tested.toLocaleString('en-IN')} of {skills.students.toLocaleString('en-IN')}
                    </em>
                  </div>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {[...skills.skills]
                      .sort((a, b) => b.good_or_better - a.good_or_better)
                      .filter((x) => x.good_or_better > 0)
                      .slice(0, 5)
                      .map((x, _i, arr) => (
                        <div key={x.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,10em) minmax(0,1fr) auto', gap: 12, alignItems: 'center', fontSize: 14 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</span>
                          <Bar pct={(x.good_or_better / Math.max(1, arr[0].good_or_better)) * 100} color="var(--pc-ok)" />
                          <span className="num" style={{ minWidth: '6.5em', textAlign: 'right' }}>
                            <b style={{ fontWeight: 600 }}>{x.good_or_better}</b> <span className={s.note}>Good+</span>
                          </span>
                        </div>
                      ))}
                    {!skills.skills.some((x) => x.good_or_better > 0) && <p className={s.note} style={{ margin: 0 }}>No student is at Good or better in any skill yet.</p>}
                  </div>
                </div>
              </div>
            )}

            <div className={`${s.grid} ${s.g2}`}>
              {data.attention ? (
                <div className={s.card}>
                  <div className={s.cardHead}>
                    <h3>Worth a call this week</h3>
                    <small>eligible, CGPA 7.5+, no offer yet</small>
                  </div>
                  {data.attention.length ? (
                    data.attention.map((a) => (
                      <Link key={a.roll_no} href={`/tpo/students/${encodeURIComponent(a.roll_no)}`} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto auto', color: 'inherit', textDecoration: 'none' }}>
                        <span style={{ color: 'var(--pc-ink)' }}>
                          <b style={{ fontWeight: 500 }}>{a.name}</b>
                          <span className={s.sub}>
                            {a.branch} · {a.roll_no}
                          </span>
                        </span>
                        <span className="num">{a.cgpa?.toFixed(2)}</span>
                        <ArrowUpRight size={15} style={{ color: 'var(--pc-mut)' }} />
                      </Link>
                    ))
                  ) : (
                    <p className={s.note} style={{ margin: 0 }}>Every strong eligible student has an offer.</p>
                  )}
                </div>
              ) : (
                <div className={s.card}>
                  <div className={s.cardHead}>
                    <h3>Students</h3>
                  </div>
                  <p className={s.note} style={{ margin: 0 }}>Your role sees college totals only. Named lists stay with the placement cell.</p>
                </div>
              )}

              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>Data health</h3>
                  <small>what keeps these numbers true</small>
                </div>
                {[
                  ['Students on record', t.students, null],
                  ['Opted out (higher studies, etc.)', t.opted_out, null],
                  ['With live backlogs', t.with_backlogs, t.with_backlogs ? 'var(--pc-org)' : null],
                  ['No semester results loaded', t.no_results, t.no_results ? 'var(--pc-org)' : null],
                ].map(([label, n, color]) => (
                  <div key={label as string} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                    <span>{label}</span>
                    <b className="num" style={{ fontWeight: 600, color: (color as string) || undefined }}>
                      {(n as number).toLocaleString('en-IN')}
                    </b>
                  </div>
                ))}
                {t.no_results > 0 && hasPermission('placement.imports.write') && (
                  <Link href="/tpo/imports" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} style={{ marginTop: 10 }}>
                    <AlertTriangle size={14} /> Load missing results
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </TpoShell>
  );
};

const Readiness: React.FC = () => (
  <TpoShell title="Company readiness">
    <Head>
      <title>Company readiness · Placement Cloud</title>
      <meta name="robots" content="noindex, nofollow" />
    </Head>
    <ReadinessHome />
  </TpoShell>
);

const TpoDashboard: React.FC = () => <RequirePlacement>{TPO_FULL ? <Body /> : <Readiness />}</RequirePlacement>;

export default TpoDashboard;
