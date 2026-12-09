import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Avatar, Notice, PageHead } from '@/components/ui';
import { api, errText, human } from '@/lib/api';
import { fmtClock } from '@/lib/exam';
import { Radar } from 'lucide-react';

type Status = 'not_started' | 'lobby' | 'in_exam' | 'paused' | 'on_hold' | 'disconnected' | 'submitted' | 'terminated';
interface Cand {
  candidateId: string; examId: string; name: string; attemptId: string | null; status: Status; pauseReason: string | null; timeLeftMs: number | null; lastSeenAt: string | null;
  strikes: number; flags: { high: number; medium: number; low: number }; colour: 'green' | 'amber' | 'red'; answered: number; total: number | null;
  snapshot: { url: string | null; at: string } | null; sideCam: 'live' | 'lost' | 'none' | null; hold: { actionId: string; by: string; reason: string; at: string; decideBy: string } | null;
}
interface Flag { eventId: string; attemptId: string; name: string; type: string; severity: 'high' | 'medium'; at: string; detail: Record<string, unknown>; snapshot: string | null }
interface Room {
  sitting: { title: string; level: string; strikeLimit: number; requireSideCam: boolean; status: string };
  serverNow: string;
  counts: { roster: number; notStarted: number; lobby: number; inExam: number; disconnected: number; paused: number; submitted: number; red: number };
  health: { eventsPerMin: number; uploadsPerMin: number; savesLastMin: number; judgeQueue: number; onlineWindowSeconds: number };
  candidates: Cand[];
  flags: Flag[];
  help: { messageId: string; attemptId: string; name: string; body: string; at: string; answered: boolean }[];
  broadcasts: { body: string; at: string; by: string }[];
  can: { act: boolean; lead: boolean; extend: boolean };
}
interface Timeline {
  attempt: { status: string; submitReason: string | null; strikes: number; pausedAt: string | null; pauseReason: string | null };
  events: { eventId: string; type: string; severity: string; strike: boolean; at: string; dismissed: boolean; detail: Record<string, unknown> }[];
  actions: { actionId: string; kind: string; by: string; reason: string; status: string; decidedBy: string | null; note: string | null; at: string }[];
  messages: { kind: string; body: string; fromCandidate: boolean; by: string | null; at: string; read: boolean }[];
}

const STATUS_TEXT: Record<Status, string> = {
  not_started: 'Not started', lobby: 'In lobby', in_exam: 'In exam', paused: 'Paused', on_hold: 'On hold', disconnected: 'Disconnected', submitted: 'Submitted', terminated: 'Terminated',
};
const STATUS_CLS: Record<Status, string> = {
  not_started: 'bg-sand text-ink-soft', lobby: 'bg-sand text-ink', in_exam: 'bg-teal-soft text-teal', paused: 'bg-signal-soft text-signal-deep', on_hold: 'bg-danger-soft text-danger',
  disconnected: 'bg-signal-soft text-signal-deep', submitted: 'bg-ok-soft text-ok', terminated: 'bg-danger-soft text-danger',
};
const RING: Record<Cand['colour'], string> = { green: 'border-rule', amber: 'border-signal', red: 'border-danger border-2' };
const STRIPE: Record<Status, string> = {
  not_started: 'bg-rule', lobby: 'bg-ink-faint', in_exam: 'bg-teal', paused: 'bg-signal', on_hold: 'bg-danger', disconnected: 'bg-signal', submitted: 'bg-ok', terminated: 'bg-danger',
};
const DOTS: Record<string, string> = { 'In lobby': 'bg-ink-faint', 'In exam': 'bg-teal', Disconnected: 'bg-signal', 'Paused / on hold': 'bg-signal', Submitted: 'bg-ok', 'Needs attention': 'bg-danger' };
const time = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
type Filter = 'all' | 'attention' | 'disconnected' | 'paused';

/**
 * The live control room (plan §6.2). Refreshes every 5 seconds. Pictures are
 * signed links that expire in 10 minutes; opening this page is audited.
 */
