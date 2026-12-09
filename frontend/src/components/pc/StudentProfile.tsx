'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Eye, Phone, Mail } from 'lucide-react';
import s from './pc.module.css';
import { revealContact, type Student360 } from '@/lib/placementCloudApi';
import { DOMAIN_NAMES, DOMAIN_ORDER, LEVEL_NAMES, SkillMeter } from './SkillMeter';
import Link from 'next/link';
import { BandPill } from './Band';
import type { StudentCompanyMatch } from '@/lib/placementCloudApi';

/** Companies for this student, best first, with the one thing standing in the way. */
const CompaniesCard: React.FC<{ list: StudentCompanyMatch[]; compact?: boolean }> = ({ list, compact }) => {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, compact ? 4 : 6);
  const readyN = list.filter((c) => c.band === 'ready').length;
  const almostN = list.filter((c) => c.band === 'almost').length;
  return (
    <div className={s.card}>
      <div className={s.cardHead}>
        <h3>Companies</h3>
        <small>
          Ready for {readyN} · almost for {almostN} of {list.length}
        </small>
      </div>
      {shown.map((c) => {
        const why = c.ineligible[0] || (c.gaps.length ? c.gaps.map((g) => `${g.name} ${g.have}→${g.need}`).slice(0, 2).join(', ') : 'Meets every need');
        return (
          <Link
            key={c.id}
            href={`/tpo/companies/${encodeURIComponent(c.id)}`}
            className={s.kv}
            style={{ gridTemplateColumns: 'minmax(0,1fr) auto', color: 'inherit', textDecoration: 'none' }}
          >
            <span style={{ color: 'var(--pc-ink)', minWidth: 0 }}>
              <b style={{ fontWeight: 500 }}>{c.company}</b> <span className={s.note}>{c.programme}</span>
              {c.visits && <span className={`${s.pill} ${s.pOrg}`} style={{ marginLeft: 6, fontSize: 11, padding: '0 6px' }}>visits</span>}
              <span className={s.sub}>{why}</span>
            </span>
            <BandPill band={c.band} />
          </Link>
        );
      })}
      {list.length > shown.length && (
        <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} style={{ marginTop: 8 }} onClick={() => setAll(true)}>
          Show all {list.length}
        </button>
      )}
    </div>
  );
};

const CONF: Record<string, string> = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' };

