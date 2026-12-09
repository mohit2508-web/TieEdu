import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Plus, X, Save } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { usePlacement } from '@/context/PlacementContext';
import s from '@/components/pc/pc.module.css';
import { createDrive, decideExport, listCompanies, listDrives, pendingExports, savePolicy, type CompanyCard, type DriveListItem, type Policy } from '@/lib/placementCloudApi';

type Pending = Awaited<ReturnType<typeof pendingExports>>['exports'];

/** For the TPO Head: files the team has asked for, waiting for a yes or no. */
const Approvals: React.FC = () => {
  const [list, setList] = useState<Pending>([]);
  const load = useCallback(() => {
    pendingExports()
      .then((r) => setList(r.exports))
      .catch(() => setList([]));
  }, []);
  useEffect(load, [load]);
  if (!list.length) return null;
  const decide = async (id: string, ok: boolean) => {
    await decideExport(id, ok).catch(() => undefined);
    load();
  };
  return (
    <div className={s.card} style={{ marginBottom: 14, borderColor: 'var(--pc-amb)' }}>
      <div className={s.cardHead}>
        <h3>Files waiting for your approval</h3>
        <small>the person who asked downloads within 10 minutes of your yes</small>
      </div>
      {list.map((x) => (
        <div key={x.id} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
          <span>
            <span style={{ color: 'var(--pc-ink)' }}>
              {x.requested_by_name}: &ldquo;{x.purpose}&rdquo;
            </span>
            <span className={s.sub}>
              {x.company} · {x.role} · {x.audience} students · columns: {x.columns.join(', ')}
            </span>
          </span>
          <span style={{ display: 'flex', gap: 6 }}>
            <button type="button" className={`${s.btn} ${s.btnTeal} ${s.btnSm}`} onClick={() => decide(x.id, true)}>
              Approve
            </button>
            <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={() => decide(x.id, false)}>
              Reject
            </button>
          </span>
        </div>
      ))}
    </div>
  );
};

/**
 * Drive Room (TPO_PLACEMENT_CLOUD_PLAN.md M5): every campus drive of the
 * season, a form to start one from the company library, and the college's
 * placement policy that decides who may sit each drive.
 */

const STATUS: Record<string, string> = { open: 'Open', closed: 'Closed', done: 'Done', cancelled: 'Cancelled' };
const todayIso = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const daysTo = (d: string | null) => (d ? Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(todayIso() + 'T00:00:00Z')) / 86_400_000) : null);
const fmt = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');

const NewDrive: React.FC<{ onDone: (id: string) => void; onClose: () => void }> = ({ onDone, onClose }) => {
  const [lib, setLib] = useState<CompanyCard[]>([]);
  const [f, setF] = useState<Record<string, string>>({ dna_id: '', company: '', role: '', drive_date: '', register_by: '', ctc_lpa: '', sprint_days: '14', min_cgpa: '', rounds: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    listCompanies()
      .then((r) => setLib(r.companies.sort((a, b) => Number(b.visits) - Number(a.visits) || a.company.localeCompare(b.company))))
      .catch(() => undefined);
  }, []);
  const picked = lib.find((c) => c.id === f.dna_id);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const body: Record<string, unknown> = { ...f, rounds: f.rounds.trim() ? f.rounds.split(',').map((x) => x.trim()) : undefined };
      if (!f.dna_id) delete body.dna_id;
      const r = await createDrive(body);
      onDone(r.id);
    } catch (e2: any) {
      setErr(e2?.message || 'Could not create the drive');
    } finally {
      setBusy(false);
    }
  };
  const field = (k: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={s.label} htmlFor={`nd-${k}`}>
        {label}
      </label>
      <input id={`nd-${k}`} className={s.input} style={{ width: '100%' }} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} />
    </div>
  );
  return (
    <form className={s.card} onSubmit={submit} style={{ display: 'grid', gap: 12, marginBottom: 14 }}>
      <div className={s.cardHead} style={{ marginBottom: 0 }}>
        <h3>New drive</h3>
        <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={onClose} aria-label="Close">
          <X size={15} />
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <div>
          <label className={s.label} htmlFor="nd-dna">
            Company from the library
          </label>
          <select id="nd-dna" className={s.select} style={{ width: '100%' }} value={f.dna_id} onChange={(e) => setF({ ...f, dna_id: e.target.value })}>
            <option value="">Another company (type below)</option>
            {lib.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company} · {c.programme}
                {c.visits ? ' (visits us)' : ''}
              </option>
            ))}
          </select>
        </div>
        {!f.dna_id && field('company', 'Company', { required: true, maxLength: 120 })}
        {field('role', f.dna_id ? `Role (default: ${picked?.programme || ''})` : 'Role', { maxLength: 120, required: !f.dna_id })}
        {field('drive_date', 'Drive date', { type: 'date', required: true })}
        {field('register_by', 'Students register by', { type: 'date' })}
        {field('ctc_lpa', f.dna_id && picked?.ctc ? `CTC LPA (default ${picked.ctc[0]})` : 'CTC LPA', { type: 'number', step: '0.1', min: 0, max: 100 })}
        {field('sprint_days', 'Sprint days before the drive', { type: 'number', min: 0, max: 60 })}
        {field('min_cgpa', 'CGPA cut-off for this drive (optional)', { type: 'number', step: '0.1', min: 0, max: 10 })}
      </div>
      {field('rounds', f.dna_id ? 'Rounds (comma separated; blank = from the company profile)' : 'Rounds (comma separated)', { placeholder: 'Online test, Technical interview, HR interview' })}
      {err && <div className={s.err}>{err}</div>}
      <div>
        <button type="submit" className={`${s.btn} ${s.btnTeal}`} disabled={busy}>
          {busy ? 'Finding eligible students…' : 'Create drive and find eligible students'}
        </button>
      </div>
    </form>
  );
};

