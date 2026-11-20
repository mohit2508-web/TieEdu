'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { LifeBuoy } from 'lucide-react';
import { MyTickets, createTicket, myTickets, replyTicket } from '@/lib/fellowshipApi';

/**
 * The student's help requests (plan §4.14). A request goes to the lab team
 * first; if it is not answered in time it moves up by itself.
 */

const CATEGORY: Record<string, string> = { account: 'My account', registration: 'Registration', test: 'Entry test', lab: 'Lab and check-in', milestones: 'Milestones', agents: 'Agents', certificate: 'Certificate', payment: 'Payment', other: 'Something else' };
const STATUS: Record<string, string> = { open: 'With the team', waiting: 'Answered: reply if you need more', resolved: 'Resolved', closed: 'Closed' };
const input = 'w-full h-11 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-base text-heading focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10';
const when = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso));

export const SupportCard: React.FC<{ slug: string }> = ({ slug }) => {
  const [d, setD] = useState<MyTickets | null>(null);
  const [f, setF] = useState({ category: 'lab', subject: '', body: '' });
  const [reply, setReply] = useState<Record<string, string>>({});
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setD(await myTickets(slug));
    } catch (e: any) {
      setError(e.message);
    }
  }, [slug]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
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
  if (!d) return null;

  return (
    <section className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs uppercase tracking-widest text-[--text-muted] flex items-center gap-2">
          <LifeBuoy className="w-4 h-4" /> Help
        </p>
        <button onClick={() => setShow(!show)} className="btn btn-ghost px-3 text-sm focus-ring">
          {show ? 'Close' : 'Ask for help'}
        </button>
      </div>
      {show && (
        <div className="space-y-2">
          <select className={input} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} aria-label="What is it about">
            {d.categories.map((c) => (
              <option key={c} value={c}>
                {CATEGORY[c] || c}
              </option>
            ))}
          </select>
          <input className={input} placeholder="A short title" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} aria-label="Title" />
          <textarea className={`${input} h-28 py-2`} placeholder="What did you do, what happened, and what did you expect?" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} aria-label="Description" />
          <button
            onClick={() =>
              act(async () => {
                const r = await createTicket(slug, f);
                setF({ category: f.category, subject: '', body: '' });
                setShow(false);
                return r;
              }, 'Sent. You will get an answer here.')
            }
            className="btn btn-primary px-4 text-sm focus-ring"
          >
            Send
          </button>
        </div>
      )}
      {d.tickets.map((t) => (
        <div key={t.ticket_id} className="rounded-xl border border-line p-3 text-sm space-y-2">
          <p className="font-semibold text-heading">
            {t.number} · {t.subject} <span className="text-xs font-normal text-[--text-muted]">· {STATUS[t.status] || t.status}</span>
          </p>
          <ul className="space-y-1">
            {t.events
              .filter((e) => e.kind === 'message')
              .map((e, i) => (
                <li key={i} className={e.from === 'you' ? 'text-body' : 'text-heading'}>
                  <span className="text-xs text-[--text-muted]">
                    {e.from === 'you' ? 'You' : e.from} · {when(e.at)}:
                  </span>{' '}
                  {e.body}
                </li>
              ))}
          </ul>
          {t.status !== 'closed' && (
            <div className="flex gap-2">
              <input className={input} placeholder="Reply" value={reply[t.ticket_id] || ''} onChange={(e) => setReply({ ...reply, [t.ticket_id]: e.target.value })} aria-label={`Reply to ${t.number}`} />
              <button onClick={() => act(async () => { await replyTicket(slug, t.ticket_id, reply[t.ticket_id] || ''); setReply({ ...reply, [t.ticket_id]: '' }); }, 'Reply sent.')} className="btn btn-ghost px-3 text-sm focus-ring">
                Send
              </button>
            </div>
          )}
        </div>
      ))}
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
    </section>
  );
};
