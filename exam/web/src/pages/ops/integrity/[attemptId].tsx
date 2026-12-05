import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import WritingReplay from '@/components/WritingReplay';
import { Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate, human } from '@/lib/api';

interface Detail {
  attempt: { attemptId: string; name: string; examId: string; email: string; exam: string; level: string; submitReason: string | null; strikes: number; startedAt: string | null; submittedAt: string | null; score: number | null; maxScore: number | null; minutes: number };
  integrity: { rating: 'green' | 'amber' | 'red'; points: number; signals: { code: string; label: string; points: number; evidence?: Record<string, unknown> }[]; status: string; stage: string; candidateReason: string | null; computedAt: string; decidedAt: string | null };
  compare: { item: string; other: string; similarity: number; mine: string; theirs: string }[];
  votes: { by: string; vote: 'clear' | 'invalid'; escalation: boolean; note: string; candidateReason: string | null; at: string }[];
  appeal: { appealId: string; body: string; status: string; decidedBy: string | null; decidedAt: string | null; note: string | null; message: string | null; at: string } | null;
  can: { vote: boolean; escalation: boolean; why: string | null; decideAppeal: boolean };
}
interface Timeline { events: { eventId: string; type: string; severity: string; strike: boolean; at: string; dismissed: boolean }[]; actions: { actionId: string; kind: string; by: string; reason: string; status: string; at: string }[] }
interface Media { mediaId: string; kind: string; at: string; url: string | null }

