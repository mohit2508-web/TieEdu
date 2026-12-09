import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowRight } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { usePlacement } from '@/context/PlacementContext';
import s from '@/components/pc/pc.module.css';
import { BAND_META, BandBar, BandPill } from '@/components/pc/Band';
import { driveCandidates, driveOffers, driveRound, driveStatus, getDrive, type DriveCandidate, type DriveDetail } from '@/lib/placementCloudApi';
import { DriveNotices } from '@/components/pc/DriveNotices';
import { DriveExport } from '@/components/pc/DriveExport';
import { DriveRecruiter } from '@/components/pc/DriveRecruiter';

/**
 * One drive (TPO_PLACEMENT_CLOUD_PLAN.md M5): the pipeline from eligible to
 * offer, the sprint before the drive, and the officer's actions (paste the
 * roll numbers a company sends: registered, cleared round N, selected).
 */

const fmt = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '–');

type Filter = 'all' | 'blocked' | 'pending' | 'registered' | 'selected' | 'out';
const FILTERS: [Filter, string][] = [
  ['all', 'All eligible'],
  ['pending', 'Not registered'],
  ['registered', 'Registered'],
  ['selected', 'Selected'],
  ['out', 'Out / absent'],
  ['blocked', 'Held by policy'],
];

const stageOf = (c: DriveCandidate, rounds: string[]) => {
  if (c.blocked_reason) return { text: 'Held by policy', tone: s.pAmb };
  if (c.outcome === 'selected') return { text: `Selected${c.offer_ctc ? ` · ${c.offer_ctc} LPA` : ''}`, tone: s.pOk };
  if (c.outcome === 'rejected') return { text: `Out after ${rounds[c.round_reached] || `round ${c.round_reached + 1}`}`, tone: '' };
  if (c.outcome === 'absent') return { text: 'Did not turn up', tone: s.pBad };
  if (c.outcome === 'withdrawn') return { text: 'Withdrew', tone: '' };
  if (c.registration === 'declined') return { text: 'Not interested', tone: '' };
  if (c.registration === 'pending') return { text: 'Not registered', tone: '' };
  return { text: c.round_reached ? `Cleared ${rounds[c.round_reached - 1]}` : 'Registered', tone: s.pBlu };
};