/** Verified skills, grouped by domain, plus the tests behind them. */
const SkillsCard: React.FC<{ skills: Student360['skills']; compact?: boolean }> = ({ skills, compact }) => {
  const [showTests, setShowTests] = useState(false);
  if (!skills.levels.length) {
    return (
      <div className={s.empty} style={{ padding: 16 }}>
        <b>No verified skills yet</b>
        Levels appear after this student takes a TiEEdu skill test or company mock. Proctored tests on exam.tieedu.in count the most.
      </div>
    );
  }
  const byDomain = DOMAIN_ORDER.map((d) => ({ d, rows: skills.levels.filter((l) => l.domain === d) })).filter((g) => g.rows.length);
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: compact ? 'minmax(0,1fr)' : 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px 24px' }}>
        {byDomain.map(({ d, rows }) => (
          <div key={d}>
            <div className={s.note} style={{ fontSize: 12, marginBottom: 4 }}>{DOMAIN_NAMES[d]}</div>
            {rows.map((l) => (
              <div
                key={l.skill_id}
                title={`Score ${l.score}% from ${l.evidence} result${l.evidence === 1 ? '' : 's'} (${l.proctored} proctored). ${CONF[l.confidence]}.${l.capped ? ' Capped: needs proctored tests to go higher.' : ''}`}
                style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto auto', gap: 10, alignItems: 'center', padding: '5px 0', fontSize: 14 }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {l.name}
                  {l.proctored > 0 && <span className={`${s.pill} ${s.pOk}`} style={{ marginLeft: 6, fontSize: 11, padding: '0 6px' }}>proctored</span>}
                </span>
                <SkillMeter level={l.level} size="sm" />
                <span className={s.note} style={{ fontSize: 12, minWidth: '4.6em', textAlign: 'right', color: l.confidence === 'low' ? 'var(--pc-mut)' : 'var(--pc-ink)' }}>
                  {LEVEL_NAMES[l.level]}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} style={{ justifySelf: 'start' }} onClick={() => setShowTests(!showTests)}>
        {showTests ? 'Hide' : 'Show'} the {skills.evidence.length} test result{skills.evidence.length === 1 ? '' : 's'} behind these levels
      </button>
      {showTests && (
        <div className={s.tableWrap} style={{ maxHeight: 280 }}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Test</th>
                <th>Skill</th>
                <th className={s.n}>Score</th>
                <th>How</th>
                <th className={s.hideSm}>When</th>
              </tr>
            </thead>
            <tbody>
              {skills.evidence.map((e, i) => (
                <tr key={i}>
                  <td>
                    {e.test_name}
                    {e.part && <span className={s.sub}>{e.part}</span>}
                  </td>
                  <td>{e.skill_name}</td>
                  <td className={s.n}>{e.score_pct}%</td>
                  <td>
                    {e.held ? (
                      <span className={`${s.pill} ${s.pAmb}`}>Under review</span>
                    ) : e.source === 'exam' ? (
                      <span className={`${s.pill} ${s.pOk}`}>Proctored</span>
                    ) : (
                      <span className={s.pill}>Practice</span>
                    )}
                  </td>
                  <td className={s.hideSm}>{fmtDate(e.taken_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const CONTACT_LABELS: Record<string, string> = {
  email: 'College email',
  email_personal: 'Personal email',
  mobile: 'Mobile',
  father_mobile: "Parent's mobile",
};

const OPT_OUT: Record<string, string> = {
  higher_studies: 'Higher studies',
  entrepreneurship: 'Entrepreneurship',
  not_interested: 'Not in placements',
  other: 'Opted out',
};

const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export const initialsOf = (name?: string | null) =>
  (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

/** Semester SGPA bars + CGPA line, drawn at real size; no chart library needed. */
const TermChart: React.FC<{ terms: Student360['academics']['terms'] }> = ({ terms }) => {
  if (!terms.length) {
    return (
      <div className={s.empty}>
        <b>No semester results yet</b>
        The Data Officer can load them from Imports.
      </div>
    );
  }
  return <TermChartSized terms={terms} />;
};

/** Drawn at the box's real pixel width so labels stay 11px on any screen. */
const TermChartSized: React.FC<{ terms: Student360['academics']['terms'] }> = ({ terms }) => {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(520);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(260, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 180;
  const padL = 30;
  const padB = 24;
  const padT = 14;
  const step = (W - padL - 10) / terms.length;
  const y = (v: number) => padT + (1 - v / 10) * (H - padT - padB);
  const line = terms
    .map((t, i) => (t.cgpa == null ? null : `${padL + step * i + step / 2},${y(t.cgpa)}`))
    .filter(Boolean)
    .join(' ');
  return (
    <div ref={box} style={{ width: '100%' }}>
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="SGPA per semester as bars, CGPA as a line" style={{ display: 'block' }}>
      {[0, 2.5, 5, 7.5, 10].map((v) => (
        <g key={v}>
          <line x1={padL} x2={W - 6} y1={y(v)} y2={y(v)} stroke="var(--pc-line)" strokeDasharray="3 4" />
          <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--pc-mut)">
            {v}
          </text>
        </g>
      ))}
      {terms.map((t, i) => {
        const x = padL + step * i + step * 0.22;
        const w = step * 0.56;
        const v = t.sgpa ?? 0;
        return (
          <g key={t.term_no}>
            <rect x={x} y={y(v)} width={w} height={H - padB - y(v)} rx="5" fill="color-mix(in srgb, var(--pc-t) 26%, transparent)">
              <title>{`Semester ${t.term_no}: SGPA ${t.sgpa ?? '–'}, CGPA ${t.cgpa ?? '–'}`}</title>
            </rect>
            <text x={x + w / 2} y={H - 7} textAnchor="middle" fontSize="11" fill="var(--pc-mut)">
              S{t.term_no}
            </text>
            {t.backlogs_live > 0 && <circle cx={x + w / 2} cy={y(v) - 8} r="4" fill="var(--pc-org)" />}
          </g>
        );
      })}
      {line && <polyline points={line} fill="none" stroke="var(--pc-t)" strokeWidth="2.5" strokeLinejoin="round" />}
      {terms.map((t, i) =>
        t.cgpa == null ? null : <circle key={`c${t.term_no}`} cx={padL + step * i + step / 2} cy={y(t.cgpa)} r="3.5" fill="var(--pc-card)" stroke="var(--pc-t)" strokeWidth="2" />
      )}
    </svg>
    </div>
  );
};

const ContactRow: React.FC<{ roll: string; field: string; masked: string | null; canReveal: boolean }> = ({ roll, field, masked, canReveal }) => {
  const [value, setValue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const Icon = field.includes('mobile') ? Phone : Mail;
  const reveal = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await revealContact(roll, field);
      setValue(r.value || '—');
    } catch (e: any) {
      setErr(e?.message || 'Could not reveal');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={s.kv}>
      <span style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <Icon size={13} style={{ flex: 'none' }} />
        {CONTACT_LABELS[field]}
      </span>
      <span className="num" style={{ wordBreak: 'break-all' }}>
        {value ?? masked ?? '—'}
        {err && <span className={s.sub} style={{ color: 'var(--pc-bad)' }}>{err}</span>}
      </span>
      {canReveal && masked && !value ? (
        <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={reveal} disabled={busy} title="Shows the full value. Your view is logged.">
          <Eye size={14} /> {busy ? '…' : 'Reveal'}
        </button>
      ) : (
        <span />
      )}
    </div>
  );
};

export const StudentProfile: React.FC<{ data: Student360; compact?: boolean }> = ({ data, compact }) => {
  const { student: st, summary, academics, offers, timeline, contact, can_reveal } = data;
  const optOut = summary.opted_out ? OPT_OUT[summary.opted_out] || 'Opted out' : null;
  const eligibleTone = summary.eligible === 'N' ? s.pBad : summary.eligible === 'Y' ? s.pOk : '';
  return (
    <div className={s.grid}>
      <div className={s.profileHead}>
        <span className={s.bigAvatar}>{initialsOf(st.name)}</span>
        <div style={{ flex: 1, minWidth: 180 }}>
          <h2 style={{ fontSize: compact ? 20 : 24 }}>{st.name}</h2>
          <div className={s.note}>
            {[st.branch, st.course, st.admission_year && `Batch ${st.admission_year}`, `Roll ${st.roll_no}`].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div className={s.chips}>
          {summary.offers > 0 ? (
            <span className={`${s.pill} ${s.pOk}`}>Placed · {summary.offers} offer{summary.offers > 1 ? 's' : ''}</span>
          ) : (
            <span className={s.pill}>Not placed yet</span>
          )}
          {summary.eligible && <span className={`${s.pill} ${eligibleTone}`}>{summary.eligible === 'N' ? 'Not eligible' : 'Eligible'}</span>}
          {optOut && <span className={`${s.pill} ${s.pAmb}`}>{optOut}</span>}
        </div>
      </div>

      <div className={s.facts}>
        <div>
          <small>CGPA</small>
          <strong>{summary.cgpa != null ? summary.cgpa.toFixed(2) : '–'}</strong>
        </div>
        <div>
          <small>Live backlogs</small>
          <strong style={summary.backlogs ? { color: 'var(--pc-org)' } : undefined}>{summary.backlogs}</strong>
        </div>
        <div>
          <small>10th / 12th</small>
          <strong>
            {academics.class10_pct != null ? Math.round(academics.class10_pct) : '–'} / {academics.class12_pct != null ? Math.round(academics.class12_pct) : '–'}
          </strong>
        </div>
        <div>
          <small>Best offer</small>
          <strong>{summary.best_ctc ? `${summary.best_ctc} LPA` : '–'}</strong>
        </div>
      </div>

      <div className={s.card}>
        <div className={s.cardHead}>
          <h3>Semester results</h3>
          <small>bars SGPA · line CGPA · dot = live backlog</small>
        </div>
        <TermChart terms={academics.terms} />
      </div>

      <div className={s.card}>
        <div className={s.cardHead}>
          <h3>Verified skills</h3>
          <small>from TiEEdu tests · proctored results count double</small>
        </div>
        <SkillsCard skills={data.skills} compact={compact} />
      </div>

      {data.companies && data.companies.length > 0 && <CompaniesCard list={data.companies} compact={compact} />}

      <div className={compact ? s.grid : `${s.grid} ${s.g2}`}>
        <div className={s.card}>
          <div className={s.cardHead}>
            <h3>Offers</h3>
            <small>{offers.length} recorded</small>
          </div>
          {offers.length ? (
            offers.map((o) => (
              <div key={o.offer_id} className={s.kv}>
                <span>{o.season_id}</span>
                <span>
                  <b style={{ fontWeight: 500 }}>{o.company}</b>
                  <span className={s.sub}>
                    {[o.offer_type, o.source !== 'campus' ? o.source : null, fmtDate(o.offer_date)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="num">{o.ctc_lpa ? `${o.ctc_lpa} LPA` : '–'}</span>
              </div>
            ))
          ) : (
            <p className={s.note} style={{ margin: 0 }}>No offers yet.</p>
          )}
        </div>

        <div className={s.card}>
          <div className={s.cardHead}>
            <h3>Contact</h3>
            <small>{can_reveal ? 'masked · reveals are logged' : 'masked'}</small>
          </div>
          {Object.keys(CONTACT_LABELS).map((f) => (
            <ContactRow key={f} roll={st.roll_no} field={f} masked={(contact as any)[f]} canReveal={can_reveal} />
          ))}
        </div>
      </div>

      <div className={s.card}>
        <div className={s.cardHead}>
          <h3>Timeline</h3>
          <small>opened by staff {summary.profile_views_30d} time{summary.profile_views_30d === 1 ? '' : 's'} in 30 days</small>
        </div>
        {timeline.length ? (
          <ul className={s.timeline}>
            {timeline.slice(0, compact ? 6 : 40).map((e, i) => (
              <li key={i}>
                <time>{e.kind === 'academics' ? `Loaded ${fmtDate(e.at)}` : fmtDate(e.at)}</time>
                {e.title}
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.note} style={{ margin: 0 }}>Nothing recorded yet.</p>
        )}
      </div>
    </div>
  );
};
