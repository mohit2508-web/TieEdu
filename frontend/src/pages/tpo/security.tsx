import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { ShieldCheck, ShieldAlert } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { securityOverview, twofaStatus, type SecurityOverview, type TwofaStatus } from '@/lib/placementCloudApi';

/**
 * Security for the TPO Head (TPO_PLACEMENT_CLOUD_PLAN.md §9): which walls are
 * up, who opened how many student records in the last 7 days, and every
 * insider alarm. Honest: a wall that is off says so, with the reason.
 */
const Wall: React.FC<{ on: boolean; title: string; text: string }> = ({ on, title, text }) => (
  <div className={s.card} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
    {on ? <ShieldCheck size={22} style={{ color: 'var(--pc-ok)', flex: 'none' }} /> : <ShieldAlert size={22} style={{ color: 'var(--pc-org)', flex: 'none' }} />}
    <div>
      <h3 style={{ fontSize: 15, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {title} <span className={`${s.pill} ${on ? s.pOk : s.pOrg}`}>{on ? 'On' : 'Off'}</span>
      </h3>
      <p className={s.note} style={{ margin: '4px 0 0' }}>{text}</p>
    </div>
  </div>
);

const Body: React.FC = () => {
  const [data, setData] = useState<SecurityOverview | null>(null);
  const [tf, setTf] = useState<TwofaStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    securityOverview().then(setData).catch((e) => setError(e?.message || 'Could not load'));
    twofaStatus().then(setTf).catch(() => undefined);
  }, []);

  return (
    <TpoShell title="Security">
      <Head>
        <title>Security · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={s.page}>
        <div className={s.pageHead}>
          <div>
            <h1>Security</h1>
            <p>How your students&apos; data is protected, and who has been opening records.</p>
          </div>
        </div>
        {error && <div className={s.err} role="alert">{error}</div>}
        {data && (
          <>
            <div className={`${s.grid} ${s.g2}`} style={{ marginBottom: 14 }}>
              <Wall on={data.walls.tenant_from_login} title="College comes from your login" text="No address or link can show another college's data." />
              <Wall
                on={data.walls.row_level_security}
                title="Database second wall"
                text={data.walls.row_level_security ? 'The database itself refuses rows of other colleges.' : data.walls.row_level_security_note || 'Not active on this server yet.'}
              />
              <Wall
                on={data.walls.contact_encryption}
                title="Phone numbers encrypted"
                text={data.walls.contact_encryption ? 'Stored encrypted; shown masked; every reveal is logged.' : 'Encryption key not set on this server yet. Numbers are still masked and reveals logged.'}
              />
              <Wall
                on={Boolean(tf?.enrolled)}
                title="Your two-step sign-in"
                text={tf?.enrolled ? `On. ${tf.recovery_left} recovery code${tf.recovery_left === 1 ? '' : 's'} left.` : 'Not set up for your account.'}
              />
            </div>

            <div className={`${s.grid} ${s.g2}`}>
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th>Who · last 7 days</th>
                      <th className={s.n}>Profiles</th>
                      <th className={s.n}>Reveals</th>
                      <th className={`${s.n} ${s.hideSm}`}>Last</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.viewers.map((v) => (
                      <tr key={v.user_id}>
                        <td>
                          <span className={s.name}>{v.name}</span>
                          <span className={s.sub}>{v.role.replace(/_/g, ' ')}</span>
                        </td>
                        <td className={s.n}>{v.profiles}</td>
                        <td className={s.n}>{v.reveals}</td>
                        <td className={`${s.n} ${s.hideSm}`}>{new Date(v.last_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.viewers.length === 0 && <div className={s.empty}>No student records opened in the last 7 days.</div>}
              </div>

              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>Alarms</h3>
                  <small>
                    alarm at {data.thresholds.alarm_per_hour}/hour · paused at {data.thresholds.pause_per_hour}/hour
                  </small>
                </div>
                {data.alarms.length ? (
                  data.alarms.map((a, i) => (
                    <div key={i} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                      <span>
                        <b style={{ fontWeight: 500, color: 'var(--pc-ink)' }}>{a.name}</b>
                        <span className={s.sub}>{a.reason}</span>
                      </span>
                      <span className={s.note}>{new Date(a.changed_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  ))
                ) : (
                  <p className={s.note} style={{ margin: 0 }}>No alarms. An alarm is raised when one account opens an unusual number of records in an hour.</p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </TpoShell>
  );
};

const SecurityPage: React.FC = () => (
  <RequirePlacement>
    <Body />
  </RequirePlacement>
);

export default SecurityPage;
