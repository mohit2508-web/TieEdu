import React, { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ChevronDown, ChevronRight, RotateCcw, Save } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { usePlacement } from '@/context/PlacementContext';
import s from '@/components/pc/pc.module.css';
import { BAND_META, BAND_ORDER, BandBar, BandPill } from '@/components/pc/Band';
import { LEVEL_NAMES, SkillMeter } from '@/components/pc/SkillMeter';
import { TPO_FULL } from '@/lib/tpoModules';
import { companyAsked, getCompany, setCampusRules, type Asked, type Band, type BranchFamily, type CompanyDetail, type Eligibility } from '@/lib/placementCloudApi';

/**
 * One company for one campus (TPO_PLACEMENT_CLOUD_PLAN.md M4, §4 "Why not
 * ready?"): bands, the what-if cut-off simulator, published vs campus rules,
 * where the campus is short, and every student with the reason.
 */

const FAM: Record<BranchFamily, string> = { cs: 'CS / IT', circuit: 'ECE / EEE', mech: 'Mechanical', civil: 'Civil', other: 'Other' };
const KIND: Record<string, string> = { mass: 'Mass hiring', premium: 'Premium track', contest: 'Hiring contest' };

const ruleText = (e: Eligibility) => ({
  cgpa: e.min_cgpa != null ? `${e.min_cgpa}+` : 'Not set',
  p10: e.min_pct_10 != null ? `${e.min_pct_10}%+` : 'Not set',
  p12: e.min_pct_12 != null ? `${e.min_pct_12}%+` : 'Not set',
  bl: e.max_live_backlogs != null ? (e.max_live_backlogs === 0 ? 'None allowed' : `Up to ${e.max_live_backlogs}`) : 'Not set',
  gap: e.max_gap_years != null ? `Up to ${e.max_gap_years} year${e.max_gap_years === 1 ? '' : 's'}` : 'Not set',
  br: e.branches === 'all' ? 'All branches' : e.branches.map((b) => FAM[b]).join(', '),
});

const Delta: React.FC<{ n: number }> = ({ n }) =>
  n === 0 ? <span className={s.note}>no change</span> : <b style={{ color: n > 0 ? 'var(--pc-ok)' : 'var(--pc-org)', fontWeight: 600 }}>{n > 0 ? `+${n}` : n}</b>;

