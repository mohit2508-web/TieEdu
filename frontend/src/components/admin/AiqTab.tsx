import React, { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL, apiFetch } from '@/lib/api';

/**
 * Admin — AIQ India 2026 (AIQ_INDIA_2026_PLAN.md).
 * Switches, registrations (+ CSV), institution links, question import,
 * results (compute, publish, awards) and the staff dry run.
 */

const call = async (path: string, init?: RequestInit) => {
  const res = await apiFetch(`${API_BASE_URL}/admin/aiq${path}`, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const extra = Array.isArray(body?.errors) ? '\n' + body.errors.map((e: any) => `#${e.index + 1}: ${e.error}`).join('\n') : '';
    throw new Error((body?.error || `Request failed (${res.status})`) + extra);
  }
  return body;
};

type Sub = 'overview' | 'live' | 'registrations' | 'institutions' | 'questions' | 'engage' | 'results';

const input = 'mt-1 w-full rounded-lg border border-line bg-card p-2 text-sm';
const btn = 'rounded-lg bg-signal px-3 py-2 text-sm font-bold text-on-primary disabled:opacity-50';
const btnGhost = 'rounded-lg border border-line px-3 py-2 text-sm font-semibold text-heading';

const SAMPLE = `{"questions": [
  {"track": "all", "kind": "test", "topic": "basics", "text": "What does 'AI' stand for?",
   "options": ["Artificial Intelligence", "Automatic Internet", "Applied Information", "Advanced Interface"], "answer": 0,
   "explanation": "AI stands for Artificial Intelligence."},
  {"track": "all", "kind": "daily", "day": "2026-11-26", "topic": "daily_life", "text": "Which app uses AI to suggest the fastest route?",
   "options": ["Calculator", "Google Maps", "Notepad", "Clock"], "answer": 1, "explanation": "Maps predicts traffic with AI."}
]}`;

