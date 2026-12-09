'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import s from './pc.module.css';
import { listDriveNotices, sendDriveNotice, type DriveNotice } from '@/lib/placementCloudApi';

/** Drive notices with read receipts (TPO_PLACEMENT_CLOUD_PLAN.md wave 3 #2). In-app; students see them on their drives page. */
export const DriveNotices: React.FC<{ driveId: string; canWrite: boolean }> = ({ driveId, canWrite }) => {
  const [list, setList] = useState<DriveNotice[] | null>(null);
  const [f, setF] = useState({ audience: 'registered', title: '', body: '', needs_ack: true });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    listDriveNotices(driveId)
      .then((r) => setList(r.notices))
      .catch(() => setList([]));
  }, [driveId]);
  useEffect(load, [load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const r = await sendDriveNotice(driveId, f);
      setMsg({ ok: true, text: `Sent to ${r.recipients} student${r.recipients === 1 ? '' : 's'}. They see it on their drives page.` });
      setF({ ...f, title: '', body: '' });
      load();
    } catch (e2: any) {
      setMsg({ ok: false, text: e2?.message || 'Could not send' });
    }
  };

  return (
    <div className={s.card}>
      <div className={s.cardHead}>
        <h3>Notices</h3>
        <small>with read receipts</small>
      </div>
      {list?.map((n) => {
        const pct = n.recipients ? Math.round((n.read / n.recipients) * 100) : 0;
        return (
          <div key={n.id} style={{ borderTop: '1px solid var(--pc-line)', padding: '10px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline' }}>
              <b style={{ fontWeight: 600 }}>{n.title}</b>
              <span className={s.note} style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                {new Date(n.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · to {n.audience}
              </span>
            </div>
            <p className={s.note} style={{ margin: '4px 0 6px', fontSize: 13 }}>{n.body}</p>
            <div style={{ height: 6, borderRadius: 3, background: 'var(--pc-soft)', overflow: 'hidden' }}>
              <i style={{ display: 'block', height: '100%', width: `${pct}%`, background: 'var(--pc-t)' }} />
            </div>
            <div style={{ display: 'flex', gap: 14, fontSize: 13, marginTop: 4, flexWrap: 'wrap' }}>
              <span>
                Read <b className="num">{n.read}</b>/{n.recipients}
              </span>
              {n.needs_ack && (
                <span>
                  Acknowledged <b className="num">{n.acked}</b>
                </span>
              )}
              {n.not_read && n.not_read.length > 0 && (
                <button type="button" onClick={() => setOpen(open === n.id ? null : n.id)} style={{ all: 'unset', cursor: 'pointer', color: 'var(--pc-t)' }}>
                  {open === n.id ? 'Hide' : 'Show'} who has not read it
                </button>
              )}
            </div>
            {open === n.id && n.not_read && (
              <div className={s.note} style={{ fontSize: 13, marginTop: 6 }}>
                {n.not_read.map((x) => `${x.name} (${x.roll_no})`).join(', ')}
              </div>
            )}
          </div>
        );
      })}
      {list && list.length === 0 && <p className={s.note} style={{ margin: '0 0 8px' }}>No notices yet.</p>}
      {canWrite && (
        <form onSubmit={send} style={{ display: 'grid', gap: 8, borderTop: '1px solid var(--pc-line)', paddingTop: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <label htmlFor="nt-aud" className="sr-only">
              Send to
            </label>
            <select id="nt-aud" className={s.select} value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}>
              <option value="registered">Registered students</option>
              <option value="eligible">All eligible students</option>
              <option value="shortlisted">Shortlisted (cleared round 1)</option>
            </select>
            <label htmlFor="nt-title" className="sr-only">
              Title
            </label>
            <input id="nt-title" className={s.input} style={{ flex: '1 1 200px' }} maxLength={140} placeholder="Title, e.g. Report at 9:00 with your ID" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </div>
          <label htmlFor="nt-body" className="sr-only">
            Message
          </label>
          <textarea id="nt-body" className={s.textarea} style={{ minHeight: 70 }} maxLength={2000} placeholder="Message" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
          <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
            <input type="checkbox" checked={f.needs_ack} onChange={(e) => setF({ ...f, needs_ack: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--pc-t)' }} />
            Ask students to confirm they have read it
          </label>
          {msg && <div className={msg.ok ? s.okBox : s.err}>{msg.text}</div>}
          <div>
            <button type="submit" className={`${s.btn} ${s.btnGhost}`} disabled={!f.title.trim() || !f.body.trim()}>
              <Send size={15} /> Send notice
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
