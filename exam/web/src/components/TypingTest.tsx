import { useEffect, useRef, useState } from 'react';
import type { DeliveredItem } from '@/lib/exam';

type Resp = { typed: string; ms: number; keystrokes: number; backspaces: number };

/**
 * E6b typing test: type the passage. The clock starts at the first key and
 * stops at the time allowed. Net speed counts only characters typed right.
 * (The server keeps its own clock too, so a changed browser clock does not help.)
 */
export default function TypingTest({ item, response, onChange }: { item: DeliveredItem; response: unknown; onChange: (r: unknown) => void }) {
  const t = item.typing!;
  const saved = (response as Resp | null) || null;
  const [typed, setTyped] = useState(saved?.typed ?? '');
  const startRef = useRef<number | null>(saved?.ms ? Date.now() - saved.ms : null);
  const keys = useRef({ k: saved?.keystrokes ?? 0, b: saved?.backspaces ?? 0 });
  const [, tick] = useState(0);
  const limit = t.seconds * 1000;
  const elapsed = startRef.current ? Math.min(limit, Date.now() - startRef.current) : 0;
  const done = elapsed >= limit || typed.length >= t.passage.length;

  useEffect(() => {
    if (!startRef.current || done) return;
    const i = setInterval(() => tick((x) => x + 1), 250);
    return () => clearInterval(i);
  }, [done, typed.length]);
  // When time runs out, save the final state once.
  useEffect(() => {
    if (done && startRef.current) onChange({ typed, ms: elapsed, keystrokes: keys.current.k, backspaces: keys.current.b });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  let correct = 0;
  for (let i = 0; i < typed.length && i < t.passage.length; i++) if (typed[i] === t.passage[i]) correct++;
  const wpm = elapsed > 1000 ? Math.round(correct / 5 / (elapsed / 60_000)) : 0;
  const acc = typed.length ? Math.round((100 * correct) / typed.length) : 100;
  const left = Math.max(0, Math.ceil((limit - elapsed) / 1000));

  const input = (v: string) => {
    if (done) return;
    if (!startRef.current) startRef.current = Date.now();
    const next = v.slice(0, t.passage.length);
    setTyped(next);
    onChange({ typed: next, ms: Date.now() - startRef.current, keystrokes: keys.current.k, backspaces: keys.current.b });
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-soft">
        Type the passage exactly, including capitals and punctuation. The clock ({t.seconds} s) starts at your first key. Your speed is counted over the whole {t.seconds} seconds unless you finish the passage, so keep typing. Mistakes lower your speed; you can correct them.
      </p>
      <div className="select-none rounded-lg border border-rule bg-paper p-3 font-mono text-base leading-relaxed" aria-label="Passage to type">
        {[...t.passage].map((ch, i) => {
          const cls = i < typed.length ? (typed[i] === ch ? 'text-ok' : 'bg-danger-soft text-danger') : i === typed.length ? 'border-b-2 border-teal' : 'text-ink-soft';
          return (
            <span key={i} className={cls}>
              {ch}
            </span>
          );
        })}
      </div>
      <label className="block">
        <span className="sr-only">Type here</span>
        <textarea
          className="input min-h-28 font-mono text-base"
          value={typed}
          readOnly={done}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          placeholder="Start typing here…"
          onKeyDown={(e) => {
            keys.current.k++;
            if (e.key === 'Backspace') keys.current.b++;
          }}
          onChange={(e) => input(e.target.value)}
        />
      </label>
      <p className="font-mono text-sm" aria-live="polite">
        {done ? 'Finished. ' : startRef.current ? `${left} s left · ` : `${t.seconds} s · `}
        {wpm} words/min · {acc}% accurate
      </p>
    </div>
  );
}