export const AiqTab: React.FC = () => {
  const [sub, setSub] = useState<Sub>('overview');
  const [ov, setOv] = useState<any>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const loadOv = useCallback(() => { call('').then(setOv).catch((e) => setError(e.message)); }, []);
  useEffect(loadOv, [loadOv]);

  const saveSettings = async (patch: Record<string, unknown>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    try { await call('/settings', { method: 'PUT', body: JSON.stringify(patch) }); loadOv(); setNote('Saved.'); } catch (e: any) { setError(e.message); }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-extrabold text-heading">AIQ India 2026</h2>
        <p className="text-sm text-muted">One-day national AI quiz · Sun 20 Dec 2026 · test 11:00–14:00 IST · <a className="underline" href="/aiq" target="_blank" rel="noreferrer">open /aiq</a></p>
      </div>
      <div className="flex flex-wrap gap-2">
        {(['overview', 'live', 'registrations', 'institutions', 'questions', 'engage', 'results'] as Sub[]).map((s) => (
          <button key={s} type="button" onClick={() => { setSub(s); setError(''); setNote(''); }} className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize ${sub === s ? 'bg-signal text-on-primary' : 'border border-line text-heading'}`}>{s}</button>
        ))}
      </div>
      {error && <pre className="whitespace-pre-wrap rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</pre>}
      {note && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">{note}</p>}

      {sub === 'overview' && ov && <Overview ov={ov} save={saveSettings} />}
      {sub === 'registrations' && <Registrations onError={setError} />}
      {sub === 'institutions' && <Institutions onError={setError} />}
      {sub === 'questions' && <Questions onError={setError} onNote={setNote} />}
      {sub === 'engage' && <Engage onError={setError} onNote={setNote} />}
      {sub === 'live' && <WarRoom onError={setError} onNote={setNote} />}
      {sub === 'results' && ov && <Results ov={ov} save={saveSettings} onError={setError} onNote={setNote} reload={loadOv} />}
    </div>
  );
};

const Stat: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="rounded-xl border border-line bg-card p-4">
    <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
    <p className="mt-1 font-display text-2xl font-extrabold text-heading">{value}</p>
  </div>
);

const SwitchRow: React.FC<{ label: string; value: string; onChange: (v: string) => void; help: string }> = ({ label, value, onChange, help }) => (
  <div className="flex flex-wrap items-center gap-3">
    <span className="w-32 font-semibold text-heading">{label}</span>
    {['auto', 'on', 'off'].map((v) => (
      <button key={v} type="button" onClick={() => onChange(v)} className={`rounded-full px-3 py-1 text-sm font-semibold ${value === v ? 'bg-signal text-on-primary' : 'border border-line text-heading'}`}>{v}</button>
    ))}
    <span className="text-xs text-muted">{help}</span>
  </div>
);

const Overview: React.FC<{ ov: any; save: (p: Record<string, unknown>, c?: string) => void }> = ({ ov, save }) => {
  const s = ov.settings;
  const submitted = (ov.attempts || []).filter((a: any) => a.status === 'submitted').reduce((n: number, a: any) => n + a.n, 0);
  const open = (ov.attempts || []).filter((a: any) => a.status === 'open').reduce((n: number, a: any) => n + a.n, 0);
  const flagged = (ov.attempts || []).reduce((n: number, a: any) => n + a.flagged, 0);
  const [dry, setDry] = useState((s.dry_run_emails || []).join('\n'));
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Phase" value={ov.info.phase} />
        <Stat label="Registered" value={ov.registrations.total.toLocaleString('en-IN')} />
        <Stat label="Junior / Senior / College" value={`${ov.registrations.by_track.junior} / ${ov.registrations.by_track.senior} / ${ov.registrations.by_track.college}`} />
        <Stat label="Tests in progress" value={open} />
        <Stat label="Tests submitted" value={submitted} />
        <Stat label="Flagged (5+ tab switches)" value={flagged} />
      </div>
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="font-bold text-heading">Question bank (active)</h3>
        <p className="mt-1 text-sm text-body">
          {['test', 'practice', 'daily', 'warmup'].map((k) => `${k}: ${Object.entries(ov.bank?.[k] || {}).map(([t, n]) => `${t} ${n}`).join(', ') || 'none'}`).join(' · ')}
        </p>
        <p className="mt-1 text-xs text-muted">Each track needs at least 25 test questions (its own + &quot;all&quot;); aim for 100 so papers differ.</p>
      </div>
      <div className="space-y-3 rounded-xl border border-line bg-card p-4">
        <h3 className="font-bold text-heading">Switches</h3>
        <SwitchRow label="Registration" value={s.registration} onChange={(v) => save({ registration: v })} help="auto = 26 Nov 00:00 to 20 Dec 13:00 IST" />
        <SwitchRow label="Test" value={s.test} onChange={(v) => save({ test: v }, v === 'on' ? 'Open the test for EVERY registered student right now?' : undefined)} help="auto = starts 11:00–13:35 on 20 Dec. Use on to extend if the site had trouble." />
      </div>
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="font-bold text-heading">Dry run (staff only)</h3>
        <p className="text-xs text-muted">These emails can take the test any time. Their attempts are marked dry run and left out of results. Each must be registered for AIQ.</p>
        <textarea className={input} rows={4} value={dry} onChange={(e) => setDry(e.target.value)} placeholder="one email per line" />
        <div className="mt-2 flex gap-2">
          <button type="button" className={btn} onClick={() => save({ dry_run_emails: dry.split(/\s+/).filter(Boolean) })}>Save dry-run list</button>
          <button type="button" className={btnGhost} onClick={async () => {
            if (!window.confirm('Delete all dry-run attempts so staff can take the real test?')) return;
            const r = await call('/dry-run/reset', { method: 'POST' });
            window.alert(`${r.removed} dry-run attempt(s) removed.`);
          }}>Wipe dry-run attempts</button>
        </div>
      </div>
    </div>
  );
};

const Registrations: React.FC<{ onError: (e: string) => void }> = ({ onError }) => {
  const [q, setQ] = useState('');
  const [track, setTrack] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<any>(null);
  const load = useCallback(() => {
    call(`/registrations?page=${page}&track=${track}&q=${encodeURIComponent(q)}`).then(setData).catch((e) => onError(e.message));
  }, [page, track, q, onError]);
  useEffect(() => { load(); }, [page, track]); // eslint-disable-line react-hooks/exhaustive-deps

  const download = async () => {
    try {
      const res = await apiFetch(`${API_BASE_URL}/admin/aiq/registrations.csv`);
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `aiq-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) { onError(e.message); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">Search<input className={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (setPage(0), load())} placeholder="name, email, phone, institution" /></label>
        <label className="text-sm">Track
          <select className={input} value={track} onChange={(e) => { setTrack(e.target.value); setPage(0); }}>
            <option value="">All</option><option value="junior">Junior</option><option value="senior">Senior</option><option value="college">College</option>
          </select>
        </label>
        <button type="button" className={btnGhost} onClick={() => { setPage(0); load(); }}>Search</button>
        <button type="button" className={btn} onClick={download}>Download CSV</button>
      </div>
      {data && (
        <>
          <p className="text-sm text-muted">{data.total.toLocaleString('en-IN')} registrations</p>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-card text-xs uppercase text-muted">
                <tr><th className="p-2">When</th><th className="p-2">Name</th><th className="p-2">Contact</th><th className="p-2">Track</th><th className="p-2">Institution</th><th className="p-2">Source</th><th className="p-2">Partner OK</th><th className="p-2">Test</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.rows.map((r: any) => (
                  <tr key={r.user_id}>
                    <td className="p-2 text-muted">{new Date(r.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</td>
                    <td className="p-2 font-semibold text-heading">{r.name}</td>
                    <td className="p-2">{r.email}<br />{r.phone}</td>
                    <td className="p-2">{r.track} · {r.grade}</td>
                    <td className="p-2">{r.institution_name}{r.institution_code ? ` (${r.institution_code})` : ''}<br /><span className="text-muted">{r.city}, {r.state}</span></td>
                    <td className="p-2">{r.source}{r.referred_by ? ' · referred' : ''}</td>
                    <td className="p-2">{r.consent_contact ? 'yes' : 'no'}</td>
                    <td className="p-2">{r.attempt_status ? `${r.attempt_status}${r.dry_run ? ' (dry)' : ''}${r.score !== null ? ` · ${r.score}` : ''}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <button type="button" className={btnGhost} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <button type="button" className={btnGhost} disabled={(page + 1) * data.limit >= data.total} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </>
      )}
    </div>
  );
};

const Institutions: React.FC<{ onError: (e: string) => void }> = ({ onError }) => {
  const [data, setData] = useState<any>(null);
  const [f, setF] = useState({ code: '', name: '', kind: 'college', city: '', state: '', contact_name: '', contact_email: '' });
  const load = useCallback(() => { call('/institutions').then(setData).catch((e) => onError(e.message)); }, [onError]);
  useEffect(load, [load]);
  const save = async () => {
    try { await call('/institutions', { method: 'POST', body: JSON.stringify(f) }); setF({ ...f, code: '', name: '', contact_name: '', contact_email: '' }); load(); } catch (e: any) { onError(e.message); }
  };
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="font-bold text-heading">Add or update an institution link</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-4">
          {(['code', 'name', 'city', 'state', 'contact_name', 'contact_email'] as const).map((k) => (
            <label key={k} className="text-sm capitalize">{k.replace('_', ' ')}<input className={input} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={k === 'code' ? 'e.g. GLA or DPS-RKP' : ''} /></label>
          ))}
          <label className="text-sm">Kind
            <select className={input} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              {['school', 'college', 'university', 'coaching', 'club'].map((k) => <option key={k}>{k}</option>)}
            </select>
          </label>
        </div>
        <button type="button" className={`${btn} mt-3`} onClick={save}>Save</button>
      </div>
      {data && (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-card text-xs uppercase text-muted"><tr><th className="p-2">Code</th><th className="p-2">Institution</th><th className="p-2">Registered</th><th className="p-2">Tested</th><th className="p-2">Link</th><th className="p-2" /></tr></thead>
            <tbody className="divide-y divide-line">
              {data.rows.map((r: any) => (
                <tr key={r.code}>
                  <td className="p-2 font-mono">{r.code}</td>
                  <td className="p-2"><b className="text-heading">{r.name}</b><br /><span className="text-muted">{r.kind} · {r.city} {r.contact_email && `· ${r.contact_email}`}</span></td>
                  <td className="p-2">{r.registrations}</td>
                  <td className="p-2">{r.tested}</td>
                  <td className="p-2"><button type="button" className="text-link underline" onClick={() => navigator.clipboard?.writeText(`${data.link_base}${r.code}`)}>Copy {data.link_base}{r.code}</button></td>
                  <td className="p-2"><button type="button" className="text-red-600 underline" onClick={async () => { if (window.confirm(`Delete ${r.code}? Registrations keep their typed name.`)) { await call(`/institutions/${r.code}`, { method: 'DELETE' }); load(); } }}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const Questions: React.FC<{ onError: (e: string) => void; onNote: (n: string) => void }> = ({ onError, onNote }) => {
  const [kind, setKind] = useState('test');
  const [rows, setRows] = useState<any[]>([]);
  const [json, setJson] = useState('');
  const load = useCallback(() => { call(`/questions?kind=${kind}`).then((d) => setRows(d.rows)).catch((e) => onError(e.message)); }, [kind, onError]);
  useEffect(load, [load]);
  const importNow = async () => {
    onError('');
    let body: any;
    try { body = JSON.parse(json); } catch { onError('That is not valid JSON.'); return; }
    if (Array.isArray(body)) body = { questions: body };
    try { const r = await call('/questions', { method: 'POST', body: JSON.stringify(body) }); onNote(`${r.imported} question(s) imported.`); setJson(''); load(); } catch (e: any) { onError(e.message); }
  };
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="font-bold text-heading">Import questions (JSON)</h3>
        <p className="text-xs text-muted">track: junior | senior | college | all · kind: test | practice | daily | warmup (daily needs &quot;day&quot;; warm-ups need 10+ per track) · topic: basics | daily_life | prompting | ethics | news · answer = index of the right option (0 = first). One bad row rejects the whole batch.</p>
        <textarea className={`${input} font-mono`} rows={10} value={json} onChange={(e) => setJson(e.target.value)} placeholder={SAMPLE} />
        <button type="button" className={`${btn} mt-2`} onClick={importNow} disabled={!json.trim()}>Import</button>
      </div>
      <div className="flex gap-2">
        {['test', 'practice', 'daily'].map((k) => <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-full px-3 py-1 text-sm font-semibold ${kind === k ? 'bg-signal text-on-primary' : 'border border-line text-heading'}`}>{k}</button>)}
      </div>
      <p className="text-sm text-muted">{rows.length} {kind} question(s)</p>
      <ul className="space-y-2">
        {rows.map((q) => (
          <li key={q.id} className={`rounded-xl border border-line bg-card p-3 text-sm ${q.active ? '' : 'opacity-50'}`}>
            <p className="text-xs text-muted">{q.track} · {q.topic}{q.day ? ` · ${q.day}` : ''}{q.active ? '' : ' · inactive'}</p>
            <p className="font-semibold text-heading">{q.text}</p>
            <ol className="ml-5 list-[upper-alpha]">{q.options.map((o: string, i: number) => <li key={i} className={i === q.answer ? 'font-bold text-green-700 dark:text-green-400' : ''}>{o}</li>)}</ol>
            <div className="mt-2 flex gap-3">
              <button type="button" className="underline" onClick={async () => { await call(`/questions/${q.id}`, { method: 'PATCH', body: JSON.stringify({ active: !q.active }) }); load(); }}>{q.active ? 'Deactivate' : 'Activate'}</button>
              <button type="button" className="text-red-600 underline" onClick={async () => { if (window.confirm('Delete this question?')) { await call(`/questions/${q.id}`, { method: 'DELETE' }); load(); } }}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

const Results: React.FC<{ ov: any; save: (p: Record<string, unknown>, c?: string) => void; onError: (e: string) => void; onNote: (n: string) => void; reload: () => void }> = ({ ov, save, onError, onNote, reload }) => {
  const [fin, setFin] = useState<any>(null);
  const loadFin = useCallback(() => { call('/finalists?n=10').then(setFin).catch((e) => onError(e.message)); }, [onError]);
  useEffect(loadFin, [loadFin]);
  const compute = async () => {
    if (!window.confirm('Close every timed-out test and compute ranks now? Safe to run again.')) return;
    try { const r = await call('/results/compute', { method: 'POST' }); onNote(`Ranked: junior ${r.ranked.junior}, senior ${r.ranked.senior}, college ${r.ranked.college}. Auto-submitted ${r.auto_submitted}.`); loadFin(); reload(); } catch (e: any) { onError(e.message); }
  };
  const award = async (userId: string, value: string) => {
    try { await call(`/awards/${encodeURIComponent(userId)}`, { method: 'PUT', body: JSON.stringify({ award: value || null }) }); loadFin(); } catch (e: any) { onError(e.message); }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-4">
        <button type="button" className={btn} onClick={compute}>1. Compute ranks</button>
        {ov.settings.results_published ? (
          <button type="button" className={btnGhost} onClick={() => save({ results_published: false }, 'Hide results from students again?')}>Results are PUBLISHED · hide</button>
        ) : (
          <button type="button" className={btn} onClick={() => save({ results_published: true }, 'Publish results to every student now?')}>2. Publish results</button>
        )}
        <span className="text-xs text-muted">Compute after 14:00, run the integrity check (live tab), check the finalists, then publish at 15:30.</span>
        <button type="button" className={btnGhost} onClick={async () => {
          try {
            const res = await apiFetch(`${API_BASE_URL}/admin/aiq/elite.csv`);
            if (!res.ok) throw new Error(`Export failed (${res.status})`);
            const url = URL.createObjectURL(await res.blob());
            const a = document.createElement('a');
            a.href = url;
            a.download = 'aiq-top-1-percent.csv';
            a.click();
            URL.revokeObjectURL(url);
          } catch (e: any) { onError(e.message); }
        }}>Top 1% list (CSV, for the AI.FIRST unlock)</button>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <span className="font-bold text-heading">Certificate samples:</span>
        {[['participation', 'Participation'], ['merit_10', 'Merit (top 10%)'], ['merit_1', 'Merit (top 1%)'], ['excellence', 'Finalist'], ['champion', 'Champion'], ['runner_up_1', '1st runner-up'], ['runner_up_2', '2nd runner-up']].map(([k, l]) => (
          <button key={k} type="button" className={btnGhost} onClick={async () => {
            const tab = window.open('', '_blank');
            try {
              const res = await apiFetch(`${API_BASE_URL}/admin/aiq/certificate-sample.pdf?kind=${k}`);
              if (!res.ok) throw new Error(`Sample failed (${res.status})`);
              const url = URL.createObjectURL(await res.blob());
              if (tab) tab.location.href = url; else window.location.href = url;
            } catch (e: any) { tab?.close(); onError(e.message); }
          }}>{l}</button>
        ))}
        <span className="text-xs text-muted">Watermarked, not stored or signed. Students download theirs from /aiq/result after results are published.</span>
      </div>
      {fin && ['junior', 'senior', 'college'].map((t) => (
        <div key={t} className="overflow-x-auto rounded-xl border border-line">
          <h3 className="bg-card p-2 font-bold capitalize text-heading">{t} · top 10</h3>
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="text-xs uppercase text-muted"><tr><th className="p-2">#</th><th className="p-2">Student</th><th className="p-2">Contact</th><th className="p-2">AIQ</th><th className="p-2">Time</th><th className="p-2">Tab switches</th><th className="p-2">Award</th></tr></thead>
            <tbody className="divide-y divide-line">
              {(fin[t] || []).map((r: any) => (
                <tr key={r.user_id} className={r.flagged ? 'bg-red-50 dark:bg-red-950' : ''}>
                  <td className="p-2 font-bold">{r.rank_national}</td>
                  <td className="p-2"><b className="text-heading">{r.name}</b><br /><span className="text-muted">{r.institution_name}, {r.state}</span></td>
                  <td className="p-2">{r.email}<br />{r.phone}{r.parent_email && <><br />Parent: {r.parent_name} {r.parent_email}</>}</td>
                  <td className="p-2 font-bold">{r.score}</td>
                  <td className="p-2">{Math.round(r.time_ms / 1000)}s</td>
                  <td className="p-2">{r.tab_switches}{r.flagged ? ' · flagged' : ''}</td>
                  <td className="p-2">
                    <select className={input} value={r.award || ''} onChange={(e) => award(r.user_id, e.target.value)}>
                      <option value="">—</option><option value="finalist">Finalist</option><option value="champion">Champion</option>
                      <option value="runner_up_1">1st runner-up</option><option value="runner_up_2">2nd runner-up</option>
                    </select>
                  </td>
                </tr>
              ))}
              {!(fin[t] || []).length && <tr><td colSpan={7} className="p-3 text-muted">No ranked attempts yet.</td></tr>}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Engage (AIQ_NEXT_LEVEL_PLAN.md Phase 2): reminder emails, ambassadors, coins
// ---------------------------------------------------------------------------

const EMAIL_LABEL: Record<string, string> = {
  welcome: 'Welcome (within 48 h of registering)',
  parent: 'Parent of an under-18 student (within 48 h)',
  d7: 'One week to go (13 Dec, 10 am)',
  d1: 'Tomorrow checklist (19 Dec, 6 pm)',
  t15: 'Opens in 15 minutes (20 Dec, 10:45 am)',
  nonstarter: 'Not started yet (20 Dec, 12:30 pm)',
  results: 'Your AIQ is out (after results are published)',
  results_parent: 'Parent: your child’s AIQ is out (under-18, after results)',
};

const Engage: React.FC<{ onError: (e: string) => void; onNote: (n: string) => void }> = ({ onError, onNote }) => {
  const [em, setEm] = useState<any>(null);
  const [amb, setAmb] = useState<any[]>([]);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    call('/emails').then(setEm).catch((e) => onError(e.message));
    call('/ambassadors').then((d) => setAmb(d.rows)).catch((e) => onError(e.message));
  }, [onError]);
  useEffect(load, [load]);

  const run = async (what: string, fn: () => Promise<any>, done: (r: any) => string) => {
    setBusy(what);
    try { const r = await fn(); onNote(done(r)); load(); } catch (e: any) { onError(e.message); } finally { setBusy(''); }
  };

  const setSwitch = (v: 'on' | 'off') => {
    const msg = v === 'on'
      ? 'Switch AIQ reminder emails ON? Every email whose time window is open starts going out within a minute, to every registered student who has not had it yet.'
      : 'Switch AIQ reminder emails off?';
    if (!window.confirm(msg)) return;
    void run('switch', () => call('/settings', { method: 'PUT', body: JSON.stringify({ emails: v }) }), () => `Reminder emails ${v}.`);
  };

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-extrabold text-heading">Reminder emails</h3>
            <p className="text-sm text-muted">Each email goes to a student once, only inside its window. Sent through Resend in batches of 100; logged in PostgreSQL. Opted-out students get only their result.</p>
          </div>
          {em && (
            <div className="flex gap-2">
              <button type="button" className={em.switch === 'on' ? btn : btnGhost} disabled={!!busy} onClick={() => setSwitch('on')}>On</button>
              <button type="button" className={em.switch === 'off' ? btn : btnGhost} disabled={!!busy} onClick={() => setSwitch('off')}>Off</button>
            </div>
          )}
        </div>
        {em && (
          <>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted"><th className="p-2">Email</th><th className="p-2">Sent</th><th className="p-2">Skipped</th></tr></thead>
              <tbody>
                {em.kinds.map((k: string) => (
                  <tr key={k} className="border-t border-line">
                    <td className="p-2 text-heading">{EMAIL_LABEL[k] || k}</td>
                    <td className="p-2 tabular-nums">{em.counts?.[k]?.sent || 0}</td>
                    <td className="p-2 tabular-nums">{em.counts?.[k]?.skipped || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-sm text-muted">
              Switch: <b className="text-heading">{em.switch}</b>
              {em.last_run ? <> · last run {new Date(em.last_run.at).toLocaleString('en-IN')} sent {em.last_run.sent}{em.last_run.error ? <> · <span className="text-red-600">error: {em.last_run.error}</span></> : null}</> : ' · not run yet'}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-sm font-semibold text-heading">Send me a sample
                <input className={input} type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@tieedu.in" />
              </label>
              {em.kinds.map((k: string) => (
                <button key={k} type="button" className={btnGhost} disabled={!!busy || !to}
                  onClick={() => run('sample', () => call('/emails/sample', { method: 'POST', body: JSON.stringify({ kind: k, to }) }), () => `Sample "${k}" sent to ${to}.`)}>{k}</button>
              ))}
            </div>
            <button type="button" className={btnGhost} disabled={!!busy || em.switch !== 'on'}
              onClick={() => run('run', () => call('/emails/run', { method: 'POST' }), (r) => `Sent now: ${JSON.stringify(r.sent)}`)}>Send what is due now</button>
          </>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-line p-4">
        <h3 className="font-display text-lg font-extrabold text-heading">Campus Ambassadors</h3>
        <p className="text-sm text-muted">Students apply from their dashboard once 10 friends they invited are active. Approve to give the badge and put them on the public ambassador board.</p>
        {amb.length ? (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th className="p-2">Student</th><th className="p-2">Friends</th><th className="p-2">Note</th><th className="p-2">Status</th><th className="p-2" /></tr></thead>
            <tbody>
              {amb.map((a) => (
                <tr key={a.user_id} className="border-t border-line align-top">
                  <td className="p-2"><b className="text-heading">{a.name}</b><br /><span className="text-muted">{a.institution_name} · {a.track} · {a.email}</span></td>
                  <td className="p-2 tabular-nums">{a.friends}</td>
                  <td className="p-2 text-muted">{a.note}</td>
                  <td className="p-2 capitalize">{a.status}</td>
                  <td className="p-2 whitespace-nowrap">
                    {a.status !== 'approved' && <button type="button" className={btn} disabled={!!busy} onClick={() => run('amb', () => call(`/ambassadors/${encodeURIComponent(a.user_id)}/decide`, { method: 'POST', body: JSON.stringify({ status: 'approved' }) }), () => `${a.name} approved.`)}>Approve</button>}{' '}
                    {a.status !== 'rejected' && <button type="button" className={btnGhost} disabled={!!busy} onClick={() => run('amb', () => call(`/ambassadors/${encodeURIComponent(a.user_id)}/decide`, { method: 'POST', body: JSON.stringify({ status: 'rejected' }) }), () => `${a.name} rejected.`)}>Reject</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm text-muted">No applications yet.</p>}
      </section>

      <section className="space-y-3 rounded-xl border border-line p-4">
        <h3 className="font-display text-lg font-extrabold text-heading">TiE Coins for AIQ</h3>
        <p className="text-sm text-muted">Five AIQ coin rules (7-day streak, warm-up, test, friend tested, ambassador) start switched off. Turn them on and set amounts in the Coins admin. A sweep pays what is owed every 5 minutes; this button runs it now.</p>
        <button type="button" className={btnGhost} disabled={!!busy} onClick={() => run('coins', () => call('/coins/sweep', { method: 'POST' }), (r) => `Coins sweep: ${r.paid} payment(s).`)}>Run the coin sweep now</button>
      </section>
    </div>
  );
};

// ---------------------------------------------------------------------------
// War room (AIQ_NEXT_LEVEL_PLAN.md §3.3–§3.6): live numbers every 10 s, test-day
// controls, help inbox, integrity flags and extra time.
// ---------------------------------------------------------------------------

const Bars: React.FC<{ title: string; rows: { minute: string; n: number }[] }> = ({ title, rows }) => {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="text-xs font-semibold text-muted">{title} (last 30 min, per minute)</p>
      <div className="mt-2 flex h-20 items-end gap-0.5">
        {rows.length ? rows.map((r) => (
          <div key={r.minute} title={`${r.minute.slice(11)} UTC: ${r.n}`} className="flex-1 rounded-t bg-signal" style={{ height: `${Math.max(4, (r.n / max) * 100)}%` }} />
        )) : <p className="text-xs text-muted">None yet.</p>}
      </div>
    </div>
  );
};

const WarRoom: React.FC<{ onError: (e: string) => void; onNote: (n: string) => void }> = ({ onError, onNote }) => {
  const [d, setD] = useState<any>(null);
  const [auto, setAuto] = useState(true);
  const [banner, setBanner] = useState('');
  const [level, setLevel] = useState<'info' | 'warn'>('info');
  const [flags, setFlags] = useState<any[] | null>(null);
  const [extra, setExtra] = useState<any[]>([]);
  const [xEmail, setXEmail] = useState('');
  const [xMin, setXMin] = useState('10');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => { call('/live').then(setD).catch((e) => onError(e.message)); }, [onError]);
  const loadSide = useCallback(() => {
    call('/integrity').then((r) => setFlags(r.rows)).catch((e) => onError(e.message));
    call('/extra-time').then((r) => setExtra(r.rows)).catch((e) => onError(e.message));
  }, [onError]);
  useEffect(() => { load(); loadSide(); }, [load, loadSide]);
  useEffect(() => {
    if (!auto) return;
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 10_000);
    return () => window.clearInterval(t);
  }, [auto, load]);
  useEffect(() => { if (d?.controls?.banner) { setBanner(d.controls.banner.text); setLevel(d.controls.banner.level); } }, [d?.controls?.banner]);

  const act = async (what: string, fn: () => Promise<any>, done: (r: any) => string, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(what);
    try { const r = await fn(); onNote(done(r)); load(); loadSide(); } catch (e: any) { onError(e.message); } finally { setBusy(''); }
  };
  const put = (patch: Record<string, unknown>) => call('/settings', { method: 'PUT', body: JSON.stringify(patch) });

  if (!d) return <p className="text-sm text-muted">Loading the war room…</p>;
  const c = d.counts;
  const ctl = d.controls;
  const failHigh = d.saves_5min.fail_rate >= 2;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Updated {new Date(d.at).toLocaleTimeString('en-IN')} · counts from this API process</p>
        <label className="flex items-center gap-2 text-sm text-heading"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Refresh every 10 s</label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
        <Stat label="Tests running now" value={c.open_now.toLocaleString('en-IN')} />
        <Stat label="Started" value={c.started.toLocaleString('en-IN')} />
        <Stat label="Submitted" value={c.submitted.toLocaleString('en-IN')} />
        <Stat label="In the lobby" value={d.lobby_now.toLocaleString('en-IN')} />
        <Stat label="Saves failed (5 min)" value={<span className={failHigh ? 'text-red-600' : ''}>{d.saves_5min.fail} · {d.saves_5min.fail_rate}%</span>} />
        <Stat label="DB latency" value={d.db_ms === null ? <span className="text-red-600">down</span> : `${d.db_ms} ms`} />
        <Stat label="Registered (24 h)" value={c.registrations_24h.toLocaleString('en-IN')} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Bars title="Starts" rows={c.starts_per_minute} />
        <Bars title="Submits" rows={c.submits_per_minute} />
      </div>

      <section className="space-y-3 rounded-xl border border-line p-4">
        <h3 className="font-display text-lg font-extrabold text-heading">Controls</h3>
        <p className="text-sm text-muted">
          Window: last start 1:35 pm, close 2:00 pm{ctl.extend_minutes ? <b className="text-heading">, extended by {ctl.extend_minutes} min</b> : null} · new starts <b className="text-heading">{ctl.starts_paused ? 'PAUSED' : 'allowed'}</b> · test switch <b className="text-heading">{ctl.test}</b>
        </p>
        <div className="flex flex-wrap gap-2">
          {[0, 15, 30, 45, 60].map((m) => (
            <button key={m} type="button" className={ctl.extend_minutes === m ? btn : btnGhost} disabled={!!busy}
              onClick={() => act('extend', () => put({ extend_minutes: m }), () => (m ? `Window extended by ${m} minutes.` : 'Window back to normal.'), m ? `Move the last start and the close ${m} minutes later for everyone?` : 'Remove the extension?')}>
              {m ? `+${m} min` : 'No extension'}
            </button>
          ))}
          <button type="button" className={ctl.starts_paused ? btn : btnGhost} disabled={!!busy}
            onClick={() => act('pause', () => put({ starts_paused: !ctl.starts_paused }), () => (ctl.starts_paused ? 'New starts allowed again.' : 'New starts paused.'), ctl.starts_paused ? undefined : 'Pause NEW starts? Students already in the test carry on.')}>
            {ctl.starts_paused ? 'Resume new starts' : 'Pause new starts'}
          </button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1 text-sm font-semibold text-heading">Banner to every student (test page, dashboard, help)
            <input className={input} value={banner} maxLength={240} onChange={(e) => setBanner(e.target.value)} placeholder="e.g. The server is busy. Your answers are safe, keep going." />
          </label>
          <select className={`${input} w-auto`} value={level} onChange={(e) => setLevel(e.target.value as 'info' | 'warn')}>
            <option value="info">Info (green)</option>
            <option value="warn">Warning (orange)</option>
          </select>
          <button type="button" className={btn} disabled={!!busy || !banner.trim()} onClick={() => act('banner', () => put({ banner: { text: banner, level } }), () => 'Banner is live (students see it within a minute).')}>Show</button>
          <button type="button" className={btnGhost} disabled={!!busy || !ctl.banner} onClick={() => act('banner', () => put({ banner: null }), () => 'Banner removed.')}>Remove</button>
        </div>
      </section>

      <section className="space-y-2 rounded-xl border border-line p-4">
        <h3 className="font-display text-lg font-extrabold text-heading">Errors</h3>
        {d.top_error ? <p className="text-sm text-red-600">Most common: {d.top_error.message} ({d.top_error.count}×)</p> : <p className="text-sm text-muted">No errors recorded.</p>}
        {d.errors.length > 0 && (
          <ul className="max-h-48 overflow-auto text-xs text-muted">
            {d.errors.map((e: any, i: number) => <li key={i}>{new Date(e.at).toLocaleTimeString('en-IN')} · {e.path} · {e.message}</li>)}
          </ul>
        )}
      </section>

      <section className="space-y-2 rounded-xl border border-line p-4">
        <h3 className="font-display text-lg font-extrabold text-heading">Help requests ({d.help_open.length} open)</h3>
        {d.help_open.length ? (
          <table className="w-full text-sm">
            <tbody>
              {d.help_open.map((h: any) => (
                <tr key={h.id} className="border-t border-line align-top">
                  <td className="p-2 whitespace-nowrap text-muted">{new Date(h.at).toLocaleTimeString('en-IN')}</td>
                  <td className="p-2"><b className="text-heading">{h.name || h.user_id}</b><br /><span className="text-muted">{h.email} · {h.phone} · test: {h.attempt || 'not started'}</span></td>
                  <td className="p-2"><b>{h.category}</b><br />{h.message}</td>
                  <td className="p-2"><button type="button" className={btnGhost} onClick={() => act('help', () => call(`/help/${encodeURIComponent(h.id)}/done`, { method: 'POST' }), () => 'Marked done.')}>Done</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm text-muted">Nothing open.</p>}
      </section>

      <section className="space-y-2 rounded-xl border border-line p-4">
        <h3 className="font-display text-lg font-extrabold text-heading">Integrity check (run after the test, before publishing)</h3>
        <p className="text-sm text-muted">Flags: two students of the same institution and track who started within 3 minutes with 20+ identical answers including 4+ identical wrong ones; a perfect paper in under 5 minutes; 5+ tab switches. A flag never changes a score or rank. Review each one and clear it, or act on it yourself.</p>
        <button type="button" className={btn} disabled={!!busy} onClick={() => act('integrity', () => call('/integrity/run', { method: 'POST' }), (r) => `Checked ${r.checked} tests, flagged ${r.flagged}.`)}>Run the integrity check</button>
        {flags && flags.length > 0 && (
          <table className="w-full text-sm">
            <tbody>
              {flags.map((f) => (
                <tr key={f.user_id} className="border-t border-line align-top">
                  <td className="p-2"><b className="text-heading">{f.name}</b><br /><span className="text-muted">{f.institution_name} · {f.track} · {f.email}</span></td>
                  <td className="p-2 tabular-nums">{f.score} · {Math.round(f.time_ms / 1000)} s · {f.tab_switches} tabs</td>
                  <td className="p-2">{f.flag_reasons}</td>
                  <td className="p-2"><button type="button" className={btnGhost} onClick={() => act('clear', () => call(`/integrity/${encodeURIComponent(f.user_id)}/clear`, { method: 'POST' }), () => 'Flag cleared.')}>Clear</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {flags && flags.length === 0 && <p className="text-sm text-muted">No flags.</p>}
      </section>

      <section className="space-y-2 rounded-xl border border-line p-4">
        <h3 className="font-display text-lg font-extrabold text-heading">Extra time (accessibility)</h3>
        <p className="text-sm text-muted">Give a student up to 30 extra minutes before they start. Their per-question timer grows with it.</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm font-semibold text-heading">Student email<input className={input} type="email" value={xEmail} onChange={(e) => setXEmail(e.target.value)} /></label>
          <label className="text-sm font-semibold text-heading">Minutes<input className={`${input} w-24`} type="number" min={0} max={30} value={xMin} onChange={(e) => setXMin(e.target.value)} /></label>
          <button type="button" className={btn} disabled={!!busy || !xEmail} onClick={() => act('extra', () => call('/extra-time', { method: 'POST', body: JSON.stringify({ email: xEmail, minutes: Number(xMin) }) }), (r) => `${r.name}: ${r.extra_minutes} extra minutes.`)}>Save</button>
        </div>
        {extra.length > 0 && (
          <ul className="text-sm text-heading">
            {extra.map((x) => <li key={x.user_id}>{x.name} · {x.email} · {x.institution_name}: <b>+{x.extra_minutes} min</b></li>)}
          </ul>
        )}
      </section>
    </div>
  );
};
