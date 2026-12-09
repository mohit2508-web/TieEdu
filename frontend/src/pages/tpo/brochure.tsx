import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { Pencil, Printer, Save, X } from 'lucide-react';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { getBrochure, saveBrochureProfile, type Brochure, type CollegeProfile } from '@/lib/placementCloudApi';

/**
 * Recruiter brochure (P6b): a printable invitation for companies, built from
 * the college's own records. Aggregates only (no student names), small groups
 * folded, last season counted from checked offers only. Print / Save as PDF.
 */

const Bar: React.FC<{ label: string; value: number; max: number; right: string }> = ({ label, value, max, right }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 30%) 1fr 84px', gap: 10, alignItems: 'center', margin: '6px 0', fontSize: 13.5 }}>
    <span style={{ color: 'var(--pc-ink)' }}>{label}</span>
    <span style={{ height: 9, background: 'var(--pc-line, #e6e8ec)', borderRadius: 6, overflow: 'hidden', printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
      <span style={{ display: 'block', height: '100%', width: `${max ? Math.max(2, (value / max) * 100) : 0}%`, background: 'var(--pc-t, #0f766e)' }} />
    </span>
    <span className="num" style={{ minWidth: 48, textAlign: 'right' }}>{right}</span>
  </div>
);

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section style={{ breakInside: 'avoid', marginTop: 26 }}>
    <h2 style={{ fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--pc-t, #0f766e)', margin: '0 0 10px', fontWeight: 600 }}>{title}</h2>
    {children}
  </section>
);

const FIELDS: [keyof CollegeProfile, string, number][] = [
  ['contact_name', 'Placement contact name', 80],
  ['contact_role', 'Their role (e.g. Head, Training & Placement)', 80],
  ['contact_email', 'Email', 120],
  ['contact_phone', 'Phone', 30],
  ['website', 'Website (https://…)', 160],
  ['address', 'Address', 240],
];

const Editor: React.FC<{ initial: CollegeProfile; onDone: () => void }> = ({ initial, onDone }) => {
  const [p, setP] = useState<CollegeProfile>({ ...initial, highlights: initial.highlights || [] });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className={`${s.card} ${s.noPrint}`} style={{ marginBottom: 14 }}>
      <div className={s.cardHead}>
        <h3>Brochure details</h3>
        <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={onDone}>
          <X size={13} /> Close
        </button>
      </div>
      <label className={s.label} htmlFor="br-intro">About the college (a few lines for recruiters)</label>
      <textarea id="br-intro" className={s.textarea} rows={3} maxLength={900} value={p.intro || ''} onChange={(e) => setP({ ...p, intro: e.target.value })} style={{ width: '100%' }} />
      <label className={s.label} htmlFor="br-high" style={{ marginTop: 10, display: 'block' }}>Highlights, one per line (up to 6: accreditation, labs, hackathon wins…)</label>
      <textarea id="br-high" className={s.textarea} rows={4} value={(p.highlights || []).join('\n')} onChange={(e) => setP({ ...p, highlights: e.target.value.split('\n').slice(0, 6) })} style={{ width: '100%' }} />
      <div className={`${s.grid} ${s.g2}`} style={{ marginTop: 10 }}>
        {FIELDS.map(([k, label, max]) => (
          <div key={k}>
            <label className={s.label} htmlFor={`br-${k}`}>{label}</label>
            <input id={`br-${k}`} className={s.input} style={{ width: '100%' }} maxLength={max} value={(p[k] as string) || ''} onChange={(e) => setP({ ...p, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      {error && <div className={s.err} style={{ marginTop: 10 }}>{error}</div>}
      <button
        type="button"
        className={`${s.btn} ${s.btnTeal}`}
        style={{ marginTop: 12 }}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await saveBrochureProfile({ ...p, highlights: (p.highlights || []).map((h) => h.trim()).filter(Boolean) });
            onDone();
          } catch (e: any) {
            setError(e?.message || 'Could not save');
          } finally {
            setBusy(false);
          }
        }}
      >
        <Save size={15} /> Save
      </button>
    </div>
  );
};

const Body: React.FC = () => {
  const [season, setSeason] = useState<string | undefined>();
  const [data, setData] = useState<Brochure | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    getBrochure(season).then(setData).catch((e) => setError(e?.message || 'Could not load'));
  }, [season]);
  useEffect(load, [load]);

  if (error) return <div className={s.page}><div className={s.err}>{error}</div></div>;
  if (!data) return <div className={s.page}><div className={s.skel} style={{ height: 400 }} /></div>;
  const { batch, record, profile: pr } = data;
  const maxBranch = Math.max(1, ...(batch?.branches.map((b) => b.students) || [1]));
  const maxBand = Math.max(1, ...(batch?.cgpa.map((b) => b.students) || [1]));
  const missing = !pr.contact_name || !pr.contact_email;

  return (
    <div className={s.page}>
      <div className={`${s.pageHead} ${s.noPrint}`}>
        <div>
          <h1>Recruiter brochure</h1>
          <p>An invitation for companies, from your own records. No student names; only checked offers count in last season&apos;s numbers.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {data.seasons.length > 1 && (
            <select className={s.select} aria-label="Batch" value={batch?.season || ''} onChange={(e) => setSeason(e.target.value)}>
              {data.seasons.map((x) => (
                <option key={x} value={x}>
                  Batch {x}
                </option>
              ))}
            </select>
          )}
          {data.can_edit && (
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setEditing(true)}>
              <Pencil size={15} /> Edit details
            </button>
          )}
          <button type="button" className={`${s.btn} ${s.btnTeal}`} onClick={() => window.print()}>
            <Printer size={15} /> Print / PDF
          </button>
        </div>
      </div>

      {editing && <Editor initial={pr} onDone={() => { setEditing(false); load(); }} />}
      {missing && !editing && data.can_edit && (
        <div className={`${s.okBox} ${s.noPrint}`} style={{ marginBottom: 14 }}>Add a placement contact (name and email) so recruiters know whom to write to.</div>
      )}

      <article className={s.card} style={{ maxWidth: 820, margin: '0 auto', padding: '34px 38px' }} aria-label="Brochure">
        <header style={{ borderBottom: '3px solid var(--pc-t, #0f766e)', paddingBottom: 16 }}>
          <p style={{ fontSize: 12, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--pc-mute, #667)', margin: 0 }}>
            Campus recruitment {batch ? `· Batch ${batch.season}` : ''}
          </p>
          <h2 style={{ fontSize: 30, margin: '6px 0 0', color: 'var(--pc-ink)', fontWeight: 650, letterSpacing: '-0.01em' }}>{data.college.name}</h2>
          {pr.intro && <p style={{ fontSize: 15, lineHeight: 1.6, margin: '10px 0 0', color: 'var(--pc-ink)' }}>{pr.intro}</p>}
        </header>

        {pr.highlights && pr.highlights.length > 0 && (
          <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '6px 18px', padding: 0, margin: '18px 0 0', listStyle: 'none' }}>
            {pr.highlights.map((h) => (
              <li key={h} style={{ fontSize: 14, paddingLeft: 14, position: 'relative' }}>
                <span aria-hidden style={{ position: 'absolute', left: 0, top: 8, width: 6, height: 6, borderRadius: 3, background: 'var(--pc-t, #0f766e)' }} />
                {h}
              </li>
            ))}
          </ul>
        )}

        {batch && (
          <Section title={`The batch · ${batch.season}`}>
            <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', marginBottom: 10 }}>
              <div>
                <b className="num" style={{ fontSize: 28 }}>{batch.students}</b>
                <div className={s.note}>final-year students</div>
              </div>
              <div>
                <b className="num" style={{ fontSize: 28 }}>{batch.students ? Math.round((batch.no_backlog / batch.students) * 100) : 0}%</b>
                <div className={s.note}>with no active backlog</div>
              </div>
              {data.proctored_students != null && (
                <div>
                  <b className="num" style={{ fontSize: 28 }}>{data.proctored_students}</b>
                  <div className={s.note}>with a Good+ skill from a proctored test</div>
                </div>
              )}
            </div>
            <div className={`${s.grid} ${s.g2}`}>
              <div>
                <p className={s.label}>By branch</p>
                {batch.branches.map((b) => (
                  <Bar key={b.branch} label={b.branch} value={b.students} max={maxBranch} right={String(b.students)} />
                ))}
              </div>
              <div>
                <p className={s.label}>CGPA</p>
                {batch.cgpa.map((b) => (
                  <Bar key={b.band} label={b.band} value={b.students} max={maxBand} right={String(b.students)} />
                ))}
              </div>
            </div>
          </Section>
        )}

        {data.skills.length > 0 && batch && (
          <Section title="Verified skills">
            <p className={s.note} style={{ margin: '0 0 6px', fontSize: 13 }}>
              Students at Good or above in at least one skill of each area, from TiEEdu tests (scores, not self-reported).
            </p>
            {data.skills.map((k) => (
              <Bar key={k.domain} label={k.domain} value={k.good} max={batch.students} right={`${k.good}${k.pct != null ? ` · ${k.pct}%` : ''}`} />
            ))}
          </Section>
        )}

        {record && (
          <Section title={`Last season · ${record.season}`}>
            <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
              <div>
                <b className="num" style={{ fontSize: 24 }}>{record.placed} of {record.seeking}</b>
                <div className={s.note}>students placed</div>
              </div>
              {record.median_ctc != null && (
                <div>
                  <b className="num" style={{ fontSize: 24 }}>{record.median_ctc} LPA</b>
                  <div className={s.note}>median salary</div>
                </div>
              )}
              {record.highest_ctc != null && (
                <div>
                  <b className="num" style={{ fontSize: 24 }}>{record.highest_ctc} LPA</b>
                  <div className={s.note}>highest</div>
                </div>
              )}
              <div>
                <b className="num" style={{ fontSize: 24 }}>{record.recruiters}</b>
                <div className={s.note}>recruiters</div>
              </div>
            </div>
            <p className={s.note} style={{ fontSize: 12, margin: '8px 0 0' }}>Counted from offers the placement cell has checked (offer letter or company result).</p>
          </Section>
        )}

        {data.recruiters.length > 0 && (
          <Section title="Recruiters who have hired or visit">
            <p style={{ fontSize: 14, lineHeight: 1.8, margin: 0 }}>{data.recruiters.join(' · ')}</p>
          </Section>
        )}

        <Section title="Invite us">
          {pr.contact_name || pr.contact_email ? (
            <div style={{ fontSize: 14, lineHeight: 1.7 }}>
              {pr.contact_name && <b>{pr.contact_name}</b>}
              {pr.contact_role && <span>, {pr.contact_role}</span>}
              <br />
              {[pr.contact_email, pr.contact_phone].filter(Boolean).join(' · ')}
              {pr.website && (
                <>
                  <br />
                  {pr.website}
                </>
              )}
              {pr.address && (
                <>
                  <br />
                  <span className={s.note}>{pr.address}</span>
                </>
              )}
            </div>
          ) : (
            <p className={s.note}>Training &amp; Placement Cell, {data.college.name}</p>
          )}
        </Section>

        <footer className={s.note} style={{ fontSize: 11, marginTop: 28, borderTop: '1px solid var(--pc-line, #e6e8ec)', paddingTop: 10 }}>
          Prepared on {data.generated_on} from the college&apos;s records on TiEEdu Placement Cloud. Groups under 5 students are combined.
        </footer>
      </article>
    </div>
  );
};

const BrochurePage: React.FC = () => (
  <RequirePlacement>
    <TpoShell title="Recruiter brochure">
      <Head>
        <title>Recruiter brochure · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Body />
    </TpoShell>
  </RequirePlacement>
);

export default BrochurePage;
