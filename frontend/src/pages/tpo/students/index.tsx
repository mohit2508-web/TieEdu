import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { X, ArrowUpRight, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown, RotateCcw } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { StudentProfile, initialsOf } from '@/components/pc/StudentProfile';
import { getStudent, getTaxonomy, listStudents, type Student360, type StudentList, type StudentListParams, type Taxonomy } from '@/lib/placementCloudApi';
import { LEVEL_NAMES, SkillMeter } from '@/components/pc/SkillMeter';

/**
 * Students workbench (TPO_PLACEMENT_CLOUD_PLAN.md §7.2). Table first, a side
 * drawer so opening a student never loses the list, and the URL is the saved
 * view: every filter lives in the query string, so a view can be bookmarked
 * or sent to a colleague (who still sees only their own scope).
 */

const PAGE = 50;
const KEYS = ['q', 'branch', 'batch', 'cgpa_min', 'max_backlogs', 'placed', 'opted_out', 'skill', 'min_level', 'sort', 'dir', 'offset'] as const;
type Key = (typeof KEYS)[number];

const CGPA_STEPS = ['', '6', '6.5', '7', '7.5', '8'];

const SCOPE_NOTE: Record<string, string> = {
  branches: 'You see students of your branch only.',
  mentees: 'You see your mentees only.',
};

