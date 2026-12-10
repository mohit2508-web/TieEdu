import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, Target, Upload, X } from 'lucide-react';
import s from '@/components/pc/pc.module.css';
import { BAND_META, BAND_ORDER, BandBar } from '@/components/pc/Band';
import { usePlacement } from '@/context/PlacementContext';
import { getCompany, listCompanies, setCampusRules, type Band, type CompanyCard, type CompanyDetail } from '@/lib/placementCloudApi';
import { DEFAULT_FOCUS_COMPANY } from '@/lib/tpoModules';
import { TrainingProgress } from '@/components/pc/TrainingProgress';

/**
 * Company readiness (the portal's home in readiness mode).
 *
 * One question, company by company: how ready are our students? Bands come
 * from each student's verified TiEEdu test levels against the company's
 * skill needs (Company DNA). The TPO tracks the companies that matter to the
 * campus; HackWithInfy is always on the list.
 */

const LEVEL = ['Not shown', 'Basic', 'Working', 'Good', 'Strong', 'Expert'];
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const total = (c: Record<Band, number>) => BAND_ORDER.reduce((n, b) => n + (c[b] || 0), 0);

const Kpi: React.FC<{ band: Band; n: number; of: number }> = ({ band, n, of }) => (
  <div className={`${s.card} ${s.kpi}`} style={{ borderTop: `3px solid ${BAND_META[band].color}` }}>
    <small>{BAND_META[band].label}</small>
    <strong style={{ fontSize: 26 }} className="num">
      {n}
    </strong>
    <span className={s.note} style={{ fontSize: 12 }}>
      {pct(n, of)}% of students
    </span>
  </div>
);

