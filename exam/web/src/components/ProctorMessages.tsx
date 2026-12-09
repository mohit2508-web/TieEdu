import { useEffect, useRef, useState } from 'react';
import { errText } from '@/lib/api';
import type { LiveMessage } from '@/lib/live';
import { MessagesSquare, Minus, SendHorizontal } from 'lucide-react';

const LABEL: Record<LiveMessage['kind'], string> = { message: 'Proctor', warning: 'Warning from the proctor', broadcast: 'To everyone', help: 'You' };

/**
 * Proctor messages for the candidate, newest last. New messages open the
 * panel by themselves (and are read out by screen readers). The candidate
 * can write to the proctors from here.
 */
export default function ProctorMessages({ messages, sendHelp, floating = true }: { messages: LiveMessage[]; sendHelp: (body: string) => Promise<unknown>; floating?: boolean }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const fromProctor = messages.filter((m) => !m.mine);
  const unread = Math.max(0, fromProctor.length - seen);

  useEffect(() => {
    if (unread > 0) setOpen(true);
  }, [unread]);
  useEffect(() => {
    if (open) setSeen(fromProctor.length);
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [open, fromProctor.length, messages.length]);

  const send = async () => {
    setBusy(true);
    setNote('');
    try {
      await sendHelp(text.trim());
      setText('');
      setNote('Sent. A proctor will reply here.');
    } catch (e) {
      setNote(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const latestWarning = [...fromProctor].reverse().find((m) => m.kind === 'warning');
  const panel = (
    <div className="w-full overflow-hidden rounded-2xl border border-rule/80 bg-card text-sm shadow-lift">
      <div className="flex items-center justify-between border-b border-rule/70 bg-sand/40 px-4 py-2.5">
        <h2 className="flex items-center gap-2 font-semibold">
          <MessagesSquare aria-hidden className="h-4 w-4 text-teal" /> Messages
        </h2>
        {floating && (
          <button className="rounded-lg p-1 text-ink-faint transition hover:bg-sand hover:text-ink" onClick={() => setOpen(false)} aria-label="Hide">
            <Minus aria-hidden className="h-4 w-4" />
          </button>
        )}
      </div>
      <div ref={list} className="max-h-56 space-y-2 overflow-y-auto px-3 py-3" aria-live="polite">
        {messages.length === 0 && <p className="px-1 py-2 text-xs leading-relaxed text-ink-soft">No messages. If something goes wrong, write to the proctors below.</p>}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-[88%] rounded-2xl px-3 py-2 ${m.kind === 'warning' ? 'border border-danger/30 bg-danger-soft text-danger' : m.mine ? 'ml-auto rounded-br-md bg-teal text-white' : 'rounded-bl-md bg-sand text-ink'}`}
          >
            <p className={`text-[10px] font-semibold uppercase tracking-wide ${m.mine && m.kind !== 'warning' ? 'text-white/70' : 'opacity-70'}`}>
              {LABEL[m.kind]} · {new Date(m.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </p>
            <p className="mt-0.5 whitespace-pre-line leading-relaxed">{m.body}</p>
          </div>
        ))}
      </div>
      <div className="space-y-2 border-t border-rule/70 p-3">
        <label className="block">
          <span className="sr-only">Message to the proctors</span>
          <textarea className="input h-16 resize-none text-sm" maxLength={300} placeholder="Write to the proctors (for example: my camera stopped)" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-ink-soft" role="status">
            {note}
          </p>
          <button className="btn-primary btn-sm" disabled={busy || text.trim().length < 2} onClick={send}>
            <SendHorizontal aria-hidden className="h-3.5 w-3.5" />
            Send
          </button>
        </div>
      </div>
    </div>
  );

  if (!floating) return panel;
  return (
    <div className={`fixed bottom-3 right-3 z-30 ${open ? 'w-80 max-w-[calc(100vw-1.5rem)]' : ''}`}>
      {open ? (
        panel
      ) : (
        <button
          className={`btn rounded-full border bg-card px-4 shadow-lift ${latestWarning && unread ? 'border-danger text-danger' : 'border-rule/80 text-ink hover:bg-sand'}`}
          onClick={() => setOpen(true)}
        >
          <MessagesSquare aria-hidden className="h-4 w-4" />
          Messages{unread ? ` (${unread} new)` : ''}
          {unread > 0 && <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-danger" />}
        </button>
      )}
    </div>
  );
}
