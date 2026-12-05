import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface Snap { at: string; len: number; added: number; jump: boolean; text: string }
interface Item { itemId: string; kind: string; questionNo: number; snapshots: Snap[] }
const time = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** How each typed answer grew over time (plan §7.2): drag through the snapshots; red marks text that appeared at once. */
export default function WritingReplay({ attemptId }: { attemptId: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [pos, setPos] = useState<Record<string, number>>({});
  useEffect(() => {
    api<{ items: Item[] }>(`/ops/attempts/${attemptId}/history`).then((r) => setItems(r.items), () => setItems([]));
  }, [attemptId]);
  if (!items || items.length === 0) return null;
  return (
    <section className="card space-y-4" aria-labelledby="replay-h">
      <h2 id="replay-h" className="font-bold">
        Writing replay
      </h2>
      <p className="text-xs text-ink-soft">Snapshots of typed answers, at most every 10 seconds, plus every sudden jump. A red step is text that appeared faster than anyone types (pasted or injected).</p>
      {items.map((it) => {
        const i = Math.min(pos[it.itemId] ?? it.snapshots.length - 1, it.snapshots.length - 1);
        const s = it.snapshots[i];
        const jumps = it.snapshots.filter((x) => x.jump).length;
        return (
          <div key={it.itemId} className="space-y-2">
            <p className="text-sm font-semibold">
              Question {it.questionNo} ({it.kind}) · {it.snapshots.length} snapshot(s){jumps ? <span className="text-danger"> · {jumps} jump(s)</span> : ''}
            </p>
            <ol className="flex flex-wrap gap-1" aria-label="Snapshots">
              {it.snapshots.map((x, k) => (
                <li key={k}>
                  <button className={`h-3 w-3 rounded-full ${x.jump ? 'bg-danger' : 'bg-teal'} ${k === i ? 'ring-2 ring-signal' : ''}`} aria-label={`Snapshot ${k + 1} at ${time(x.at)}${x.jump ? ', a jump' : ''}`} onClick={() => setPos({ ...pos, [it.itemId]: k })} />
                </li>
              ))}
            </ol>
            <label className="block text-xs">
              <span className="sr-only">Snapshot</span>
              <input type="range" min={0} max={it.snapshots.length - 1} value={i} onChange={(e) => setPos({ ...pos, [it.itemId]: Number(e.target.value) })} className="w-full" />
            </label>
            <p className={`text-xs ${s.jump ? 'font-semibold text-danger' : 'text-ink-soft'}`}>
              {time(s.at)} · {s.len} characters ({s.added >= 0 ? '+' : ''}
              {s.added}){s.jump ? ' · appeared at once' : ''}
            </p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-paper p-2 font-mono text-xs">{s.text}</pre>
          </div>
        );
      })}
    </section>
  );
}
