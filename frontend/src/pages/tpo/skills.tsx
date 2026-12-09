import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { RefreshCw, ArrowUpRight } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { usePlacement } from '@/context/PlacementContext';
import s from '@/components/pc/pc.module.css';
import { DOMAIN_NAMES, DOMAIN_ORDER, LEVEL_NAMES } from '@/components/pc/SkillMeter';
import { getSkillSummary, syncSkills, type SkillSummary } from '@/lib/placementCloudApi';

/**
 * Skill Passport for the whole college (TPO_PLACEMENT_CLOUD_PLAN.md §3, P2):
 * how many students have verified skills, where each branch is strong or weak,
 * and, per skill, how many students are Good or better (one click to the list).
 */

const LEVEL_COLORS = ['var(--pc-line)', '#b8dcd6', '#7cc4bb', 'var(--pc-t)', 'var(--pc-ok)', '#0b5e3f'];

const heat = (v: number) => `color-mix(in srgb, var(--pc-t) ${Math.round(12 + (v / 5) * 80)}%, var(--pc-card))`;

const ago = (iso: string | null) => {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const Body: React.FC = () => {
  const { hasPermission } = usePlacement();
  const [data, setData] = useState<SkillSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const canNames = hasPermission('placement.students.read');

  const load = useCallback(() => {
    getSkillSummary()
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not load skills'));
  }, []);
  useEffect(load, [load]);

  const sync = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await syncSkills();
      setMsg(`Updated: ${r.linked} students matched to their TiEEdu accounts, ${r.evidence} test results, ${r.levels} skill levels.`);
      load();
    } catch (e: any) {
      setMsg(e?.message || 'Sync failed');
    } finally {
      setBusy(false);
    }
  };

  const goodTotal = data?.skills.reduce((n, x) => n + x.good_or_better, 0) ?? 0;
  const proctoredTotal = data?.skills.reduce((n, x) => n + x.proctored, 0) ?? 0;
  const levelTotal = data?.skills.reduce((n, x) => n + x.tested, 0) ?? 0;

  return (
    <TpoShell title="Skills">
      <Head>
        <title>Skills · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={s.page}>
        <div className={s.pageHead}>
          <div>
            <h1>Skill Passport</h1>
            <p>Verified skill levels from TiEEdu tests. Nothing a student types about themselves counts. Updated every 30 minutes, last {ago(data?.last_sync.at ?? null)}.</p>
          </div>
          {hasPermission('placement.imports.write') && (
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={sync} disabled={busy}>
              <RefreshCw size={15} className={busy ? 'animate-spin' : undefined} /> {busy ? 'Updating…' : 'Update now'}
            </button>
          )}
        </div>
        {msg && <div className={s.okBox} style={{ marginBottom: 14 }}>{msg}</div>}
        {error && <div className={s.err}>{error}</div>}

        {data && (
          <div className={s.grid}>
            <div className={`${s.grid} ${s.g4}`}>
              <div className={`${s.card} ${s.kpi}`}>
                <small>Students with a verified skill</small>
                <strong>{data.coverage}%</strong>
                <em>
                  {data.tested.toLocaleString('en-IN')} of {data.students.toLocaleString('en-IN')}
                </em>
              </div>
              <div className={`${s.card} ${s.kpi}`}>
                <small>Skill levels on record</small>
                <strong>{levelTotal.toLocaleString('en-IN')}</strong>
                <em>{goodTotal.toLocaleString('en-IN')} at Good or better</em>
              </div>
              <div className={`${s.card} ${s.kpi}`}>
                <small>Backed by proctored tests</small>
                <strong>{levelTotal ? Math.round((proctoredTotal / levelTotal) * 100) : 0}%</strong>
                <em>the rest are practice tests</em>
              </div>
              <div className={`${s.card} ${s.kpi}`}>
                <small>Not tested yet</small>
                <strong style={data.students - data.tested ? { color: 'var(--pc-org)' } : undefined}>{(data.students - data.tested).toLocaleString('en-IN')}</strong>
                <em>students to bring into the Skill Census</em>
              </div>
            </div>

            <div className={s.card}>
              <div className={s.cardHead}>
                <h3>Where each branch is strong</h3>
                <small>average of each student&apos;s best level in the domain, 0–5</small>
              </div>
              {data.heatmap.rows.length ? (
                <div className="scroll" style={{ overflowX: 'auto' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: `minmax(7em, 1fr) repeat(${data.heatmap.domains.length}, minmax(72px, 1fr))`, gap: 4, minWidth: 640, fontSize: 13 }}>
                    <div />
                    {data.heatmap.domains.map((d) => (
                      <div key={d.id} style={{ color: 'var(--pc-mut)', fontSize: 12, textAlign: 'center', padding: '0 2px 4px' }}>
                        {d.name}
                      </div>
                    ))}
                    {data.heatmap.rows.map((r) => (
                      <React.Fragment key={r.branch}>
                        <div style={{ fontWeight: 500, alignSelf: 'center' }}>{r.branch}</div>
                        {r.cells.map((c, i) => (
                          <div
                            key={i}
                            title={c ? `${r.branch} · ${data.heatmap.domains[i].name}: ${c.avg} average across ${c.students} students` : 'No one tested'}
                            className="num"
                            style={{
                              textAlign: 'center',
                              padding: '10px 0',
                              borderRadius: 8,
                              background: c ? heat(c.avg) : 'var(--pc-soft)',
                              color: c && c.avg >= 2.6 ? '#fff' : c ? 'var(--pc-ink)' : 'var(--pc-mut)',
                              fontWeight: 600,
                            }}
                          >
                            {c ? c.avg.toFixed(1) : '–'}
                          </div>
                        ))}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ) : (
                <div className={s.empty}>
                  <b>No verified skills yet</b>
                  Students appear here after their first TiEEdu skill test or company mock.
                </div>
              )}
            </div>

            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>Skill</th>
                    <th className={s.n}>Tested</th>
                    <th style={{ minWidth: 200 }}>Levels</th>
                    <th className={s.n}>Good or better</th>
                    <th className={`${s.n} ${s.hideSm}`}>Average</th>
                  </tr>
                </thead>
                <tbody>
                  {DOMAIN_ORDER.map((d) => {
                    const rows = data.skills.filter((x) => x.domain === d);
                    return (
                      <React.Fragment key={d}>
                        <tr>
                          <td colSpan={5} style={{ background: 'var(--pc-soft)', fontSize: 12, color: 'var(--pc-mut)', padding: '6px 14px' }}>
                            {DOMAIN_NAMES[d]}
                          </td>
                        </tr>
                        {rows.map((x) => (
                          <tr key={x.id}>
                            <td className={s.name}>{x.name}</td>
                            <td className={s.n}>{x.tested || <span className={s.note}>–</span>}</td>
                            <td>
                              {x.tested ? (
                                <div style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', background: 'var(--pc-soft)' }} title={x.levels.map((n, lv) => `${LEVEL_NAMES[lv]}: ${n}`).join(' · ')}>
                                  {x.levels.map((n, lv) => (n ? <i key={lv} style={{ display: 'block', width: `${(n / x.tested) * 100}%`, background: LEVEL_COLORS[lv] }} /> : null))}
                                </div>
                              ) : (
                                <span className={s.note}>Not tested yet</span>
                              )}
                            </td>
                            <td className={s.n}>
                              {x.good_or_better && canNames ? (
                                <Link href={`/tpo/students?skill=${x.id}&min_level=3&sort=skill&dir=desc`} style={{ color: 'var(--pc-t)', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
                                  {x.good_or_better} <ArrowUpRight size={13} style={{ flex: 'none' }} />
                                </Link>
                              ) : (
                                x.good_or_better || <span className={s.note}>–</span>
                              )}
                            </td>
                            <td className={`${s.n} ${s.hideSm}`}>{x.avg ?? '–'}</td>
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className={`${s.grid} ${s.g2}`}>
              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>How a level is earned</h3>
                </div>
                {[
                  ['Only tests count', 'Levels come from TiEEdu skill tests and company mocks. Nothing self-declared raises a level.'],
                  ['Proctored counts double', `A proctored result on exam.tieedu.in weighs ${data.taxonomy.rules.weight_proctored}, a practice test ${data.taxonomy.rules.weight_practice}.`],
                  ['Old scores fade', `A result loses half its weight every ${data.taxonomy.rules.half_life_days} days and drops out after ${data.taxonomy.rules.max_age_days}.`],
                  ['Practice has a ceiling', `Practice tests alone reach ${LEVEL_NAMES[data.taxonomy.rules.practice_only_max_level]} at most. Expert needs ${data.taxonomy.rules.expert_needs_proctored} proctored results.`],
                  ['Flagged tests wait', 'A result the exam team flagged is held out until a person reviews it.'],
                ].map(([a, b]) => (
                  <div key={a} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,11em) minmax(0,1fr)' }}>
                    <span style={{ color: 'var(--pc-ink)', fontWeight: 500 }}>{a}</span>
                    <span className={s.note}>{b}</span>
                  </div>
                ))}
              </div>
              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>Levels</h3>
                  <small>score of the weighted results</small>
                </div>
                {data.taxonomy.rules.bands.map((b) => (
                  <div key={b.level} className={s.kv} style={{ gridTemplateColumns: 'auto minmax(0,1fr) auto' }}>
                    <i style={{ width: 14, height: 14, borderRadius: 4, background: LEVEL_COLORS[b.level], display: 'block' }} />
                    <span style={{ color: 'var(--pc-ink)' }}>
                      {b.level} · {LEVEL_NAMES[b.level]}
                    </span>
                    <span className="num">{b.min_score}%+</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </TpoShell>
  );
};

const SkillsPage: React.FC = () => (
  <RequirePlacement>
    <Body />
  </RequirePlacement>
);

export default SkillsPage;