function ControlRoom() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [bcast, setBcast] = useState('');
  const [decide, setDecide] = useState<Record<string, string>>({});
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (!id || loading.current) return;
    loading.current = true;
    try {
      setRoom(await api<Room>(`/ops/sittings/${id}/live`));
      setError('');
    } catch (e) {
      setError(errText(e));
    } finally {
      loading.current = false;
    }
  }, [id]);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [load]);

  const act = async (path: string, body: Record<string, unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await api(path, { body });
      setMsg(ok);
      await load();
      return true;
    } catch (e) {
      setError(errText(e));
      return false;
    }
  };

  if (!room) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Opening the control room…</p>;

  const holds = room.candidates.filter((c) => c.hold);
  const shown = room.candidates.filter((c) =>
    filter === 'all' ? true : filter === 'attention' ? c.colour === 'red' && !['submitted', 'terminated'].includes(c.status) : filter === 'disconnected' ? c.status === 'disconnected' : c.status === 'paused' || c.status === 'on_hold'
  );
  const selected = room.candidates.find((c) => c.attemptId === sel) || null;
  const counts: [string, number][] = [
    ['Registered', room.counts.roster],
    ['In lobby', room.counts.lobby],
    ['In exam', room.counts.inExam],
    ['Disconnected', room.counts.disconnected],
    ['Paused / on hold', room.counts.paused],
    ['Submitted', room.counts.submitted],
    ['Needs attention', room.counts.red],
  ];

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/ops/sittings/${id}`} className="back-link">
          ← Exam details
        </Link>
      </p>
      <PageHead
        icon={Radar}
        title={`Control room: ${room.sitting.title}`}
        sub={`${room.sitting.level} · warning limit ${room.sitting.strikeLimit}${room.sitting.requireSideCam ? ' · phone side camera' : ''} · updates every 5 s`}
        action={
          <span className="chip bg-danger-soft px-3 py-1 text-danger ring-1 ring-inset ring-danger/20">
            <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-danger" /> Live
          </span>
        }
      />
      <div className="mb-3 space-y-2" aria-live="polite">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>

      <section aria-label="Live counts" className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {counts.map(([l, v]) => (
          <div key={l} className={`rounded-2xl border bg-card p-3.5 shadow-card ${l === 'Needs attention' && v > 0 ? 'border-danger/50 bg-danger-soft/40' : 'border-rule'}`}>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-ink-faint">
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOTS[l] || 'bg-ink-faint'}`} />
              {l}
            </p>
            <p className={`mt-1 font-display text-[1.75rem] leading-none tabular-nums ${l === 'Needs attention' && v > 0 ? 'text-danger' : 'text-ink'}`}>{v}</p>
          </div>
        ))}
      </section>
      <p className="mb-5 rounded-xl bg-sand/70 px-3.5 py-2 text-xs text-ink-soft" aria-label="Health">
        Health: {room.health.eventsPerMin} events/min · {room.health.uploadsPerMin} pictures/min · {room.health.savesLastMin} answers saved in the last minute · code runner queue {room.health.judgeQueue} · &quot;disconnected&quot; = silent for {room.health.onlineWindowSeconds} s
      </p>

      {holds.length > 0 && (
        <section className="card mb-4 space-y-3 border-danger" aria-labelledby="holds-h">
          <h2 id="holds-h" className="font-bold text-danger">
            Waiting for a Proctor Lead ({holds.length})
          </h2>
          {holds.map((c) => {
            const left = new Date(c.hold!.decideBy).getTime() - new Date(room.serverNow).getTime();
            return (
              <div key={c.hold!.actionId} className="rounded-lg border border-rule p-3 text-sm">
                <p>
                  <strong>{c.name}</strong> ({c.examId}): {c.hold!.reason}
                </p>
                <p className="text-xs text-ink-soft">
                  Asked by {c.hold!.by} at {time(c.hold!.at)} · {left > 0 ? `${fmtClock(left)} left to decide; then the exam continues on its own` : 'lapsing now'}
                </p>
                {room.can.lead ? (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <label className="min-w-0 flex-1">
                      <span className="text-xs font-semibold">Your note (recorded)</span>
                      <input className="input" value={decide[c.hold!.actionId] || ''} onChange={(e) => setDecide({ ...decide, [c.hold!.actionId]: e.target.value })} />
                    </label>
                    <button className="btn-primary bg-danger" disabled={(decide[c.hold!.actionId] || '').trim().length < 5} onClick={() => act(`/ops/proctor-actions/${c.hold!.actionId}/decide`, { confirm: true, note: decide[c.hold!.actionId] }, 'Termination confirmed: the exam has ended.')}>
                      Confirm: end the exam
                    </button>
                    <button className="btn-ghost" disabled={(decide[c.hold!.actionId] || '').trim().length < 5} onClick={() => act(`/ops/proctor-actions/${c.hold!.actionId}/decide`, { confirm: false, note: decide[c.hold!.actionId] }, 'Rejected: the exam continues with the time given back.')}>
                      Reject: let it continue
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-xs">A Proctor Lead (a different person) must decide.</p>
                )}
              </div>
            );
          })}
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <section aria-labelledby="grid-h">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 id="grid-h" className="font-bold">
              Candidates
            </h2>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Show">
              {(['all', 'attention', 'disconnected', 'paused'] as Filter[]).map((f) => (
                <button key={f} className={`rounded-full border px-3 py-1 text-xs font-medium transition ${filter === f ? 'border-teal bg-teal text-white' : 'border-rule bg-card text-ink-soft hover:border-[#D3CBBC] hover:text-ink'}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : f === 'attention' ? 'Needs attention' : f === 'disconnected' ? 'Disconnected' : 'Paused'}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 && <p className="text-sm text-ink-soft">Nobody here.</p>}
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {shown.map((c) => (
              <li key={c.candidateId}>
                <button
                  className={`group relative w-full overflow-hidden rounded-xl border bg-card p-3 pl-4 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-lift ${RING[c.colour]} ${sel === c.attemptId ? 'ring-2 ring-teal' : ''}`}
                  disabled={!c.attemptId}
                  onClick={() => setSel(c.attemptId)}
                  aria-label={`${c.name}, ${STATUS_TEXT[c.status]}, ${c.colour === 'red' ? 'needs attention' : c.colour === 'amber' ? 'some flags' : 'no flags'}`}
                >
                  {room.sitting.level === 'L2' &&
                    (c.snapshot?.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.snapshot.url} alt="" className="h-20 w-full rounded object-cover" />
                    ) : (
                      <div className="flex h-20 items-center justify-center rounded bg-paper text-xs text-ink-soft">No picture yet</div>
                    ))}
                  <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${STRIPE[c.status]}`} />
                  <p className="flex items-center gap-2 truncate text-sm font-semibold">
                    <Avatar name={c.name} size="sm" />
                    <span className="truncate">{c.name}</span>
                  </p>
                  <p className="flex flex-wrap items-center gap-1 text-[11px]">
                    <span className={`rounded px-1.5 py-0.5 font-semibold ${STATUS_CLS[c.status]}`}>{STATUS_TEXT[c.status]}</span>
                    {c.timeLeftMs !== null && <span className="font-mono">{fmtClock(c.timeLeftMs)}</span>}
                  </p>
                  <p className="text-[11px] text-ink-soft">
                    {c.flags.high > 0 && <span className="font-semibold text-danger">{c.flags.high} serious · </span>}
                    {c.flags.medium} flags · {c.strikes}/{room.sitting.strikeLimit} warnings
                    {c.sideCam && <span className={c.sideCam === 'live' ? '' : 'font-semibold text-danger'}> · phone {c.sideCam}</span>}
                    {c.total !== null && ` · ${c.answered}/${c.total}`}
                  </p>
                  {c.total !== null && c.total > 0 && (
                    <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-sand">
                      <span className="block h-1 rounded-full bg-teal transition-all duration-700" style={{ width: `${Math.round(((c.answered || 0) / c.total) * 100)}%` }} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-4">
          <section className="card space-y-2 p-3" aria-labelledby="flags-h">
            <h2 id="flags-h" className="font-bold">
              Flag queue ({room.flags.length})
            </h2>
            {room.flags.length === 0 && <p className="text-xs text-ink-soft">Nothing to look at.</p>}
            <ul className="max-h-[28rem] space-y-2 overflow-y-auto">
              {room.flags.map((f) => (
                <li key={f.eventId} className={`rounded-lg border p-2 text-xs ${f.severity === 'high' ? 'border-danger' : 'border-signal'}`}>
                  <div className="flex gap-2">
                    {f.snapshot && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={f.snapshot} alt={`Picture near the flag for ${f.name}`} className="h-12 w-16 shrink-0 rounded object-cover" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold">
                        <span className={f.severity === 'high' ? 'text-danger' : ''}>{human(f.type)}</span> · {f.name}
                      </p>
                      <p className="text-ink-soft">{time(f.at)}</p>
                    </div>
                  </div>
                  <div className="mt-1 flex gap-2">
                    <button className="underline" onClick={() => setSel(f.attemptId)}>
                      Open
                    </button>
                    {room.can.act && (
                      <button className="underline" onClick={() => act(`/ops/events/${f.eventId}/dismiss`, { note: 'Dismissed in the control room' }, 'Flag dismissed.')}>
                        Dismiss
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card space-y-2 p-3" aria-labelledby="help-h">
            <h2 id="help-h" className="font-bold">
              Messages from candidates
            </h2>
            {room.help.length === 0 && <p className="text-xs text-ink-soft">None.</p>}
            <ul className="max-h-60 space-y-2 overflow-y-auto text-xs">
              {room.help.map((h) => (
                <li key={h.messageId} className={`rounded-lg border p-2 ${h.answered ? 'border-rule' : 'border-signal'}`}>
                  <p className="font-semibold">
                    {h.name} · {time(h.at)} {!h.answered && <span className="text-danger">· not answered</span>}
                  </p>
                  <p>{h.body}</p>
                  <button className="underline" onClick={() => setSel(h.attemptId)}>
                    Reply
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {room.can.act && (
            <section className="card space-y-2 p-3" aria-labelledby="bc-h">
              <h2 id="bc-h" className="font-bold">
                Message everyone
              </h2>
              <label className="block">
                <span className="sr-only">Message to every candidate in this exam</span>
                <textarea className="input h-16 text-sm" maxLength={500} value={bcast} onChange={(e) => setBcast(e.target.value)} placeholder="For example: Q14 has a typo, read 'n ≥ 1'." />
              </label>
              <button className="btn-ghost" disabled={bcast.trim().length < 5} onClick={async () => (await act(`/ops/sittings/${id}/broadcast`, { body: bcast }, 'Sent to everyone.')) && setBcast('')}>
                Send to everyone
              </button>
              {room.broadcasts.length > 0 && (
                <ul className="space-y-1 text-xs text-ink-soft">
                  {room.broadcasts.map((b) => (
                    <li key={b.at}>
                      {time(b.at)}: {b.body}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </aside>
      </div>

      {selected && selected.attemptId && <CandidatePanel c={selected} room={room} onClose={() => setSel(null)} act={act} />}
    </>
  );
}

function CandidatePanel({ c, room, onClose, act }: { c: Cand; room: Room; onClose: () => void; act: (path: string, body: Record<string, unknown>, ok: string) => Promise<boolean> }) {
  const [tl, setTl] = useState<Timeline | null>(null);
  const [pics, setPics] = useState<{ mediaId: string; kind: string; at: string; url: string | null }[] | null>(null);
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [mins, setMins] = useState('10');
  const closeBtn = useRef<HTMLButtonElement>(null);
  const aid = c.attemptId!;

  const load = useCallback(() => {
    api<Timeline>(`/ops/attempts/${aid}/timeline`).then(setTl, () => {});
  }, [aid]);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    closeBtn.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => {
      clearInterval(t);
      window.removeEventListener('keydown', esc);
    };
  }, [load, onClose]);
  useEffect(() => {
    if (room.sitting.level !== 'L2') return;
    api<{ media: { mediaId: string; kind: string; at: string; url: string | null }[] }>(`/ops/attempts/${aid}/media?limit=24`).then((r) => setPics(r.media), () => setPics([]));
  }, [aid, room.sitting.level]);

  const run = async (path: string, body: Record<string, unknown>, ok: string, clear: 'text' | 'reason' | null) => {
    if (await act(path, body, ok)) {
      if (clear === 'text') setText('');
      if (clear === 'reason') setReason('');
      load();
    }
  };
  const live = ['in_exam', 'disconnected', 'paused', 'on_hold'].includes(c.status);
  const P = `/ops/attempts/${aid}/proctor`;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/40" role="dialog" aria-modal="true" aria-labelledby="cand-h" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="h-full w-full max-w-lg space-y-4 overflow-y-auto bg-card p-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="cand-h" className="text-lg font-bold">
              {c.name}
            </h2>
            <p className="text-xs text-ink-soft">
              {c.examId} · {STATUS_TEXT[c.status]}
              {c.timeLeftMs !== null && ` · ${fmtClock(c.timeLeftMs)} left`} · {c.strikes}/{room.sitting.strikeLimit} warnings
            </p>
            {c.pauseReason && <p className="text-xs">Pause reason: {c.pauseReason}</p>}
          </div>
          <button ref={closeBtn} className="btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        {room.can.act && c.status !== 'submitted' && c.status !== 'terminated' && (
          <section className="space-y-3 rounded-lg border border-rule p-3" aria-label="Actions">
            <label className="block text-sm">
              <span className="font-semibold">Message</span>
              <textarea className="input mt-1 h-16" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost" disabled={text.trim().length < 2} onClick={() => run(P, { action: 'message', body: text }, 'Message sent.', 'text')}>
                Send message
              </button>
              <button className="btn-ghost border-danger text-danger" disabled={text.trim().length < 2} onClick={() => run(P, { action: 'warn', body: text }, 'Warning sent and recorded.', 'text')}>
                Send as a warning
              </button>
            </div>
            {live && (
              <>
                <label className="block text-sm">
                  <span className="font-semibold">Reason (for pause, end or extra time; recorded)</span>
                  <input className="input mt-1" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
                <div className="flex flex-wrap gap-2">
                  {c.status === 'paused' ? (
                    <button className="btn-primary" onClick={() => run(P, { action: 'resume', reason }, 'Resumed: the paused time was given back.', 'reason')}>
                      Resume
                    </button>
                  ) : (
                    c.status !== 'on_hold' && (
                      <button className="btn-ghost" disabled={reason.trim().length < 10} onClick={() => run(P, { action: 'pause', reason }, 'Paused. The clock has stopped for this candidate.', 'reason')}>
                        Pause
                      </button>
                    )
                  )}
                  {c.status !== 'on_hold' && (
                    <button className="btn-ghost border-danger text-danger" disabled={reason.trim().length < 10} onClick={() => run(P, { action: 'terminate', reason }, 'On hold. A Proctor Lead must confirm within 10 minutes.', 'reason')}>
                      End the exam (needs a Proctor Lead)
                    </button>
                  )}
                </div>
                {room.can.extend && (
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="text-sm">
                      <span className="font-semibold">Extra minutes</span>
                      <input className="input mt-1 w-24" type="number" min={1} max={60} value={mins} onChange={(e) => setMins(e.target.value)} />
                    </label>
                    <button className="btn-ghost" disabled={reason.trim().length < 10} onClick={() => run(`/ops/attempts/${aid}/extend`, { minutes: Number(mins), reason }, 'Extra time given.', 'reason')}>
                      Give extra time
                    </button>
                  </div>
                )}
                <p className="text-xs text-ink-soft">Write at least 10 characters. Pausing stops this candidate&apos;s clock; the time is given back on resume.</p>
              </>
            )}
          </section>
        )}

        {pics && (
          <section aria-label="Pictures">
            <h3 className="mb-1 font-bold">Pictures (newest first)</h3>
            {pics.length === 0 && <p className="text-xs text-ink-soft">None yet.</p>}
            <ul className="grid grid-cols-3 gap-1">
              {pics.map((m) => (
                <li key={m.mediaId}>
                  {m.url && (
                    <a href={m.url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={m.url} alt={`${human(m.kind)} at ${time(m.at)}`} className="h-20 w-full rounded object-cover" />
                    </a>
                  )}
                  <p className="text-[10px] text-ink-soft">
                    {human(m.kind)} · {time(m.at)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tl && (
          <>
            <section aria-label="Conversation">
              <h3 className="mb-1 font-bold">Messages</h3>
              {tl.messages.length === 0 && <p className="text-xs text-ink-soft">None.</p>}
              <ul className="space-y-1 text-xs">
                {tl.messages.map((m, i) => (
                  <li key={i} className={`rounded px-2 py-1 ${m.fromCandidate ? 'bg-paper' : m.kind === 'warning' ? 'bg-danger-soft' : 'bg-teal-soft'}`}>
                    <span className="font-semibold">{m.fromCandidate ? 'Candidate' : `${human(m.kind)} (${m.by})`}</span> · {time(m.at)}
                    {!m.fromCandidate && (m.read ? ' · seen' : ' · not seen yet')}: {m.body}
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Proctor actions">
              <h3 className="mb-1 font-bold">Actions</h3>
              {tl.actions.length === 0 && <p className="text-xs text-ink-soft">None.</p>}
              <ul className="space-y-1 text-xs">
                {tl.actions.map((x) => (
                  <li key={x.actionId}>
                    {time(x.at)} · <strong>{x.kind}</strong> by {x.by}
                    {x.kind === 'terminate' && ` (${x.status}${x.decidedBy ? ` by ${x.decidedBy}` : ''})`}: {x.reason}
                    {x.note && ` · note: ${x.note}`}
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Events">
              <h3 className="mb-1 font-bold">Events</h3>
              <ul className="space-y-0.5 text-xs">
                {tl.events.map((e) => (
                  <li key={e.eventId} className={e.dismissed ? 'text-ink-soft line-through' : e.severity === 'high' ? 'text-danger' : ''}>
                    {time(e.at)} · {human(e.type)}
                    {e.strike && ' · warning'}
                    {e.dismissed && ' (dismissed)'}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default function ControlRoomPage() {
  return (
    <OpsShell title="Control room">
      <ControlRoom />
    </OpsShell>
  );
}
