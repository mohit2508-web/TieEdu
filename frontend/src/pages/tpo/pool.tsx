import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { ArrowRight, Check, Plus, X } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { usePlacement } from '@/context/PlacementContext';
import s from '@/components/pc/pc.module.css';
import { createPool, listCompanies, listPools, poolInvites, respondPool, setPoolRecruiter, type CompanyCard, type PoolInvite, type PoolRow } from '@/lib/placementCloudApi';

/**
 * TiEEdu pool drives (P6c). One company, several colleges. A college joins
 * (a normal drive is created with its own cut-offs and policy) or declines.
 * TiEEdu's platform admin creates pools and sees totals per college only.
 */

const fmt = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
const PILL: Record<string, string> = { invited: 'pAmb', joined: 'pOk', declined: 'pBad' };

const Invites: React.FC = () => {
  const router = useRouter();
  const [data, setData] = useState<{ can_respond: boolean; invites: PoolInvite[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    poolInvites().then(setData).catch((e) => setError(e?.message || 'Could not load'));
  }, []);
  useEffect(load, [load]);
  if (error) return <div className={s.err}>{error}</div>;
  if (!data) return <div className={s.skel} style={{ height: 120 }} />;
  return (
    <div className={s.card}>
      <div className={s.cardHead}>
        <h3>Invitations for your college</h3>
      </div>
      {data.invites.length === 0 ? (
        <div className={s.empty}>
          <b>No pool drives yet</b>When TiEEdu brings a company to several colleges at once, the invitation appears here.
        </div>
      ) : (
        data.invites.map((p) => (
          <div key={p.id} style={{ borderTop: '1px solid var(--pc-line, #e6e8ec)', padding: '12px 0' }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <b style={{ color: 'var(--pc-ink)' }}>{p.title}</b>
              <span className={`${s.pill} ${s[PILL[p.status] as keyof typeof s]}`}>{p.status}</span>
            </div>
            <p className={s.note} style={{ margin: '4px 0' }}>
              {p.company} · {p.programme} · drive {fmt(p.drive_date)}
              {p.register_by ? ` · register by ${fmt(p.register_by)}` : ''} · {p.joined_colleges} college{p.joined_colleges === 1 ? '' : 's'} joined
            </p>
            {p.notes && <p style={{ margin: '4px 0', fontSize: 14 }}>{p.notes}</p>}
            {p.status === 'invited' && data.can_respond && p.pool_status === 'open' && (
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className={`${s.btn} ${s.btnTeal} ${s.btnSm}`}
                  onClick={() =>
                    respondPool(p.id, true)
                      .then((r) => {
                        if (r.drive_id) void router.push(`/tpo/drive-room/${r.drive_id}`);
                        else load();
                      })
                      .catch((e) => setError(e?.message))
                  }
                >
                  <Check size={13} /> Join: create our drive
                </button>
                <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={() => respondPool(p.id, false).then(load).catch((e) => setError(e?.message))}>
                  <X size={13} /> Decline
                </button>
              </div>
            )}
            {p.status === 'joined' && p.drive_id && (
              <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} style={{ marginTop: 6 }} onClick={() => router.push(`/tpo/drive-room/${p.drive_id}`)}>
                Open our drive <ArrowRight size={13} />
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
};

const Admin: React.FC = () => {
  const [data, setData] = useState<{ pools: PoolRow[]; colleges: { college_id: string; name: string }[]; recruiters: { id: string; company: string }[] } | null>(null);
  const [companies, setCompanies] = useState<CompanyCard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ title: '', dna_id: '', drive_date: '', register_by: '', notes: '', recruiter_id: '' });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const load = useCallback(() => {
    listPools().then(setData).catch((e) => setError(e?.message || 'Could not load'));
  }, []);
  useEffect(() => {
    load();
    listCompanies().then((c) => setCompanies(c.companies)).catch(() => undefined);
  }, [load]);
  if (!data) return error ? <div className={s.err}>{error}</div> : <div className={s.skel} style={{ height: 200 }} />;

  return (
    <>
      <div className={s.card} style={{ marginTop: 14 }}>
        <div className={s.cardHead}>
          <h3>New pool drive · TiEEdu</h3>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            createPool({ ...form, register_by: form.register_by || undefined, recruiter_id: form.recruiter_id || undefined, college_ids: [...picked] })
              .then(() => {
                setForm({ title: '', dna_id: '', drive_date: '', register_by: '', notes: '', recruiter_id: '' });
                setPicked(new Set());
                load();
              })
              .catch((er) => setError(er?.message));
          }}
        >
          <div className={`${s.grid} ${s.g2}`}>
            <div>
              <label className={s.label} htmlFor="pl-title">Title</label>
              <input id="pl-title" className={s.input} style={{ width: '100%' }} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="TCS NQT pool, Mathura region" />
            </div>
            <div>
              <label className={s.label} htmlFor="pl-dna">Company programme</label>
              <select id="pl-dna" className={s.select} style={{ width: '100%' }} value={form.dna_id} onChange={(e) => setForm({ ...form, dna_id: e.target.value })}>
                <option value="">Choose…</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company} · {c.programme}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={s.label} htmlFor="pl-date">Drive date</label>
              <input id="pl-date" type="date" className={s.input} style={{ width: '100%' }} value={form.drive_date} onChange={(e) => setForm({ ...form, drive_date: e.target.value })} />
            </div>
            <div>
              <label className={s.label} htmlFor="pl-reg">Register by (optional)</label>
              <input id="pl-reg" type="date" className={s.input} style={{ width: '100%' }} value={form.register_by} onChange={(e) => setForm({ ...form, register_by: e.target.value })} />
            </div>
            <div>
              <label className={s.label} htmlFor="pl-rec">Verified recruiter (optional)</label>
              <select id="pl-rec" className={s.select} style={{ width: '100%' }} value={form.recruiter_id} onChange={(e) => setForm({ ...form, recruiter_id: e.target.value })}>
                <option value="">Add later</option>
                {data.recruiters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.company}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={s.label} htmlFor="pl-notes">Note for the colleges</label>
              <input id="pl-notes" className={s.input} style={{ width: '100%' }} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Online test on TiEEdu Exam, interviews at the host campus" />
            </div>
          </div>
          <p className={s.label} style={{ marginTop: 12 }}>Invite colleges ({picked.size})</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px' }}>
            {data.colleges.map((c) => (
              <label key={c.college_id} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={picked.has(c.college_id)}
                  onChange={() => {
                    const n = new Set(picked);
                    if (n.has(c.college_id)) n.delete(c.college_id);
                    else n.add(c.college_id);
                    setPicked(n);
                  }}
                />
                {c.name}
              </label>
            ))}
          </div>
          {error && <div className={s.err} style={{ marginTop: 10 }}>{error}</div>}
          <button type="submit" className={`${s.btn} ${s.btnTeal}`} style={{ marginTop: 12 }} disabled={!form.title || !form.dna_id || !form.drive_date || picked.size < 2}>
            <Plus size={15} /> Send invitations
          </button>
        </form>
      </div>

      {data.pools.map((p) => (
        <div key={p.id} className={s.card} style={{ marginTop: 14 }}>
          <div className={s.cardHead} style={{ flexWrap: 'wrap', gap: 8 }}>
            <h3>{p.title}</h3>
            <span className={s.note}>
              {p.company} · {fmt(p.drive_date)} · recruiter: {p.recruiter?.company || 'none yet'}
            </span>
          </div>
          {!p.recruiter && data.recruiters.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <select className={s.select} aria-label={`Recruiter for ${p.title}`} defaultValue="" onChange={(e) => e.target.value && setPoolRecruiter(p.id, e.target.value).then(load).catch((er) => setError(er?.message))}>
                <option value="">Attach a verified recruiter…</option>
                {data.recruiters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.company}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>College</th>
                  <th>Status</th>
                  <th className={s.n}>Eligible</th>
                  <th className={s.n}>Registered</th>
                  <th className={s.n}>Shared</th>
                  <th className={s.n}>Selected</th>
                </tr>
              </thead>
              <tbody>
                {p.colleges.map((c) => (
                  <tr key={c.college_id}>
                    <td>{c.college}</td>
                    <td>
                      <span className={`${s.pill} ${s[PILL[c.status] as keyof typeof s]}`}>{c.status}</span>
                    </td>
                    <td className={s.n}>{c.status === 'joined' ? c.eligible : '–'}</td>
                    <td className={s.n}>{c.status === 'joined' ? c.registered : '–'}</td>
                    <td className={s.n}>{c.status === 'joined' ? c.shared : '–'}</td>
                    <td className={s.n}>{c.status === 'joined' ? c.selected : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={s.note} style={{ fontSize: 12, margin: '8px 0 0' }}>Totals only. Each college keeps its own students, cut-offs and policy.</p>
        </div>
      ))}
    </>
  );
};

const Body: React.FC = () => {
  const { hasPermission } = usePlacement();
  const isPlatform = hasPermission('*');
  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <div>
          <h1>Pool drives</h1>
          <p>TiEEdu brings one company to several colleges at once. Join to create your own drive for it, with your cut-offs, policy and students.</p>
        </div>
      </div>
      <Invites />
      {isPlatform && <Admin />}
    </div>
  );
};

const PoolPage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Pool drives">
      <Head>
        <title>Pool drives · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default PoolPage;
