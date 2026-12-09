import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { Check, X, Globe } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { usePlacement } from '@/context/PlacementContext';
import s from '@/components/pc/pc.module.css';
import { decideNetwork, getNetworkQueue, getVault, moderateDebrief, type VaultRound, type VaultView } from '@/lib/placementCloudApi';

/**
 * Interview Vault (TPO_PLACEMENT_CLOUD_PLAN.md M6): what students were asked,
 * shared after their drives. The college approves each one for the campus
 * wall; with the student's consent it can be nominated for anonymous sharing
 * with every TiEEdu campus, which TiEEdu approves.
 */

const OUTCOME: Record<string, string> = { selected: 'Selected', rejected: 'Not selected', in_process: 'Result awaited', not_said: '' };

const Rounds: React.FC<{ rounds: VaultRound[] }> = ({ rounds }) => (
  <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
    {rounds.map((r, i) => (
      <div key={i}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>
          {r.name}
          {r.difficulty ? <span className={s.note} style={{ fontWeight: 400 }}> · difficulty {r.difficulty}/5</span> : null}
        </div>
        <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 14 }}>
          {r.questions.map((q, j) => (
            <li key={j}>{q}</li>
          ))}
        </ul>
      </div>
    ))}
  </div>
);

const Body: React.FC = () => {
  const { hasPermission } = usePlacement();
  const platform = hasPermission('*');
  const [v, setV] = useState<VaultView | null>(null);
  const [net, setNet] = useState<Awaited<ReturnType<typeof getNetworkQueue>>['queue']>([]);
  const [company, setCompany] = useState<string>('');
  const [nominate, setNominate] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    getVault()
      .then(setV)
      .catch((e) => setError(e?.message || 'Could not load'));
    if (platform) getNetworkQueue().then((r) => setNet(r.queue)).catch(() => setNet([]));
  }, [platform]);
  useEffect(load, [load]);

  const act = async (id: string, action: 'approve' | 'reject') => {
    await moderateDebrief(id, action, nominate[id] !== false).catch(() => undefined);
    load();
  };

  if (error) return <div className={s.page}><div className={s.err}>{error}</div></div>;
  if (!v) return <div className={s.page}><div className={s.skel} style={{ height: 240 }} /></div>;
  const wall = v.wall.filter((w) => !company || w.company === company);

  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <div>
          <h1>Interview Vault</h1>
          <p>What seniors were asked, shared after their drives. Juniors see the approved ones; contact details are removed automatically.</p>
        </div>
      </div>

      {platform && net.length > 0 && (
        <div className={s.card} style={{ marginBottom: 14, borderColor: 'var(--pc-t)' }}>
          <div className={s.cardHead}>
            <h3>
              <Globe size={15} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              TiEEdu network approvals
            </h3>
            <small>anonymous: no name, roll number or college</small>
          </div>
          {net.map((x) => (
            <div key={x.id} style={{ borderTop: '1px solid var(--pc-line)', padding: '10px 0' }}>
              <b style={{ fontWeight: 600 }}>
                {x.company} · {x.role}
              </b>
              <Rounds rounds={x.rounds} />
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" className={`${s.btn} ${s.btnTeal} ${s.btnSm}`} onClick={async () => { await decideNetwork(x.id, true).catch(() => undefined); load(); }}>
                  <Check size={14} /> Share with all campuses
                </button>
                <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={async () => { await decideNetwork(x.id, false).catch(() => undefined); load(); }}>
                  <X size={14} /> Keep on its campus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {v.can_moderate && v.pending.length > 0 && (
        <div className={s.card} style={{ marginBottom: 14, borderColor: 'var(--pc-amb)' }}>
          <div className={s.cardHead}>
            <h3>Waiting for review · {v.pending.length}</h3>
            <small>approve to put it on the campus wall</small>
          </div>
          {v.pending.map((p) => (
            <div key={p.id} style={{ borderTop: '1px solid var(--pc-line)', padding: '12px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <b style={{ fontWeight: 600 }}>
                  {p.company}
                  {p.role ? ` · ${p.role}` : ''}
                </b>
                <span className={s.note} style={{ fontSize: 13 }}>
                  {p.name} ({p.roll_no}) {OUTCOME[p.outcome] ? `· ${OUTCOME[p.outcome]}` : ''} · {p.share_name ? 'name may be shown' : 'wants to stay anonymous'}
                </span>
              </div>
              <Rounds rounds={p.rounds} />
              {p.tips && <p className={s.note} style={{ margin: '8px 0 0', fontSize: 14 }}>Tip: {p.tips}</p>}
              <div style={{ display: 'flex', gap: 10, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" className={`${s.btn} ${s.btnTeal} ${s.btnSm}`} onClick={() => act(p.id, 'approve')}>
                  <Check size={14} /> Approve
                </button>
                <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={() => act(p.id, 'reject')}>
                  <X size={14} /> Reject
                </button>
                {p.network_ok ? (
                  <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                    <input type="checkbox" checked={nominate[p.id] !== false} onChange={(e) => setNominate({ ...nominate, [p.id]: e.target.checked })} style={{ width: 16, height: 16, accentColor: 'var(--pc-t)' }} />
                    Also offer the questions (anonymous) to other TiEEdu campuses
                  </label>
                ) : (
                  <span className={s.note} style={{ fontSize: 13 }}>Student asked to keep it on this campus</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className={s.card}>
        <div className={s.cardHead}>
          <h3>Campus wall</h3>
          <small>{v.wall.length} shared</small>
        </div>
        {v.companies.length > 1 && (
          <div className={s.chips} role="group" aria-label="Company" style={{ marginBottom: 10 }}>
            <button type="button" className={s.chip} aria-pressed={!company} onClick={() => setCompany('')}>
              All
            </button>
            {v.companies.map((c) => (
              <button key={c.company} type="button" className={s.chip} aria-pressed={company === c.company} onClick={() => setCompany(c.company)}>
                {c.company}
                <small className="num">{c.debriefs}</small>
              </button>
            ))}
          </div>
        )}
        {wall.map((w) => (
          <div key={w.id} style={{ borderTop: '1px solid var(--pc-line)', padding: '12px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <b style={{ fontWeight: 600 }}>
                {w.company}
                {w.role ? ` · ${w.role}` : ''}
              </b>
              <span className={s.note} style={{ fontSize: 13 }}>
                {w.by} · {new Date(w.created_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                {OUTCOME[w.outcome] ? ` · ${OUTCOME[w.outcome]}` : ''}
                {w.network === 'approved' ? ' · shared with the network' : ''}
              </span>
            </div>
            <Rounds rounds={w.rounds} />
            {w.tips && <p className={s.note} style={{ margin: '8px 0 0', fontSize: 14 }}>Tip: {w.tips}</p>}
          </div>
        ))}
        {wall.length === 0 && <div className={s.empty}><b>Nothing shared yet</b>Students can share after a drive from their drives page.</div>}
      </div>
    </div>
  );
};

const VaultPage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Interview Vault">
      <Head>
        <title>Interview Vault · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default VaultPage;
