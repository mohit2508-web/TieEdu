'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Panel, Empty, ErrorNote, StatusPill, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import { hqGet, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Student campaigns inside this college (plan §4.3): only students on the
 * roll list, every message claims-checked, at most 1 a day and 4 a week per
 * student, and a second person for sends to more than 200.
 */

interface Data {
  campaigns: Array<{ campaign_id: string; name: string; audience_label: string; subject: string; body: string; status: string; recipients: number; stats: Record<string, number>; created_at: string; sent_at: string | null }>;
  audiences: Array<{ key: string; label: string; size: number }>;
  bulk_threshold: number;
}

export const CampaignsTab: React.FC<{ programmeId: string }> = ({ programmeId }) => {
  const { can } = useHq();
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [f, setF] = useState({ name: '', audience: 'not_registered', subject: '', body: '', claims_approval_id: '' });
  const load = useCallback(async () => {
    try {
      setD(await hqGet<Data>(`/programmes/${programmeId}/campaigns`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [programmeId]);
  useEffect(() => {
    void load();
  }, [load]);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (!can('hq.campaign.send')) return <Empty>Your role does not send campaigns.</Empty>;
  if (!d) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const size = d.audiences.find((a) => a.key === f.audience)?.size || 0;

  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}
      <Panel title="New campaign">
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <input className={`${inputCls} w-56`} placeholder="Campaign name (internal)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Campaign name" />
            <select className={`${inputCls} w-auto`} value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} aria-label="Audience">
              {d.audiences.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label} ({a.size})
                </option>
              ))}
            </select>
          </div>
          <input className={inputCls} placeholder="Subject" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} aria-label="Subject" />
          <textarea className={textareaCls} rows={5} placeholder="Message. Leave a blank line between paragraphs." value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} aria-label="Message" />
          <input className={`${inputCls} w-72`} placeholder="Claims approval id (only if asked)" value={f.claims_approval_id} onChange={(e) => setF({ ...f, claims_approval_id: e.target.value })} aria-label="Claims approval id" />
          <p className="text-xs text-[--text-muted]">
            {size} students now. {size > d.bulk_threshold ? `More than ${d.bulk_threshold}: a second person approves before it goes.` : 'Sent as soon as you press Send.'} Registered students get it through their TiEEdu notifications; others by email with an unsubscribe link. Never promise jobs, salaries or limited seats.
          </p>
          <button onClick={() => run(async () => { await hqPost(`/programmes/${programmeId}/campaigns`, { ...f, claims_approval_id: f.claims_approval_id || undefined }); setF({ name: '', audience: f.audience, subject: '', body: '', claims_approval_id: '' }); }, 'Draft saved. Review it below, then send.')} className="btn btn-primary px-4 text-sm focus-ring">
            Save draft
          </button>
        </div>
      </Panel>
      <Panel title="Campaigns">
        {d.campaigns.length === 0 ? (
          <Empty>No campaigns yet.</Empty>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {d.campaigns.map((k) => (
              <li key={k.campaign_id} className="py-2 space-y-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-heading">{k.name}</span> <StatusPill status={k.status === 'sent' ? 'done' : k.status} /> {k.audience_label}
                  {k.sent_at && <span className="text-xs text-[--text-muted]">sent {fmtDateTime(k.sent_at)}</span>}
                </p>
                <p className="text-body">
                  <span className="font-semibold">{k.subject}</span> — {k.body.slice(0, 160)}
                  {k.body.length > 160 ? '…' : ''}
                </p>
                {k.status === 'sent' && (
                  <p className="text-xs text-[--text-muted]">
                    {k.stats.queued || 0} emails · {k.stats.notified || 0} notifications · {k.stats.skipped_cap || 0} held back by the frequency cap · {k.stats.skipped_unsubscribed || 0} unsubscribed · {k.stats.skipped_no_email || 0} without an email
                  </p>
                )}
                {(k.status === 'draft' || k.status === 'pending') && (
                  <p className="flex gap-3 text-xs">
                    {k.status === 'draft' && (
                      <button
                        onClick={() => {
                          const note = window.prompt('Send now? If it reaches more than 200 people, add a note for the approver:', '');
                          if (note !== null) void run(() => hqPost(`/programmes/${programmeId}/campaigns/${k.campaign_id}/send`, { note }), 'Done. Large sends wait in Approvals.');
                        }}
                        className="font-bold text-link focus-ring rounded"
                      >
                        Send
                      </button>
                    )}
                    {k.status === 'pending' && <span className="text-amber-deep">Waiting for a second person in Approvals.</span>}
                    <button onClick={() => run(() => hqPost(`/programmes/${programmeId}/campaigns/${k.campaign_id}/cancel`), 'Cancelled.')} className="font-bold text-link focus-ring rounded">
                      Cancel
                    </button>
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
