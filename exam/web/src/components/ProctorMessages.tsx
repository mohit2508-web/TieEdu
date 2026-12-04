import { useEffect, useRef, useState } from 'react';
import { errText } from '@/lib/api';
import type { LiveMessage } from '@/lib/live';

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
    <div className="card w-full space-y-2 p-3 text-sm shadow-lg">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">Messages</h2>
        {floating && (
          <button className="text-xs underline" onClick={() => setOpen(false)}>
            Hide
          </button>
        )}
      </div>
      <div ref={list} className="max-h-48 space-y-2 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && <p className="text-xs text-ink-soft">No messages. If something goes wrong, write to the proctors below.</p>}
        {messages.map((m) => (
          <div key={m.id} className={`rounded-lg px-2 py-1 ${m.kind === 'warning' ? 'bg-danger-soft text-danger' : m.mine ? 'ml-6 bg-teal-soft' : 'bg-paper'}`}>
            <p className="text-[11px] font-semibold">
              {LABEL[m.kind]} · {new Date(m.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </p>
            <p className="whitespace-pre-line">{m.body}</p>
          </div>
        ))}
      </div>
      <label className="block">
        <span className="sr-only">Message to the proctors</span>
        <textarea className="input h-16 text-sm" maxLength={300} placeholder="Write to the proctors (for example: my camera stopped)" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-ink-soft" role="status">
          {note}
        </p>
        <button className="btn-ghost" disabled={busy || text.trim().length < 2} onClick={send}>
          Send
        </button>
      </div>
    </div>
  );

  if (!floating) return panel;
  return (
    <div className="fixed bottom-3 right-3 z-30 w-80 max-w-[calc(100vw-1.5rem)]">
      {open ? (
        panel
      ) : (
        <button className={`btn-ghost w-full shadow ${latestWarning && unread ? 'border-danger text-danger' : ''}`} onClick={() => setOpen(true)}>
          Messages{unread ? ` (${unread} new)` : ''}
        </button>
      )}
    </div>
  );
}
