import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { FREE_WORLD_TEXT, getSandbox, specInWords, workspaceToSpec } from '@/lib/agentkit';
import { reviewGalleryItem, reviewQueue, type QueueItem } from '@/lib/playground/gallery';
import { madeQueue, reviewMade, type MadeQueueItem } from '@/lib/playground/made';
import { cn } from '@/lib/cn';

/**
 * Gallery review (plan §17, phase D): children see the Agent Gallery, so a
 * person approves every agent first. Flags point at what to look at.
 */
export function GalleryReviewTab() {
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [msg, setMsg] = useState('');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const load = () => reviewQueue().then(setItems).catch((e) => (setMsg(e.message), setItems([])));
  useEffect(() => void load(), []);

  const act = async (id: string, approve: boolean) => {
    setMsg('');
    try {
      await reviewGalleryItem(id, approve, reasons[id]);
      await load();
    } catch (e: any) {
      setMsg(e.message);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-extrabold text-heading">Gallery review</h2>
        <p className="text-sm text-muted">Learners&apos; agents wait here before they show in the public Agent Gallery. Read the words, try the idea in your head, then approve or say what to change. Agents with 3 reports come back here too.</p>
      </div>
      {msg && (
        <p role="status" className="rounded-lg bg-warning-soft p-2 text-sm text-heading">
          {msg}
        </p>
      )}
      {items === null ? (
        <p className="text-muted">Loading…</p>
      ) : !items.length ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-muted">Nothing waiting. 🎉</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((g) => {
            const sb = getSandbox(g.world);
            const words = sb ? specInWords(workspaceToSpec(g.workspace, { sandbox: sb, name: g.title, band: sb.band }).spec, sb) : [];
            return (
              <li key={g.id} className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-xl text-2xl', `pg2-tint-${g.tint}`)} aria-hidden>
                    {g.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold text-heading">{g.title}</p>
                    <p className="text-sm text-body">{g.tagline}</p>
                    <p className="text-xs text-muted">
                      by {g.creator_name} · {FREE_WORLD_TEXT[g.world]?.title.en || g.world}
                      {g.reports > 0 && <b className="text-danger"> · {g.reports} reports</b>}
                    </p>
                  </div>
                  {g.flags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {g.flags.map((f) => (
                        <span key={f} className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-xs font-bold text-danger">
                          <AlertTriangle className="h-3 w-3" aria-hidden /> {f}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <ol className="rounded-xl bg-paper p-3 font-mono text-xs text-heading">
                  {words.map((w, i) => (
                    <li key={i} style={{ paddingLeft: `${w.depth * 1.5}em` }}>
                      {w.text}
                    </li>
                  ))}
                </ol>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => void act(g.id, true)} className="inline-flex items-center gap-1 rounded-xl bg-success px-3 py-2 text-sm font-bold text-white">
                    <CheckCircle2 className="h-4 w-4" aria-hidden /> Approve
                  </button>
                  <input value={reasons[g.id] || ''} onChange={(e) => setReasons((r) => ({ ...r, [g.id]: e.target.value }))} placeholder="What to change (shown to the maker)" aria-label={`Reason for ${g.title}`} className="min-w-[220px] flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-sm" />
                  <button type="button" onClick={() => void act(g.id, false)} className="inline-flex items-center gap-1 rounded-xl border border-danger/40 px-3 py-2 text-sm font-bold text-danger">
                    <XCircle className="h-4 w-4" aria-hidden /> Not yet
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <MadeReview />
    </div>
  );
}

/** Mission Maker review (W4): learners' missions wait here; the server has already proved each one can be won. */
function MadeReview() {
  const [items, setItems] = useState<MadeQueueItem[] | null>(null);
  const [msg, setMsg] = useState('');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const load = () => madeQueue().then(setItems).catch((e) => (setMsg(e.message), setItems([])));
  useEffect(() => void load(), []);
  const act = async (id: string, approve: boolean) => {
    setMsg('');
    try {
      await reviewMade(id, approve, reasons[id]);
      await load();
    } catch (e: any) {
      setMsg(e.message);
    }
  };
  return (
    <section className="mt-6 flex flex-col gap-4" aria-labelledby="made-review" data-testid="made-review">
      <div>
        <h2 id="made-review" className="text-xl font-extrabold text-heading">Mission review</h2>
        <p className="text-sm text-muted">Missions made by learners. The server already checked that the maker&apos;s agent wins every day and that doing nothing does not. Read the title and story for personal details or unkind words.</p>
      </div>
      {msg && (
        <p role="status" className="rounded-lg bg-warning-soft p-2 text-sm text-heading">
          {msg}
        </p>
      )}
      {items === null ? (
        <p className="text-muted">Loading…</p>
      ) : !items.length ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-muted">No missions waiting. 🎉</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((m) => {
            const sb = getSandbox(m.world);
            return (
              <li key={m.id} className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4" data-testid="made-review-item">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold text-heading">{m.title}</p>
                    <p className="text-sm text-body">{m.story}</p>
                    <p className="text-xs text-muted">
                      by {m.maker_name} · {FREE_WORLD_TEXT[m.world]?.title.en || m.world} · par {m.par}
                    </p>
                  </div>
                  {m.flags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {m.flags.map((f) => (
                        <span key={f} className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-xs font-bold text-danger">
                          <AlertTriangle className="h-3 w-3" aria-hidden /> {f}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid gap-2 rounded-xl bg-paper p-3 text-xs text-heading sm:grid-cols-3">
                  <div>
                    <b>Happens</b>
                    <ol className="list-decimal pl-4">
                      {m.picks.map((p, i) => (
                        <li key={i}>{sb?.manualEvents?.[p]?.label || p}</li>
                      ))}
                    </ol>
                  </div>
                  <div>
                    <b>Goals</b>
                    <ul className="list-disc pl-4">
                      {m.goals.map((g) => (
                        <li key={g}>{sb?.goals[g]?.label || g}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <b>Safety</b>
                    <ul className="list-disc pl-4">
                      {m.safety.length ? m.safety.map((x) => <li key={x}>{sb?.safety[x]?.label || x}</li>) : <li>None</li>}
                    </ul>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => void act(m.id, true)} className="inline-flex items-center gap-1 rounded-xl bg-success px-3 py-2 text-sm font-bold text-white" data-testid="made-approve">
                    <CheckCircle2 className="h-4 w-4" aria-hidden /> Approve
                  </button>
                  <input value={reasons[m.id] || ''} onChange={(e) => setReasons((r) => ({ ...r, [m.id]: e.target.value }))} placeholder="What to change (shown to the maker)" aria-label={`Reason for ${m.title}`} className="min-w-[220px] flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-sm" />
                  <button type="button" onClick={() => void act(m.id, false)} className="inline-flex items-center gap-1 rounded-xl border border-danger/40 px-3 py-2 text-sm font-bold text-danger">
                    <XCircle className="h-4 w-4" aria-hidden /> Not yet
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