export const ReadinessHome: React.FC = () => {
  const { hasPermission } = usePlacement();
  const canNames = hasPermission('placement.students.read');
  // TiEEdu picks the companies and loads students; the college's staff view.
  const isTieedu = hasPermission('*');
  const canTrack = isTieedu;
  const [cards, setCards] = useState<CompanyCard[] | null>(null);
  const [pool, setPool] = useState(0);
  const [focus, setFocus] = useState<string>(DEFAULT_FOCUS_COMPANY);
  const [detail, setDetail] = useState<CompanyDetail | null>(null);
  const [adding, setAdding] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadCards = useCallback(() => {
    listCompanies()
      .then((r) => {
        setCards(r.companies);
        setPool(r.students);
      })
      .catch((e) => setError(e?.message || 'Could not load companies'));
  }, []);
  useEffect(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('pc-focus-company') : null;
    if (saved) setFocus(saved);
    loadCards();
  }, [loadCards]);
  useEffect(() => {
    setDetail(null);
    getCompany(focus)
      .then(setDetail)
      .catch((e) => setError(e?.message || 'Could not load the company'));
  }, [focus]);

  const tracked = useMemo(() => {
    const list = (cards || []).filter((c) => c.visits || c.id === DEFAULT_FOCUS_COMPANY);
    return list.sort((a, b) => (a.id === DEFAULT_FOCUS_COMPANY ? -1 : b.id === DEFAULT_FOCUS_COMPANY ? 1 : a.company.localeCompare(b.company)));
  }, [cards]);
  const untracked = useMemo(() => (cards || []).filter((c) => !tracked.some((t) => t.id === c.id)), [cards, tracked]);

  const pick = (id: string) => {
    setFocus(id);
    window.localStorage.setItem('pc-focus-company', id);
  };
  // Keep the college's own cut-offs when only the "track" flag changes.
  const setTracked = async (id: string, on: boolean) => {
    try {
      const d = await getCompany(id);
      const c = d.campus;
      await setCampusRules(id, {
        visits: on,
        min_cgpa: c?.min_cgpa ?? null,
        min_pct_10: c?.min_pct_10 ?? null,
        min_pct_12: c?.min_pct_12 ?? null,
        max_live_backlogs: c?.max_live_backlogs ?? null,
        max_gap_years: c?.max_gap_years ?? null,
        branches: c?.branches ?? null,
        notes: c?.notes ?? null,
      });
      if (on) pick(id);
      else if (focus === id) pick(DEFAULT_FOCUS_COMPANY);
      loadCards();
    } catch (e: any) {
      setError(e?.message || 'Could not change the list');
    }
  };

  const counts = detail?.counts;
  const all = counts ? total(counts) : 0;
  const inPlay = counts ? all - (counts.not_eligible || 0) : 0;
  const tried = detail ? total(detail.tried_counts) : 0;
  const readyish = counts ? counts.ready + counts.almost : 0;

  const byBranch = useMemo(() => {
    if (!detail?.students) return [];
    const m = new Map<string, Record<Band, number>>();
    for (const st of detail.students) {
      const b = st.branch || 'No branch';
      const r = m.get(b) || { ready: 0, almost: 0, building: 0, not_started: 0, not_eligible: 0 };
      r[st.band]++;
      m.set(b, r);
    }
    return [...m.entries()].map(([branch, c]) => ({ branch, c, n: total(c) })).sort((a, b) => b.n - a.n);
  }, [detail]);

  const almost = useMemo(
    () => (detail?.students || []).filter((x) => x.band === 'almost').sort((a, b) => (b.fit ?? 0) - (a.fit ?? 0)).slice(0, 12),
    [detail]
  );
  const gaps = useMemo(() => [...(detail?.requirements || [])].sort((a, b) => a.meeting / Math.max(1, a.of) - b.meeting / Math.max(1, b.of)), [detail]);

  if (error && !cards) return <div className={s.page}><div className={s.err}>{error}</div></div>;

  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <div>
          <h1>Company readiness</h1>
          <p>How ready your students are for each company, from the tests they take on TiEEdu. Pick a company to see who is ready, who is close, and what to train next.</p>
        </div>
        {isTieedu && (
          <Link href="/tpo/imports" className={`${s.btn} ${s.btnGhost}`}>
            <Upload size={15} /> Add students
          </Link>
        )}
      </div>

      {cards && pool === 0 && (
        <div className={s.card} style={{ marginBottom: 14 }}>
          <div className={s.empty}>
            <b>No students yet</b>Your TiEEdu team loads the student list. Students then link their TiEEdu account with their roll number and take the 3T tests.
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }} role="tablist" aria-label="Companies you track">
        {tracked.map((c) => (
          <span key={c.id} style={{ display: 'inline-flex' }}>
            <button
              type="button"
              role="tab"
              aria-selected={focus === c.id}
              className={`${s.btn} ${s.btnSm} ${focus === c.id ? s.btnTeal : s.btnGhost}`}
              onClick={() => pick(c.id)}
            >
              {c.id === DEFAULT_FOCUS_COMPANY ? <Target size={13} /> : null} {c.company === 'Infosys' && c.kind === 'contest' ? 'HackWithInfy' : `${c.company}`}
              {c.kind !== 'contest' && c.programme ? <span className={s.note} style={{ marginLeft: 4 }}>· {c.programme.split(' (')[0]}</span> : null}
            </button>
            {canTrack && c.id !== DEFAULT_FOCUS_COMPANY && (
              <button type="button" aria-label={`Stop tracking ${c.company}`} className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} style={{ marginLeft: -4, padding: '0 6px' }} onClick={() => setTracked(c.id, false)}>
                <X size={12} />
              </button>
            )}
          </span>
        ))}
        {canTrack && untracked.length > 0 && (
          <span style={{ display: 'inline-flex', gap: 6 }}>
            <label htmlFor="rh-add" className="sr-only">
              Track another company
            </label>
            <select id="rh-add" className={s.select} value={adding} onChange={(e) => setAdding(e.target.value)}>
              <option value="">Track another company…</option>
              {untracked.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company} · {c.programme}
                </option>
              ))}
            </select>
            <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} disabled={!adding} onClick={() => setTracked(adding, true).then(() => setAdding(''))}>
              <Plus size={13} /> Add
            </button>
          </span>
        )}
      </div>

      {!detail || !counts ? (
        <div className={s.skel} style={{ height: 320 }} />
      ) : (
        <>
          <div className={s.card}>
            <div className={s.cardHead} style={{ flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h3 style={{ fontSize: 18 }}>
                  {detail.company.company} · {detail.company.programme}
                </h3>
                <p className={s.note} style={{ margin: '2px 0 0', fontSize: 13 }}>
                  {readyish} of {inPlay} eligible students are ready or almost ready ({pct(readyish, inPlay)}%). {tried} of {all} have taken at least one test that counts.
                </p>
              </div>
              <Link href={`/tpo/companies/${detail.company.id}`} className={`${s.btn} ${s.btnGhost} ${s.btnSm}`}>
                Full list and what-if <ArrowRight size={13} />
              </Link>
            </div>
            <BandBar counts={counts} height={14} />
            <div className={`${s.grid} ${s.g4}`} style={{ marginTop: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))' }}>
              {(['ready', 'almost', 'building', 'not_started'] as Band[]).map((b) => (
                <Kpi key={b} band={b} n={counts[b] || 0} of={all} />
              ))}
            </div>
            {counts.not_eligible > 0 && (
              <p className={s.note} style={{ fontSize: 12, margin: '8px 0 0' }}>
                {counts.not_eligible} not eligible by the company&apos;s rules
                {detail.not_eligible_reasons[0] ? ` (most often: ${detail.not_eligible_reasons[0].reason})` : ''}.
              </p>
            )}
          </div>

          <TrainingProgress companyId={detail.company.id} label={detail.company.kind === 'contest' && detail.company.company === 'Infosys' ? 'HackWithInfy' : detail.company.company} />

          <div className={`${s.grid} ${s.g2}`} style={{ marginTop: 14, alignItems: 'start' }}>
            <div className={s.card}>
              <div className={s.cardHead}>
                <h3>What to train next</h3>
                <span className={s.note}>students meeting each need</span>
              </div>
              {gaps.map((r) => (
                <div key={r.skill} style={{ margin: '8px 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 14 }}>
                    <span style={{ color: 'var(--pc-ink)' }}>
                      {r.name} <span className={s.note}>· {LEVEL[r.need] || r.need}+</span>
                      {r.must && <span className={`${s.pill} ${s.pAmb}`} style={{ marginLeft: 6 }}>must</span>}
                    </span>
                    <span className="num">
                      {r.meeting} / {r.of} · {pct(r.meeting, r.of)}%
                    </span>
                  </div>
                  <div style={{ height: 8, borderRadius: 4, background: 'var(--pc-soft)', overflow: 'hidden', marginTop: 4 }}>
                    <i style={{ display: 'block', height: '100%', width: `${pct(r.meeting, r.of)}%`, background: pct(r.meeting, r.of) >= 60 ? 'var(--pc-ok)' : pct(r.meeting, r.of) >= 30 ? 'var(--pc-amb)' : 'var(--pc-bad, #c2410c)' }} />
                  </div>
                </div>
              ))}
              <p className={s.note} style={{ fontSize: 12, margin: '8px 0 0' }}>Lowest first: these are the topics where training moves the most students.</p>
            </div>

            <div className={s.card}>
              <div className={s.cardHead}>
                <h3>By branch</h3>
              </div>
              {byBranch.length === 0 ? (
                <p className={s.note}>Branch-wise numbers need permission to see students.</p>
              ) : (
                <div className={s.tableWrap}>
                  <table className={s.table}>
                    <thead>
                      <tr>
                        <th>Branch</th>
                        <th className={s.n}>Students</th>
                        <th className={s.n}>Ready</th>
                        <th className={s.n}>Almost</th>
                        <th style={{ width: '38%' }}>Spread</th>
                      </tr>
                    </thead>
                    <tbody>
                      {byBranch.map((r) => (
                        <tr key={r.branch}>
                          <td>{r.branch}</td>
                          <td className={s.n}>{r.n}</td>
                          <td className={s.n}>{r.c.ready}</td>
                          <td className={s.n}>{r.c.almost}</td>
                          <td>
                            <BandBar counts={r.c} height={8} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {canNames && (
            <div className={s.card} style={{ marginTop: 14 }}>
              <div className={s.cardHead}>
                <h3>Closest to ready</h3>
                <span className={s.note}>almost ready, best fit first</span>
              </div>
              {almost.length === 0 ? (
                <p className={s.note}>No student is almost ready yet.</p>
              ) : (
                <div className={s.tableWrap}>
                  <table className={s.table}>
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th className={s.hideSm}>Branch</th>
                        <th className={s.n}>Needs met</th>
                        <th>Still to clear</th>
                      </tr>
                    </thead>
                    <tbody>
                      {almost.map((x) => (
                        <tr key={x.roll_no}>
                          <td>
                            <Link href={`/tpo/students/${encodeURIComponent(x.roll_no)}`} className={s.name}>
                              {x.name}
                            </Link>
                            <span className={s.sub}>{x.roll_no}</span>
                          </td>
                          <td className={s.hideSm}>{x.branch || '–'}</td>
                          <td className={s.n}>
                            {x.met} / {x.total}
                          </td>
                          <td style={{ fontSize: 13 }}>
                            {x.gaps
                              .slice(0, 2)
                              .map((g) => `${g.name}: ${LEVEL[g.have] || g.have} → ${LEVEL[g.need] || g.need}`)
                              .join(' · ') || '–'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tracked.length > 1 && (
            <div className={s.card} style={{ marginTop: 14 }}>
              <div className={s.cardHead}>
                <h3>All companies you track</h3>
              </div>
              {tracked.map((c) => {
                const n = total(c.counts);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => pick(c.id)}
                    className={s.rowBtn}
                    style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 30%) 1fr auto', gap: 12, alignItems: 'center', width: '100%', padding: '8px 0', textAlign: 'left' }}
                  >
                    <span style={{ color: 'var(--pc-ink)', fontWeight: 500 }}>
                      {c.company === 'Infosys' && c.kind === 'contest' ? 'HackWithInfy' : c.company}
                      <span className={s.sub}>{c.programme}</span>
                    </span>
                    <BandBar counts={c.counts} height={10} />
                    <span className="num" style={{ fontSize: 13 }}>
                      {pct((c.counts.ready || 0) + (c.counts.almost || 0), n - (c.counts.not_eligible || 0))}% ready or close
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {detail.company.status === 'draft' && (
            <p className={s.note} style={{ fontSize: 12, marginTop: 10 }}>
              Skill needs for {detail.company.company} are TiEEdu&apos;s reading of the current test pattern and are being reviewed by our content team.
            </p>
          )}
        </>
      )}
    </div>
  );
};