const Body: React.FC = () => {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const { hasPermission } = usePlacement();
  const canWrite = hasPermission('placement.drives.write');
  const canOffer = hasPermission('placement.offers.write');
  const [data, setData] = useState<DriveDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [mode, setMode] = useState<'register' | 'round' | 'offers' | 'absent' | 'decline'>('register');
  const [rolls, setRolls] = useState('');
  const [round, setRound] = useState(1);
  const [rejectRest, setRejectRest] = useState(true);
  const [ctc, setCtc] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    getDrive(id)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(e?.message || 'Could not load the drive'));
  }, [id]);
  useEffect(load, [load]);

  const list = useMemo(() => {
    const all = data?.students || [];
    return all.filter((c) =>
      filter === 'all'
        ? true
        : filter === 'blocked'
          ? !!c.blocked_reason
          : filter === 'pending'
            ? !c.blocked_reason && c.registration === 'pending'
            : filter === 'registered'
              ? c.registration === 'registered' && c.outcome === 'pending'
              : filter === 'selected'
                ? c.outcome === 'selected'
                : ['rejected', 'absent', 'withdrawn'].includes(c.outcome) || c.registration === 'declined'
    );
  }, [data, filter]);

  if (error && !data) return <div className={s.page}><div className={s.err}>{error}</div></div>;
  if (!data) return <div className={s.page}><div className={s.skel} style={{ height: 300 }} /></div>;
  const { drive, pipeline: pl, sprint } = data;

  const act = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      let text = '';
      if (mode === 'round') {
        const r = await driveRound(drive.id, round, rolls, rejectRest);
        text = `${r.cleared} moved past ${drive.rounds[round - 1]}${r.rejected ? `, ${r.rejected} out` : ''}.`;
        if (r.skipped.length) text += ` Not moved (not registered or not in round ${round - 1}): ${r.skipped.slice(0, 8).join(', ')}${r.skipped.length > 8 ? '…' : ''}`;
      } else if (mode === 'offers') {
        const r = await driveOffers(drive.id, rolls, ctc ? Number(ctc) : null);
        text = `${r.offers} offer${r.offers === 1 ? '' : 's'} recorded.`;
        if (r.skipped.length) text += ` Skipped (not registered, already offered, or out): ${r.skipped.slice(0, 8).join(', ')}`;
      } else {
        const r = await driveCandidates(drive.id, mode, rolls);
        text = `${r.updated} updated.`;
        if (r.skipped.length) text += ` Skipped (held by policy, not in this drive, or not registered): ${r.skipped.slice(0, 8).join(', ')}${r.skipped.length > 8 ? '…' : ''}`;
      }
      setMsg({ ok: true, text });
      setRolls('');
      load();
    } catch (e2: any) {
      setMsg({ ok: false, text: e2?.message || 'Could not save' });
    } finally {
      setBusy(false);
    }
  };

  const steps = [
    { label: 'Eligible', n: pl.eligible - pl.blocked },
    { label: 'Registered', n: pl.registered },
    ...pl.rounds.map((r) => ({ label: r.name, n: r.cleared })),
    { label: 'Selected', n: pl.selected },
  ];
  const max = Math.max(1, steps[0].n);

  return (
    <>
      <Head>
        <title>
          {drive.company} drive · Placement Cloud
        </title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={s.page}>
        <div className={s.pageHead}>
          <div>
            <h1>
              {drive.company} <span style={{ color: 'var(--pc-mut)', fontWeight: 500 }}>· {drive.role}</span>
            </h1>
            <p>
              {fmt(drive.drive_date)}
              {drive.ctc_lpa ? ` · ${drive.ctc_lpa} LPA` : ''}
              {drive.register_by ? ` · register by ${fmt(drive.register_by)}` : ''} · season {drive.season_id}
              {drive.dna_id && (
                <>
                  {' · '}
                  <Link href={`/tpo/companies/${encodeURIComponent(drive.dna_id)}`} style={{ color: 'var(--pc-t)' }}>
                    company page
                  </Link>
                </>
              )}
            </p>
          </div>
          {canWrite && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              Status
              <select
                className={s.select}
                value={drive.status}
                onChange={async (e) => {
                  await driveStatus(drive.id, e.target.value).catch(() => undefined);
                  load();
                }}
              >
                <option value="open">Open</option>
                <option value="closed">Closed</option>
                <option value="done">Done</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
          )}
        </div>

        <div className={`${s.grid} ${s.g2}`}>
          <div className={s.card}>
            <div className={s.cardHead}>
              <h3>Pipeline</h3>
              <small>
                {pl.blocked ? `${pl.blocked} held by policy · ` : ''}
                {pl.declined ? `${pl.declined} not interested · ` : ''}
                {pl.absent ? `${pl.absent} no-show · ` : ''}
                {pl.rejected} out
              </small>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {steps.map((st, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,10em) minmax(0,1fr) 3.5em', gap: 10, alignItems: 'center', fontSize: 14 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{st.label}</span>
                  <div style={{ height: 22, borderRadius: 6, background: 'var(--pc-soft)', overflow: 'hidden' }}>
                    <div style={{ width: `${(st.n / max) * 100}%`, height: '100%', background: i === steps.length - 1 ? 'var(--pc-ok)' : 'var(--pc-t)', opacity: 1 - i * 0.08, transition: 'width .8s cubic-bezier(.2,.7,.2,1)' }} />
                  </div>
                  <b className="num" style={{ textAlign: 'right', fontWeight: 600 }}>{st.n}</b>
                </div>
              ))}
            </div>
          </div>

          <div className={s.card}>
            <div className={s.cardHead}>
              <h3>Drive Sprint</h3>
              <small>
                {sprint.days_left === null ? '' : sprint.days_left > 0 ? `${sprint.days_left} day${sprint.days_left === 1 ? '' : 's'} to go` : sprint.days_left === 0 ? 'drive day' : 'drive over'} · {sprint.days}-day sprint
              </small>
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 14 }}>
              <b className="num" style={{ fontSize: 22, fontWeight: 600, color: 'var(--pc-ok)' }}>{sprint.improved}</b> of {sprint.cohort} students moved up a band since the drive was created.
            </p>
            <div className={s.note} style={{ fontSize: 12, marginBottom: 4 }}>At the start</div>
            <BandBar counts={sprint.start as any} hide={['not_eligible']} />
            <div className={s.note} style={{ fontSize: 12, margin: '8px 0 4px' }}>Now</div>
            <BandBar counts={sprint.now as any} hide={['not_eligible']} />
            {sprint.top_gaps.length > 0 && (
              <>
                <div className={s.note} style={{ fontSize: 12, margin: '12px 0 2px' }}>What to train before the drive</div>
                {sprint.top_gaps.map((g) => (
                  <div key={g.skill} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto', padding: '6px 0' }}>
                    <span style={{ color: 'var(--pc-ink)' }}>
                      {g.name}
                      <span className={s.sub}>
                        {g.students} student{g.students === 1 ? '' : 's'} short{g.must ? `, ${g.must} on a must-have` : ''}
                        {g.test_slug ? ` · assign the ${g.test_slug.replace(/-/g, ' ')} test` : ''}
                      </span>
                    </span>
                    <b className="num" style={{ fontWeight: 600 }}>{g.students}</b>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        {canWrite && (
          <form className={s.card} style={{ marginTop: 14, display: 'grid', gap: 10 }} onSubmit={act}>
            <div className={s.cardHead} style={{ marginBottom: 0 }}>
              <h3>Update from the company&apos;s list</h3>
              <small>paste roll numbers: one per line, or separated by commas or spaces</small>
            </div>
            <div className={s.chips} role="group" aria-label="What to record">
              {(
                [
                  ['register', 'Registered'],
                  ['round', 'Cleared a round'],
                  ['offers', 'Selected (offer)'],
                  ['absent', 'Did not turn up'],
                  ['decline', 'Not interested'],
                ] as const
              )
                .filter(([k]) => k !== 'offers' || canOffer)
                .map(([k, label]) => (
                  <button key={k} type="button" className={s.chip} aria-pressed={mode === k} onClick={() => setMode(k)}>
                    {label}
                  </button>
                ))}
            </div>
            {mode === 'round' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                <label htmlFor="dr-round" className={s.label} style={{ margin: 0 }}>
                  Round
                </label>
                <select id="dr-round" className={s.select} value={round} onChange={(e) => setRound(Number(e.target.value))}>
                  {drive.rounds.map((r, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}. {r}
                    </option>
                  ))}
                </select>
                <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
                  <input type="checkbox" checked={rejectRest} onChange={(e) => setRejectRest(e.target.checked)} style={{ width: 18, height: 18, accentColor: 'var(--pc-t)' }} />
                  Everyone else still in this round is out
                </label>
              </div>
            )}
            {mode === 'offers' && (
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <label htmlFor="dr-ctc" className={s.label} style={{ margin: 0 }}>
                  CTC (LPA)
                </label>
                <input id="dr-ctc" className={s.input} type="number" step="0.1" min={0} max={100} value={ctc} onChange={(e) => setCtc(e.target.value)} placeholder={drive.ctc_lpa ? String(drive.ctc_lpa) : ''} style={{ width: 120 }} />
              </div>
            )}
            <label htmlFor="dr-rolls" className="sr-only">
              Roll numbers
            </label>
            <textarea id="dr-rolls" className={s.textarea} style={{ minHeight: 90 }} value={rolls} onChange={(e) => setRolls(e.target.value)} placeholder="2315001100&#10;2315001101" spellCheck={false} />
            {msg && <div className={msg.ok ? s.okBox : s.err}>{msg.text}</div>}
            <div>
              <button type="submit" className={`${s.btn} ${s.btnTeal}`} disabled={busy || !rolls.trim()}>
                {busy ? 'Saving…' : 'Save'} <ArrowRight size={15} />
              </button>
            </div>
          </form>
        )}

        <div className={`${s.grid} ${canWrite ? s.g2 : ''}`} style={{ marginTop: 14, alignItems: 'start' }}>
          <DriveNotices driveId={drive.id} canWrite={canWrite} />
          {canWrite && <DriveExport driveId={drive.id} />}
          <DriveRecruiter driveId={drive.id} canWrite={canWrite} />
        </div>

        <div className={s.card} style={{ marginTop: 14 }}>
          <div className={s.cardHead}>
            <h3>Students</h3>
            <small>band: when the drive was created → now</small>
          </div>
          {data.students ? (
            <>
              <div className={s.chips} role="group" aria-label="Filter students" style={{ marginBottom: 10 }}>
                {FILTERS.map(([k, label]) => (
                  <button key={k} type="button" className={s.chip} aria-pressed={filter === k} onClick={() => setFilter(k)}>
                    {label}
                  </button>
                ))}
              </div>
              <div className={s.tableWrap} style={{ maxHeight: 560 }}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th className={s.hideSm}>Branch</th>
                      <th className={s.n}>CGPA</th>
                      <th>Band</th>
                      <th>Where they are</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((c) => {
                      const st = stageOf(c, drive.rounds);
                      return (
                        <tr key={c.roll_no}>
                          <td>
                            <Link href={`/tpo/students/${encodeURIComponent(c.roll_no)}`} className={s.name} style={{ color: 'var(--pc-ink)', textDecoration: 'none' }}>
                              {c.name}
                            </Link>
                            <span className={s.sub}>{c.roll_no}</span>
                          </td>
                          <td className={s.hideSm}>{c.branch || '–'}</td>
                          <td className={s.n}>{c.cgpa != null ? c.cgpa.toFixed(2) : '–'}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {c.band_at_start !== c.band_now ? (
                              <>
                                <span className={s.note} style={{ textDecoration: 'line-through', marginRight: 6 }}>{BAND_META[c.band_at_start].label}</span>
                                <BandPill band={c.band_now} />
                              </>
                            ) : (
                              <BandPill band={c.band_now} />
                            )}
                            {c.gaps[0] && <span className={s.sub}>{c.gaps.map((g) => `${g.name} ${g.have}→${g.need}`).slice(0, 2).join(', ')}</span>}
                          </td>
                          <td>
                            <span className={`${s.pill} ${st.tone}`}>{st.text}</span>
                            {c.blocked_reason && <span className={s.sub}>{c.blocked_reason}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {list.length === 0 && <div className={s.empty}>No student here.</div>}
              </div>
            </>
          ) : (
            <p className={s.note} style={{ margin: 0 }}>Your role sees the counts only.</p>
          )}
        </div>
      </div>
    </>
  );
};

const DrivePage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Drive" back={{ href: '/tpo/drive-room', label: 'Drive Room' }}>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default DrivePage;
