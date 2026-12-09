import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { Plus, UserMinus, UserPlus } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { createProgramme, createVendor, getRoi, getTraining, updateProgrammeMembers, type Roi, type Training } from '@/lib/placementCloudApi';

/**
 * Training & vendors (P6b): programmes, who is in them, and what they did.
 * The ROI view compares members with students of the same CGPA band who were
 * not in the programme, because colleges often pick stronger students for
 * training. It shows a link, not proof. Fees are visible to the TPO Head and
 * management only.
 */

const rupees = (v: number | null) => (v == null ? '–' : `₹${Math.round(v).toLocaleString('en-IN')}`);
const pc = (v: number | null) => (v == null ? '–' : `${v}%`);

const Members: React.FC<{ id: string; onDone: () => void }> = ({ id, onDone }) => {
  const [rolls, setRolls] = useState('');
  const [date, setDate] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const go = async (action: 'add' | 'remove') => {
    try {
      const r = await updateProgrammeMembers(id, rolls, action, date || undefined);
      setMsg(`${r.changed} ${action === 'add' ? 'added' : 'removed'}${r.not_found.length ? `; not on the roster: ${r.not_found.slice(0, 10).join(', ')}${r.not_found.length > 10 ? '…' : ''}` : ''}.`);
      setRolls('');
      onDone();
    } catch (e: any) {
      setMsg(e?.message || 'That did not work');
    }
  };
  return (
    <div style={{ marginTop: 8 }}>
      <label className="sr-only" htmlFor={`m-${id}`}>Roll numbers</label>
      <textarea id={`m-${id}`} className={s.textarea} rows={2} placeholder="Paste roll numbers (spaces, commas or new lines)" value={rolls} onChange={(e) => setRolls(e.target.value)} style={{ width: '100%' }} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
        <label className={s.note} htmlFor={`d-${id}`}>Joined / left on</label>
        <input id={`d-${id}`} type="date" className={s.input} value={date} onChange={(e) => setDate(e.target.value)} />
        <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnTeal}`} disabled={!rolls.trim()} onClick={() => go('add')}>
          <UserPlus size={13} /> Add
        </button>
        <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} disabled={!rolls.trim()} onClick={() => go('remove')}>
          <UserMinus size={13} /> Remove
        </button>
      </div>
      {msg && <p className={s.note} role="status" style={{ marginTop: 6 }}>{msg}</p>}
    </div>
  );
};

const Body: React.FC = () => {
  const [data, setData] = useState<Training | null>(null);
  const [roi, setRoi] = useState<Roi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [vName, setVName] = useState('');
  const [vFee, setVFee] = useState('');
  const [pName, setPName] = useState('');
  const [pVendor, setPVendor] = useState('');
  const [pSeason, setPSeason] = useState('');

  const load = useCallback(() => {
    getTraining()
      .then((d) => {
        setData(d);
        if (d.can_see_roi) getRoi().then(setRoi).catch(() => setRoi(null));
      })
      .catch((e) => setError(e?.message || 'Could not load'));
  }, []);
  useEffect(load, [load]);

  if (error && !data) return <div className={s.page}><div className={s.err}>{error}</div></div>;
  if (!data) return <div className={s.page}><div className={s.skel} style={{ height: 300 }} /></div>;
  const vendorName = (id: string | null) => data.vendors.find((v) => v.vendor_id === id)?.name || 'In-house';

  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <div>
          <h1>Training &amp; vendors</h1>
          <p>Who is in each training programme, and whether it moved test scores and placements.</p>
        </div>
      </div>
      {error && <div className={s.err} style={{ marginBottom: 12 }}>{error}</div>}

      <div className={`${s.grid} ${s.g2}`}>
        {data.can_manage_vendors && (
          <div className={s.card}>
            <div className={s.cardHead}>
              <h3>Add a vendor</h3>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className={s.input} aria-label="Vendor name" placeholder="Vendor name" value={vName} onChange={(e) => setVName(e.target.value)} style={{ flex: '2 1 160px' }} />
              <input className={s.input} aria-label="Fee in rupees" placeholder="Fee (₹)" inputMode="numeric" value={vFee} onChange={(e) => setVFee(e.target.value.replace(/[^\d]/g, ''))} style={{ flex: '1 1 100px' }} />
              <button
                type="button"
                className={`${s.btn} ${s.btnTeal}`}
                disabled={vName.trim().length < 2}
                onClick={() =>
                  createVendor({ name: vName, fee: vFee ? Number(vFee) : null })
                    .then(() => { setVName(''); setVFee(''); load(); })
                    .catch((e) => setError(e?.message))
                }
              >
                <Plus size={15} /> Add
              </button>
            </div>
          </div>
        )}
        {data.can_edit && (
          <div className={s.card}>
            <div className={s.cardHead}>
              <h3>Add a programme</h3>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className={s.input} aria-label="Programme name" placeholder="e.g. Super 150 coding batch" value={pName} onChange={(e) => setPName(e.target.value)} style={{ flex: '2 1 180px' }} />
              <select className={s.select} aria-label="Vendor" value={pVendor} onChange={(e) => setPVendor(e.target.value)}>
                <option value="">In-house</option>
                {data.vendors.map((v) => (
                  <option key={v.vendor_id} value={v.vendor_id}>
                    {v.name}
                  </option>
                ))}
              </select>
              <input className={s.input} aria-label="Season" placeholder="Season 2026-27" value={pSeason} onChange={(e) => setPSeason(e.target.value)} style={{ width: 130 }} />
              <button
                type="button"
                className={`${s.btn} ${s.btnTeal}`}
                disabled={pName.trim().length < 2}
                onClick={() =>
                  createProgramme({ name: pName, vendor_id: pVendor || null, season_id: /^\d{4}-\d{2}$/.test(pSeason) ? pSeason : null })
                    .then(() => { setPName(''); load(); })
                    .catch((e) => setError(e?.message))
                }
              >
                <Plus size={15} /> Add
              </button>
            </div>
          </div>
        )}
      </div>

      <div className={s.card} style={{ marginTop: 14 }}>
        <div className={s.cardHead}>
          <h3>Programmes</h3>
        </div>
        {data.programmes.length === 0 ? (
          <div className={s.empty}>
            <b>No programmes yet</b>Add one, then paste the roll numbers of the students in it.
          </div>
        ) : (
          data.programmes.map((p) => (
            <div key={p.programme_id} style={{ borderTop: '1px solid var(--pc-line, #e6e8ec)', padding: '10px 0' }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <b style={{ color: 'var(--pc-ink)' }}>{p.name}</b>
                <span className={s.note}>
                  {vendorName(p.vendor_id)}
                  {p.season_id ? ` · ${p.season_id}` : ''} · <span className="num">{p.members}</span> members
                </span>
                {data.can_edit && (
                  <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} style={{ marginLeft: 'auto' }} onClick={() => setOpen(open === p.programme_id ? null : p.programme_id)}>
                    {open === p.programme_id ? 'Done' : 'Members'}
                  </button>
                )}
              </div>
              {open === p.programme_id && <Members id={p.programme_id} onDone={load} />}
            </div>
          ))
        )}
      </div>

      {roi && (
        <>
          <div className={s.card} style={{ marginTop: 14 }}>
            <div className={s.cardHead}>
              <h3>What each vendor cost</h3>
            </div>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>Vendor</th>
                    <th className={s.n}>Fee</th>
                    <th className={s.n}>Members</th>
                    <th className={s.n}>Placed</th>
                    <th className={s.n}>Per member</th>
                    <th className={s.n}>Per placed</th>
                    <th className={s.n}>Above expected</th>
                  </tr>
                </thead>
                <tbody>
                  {roi.vendors.map((v) => (
                    <tr key={v.vendor_id}>
                      <td>{v.name}</td>
                      <td className={s.n}>{rupees(v.fee)}</td>
                      <td className={s.n}>{v.members}</td>
                      <td className={s.n}>{v.placed}</td>
                      <td className={s.n}>{rupees(v.per_member)}</td>
                      <td className={s.n}>{rupees(v.per_placed)}</td>
                      <td className={s.n}>
                        {v.extra_placed > 0 ? `+${v.extra_placed}` : v.extra_placed}
                        {v.per_extra != null && <span className={s.sub}>{rupees(v.per_extra)} each</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={s.note} style={{ fontSize: 12, margin: '8px 0 0' }}>
              &quot;Above expected&quot;: members placed minus what students of the same CGPA band outside the programme would predict. A link, not proof: motivation and selection also play a part.
            </p>
          </div>

          <div className={`${s.grid} ${s.g2}`} style={{ marginTop: 14 }}>
            {roi.programmes.map((p) => (
              <div key={p.programme_id} className={s.card}>
                <div className={s.cardHead}>
                  <h3>{p.name}</h3>
                  <span className={s.note}>{p.vendor || 'In-house'}</span>
                </div>
                <p className={s.label}>Test scores before and after joining</p>
                {p.skill.change != null ? (
                  <p style={{ margin: '4px 0 12px', fontSize: 15 }}>
                    <b className="num">{p.skill.before}%</b> → <b className="num">{p.skill.after}%</b>{' '}
                    <span className={p.skill.change >= 0 ? s.pOk : s.pBad} style={{ marginLeft: 6 }}>
                      {p.skill.change >= 0 ? '+' : ''}
                      {p.skill.change} points
                    </span>
                    <span className={s.note}> · {p.skill.students} students with tests on both sides</span>
                  </p>
                ) : (
                  <p className={s.note} style={{ margin: '4px 0 12px' }}>Needs {roi.min_group} members with tests both before and after joining ({p.skill.students} so far).</p>
                )}
                {p.placement ? (
                  <>
                    <p className={s.label}>Placement · {p.placement.season}</p>
                    <div className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                      <span>Members placed</span>
                      <b className="num">
                        {p.placement.members_placed} of {p.placement.members} · {pc(p.placement.members_rate)}
                      </b>
                    </div>
                    <div className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                      <span>Expected from CGPA alone</span>
                      <b className="num">{pc(p.placement.expected_rate)}</b>
                    </div>
                    <div className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                      <span>Everyone else</span>
                      <b className="num">{pc(p.placement.others_rate)}</b>
                    </div>
                    <div className={s.tableWrap} style={{ marginTop: 8 }}>
                      <table className={s.table}>
                        <thead>
                          <tr>
                            <th>CGPA</th>
                            <th className={s.n}>Members</th>
                            <th className={s.n}>Others</th>
                          </tr>
                        </thead>
                        <tbody>
                          {p.placement.bands.map((b) => (
                            <tr key={b.band}>
                              <td>{b.band}</td>
                              <td className={s.n}>
                                {pc(b.members_rate)} <span className={s.sub}>of {b.members}</span>
                              </td>
                              <td className={s.n}>
                                {pc(b.others_rate)} <span className={s.sub}>of {b.others}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className={s.note}>No season to compare yet.</p>
                )}
              </div>
            ))}
          </div>
          <p className={s.note} style={{ marginTop: 10, fontSize: 12 }}>Rates for groups under {roi.min_group} students are not shown.</p>
        </>
      )}
    </div>
  );
};

const TrainingPage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Training & vendors">
      <Head>
        <title>Training &amp; vendors · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default TrainingPage;