const Body: React.FC = () => {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const { hasPermission } = usePlacement();
  // Readiness mode: TiEEdu sets the companies and cut-offs; the college views.
  const canEdit = TPO_FULL ? hasPermission('placement.companies.write') : hasPermission('*');
  const [data, setData] = useState<CompanyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cg, setCg] = useState<number | null>(null);
  const [bl, setBl] = useState<string>('');
  const [tab, setTab] = useState<Band>('ready');
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, any> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [asked, setAsked] = useState<Asked | null>(null);
  useEffect(() => {
    if (id && TPO_FULL) companyAsked(id).then(setAsked).catch(() => setAsked(null));
  }, [id]);

  const load = useCallback(
    (wi?: { min_cgpa?: number; max_backlogs?: number }) =>
      getCompany(id, wi)
        .then((d) => {
          setData(d);
          setError(null);
          return d;
        })
        .catch((e) => {
          setError(e?.message || 'Could not load the company');
          return null;
        }),
    [id]
  );

  useEffect(() => {
    if (!id) return;
    load().then((d) => {
      if (!d) return;
      setCg(d.eligibility.min_cgpa ?? 6);
      setBl(d.eligibility.max_live_backlogs != null ? String(d.eligibility.max_live_backlogs) : '');
      const c = d.campus;
      setForm({
        visits: c?.visits ?? false,
        min_cgpa: c?.min_cgpa ?? '',
        min_pct_10: c?.min_pct_10 ?? '',
        min_pct_12: c?.min_pct_12 ?? '',
        max_live_backlogs: c?.max_live_backlogs ?? '',
        max_gap_years: c?.max_gap_years ?? '',
        branches: c?.branches ?? [],
        notes: c?.notes ?? '',
      });
      const first = BAND_ORDER.find((b) => (d.counts[b] || 0) > 0);
      if (first) setTab(first);
    });
  }, [id, load]);

  const tryIt = (nextCg: number | null, nextBl: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const wi: { min_cgpa?: number; max_backlogs?: number } = {};
      if (nextCg != null && nextCg !== data?.eligibility.min_cgpa) wi.min_cgpa = nextCg;
      if (nextBl !== '' && Number(nextBl) !== data?.eligibility.max_live_backlogs) wi.max_backlogs = Number(nextBl);
      load(Object.keys(wi).length ? wi : undefined);
    }, 250);
  };

  const saveRules = async (patch?: Record<string, any>) => {
    if (!form) return;
    const body = { ...form, ...(patch || {}) };
    setMsg(null);
    try {
      await setCampusRules(id, body);
      setForm(body);
      setMsg('Saved. Counts below use your campus rules now.');
      const d = await load();
      if (d) {
        setCg(d.eligibility.min_cgpa ?? 6);
        setBl(d.eligibility.max_live_backlogs != null ? String(d.eligibility.max_live_backlogs) : '');
      }
    } catch (e: any) {
      setMsg(e?.message || 'Could not save');
    }
  };

  if (error && !data) {
    return (
      <div className={s.page}>
        <div className={s.err}>{error}</div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className={s.page}>
        <div className={s.grid}>
          <div className={s.skel} style={{ height: 50 }} />
          <div className={s.skel} style={{ height: 120 }} />
          <div className={s.skel} style={{ height: 240 }} />
        </div>
      </div>
    );
  }

  const c = data.company;
  const shown = data.what_if ? data.what_if.counts : data.counts;
  const pub = ruleText(c.published);
  const eff = ruleText(data.eligibility);
  const list = (data.students || []).filter((x) => x.band === tab);

  return (
    <>
      <Head>
        <title>
          {c.company} · {c.programme} · Placement Cloud
        </title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={s.page}>
        <div className={s.pageHead}>
          <div>
            <h1>
              {c.company} <span style={{ color: 'var(--pc-mut)', fontWeight: 500 }}>· {c.programme}</span>
            </h1>
            <p>
              {KIND[c.kind]}
              {c.ctc ? ` · ${c.ctc[0]}–${c.ctc[1]} LPA` : ''} · facts checked {c.checked || '–'}
              {c.status === 'draft' && <span className={`${s.pill} ${s.pAmb}`} style={{ marginLeft: 8 }}>Skill needs: TiEEdu draft</span>}
            </p>
          </div>
          {canEdit && form && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
              <input type="checkbox" checked={!!form.visits} onChange={(e) => saveRules({ visits: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--pc-t)' }} />
              Visits our campus
            </label>
          )}
        </div>
        {msg && <div className={s.okBox} style={{ marginBottom: 14 }}>{msg}</div>}

        <div className={`${s.grid} ${s.g2}`}>
          <div className={s.card}>
            <div className={s.cardHead}>
              <h3>Your students for {c.company}</h3>
              <small>{data.students_in_pool} in the placement pool</small>
            </div>
            <BandBar counts={shown} height={16} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0,1fr))', gap: 8, marginTop: 14 }}>
              {BAND_ORDER.map((b) => (
                <div key={b}>
                  <div className={s.note} style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                    <i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: BAND_META[b].color, marginRight: 5, boxShadow: b === 'not_eligible' ? 'inset 0 0 0 1px var(--pc-mut)' : 'none' }} />
                    {BAND_META[b].label}
                  </div>
                  <strong className="num" style={{ fontSize: 24, fontWeight: 600 }}>
                    {shown[b]}
                  </strong>
                  {data.what_if && (
                    <div style={{ fontSize: 12 }}>
                      <Delta n={shown[b] - data.counts[b]} />
                    </div>
                  )}
                </div>
              ))}
            </div>
            {data.not_eligible_reasons.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div className={s.note} style={{ fontSize: 12, marginBottom: 4 }}>
                  Why students are not eligible
                </div>
                {data.not_eligible_reasons.map((r) => (
                  <div key={r.reason} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto', padding: '5px 0' }}>
                    <span>{r.reason}</span>
                    <b className="num" style={{ fontWeight: 600 }}>{r.count}</b>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={s.card} style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
            <div className={s.cardHead} style={{ marginBottom: 0 }}>
              <h3>What if the cut-off changes?</h3>
              <small>nothing is saved until you press Save</small>
            </div>
            <label className={s.label} htmlFor="wi-cg" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 0 }}>
              <span>Minimum CGPA</span>
              <b className="num">{cg != null ? cg.toFixed(1) : '–'}</b>
            </label>
            <input
              id="wi-cg"
              type="range"
              min={5}
              max={8.5}
              step={0.1}
              value={cg ?? 6}
              onChange={(e) => {
                const v = Number(e.target.value);
                setCg(v);
                tryIt(v, bl);
              }}
              style={{ width: '100%', accentColor: 'var(--pc-t)', height: 28 }}
            />
            <label className={s.label} htmlFor="wi-bl" style={{ marginBottom: 0 }}>
              Live backlogs allowed
            </label>
            <select
              id="wi-bl"
              className={s.select}
              value={bl}
              onChange={(e) => {
                setBl(e.target.value);
                tryIt(cg, e.target.value);
              }}
            >
              <option value="">As published</option>
              <option value="0">None</option>
              <option value="1">Up to 1</option>
              <option value="2">Up to 2</option>
            </select>
            {data.what_if ? (
              <div className={s.okBox} style={{ color: 'var(--pc-ink)' }}>
                Eligible students: <Delta n={data.what_if.delta_eligible} />. Ready: <Delta n={data.what_if.delta_ready} />. Almost ready: <Delta n={data.what_if.counts.almost - data.what_if.baseline.almost} />.
              </div>
            ) : (
              <p className={s.note} style={{ margin: 0 }}>
                Move the slider to see how many more students qualify. Useful while talking to the recruiter.
              </p>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {data.what_if && (
                <button
                  type="button"
                  className={`${s.btn} ${s.btnGhost} ${s.btnSm}`}
                  onClick={() => {
                    setCg(data.eligibility.min_cgpa ?? 6);
                    setBl(data.eligibility.max_live_backlogs != null ? String(data.eligibility.max_live_backlogs) : '');
                    load();
                  }}
                >
                  <RotateCcw size={14} /> Reset
                </button>
              )}
              {canEdit && data.what_if && (
                <button type="button" className={`${s.btn} ${s.btnTeal} ${s.btnSm}`} onClick={() => saveRules({ min_cgpa: cg, max_live_backlogs: bl === '' ? form?.max_live_backlogs ?? '' : Number(bl) })}>
                  <Save size={14} /> Save as our campus cut-off
                </button>
              )}
            </div>
          </div>
        </div>

        <div className={`${s.grid} ${s.g2}`} style={{ marginTop: 14 }}>
          <div className={s.card}>
            <div className={s.cardHead}>
              <h3>What {c.company} tests</h3>
              <small>eligible students who already meet each need</small>
            </div>
            {data.requirements.map((r) => {
              const pct = r.of ? Math.round((r.meeting / r.of) * 100) : 0;
              return (
                <div key={r.skill} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(80px, 9em)', gap: 12, alignItems: 'center', padding: '8px 0', borderTop: '1px solid var(--pc-line)', fontSize: 14 }}>
                  <span>
                    {r.name}
                    {r.must && <span className={`${s.pill} ${s.pOrg}`} style={{ marginLeft: 6, fontSize: 11, padding: '0 6px' }}>must</span>}
                    <span className={s.sub}>needs {LEVEL_NAMES[r.need]} ({r.need})</span>
                  </span>
                  <SkillMeter level={r.need} size="sm" />
                  <span style={{ display: 'grid', gap: 3 }}>
                    <span style={{ height: 6, borderRadius: 3, background: 'var(--pc-soft)', overflow: 'hidden' }}>
                      <i style={{ display: 'block', height: '100%', width: `${pct}%`, background: pct >= 60 ? 'var(--pc-ok)' : pct >= 30 ? 'var(--pc-amb)' : 'var(--pc-org)' }} />
                    </span>
                    <span className={`${s.note} num`} style={{ fontSize: 12, textAlign: 'right' }}>
                      {r.meeting}/{r.of} · {pct}%
                    </span>
                  </span>
                </div>
              );
            })}
          </div>

          <div className={s.card}>
            <div className={s.cardHead}>
              <h3>Eligibility</h3>
              <small>your campus rule wins where set</small>
            </div>
            <div className="scroll" style={{ overflowX: 'auto' }}>
              <table className={s.table} style={{ fontSize: 13 }}>
                <thead>
                  <tr>
                    <th>Rule</th>
                    <th>Published</th>
                    <th>Used for your campus</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ['CGPA', pub.cgpa, eff.cgpa],
                      ['10th', pub.p10, eff.p10],
                      ['12th', pub.p12, eff.p12],
                      ['Live backlogs', pub.bl, eff.bl],
                      ['Gap', pub.gap, eff.gap],
                      ['Branches', pub.br, eff.br],
                    ] as const
                  ).map(([k, a, b]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>{a}</td>
                      <td style={{ fontWeight: a !== b ? 600 : 400, color: a !== b ? 'var(--pc-t)' : undefined }}>{b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={s.note} style={{ margin: '10px 0 0', fontSize: 12 }}>
              From the company&apos;s notice: &ldquo;{c.source_text.cutoff}&rdquo; · &ldquo;{c.source_text.backlogs}&rdquo;
              {c.source_text.gap ? ` · “${c.source_text.gap}”` : ''}
            </p>
          </div>
        </div>

        {TPO_FULL && asked && (
          <div className={s.card} style={{ marginTop: 14 }}>
            <div className={s.cardHead}>
              <h3>What {c.company} asked</h3>
              <small>
                {asked.total} question{asked.total === 1 ? '' : 's'} · {asked.from_campus} from your campus, {asked.from_network} from other TiEEdu campuses
                {asked.avg_difficulty ? ` · difficulty ${asked.avg_difficulty}/5` : ''}
              </small>
            </div>
            {asked.questions.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '4px 24px' }}>
                {asked.questions.map((x, i) => (
                  <div key={i} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                    <span style={{ color: 'var(--pc-ink)' }}>
                      {x.question}
                      <span className={s.sub}>
                        {x.round} · {x.month}
                      </span>
                    </span>
                    <span className={`${s.pill} ${x.where === 'campus' ? s.pBlu : ''}`}>{x.where === 'campus' ? 'your campus' : 'network'}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className={s.note} style={{ margin: 0 }}>Nothing shared yet. Students can share after each drive; approved questions appear here.</p>
            )}
          </div>
        )}

        <div className={s.card} style={{ marginTop: 14 }}>
          <div className={s.cardHead}>
            <h3>Students</h3>
            <small>{data.students ? 'open a student to see the full profile' : ''}</small>
          </div>
          {data.students ? (
            <>
              <div className={s.chips} role="group" aria-label="Show students by band" style={{ marginBottom: 10 }}>
                {BAND_ORDER.map((b) => (
                  <button key={b} type="button" className={s.chip} aria-pressed={tab === b} onClick={() => setTab(b)}>
                    {BAND_META[b].label}
                    <small className="num">{(data.students || []).filter((x) => x.band === b).length}</small>
                  </button>
                ))}
              </div>
              <div className={s.tableWrap} style={{ maxHeight: 520 }}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th style={{ width: 28 }} />
                      <th>Student</th>
                      <th className={s.hideSm}>Branch</th>
                      <th className={s.n}>CGPA</th>
                      <th className={s.n}>Fit</th>
                      <th className={s.n}>Needs met</th>
                      <th>Band</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((st) => (
                      <React.Fragment key={st.roll_no}>
                        <tr className={s.rowBtn} tabIndex={0} onClick={() => setOpen(open === st.roll_no ? null : st.roll_no)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen(open === st.roll_no ? null : st.roll_no))} aria-expanded={open === st.roll_no}>
                          <td>{open === st.roll_no ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                          <td>
                            <span className={s.name}>{st.name}</span>
                            <span className={s.sub}>{st.roll_no}</span>
                          </td>
                          <td className={s.hideSm}>{st.branch || '–'}</td>
                          <td className={s.n}>{st.cgpa != null ? st.cgpa.toFixed(2) : '–'}</td>
                          <td className={s.n}>{st.fit ?? '–'}</td>
                          <td className={s.n}>
                            {st.met}/{st.total}
                          </td>
                          <td>
                            <BandPill band={st.band} />
                          </td>
                        </tr>
                        {open === st.roll_no && (
                          <tr>
                            <td />
                            <td colSpan={6} style={{ background: 'var(--pc-soft)' }}>
                              <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
                                {st.ineligible.map((w) => (
                                  <div key={w}>
                                    <b style={{ color: 'var(--pc-org)' }}>✗</b> {w}
                                  </div>
                                ))}
                                {st.gaps.map((g) => (
                                  <div key={g.skill}>
                                    <b style={{ color: g.must ? 'var(--pc-org)' : 'var(--pc-amb)' }}>{g.must ? '✗' : '•'}</b> {g.name}: {LEVEL_NAMES[g.have]} ({g.have}), needs {LEVEL_NAMES[g.need]} ({g.need}){g.must ? '' : ' · good to have'}
                                  </div>
                                ))}
                                {st.unknown.map((w) => (
                                  <div key={w} className={s.note}>
                                    ? {w}
                                  </div>
                                ))}
                                {!st.ineligible.length && !st.gaps.length && <div><b style={{ color: 'var(--pc-ok)' }}>✓</b> Meets every need {c.company} tests.</div>}
                                <Link href={`/tpo/students/${encodeURIComponent(st.roll_no)}`} style={{ color: 'var(--pc-t)', fontWeight: 500, textDecoration: 'none' }}>
                                  Open {st.name.split(' ')[0]}&apos;s profile →
                                </Link>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
                {list.length === 0 && <div className={s.empty}>No student in this band.</div>}
              </div>
            </>
          ) : (
            <p className={s.note} style={{ margin: 0 }}>Your role sees the counts only. Named lists stay with the placement cell.</p>
          )}
        </div>

        {canEdit && form && (
          <div className={s.card} style={{ marginTop: 14 }}>
            <div className={s.cardHead}>
              <h3>Your campus rules for {c.company}</h3>
              <small>leave blank to use the published rule</small>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveRules();
              }}
              style={{ display: 'grid', gap: 12 }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                {(
                  [
                    ['min_cgpa', 'Minimum CGPA', '0.1', 10],
                    ['min_pct_10', 'Minimum 10th %', '1', 100],
                    ['min_pct_12', 'Minimum 12th %', '1', 100],
                    ['max_live_backlogs', 'Live backlogs allowed', '1', 20],
                    ['max_gap_years', 'Gap years allowed', '1', 10],
                  ] as const
                ).map(([k, label, step, max]) => (
                  <div key={k}>
                    <label className={s.label} htmlFor={`cr-${k}`}>
                      {label}
                    </label>
                    <input id={`cr-${k}`} className={s.input} style={{ width: '100%' }} type="number" min={0} max={max} step={step} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
                  </div>
                ))}
              </div>
              <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className={s.label}>Branches (none ticked = as published)</legend>
                <div className={s.chips}>
                  {(Object.keys(FAM) as BranchFamily[]).map((b) => {
                    const on = (form.branches || []).includes(b);
                    return (
                      <button key={b} type="button" className={s.chip} aria-pressed={on} onClick={() => setForm({ ...form, branches: on ? form.branches.filter((x: string) => x !== b) : [...(form.branches || []), b] })}>
                        {FAM[b]}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <div>
                <label className={s.label} htmlFor="cr-notes">
                  Notes for your team
                </label>
                <input id="cr-notes" className={s.input} style={{ width: '100%' }} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. 2025 drive took 6.5 CGPA, two rounds on campus" />
              </div>
              <div>
                <button type="submit" className={`${s.btn} ${s.btnTeal}`}>
                  <Save size={15} /> Save campus rules
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </>
  );
};

const CompanyPage: React.FC = () => {
  return (
    <RequirePlacement>
      <TpoShell title="Company" back={{ href: '/tpo/companies', label: 'Companies' }}>
        <Body />
      </TpoShell>
    </RequirePlacement>
  );
};

export default CompanyPage;