const Body: React.FC = () => {
  const router = useRouter();
  const qp = useMemo(() => {
    const out: Partial<Record<Key, string>> = {};
    for (const k of KEYS) {
      const v = router.query[k];
      if (typeof v === 'string' && v) out[k] = v;
    }
    return out;
  }, [router.query]);

  const [data, setData] = useState<StudentList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(qp.q || '');
  const [open, setOpen] = useState<string | null>(null);
  const [profile, setProfile] = useState<Student360 | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout>>();
  const [tax, setTax] = useState<Taxonomy | null>(null);
  useEffect(() => {
    getTaxonomy().then(setTax).catch(() => undefined);
  }, []);

  const setQuery = useCallback(
    (patch: Partial<Record<Key, string | undefined>>, resetPage = true) => {
      const next: Record<string, string> = {};
      for (const k of KEYS) {
        const v = k in patch ? patch[k] : qp[k];
        if (v) next[k] = v;
      }
      if (resetPage && !('offset' in patch)) delete next.offset;
      router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true });
    },
    [qp, router]
  );

  useEffect(() => {
    if (!router.isReady) return;
    setLoading(true);
    setError(null);
    listStudents({ ...(qp as StudentListParams), limit: PAGE })
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not load students'))
      .finally(() => setLoading(false));
  }, [qp, router.isReady]);

  useEffect(() => setSearch(qp.q || ''), [qp.q]);

  const onSearch = (v: string) => {
    setSearch(v);
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => setQuery({ q: v.trim() || undefined }), 300);
  };

  const openStudent = useCallback((roll: string) => {
    setOpen(roll);
    setProfile(null);
    setProfileErr(null);
    getStudent(roll)
      .then(setProfile)
      .catch((e) => setProfileErr(e?.message || 'Could not open this student'));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const sortBy = (key: NonNullable<StudentListParams['sort']>) => {
    const same = (qp.sort || 'name') === key;
    const desc = key === 'cgpa' || key === 'offers' || key === 'skill';
    setQuery({ sort: key, dir: same && qp.dir !== 'desc' ? 'desc' : desc ? (same ? 'asc' : 'desc') : 'asc' });
  };
  const SortIcon: React.FC<{ k: string }> = ({ k }) =>
    (qp.sort || 'name') !== k ? <ArrowUpDown size={12} opacity={0.5} /> : qp.dir === 'desc' ? <ArrowDown size={12} /> : <ArrowUp size={12} />;

  const offset = Number(qp.offset || 0);
  const filtersOn = KEYS.some((k) => k !== 'sort' && k !== 'dir' && k !== 'offset' && qp[k]);
  const total = data?.total ?? 0;

  return (
    <TpoShell title="Students">
      <Head>
        <title>Students · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={s.page}>
        <div className={s.pageHead}>
          <div>
            <h1>Students</h1>
            <p>
              Every student record in one place. Open a student to see academics, offers and contact.{' '}
              {data && SCOPE_NOTE[data.scope] ? <b style={{ color: 'var(--pc-ink)', fontWeight: 500 }}>{SCOPE_NOTE[data.scope]}</b> : null}
            </p>
          </div>
          <div className={s.kpi} style={{ textAlign: 'right' }}>
            <small>{filtersOn ? 'Matching' : 'Students'}</small>
            <strong>{data ? total.toLocaleString('en-IN') : '–'}</strong>
          </div>
        </div>

        <div className={s.card} style={{ display: 'grid', gap: 12, marginBottom: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <label htmlFor="st-q" className="sr-only">
              Search
            </label>
            <input id="st-q" className={s.input} style={{ flex: '1 1 240px' }} placeholder="Search by name or roll number" value={search} onChange={(e) => onSearch(e.target.value)} />
            <label htmlFor="st-cgpa" className="sr-only">
              Minimum CGPA
            </label>
            <select id="st-cgpa" className={s.select} value={qp.cgpa_min || ''} onChange={(e) => setQuery({ cgpa_min: e.target.value || undefined })}>
              {CGPA_STEPS.map((v) => (
                <option key={v} value={v}>
                  {v ? `CGPA ${v}+` : 'Any CGPA'}
                </option>
              ))}
            </select>
            <label htmlFor="st-bl" className="sr-only">
              Backlogs
            </label>
            <select id="st-bl" className={s.select} value={qp.max_backlogs ?? ''} onChange={(e) => setQuery({ max_backlogs: e.target.value || undefined })}>
              <option value="">Any backlogs</option>
              <option value="0">No live backlog</option>
              <option value="1">At most 1</option>
            </select>
            <label htmlFor="st-status" className="sr-only">
              Placement status
            </label>
            <select id="st-status" className={s.select} value={qp.placed || ''} onChange={(e) => setQuery({ placed: e.target.value || undefined })}>
              <option value="">Placed and not placed</option>
              <option value="no">Not placed yet</option>
              <option value="yes">Placed</option>
            </select>
            <label htmlFor="st-batch" className="sr-only">
              Batch
            </label>
            <input
              id="st-batch"
              className={s.input}
              style={{ width: 120 }}
              inputMode="numeric"
              placeholder="Batch e.g. 2023"
              defaultValue={qp.batch || ''}
              onKeyDown={(e) => e.key === 'Enter' && setQuery({ batch: (e.target as HTMLInputElement).value.trim() || undefined })}
              onBlur={(e) => e.target.value.trim() !== (qp.batch || '') && setQuery({ batch: e.target.value.trim() || undefined })}
            />
            <label htmlFor="st-skill" className="sr-only">
              Skill
            </label>
            <select
              id="st-skill"
              className={s.select}
              value={qp.skill || ''}
              onChange={(e) => setQuery({ skill: e.target.value || undefined, min_level: e.target.value ? qp.min_level || '3' : undefined, sort: e.target.value ? 'skill' : undefined, dir: e.target.value ? 'desc' : undefined })}
            >
              <option value="">Any skill</option>
              {tax?.domains.map((d) => (
                <optgroup key={d.id} label={d.name}>
                  {d.skills.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {qp.skill && (
              <>
                <label htmlFor="st-level" className="sr-only">
                  Minimum level
                </label>
                <select id="st-level" className={s.select} value={qp.min_level || ''} onChange={(e) => setQuery({ min_level: e.target.value || undefined })}>
                  <option value="">Any level (show level)</option>
                  {[1, 2, 3, 4, 5].map((l) => (
                    <option key={l} value={l}>
                      {LEVEL_NAMES[l]} or better
                    </option>
                  ))}
                </select>
              </>
            )}
            {filtersOn && (
              <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => router.replace({ pathname: router.pathname }, undefined, { shallow: true })}>
                <RotateCcw size={15} /> Clear
              </button>
            )}
          </div>
          {data && data.facets.branches.length > 1 && (
            <div className={s.chips} role="group" aria-label="Branch">
              <button type="button" className={s.chip} aria-pressed={!qp.branch} onClick={() => setQuery({ branch: undefined })}>
                All branches
              </button>
              {data.facets.branches.map((b) => (
                <button key={b.branch || 'none'} type="button" className={s.chip} aria-pressed={(qp.branch || '').toLowerCase() === b.branch.toLowerCase()} onClick={() => setQuery({ branch: b.branch || undefined })}>
                  {b.branch || 'No branch'}
                  <small className="num">{b.n}</small>
                </button>
              ))}
            </div>
          )}
        </div>

        {error ? (
          <div className={s.err} role="alert">
            {error}
          </div>
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>
                    <button type="button" onClick={() => sortBy('name')}>
                      Student <SortIcon k="name" />
                    </button>
                  </th>
                  <th className={s.hideSm}>Branch</th>
                  <th className={s.hideSm}>Batch</th>
                  <th className={s.n}>
                    <button type="button" onClick={() => sortBy('cgpa')}>
                      CGPA <SortIcon k="cgpa" />
                    </button>
                  </th>
                  <th className={s.n}>
                    <button type="button" onClick={() => sortBy('backlogs')}>
                      Backlogs <SortIcon k="backlogs" />
                    </button>
                  </th>
                  <th className={s.n}>
                    <button type="button" onClick={() => sortBy('offers')}>
                      Offers <SortIcon k="offers" />
                    </button>
                  </th>
                  {qp.skill && (
                    <th>
                      <button type="button" onClick={() => sortBy('skill')}>
                        {tax?.domains.flatMap((d) => d.skills).find((x) => x.id === qp.skill)?.name || 'Skill'} <SortIcon k="skill" />
                      </button>
                    </th>
                  )}
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data
                  ? Array.from({ length: 8 }).map((_, i) => (
                      <tr key={i}>
                        {Array.from({ length: qp.skill ? 8 : 7 }).map((__, j) => (
                          <td key={j}>
                            <div className={s.skel} />
                          </td>
                        ))}
                      </tr>
                    ))
                  : data?.students.map((st) => (
                      <tr
                        key={st.roll_no}
                        tabIndex={0}
                        className={`${s.rowBtn} ${open === st.roll_no ? s.rowSel : ''}`}
                        onClick={() => openStudent(st.roll_no)}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openStudent(st.roll_no))}
                        aria-label={`Open ${st.name}`}
                      >
                        <td>
                          <span className={s.name}>{st.name}</span>
                          <span className={s.sub}>{st.roll_no}</span>
                        </td>
                        <td className={s.hideSm}>{st.branch || '–'}</td>
                        <td className={s.hideSm}>{st.admission_year || '–'}</td>
                        <td className={s.n}>{st.cgpa != null ? st.cgpa.toFixed(2) : '–'}</td>
                        <td className={s.n} style={st.backlogs ? { color: 'var(--pc-org)' } : undefined}>
                          {st.backlogs}
                        </td>
                        <td className={s.n}>
                          {st.offers}
                          {st.best_ctc ? <span className={s.sub}>{st.best_ctc} LPA</span> : null}
                        </td>
                        {qp.skill && (
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {st.skill_level != null ? (
                              <>
                                <SkillMeter level={st.skill_level} size="sm" /> <span className={s.note} style={{ marginLeft: 6 }}>{LEVEL_NAMES[st.skill_level]}</span>
                              </>
                            ) : (
                              <span className={s.note}>Not tested</span>
                            )}
                          </td>
                        )}
                        <td>
                          {st.opted_out ? (
                            <span className={`${s.pill} ${s.pAmb}`}>Opted out</span>
                          ) : st.offers > 0 ? (
                            <span className={`${s.pill} ${s.pOk}`}>Placed</span>
                          ) : st.eligible === 'N' ? (
                            <span className={`${s.pill} ${s.pBad}`}>Not eligible</span>
                          ) : (
                            <span className={s.pill}>Open</span>
                          )}
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
            {data && data.students.length === 0 && (
              <div className={s.empty}>
                {filtersOn ? (
                  <>
                    <b>No student matches these filters</b>Clear a filter to see more.
                  </>
                ) : (
                  <>
                    <b>No students yet</b>Student records arrive with the college&apos;s masterfile import.
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {data && total > PAGE && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 12 }}>
            <span className={s.note}>
              {offset + 1}–{Math.min(offset + PAGE, total)} of {total.toLocaleString('en-IN')}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} disabled={offset === 0} onClick={() => setQuery({ offset: offset - PAGE > 0 ? String(offset - PAGE) : undefined })}>
                <ChevronLeft size={15} /> Previous
              </button>
              <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} disabled={offset + PAGE >= total} onClick={() => setQuery({ offset: String(offset + PAGE) })}>
                Next <ChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>

      {open && (
        <>
          <div className={s.scrim} onClick={() => setOpen(null)} aria-hidden="true" />
          <aside className={s.drawer} role="dialog" aria-modal="true" aria-label="Student profile">
            <div className={s.drawerHead}>
              <span className={s.avatar}>{initialsOf(profile?.student.name)}</span>
              <b style={{ flex: 1, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{profile?.student.name || open}</b>
              <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={() => router.push(`/tpo/students/${encodeURIComponent(open)}`)}>
                Full profile <ArrowUpRight size={14} />
              </button>
              <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={() => setOpen(null)} aria-label="Close">
                <X size={15} />
              </button>
            </div>
            <div className={s.drawerBody}>
              {profileErr ? (
                <div className={s.err}>{profileErr}</div>
              ) : profile ? (
                <StudentProfile data={profile} compact />
              ) : (
                <div className={s.grid}>
                  <div className={s.skel} style={{ height: 56 }} />
                  <div className={s.skel} style={{ height: 70 }} />
                  <div className={s.skel} style={{ height: 180 }} />
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </TpoShell>
  );
};

const StudentsPage: React.FC = () => (
  <RequirePlacement>
    <Body />
  </RequirePlacement>
);

export default StudentsPage;