const RATING_CLS = { green: 'bg-ok/10 text-ok', amber: 'bg-signal-soft text-ink', red: 'bg-danger-soft text-danger' };
const time = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Evidence and the decision for one attempt. Opening this page is audited. */
function Review() {
  const router = useRouter();
  const id = typeof router.query.attemptId === 'string' ? router.query.attemptId : '';
  const [d, setD] = useState<Detail | null>(null);
  const [tl, setTl] = useState<Timeline | null>(null);
  const [pics, setPics] = useState<Media[] | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ note: '', candidateReason: '' });
  const [ap, setAp] = useState({ note: '', message: '' });

  const load = useCallback(() => {
    if (!id) return;
    api<Detail>(`/ops/integrity/${id}`).then(setD, (e) => setError(errText(e)));
    api<Timeline>(`/ops/attempts/${id}/timeline`).then(setTl, () => {});
    api<{ media: Media[] }>(`/ops/attempts/${id}/media?limit=60`).then((r) => setPics(r.media), () => setPics([]));
  }, [id]);
  useEffect(() => load(), [load]);

  const send = async (path: string, body: Record<string, unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await api(path, { body });
      setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };

  if (!d) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const a = d.attempt;
  const i = d.integrity;
  const ids = pics?.filter((m) => m.kind === 'id_card' || m.kind === 'selfie') ?? [];
  const others = pics?.filter((m) => m.kind !== 'id_card' && m.kind !== 'selfie') ?? [];

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/ops/integrity" className="text-teal underline">
          ← Integrity review
        </Link>
      </p>
      <PageHead title={`${a.name} (${a.examId})`} sub={`${a.exam} · ${a.level} · score ${a.score ?? '—'}/${a.maxScore ?? '—'} · ${a.strikes} warning(s) · submitted ${fmtDate(a.submittedAt)}${a.submitReason ? ` (${human(a.submitReason)})` : ''}`} />
      <div className="mb-4 space-y-2" aria-live="polite">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <section className="card space-y-2" aria-labelledby="sig-h">
            <h2 id="sig-h" className="flex items-center gap-2 font-bold">
              Why it was flagged
              <span className={`rounded px-2 py-0.5 text-xs font-semibold ${RATING_CLS[i.rating]}`}>
                {i.rating} · {i.points} points
              </span>
            </h2>
            <p className="text-xs text-ink-soft">A flag is a reason to look, not a finding. Check the pictures and the timeline before deciding.</p>
            <ul className="space-y-1 text-sm">
              {i.signals.map((s) => (
                <li key={s.code + s.label} className="flex justify-between gap-2 border-b border-rule pb-1">
                  <span>{s.label}</span>
                  <span className="shrink-0 font-mono text-xs">+{s.points}</span>
                </li>
              ))}
            </ul>
          </section>

          {d.compare.map((c) => (
            <section key={c.item + c.other} className="card space-y-2" aria-label={`Code compared with ${c.other}`}>
              <h2 className="font-bold">
                Code compared with {c.other} ({Math.round(c.similarity * 100)}% the same after removing names, comments and spacing)
              </h2>
              <div className="grid gap-2 md:grid-cols-2">
                {[
                  ['This candidate', c.mine],
                  [c.other, c.theirs],
                ].map(([label, code]) => (
                  <div key={label}>
                    <p className="text-xs font-semibold">{label}</p>
                    <pre className="max-h-72 overflow-auto rounded bg-paper p-2 font-mono text-xs">{code}</pre>
                  </div>
                ))}
              </div>
            </section>
          ))}

          {pics && pics.length > 0 && (
            <section className="card space-y-3" aria-labelledby="pics-h">
              <h2 id="pics-h" className="font-bold">
                Pictures
              </h2>
              {ids.length > 0 && (
                <div>
                  <p className="text-xs font-semibold">ID and selfie (compare them with the faces in the exam pictures)</p>
                  <ul className="mt-1 flex flex-wrap gap-2">
                    {ids.map((m) => (
                      <li key={m.mediaId}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {m.url && <img src={m.url} alt={`${human(m.kind)}`} className="h-32 rounded object-cover" />}
                        <p className="text-[10px] text-ink-soft">{human(m.kind)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <ul className="grid grid-cols-3 gap-1 sm:grid-cols-4 lg:grid-cols-6">
                {others.map((m) => (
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
          {pics && pics.length === 0 && <p className="text-sm text-ink-soft">No pictures for this attempt (not a camera exam, or already deleted after the retention period).</p>}

          <WritingReplay attemptId={id} />

          {tl && (
            <section className="card space-y-2" aria-labelledby="tl-h">
              <h2 id="tl-h" className="font-bold">
                Timeline
              </h2>
              <ul className="max-h-80 space-y-0.5 overflow-y-auto text-xs">
                {[...tl.events.map((e) => ({ at: e.at, text: `${human(e.type)}${e.strike ? ' · warning' : ''}${e.dismissed ? ' (dismissed live)' : ''}`, cls: e.dismissed ? 'text-ink-soft line-through' : e.severity === 'high' ? 'text-danger' : '' })), ...tl.actions.map((x) => ({ at: x.at, text: `Proctor ${x.kind} by ${x.by}: ${x.reason}${x.kind === 'terminate' ? ` (${x.status})` : ''}`, cls: 'font-semibold' }))]
                  .sort((x, y) => new Date(y.at).getTime() - new Date(x.at).getTime())
                  .map((e, k) => (
                    <li key={k} className={e.cls}>
                      {time(e.at)} · {e.text}
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <section className="card space-y-2" aria-labelledby="dec-h">
            <h2 id="dec-h" className="font-bold">
              Decision
            </h2>
            <p className="text-sm">
              Status: <strong>{human(i.stage)}</strong>
            </p>
            {i.candidateReason && <p className="text-sm">Candidate sees: “{i.candidateReason}”</p>}
            {d.votes.length > 0 && (
              <ul className="space-y-2 text-xs">
                {d.votes.map((v) => (
                  <li key={`${v.by}-${v.at}`} className="rounded border border-rule p-2">
                    <strong>{v.vote}</strong> by {v.by}
                    {v.escalation && ' (Proctor Lead, deciding)'} · {fmtDate(v.at)}
                    <p className="mt-1">{v.note}</p>
                  </li>
                ))}
              </ul>
            )}
            {d.can.vote ? (
              <div className="space-y-2">
                {d.can.escalation && <Notice kind="warn">The two reviewers disagreed. As Proctor Lead, your decision is final.</Notice>}
                <label className="block text-sm">
                  <span className="font-semibold">What you checked (for the next reviewer)</span>
                  <textarea className="input mt-1 h-20" maxLength={1000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                </label>
                <label className="block text-sm">
                  <span className="font-semibold">Reason the candidate will see (only if invalid)</span>
                  <textarea className="input mt-1 h-16" maxLength={500} value={form.candidateReason} onChange={(e) => setForm({ ...form, candidateReason: e.target.value })} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button className="btn-primary" disabled={form.note.trim().length < 15} onClick={() => send(`/ops/integrity/${id}/vote`, { vote: 'clear', note: form.note }, 'Recorded: clear.')}>
                    Clear: the attempt counts
                  </button>
                  <button className="btn-ghost border-danger text-danger" disabled={form.note.trim().length < 15 || form.candidateReason.trim().length < 20} onClick={() => send(`/ops/integrity/${id}/vote`, { vote: 'invalid', note: form.note, candidateReason: form.candidateReason }, 'Recorded: invalid.')}>
                    Invalid
                  </button>
                </div>
                <p className="text-xs text-ink-soft">Invalid only counts when a second person agrees.</p>
              </div>
            ) : (
              d.can.why && <p className="text-xs text-ink-soft">{d.can.why}</p>
            )}
          </section>

          {d.appeal && (
            <section className="card space-y-2" aria-labelledby="ap-h">
              <h2 id="ap-h" className="font-bold">
                Appeal ({d.appeal.status})
              </h2>
              <p className="whitespace-pre-line rounded bg-paper p-2 text-sm">{d.appeal.body}</p>
              <p className="text-xs text-ink-soft">Sent {fmtDate(d.appeal.at)}</p>
              {d.appeal.message && <p className="text-sm">Answer sent: {d.appeal.message}</p>}
              {d.can.decideAppeal ? (
                <div className="space-y-2">
                  <label className="block text-sm">
                    <span className="font-semibold">What you checked (internal)</span>
                    <textarea className="input mt-1 h-16" value={ap.note} onChange={(e) => setAp({ ...ap, note: e.target.value })} />
                  </label>
                  <label className="block text-sm">
                    <span className="font-semibold">Answer to the candidate</span>
                    <textarea className="input mt-1 h-20" value={ap.message} onChange={(e) => setAp({ ...ap, message: e.target.value })} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn-primary" disabled={ap.note.trim().length < 15 || ap.message.trim().length < 20} onClick={() => send(`/ops/appeals/${d.appeal!.appealId}/decide`, { overturn: true, ...ap }, 'Appeal accepted: the attempt counts.')}>
                      Accept: the attempt counts
                    </button>
                    <button className="btn-ghost" disabled={ap.note.trim().length < 15 || ap.message.trim().length < 20} onClick={() => send(`/ops/appeals/${d.appeal!.appealId}/decide`, { overturn: false, ...ap }, 'Appeal not accepted.')}>
                      Keep invalid
                    </button>
                  </div>
                </div>
              ) : (
                d.appeal.status === 'open' && <p className="text-xs text-ink-soft">A Proctor Lead who did not review this attempt decides the appeal.</p>
              )}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

export default function ReviewPage() {
  return (
    <OpsShell title="Integrity review">
      <Review />
    </OpsShell>
  );
}