const PolicyCard: React.FC<{ policy: Policy; canEdit: boolean; onSaved: () => void }> = ({ policy, canEdit, onSaved }) => {
  const [p, setP] = useState(policy);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setP(policy), [policy]);
  const save = async () => {
    setMsg(null);
    try {
      await savePolicy(p);
      setMsg('Saved. New drives use this policy.');
      onSaved();
    } catch (e: any) {
      setMsg(e?.message || 'Could not save');
    }
  };
  const row = (label: string, el: React.ReactNode) => (
    <div className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
      <span>{label}</span>
      {el}
    </div>
  );
  const num = (k: keyof Policy, step: string, min: number, max: number) =>
    canEdit ? (
      <input aria-label={k} className={s.input} style={{ width: 90 }} type="number" step={step} min={min} max={max} value={String(p[k])} onChange={(e) => setP({ ...p, [k]: Number(e.target.value) })} />
    ) : (
      <b className="num">{String(p[k])}</b>
    );
  return (
    <div className={s.card}>
      <div className={s.cardHead}>
        <h3>Placement policy</h3>
        <small>applied when a drive is created</small>
      </div>
      {row(
        'One offer per student',
        canEdit ? <input type="checkbox" aria-label="One offer per student" checked={p.one_offer} onChange={(e) => setP({ ...p, one_offer: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--pc-t)' }} /> : <b>{p.one_offer ? 'Yes' : 'No'}</b>
      )}
      {row('Dream offers allowed after placement', num('dream_upgrades', '1', 0, 5))}
      {row('Dream drive: at least × current offer', num('dream_factor', '0.1', 1, 5))}
      {row('…and at least (LPA)', num('dream_min_ctc', '0.5', 0, 100))}
      {row('Drives to sit out after a no-show', num('no_show_block', '1', 0, 10))}
      {canEdit && (
        <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} style={{ marginTop: 10 }} onClick={save}>
          <Save size={14} /> Save policy
        </button>
      )}
      {msg && <p className={s.note} style={{ margin: '8px 0 0' }}>{msg}</p>}
    </div>
  );
};

const Body: React.FC = () => {
  const router = useRouter();
  const { hasPermission } = usePlacement();
  const [data, setData] = useState<{ policy: Policy; drives: DriveListItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const load = useCallback(() => {
    listDrives()
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not load drives'));
  }, []);
  useEffect(load, [load]);
  const canWrite = hasPermission('placement.drives.write');

  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <div>
          <h1>Drive Room</h1>
          <p>Every campus drive: who is eligible, who registered, who cleared each round, and the offers.</p>
        </div>
        {canWrite && !adding && (
          <button type="button" className={`${s.btn} ${s.btnTeal}`} onClick={() => setAdding(true)}>
            <Plus size={16} /> New drive
          </button>
        )}
      </div>
      {hasPermission('placement.nudges.approve') && <Approvals />}
      {adding && <NewDrive onClose={() => setAdding(false)} onDone={(id) => router.push(`/tpo/drive-room/${encodeURIComponent(id)}`)} />}
      {error && <div className={s.err}>{error}</div>}
      {data && (
        <div className={`${s.grid} ${s.g21}`}>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Drive</th>
                  <th>Date</th>
                  <th className={s.n}>Eligible</th>
                  <th className={`${s.n} ${s.hideSm}`}>Ready · Almost</th>
                  <th className={s.n}>Registered</th>
                  <th className={s.n}>Selected</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.drives.map((d) => {
                  const left = daysTo(d.drive_date);
                  return (
                    <tr key={d.id} className={s.rowBtn} tabIndex={0} onClick={() => router.push(`/tpo/drive-room/${encodeURIComponent(d.id)}`)} onKeyDown={(e) => e.key === 'Enter' && router.push(`/tpo/drive-room/${encodeURIComponent(d.id)}`)}>
                      <td>
                        <span className={s.name}>{d.company}</span>
                        <span className={s.sub}>
                          {d.role}
                          {d.ctc_lpa ? ` · ${d.ctc_lpa} LPA` : ''}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {fmt(d.drive_date)}
                        {left !== null && d.status === 'open' && <span className={s.sub}>{left > 0 ? `in ${left} day${left === 1 ? '' : 's'}` : left === 0 ? 'today' : `${-left} days ago`}</span>}
                      </td>
                      <td className={s.n}>
                        {d.counts.eligible}
                        {d.counts.blocked > 0 && <span className={s.sub}>{d.counts.blocked} by policy</span>}
                      </td>
                      <td className={`${s.n} ${s.hideSm}`}>
                        <b style={{ color: 'var(--pc-ok)', fontWeight: 600 }}>{d.counts.ready}</b> · <b style={{ color: 'var(--pc-amb)', fontWeight: 600 }}>{d.counts.almost}</b>
                      </td>
                      <td className={s.n}>{d.counts.registered}</td>
                      <td className={s.n}>{d.counts.selected}</td>
                      <td>
                        <span className={`${s.pill} ${d.status === 'open' ? s.pOk : ''}`}>{STATUS[d.status]}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {data.drives.length === 0 && (
              <div className={s.empty}>
                <b>No drives yet</b>
                {canWrite ? 'Start one with New drive. Eligible students are found for you.' : 'Drives appear here when the placement cell adds them.'}
              </div>
            )}
          </div>
          <PolicyCard policy={data.policy} canEdit={hasPermission('placement.settings.write')} onSaved={load} />
        </div>
      )}
    </div>
  );
};

const DriveRoomPage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Drive Room">
      <Head>
        <title>Drive Room · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default DriveRoomPage;
