'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { GitBranch } from 'lucide-react';
import { MyMilestone, appealMilestone, myMilestones, respondCase, submitMilestone } from '@/lib/fellowshipApi';

/**
 * The student's milestones (plan §4.8): brief, GitHub submission, grade with
 * feedback, appeal within 7 days, and a reply when work is flagged.
 */

const when = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso));
const input = 'w-full h-11 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-base text-heading focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10';

const One: React.FC<{ slug: string; m: MyMilestone; onChange: () => void }> = ({ slug, m, onChange }) => {
  const [repo, setRepo] = useState(m.submission?.repo || '');
  const [appeal, setAppeal] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
      onChange();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const future = new Date(m.opens_at).getTime() > Date.now();

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold text-heading">
          M{m.number} · {m.title}
        </p>
        <p className="text-xs text-[--text-muted]">{future ? `Opens ${when(m.opens_at)}` : `Due ${when(m.due_at)}`}</p>
      </div>
      {m.brief && (
        <details className="mt-2">
          <summary className="text-sm font-semibold text-link cursor-pointer">Read the brief</summary>
          <p className="text-sm text-body whitespace-pre-line mt-2">{m.brief}</p>
        </details>
      )}
      {m.submission && (
        <p className="text-xs text-[--text-muted] mt-2">
          Submitted {when(m.submission.submitted_at)} · {m.submission.repo} @ <span className="font-mono">{m.submission.head_sha.slice(0, 7)}</span> · {m.submission.files} code files
          {m.submission.late ? ' · late' : ''}
          {m.viva_required ? ' · viva required: your mentor will ask about your code' : ''}
        </p>
      )}
      {m.open && (
        <div className="flex flex-wrap gap-2 mt-3">
          <input className={`${input} flex-1 min-w-[240px]`} value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="github.com/yourname/m1-office-network" aria-label={`Repository for milestone ${m.number}`} />
          <button disabled={busy || !repo.trim()} onClick={() => run(() => submitMilestone(slug, m.number, repo), 'Submitted. You can resubmit until the milestone closes.')} className="btn btn-primary px-4 text-sm focus-ring">
            <GitBranch className="w-4 h-4" /> {m.submission ? 'Resubmit latest commit' : 'Submit'}
          </button>
        </div>
      )}
      {m.result && (
        <div className="mt-3 rounded-xl border border-line bg-app-warm p-3">
          <p className="text-sm">
            <span className="font-display text-xl font-bold text-heading tabular-nums">{m.result.score ?? '—'}</span> <span className="text-[--text-muted]">/ 100</span>
            {m.result.integrity && <span className="text-danger font-semibold"> · scored 0 after a confirmed integrity case</span>}
            {m.result.viva !== null && <span className="text-[--text-muted]"> · viva {m.result.viva} / 20</span>}
          </p>
          {m.result.feedback && <p className="text-sm text-body mt-1 whitespace-pre-line">{m.result.feedback}</p>}
          {m.result.appeal && (
            <p className="text-sm mt-1">
              Appeal: {m.result.appeal.status === 'open' ? 'being reviewed by a track lead' : m.result.appeal.outcome === 'changed' ? 'grade changed' : 'grade kept'}
              {m.result.appeal.note ? ` · ${m.result.appeal.note}` : ''}
            </p>
          )}
          {m.result.appeal_open && (
            <details className="mt-2">
              <summary className="text-sm font-semibold text-link cursor-pointer">Appeal this grade (7 days from release)</summary>
              <textarea className={`${input} h-auto py-2 mt-2`} rows={3} value={appeal} onChange={(e) => setAppeal(e.target.value)} placeholder="Which rubric part was marked wrongly, and why" maxLength={3000} />
              <button disabled={busy} onClick={() => run(() => appealMilestone(slug, m.number, appeal), 'Appeal sent. A different track lead will decide within 7 days.')} className="btn btn-ghost px-4 text-sm mt-2 focus-ring">
                Send appeal
              </button>
            </details>
          )}
        </div>
      )}
      {m.cases.map((c) => (
        <div key={c.case_id} className="mt-3 rounded-xl border border-danger/40 bg-signal-soft p-3 text-sm">
          <p className="font-semibold text-heading">
            {c.kind === 'similarity' ? `Your code is ${c.evidence?.similarity}% similar to another submission.` : c.kind === 'viva' ? 'Your viva did not show you can explain this work.' : 'The commit history needs explaining.'}{' '}
            {c.status === 'open' ? 'A track lead and a GLA faculty member will review it.' : c.status === 'cleared' ? 'Cleared.' : 'Confirmed.'}
          </p>
          {c.note && <p className="text-body mt-1">{c.note}</p>}
          {c.status === 'open' &&
            (c.my_response ? (
              <p className="text-body mt-1">Your reply: {c.my_response}</p>
            ) : (
              <>
                <textarea className={`${input} h-auto py-2 mt-2`} rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Explain in your own words how you built this work" maxLength={3000} />
                <button disabled={busy} onClick={() => run(() => respondCase(slug, c.case_id, reply), 'Reply recorded.')} className="btn btn-ghost px-4 text-sm mt-2 focus-ring">
                  Send reply
                </button>
              </>
            ))}
        </div>
      ))}
      {msg && <p className="text-sm font-semibold text-success mt-2">{msg}</p>}
      {error && <p className="text-sm font-semibold text-danger mt-2">{error}</p>}
    </li>
  );
};

export const MilestonesCard: React.FC<{ slug: string }> = ({ slug }) => {
  const [list, setList] = useState<MyMilestone[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setList((await myMilestones(slug)).milestones);
    } catch (e: any) {
      setError(e.message);
    }
  }, [slug]);
  useEffect(() => {
    void load();
  }, [load]);
  if (error) return null;
  if (!list || !list.length) return null;
  return (
    <section className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5 sm:p-6">
      <p className="font-mono text-xs uppercase tracking-widest text-[--text-muted]">Milestones</p>
      <p className="text-sm text-body mt-1">Push your work to a GitHub repository and submit it here. It is graded on: it works (40), meets the brief (20), code quality (20), and explaining it (20). Allowed AI tools are fine; you must be able to explain and change your code.</p>
      <ul className="divide-y divide-line mt-2">
        {list.map((m) => (
          <One key={m.number} slug={slug} m={m} onChange={load} />
        ))}
      </ul>
    </section>
  );
};
