import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { BandBar, BandLegend } from '@/components/pc/Band';
import { listCompanies, type CompanyCard } from '@/lib/placementCloudApi';

/**
 * Company library (TPO_PLACEMENT_CLOUD_PLAN.md §7.3): every recruiter in the
 * TiEEdu library with how many of THIS campus's students are ready for it today.
 */

const KIND: Record<CompanyCard['kind'], string> = { mass: 'Mass hiring', premium: 'Premium track', contest: 'Hiring contest' };
const FILTERS = [
  ['all', 'All'],
  ['visits', 'Visits our campus'],
  ['mass', 'Mass hiring'],
  ['premium', 'Premium tracks'],
  ['contest', 'Hiring contests'],
] as const;

const cutoff = (c: CompanyCard) => {
  const e = c.eligibility;
  const parts = [
    e.min_cgpa != null ? `CGPA ${e.min_cgpa}+` : null,
    e.max_live_backlogs === 0 ? 'no backlog' : e.max_live_backlogs != null ? `≤${e.max_live_backlogs} backlogs` : null,
    e.branches !== 'all' ? e.branches.map((b) => ({ cs: 'CS/IT', circuit: 'ECE/EEE', mech: 'Mech', civil: 'Civil', other: 'Other' })[b]).join(', ') : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Cut-off set per drive';
};

const Body: React.FC = () => {
  const router = useRouter();
  const [data, setData] = useState<{ students: number; companies: CompanyCard[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');

  useEffect(() => {
    listCompanies()
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not load companies'));
  }, []);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.companies || [])
      .filter((c) => (filter === 'all' ? true : filter === 'visits' ? c.visits : c.kind === filter))
      .filter((c) => !term || `${c.company} ${c.programme}`.toLowerCase().includes(term))
      .sort((a, b) => Number(b.visits) - Number(a.visits) || b.counts.ready + b.counts.almost - (a.counts.ready + a.counts.almost));
  }, [data, q, filter]);

  const totals = useMemo(() => {
    const c = data?.companies || [];
    return { companies: c.length, visits: c.filter((x) => x.visits).length, readyAny: c.reduce((m, x) => Math.max(m, x.counts.ready), 0) };
  }, [data]);

  return (
    <TpoShell title="Companies">
      <Head>
        <title>Companies · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={s.page}>
        <div className={s.pageHead}>
          <div>
            <h1>Companies</h1>
            <p>What each recruiter asks for, and how many of your {data ? data.students.toLocaleString('en-IN') : ''} students in the placement pool are ready for it today.</p>
          </div>
          <div className={s.kpi} style={{ textAlign: 'right' }}>
            <small>In the library · visit your campus</small>
            <strong>
              {totals.companies} · {totals.visits}
            </strong>
          </div>
        </div>

        <div className={s.card} style={{ display: 'grid', gap: 12, marginBottom: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <label htmlFor="co-q" className="sr-only">
              Search companies
            </label>
            <input id="co-q" className={s.input} style={{ flex: '1 1 240px' }} placeholder="Search company or programme" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className={s.chips} role="group" aria-label="Filter">
              {FILTERS.map(([id, label]) => (
                <button key={id} type="button" className={s.chip} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <BandLegend />
        </div>

        {error && <div className={s.err}>{error}</div>}
        {!data && !error && (
          <div className={`${s.grid} ${s.g3}`}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className={s.card}>
                <div className={s.skel} style={{ width: '60%' }} />
                <div className={s.skel} style={{ height: 40, marginTop: 12 }} />
              </div>
            ))}
          </div>
        )}

        <div className={`${s.grid} ${s.g3}`}>
          {list.map((c) => (
            <button
              key={c.id}
              type="button"
              className={s.card}
              onClick={() => router.push(`/tpo/companies/${encodeURIComponent(c.id)}`)}
              style={{ textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer', display: 'grid', gap: 10, alignContent: 'start' }}
            >
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <span className={s.avatar} style={{ width: 38, height: 38, borderRadius: 10, fontSize: 13, flex: 'none' }}>
                  {c.company.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3 style={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.company}</h3>
                  <div className={s.note} style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.programme}</div>
                </div>
                {c.visits && <span className={`${s.pill} ${s.pOrg}`}>Visits</span>}
              </div>
              <div className={s.note} style={{ fontSize: 13 }}>
                {KIND[c.kind]}
                {c.ctc ? ` · ${c.ctc[0]}–${c.ctc[1]} LPA` : ''} · {cutoff(c)}
                {c.campus_rules ? ' (your campus)' : ''}
              </div>
              <BandBar counts={c.counts} />
              <div style={{ display: 'flex', gap: 16, fontSize: 13 }}>
                <span>
                  <b className="num" style={{ fontSize: 20, fontWeight: 600, color: 'var(--pc-ok)' }}>{c.counts.ready}</b> Ready
                </span>
                <span>
                  <b className="num" style={{ fontSize: 20, fontWeight: 600, color: 'var(--pc-amb)' }}>{c.counts.almost}</b> Almost
                </span>
                <span className={s.note} style={{ marginLeft: 'auto', alignSelf: 'end' }}>
                  {c.eligible} eligible
                </span>
              </div>
            </button>
          ))}
        </div>
        {data && list.length === 0 && (
          <div className={s.card}>
            <div className={s.empty}>
              <b>No company matches</b>
              {filter === 'visits' ? 'Mark the companies that visit your campus from their page.' : 'Try another search.'}
            </div>
          </div>
        )}
        <p className={s.note} style={{ marginTop: 14 }}>
          Skill requirements are TiEEdu&apos;s draft from each company&apos;s published test pattern and are being reviewed. Eligibility comes from the company&apos;s own notices; set your campus cut-offs on each company&apos;s page.
        </p>
      </div>
    </TpoShell>
  );
};

const CompaniesPage: React.FC = () => (
  <RequirePlacement>
    <Body />
  </RequirePlacement>
);

export default CompaniesPage;
